// Meadow Planner — optional automatic sync (Supabase) with local backup safety.
// Sync is off by default. It only runs after the user signs in with email on
// each device. All planner data stays in localStorage; this module copies it
// to the cloud and merges changes back, keeping a backup so any sync can be
// undone. The whole feature can be removed by deleting this file, the sync
// card in Settings, the calls in main.js, and supabase-schema.sql.
import { uid, reconcileRestoredState, SYNC_ARRAYS } from './core.js';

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

/** Shallow copy without the top-level sync bookkeeping fields. */
function withoutMeta(state) {
  const copy = { ...(state || {}) };
  delete copy.updatedAt;
  delete copy.rev;
  return copy;
}

function canonical(state) {
  return JSON.stringify(withoutMeta(state));
}

/** Text used to compare planner states for sync. The focus timer runs on each
 *  device on its own, so it must not make two matching planners look different. */
function comparable(state) {
  const copy = withoutMeta(state);
  delete copy.focusTimer;
  return JSON.stringify(copy);
}

/** Short fingerprint of a whole planner state. Used to remember what was last
 *  pushed without keeping a second full copy (with photos) in localStorage. */
function stateSig(state) {
  const text = comparable(state);
  let h = 2166136261, g = 5381;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    h ^= c; h = Math.imul(h, 16777619);
    g = (Math.imul(g, 33) + c) >>> 0;
  }
  return `${text.length}:${(h >>> 0).toString(16)}:${g.toString(16)}`;
}

function friendlySyncError(err) {
  const m = String((err && err.message) || '');
  if (!m || /failed to fetch|networkerror|network request failed|load failed|fetch/i.test(m)) return 'Could not reach sync. Your data is still on this device.';
  return m;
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
  missedTasks: ['t-review', 't-legs', 't-email', 't-read', 't-ochem', 't-call', 't-meal', 't-library'],
  events: ['e-lec', 'e-lunch', 'e-legs', 'e-wind', 'e-lib1', 'e-run', 'e-coffee1', 'e-ochem', 'e-upper', 'e-review', 'e-dinner', 'e-pilates', 'e-coffee2', 'e-deep', 'e-full', 'e-yoga', 'e-dentist'],
  habits: ['h-stretch', 'h-phone', 'h-read', 'h-lights', 'h-walk'],
  workouts: ['w-lower', 'w-upper', 'w-pull', 'w-yoga', 'w-push', 'w-run'],
  studySessions: ['s-seed-0', 's-seed-1', 's-seed-2', 's-seed-3'],
  decks: ['d-cell', 'd-spanish'],
  goals: ['g-gym', 'g-study', 'g-books', 'g-save'],
  journal: ['j-1', 'j-2', 'j-3'],
  books: ['b-overstory', 'b-braiding', 'b-atomic', 'b-piranesi'],
  expenses: ['x-1', 'x-2', 'x-3', 'x-4', 'x-5', 'x-6', 'x-7', 'x-8', 'x-9'],
  bills: ['bill-phone', 'bill-music', 'bill-gym'],
  notes: ['n-1', 'n-2', 'n-3', 'n-reading-1', 'n-reading-2'],
  webLinks: ['web-schoology', 'web-drive', 'web-notion', 'web-khan', 'web-desmos']
};
const SAMPLE_KEY = { task: 'tasks', habit: 'habits', workout: 'workouts', study: 'studySessions', deck: 'decks', bill: 'bills' };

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
  const a = local && typeof local === 'object' && !Array.isArray(local) ? local : {};
  const b = remote && typeof remote === 'object' && !Array.isArray(remote) ? remote : {};
  const out = { ...b };
  for (const key of Object.keys(a)) {
    const l = a[key];
    const r = out[key];
    if (r == null) out[key] = l;
    else if (typeof l === 'number' && typeof r === 'number') out[key] = Math.max(l, r);
    else out[key] = r;
  }
  return out;
}

/** Water and sleep can go down as well as up. The side with the newer edit
 *  for that day wins; days without an edit mark keep the old highest value. */
