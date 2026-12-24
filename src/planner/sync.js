// Meadow Planner — optional automatic sync (Supabase) with local backup safety.
// Sync is off by default. It only runs after the user signs in with email on
// each device. All planner data stays in localStorage; this module copies it
// to the cloud and merges changes back, keeping a backup so any sync can be
// undone. The whole feature can be removed by deleting this file, the sync
// card in Settings, the calls in main.js, and supabase-schema.sql.
import { uid } from './core.js';

const SYNC_URL = './sync-config.json';
const BACKUP_KEY = 'meadow_sync_backup_v1';      // last state before a remote change was applied
const SNAPSHOT_KEY = 'meadow_sync_snapshot_v1';  // last state known to be in the cloud
const DEVICE_KEY = 'meadow_sync_device_v1';      // per-device id, avoids echo loops
const SUPABASE_SDK = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';

let config = { url: '', anonKey: '' };
let client = null;
let status = { enabled: false, configured: false, signedIn: false, email: '', lastSyncAt: 0, error: '', busy: false };
let onChange = () => {};
let getState = () => null;
let applyRemote = () => {};
let pushTimer = null;
let pollTimer = null;
let syncing = false;
let started = false;

const listeners = new Set();

export function syncStatus() {
  return { ...status, deviceId: deviceId() };
}
export function onSyncChange(fn) { listeners.add(fn); return () => listeners.delete(fn); }
function emit() { const s = syncStatus(); listeners.forEach((fn) => { try { fn(s); } catch { /* ignore */ } }); onChange(s); }

function deviceId() {
  try {
    let id = localStorage.getItem(DEVICE_KEY);
    if (!id) { id = uid('d'); localStorage.setItem(DEVICE_KEY, id); }
    return id;
  } catch { return 'unknown'; }
}

function readJson(key, fallback = null) {
  try { const raw = localStorage.getItem(key); return raw ? JSON.parse(raw) : fallback; } catch { return fallback; }
}
function writeJson(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch { return false; }
}

function plainState(state) {
  const copy = JSON.parse(JSON.stringify(state));
  delete copy.updatedAt;
  delete copy.rev;
  return copy;
}

function canonical(state) {
  return JSON.stringify(plainState(state));
}

/* ============================================================
   CONFIG + CLIENT
   ============================================================ */
export async function loadSyncConfig() {
  try {
    const res = await fetch(SYNC_URL, { cache: 'no-store' });
    if (!res.ok) return false;
    const data = await res.json();
    if (data && /^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/i.test(String(data.url || '').trim()) && data.anonKey) {
      config = { url: String(data.url).trim().replace(/\/$/, ''), anonKey: String(data.anonKey).trim() };
      status.configured = true;
      return true;
    }
  } catch { /* not configured */ }
  status.configured = false;
  return false;
}

async function getClient() {
  if (client) return client;
  const mod = await import(/* @vite-ignore */ SUPABASE_SDK);
  client = mod.createClient(config.url, config.anonKey, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, storageKey: 'meadow_sync_auth_v1' },
    global: { headers: { 'x-application-name': 'meadow-planner' } }
  });
  return client;
}

/* ============================================================
   MERGE LOGIC (plain data, safe for Node tests)
   ============================================================ */
function mergeMaps(local = {}, remote = {}) {
  const out = { ...remote };
  for (const key of Object.keys(local || {})) {
    const l = local[key];
    const r = out[key];
    if (r == null) out[key] = l;
    else if (typeof l === 'number' && typeof r === 'number') out[key] = Math.max(l, r);
    else out[key] = r;
  }
  return out;
}

function stampOf(item) {
  if (!item || typeof item !== 'object') return 0;
  return Number(item.updatedAt || item.completedAt || item.createdAt || (item.date && Date.parse(item.date)) || 0) || 0;
}

