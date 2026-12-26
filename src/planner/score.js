// Meadow Planner — daily productivity score ("Daily momentum").
// Pure functions: give a state and a day key, get a 0–100 score with a
// breakdown per area (focus, movement, habits, to-dos, reading, reflection).
import { clamp, dateKey, studyMinutesOn, missedOnDay } from './core.js';

/* ============================================================
   TIERS
   ============================================================ */
export const SCORE_TIERS = [
  { key: 'resting', min: 0, name: 'Resting', icon: 'moon', color: '#8c8177', message: 'A quiet day. Rest is part of the rhythm.' },
  { key: 'seedling', min: 15, name: 'Seedling', icon: 'feather', color: '#7f9a76', message: 'A gentle start. Even one small thing counts.' },
  { key: 'sprouting', min: 40, name: 'Sprouting', icon: 'sparkle', color: '#6c86a3', message: 'Good motion. A little more and today really blooms.' },
  { key: 'rooted', min: 60, name: 'Rooted', icon: 'leaf', color: '#5d9284', message: 'A solid day. The small things added up.' },
  { key: 'flourishing', min: 75, name: 'Flourishing', icon: 'flower', color: '#bd8c45', message: 'Strong and steady. You gave today real care.' },
  { key: 'radiant', min: 90, name: 'Radiant', icon: 'sunrise', color: '#c9744c', message: 'A full, glowing day. Every part of you showed up.' }
];

function scoreTier(score) {
  const n = clamp(Math.round(Number(score) || 0), 0, 100);
  let found = SCORE_TIERS[0];
  for (const tier of SCORE_TIERS) if (n >= tier.min) found = tier;
  return found;
}

export function nextScoreTier(score) {
  const n = clamp(Math.round(Number(score) || 0), 0, 100);
  return SCORE_TIERS.find((t) => t.min > n) || null;
}

/* ============================================================
   DATE HELPERS
   ============================================================ */
/** Turn a date text or a timestamp into a local YYYY-MM-DD key. */
export function stampDayKey(value) {
  if (typeof value === 'number' && Number.isFinite(value)) return dateKey(new Date(value));
  if (typeof value === 'string') {
    const text = value.trim();
    if (!text) return '';
    if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return text;
    if (/^\d{4}-\d{2}-\d{2}T/.test(text)) {
      // A date-time with a zone (…Z or ±hh:mm) may fall on another local day.
      if (/(?:Z|[+-]\d{2}:?\d{2})$/i.test(text)) {
        const d = new Date(text);
        if (!Number.isNaN(d.getTime())) return dateKey(d);
      }
      return text.slice(0, 10);
    }
    if (/^\d{4}-\d{2}-\d{2}/.test(text)) return text.slice(0, 10);
    const n = Number(text);
    if (Number.isFinite(n) && n > 0) return dateKey(new Date(n));
  }
  return '';
}

function createdOnOrBefore(item, key) {
  const raw = item?.createdAt;
  if (raw == null || raw === '') return true;
  const k = stampDayKey(raw);
  return !k || k <= key;
}

/* ============================================================
   DAILY SCORE
   ============================================================ */
const WEIGHTS = { focus: 30, movement: 20, habits: 15, tasks: 15, reading: 10, reflect: 10 };

/**
 * Productivity score for one day.
 * Fixed weights add up to 100. Habits are left out (and the rest scaled up)
 * when no habits existed yet on that day, so a day is never capped just
 * because the person has no rituals set up.
 */