function mergeWellnessMap(localMap, remoteMap, localMarks, remoteMarks, key) {
  const a = localMap && typeof localMap === 'object' && !Array.isArray(localMap) ? localMap : {};
  const b = remoteMap && typeof remoteMap === 'object' && !Array.isArray(remoteMap) ? remoteMap : {};
  const lm = localMarks && typeof localMarks === 'object' ? localMarks : {};
  const rm = remoteMarks && typeof remoteMarks === 'object' ? remoteMarks : {};
  const out = {};
  for (const day of new Set([...Object.keys(a), ...Object.keys(b)])) {
    const l = a[day];
    const r = b[day];
    if (l == null) { out[day] = r; continue; }
    if (r == null) { out[day] = l; continue; }
    const lt = Number(lm[`${key}:${day}`]) || 0;
    const rt = Number(rm[`${key}:${day}`]) || 0;
    if (lt || rt) out[day] = rt > lt ? r : l;
    else if (typeof l === 'number' && typeof r === 'number') out[day] = Math.max(l, r);
    else out[day] = r;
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

/** A day's Big 3 is at most three tasks. If two devices each picked three
 *  different tasks before syncing, keep the three most recently chosen and
 *  clear the rest (same order on both devices). */
function normalizeTop3Picks(tasks) {
  const groups = new Map();
  for (const task of tasks || []) {
    if (!task || !task.top3Date) continue;
    const key = String(task.top3Date);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(task);
  }
  for (const list of groups.values()) {
    if (list.length <= 3) continue;
    list.sort((a, b) => (stampOf(b) - stampOf(a)) || String(a.id || '').localeCompare(String(b.id || '')));
    for (const extra of list.slice(3)) extra.top3Date = null;
  }
  return tasks;
}

/** Merge each bill's monthly paid marks from both devices, even when the
 *  newer copy of the bill came from only one side. A later un-pay mark
 *  (`paidOff`) beats an older paid mark; a newer paid mark beats an older
 *  un-pay mark. This keeps one device's payment or bill edit from erasing
 *  the other device's change. */
function mergeBillPaidMarks(localBills, remoteBills, mergedBills) {
  const toMap = (list) => new Map((list || []).filter((b) => b && b.id).map((b) => [b.id, b]));
  const lMap = toMap(localBills), rMap = toMap(remoteBills);
  return (mergedBills || []).map((bill) => {
    if (!bill || !bill.id) return bill;
    const l = lMap.get(bill.id) || {}, r = rMap.get(bill.id) || {};
    const lp = l.paid && typeof l.paid === 'object' ? l.paid : {};
    const rp = r.paid && typeof r.paid === 'object' ? r.paid : {};
    const lo = l.paidOff && typeof l.paidOff === 'object' ? l.paidOff : {};
    const ro = r.paidOff && typeof r.paidOff === 'object' ? r.paidOff : {};
    const months = new Set([...Object.keys(lp), ...Object.keys(rp), ...Object.keys(lo), ...Object.keys(ro)]);
    const paid = {}, paidOff = {};
    for (const month of months) {
      const paidAt = Math.max(Number(lp[month]) || 0, Number(rp[month]) || 0);
      const offAt = Math.max(Number(lo[month]) || 0, Number(ro[month]) || 0);
      if (paidAt > 0 || offAt > 0) {
        if (paidAt >= offAt) paid[month] = paidAt; else paidOff[month] = offAt;
      } else if (month in lp || month in rp) {
        paid[month] = lp[month] || rp[month] || true;
      }
    }
    const next = { ...bill, paid };
    if (Object.keys(paidOff).length) next.paidOff = paidOff; else delete next.paidOff;
    return next;
  });
}

/** Time of one day's tick. Newer copies store the tick time; older copies
 *  stored just "true", so use the habit's own edit time for those. */
function tickTime(value, fallback) {
  if (!value) return null;
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  return fallback;
}

/** Habit ticks are kept per day and compared one day at a time. A tick on
 *  another day never changes whether this day is ticked. An untick writes a
 *  mark (habitday:<habitId>:<day>); a tick at or before that mark stays off,
 *  and a later tick on this day wins. */
function mergeHabitTicks(localHabits = [], remoteHabits = [], mergedHabits = [], tombstones = {}) {
  const localById = new Map((localHabits || []).map((h) => [h.id, h]));
  const remoteById = new Map((remoteHabits || []).map((h) => [h.id, h]));
  return (mergedHabits || []).map((habit) => {
    if (!habit || !habit.id) return habit;
    const l = localById.get(habit.id);
    const r = remoteById.get(habit.id);
    if (!l || !r) return habit;
    const fallback = stampOf(habit);
    const lDone = l.completions || {};
    const rDone = r.completions || {};
    const completions = {};
    const days = new Set([...Object.keys(lDone), ...Object.keys(rDone)]);
    for (const day of days) {
      const lVal = lDone[day];
      const rVal = rDone[day];
      const lTime = tickTime(lVal, fallback);
      const rTime = tickTime(rVal, fallback);
      let value = null;
      let time = null;
      if (lVal && rVal) {
        if (rTime > lTime) { value = rVal; time = rTime; }
        else { value = lVal; time = lTime; }
      } else if (lVal) { value = lVal; time = lTime; }
      else if (rVal) { value = rVal; time = rTime; }
      if (value == null) continue;
      const mark = Number(tombstones[`habitday:${habit.id}:${day}`]) || 0;
      if (mark && !(time > mark)) continue;
      completions[day] = value;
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
  // Day plan blocks were retired in favour of to-dos; never carry the old key through a merge.
  delete out.planBlocks;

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
  out.bioCourse = mergeBioCourse(L.bioCourse, R.bioCourse);
  {
    const lw = L.wellness && typeof L.wellness === 'object' ? L.wellness : {};
    const rw = R.wellness && typeof R.wellness === 'object' ? R.wellness : {};
    const lMarks = lw.updated && typeof lw.updated === 'object' && !Array.isArray(lw.updated) ? lw.updated : {};
    const rMarks = rw.updated && typeof rw.updated === 'object' && !Array.isArray(rw.updated) ? rw.updated : {};
    const mergedMarks = mergeMaps(lMarks, rMarks);
    out.wellness = {
      water: mergeWellnessMap(lw.water, rw.water, lMarks, rMarks, 'water'),
      sleep: mergeWellnessMap(lw.sleep, rw.sleep, lMarks, rMarks, 'sleep'),
      breathing: mergeMaps(lw.breathing, rw.breathing)
    };
    if (Object.keys(mergedMarks).length) out.wellness.updated = mergedMarks;
  }
  out.focusTimer = { ...(R.focusTimer || {}), ...(L.focusTimer || {}) };

  // Deletion marks: a removed item stays removed on every device unless a
  // newer edit brings it back. Marks are kept with the newest time.
  out.tombstones = {};
  for (const marks of [R.tombstones, L.tombstones]) {
    for (const [key, ts] of Object.entries(marks || {})) {
      out.tombstones[key] = Math.max(Number(out.tombstones[key]) || 0, Number(ts) || 0);
    }
  }
  for (const key of SYNC_ARRAYS) {
    out[key] = mergeArrays(L[key], R[key]);
  }
  // A to-do marked missed on one device and kept, completed or edited on another
  // can land in both lists. Keep the newer copy and mark the other as gone.
  {
    const missedById = new Map((out.missedTasks || []).filter((t) => t && t.id).map((t) => [t.id, t]));
    for (const task of out.tasks || []) {
      if (!task || !task.id) continue;
      const missed = missedById.get(task.id);
      if (!missed) continue;
      const taskTime = Math.max(stampOf(task), Number(task.missedAt) || 0);
      const missTime = Math.max(stampOf(missed), Number(missed.missedAt) || 0);
      if (missTime >= taskTime) {
        const key = `tasks:${task.id}`;
        out.tombstones[key] = Math.max(Number(out.tombstones[key]) || 0, missTime);
      } else {
        const key = `missedTasks:${task.id}`;
        out.tombstones[key] = Math.max(Number(out.tombstones[key]) || 0, taskTime);
      }
    }
  }
  out.habits = mergeHabitTicks(L.habits, R.habits, out.habits, out.tombstones);
  for (const key of SYNC_ARRAYS) {
    out[key] = out[key].filter((item) => {
      if (!item || !item.id) return true;
      const mark = `${key}:${item.id}`;
      const ts = out.tombstones[mark];
      if (!ts) return true;
      if (stampOf(item) > ts) { delete out.tombstones[mark]; return true; }
      return false;
    });
  }
  normalizeTop3Picks(out.tasks);
  out.bills = mergeBillPaidMarks(L.bills, R.bills, out.bills);
  out.activeDays = [...new Set([...(L.activeDays || []), ...(R.activeDays || [])])].sort();
  out.coveredDates = [...new Set([...(L.coveredDates || []), ...(R.coveredDates || [])])].sort();
  out.activeDayCount = Math.max(Number(L.activeDayCount) || 0, Number(R.activeDayCount) || 0, out.activeDays.length);
  // Day-off tokens: a device's saved count plus the days it covered is what
  // it has banked. Take the larger banked count (so a token or a covered day
  // from either device counts), take away the covered days now shared by
  // both, and keep the result in the 0..5 range. This gives the same answer
  // on both devices and keeps all 5 saved days at the cap.
  const lCovered = new Set(L.coveredDates || []).size;
  const rCovered = new Set(R.coveredDates || []).size;
  const banked = Math.max((Number(L.freeDays) || 0) + lCovered, (Number(R.freeDays) || 0) + rCovered);
  out.freeDays = Math.max(0, Math.min(5, banked - out.coveredDates.length));
  out.xp = Math.max(Number(L.xp) || 0, Number(R.xp) || 0);
  out.createdAt = Math.min(Number(L.createdAt) || 0, Number(R.createdAt) || 0) || L.createdAt;
  out.lastBackupAt = newerStamp(L.lastBackupAt, R.lastBackupAt);
  out.version = L.version;
  return out;
}

/** Merge the biology course: keep both devices' progress without losing any work. */
function mergeBioCourse(local, remote) {
  const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
  if (!isObj(local)) return isObj(remote) ? remote : (remote ?? local ?? null);
  if (!isObj(remote)) return local;
  const out = { ...remote, ...local };
  out.xp = Math.max(Number(local.xp) || 0, Number(remote.xp) || 0);
  out.best = Math.max(Number(local.best) || 0, Number(remote.best) || 0);
  const lDay = String(local.lastDay || '');
  const rDay = String(remote.lastDay || '');
  if (rDay > lDay) { out.lastDay = rDay; out.streak = Number(remote.streak) || 0; }
  else { out.lastDay = lDay; out.streak = Number(local.streak) || 0; }
  out.best = Math.max(out.best, out.streak);
  const ld = isObj(local.daily) ? local.daily : {};
  const rd = isObj(remote.daily) ? remote.daily : {};
  out.daily = String(ld.day || '') >= String(rd.day || '') ? { ...rd, ...ld } : { ...ld, ...rd };
  const unlocked = {};
  for (const src of [remote.unlocked, local.unlocked]) {
    if (!isObj(src)) continue;
    for (const [k, v] of Object.entries(src)) {
      if (!v) continue;
      unlocked[k] = unlocked[k] === 'jump' || v === 'jump' ? 'jump' : (unlocked[k] || v);
    }
  }
  out.unlocked = unlocked;
  const units = isObj(remote.units) ? { ...remote.units } : {};
  if (isObj(local.units)) {
    for (const [k, lu] of Object.entries(local.units)) {
      const ru = units[k];
      if (!isObj(ru) || !isObj(lu)) { units[k] = lu || ru; continue; }
      const lc = isObj(lu.checkpoint) ? lu.checkpoint : {};
      const rc = isObj(ru.checkpoint) ? ru.checkpoint : {};
      units[k] = {
        ...ru, ...lu, done: !!(ru.done || lu.done),
        checkpoint: {
          passed: !!(lc.passed || rc.passed),
          best: Math.max(Number(lc.best) || 0, Number(rc.best) || 0),
          attempts: Math.max(Number(lc.attempts) || 0, Number(rc.attempts) || 0),
          xp: Math.max(Number(lc.xp) || 0, Number(rc.xp) || 0),
        },
      };
    }
  }
  out.units = units;
  const lessons = isObj(remote.lessons) ? { ...remote.lessons } : {};
  if (isObj(local.lessons)) {
    for (const [k, ll] of Object.entries(local.lessons)) {
      const rl = lessons[k];
      if (!isObj(rl) || !isObj(ll)) { lessons[k] = ll || rl; continue; }
      lessons[k] = {
        ...rl, ...ll, done: !!(rl.done || ll.done),
        times: Math.max(Number(rl.times) || 0, Number(ll.times) || 0),
        best: Math.max(Number(rl.best) || 0, Number(ll.best) || 0),
        xp: Math.max(Number(rl.xp) || 0, Number(ll.xp) || 0),
        last: String(ll.last || '') >= String(rl.last || '') ? ll.last : rl.last,
      };
    }
  }
  out.lessons = lessons;
  const mastery = isObj(remote.mastery) ? { ...remote.mastery } : {};
  if (isObj(local.mastery)) {
    for (const [k, lm] of Object.entries(local.mastery)) {
      const rm = mastery[k];
      if (!isObj(lm)) continue;
      if (!isObj(rm)) { mastery[k] = lm; continue; }
      const lb = Number(lm.box) || 0, rb = Number(rm.box) || 0;
      if (lb > rb) mastery[k] = lm;
      else if (rb > lb) mastery[k] = rm;
      else mastery[k] = String(lm.due || '') >= String(rm.due || '') ? lm : rm;
    }
  }
  out.mastery = mastery;
  const mistakes = isObj(remote.mistakes) ? { ...remote.mistakes } : {};
  if (isObj(local.mistakes)) {
    for (const [k, lx] of Object.entries(local.mistakes)) {
      const rx = mistakes[k];
      if (!isObj(lx)) continue;
      if (!isObj(rx)) { mistakes[k] = lx; continue; }
      mistakes[k] = {
        n: Math.max(Number(lx.n) || 0, Number(rx.n) || 0),
        last: String(lx.last || '') >= String(rx.last || '') ? lx.last : rx.last,
      };
    }
  }
  out.mistakes = mistakes;
  const la = isObj(local.active) ? local.active : null;
  const ra = isObj(remote.active) ? remote.active : null;
  const lT = Number(local.activeAt) || 0;
  const rT = Number(remote.activeAt) || 0;
  if (lT > rT) out.active = la;
  else if (rT > lT) out.active = ra;
  else out.active = la || ra || null;
  out.activeAt = Math.max(lT, rT);
  // Lifetime answer stats: keep the highest count from either device.
  const lStats = isObj(local.stats) ? local.stats : {};
  const rStats = isObj(remote.stats) ? remote.stats : {};
  const answered = Math.max(Number(lStats.answered) || 0, Number(rStats.answered) || 0);
  const correct = Math.max(Number(lStats.correct) || 0, Number(rStats.correct) || 0);
  out.stats = { answered, correct: Math.min(answered, correct) };
  // Daily quests: the latest day wins; on the same day keep the best counters and any claim.
  const lQuest = isObj(local.quests) ? local.quests : null;
  const rQuest = isObj(remote.quests) ? remote.quests : null;
  if (lQuest && rQuest) {
    const lqDay = String(lQuest.day || '');
    const rqDay = String(rQuest.day || '');
    if (lqDay > rqDay) out.quests = lQuest;
    else if (rqDay > lqDay) out.quests = rQuest;
    else {
      const claimed = {};
      for (const src of [rQuest.claimed, lQuest.claimed]) {
        if (!isObj(src)) continue;
        for (const [k, v] of Object.entries(src)) if (v) claimed[k] = true;
      }
      out.quests = {
        day: lqDay,
        xp: Math.max(Number(lQuest.xp) || 0, Number(rQuest.xp) || 0),
        answered: Math.max(Number(lQuest.answered) || 0, Number(rQuest.answered) || 0),
        correct: Math.max(Number(lQuest.correct) || 0, Number(rQuest.correct) || 0),
        sessions: Math.max(Number(lQuest.sessions) || 0, Number(rQuest.sessions) || 0),
        claimed,
      };
    }
  } else if (lQuest || rQuest) {
    out.quests = lQuest || rQuest;
  }
  return out;
}

function sameData(a, b) { return comparable(a) === comparable(b); }

/** Keep the later of two saved times, even if one is a number and one is text. */
function newerStamp(a, b) {
  if (a == null) return b ?? null;
  if (b == null) return a;
  const ta = typeof a === 'number' ? a : Date.parse(a);
  const tb = typeof b === 'number' ? b : Date.parse(b);
  if (!Number.isFinite(ta)) return b;
  if (!Number.isFinite(tb)) return a;
  return tb > ta ? b : a;
}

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
  writeJson(SNAPSHOT_KEY, { at: now, userId: user.id, sig: stateSig(clean) });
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
    // Older copies kept a full state in the snapshot. Turn it into a short
    // fingerprint once, so the old copy is not kept in storage any more.
    if (localSnap && !localSnap.sig && localSnap.state) {
      localSnap.sig = stateSig(localSnap.state);
      writeJson(SNAPSHOT_KEY, { at: localSnap.at, userId: localSnap.userId, sig: localSnap.sig });
    }
    const sameUserSnap = !!(localSnap && localSnap.userId === user.id);
    const snapSig = localSnap ? (localSnap.sig || '') : '';

    // Read this device again, in case the user changed something while we waited.
    local = readLocal();
    const localChangedSinceLastSync = sameUserSnap ? stateSig(local) !== snapSig : true;
    const snapAt = localSnap ? localSnap.at : null;
    const remoteIsNewer = !!remoteState && (!sameUserSnap || !sameMoment(row.updated_at, snapAt));

    // Remember that this device already matches the cloud copy, without a new upload.
    const markInSync = (at) => {
      writeJson(SNAPSHOT_KEY, { at, userId: user.id, sig: stateSig(readLocal()) });
      setStatus({ lastSyncAt: Date.now(), error: '' });
    };

    if (remoteState && remoteIsNewer) {
      // Merge so nothing changed on this device is lost by a remote update.
      const merged = mergeStates(local, remoteState);
      if (!sameData(merged, local)) {
        saveSyncBackup(local);
        applyRemote(merged);
      }
      // Upload only when this device adds something the cloud does not have.
      // If the cloud copy already holds the merge, just remember it. This
      // stops two devices from pushing the same planner back and forth.
      if (!sameData(merged, remoteState)) {
        await pushRemote(c, user, readLocal());
        result = { ok: true, merged: true };
      } else {
        markInSync(row.updated_at);
        result = { ok: true, merged: true };
      }
    } else if (!remoteState) {
      // First device on this account: start the cloud copy from what is here.
      await pushRemote(c, user, readLocal());
    } else if (localChangedSinceLastSync) {
      // This device changed after the last sync: merge with the cloud copy, then upload.
      const merged = mergeStates(local, remoteState);
      if (!sameData(merged, local)) {
        saveSyncBackup(local);
        applyRemote(merged);
      }
      if (!sameData(merged, remoteState)) await pushRemote(c, user, readLocal());
      else markInSync(row.updated_at);
    }

    // If this device changed while we were pushing, do one more pass soon.
    const snapNow = readJson(SNAPSHOT_KEY, null);
    const snapNowSig = snapNow ? (snapNow.sig || (snapNow.state ? stateSig(snapNow.state) : '')) : '';
    const nowSig = stateSig(readLocal());
    if (!snapNow || snapNowSig !== nowSig) syncAgain = true;
  } catch (err) {
    const message = friendlySyncError(err);
    result = { ok: false, error: message };
    setStatus({ error: message });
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
  // Make the old copy safe for sync before it goes back: items that leave
  // this device get deletion marks so they stay gone on the other devices,
  // and items that come back get a fresh edit time so they survive.
  const current = getState();
  const reconciled = current ? reconcileRestoredState(current, backup.state) : backup.state;
  const restored = plainState(stripSampleState(reconciled));
  applyRemote(JSON.parse(JSON.stringify(restored)));
  clearSyncBackup();
  if (status.configured && status.signedIn) {
    try {
      const c = await getClient();
      const { user } = await fetchRemote(c);
      // Push the state the app actually holds (after its own streak check).
      await pushRemote(c, user, getState() || restored);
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

/** For tests: connect a fake client with a signed-in user, without loading
 *  the config file or starting timers. */
export function connectForTests(opts = {}) {
  stopTimers();
  if (opts.client) client = opts.client;
  if (opts.getState) getState = opts.getState;
  if (opts.applyRemote) applyRemote = opts.applyRemote;
  if (opts.onChange) onChange = opts.onChange;
  config = { url: 'https://test.supabase.co', anonKey: 'test' };
  status = { enabled: false, configured: true, signedIn: true, email: 'test@example.com', lastSyncAt: 0, error: '', busy: false };
  syncing = false;
  syncAgain = false;
  return { syncNow, enablePush, syncStatus };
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