function mergeArrays(local = [], remote = []) {
  const out = new Map();
  for (const item of [...(remote || []), ...(local || [])]) {
    if (!item || typeof item !== 'object') continue;
    const id = item.id || JSON.stringify(item);
    const prev = out.get(id);
    if (!prev || stampOf(item) >= stampOf(prev)) out.set(id, item);
  }
  return [...out.values()];
}

/** Merge two planner states. Local values win ties, arrays are combined by id. */
export function mergeStates(local, remote) {
  if (!remote || typeof remote !== 'object') return plainState(local);
  const L = plainState(local);
  const R = plainState(remote);
  const out = { ...R, ...L };

  out.profile = { ...(R.profile || {}), ...(L.profile || {}) };
  out.xpLog = mergeMaps(L.xpLog, R.xpLog);
  out.booksPagesLog = mergeMaps(L.booksPagesLog, R.booksPagesLog);
  out.wellness = {
    water: mergeMaps(L.wellness?.water, R.wellness?.water),
    sleep: mergeMaps(L.wellness?.sleep, R.wellness?.sleep),
    breathing: mergeMaps(L.wellness?.breathing, R.wellness?.breathing)
  };
  out.focusTimer = { ...(R.focusTimer || {}), ...(L.focusTimer || {}) };

  for (const key of ['tasks', 'events', 'habits', 'workouts', 'studySessions', 'decks', 'goals', 'journal', 'books', 'expenses', 'notes', 'resets']) {
    out[key] = mergeArrays(L[key], R[key]);
  }
  out.activeDays = [...new Set([...(L.activeDays || []), ...(R.activeDays || [])])].sort();
  out.coveredDates = [...new Set([...(L.coveredDates || []), ...(R.coveredDates || [])])].sort();
  out.activeDayCount = Math.max(Number(L.activeDayCount) || 0, Number(R.activeDayCount) || 0, out.activeDays.length);
  out.freeDays = Number(L.freeDays) || 0;
  out.xp = Math.max(Number(L.xp) || 0, Number(R.xp) || 0);
  out.createdAt = Math.min(Number(L.createdAt) || 0, Number(R.createdAt) || 0) || L.createdAt;
  out.lastBackupAt = L.lastBackupAt || R.lastBackupAt || null;
  out.version = L.version;
  return out;
}

function sameData(a, b) { return canonical(a) === canonical(b); }

/* ============================================================
   BACKUP (revert)
   ============================================================ */
export function saveSyncBackup(state) {
  writeJson(BACKUP_KEY, { at: Date.now(), state: plainState(state) });
}
export function getSyncBackup() {
  return readJson(BACKUP_KEY, null);
}
export function clearSyncBackup() {
  try { localStorage.removeItem(BACKUP_KEY); } catch { /* ignore */ }
}

/* ============================================================
   AUTH + ROW
   ============================================================ */
async function refreshStatusFromSession() {
  if (!status.configured || !client) { status.signedIn = false; status.email = ''; return; }
  try {
    const { data } = await client.auth.getSession();
    const user = data?.session?.user;
    status.signedIn = !!user;
    status.email = user?.email || '';
  } catch { status.signedIn = false; status.email = ''; }
}

export async function sendSignInEmail(email) {
  if (!status.configured) return { ok: false, message: 'Sync is not set up on this site yet.' };
  try {
    const c = await getClient();
    const clean = String(email || '').trim().toLowerCase();
    if (!/^\S+@\S+\.\S+$/.test(clean)) return { ok: false, message: 'Type a valid email address.' };
    const { error } = await c.auth.signInWithOtp({ email: clean, options: { shouldCreateUser: true, emailRedirectTo: location.href.split('#')[0] } });
    if (error) return { ok: false, message: error.message || 'Could not send the email. Try again.' };
    return { ok: true, message: `Check ${clean} for the sign-in link or code.` };
  } catch {
    return { ok: false, message: 'Could not reach sync. Check your connection.' };
  }
}

