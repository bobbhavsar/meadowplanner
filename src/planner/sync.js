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
let syncAgain = false;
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
   SAMPLE DATA
   The demo week that new installs start with has fixed ids. It must
   never be copied to the cloud or merged back from the cloud.
   ============================================================ */
const SAMPLE_IDS = {
  tasks: ['t-review', 't-legs', 't-email', 't-read', 't-ochem', 't-call', 't-meal', 't-library'],
  events: ['e-lec', 'e-lunch', 'e-legs', 'e-wind', 'e-lib1', 'e-run', 'e-coffee1', 'e-ochem', 'e-upper', 'e-review', 'e-dinner', 'e-pilates', 'e-coffee2', 'e-deep', 'e-full', 'e-yoga', 'e-dentist'],
  habits: ['h-stretch', 'h-phone', 'h-read', 'h-lights', 'h-walk'],
  workouts: ['w-lower', 'w-upper', 'w-pull', 'w-yoga', 'w-push', 'w-run'],
  studySessions: ['s-seed-0', 's-seed-1', 's-seed-2', 's-seed-3'],
  decks: ['d-cell', 'd-spanish'],
  goals: ['g-gym', 'g-study', 'g-books', 'g-save'],
  journal: ['j-1', 'j-2', 'j-3'],
  books: ['b-overstory', 'b-braiding', 'b-atomic', 'b-piranesi'],
  expenses: ['x-1', 'x-2', 'x-3', 'x-4', 'x-5', 'x-6', 'x-7', 'x-8', 'x-9'],
  notes: ['n-1', 'n-2', 'n-3']
};
const SAMPLE_KEY = { task: 'tasks', habit: 'habits', workout: 'workouts', study: 'studySessions', deck: 'decks' };