export function dailyScore(state, key) {
  const s = state || {};
  const day = /^\d{4}-\d{2}-\d{2}$/.test(String(key || '')) ? key : '';
  const profile = s.profile || {};

  // Focus: minutes studied or focused on that day against a daily pace.
  const weeklyGoal = clamp(Math.floor(Number(profile.weeklyStudyGoal) || 300), 30, 3000);
  const focusTarget = Math.max(10, Math.round((weeklyGoal / 7) * 10) / 10);
  const focusMin = Math.round(studyMinutesOn((s.studySessions || []).filter(Boolean), day) * 10) / 10;
  const focusPts = Math.round(WEIGHTS.focus * clamp(focusMin / focusTarget, 0, 1));

  // Movement: a logged workout on that day.
  const workouts = (s.workouts || []).filter((w) => w && w.date === day);
  const movementPts = workouts.length ? WEIGHTS.movement : 0;

  // Habits: share of rituals done that day (only habits that existed then).
  const habits = (s.habits || []).filter((h) => h && createdOnOrBefore(h, day));
  const habitsTotal = habits.length;
  const habitsDone = habits.filter((h) => !!(h.completions && h.completions[day])).length;
  const habitsApplicable = habitsTotal > 0;
  const habitsPts = habitsApplicable ? Math.round(WEIGHTS.habits * (habitsDone / habitsTotal)) : 0;

  // To-dos: tasks due or picked for the Big 3 that day, plus tasks finished that day.
  const taskRows = new Map();
  for (const t of s.tasks || []) {
    if (!t) continue;
    const due = t.due === day || t.top3Date === day;
    const completedKey = t.completedAt != null ? stampDayKey(t.completedAt) : '';
    const completed = completedKey ? completedKey === day : !!(t.done && due);
    if (!due && !completed) continue;
    const id = t.id || `row:${t.title || ''}:${due ? 'due' : 'done'}`;
    const prev = taskRows.get(id);
    if (prev) { prev.done = prev.done || t.done; } else taskRows.set(id, { due, done: t.done });
  }
  // A to-do marked as missed still counts as due that day, but never as done.
  for (const t of missedOnDay(s, day)) {
    const id = `missed:${t.id || t.title || ''}`;
    if (!taskRows.has(id)) taskRows.set(id, { due: true, done: false });
  }
  const tasksTotal = taskRows.size;
  const tasksDone = [...taskRows.values()].filter((r) => r.done).length;
  const tasksPts = tasksTotal ? Math.round(WEIGHTS.tasks * (tasksDone / tasksTotal)) : 0;

  // Reading: pages logged on that day.
  const pages = Math.max(0, Math.round(Number(s.booksPagesLog?.[day]) || 0));
  const readingPts = pages > 0 ? Math.min(WEIGHTS.reading, Math.max(1, Math.round(WEIGHTS.reading * Math.min(1, pages / 10)))) : 0;

  // Reflection: a journal page or a breathing session on that day.
  const journaled = (s.journal || []).some((j) => j && j.date === day);
  const breathed = Number(s.wellness?.breathing?.[day]) > 0;
  const reflectPts = journaled || breathed ? WEIGHTS.reflect : 0;

  const parts = [
    { key: 'focus', label: 'Focus', icon: 'timer', color: '#6c86a3', max: WEIGHTS.focus, points: focusPts,
      detail: focusMin > 0 ? `${focusMin} of ${Math.round(focusTarget)} min daily pace` : 'No focus time yet' },
    { key: 'movement', label: 'Movement', icon: 'gym', color: '#71875f', max: WEIGHTS.movement, points: movementPts,
      detail: workouts.length ? `${workouts[0].name || 'Workout'} logged` : 'No workout logged' },
    { key: 'habits', label: 'Habits', icon: 'habits', color: '#bd8c45', max: habitsApplicable ? WEIGHTS.habits : 0, points: habitsPts,
      detail: habitsApplicable ? `${habitsDone} of ${habitsTotal} rituals done` : 'No rituals set up yet' },
    { key: 'tasks', label: 'To-dos', icon: 'todo', color: '#b6603b', max: WEIGHTS.tasks, points: tasksPts,
      detail: tasksTotal ? `${tasksDone} of ${tasksTotal} to-dos done` : 'No to-dos due' },
    { key: 'reading', label: 'Reading', icon: 'bookOpen', color: '#8c76a3', max: WEIGHTS.reading, points: readingPts,
      detail: pages > 0 ? `${pages} page${pages === 1 ? '' : 's'} read` : 'No pages logged' },
    { key: 'reflect', label: 'Reflection', icon: 'feather', color: '#5d9284', max: WEIGHTS.reflect, points: reflectPts,
      detail: journaled ? 'Journal page written' : breathed ? 'Breathing session logged' : 'No reflection logged' }
  ];

  const availableMax = parts.reduce((n, p) => n + p.max, 0);
  const raw = parts.reduce((n, p) => n + p.points, 0);
  const scale = availableMax > 0 ? 100 / availableMax : 1;
  const score = availableMax > 0 ? clamp(Math.round(raw * scale), 0, 100) : 0;
  const hasActivity = focusMin > 0 || workouts.length > 0 || habitsDone > 0 || tasksDone > 0 || pages > 0 || journaled || breathed;
  // Nothing logged at all always gets the gentle "Resting" tier.
  const resolvedTier = hasActivity ? scoreTier(score) : SCORE_TIERS[0];
  const next = hasActivity ? nextScoreTier(score) : SCORE_TIERS[1];

  return {
    key: day,
    score,
    tier: resolvedTier,
    nextTier: next,
    pointsToNext: next ? next.min - score : 0,
    parts,
    normalized: availableMax < 100,
    availableMax,
    hasActivity,
    totals: { focusMin, focusTarget, workouts: workouts.length, habitsDone, habitsTotal, tasksDone, tasksTotal, pages, journaled, breathed }
  };
}