export async function verifyCode(email, token) {
  if (!status.configured) return { ok: false, message: 'Sync is not set up on this site yet.' };
  try {
    const c = await getClient();
    const clean = String(email || '').trim().toLowerCase();
    const code = String(token || '').trim();
    if (!code) return { ok: false, message: 'Type the code from your email.' };
    const { data, error } = await c.auth.verifyOtp({ email: clean, token: code, type: 'email' });
    if (error) return { ok: false, message: error.message || 'That code did not work. Try again.' };
    status.signedIn = !!data?.session?.user;
    status.email = data?.session?.user?.email || clean;
    startPolling();
    enablePush(getState());
    syncNow({ silent: true });
    emit();
    return { ok: true, message: 'Signed in. Sync is on.' };
  } catch {
    return { ok: false, message: 'Could not reach sync. Check your connection.' };
  }
}

/** Sign out on this device only. Keeps the sync backup so a revert is still possible. */
export async function signOutSync({ keepBackup = true } = {}) {
  stopTimers();
  status.signedIn = false; status.email = ''; status.error = '';
  try { localStorage.removeItem(SNAPSHOT_KEY); } catch { /* ignore */ }
  if (client) { try { await client.auth.signOut({ scope: 'local' }); } catch { /* ignore */ } }
  if (!keepBackup) clearSyncBackup();
  emit();
  return { ok: true };
}

/* ============================================================
   SYNC ENGINE
   ============================================================ */
function stopTimers() {
  clearTimeout(pushTimer); pushTimer = null;
  clearInterval(pollTimer); pollTimer = null;
}

function setStatus(patch) { Object.assign(status, patch); emit(); }

async function fetchRemote(c) {
  const { data: userData, error: userError } = await c.auth.getUser();
  const user = userData?.user;
  if (userError || !user) throw new Error('You are not signed in.');
  const { data, error } = await c.from('meadow_planner').select('user_id,state,updated_at,device').eq('user_id', user.id).maybeSingle();
  if (error) throw new Error(error.message || 'Could not reach sync.');
  return { user, row: data || null };
}

async function pushRemote(c, user, state) {
  const now = new Date().toISOString();
  const row = { user_id: user.id, state: plainState(state), updated_at: now, device: deviceId() };
  const { error } = await c.from('meadow_planner').upsert(row, { onConflict: 'user_id' });
  if (error) throw new Error(error.message || 'Could not save to sync.');
  writeJson(SNAPSHOT_KEY, { at: now, userId: user.id, state: plainState(state) });
  setStatus({ lastSyncAt: Date.now(), error: '' });
}

/** One full sync: pull remote, merge, apply to the app if needed, then push the result. */
export async function syncNow({ silent = false } = {}) {
  if (!status.configured || !status.signedIn || syncing) return { ok: false };
  const local = getState();
  if (!local) return { ok: false };
  let c;
  try { c = await getClient(); } catch { return { ok: false }; }
  syncing = true;
  if (!silent) setStatus({ busy: true });
  try {
    const { user, row } = await fetchRemote(c);
    const remoteState = row?.state || null;
    const localSnap = readJson(SNAPSHOT_KEY, null);
    const sameUserSnap = localSnap && localSnap.userId === user.id;
    const localChangedSinceLastSync = sameUserSnap && !sameData(localSnap.state, local);
    const remoteIsNewer = !!remoteState && (!sameUserSnap || row.updated_at !== localSnap.at);

        if (remoteState && remoteIsNewer) {
      // Merge so nothing changed on this device is lost by a remote update.
      const merged = mergeStates(local, remoteState);
      if (!sameData(merged, local)) {
        saveSyncBackup(local);
        applyRemote(merged);
      } else {
        // Nothing to apply. Still remember what the cloud holds, so the next change can be compared.
        writeJson(SNAPSHOT_KEY, { at: row.updated_at, userId: user.id, state: plainState(remoteState) });
      }
      await pushRemote(c, user, getState());
    } else if (!remoteState) {
      // First device on this account: start the cloud copy from what is here.
      await pushRemote(c, user, local);
    } else if (localChangedSinceLastSync) {
      // This device changed after the last sync: merge with the cloud copy, then upload.
      const merged = mergeStates(local, remoteState);
      if (!sameData(merged, local)) applyRemote(merged);
      await pushRemote(c, user, getState());
    } else if (row.updated_at !== localSnap.at) {
      // Same content as last sync but the cloud row changed (another device synced): remember it.
      writeJson(SNAPSHOT_KEY, { at: row.updated_at, userId: user.id, state: plainState(remoteState) });
    }
    return { ok: true, merged: !!remoteState && remoteIsNewer };
  } catch (err) {
    setStatus({ error: err.message || 'Sync did not finish. Your data is still on this device.' });
    return { ok: false, error: err.message || 'Sync did not finish.' };
  } finally {
    syncing = false;
    setStatus({ busy: false });
  }
}