/** Return a deep copy of the state with all demo/sample items removed. */
export function stripSampleState(state) {
  const copy = JSON.parse(JSON.stringify(state || {}));
  const removed = new Set();
  for (const key of Object.keys(SAMPLE_IDS)) {
    const ids = new Set(SAMPLE_IDS[key]);
    if (Array.isArray(copy[key])) {
      copy[key] = copy[key].filter((item) => {
        if (item && ids.has(item.id)) { removed.add(item.id); return false; }
        return true;
      });
    }
  }
  if (copy.xpLog && typeof copy.xpLog === 'object') {
    for (const k of Object.keys(copy.xpLog)) {
      const [kind, id] = String(k).split(':');
      if (!id) continue;
      if ((SAMPLE_KEY[kind] && SAMPLE_IDS[SAMPLE_KEY[kind]].includes(id)) || removed.has(id)) delete copy.xpLog[k];
    }
  }
  return copy;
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

/** Time of the last real edit. Only numeric times and full date-times count.
 *  A plain day like "2026-12-31" is a due date, not an edit, so a future
 *  due date can never undo a deletion. */
function stampOf(item) {
  if (!item || typeof item !== 'object') return 0;
  let max = 0;
  for (const key of ['updatedAt', 'completedAt', 'createdAt']) {
    const v = item[key];
    if (typeof v === 'number' && Number.isFinite(v)) max = Math.max(max, v);
    else if (typeof v === 'string' && v.includes('T')) { const p = Date.parse(v); if (Number.isFinite(p)) max = Math.max(max, p); }
  }
  return max;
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

/** Habit ticks are kept per day. Join both sides so a tick on one device
 *  is never lost when the other device ticked a different day. An untick
 *  writes a mark (habitday:<habitId>:<day>) so it stays off, unless a newer
 *  tick on another device is made after the mark. */
function mergeHabitTicks(localHabits = [], remoteHabits = [], mergedHabits = [], tombstones = {}) {
  const localById = new Map((localHabits || []).map((h) => [h.id, h]));
  const remoteById = new Map((remoteHabits || []).map((h) => [h.id, h]));
  return (mergedHabits || []).map((habit) => {
    if (!habit || !habit.id) return habit;
    const l = localById.get(habit.id);
    const r = remoteById.get(habit.id);
    if (!l || !r) return habit;
    const completions = { ...(r.completions || {}) };
    for (const [day, done] of Object.entries(l.completions || {})) {
      if (done) completions[day] = true;
      else if (!(day in completions)) completions[day] = done;
    }
    const edited = stampOf(habit);
    for (const day of Object.keys(completions)) {
      const mark = Number(tombstones[`habitday:${habit.id}:${day}`]) || 0;
      if (mark && !(edited > mark)) delete completions[day];
    }
    return { ...habit, completions };
  });
}

/** Merge two planner states. Local values win ties, arrays are combined by id. */
export function mergeStates(local, remote) {
  if (!remote || typeof remote !== 'object') return plainState(stripSampleState(local));
  const L = plainState(stripSampleState(local));
  const R = plainState(stripSampleState(remote));
  const out = { ...R, ...L };

  // The profile changed on both sides: keep the newer edit.
  {
    const lp = L.profile || {};
    const rp = R.profile || {};
    const lTime = Number(lp.updatedAt) || 0;
    const rTime = Number(rp.updatedAt) || 0;
    out.profile = rTime > lTime ? { ...lp, ...rp } : { ...rp, ...lp };
  }
  out.xpLog = mergeMaps(L.xpLog, R.xpLog);
  out.booksPagesLog = mergeMaps(L.booksPagesLog, R.booksPagesLog);
  out.wellness = {
    water: mergeMaps(L.wellness?.water, R.wellness?.water),
    sleep: mergeMaps(L.wellness?.sleep, R.wellness?.sleep),
    breathing: mergeMaps(L.wellness?.breathing, R.wellness?.breathing)
  };
  out.focusTimer = { ...(R.focusTimer || {}), ...(L.focusTimer || {}) };

  // Deletion marks: a removed item stays removed on every device unless a
  // newer edit brings it back. Marks are kept with the newest time.
  out.tombstones = {};
  for (const marks of [R.tombstones, L.tombstones]) {
    for (const [key, ts] of Object.entries(marks || {})) {
      out.tombstones[key] = Math.max(Number(out.tombstones[key]) || 0, Number(ts) || 0);
    }
  }
  for (const key of ['tasks', 'events', 'habits', 'workouts', 'studySessions', 'decks', 'goals', 'journal', 'books', 'expenses', 'notes', 'resets']) {
    out[key] = mergeArrays(L[key], R[key]);
  }
  out.habits = mergeHabitTicks(L.habits, R.habits, out.habits, out.tombstones);
  for (const key of ['tasks', 'events', 'habits', 'workouts', 'studySessions', 'decks', 'goals', 'journal', 'books', 'expenses', 'notes', 'resets']) {
    out[key] = out[key].filter((item) => {
      if (!item || !item.id) return true;
      const mark = `${key}:${item.id}`;
      const ts = out.tombstones[mark];
      if (!ts) return true;
      if (stampOf(item) > ts) { delete out.tombstones[mark]; return true; }
      return false;
    });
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

/** Compare two database times. Postgres returns microseconds and a +00:00
 *  offset, while the browser sends milliseconds and a Z. Same moment, but
 *  not the same text. Treat times within 1.5 s as equal. */
function sameMoment(a, b) {
  const x = Date.parse(a);
  const y = Date.parse(b);
  if (Number.isFinite(x) && Number.isFinite(y)) return Math.abs(x - y) < 1500;
  return a === b;
}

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
    syncNow({ silent: true });
    emit();
    return { ok: true, message: 'Signed in. Sync is on.' };
  } catch {
    return { ok: false, message: 'Could not reach sync. Check your connection.' };
  }
}

/** Start sign-in with a Google account. The page leaves for Google, then
 *  comes back signed in; startSync picks up the session on return. */
export async function signInWithGoogle() {
  if (!status.configured) return { ok: false, message: 'Sync is not set up on this site yet.' };
  try {
    const c = await getClient();
    const redirectTo = location.origin + location.pathname;
    const { error } = await c.auth.signInWithOAuth({ provider: 'google', options: { redirectTo } });
    if (error) return { ok: false, message: error.message || 'Could not start Google sign-in.' };
    return { ok: true };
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
  const clean = plainState(stripSampleState(state));
  const row = { user_id: user.id, state: clean, updated_at: now, device: deviceId() };
  const { error } = await c.from('meadow_planner').upsert(row, { onConflict: 'user_id' });
  if (error) throw new Error(error.message || 'Could not save to sync.');
  writeJson(SNAPSHOT_KEY, { at: now, userId: user.id, state: clean });
  setStatus({ lastSyncAt: Date.now(), error: '' });
}

/** One full sync: pull remote, merge, apply to the app if needed, then push the result.
 *  Safe with edits made while a sync is running: the local copy is read again
 *  after every network wait, and a change made during the push starts a second
 *  pass. A sync asked for while one is running is queued, never dropped. */
export async function syncNow({ silent = false } = {}) {
  if (!status.configured || !status.signedIn) return { ok: false };
  if (syncing) { syncAgain = true; return { ok: false, queued: true }; }
  let local = getState();
  if (!local) return { ok: false };
  let c;
  try { c = await getClient(); } catch { return { ok: false }; }
  // Take demo/sample items out of this device right away. They are never synced.
  const cleanLocal = stripSampleState(local);
  if (canonical(cleanLocal) !== canonical(local)) {
    local = cleanLocal;
    applyRemote(JSON.parse(JSON.stringify(cleanLocal)));
  }
  const readLocal = () => {
    const current = getState() || local;
    const clean = stripSampleState(current);
    return plainState(clean);
  };
  syncing = true;
  if (!silent) setStatus({ busy: true });
  let result = { ok: true };
  try {
    const { user, row } = await fetchRemote(c);
    const remoteState = row?.state || null;
    const localSnap = readJson(SNAPSHOT_KEY, null);
    const sameUserSnap = localSnap && localSnap.userId === user.id;

    // Read this device again, in case the user changed something while we waited.
    local = readLocal();
    const localChangedSinceLastSync = sameUserSnap ? !sameData(localSnap.state, local) : true;
    const snapAt = localSnap ? localSnap.at : null;
    const remoteIsNewer = !!remoteState && (!sameUserSnap || !sameMoment(row.updated_at, snapAt));

    if (remoteState && remoteIsNewer) {
      // Merge so nothing changed on this device is lost by a remote update.
      const merged = mergeStates(local, remoteState);
      if (!sameData(merged, local)) {
        saveSyncBackup(local);
        applyRemote(merged);
      }
      await pushRemote(c, user, readLocal());
      result = { ok: true, merged: true };
    } else if (!remoteState) {
      // First device on this account: start the cloud copy from what is here.
      await pushRemote(c, user, readLocal());
    } else if (localChangedSinceLastSync) {
      // This device changed after the last sync: merge with the cloud copy, then upload.
      const merged = mergeStates(local, remoteState);
      if (!sameData(merged, local)) applyRemote(merged);
      await pushRemote(c, user, readLocal());
    }

    // If this device changed while we were pushing, do one more pass soon.
    const snapNow = readJson(SNAPSHOT_KEY, null);
    if (!snapNow || !sameData(snapNow.state, readLocal())) syncAgain = true;
  } catch (err) {
    result = { ok: false, error: err.message || 'Sync did not finish.' };
    setStatus({ error: err.message || 'Sync did not finish. Your data is still on this device.' });
  } finally {
    syncing = false;
    setStatus({ busy: false });
    if (syncAgain && status.signedIn) {
      syncAgain = false;
      setTimeout(() => { syncNow({ silent: true }); }, 250);
    } else {
      syncAgain = false;
    }
  }
  return result;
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
          if (status.signedIn) { startPolling(); syncNow({ silent: true }); }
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

/** Restore the backup kept before the last remote change, and make that
 *  restored copy the one in the cloud too. The backup is then used up,
 *  so an old copy with demo data cannot come back. */
export async function revertLastSync() {
  const backup = getSyncBackup();
  if (!backup?.state) return { ok: false, message: 'There is no sync backup to restore.' };
  const restored = plainState(stripSampleState(backup.state));
  applyRemote(JSON.parse(JSON.stringify(restored)));
  clearSyncBackup();
  if (status.configured && status.signedIn) {
    try {
      const c = await getClient();
      const { user } = await fetchRemote(c);
      await pushRemote(c, user, getState());
    } catch { /* keep the local revert even if offline */ }
  }
  return { ok: true, message: 'Restored your planner from the sync backup. The demo items are removed too.' };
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