/**
 * The single most useful next step for today, with the points it could add.
 * Returns null when the day is at 100 or no step is useful.
 */
export function scoreBoost(detail) {
  if (!detail || detail.score >= 100) return null;
  const by = Object.fromEntries((detail.parts || []).map((p) => [p.key, p]));
  const t = detail.totals || {};
  const scale = detail.availableMax > 0 ? 100 / detail.availableMax : 1;
  const cands = [];

  const focus = by.focus;
  if (focus && focus.points < focus.max) {
    const target = t.focusTarget || 43;
    const gain = Math.round(WEIGHTS.focus * Math.min(1, ((t.focusMin || 0) + 25) / target)) - focus.points;
    if (gain > 0) cands.push({ key: 'focus', rawGain: gain, label: 'Start a 25-minute focus session', button: 'Focus 25 min', icon: 'play', cta: { action: 'score-focus' } });
  }
  if (by.movement && by.movement.points < by.movement.max) {
    cands.push({ key: 'movement', rawGain: WEIGHTS.movement, label: 'Log a workout', button: 'Log workout', icon: 'gym', cta: { action: 'log-workout' } });
  }
  if (by.habits && by.habits.max > 0 && by.habits.points < by.habits.max && t.habitsTotal > 0) {
    const gain = Math.max(1, Math.round(WEIGHTS.habits * ((t.habitsDone + 1) / t.habitsTotal)) - by.habits.points);
    cands.push({ key: 'habits', rawGain: gain, label: 'Tick off one more ritual', button: 'Open habits', icon: 'habits', cta: { action: 'nav', view: 'habits' } });
  }
  if (by.tasks && t.tasksTotal > 0 && by.tasks.points < by.tasks.max) {
    const gain = Math.max(1, Math.round(WEIGHTS.tasks * ((t.tasksDone + 1) / t.tasksTotal)) - by.tasks.points);
    cands.push({ key: 'tasks', rawGain: gain, label: 'Finish one to-do', button: 'Open to-dos', icon: 'todo', cta: { action: 'nav', view: 'todos' } });
  }
  if (by.reading && by.reading.points < by.reading.max) {
    const gain = WEIGHTS.reading - by.reading.points;
    cands.push({ key: 'reading', rawGain: gain, label: (t.pages || 0) > 0 ? 'Log today’s reading' : 'Read 10 pages of a book', button: 'Open books', icon: 'bookOpen', cta: { action: 'nav', view: 'books' } });
  }
  if (by.reflect && by.reflect.points < by.reflect.max) {
    cands.push({ key: 'reflect', rawGain: WEIGHTS.reflect, label: 'Write one line in your journal', button: 'Open journal', icon: 'feather', cta: { action: 'nav', view: 'journal' } });
  }
  if (!cands.length) return null;
  const best = cands.reduce((a, b) => (b.rawGain > a.rawGain ? b : a), cands[0]);
  const points = Math.max(1, Math.round(best.rawGain * scale));
  return { ...best, points };
}