/** Call after any local change. Push is debounced. */
export function enablePush() {
  clearTimeout(pushTimer);
  if (!status.configured || !status.signedIn) return;
  pushTimer = setTimeout(() => { pushTimer = null; syncNow({ silent: true }); }, 1200);
}

export function startPolling() {
  clearInterval(pollTimer);
  if (!status.configured || !status.signedIn) return;
  pollTimer = setInterval(() => { if (document.visibilityState === 'visible') syncNow({ silent: true }); }, 30000);
}

export async function startSync(opts = {}) {
  if (started) return;
  started = true;
  onChange = opts.onChange || onChange;
  getState = opts.getState || getState;
  applyRemote = opts.applyRemote || applyRemote;
  await loadSyncConfig();
  if (!status.configured) { emit(); return; }
  try {
    const c = await getClient();
    c.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED') {
        refreshStatusFromSession().then(() => {
          if (status.signedIn) { startPolling(); enablePush(); syncNow({ silent: true }); }
          emit();
        });
      }
      if (event === 'SIGNED_OUT') { status.signedIn = false; status.email = ''; stopTimers(); emit(); }
    });
    await refreshStatusFromSession();
    if (status.signedIn) { startPolling(); syncNow({ silent: true }); }
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && status.signedIn) syncNow({ silent: true }); });
    window.addEventListener('online', () => { if (status.signedIn) syncNow({ silent: true }); });
  } catch (err) {
    status.error = err.message || '';
  }
  emit();
}

/** Restore the local backup kept before the last remote change. */
export async function revertLastSync() {
  const backup = getSyncBackup();
  if (!backup?.state) return { ok: false, message: 'There is no sync backup to restore.' };
  const prev = getState();
  applyRemote(JSON.parse(JSON.stringify(backup.state)));
  clearSyncBackup();
  // If signed in, share the revert too. Keep the pre-revert state as the new backup
  // so the revert can itself be undone.
  if (status.configured && status.signedIn) {
    saveSyncBackup(prev);
    try {
      const c = await getClient();
      const { user } = await fetchRemote(c);
      await pushRemote(c, user, getState());
    } catch { /* keep the local revert even if offline */ }
  }
  return { ok: true, message: 'Restored your planner from the sync backup.' };
}

/** Turn sync fully off on this device. Data stays local. Reversible by signing in again. */
export function turnOffSync() {
  stopTimers();
  status.signedIn = false; status.email = ''; status.error = '';
  try { localStorage.removeItem(SNAPSHOT_KEY); } catch { /* ignore */ }
  if (client) { try { client.auth.signOut({ scope: 'local' }); } catch { /* ignore */ } }
  emit();
  return { ok: true, message: 'Sync is off. Your planner stays on this device.' };
}

/** For tests: reset module state without touching local data. */
export function resetSyncForTests() {
  stopTimers();
  client = null;
  started = false;
  syncing = false;
  config = { url: '', anonKey: '' };
  status = { enabled: false, configured: false, signedIn: false, email: '', lastSyncAt: 0, error: '', busy: false };
}

/** True when a sync config exists. */
export function syncAvailable() { return status.configured; }
