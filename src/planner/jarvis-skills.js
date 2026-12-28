// Meadow Planner — Jarvis skill packs: 120 extra commands, topic help, and flexible matching.
import {
  uid, clamp, round, todayKey, dateKey, addDays, parseDateKey, diffDays, pad2, weekKeys, startOfWeek,
  monthKey, monthExpenses, daysInMonth, fmtDate, fmtLongDate, fmtMonthYear, relativeDay, timeLabel, timeRange,
  minutesToTime, timeToMinutes, pct, fmtNum, fmtMoney, fmtMoneyShort, weekWorkouts, weekStudyMinutes,
  studyMinutesOn, dueFlashcards, habitStreak, habitWeekCount, habitDone, getLevelInfo, workoutVolume,
  workoutSetCount, personalRecords, daysUntil, displayToKg, THEMES, TASK_CATEGORIES, CATEGORY_META,
  EXPENSE_CATEGORIES, STUDY_SUBJECTS, GOAL_AREAS
} from './core.js';
import { parseQuickCapture } from './parsers.js';
import { moodMeta } from './views-core.js';
import {
  result, cap, cleanPunct, stripQuotes, tokens, matchScore, bestMatch, matchItem, matchItemStrict,
  extractMinutes, extractNumber, findNumberPhrase, numberFromToken, wordsOnlyNumber, loosenInput, canonicalWords
} from './jarvis-utils.js';

/* ============================================================
   SMALL LOCAL HELPERS
   ============================================================ */
function fail(reply) { return result(reply, { understood: true }); }
function editResult(reply, extra = {}) { return result(reply, { changed: true, ...extra }); }
function first(...vals) { for (const v of vals) if (v !== undefined && v !== null && v !== '') return v; return ''; }
function durText(mins) {
  const m = Math.round(Number(mins) || 0);
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60), r = m % 60;
  return r ? `${h} hr ${r} min` : `${h} hr${h === 1 ? '' : 's'}`;
}
function money(amount, state) { return fmtMoney(Number(amount) || 0, state?.profile?.currency || 'USD'); }
function timeAmt(mins) { return mins >= 60 ? `${fmtNum(mins / 60, 1)} hours` : `${Math.round(mins)} minutes`; }
/* Edit marks and wellness stamps keep Jarvis edits safe in multi-device merges. */
function markWellness(s, kind, day) {
  s.wellness = s.wellness || { water: {}, sleep: {}, breathing: {} };
  s.wellness[kind] = s.wellness[kind] || {};
  if (!s.wellness.updated || typeof s.wellness.updated !== 'object') s.wellness.updated = {};
  s.wellness.updated[`${kind}:${day}`] = Date.now();
}
/* True when a task was completed on the given local day. Completed times are
   numbers (Date.now()), but older data and plain-day values are accepted too. */
function doneOnDay(t, day) {
  if (!t || !t.done) return false;
  const ct = t.completedAt;
  if (typeof ct === 'number' && Number.isFinite(ct)) return dateKey(new Date(ct)) === day;
  if (typeof ct === 'string') {
    if (ct === day || t.completedOn === day) return true;
    if (ct.includes('T')) { const p = Date.parse(ct); if (Number.isFinite(p)) return dateKey(new Date(p)) === day; }
    return false;
  }
  return !ct && (t.due === day || t.completedOn === day);
}
function dayName(key) { return fmtDate(key, { weekday: 'long', month: 'long', day: 'numeric' }); }
function eventTime(e) { return e.start && e.end ? timeRange(e.start, e.end) : e.start ? timeLabel(e.start) : 'All day'; }
function eventLine(e) { return `${eventTime(e)} — ${e.title}`; }
function taskLine(t) {
  const bits = [];
  if (t.due) bits.push(relativeDay(t.due) === 'Today' ? 'today' : relativeDay(t.due) === 'Tomorrow' ? 'tomorrow' : fmtDate(t.due));
  if (t.time) bits.push(timeRange(t.time, t.end || ''));
  if (t.priority === 'high') bits.push('high priority');
  return `${t.title}${bits.length ? ` (${bits.join(', ')})` : ''}`;
}
function cleanQuery(q, nouns = []) {
  let s = cleanPunct(stripQuotes(q)).replace(/^(?:the|my|a|an)\s+/i, '');
  for (const n of nouns) s = s.replace(new RegExp(`\\s+${n}$`, 'i'), '');
  return s.trim();
}

const WEEKDAYS = { sunday: 0, monday: 1, tuesday: 2, wednesday: 3, thursday: 4, friday: 5, saturday: 6 };
const HOLIDAYS = {
  christmas: [11, 25], 'christmas day': [11, 25], xmas: [11, 25], 'xmas day': [11, 25],
  'new year': [0, 1], 'new years': [0, 1], 'new years day': [0, 1], "new year's": [0, 1], "new year's day": [0, 1],
  'new years eve': [11, 31], "new year's eve": [11, 31], halloween: [9, 31],
  'valentines day': [1, 14], "valentine's day": [1, 14], valentines: [1, 14], "valentine's": [1, 14]
};
function weekdayKey(name, { next = false } = {}) {
  const target = WEEKDAYS[String(name || '').toLowerCase()];
  if (target === undefined) return null;
  const key = todayKey();
  const diff = (target - parseDateKey(key).getDay() + 7) % 7;
  return dateKey(addDays(key, next && diff === 0 ? 7 : diff));
}
function resolveDateText(phrase) {
  const p = String(phrase || '').toLowerCase().replace(/[?.!]/g, '').trim()
    .replace(/^(?:on|for|by|due|to|this|next|coming)\s+/, (w) => (/^(this|next|coming)$/.test(w.trim()) ? w : ''));
  const raw = String(phrase || '').toLowerCase().replace(/[?.!]/g, '').trim();
  if (!raw) return null;
  if (/^(?:today|tonight|now|this morning|this afternoon|this evening)$/.test(raw)) return todayKey();
  if (/^(?:tomorrow|tmrw|tomorow|tomorow|tomorrow'?s)$/.test(raw)) return dateKey(addDays(todayKey(), 1));
  if (/^yesterday$/.test(raw)) return dateKey(addDays(todayKey(), -1));
  if (/^day after tomorrow$/.test(raw)) return dateKey(addDays(todayKey(), 2));
  const hol = HOLIDAYS[raw.replace(/^merry\s+/, '')];
  if (hol) {
    const now = new Date();
    const base = todayKey();
    let key = dateKey(new Date(now.getFullYear(), hol[0], hol[1]));
    if (key < base) key = dateKey(new Date(now.getFullYear() + 1, hol[0], hol[1]));
    return key;
  }
  const wd = raw.match(/^(?:(next|this|coming)\s+)?(sunday|monday|tuesday|wednesday|thursday|friday|saturday)$/);
  if (wd) return weekdayKey(wd[2], { next: wd[1] === 'next' });
  const qp = parseQuickCapture(p);
  if (qp.due) return qp.due;
  return null;
}
function resolveTimeText(phrase) {
  let p = String(phrase || '').trim().toLowerCase().replace(/^at\s+/i, '').replace(/[.?!]+$/, '').trim();
  if (!p) return null;
  if (/^noon$/.test(p)) return '12:00';
  if (/^midnight$/.test(p)) return '00:00';
  const qp = parseQuickCapture(`at ${p}`);
  if (qp.time) return qp.time;
  const m = p.match(/^(\d{1,2})(?::(\d{2}))?\s*(am|pm|a\.m\.|p\.m\.)?$/);
  if (m) {
    let h = Number(m[1]);
    const min = m[2] ? Number(m[2]) : 0;
    const mer = (m[3] || '').replace(/\./g, '');
    if (mer === 'pm' && h < 12) h += 12;
    if (mer === 'am' && h === 12) h = 0;
    if (h >= 0 && h < 24 && min >= 0 && min < 60) return `${pad2(h)}:${pad2(min)}`;
  }
  return null;
}

/* ---------- item lookups ---------- */
function openTasks(state) { return (state.tasks || []).filter((t) => !t.done); }
function findTask(state, q) {
  const clean = cleanQuery(q, ['task', 'to-do', 'todo']);
  return bestMatch(state.tasks || [], clean, (t) => t.title, 0.5)?.item
    || bestMatch(openTasks(state), clean, (t) => t.title, 0.42)?.item || null;
}
function findEvent(state, q) {
  const clean = cleanQuery(q, ['event', 'appointment', 'meeting']);
  return bestMatch(state.events || [], clean, (e) => e.title, 0.5)?.item || null;
}
function findNote(state, q) {
  const clean = cleanQuery(q, ['note']);
  return matchItemStrict(state.notes || [], clean, (n) => n.title, 0.55) || matchItem(state.notes || [], clean, (n) => n.title, 0.45);
}
function findHabit(state, q) {
  const clean = cleanQuery(q, ['habit']);
  return bestMatch(state.habits || [], clean, (h) => h.name, 0.45)?.item || null;
}
function findBook(state, q) {
  const clean = cleanQuery(q, ['book']);
  const reading = (state.books || []).filter((b) => b.status === 'reading');
  return bestMatch(reading, clean, (b) => b.title, 0.5)?.item
    || bestMatch(state.books || [], clean, (b) => b.title, 0.55)?.item || null;
}
function goalAreaFromText(text) {
  const s = String(text || '').toLowerCase();
  if (/\b(gym|workout|workouts|exercise|fitness|lift|move)\b/.test(s)) return 'gym';
  if (/\b(study|studying|school|semester|class)\b/.test(s)) return 'study';
  if (/\b(read|reading|books?|book goal)\b/.test(s)) return 'books';
  if (/\b(save|saving|money|budget|trip)\b/.test(s)) return 'money';
  if (/\b(wellness|health|sleep|water|self)\b/.test(s)) return 'wellness';
  return null;
}
function findGoal(state, q) {
  let clean = cleanQuery(q, ['goal']);
  const active = (state.goals || []).filter((g) => !g.completed);
  const area = goalAreaFromText(clean);
  if (area && /^(?:my\s+)?(?:weekly\s+|reading\s+|study\s+|gym\s+|money\s+|saving\s+|wellness\s+)?goal$/i.test(clean.trim())) {
    const byArea = [...active, ...(state.goals || [])].find((g) => g.category === area);
    if (byArea) return byArea;
  }
  if (area) {
    const byArea = bestMatch([...active, ...(state.goals || [])], `${clean} ${area}`, (g) => `${g.title} ${g.category}`, 0.5)?.item;
    if (byArea) return byArea;
  }
  return bestMatch(state.goals || [], clean, (g) => g.title, 0.45)?.item || null;
}
function findExpense(state, q) {
  const clean = cleanQuery(q, ['expense']);
  return bestMatch(state.expenses || [], clean, (e) => e.title, 0.5)?.item || null;
}
function latestWorkout(state) {
  return [...(state.workouts || [])].sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')))[0] || null;
}
function findExerciseWorkout(state, q) {
  const clean = cleanQuery(q);
  if (!clean) return null;
  const workouts = [...(state.workouts || [])].sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
  let best = null;
  for (const w of workouts) {
    for (const ex of w.exercises || []) {
      if (!String(ex.name || '').trim()) continue;
      const sc = matchScore(clean, ex.name);
      if (sc >= 0.6 && (!best || sc > best.score)) best = { workout: w, exercise: ex, score: sc };
    }
  }
  return best;
}
function findCard(state, q) {
  const clean = cleanQuery(q);
  let best = null;
  for (const deck of state.decks || []) {
    for (const card of deck.cards || []) {
      const sc = matchScore(clean, card.front);
      if (sc >= 0.55 && (!best || sc > best.score)) best = { deck, card, score: sc };
    }
  }
  return best;
}
function findDeck(state, q) {
  const clean = cleanQuery(q, ['deck']);
  return bestMatch(state.decks || [], clean, (d) => d.name, 0.45)?.item || null;
}

/* ---------- day ranges ---------- */
function periodExpenses(state, period) {
  const list = state.expenses || [];
  const today = todayKey();
  if (period === 'today') return list.filter((e) => e.date === today);
  if (period === 'yesterday') return list.filter((e) => e.date === dateKey(addDays(today, -1)));
  if (period === 'week') {
    const keys = new Set(weekKeys());
    return list.filter((e) => keys.has(e.date));
  }
  if (period === 'last month') {
    const d = new Date();
    const prev = new Date(d.getFullYear(), d.getMonth() - 1, 1);
    return monthExpenses(list, monthKey(prev));
  }
  return monthExpenses(list, monthKey());
}
function sumAmounts(list) { return round(list.reduce((n, e) => n + (Number(e.amount) || 0), 0), 2); }
function guessExpenseCategory(title) {
  const s = String(title || '').toLowerCase();
  if (/\b(grocer|market|trader|supermarket|produce|farm)\b/.test(s)) return 'groceries';
  if (/\b(coffee|cafe|café|lunch|dinner|breakfast|brunch|restaurant|pizza|burger|food|snack|takeout|take-out|bake|bar)\b/.test(s)) return 'eating';
  if (/\b(bus|metro|train|uber|taxi|fuel|gas|parking|ticket|transit|flight)\b/.test(s)) return 'transport';
  if (/\b(bill|phone|internet|rent|electric|water|insurance|subscription)\b/.test(s)) return 'bills';
  if (/\b(yoga|gym|pilates|medicine|pharmacy|doctor|dentist|salon|spa)\b/.test(s)) return 'wellness';
  if (/\b(pillow|home|house|clean|laundry|furniture|lamp|kitchen)\b/.test(s)) return 'home';
  if (/\b(book|movie|game|concert|party|gift|shop|clothes|shoe)\b/.test(s)) return 'fun';
  return 'other';
}

/* ============================================================
   QUERIES
   ============================================================ */
const TIPS = [
  'Plan tomorrow’s top three before you close today. A short list beats a long one.',
  'Start a 25-minute focus timer on the task you keep avoiding. Momentum comes first.',
  'Tick off a habit before noon if you can. Early wins make the rest easier.',
  'Put one small event on your calendar for something you enjoy this week.',
  'Log a 5-minute money check: a quick look at today’s spending keeps surprises away.',
  'Pick your hardest task for your first focus block. Your fresh brain is a real advantage.',
  'If a task has been on your list for a week, split it into a smaller first step.',
  'Drink a glass of water and stretch for two minutes. Your next block will feel lighter.',
  'Write one line in your journal tonight. A tiny record helps you notice patterns.',
  'Give a task a due date and a time. A clear “when” makes it much easier to start.'
];
function tipOfDay() {
  const start = new Date(new Date().getFullYear(), 0, 0);
  return TIPS[Math.floor((new Date() - start) / 86400000) % TIPS.length];
}

function briefReply(state) {
  const today = todayKey();
  const open = openTasks(state);
  const dueToday = open.filter((t) => t.due === today);
  const overdue = open.filter((t) => t.due && t.due < today);
  const events = (state.events || []).filter((e) => e.date === today).sort((a, b) => (a.start || '').localeCompare(b.start || ''));
  const nextEv = events.find((e) => !e.start || e.start >= `${pad2(new Date().getHours())}:${pad2(new Date().getMinutes())}`) || null;
  const habitsLeft = (state.habits || []).filter((h) => !habitDone(h, today));
  const water = Number(state.wellness?.water?.[today]) || 0;
  const study = studyMinutesOn(state.studySessions, today);
  const lines = [`Here’s your day at a glance:`];
  lines.push(`• To-dos: ${dueToday.length ? `${dueToday.length} due today${overdue.length ? `, ${overdue.length} overdue` : ''}` : overdue.length ? `${overdue.length} overdue` : 'nothing due today'}.`);
  const top = [...overdue, ...dueToday].find((t) => t.priority === 'high') || dueToday[0] || overdue[0] || open[0];
  if (top) lines.push(`• Top pick: ${taskLine(top)}.`);
  if (events.length) lines.push(`• Events: ${events.length} today${nextEv ? ` — next is ${eventLine(nextEv)}` : ''}.`);
  else lines.push('• Events: none today.');
  if (habitsLeft.length) lines.push(`• Habits: ${habitsLeft.length} left (${habitsLeft.slice(0, 3).map((h) => h.name).join(', ')}).`);
  else if ((state.habits || []).length) lines.push('• Habits: all done today. Lovely.');
  lines.push(`• Wellness: ${water} of 8 glasses of water, ${study ? `${durText(study)} studied` : 'no study logged yet'}.`);
  return lines.join('\n');
}

function nextTaskReply(state) {
  const today = todayKey();
  const open = openTasks(state);
  if (!open.length) {
    const ev = (state.events || []).filter((e) => e.date >= today).sort((a, b) => `${a.date}${a.start}`.localeCompare(`${b.date}${b.start}`))[0];
    return result(ev ? `No open to-dos. Your next event is ${ev.title} on ${dayName(ev.date)} at ${eventTime(ev)}.` : 'No open to-dos. Your list is clear — enjoy the space or add something new.');
  }
  const rank = { high: 0, medium: 1, low: 2 };
  const scored = open.map((t) => {
    let score = 0;
    if (t.due && t.due < today) score += 100;
    else if (t.due === today) score += 60;
    else if (t.due === dateKey(addDays(today, 1))) score += 20;
    score += (2 - (rank[t.priority] ?? 1)) * 15;
    if (t.time) score += 8;
    return { t, score };
  }).sort((a, b) => b.score - a.score);
  const top = scored[0].t;
  const why = top.due && top.due < today ? 'it’s overdue' : top.due === today ? 'it’s due today' : top.priority === 'high' ? 'it’s marked high priority' : 'it’s a good place to start';
  return result(`Try “${top.title}” next — ${why}${top.time ? ` at ${timeLabel(top.time)}` : ''}.${scored.length > 1 ? ` ${scored.length - 1} more to-dos wait after it.` : ''}`);
}

function todayRecapReply(state) {
  const today = todayKey();
  const doneToday = (state.tasks || []).filter((t) => doneOnDay(t, today));
  const open = openTasks(state);
  const dueToday = open.filter((t) => t.due === today);
  const events = (state.events || []).filter((e) => e.date === today);
  const study = studyMinutesOn(state.studySessions, today);
  const water = Number(state.wellness?.water?.[today]) || 0;
  const sleep = Number(state.wellness?.sleep?.[today]) || 0;
  const habitsDone = (state.habits || []).filter((h) => habitDone(h, today));
  const entry = (state.journal || []).find((j) => j.date === today);
  const lines = [`Today so far:`];
  lines.push(`• To-dos: ${doneToday.length} done, ${dueToday.length} still due today${open.length > dueToday.length ? `, ${open.length - dueToday.length} other open` : ''}.`);
  lines.push(`• Events: ${events.length} on the calendar.`);
  if (state.habits?.length) lines.push(`• Habits: ${habitsDone.length} of ${state.habits.length} ticked.`);
  lines.push(`• Study: ${study ? durText(study) : 'none logged'}. Water: ${water} of 8.${sleep ? ` Sleep: ${fmtNum(sleep, 1)} hours.` : ''}`);
  if (entry) lines.push(`• Journal: mood ${entry.mood}/5 (${moodMeta(entry.mood)?.label || ''}).`);
  return result(lines.join('\n'));
}

function wrapDayReply(state) {
  const tomorrow = dateKey(addDays(todayKey(), 1));
  const events = (state.events || []).filter((e) => e.date === tomorrow).sort((a, b) => (a.start || '').localeCompare(b.start || ''));
  const due = openTasks(state).filter((t) => t.due === tomorrow || (t.due && t.due < todayKey()));
  const lines = ['Wrapping up for today.'];
  if (events.length) lines.push(`Tomorrow: ${events.slice(0, 4).map((e) => `${timeLabel(e.start)} ${e.title}`).join('; ')}${events.length > 4 ? ` and ${events.length - 4} more` : ''}.`);
  else lines.push('Tomorrow has no events yet.');
  if (due.length) lines.push(`To-dos waiting: ${due.slice(0, 4).map((t) => t.title).join(', ')}${due.length > 4 ? ` and ${due.length - 4} more` : ''}.`);
  else lines.push('No to-dos are due tomorrow.');
  lines.push('Rest well — see you in the morning.');
  return result(lines.join('\n'));
}

function weekLoadReply(state) {
  const keys = weekKeys();
  const start = keys[0], end = keys[keys.length - 1];
  const events = (state.events || []).filter((e) => keys.includes(e.date));
  const tasks = openTasks(state).filter((t) => t.due && t.due >= start && t.due <= end);
  const study = weekStudyMinutes(state.studySessions);
  const workouts = weekWorkouts(state.workouts);
  const lines = ['This week at a glance:'];
  lines.push(`• ${events.length} event${events.length === 1 ? '' : 's'}, ${tasks.length} to-do${tasks.length === 1 ? '' : 's'} due.`);
  lines.push(`• Study: ${durText(study)} of your ${durText(state.profile.weeklyStudyGoal || 0)} goal.`);
  lines.push(`• Workouts: ${workouts.length} of ${state.profile.weeklyGymGoal || 0} for the week.`);
  const free = keys.map((k) => ({ k, n: (state.events || []).filter((e) => e.date === k).length + openTasks(state).filter((t) => t.due === k).length })).filter((d) => d.n === 0);
  if (free.length) lines.push(`• Open days: ${free.map((d) => fmtDate(d.k, { weekday: 'short' })).join(', ')}.`);
  return result(lines.join('\n'));
}

function nextFreeDayReply(state) {
  const now = new Date();
  const today = todayKey();
  for (let i = 0; i < 21; i++) {
    const key = dateKey(addDays(today, i));
    const events = (state.events || []).filter((e) => e.date === key);
    const due = openTasks(state).filter((t) => t.due === key);
    if (!events.length && !due.length) {
      if (i === 0 && events.length === 0 && due.length === 0) {
        const later = (() => { for (let j = 1; j < 21; j++) { const k2 = dateKey(addDays(today, j)); if (!(state.events || []).some((e) => e.date === k2) && !openTasks(state).some((t) => t.due === k2)) return k2; } return null; })();
        const todayEv = (state.events || []).filter((e) => e.date === today).length;
        if (!todayEv) return result(`Today is free — no events and nothing due.${later ? ` If you mean after today, ${dayName(later)} is open too.` : ''}`);
      }
      return result(`Your next free day is ${dayName(key)} — no events and nothing due.`);
    }
  }
  return result('Your next three weeks all have something on. Try a shorter window, or clear a day on purpose.');
}

function moneyBreakdownReply(state, period = 'month') {
  const list = periodExpenses(state, period);
  if (!list.length) return result(`No expenses logged ${period === 'month' ? 'this month' : `for ${period}`} yet.`);
  const byCat = {};
  for (const e of list) byCat[e.category || 'other'] = (byCat[e.category || 'other'] || 0) + (Number(e.amount) || 0);
  const sorted = Object.entries(byCat).sort((a, b) => b[1] - a[1]);
  const total = sumAmounts(list);
  const lines = [`Where your money went (${total ? money(total, state) : '$0'} across ${list.length} expense${list.length === 1 ? '' : 's'}):`];
  for (const [cat, amt] of sorted) lines.push(`• ${EXPENSE_CATEGORIES[cat]?.label || cap(cat)}: ${money(amt, state)} (${pct(amt, total)}%)`);
  return result(lines.join('\n'));
}

function dailyBudgetReply(state) {
  const budget = Number(state.profile.monthlyBudget) || 0;
  if (!budget) return result('You have no monthly budget set yet. Say “set budget to 1200” to add one.');
  const spent = sumAmounts(monthExpenses(state.expenses, monthKey()));
  const left = round(budget - spent, 2);
  const now = new Date();
  const daysLeft = daysInMonth(now.getFullYear(), now.getMonth()) - now.getDate() + 1;
  if (left <= 0) return result(`You have used ${money(spent, state)} of your ${money(budget, state)} budget this month. That is ${money(Math.abs(left), state)} over, with ${daysLeft} day${daysLeft === 1 ? '' : 's'} left.`);
  return result(`You have ${money(left, state)} left of your ${money(budget, state)} budget. With ${daysLeft} day${daysLeft === 1 ? '' : 's'} left in the month, that is about ${money(left / Math.max(1, daysLeft), state)} a day.`);
}

function studyStreakDays(state) {
  const dates = new Set((state.studySessions || []).map((s) => s.date));
  let d = todayKey();
  if (!dates.has(d)) d = dateKey(addDays(d, -1));
  let n = 0;
  while (dates.has(d) && n < 400) { n += 1; d = dateKey(addDays(d, -1)); }
  return n;
}
function latestSession(state) {
  return [...(state.studySessions || [])].sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')) || (Number(b.createdAt) || 0) - (Number(a.createdAt) || 0))[0] || null;
}

export function handleSkillQuery(cleaned, lower, state, api) {
  let m;
  const today = todayKey();

  // Topic help ("help with money"). Unknown topics and free-form requests such as
  // “help me plan my evening” return null so the normal assistant/AI fallback can help.
  if ((m = cleaned.match(/^(?:help|what can you do|commands?|how do i use you)(?:\s+(?:with|for|on|about))?\s+([a-z][a-z\s]*?)\??$/i))) {
    const topic = m[1].trim().toLowerCase();
    const explicitTopic = /^(?:help|commands?)(?:\s+(?:with|for|on|about))\s+/.test(cleaned);
    if (!/^(?:me|please)\b/.test(topic) || explicitTopic) {
      const text = skillHelpTopic(topic);
      if (text) return result(text);
    }
  }

  // Briefing and planning
  if (/^(?:brief(?: me)?|daily brief(?:ing)?|morning brief(?:ing)?|evening brief(?:ing)?|what(?:'s| is) my brief(?:ing)?|give me (?:a |the )?(?:brief(?:ing)?|overview|rundown)|catch me up|what did i miss|what(?:'s| is) for today|today'?s plan)\??$/.test(lower)) {
    return result(briefReply(state));
  }
  if (/^(?:what should i (?:do|work on|tackle)(?: next)?|what(?:'s| is) next(?: for me| on my list)?|what should i focus on(?: first)?|next task|give me (?:the )?next task|what can i do next)\??$/.test(lower)) {
    return nextTaskReply(state);
  }
  if (/^(?:how did (?:today|my day) go|how(?:'s| is) (?:today|my day)(?: going| looking| been)?|how was today|today'?s? (?:recap|summary|review)|summarize (?:my|today'?s) day|how am i doing today|day in review)\??$/.test(lower)) {
    return todayRecapReply(state);
  }
  if (/^(?:wrap up (?:my |the )?day|good night|goodnight|nighty night|end (?:my |the )?day|i(?:'m| am) done for (?:the )?day|close (?:out )?(?:my |the )?day|finish (?:my |the )?day)\??$/.test(lower)) {
    return wrapDayReply(state);
  }
  if (/^(?:how busy is (?:my |the )?week|how (?:full|packed|busy) is (?:my |the )?week|how(?:'s| is) my week looking|week(?: at a glance| overview| load)|what(?:'s| is) my week ahead)\??$/.test(lower)) {
    return weekLoadReply(state);
  }
  if (/^(?:when(?:'s| is) my next free day|when am i (?:next )?free|what(?:'s| is) my next free day|do i have a free day(?: soon| this week)?|which day am i free)\??$/.test(lower)) {
    return nextFreeDayReply(state);
  }
  if ((m = cleaned.match(/^how many days (?:until|till|til|to|away is|away until|away from|before) (.+?)\??$/i))) {
    const target = m[1].trim();
    const key = resolveDateText(target);
    if (key) {
      const diff = diffDays(key, today);
      if (diff === 0) return result(`That is today (${dayName(key)}).`);
      if (diff > 0) return result(`${diff} day${diff === 1 ? '' : 's'} until ${dayName(key)}.`);
      return result(`${dayName(key)} was ${Math.abs(diff)} day${Math.abs(diff) === 1 ? '' : 's'} ago.`);
    }
    const ev = findEvent(state, target);
    if (ev) {
      const diff = diffDays(ev.date, today);
      if (diff === 0) return result(`“${ev.title}” is today at ${eventTime(ev)}.`);
      if (diff > 0) return result(`“${ev.title}” is in ${diff} day${diff === 1 ? '' : 's'} — ${dayName(ev.date)} at ${eventTime(ev)}.`);
      return result(`“${ev.title}” was ${Math.abs(diff)} day${Math.abs(diff) === 1 ? '' : 's'} ago (${dayName(ev.date)}).`);
    }
    return fail(`I could not find a date or event called “${cap(target)}”. Try “how many days until Friday?” or a full event name.`);
  }
  if ((m = cleaned.match(/^(?:where is|where(?:'s| is) my|where do i have|where am i meeting(?: for)?)\s+(.+?)\??$/i))) {
    const ev = findEvent(state, m[1]);
    if (ev) {
      const note = String(ev.notes || '').trim();
      return result(`“${ev.title}” is ${relativeDay(ev.date).toLowerCase()} (${dayName(ev.date)}) at ${eventTime(ev)}.${note ? ` Note: ${note}` : ' No location is saved for it yet.'}`);
    }
  }
  if (/^(?:give me (?:a |one )?tip|tip|any tips?|a tip|suggest something|what should i know|give me advice|advice|motivate me|encourage me)\??$/.test(lower)) {
    return result(`Tip: ${tipOfDay()}`);
  }

  // Timer queries (before "how long is <event>")
  if (/^(?:how long is my (?:focus |study )?timer(?: set)?(?: for)?|what(?:'s| is) my timer(?: set to| length| duration)?|how long is my focus timer(?: set)?|timer status|how(?:'s| is) my timer)\??$/.test(lower)) {
    const t = state.focusTimer || {};
    const modeName = { focus: 'Focus', deep: 'Deep work', break: 'Break', custom: 'Custom' }[t.mode] || cap(t.mode || 'focus');
    const total = Number(t.durations?.[t.mode]) || 25;
    if (t.running) {
      const left = Math.max(0, Math.ceil(((Number(t.endsAt) || Date.now()) - Date.now()) / 60000));
      return result(`Your ${modeName} timer is running with about ${left} minute${left === 1 ? '' : 's'} left (a ${durText(total)} session on ${t.subject || 'no subject'}).`);
    }
    return result(`Your timer is set to ${modeName} for ${durText(total)}${t.subject ? ` on ${t.subject}` : ''}.${t.countUp ? ' It is in count-up mode.' : ''}`);
  }
  if (/^(?:what subject is my timer on|what am i studying|what(?:'s| is) my timer subject|which subject is my timer(?: set to| on))\??$/.test(lower)) {
    return result(`Your timer is set to ${state.focusTimer?.subject || 'no subject'}. Say “set timer subject to chemistry” to change it.`);
  }
  if ((m = cleaned.match(/^how long is (?:my |the )?(.+?)\??$/i))) {
    const target = m[1].trim();
    if (!/timer|workout|study|session/i.test(target)) {
      const ev = findEvent(state, target);
      if (ev) {
        if (ev.start && ev.end) {
          const mins = Math.max(0, timeToMinutes(ev.end) - timeToMinutes(ev.start));
          return result(`“${ev.title}” is ${durText(mins)} long (${eventTime(ev)} on ${dayName(ev.date)}).`);
        }
        return result(`“${ev.title}” has no end time saved yet, so I cannot tell its length.`);
      }
    }
  }

  // Task queries
  if ((m = cleaned.match(/^(?:find|search(?: for)?|locate)\s+(?:my\s+|the\s+|a\s+)?(?:task|to-?do|todo)(?:\s+about|\s+for|\s+named|\s+called)?\s+(.+?)\??$/i))) {
    const q = cleanQuery(m[1]);
    const hits = (state.tasks || []).map((t) => ({ t, score: matchScore(q, `${t.title} ${t.notes || ''}`) })).filter((x) => x.score >= 0.3).sort((a, b) => b.score - a.score).slice(0, 5);
    if (!hits.length) return fail(`I could not find a task matching “${cap(q)}”.`);
    return result(`Tasks matching “${cap(q)}”:\n${hits.map(({ t }) => `• ${t.title} — ${t.done ? 'done' : t.due ? `due ${relativeDay(t.due).toLowerCase()}` : 'no due date'}`).join('\n')}`);
  }
  if (/^(?:what|which|show(?: me)?|list)\s+(?:are\s+)?(?:my\s+|the\s+)?(?:high(?:[- ]priority)?|urgent|top)[- ]?priority\s+(?:tasks|to-?dos?|todos)\??$/.test(lower)
    || /^(?:what|which|show(?: me)?|list)\s+(?:are\s+)?(?:my\s+|the\s+)?(?:high[- ]priority|urgent|important)\s+(?:tasks|to-?dos?|todos)\??$/.test(lower)) {
    const list = openTasks(state).filter((t) => t.priority === 'high');
    if (!list.length) return result('No open tasks are marked high priority right now.');
    return result(`High priority tasks:\n${list.map((t) => `• ${taskLine(t)}`).join('\n')}`);
  }
  if ((m = cleaned.match(/^(?:what|which|show(?: me)?|list)\s+(?:are\s+)?(?:my\s+)?(study|gym|health|personal|admin)\s+(?:tasks|to-?dos?|todos)(?:\s+(?:do i have|have i got|are there)(?:\s+left)?)?\??$/i))) {
    const cat = m[1].toLowerCase();
    const list = openTasks(state).filter((t) => t.category === cat);
    if (!list.length) return result(`No open ${TASK_CATEGORIES[cat]?.label || cat} tasks right now.`);
    return result(`${TASK_CATEGORIES[cat]?.label || cap(cat)} tasks:\n${list.map((t) => `• ${taskLine(t)}`).join('\n')}`);
  }
  if ((m = cleaned.match(/^(?:what|which|show(?: me)?|list)\s+(?:are\s+)?(?:my\s+|the\s+)?(?:tasks?|to-?dos?|todos)\s+(?:that\s+)?(?:are\s+)?(?:due|for)\s+(today|tomorrow)\??$/i))) {
    const key = resolveDateText(m[1]);
    const list = openTasks(state).filter((t) => t.due === key);
    if (!list.length) return result(`No open tasks are due ${m[1].toLowerCase()}.`);
    return result(`Tasks due ${m[1].toLowerCase()}:\n${list.map((t) => `• ${t.title}${t.time ? ` at ${timeLabel(t.time)}` : ''}`).join('\n')}`);
  }
  if (/^(?:what|which|show(?: me)?|list)\s+(?:are\s+)?(?:my\s+|the\s+)?(?:tasks?|to-?dos?|todos)\s+(?:that\s+)?(?:have\s+|with\s+)?no\s+due\s+date\??$/.test(lower)
    || /^(?:what|which|show(?: me)?|list)\s+(?:are\s+)?(?:my\s+|the\s+)?(?:tasks?|to-?dos?|todos)\s+without\s+(?:a\s+)?due\s+date\??$/.test(lower)) {
    const list = openTasks(state).filter((t) => !t.due);
    if (!list.length) return result('Every open task has a due date. Well planned.');
    return result(`Tasks with no due date:\n${list.map((t) => `• ${t.title}`).join('\n')}`);
  }
  if (/^(?:how many (?:open |remaining |unfinished )?(?:tasks|to-?dos?|todos) (?:do i have left|are left|are open|remain|do i have(?: open)?|have i got left)|how many (?:open )?(?:tasks|to-?dos?|todos) do i have)\??$/.test(lower)) {
    const open = openTasks(state);
    const dueToday = open.filter((t) => t.due === today).length;
    const overdue = open.filter((t) => t.due && t.due < today).length;
    const doneToday = (state.tasks || []).filter((t) => doneOnDay(t, today)).length;
    return result(open.length ? `You have ${open.length} open task${open.length === 1 ? '' : 's'}${dueToday ? `, ${dueToday} due today` : ''}${overdue ? ` (${overdue} overdue)` : ''}.${doneToday ? ` ${doneToday} finished today.` : ''}` : 'You have no open tasks left. Everything is done.');
  }

  // Event queries
  if ((m = cleaned.match(/^(?:what(?:'s| is)?\s+(?:on|for)\s+|what(?:'s| is)\s+(?:happening|planned|scheduled|going on)\s+|what do i have\s+|what have i got\s+|what events?(?:\s+(?:do i have|have i got|are there|are on|are))?\s+)(.+?)\??$/i))) {
    let target = m[1].trim().toLowerCase().replace(/^(?:on|for|in)\s+/, '');
    if (/^(?:today|tonight|tomorrow|yesterday)$/.test(target)) target = '';
    if (target) {
      let title = '', lines = [], keysList = [];
      if (/^(?:this\s+)?weekend$|^weekend$/.test(target)) {
        const dow = parseDateKey(today).getDay();
        const sat = weekdayKey('saturday', { next: dow === 0 });
        keysList = [sat, dateKey(addDays(sat, 1))];
        title = 'this weekend';
      } else if (/^(?:this|the) week$/.test(target)) {
        keysList = weekKeys();
        title = 'this week';
      } else if (/^next week$/.test(target)) {
        keysList = weekKeys(addDays(today, 7));
        title = 'next week';
      } else if (/^(?:this|the) month$/.test(target)) {
        const mk = monthKey();
        lines = (state.events || []).filter((e) => e.date.startsWith(mk)).sort((a, b) => `${a.date}${a.start}`.localeCompare(`${b.date}${b.start}`));
        if (lines.length) return result(`You have ${lines.length} event${lines.length === 1 ? '' : 's'} this month:\n${lines.slice(0, 14).map((e) => `• ${fmtDate(e.date)} — ${e.title} at ${eventTime(e)}`).join('\n')}${lines.length > 14 ? `\n…and ${lines.length - 14} more.` : ''}`);
        return result('No events on the calendar this month.');
      } else if (/^next month$/.test(target)) {
        const d = new Date(); const nm = new Date(d.getFullYear(), d.getMonth() + 1, 1); const mk = monthKey(nm);
        const nxt = (state.events || []).filter((e) => e.date.startsWith(mk)).sort((a, b) => `${a.date}${a.start}`.localeCompare(`${b.date}${b.start}`));
        if (nxt.length) return result(`You have ${nxt.length} event${nxt.length === 1 ? '' : 's'} next month:\n${nxt.slice(0, 14).map((e) => `• ${fmtDate(e.date)} — ${e.title} at ${eventTime(e)}`).join('\n')}${nxt.length > 14 ? `\n…and ${nxt.length - 14} more.` : ''}`);
        return result('No events on the calendar next month.');
      } else {
        const key = resolveDateText(target);
        if (key) { keysList = [key]; title = dayName(key); }
        else if (/^(\d{1,2})(?:st|nd|rd|th)?$/.test(target)) {
          const now = new Date(); const dayNum = Number(target.match(/\d+/)[0]);
          const d = new Date(now.getFullYear(), now.getMonth(), dayNum);
          if (dayNum >= 1 && dayNum <= daysInMonth(now.getFullYear(), now.getMonth())) { keysList = [dateKey(d)]; title = dayName(dateKey(d)); }
        }
      }
      if (keysList.length) {
        lines = (state.events || []).filter((e) => keysList.includes(e.date)).sort((a, b) => `${a.date}${a.start}`.localeCompare(`${b.date}${b.start}`));
        if (!lines.length) return result(`Nothing scheduled for ${title}. The day is open.`);
        if (keysList.length === 1) return result(`${title}:\n${lines.map((e) => `• ${eventLine(e)}`).join('\n')}`);
        return result(`${cap(title)}:\n${lines.map((e) => `• ${fmtDate(e.date, { weekday: 'short', month: 'short', day: 'numeric' })} — ${e.title} at ${eventTime(e)}`).join('\n')}`);
      }
    }
  }
  if (/^(?:how many )?(?:events?|appointments?|meetings?) (?:do i have|have i got|are there|are on my calendar)(?: (this week|next week|today|tomorrow|this month))?\??$/.test(lower)) {
    const scope = (lower.match(/\b(this week|next week|today|tomorrow|this month)\b/) || [])[1] || 'this week';
    let keysList;
    if (scope === 'today') keysList = [today];
    else if (scope === 'tomorrow') keysList = [dateKey(addDays(today, 1))];
    else if (scope === 'this month') keysList = null;
    else if (scope === 'next week') keysList = weekKeys(addDays(today, 7));
    else keysList = weekKeys();
    const list = keysList ? (state.events || []).filter((e) => keysList.includes(e.date)) : (state.events || []).filter((e) => e.date.startsWith(monthKey()));
    return result(`You have ${list.length} event${list.length === 1 ? '' : 's'} ${scope}.`);
  }

  // Habits and wellness
  if ((m = cleaned.match(/^(?:what(?:'s| is) my streak (?:for|on) |how long is my streak (?:for|on) )(.+?)\??$/i)) || /^(?:what(?:'s| is) my streak|how long is my streak)\??$/.test(lower)) {
    const h = m ? findHabit(state, m[1]) : null;
    if (h) {
      const s = habitStreak(h);
      return result(s ? `“${h.name}” has a ${s}-day streak. Keep it going.` : `“${h.name}” has no active streak yet. Tick it today to start one.`);
    }
    if (!m || /morning stretch/i.test(m[1])) {
      const top = (state.habits || []).map((x) => ({ x, s: habitStreak(x) })).sort((a, b) => b.s - a.s)[0];
      if (top) return result(top.s ? `Your best habit streak is “${top.x.name}” at ${top.s} day${top.s === 1 ? '' : 's'}.` : 'No active habit streaks yet. Tick a habit today to start one.');
    }
    return fail('I could not find that habit. Your habits: ' + (state.habits || []).map((h) => h.name).join(', ') + '.');
  }
  if ((m = cleaned.match(/^is (.+?) done(?: for)? today\??$/i)) || (m = cleaned.match(/^have i (?:done|ticked|completed) (.+?)(?: today)?\??$/i))) {
    const h = findHabit(state, m[1]);
    if (h) {
      const done = habitDone(h, today);
      const s = habitStreak(h);
      return result(done ? `Yes — “${h.name}” is ticked for today.${s ? ` That is a ${s}-day streak.` : ''}` : `Not yet. “${h.name}” is still open today${s ? ` (current streak: ${s} days)` : ''}. You can tick it with “I did ${h.name}”.`);
    }
  }
  if ((m = cleaned.match(/^when did i last (?:do|tick|complete|finish) (.+?)\??$/i))) {
    const h = findHabit(state, m[1]);
    if (h) {
      const keys = Object.keys(h.completions || {}).filter((k) => h.completions[k]).sort().reverse();
      if (!keys.length) return result(`You have not ticked “${h.name}” yet.`);
      const days = diffDays(today, keys[0]);
      const rel = days === 0 ? 'today' : days === 1 ? 'yesterday' : `${days} days ago (${fmtDate(keys[0])})`;
      return result(`You last did “${h.name}” ${rel}.`);
    }
    const found = findExerciseWorkout(state, m[1]);
    if (found) return result(`You last did ${found.exercise.name} on ${dayName(found.workout.date)} (${found.workout.name}).`);
  }
  if ((m = cleaned.match(/^how many times (?:did|have) i (?:do|done|tick|ticked|complete|completed) (.+?)(?: this week)?\??$/i))) {
    const h = findHabit(state, m[1]);
    if (h) {
      const count = habitWeekCount(h), goal = Number(h.targetPerWeek) || 0;
      return result(`You ticked “${h.name}” ${count} time${count === 1 ? '' : 's'} this week${goal ? ` of your ${goal}-time goal` : ''}.`);
    }
  }
  if (/^(?:which|what) habits (?:are|have i got) left(?: today| for today)?\??$/.test(lower) || /^what(?:'s| is) left (?:for today|to do today)\??$/.test(lower)) {
    const left = (state.habits || []).filter((h) => !habitDone(h, today));
    if (!left.length) return result((state.habits || []).length ? 'All habits are done for today. Lovely work.' : 'You have no habits yet. Say “add a habit called …” to start one.');
    return result(`${left.length} habit${left.length === 1 ? '' : 's'} left today:\n${left.map((h) => `• ${h.name}`).join('\n')}`);
  }
  if (/^(?:what(?:'s| is) my best habit streak|best habit streak|which habit has the (?:best|longest) streak)\??$/.test(lower)) {
    const ranked = (state.habits || []).map((h) => ({ h, s: habitStreak(h) })).sort((a, b) => b.s - a.s);
    if (!ranked.length) return result('You have no habits yet.');
    if (!ranked[0].s) return result('No active streaks yet. Tick a habit today and the first one starts.');
    return result(`Your best streak is “${ranked[0].h.name}” at ${ranked[0].s} day${ranked[0].s === 1 ? '' : 's'}.${ranked[1]?.s ? ` Next is “${ranked[1].h.name}” at ${ranked[1].s}.` : ''}`);
  }
  if (/^(?:how many )?breathing (?:sessions?|exercises?|resets?)(?: did i (?:do|log|complete)| have i (?:done|logged))?(?: today)?\??$/.test(lower)) {
    const n = Number(state.wellness?.breathing?.[today]) || 0;
    return result(n ? `You have logged ${n} breathing session${n === 1 ? '' : 's'} today. One more is always a good idea.` : 'No breathing sessions logged today. Say “log a breathing session” after you finish one.');
  }
  if (/^how much sleep did i get(?: this week| over the last 7 days)?\??$/.test(lower)) {
    const keys = weekKeys();
    const nights = keys.map((k) => Number(state.wellness?.sleep?.[k]) || 0).filter((v) => v > 0);
    if (!nights.length) return result('No sleep logged this week yet. Try “I slept 7.5 hours”.');
    const avg = round(nights.reduce((a, b) => a + b, 0) / nights.length, 1);
    return result(`${nights.length} night${nights.length === 1 ? '' : 's'} logged this week, averaging ${fmtNum(avg, 1)} hours a night.${avg < 7 ? ' A little more rest could help.' : ' That is solid rest.'}`);
  }

  // Study and focus queries
  if ((m = cleaned.match(/^how (?:much|many (?:minutes|hours|time))\s+(.+?)\s+(?:have i |did i |do i )?(?:studied|study|studying|study time)(?:\s+this week)?\??$/i))
    || (m = cleaned.match(/^how (?:much|many (?:minutes|hours|time))\s+(?:have i |did i )?(?:studied|study)(?:\s+of)?\s+(.+?)(?:\s+this week)?\??$/i))) {
    let q = m[1].trim();
    if (/^(?:this week|so far|in total|this month|today)$/.test(q.toLowerCase())) q = '';
    const subject = q ? STUDY_SUBJECTS.find((s) => s.toLowerCase() === q.toLowerCase() || s.toLowerCase().startsWith(q.toLowerCase().slice(0, 4))) || cap(q) : '';
    const keys = new Set(weekKeys());
    const sessions = (state.studySessions || []).filter((s) => keys.has(s.date) && (!subject || String(s.subject || '').toLowerCase() === subject.toLowerCase()));
    const mins = sessions.reduce((n, s) => n + (Number(s.minutes) || 0), 0);
    if (subject) return result(mins ? `You have studied ${subject} for ${durText(mins)} this week across ${sessions.length} session${sessions.length === 1 ? '' : 's'}.` : `No ${subject} study logged this week yet.`);
    const goal = Number(state.profile.weeklyStudyGoal) || 300;
    return result(`You have studied ${durText(mins)} this week, ${pct(mins, goal)}% of your ${durText(goal)} goal.`);
  }
  if ((m = cleaned.match(/^what did i (?:study|work on|learn)(?: (today|yesterday))?\??$/i))) {
    const scope = (m[1] || 'today').toLowerCase();
    const key = scope === 'yesterday' ? dateKey(addDays(today, -1)) : today;
    const sessions = (state.studySessions || []).filter((s) => s.date === key);
    if (!sessions.length) return result(`You did not log any study sessions ${scope}.`);
    const bySub = {};
    for (const s of sessions) bySub[s.subject || 'Other'] = (bySub[s.subject || 'Other'] || 0) + (Number(s.minutes) || 0);
    return result(`${scope === 'yesterday' ? 'Yesterday' : 'Today'} you studied ${Object.entries(bySub).map(([sub, mins]) => `${durText(mins)} of ${sub}`).join(' and ')}.`);
  }
  if (/^(?:how many )?(?:focus|study|pomodoro) sessions(?: did i (?:do|complete|log|have)| have i (?:done|logged|had|completed))?(?: (this week|today|yesterday))?\??$/.test(lower)) {
    const scope = (lower.match(/\b(this week|today|yesterday)\b/) || [])[1] || 'this week';
    let sessions;
    if (scope === 'today') sessions = (state.studySessions || []).filter((s) => s.date === today);
    else if (scope === 'yesterday') sessions = (state.studySessions || []).filter((s) => s.date === dateKey(addDays(today, -1)));
    else { const keys = new Set(weekKeys()); sessions = (state.studySessions || []).filter((s) => keys.has(s.date)); }
    const mins = sessions.reduce((n, s) => n + (Number(s.minutes) || 0), 0);
    return result(`${scope === 'today' ? 'Today' : scope === 'yesterday' ? 'Yesterday' : 'This week'} you logged ${sessions.length} focus session${sessions.length === 1 ? '' : 's'} (${durText(mins)}).`);
  }
  if (/^(?:how many days in a row have i (?:studied|been studying)|what(?:'s| is) my study streak|how long is my study streak|study streak)\??$/.test(lower)) {
    const n = studyStreakDays(state);
    return result(n ? `You have studied ${n} day${n === 1 ? '' : 's'} in a row.${n === 1 ? ' One today keeps it alive.' : ' Keep it going.'}` : 'No study streak yet. Log a session today to start one.');
  }
  if (/^how (?:much|many (?:minutes|hours)) (?:more )?(?:do i need|is left|left|remaining|still needed)(?: to (?:hit|reach|meet))?(?: for| on| to (?:hit|reach|meet))? (?:my )?(?:weekly )?study goal\??$/.test(lower)
    || /^(?:how much is left of|how far am i from) my (?:weekly )?study goal\??$/.test(lower)) {
    const goal = Number(state.profile.weeklyStudyGoal) || 300;
    const done = weekStudyMinutes(state.studySessions);
    const left = Math.max(0, goal - done);
    if (!left) return result(`You hit your study goal. You have ${durText(done)} studied this week against a ${durText(goal)} goal.`);
    const now = new Date();
    const keys = weekKeys();
    const idx = keys.indexOf(today);
    const daysLeft = Math.max(1, keys.length - Math.max(0, idx));
    return result(`You have ${durText(done)} of ${durText(goal)} studied this week. ${durText(left)} to go, about ${Math.ceil(left / daysLeft)} minutes a day for the rest of the week.`);
  }
  if (/^(?:how long was my last (?:study|focus) session|what was my last (?:study|focus) session|when was my last (?:study|focus) session|my last study session)\??$/.test(lower)) {
    const s = latestSession(state);
    if (!s) return result('You have no study sessions logged yet.');
    const rel = s.date === today ? 'today' : s.date === dateKey(addDays(today, -1)) ? 'yesterday' : fmtDate(s.date);
    return result(`Your last study session was ${rel}: ${durText(s.minutes)} of ${s.subject || 'study'}.`);
  }
  if (/^(?:when did i last (?:study|studied|focus|do a focus session|have a study session)|last time i studied|what day did i last study)\??$/.test(lower)) {
    const s = latestSession(state);
    if (!s) return result('You have not logged a study session yet.');
    const days = diffDays(today, s.date);
    const rel = days === 0 ? 'today' : days === 1 ? 'yesterday' : `${days} days ago`;
    return result(`You last studied ${rel}${days > 1 ? ` (${fmtDate(s.date)})` : ''} — ${durText(s.minutes)} of ${s.subject || 'study'}.`);
  }

  // Gym queries
  if ((m = cleaned.match(/^(?:what(?:'s| is) my|show(?: me)? my|what are my|my) (?:personal records?|prs?)(?: for (.+))?\??$/i)) || /^(?:what(?:'s| is) my best lift|what(?:'s| is) my strongest lift)\??$/.test(lower)) {
    const prs = personalRecords(state.workouts);
    if (!prs.length) return result('No weighted lifts logged yet, so there are no personal records.');
    if (m && m[1]) {
      const one = bestMatch(prs, m[1], (p) => p.name, 0.5);
      if (!one) return fail(`No personal record found for “${cap(m[1])}”. You have records for: ${prs.slice(0, 6).map((p) => p.name).join(', ')}.`);
      return result(`Your best ${one.item.name} is ${fmtNum(one.item.weight, 1)} kg × ${one.item.reps} on ${fmtDate(one.item.date)}.`);
    }
    return result(`Personal records (${prs.length} lifts):\n${prs.slice(0, 5).map((p) => `• ${p.name}: ${fmtNum(p.weight, 1)} kg × ${p.reps}`).join('\n')}\nTop record: ${prs[0].name} at ${fmtNum(prs[0].weight, 1)} kg.`);
  }
  if (/^how much (?:did i lift|have i lifted|weight did i lift|volume did i (?:do|hit)|have i moved)(?: this week)?\??$/.test(lower)) {
    const list = weekWorkouts(state.workouts);
    const vol = list.reduce((n, w) => n + workoutVolume(w), 0);
    const sets = list.reduce((n, w) => n + workoutSetCount(w), 0);
    if (!list.length) return result('No workouts logged this week yet.');
    return result(`You lifted ${fmtNum(Math.round(vol))} kg across ${list.length} workout${list.length === 1 ? '' : 's'} this week (${sets} set${sets === 1 ? '' : 's'}).`);
  }
  if (/^(?:what workouts did i do|which workouts did i do|show (?:me )?my workouts|list (?:my )?workouts|workouts)(?: this week)?\??$/.test(lower)) {
    const list = weekWorkouts(state.workouts);
    if (!list.length) return result('No workouts logged this week yet. Say “log workout push day 45 minutes”.');
    return result(`Workouts this week:\n${list.map((w) => `• ${fmtDate(w.date, { weekday: 'short' })} — ${w.name}${w.durationMin ? ` (${w.durationMin} min)` : ''}${workoutVolume(w) ? `, ${fmtNum(Math.round(workoutVolume(w)))} kg volume` : ''}`).join('\n')}`);
  }
  if (/^how long was my last workout\??$/.test(lower)) {
    const w = latestWorkout(state);
    if (!w) return result('No workouts logged yet.');
    return result(`Your last workout was ${w.name} on ${dayName(w.date)}: ${w.durationMin ? durText(w.durationMin) : 'no duration saved'}.`);
  }
  if (/^how many (?:more )?workouts (?:do i need|are left|left|remain|to go)(?: to (?:hit|reach|meet))?(?: for| on| in)?(?: my)?(?: weekly)? gym goal\??$/.test(lower)
    || /^how many workouts do i need(?: to (?:hit|reach|meet))?(?: my)? gym goal\??$/.test(lower)) {
    const goal = Number(state.profile.weeklyGymGoal) || 4;
    const done = weekWorkouts(state.workouts).length;
    const left = Math.max(0, goal - done);
    if (!left) return result(`You hit your gym goal: ${done} workout${done === 1 ? '' : 's'} this week.`);
    return result(`You have ${done} of ${goal} workouts this week. ${left} more to go.`);
  }

  // Money queries
  if ((m = cleaned.match(/^(?:how much|what) (?:did|have) i (?:spend|spent)(?: money)?(?: (today|this week|this month|last month|yesterday))?\??$/i))) {
    const period = (m[1] || 'this month').toLowerCase();
    const key = period === 'this week' ? 'week' : period === 'this month' ? 'month' : period;
    const label = period === 'this week' ? 'this week' : period === 'today' ? 'today' : period === 'yesterday' ? 'yesterday' : period === 'last month' ? 'last month' : 'this month';
    const list = periodExpenses(state, key);
    if (!list.length) return result(`No expenses logged ${label}.`);
    const total = sumAmounts(list);
    return result(`You spent ${money(total, state)} ${label} across ${list.length} expense${list.length === 1 ? '' : 's'}.`);
  }
  if ((m = cleaned.match(/^(?:what was my|what(?:'s| is) my|show (?:me )?my|my) (?:biggest|largest|top) expense(?: (this month|last month|this week|today))?\??$/i)) || /^(?:what did i spend the most on|where did the most money go)(?: (?:this month|last month))?\??$/.test(lower)) {
    const scope = (lower.match(/\b(last month|this week|today|this month)\b/) || [])[1] || 'this month';
    const period = scope === 'this month' ? 'month' : scope === 'this week' ? 'week' : scope;
    const list = periodExpenses(state, period);
    if (!list.length) return result('No expenses logged for that period yet.');
    const top = [...list].sort((a, b) => (Number(b.amount) || 0) - (Number(a.amount) || 0))[0];
    return result(`Your biggest expense was ${top.title} at ${money(top.amount, state)} (${EXPENSE_CATEGORIES[top.category]?.label || cap(top.category || 'other')}) on ${fmtDate(top.date)}.`);
  }
  if (/^(?:where did my money go|where does my money go|what did i spend (?:my )?money on|spending breakdown|breakdown of my spending|what are my spending categories|show (?:me )?(?:my )?spending by category)\??$/.test(lower)) {
    return moneyBreakdownReply(state, 'month');
  }
  if (/^(?:what did i buy today|show (?:me )?(?:my )?recent expenses|recent expenses|show (?:me )?(?:my )?expenses(?: this month)?|list (?:my |recent )?expenses|what did i buy(?: this week| this month)?)\??$/.test(lower)) {
    const scope = /today/.test(lower) ? 'today' : /this week/.test(lower) ? 'week' : /this month/.test(lower) ? 'month' : 'recent';
    if (scope === 'recent') {
      const list = [...(state.expenses || [])].sort((a, b) => String(b.date || '').localeCompare(String(a.date || ''))).slice(0, 6);
      if (!list.length) return result('No expenses logged yet.');
      return result(`Recent expenses:\n${list.map((e) => `• ${fmtDate(e.date)} — ${e.title}: ${money(e.amount, state)}`).join('\n')}`);
    }
    const list = periodExpenses(state, scope);
    if (!list.length) return result(`Nothing logged for ${scope === 'today' ? 'today' : scope === 'week' ? 'this week' : 'this month'} yet.`);
    return result(`${scope === 'today' ? 'Today' : 'This month'} you bought:\n${list.map((e) => `• ${e.title}: ${money(e.amount, state)}${scope === 'today' && e.category ? ` (${EXPENSE_CATEGORIES[e.category]?.label || cap(e.category)})` : ''}`).join('\n')}\nTotal: ${money(sumAmounts(list), state)}.`);
  }
  if (/^(?:how much can i spend(?: a| per| each)? day|what(?:'s| is) my daily budget|how much (?:budget|money) (?:do i have|is) left(?: this month)?|how much of my budget is left|budget left(?: this month)?|budget status|how(?:'s| is) my budget(?: doing)?|how much is left in my budget)\??$/.test(lower)) {
    return dailyBudgetReply(state);
  }

  // Notes queries
  if ((m = cleaned.match(/^(?:search|look through|look in|find in|check) (?:my |the )?notes? for (.+?)\??$/i)) || (m = cleaned.match(/^find (?:a |the )?note (?:about|with|mentioning|that says) (.+?)\??$/i))) {
    const q = cleanQuery(m[1]);
    const qTok = tokens(q);
    const hits = (state.notes || []).filter((n) => {
      const hay = `${n.title} ${n.body || ''}`.toLowerCase();
      return qTok.length ? qTok.every((t) => hay.includes(t)) : hay.includes(q.toLowerCase());
    });
    if (!hits.length) return result(`No notes match “${cap(q)}”.`);
    return result(`Notes matching “${cap(q)}”:\n${hits.slice(0, 5).map((n) => `• ${n.title}${n.pinned ? ' (pinned)' : ''}`).join('\n')}`);
  }
  if (/^(?:show|list|what are) (?:my |the )?pinned notes\??$/.test(lower)) {
    const list = (state.notes || []).filter((n) => n.pinned);
    if (!list.length) return result('You have no pinned notes yet. Say “pin note <title>” to pin one.');
    return result(`Pinned notes:\n${list.map((n) => `• ${n.title}`).join('\n')}`);
  }
  if (/^how many notes(?: do i have| have i got| are there)?\??$/.test(lower)) {
    const n = (state.notes || []).length;
    const pinned = (state.notes || []).filter((x) => x.pinned).length;
    return result(n ? `You have ${n} note${n === 1 ? '' : 's'}${pinned ? `, ${pinned} pinned` : ''}.` : 'You have no notes yet.');
  }

  // Goals queries
  if ((m = cleaned.match(/^how am i doing on (?:my )?(.+?)(?:\s+goal)?\??$/i)) || (m = cleaned.match(/^how(?:'s| is) my (.+?) goal(?: going| doing)?\??$/i))) {
    if (/^my (?:day|week|list|habit)/.test(m[1])) {
      // not a goal
    } else {
      const goal = findGoal(state, m[1]);
      if (goal) {
        const p = goal.target ? pct(goal.current, goal.target) : 0;
        const left = Math.max(0, (Number(goal.target) || 0) - (Number(goal.current) || 0));
        const due = goal.deadline ? daysUntil(goal.deadline) : null;
        return result(`“${goal.title}” is at ${fmtNum(goal.current)} of ${fmtNum(goal.target)} ${goal.unit || ''} (${p}%).${goal.completed ? ' Completed.' : left ? ` ${fmtNum(left)} to go${due !== null ? `, ${due >= 0 ? `${due} day${due === 1 ? '' : 's'} left` : 'past its deadline'}` : ''}.` : ' The count is full — mark it complete.'}`);
      }
    }
  }
  if (/^(?:what|which) goals are due (this week|soon|next week|this month)\??$/.test(lower)) {
    const scope = lower.includes('month') ? 31 : lower.includes('next week') ? 14 : 7;
    const list = (state.goals || []).filter((g) => !g.completed && g.deadline && daysUntil(g.deadline) !== null && daysUntil(g.deadline) >= 0 && daysUntil(g.deadline) <= scope)
      .sort((a, b) => daysUntil(a.deadline) - daysUntil(b.deadline));
    if (!list.length) return result(`No goals are due in the next ${scope} days.`);
    return result(`Goals due soon:\n${list.map((g) => `• ${g.title} — ${fmtNum(g.current)}/${fmtNum(g.target)} ${g.unit || ''}, due ${fmtDate(g.deadline)} (${daysUntil(g.deadline)} day${daysUntil(g.deadline) === 1 ? '' : 's'} left)`).join('\n')}`);
  }
  if (/^how many goals have i (?:completed|finished|achieved|done)\??$/.test(lower)) {
    const done = (state.goals || []).filter((g) => g.completed);
    const active = (state.goals || []).filter((g) => !g.completed);
    if (!done.length) return result(`No goals completed yet — you have ${active.length} active goal${active.length === 1 ? '' : 's'} in progress.`);
    return result(`You have completed ${done.length} goal${done.length === 1 ? '' : 's'}: ${done.map((g) => g.title).join(', ')}.${active.length ? ` ${active.length} still in progress.` : ''}`);
  }

  // Book queries
  if ((m = cleaned.match(/^how many pages (?:are )?(?:left|remain|remaining)(?: in| of| for)?\s+(.+?)\??$/i))) {
    const b = findBook(state, m[1]);
    if (b) {
      const left = Math.max(0, (Number(b.totalPages) || 0) - (Number(b.currentPage) || 0));
      return result(left ? `“${b.title}” has ${left} page${left === 1 ? '' : 's'} left (page ${fmtNum(b.currentPage)} of ${fmtNum(b.totalPages)}).` : `“${b.title}” is finished — no pages left.`);
    }
  }
  if ((m = cleaned.match(/^(?:what page am i (?:on|at)(?: in| of)?|where am i in|how far am i (?:in|through)|how many pages have i read (?:of|in))\s+(.+?)\??$/i))) {
    const b = findBook(state, m[1]);
    if (b) {
      const p = b.totalPages ? pct(b.currentPage, b.totalPages) : 0;
      return result(`You are on page ${fmtNum(b.currentPage)} of ${fmtNum(b.totalPages)} in “${b.title}” (${p}%).`);
    }
  }
  if (/^how many pages did i read(?: today)?\??$/.test(lower) && /today/.test(lower)) {
    const n = Number(state.booksPagesLog?.[today]) || 0;
    return result(n ? `You read ${n} page${n === 1 ? '' : 's'} today.` : 'You have not logged any pages today. Say “read 20 pages of <book>” to add some.');
  }
  if (/^how many pages did i read this week\??$/.test(lower)) {
    const keys = weekKeys();
    const n = keys.reduce((sum, k) => sum + (Number(state.booksPagesLog?.[k]) || 0), 0);
    return result(n ? `You read ${n} page${n === 1 ? '' : 's'} this week.` : 'No reading logged this week yet.');
  }
  if (/^(?:which|what) books have i (?:finished|completed|read)(?: so far)?\??$/.test(lower)) {
    const list = (state.books || []).filter((b) => b.status === 'finished');
    if (!list.length) return result('No finished books yet. Say “finish reading <title>” when you turn the last page.');
    return result(`Finished books (${list.length}):\n${list.map((b) => `• ${b.title} by ${b.author || 'Unknown'}`).join('\n')}`);
  }
  if ((m = cleaned.match(/^do i (?:have|own) (?:a |any )?books?(?: by| from| about| on| called| named)?\s+(.+?)\??$/i))) {
    const q = cleanQuery(m[1]);
    const list = (state.books || []).filter((b) => { const sc = Math.max(matchScore(q, b.title), matchScore(q, b.author || '')); return sc >= 0.5; });
    if (!list.length) return result(`No, I could not find a book matching “${cap(q)}” on your shelf.`);
    return result(`Yes — ${list.map((b) => `“${b.title}” by ${b.author || 'Unknown'} (${b.status === 'reading' ? `page ${fmtNum(b.currentPage)}` : b.status})`).join('; ')}.`);
  }

  // Flashcard queries and quiz action
  if ((m = cleaned.match(/^(?:quiz me|quiz me on|review flashcards|start (?:a )?quiz|test me)(?: on| for| about)?\s*(.*)$/i))) {
    const deck = m[1] ? findDeck(state, m[1]) : [...(state.decks || [])].sort((a, b) => dueFlashcards(b).length - dueFlashcards(a).length)[0];
    if (!deck) return fail('You have no decks yet. Say “add a deck called Biology” first.');
    const due = dueFlashcards(deck).length;
    if (api.startReview) { api.startReview(deck.id); return result(`Opening a quiz for “${deck.name}” — ${due} of ${deck.cards.length} card${deck.cards.length === 1 ? '' : 's'} ready.`); }
    return result(`“${deck.name}” is ready with ${deck.cards.length} cards. Open Study to review it.`);
  }
  if ((m = cleaned.match(/^(?:what|which) cards (?:are )?(?:in|from) (?:the )?(.+?)(?: deck)?\??$/i))) {
    const d = findDeck(state, m[1]);
    if (d) return result(`“${d.name}” has ${d.cards.length} card${d.cards.length === 1 ? '' : 's'}:\n${d.cards.slice(0, 6).map((c) => `• ${c.front}`).join('\n')}${d.cards.length > 6 ? `\n…and ${d.cards.length - 6} more.` : ''}`);
  }
  if ((m = cleaned.match(/^how many cards (?:are )?(?:in|does) (?:the )?(.+?)(?: deck)?(?: have)?\??$/i))) {
    const d = findDeck(state, m[1]);
    if (d) { const due = dueFlashcards(d).length; return result(`“${d.name}” has ${d.cards.length} card${d.cards.length === 1 ? '' : 's'}, with ${due} due for review now.`); }
  }
  if (/^how many (?:flash)?cards (?:are )?due(?: today| now| for review)?\??$/.test(lower)) {
    const per = (state.decks || []).map((d) => ({ d, n: dueFlashcards(d).length }));
    const total = per.reduce((n, x) => n + x.n, 0);
    if (!total) return result('No flashcards are due right now. You are all caught up.');
    return result(`${total} flashcard${total === 1 ? '' : 's'} due today: ${per.filter((x) => x.n).map((x) => `${x.d.name} (${x.n})`).join(', ')}.`);
  }

  // Journal queries
  if ((m = cleaned.match(/^what did i (?:write|journal)(?: about)?\s+(today|yesterday|on .+?)\??$/i))) {
    const key = resolveDateText(m[1]);
    if (key) {
      const entry = (state.journal || []).find((j) => j.date === key);
      if (!entry) return result(`No journal entry found for ${m[1].toLowerCase().replace(/^on\s+/, '')}.`);
      const bits = [`${dayName(key)} — mood ${entry.mood}/5 (${moodMeta(entry.mood)?.label || ''}), energy ${entry.energy}/5.`];
      if (entry.text) bits.push(entry.text);
      if (entry.gratitude) bits.push(`Grateful for: ${entry.gratitude}`);
      return result(bits.join('\n'));
    }
  }
  if ((m = cleaned.match(/^how many (?:journal )?(?:pages|entries)(?: have i (?:written|journaled|filled)| did i (?:write|journal))?(?: in (?:my )?journal)?\??$/i))) {
    const n = (state.journal || []).length;
    if (!n) return result('You have no journal pages yet. Say “write in my journal: …” to start one.');
    const dates = new Set((state.journal || []).map((j) => j.date));
    let d = today, streak = 0;
    if (!dates.has(d)) d = dateKey(addDays(d, -1));
    while (dates.has(d) && streak < 400) { streak += 1; d = dateKey(addDays(d, -1)); }
    return result(`You have written ${n} journal page${n === 1 ? '' : 's'}${streak ? `, with a ${streak}-day streak` : ''}.`);
  }
  if (/^(?:what was my mood|how was my mood|what(?:'s| is) my mood)(?: this week| lately| over the last 7 days)?\??$/.test(lower)) {
    const cutoff = dateKey(addDays(today, -6));
    const entries = (state.journal || []).filter((j) => j.date >= cutoff && j.date <= today && Number(j.mood) > 0);
    if (!entries.length) return result('No mood entries in the last 7 days. Say “my mood is good” to log one.');
    const avg = round(entries.reduce((n, j) => n + Number(j.mood), 0) / entries.length, 1);
    const rounded = clamp(Math.round(avg), 1, 5);
    const latest = [...entries].sort((a, b) => b.date.localeCompare(a.date))[0];
    return result(`Your mood this week averages ${fmtNum(avg, 1)}/5 (${moodMeta(rounded)?.label || ''}) across ${entries.length} entr${entries.length === 1 ? 'y' : 'ies'}. Latest: ${moodMeta(latest.mood)?.label || latest.mood + '/5'} on ${fmtDate(latest.date)}.`);
  }

  // Settings queries
  if (/^(?:what|which) theme(?: am i (?:using|on)| do i use| is (?:on|active|set)| am i using)?\??$/.test(lower)) {
    const t = THEMES.find((x) => x.id === state.profile?.theme) || THEMES[0];
    return result(`You are using the ${t.name} theme.`);
  }
  if (/^(?:what(?:'s| is)|what|which) (?:my )?accent(?: colou?r)?\??$/.test(lower)) {
    const a = state.profile?.accent;
    return result(a ? `Your accent colour is ${a}.` : 'You are using the default terracotta accent.');
  }
  if (/^how (?:much|many) (?:xp|points) (?:do i need )?(?:to go |until |left |remaining )?(?:to |for |until )?(?:the )?next level\??$/.test(lower) || /^(?:what(?:'s| is) my level|what level am i(?: on)?|how much xp do i have)\??$/.test(lower)) {
    const info = getLevelInfo(state.xp);
    if (info.next) return result(`You are level ${info.number}, ${info.name}, with ${fmtNum(info.xp)} XP. ${fmtNum(info.toNext)} XP to ${info.next.name} (level ${info.number + 1}).`);
    return result(`You are level ${info.number}, ${info.name}, with ${fmtNum(info.xp)} XP. That is the top level — wonderful.`);
  }
  if (/^(?:what(?:'s| is)|what|which) (?:my )?currency\??$/.test(lower)) {
    return result(`Your currency is ${state.profile?.currency || 'USD'}.`);
  }
  if (/^(?:what(?:'s| is)|what|which) (?:my )?(?:weekly )?gym goal\??$/.test(lower)) {
    const goal = Number(state.profile?.weeklyGymGoal) || 4;
    return result(`Your weekly gym goal is ${goal} workout${goal === 1 ? '' : 's'}. You have ${weekWorkouts(state.workouts).length} so far this week.`);
  }
  if (/^(?:what(?:'s| is)|what|which) (?:my )?(?:weekly )?study goal\??$/.test(lower)) {
    const goal = Number(state.profile?.weeklyStudyGoal) || 300;
    return result(`Your weekly study goal is ${durText(goal)}. You have studied ${durText(weekStudyMinutes(state.studySessions))} this week.`);
  }

  return null;
}

/* ============================================================
   EDITS AND ACTIONS
   ============================================================ */
export function handleSkillEdit(cleaned, lower, state, api) {
  let m;
  const today = todayKey();

  // Cancel with nothing pending
  if (/^(?:cancel|cancel that|never\s?mind|nevermind|forget it|nothing|no thanks)\??$/.test(lower)) {
    return result('Nothing to cancel. What would you like to do?');
  }

  // Calendar export
  if (/^(?:export|download|save)\s+(?:my\s+|the\s+)?(?:calendar|cal|events?)(?:\s+(?:as|to)\s+(?:an?\s+)?(?:ics|ical|calendar file|file))?\??$/.test(lower)
    || /^(?:export|download)\s+(?:my\s+)?(?:calendar|ics)\b.*$/.test(lower)) {
    if (api.exportCalendar) { api.exportCalendar(); return result('Exporting your calendar as an .ics file. You can import it into any calendar app.'); }
    return result('Open Settings and tap “Export calendar” to download your .ics file.', { understood: true });
  }

  /* ---------- To-do edits ---------- */
  if ((m = cleaned.match(/^(?:set|change|update|push)\s+(?:the\s+)?due(?:\s+date)?\s+(?:of|for|on)\s+(.+?)\s+(?:to|for)\s+(.+)$/i))
    || (m = cleaned.match(/^(?:set|change|update)\s+(.+?)(?:'s)?\s+due(?:\s+date)?\s+(?:to|for)\s+(.+)$/i))) {
    const task = findTask(state, m[1]);
    if (task) {
      const key = resolveDateText(m[2]);
      if (!key) return fail(`I could not read “${cap(m[2])}” as a date. Try “tomorrow”, “Friday” or “December 31”.`);
      api.perform((s) => { const t = s.tasks.find((x) => x.id === task.id); if (t) { t.due = key; t.updatedAt = Date.now(); } });
      return editResult(`Set “${task.title}” due ${relativeDay(key) === 'Today' ? 'today' : relativeDay(key) === 'Tomorrow' ? 'tomorrow' : dayName(key)}.`);
    }
  }
  if ((m = cleaned.match(/^(?:clear|remove|delete|reset)\s+(?:the\s+)?due(?:\s+date)?\s+(?:of|for|on|from)\s+(.+)$/i))
    || (m = cleaned.match(/^(?:clear|remove|delete|reset)\s+(.+?)(?:'s)?\s+due(?:\s+date)?$/i))) {
    const task = findTask(state, m[1]);
    if (task) {
      api.perform((s) => { const t = s.tasks.find((x) => x.id === task.id); if (t) { t.due = ''; t.updatedAt = Date.now(); } });
      return editResult(`Cleared the due date on “${task.title}”.`);
    }
  }
  if ((m = cleaned.match(/^(?:set|change|update|move)\s+(?:the\s+)?(?:due\s+)?time\s+(?:of|for|on)\s+(.+?)\s+(?:to|at|for)\s+(.+)$/i))
    || (m = cleaned.match(/^(?:set|change|update)\s+(.+?)(?:'s)?\s+(?:due\s+)?time\s+(?:to|at|for)\s+(.+)$/i))) {
    const task = findTask(state, m[1]);
    if (task) {
      const time = resolveTimeText(m[2]);
      if (!time) return fail(`I could not read “${cap(m[2])}” as a time. Try “6pm” or “18:30”.`);
      api.perform((s) => { const t = s.tasks.find((x) => x.id === task.id); if (t) { t.time = time; t.updatedAt = Date.now(); } });
      return editResult(`Set “${task.title}” for ${timeLabel(time)}.`);
    }
  }
  if ((m = cleaned.match(/^(?:clear|remove|delete|reset)\s+(?:the\s+)?(?:due\s+)?time\s+(?:of|for|on|from)\s+(.+)$/i))) {
    const task = findTask(state, m[1]);
    if (task) {
      api.perform((s) => { const t = s.tasks.find((x) => x.id === task.id); if (t) { t.time = ''; t.updatedAt = Date.now(); } });
      return editResult(`Cleared the time on “${task.title}”.`);
    }
  }
  if ((m = cleaned.match(/^(raise|increase|bump(?:\s+up)?|lift|lower|decrease|drop|reduce)\s+(?:the\s+)?priority\s+(?:of|for|on)\s+(.+?)(?:\s+(?:to|by)\s+.*)?$/i))
    || (m = cleaned.match(/^(raise|increase|bump(?:\s+up)?|lift|lower|decrease|drop|reduce)\s+(?:the\s+)?(.+?)\s+priority(?:\s+(?:to|by)\s+.*)?$/i))) {
    const up = /^(?:raise|increase|bump|lift)/.test(m[1].toLowerCase());
    const task = findTask(state, m[2]);
    if (task) {
      const order = ['low', 'medium', 'high'];
      const idx = Math.max(0, order.indexOf(task.priority || 'medium'));
      const next = order[clamp(idx + (up ? 1 : -1), 0, 2)];
      if (next === (task.priority || 'medium')) return result(`“${task.title}” is already ${up ? 'high' : 'low'} priority.`);
      api.perform((s) => { const t = s.tasks.find((x) => x.id === task.id); if (t) { t.priority = next; t.updatedAt = Date.now(); } });
      return editResult(`Set “${task.title}” to ${next} priority.`);
    }
  }
  if ((m = cleaned.match(/^(?:duplicate|copy|clone)\s+(?:the\s+|my\s+)?(?:task|to-?do|todo)\s*[:]?\s*(.+)$/i))) {
    const task = findTask(state, m[1]);
    if (task) {
      const copy = { ...task, id: uid('t'), title: `${task.title} (copy)`, done: false, completedAt: null, createdAt: Date.now(), updatedAt: Date.now(), source: 'manual' };
      api.perform((s) => { s.tasks = s.tasks || []; s.tasks.push(copy); });
      return editResult(`Duplicated “${task.title}” as “${copy.title}”.`);
    }
    return fail(`I could not find a task called “${cap(cleanQuery(m[1]))}”.`);
  }
  if ((m = cleaned.match(/^(?:complete|finish|tick(?:\s+off)?|check(?:\s+off)?|mark)\s+(?:all|every)\s+(?:of\s+)?(?:my\s+|the\s+)?(?:open\s+)?(?:tasks?|to-?dos?|todos)\s+(?:that\s+are\s+)?(?:due|for)\s+(today|tomorrow)\??$/i))
    || (m = cleaned.match(/^(?:complete|finish|tick(?:\s+off)?|check(?:\s+off)?)\s+(?:all|every)\s+(?:of\s+)?(?:my\s+)?(?:tasks?|to-?dos?|todos)\s+(today|tomorrow)\??$/i))) {
    const key = resolveDateText(m[1]);
    const list = openTasks(state).filter((t) => t.due === key);
    if (!list.length) return result(`No open tasks are due ${m[1].toLowerCase()} — nothing to tick off.`);
    const ids = new Set(list.map((t) => t.id));
    api.perform((s) => { for (const t of s.tasks || []) if (ids.has(t.id)) { t.done = true; t.completedAt = Date.now(); t.updatedAt = Date.now(); } });
    return editResult(`Completed ${list.length} task${list.length === 1 ? '' : 's'} due ${m[1].toLowerCase()}: ${list.map((t) => t.title).join(', ')}.`);
  }
  if (/^(?:move|reschedule|push|bring|shift)\s+(?:all|every|my)\s+(?:of\s+)?(?:my\s+)?overdue(?:\s+tasks?)?(?:\s+to\s+today)?\??$/.test(lower)
    || /^(?:move|reschedule|push|bring|shift)\s+(?:all|every)\s+(?:my\s+)?(?:tasks?|to-?dos?|todos)\s+(?:that\s+are\s+)?overdue(?:\s+to\s+today)?\??$/.test(lower)) {
    const list = openTasks(state).filter((t) => t.due && t.due < today);
    if (!list.length) return result('No overdue tasks — your list is caught up.');
    api.perform((s) => { for (const t of s.tasks || []) if (!t.done && t.due && t.due < today) { t.due = today; t.updatedAt = Date.now(); } });
    return editResult(`Moved ${list.length} overdue task${list.length === 1 ? '' : 's'} to today: ${list.map((t) => t.title).join(', ')}.`);
  }
  if ((m = cleaned.match(/^(?:focus(?:\s+on)?|start(?:\s+a)?\s+focus(?:\s+timer)?\s+(?:on|for|with)|start\s+focus\s+on|work\s+on)\s+(?:the\s+|my\s+)?(?:task\s+)?(.+)$/i))) {
    const q = cleanQuery(m[1], ['task']);
    const task = findTask(state, q);
    const subject = task ? task.title : cap(q);
    const t = state.focusTimer || {};
    const mins = Number(t.durations?.focus) || 25;
    api.perform((s) => {
      s.focusTimer = s.focusTimer || {};
      s.focusTimer.mode = 'focus';
      s.focusTimer.running = true;
      s.focusTimer.countUp = false;
      s.focusTimer.endsAt = Date.now() + mins * 60000;
      s.focusTimer.remainingSec = mins * 60;
      s.focusTimer.elapsedSec = 0;
      s.focusTimer.subject = subject;
      s.focusTimer.sessionStart = Date.now();
      s.focusTimer.timerId = null;
    }, { active: true, key: 'focus:timer' });
    return editResult(`Focus timer started for ${durText(mins)} on “${subject}”.`);
  }
  if ((m = cleaned.match(/^(?:clear|remove|delete|erase|wipe)\s+(?:the\s+|my\s+)?notes?\s+(?:on|from|of|for)\s+(?:the\s+)?(?:task\s+)?(.+)$/i))) {
    const task = findTask(state, m[1]);
    if (task) {
      api.perform((s) => { const t = s.tasks.find((x) => x.id === task.id); if (t) { t.notes = ''; t.updatedAt = Date.now(); } });
      return editResult(`Cleared the notes on “${task.title}”.`);
    }
  }

  /* ---------- Event edits ---------- */
  if ((m = cleaned.match(/^(?:make|set)\s+(.+?)\s+(\d+(?:\.\d+)?|\w+)\s*(minutes?|mins?|hours?|hrs?)\s+long$/i))
    || (m = cleaned.match(/^(?:set|change|make)\s+(?:the\s+)?duration\s+(?:of|for|on)\s+(.+?)\s+(?:to|at)\s+(.+)$/i))) {
    const ev = findEvent(state, m[1]);
    if (ev) {
      const minutes = extractMinutes(/long$/i.test(m[0]) ? `${m[2]} ${m[3]}` : m[2]) ?? extractNumber(m[2]);
      if (!minutes) return fail('Tell me how long it should be, like “90 minutes” or “1 hour”.');
      if (!ev.start) return fail(`“${ev.title}” has no start time, so I cannot set a duration. Add a start time first.`);
      const newEnd = minutesToTime(Math.min(23 * 60 + 59, timeToMinutes(ev.start) + minutes));
      api.perform((s) => { const e = s.events.find((x) => x.id === ev.id); if (e) { e.end = newEnd; e.updatedAt = Date.now(); } });
      return editResult(`“${ev.title}” is now ${durText(minutes)} long (${timeRange(ev.start, newEnd)}).`);
    }
  }
  if ((m = cleaned.match(/^(?:duplicate|copy|clone)\s+(?:the\s+)?event\s+(.+)$/i))) {
    const ev = findEvent(state, m[1]);
    if (ev) {
      const copy = { ...ev, id: uid('e'), title: `${ev.title} (copy)`, date: dateKey(addDays(ev.date, 7)), createdAt: Date.now(), updatedAt: Date.now() };
      api.perform((s) => { s.events = s.events || []; s.events.push(copy); });
      return editResult(`Duplicated “${ev.title}” to ${dayName(copy.date)} at ${eventTime(copy)}.`);
    }
    return fail(`I could not find an event called “${cap(cleanQuery(m[1]))}”.`);
  }
  if ((m = cleaned.match(/^(?:set|change|move|update)\s+(?:the\s+)?start\s+time\s+(?:of|for|on)\s+(.+?)\s+(?:to|at)\s+(.+)$/i))) {
    const ev = findEvent(state, m[1]);
    if (ev) {
      const start = resolveTimeText(m[2]);
      if (!start) return fail(`I could not read “${cap(m[2])}” as a time. Try “1pm” or “13:00”.`);
      const length = ev.start && ev.end ? Math.max(0, timeToMinutes(ev.end) - timeToMinutes(ev.start)) : 60;
      const end = minutesToTime(Math.min(23 * 60 + 59, timeToMinutes(start) + (length || 60)));
      api.perform((s) => { const e = s.events.find((x) => x.id === ev.id); if (e) { e.start = start; e.end = end; e.updatedAt = Date.now(); } });
      return editResult(`“${ev.title}” now starts at ${timeLabel(start)} (${timeRange(start, end)}).`);
    }
  }
  if ((m = cleaned.match(/^(?:extend|lengthen|add)\s+(.+?)\s+by\s+(.+)$/i)) || (m = cleaned.match(/^add\s+(.+?)\s+to\s+(?:the\s+)?(.+)$/i))) {
    const firstPart = (m[1] || '').trim();
    const looksLikeTime1 = extractMinutes(firstPart) !== null;
    const ev = findEvent(state, looksLikeTime1 ? m[2] : m[1]);
    if (ev) {
      const raw = looksLikeTime1 ? firstPart : m[2];
      const minutes = extractMinutes(raw) ?? (/^\d+$/.test(raw.trim()) ? Number(raw.trim()) : null);
      if (minutes) {
        if (!ev.end) return fail(`“${ev.title}” has no end time to extend.`);
        const newEnd = minutesToTime(Math.min(23 * 60 + 59, timeToMinutes(ev.end) + minutes));
        api.perform((s) => { const e = s.events.find((x) => x.id === ev.id); if (e) { e.end = newEnd; e.updatedAt = Date.now(); } });
        return editResult(`Extended “${ev.title}” by ${durText(minutes)}. It now ends at ${timeLabel(newEnd)}.`);
      }
    }
  }
  if ((m = cleaned.match(/^(?:clear|remove|delete|erase|wipe)\s+(?:the\s+|my\s+)?notes?\s+(?:on|from|of|for)\s+(?:the\s+)?(?:event|appointment|meeting|class)\s+(.+)$/i))) {
    const ev = findEvent(state, m[1]);
    if (ev) {
      api.perform((s) => { const e = s.events.find((x) => x.id === ev.id); if (e) { e.notes = ''; e.updatedAt = Date.now(); } });
      return editResult(`Cleared the note on “${ev.title}”.`);
    }
    return fail(`I could not find an event called “${cap(cleanQuery(m[1]))}”.`);
  }

  /* ---------- Category changes (task, event or expense) ---------- */
  if ((m = cleaned.match(/^(?:set|change|update|move)\s+(?:the\s+)?category\s+(?:of|for|on)\s+(.+?)\s+to\s+(.+)$/i))) {
    let q = m[1].trim();
    const catRaw = m[2].trim().toLowerCase();
    const noun = /\b(expense|task|to-?do|todo|event|appointment|meeting|class)\b/i.exec(q)?.[1]?.toLowerCase() || '';
    q = cleanQuery(q.replace(/\s+(?:expense|task|to-?do|todo|event|appointment|meeting)$/i, ''));
    const taskCatAlias = { study: 'study', school: 'study', gym: 'gym', workout: 'gym', health: 'health', wellness: 'health', personal: 'personal', admin: 'admin', work: 'admin' };
    const eventCatAlias = { study: 'study', school: 'study', gym: 'gym', workout: 'gym', class: 'class', lecture: 'class', personal: 'personal', social: 'personal', health: 'health', wellness: 'health', admin: 'admin' };
    const expenseCatAlias = { groceries: 'groceries', grocery: 'groceries', food: 'eating', eating: 'eating', restaurant: 'eating', coffee: 'eating', transport: 'transport', travel: 'transport', home: 'home', household: 'home', wellness: 'wellness', health: 'wellness', fun: 'fun', entertainment: 'fun', shopping: 'fun', bills: 'bills', bill: 'bills', other: 'other' };
    const keyRaw = catRaw.replace(/^(?:the\s+)?/, '');
    if (noun === 'expense' || (expenseCatAlias[keyRaw] && !noun && !findTask(state, q) && !findEvent(state, q))) {
      const cat = expenseCatAlias[keyRaw];
      const ex = findExpense(state, q);
      if (!cat) return fail(`Unknown expense category. Try groceries, eating, transport, home, wellness, fun, bills or other.`);
      if (!ex) return fail(`I could not find an expense called “${cap(q)}”.`);
      api.perform((s) => { const x = s.expenses.find((e) => e.id === ex.id); if (x) { x.category = cat; x.updatedAt = Date.now(); } });
      return editResult(`Changed “${ex.title}” to ${EXPENSE_CATEGORIES[cat].label}.`);
    }
    if (noun === 'event' || (!findTask(state, q) && findEvent(state, q))) {
      const cat = eventCatAlias[keyRaw] || (CATEGORY_META[keyRaw] ? keyRaw : null);
      const ev = findEvent(state, q);
      if (!cat) return fail(`Unknown event category. Try study, class, gym, health, personal or admin.`);
      if (!ev) return fail(`I could not find an event called “${cap(q)}”.`);
      api.perform((s) => { const e = s.events.find((x) => x.id === ev.id); if (e) { e.category = cat; e.updatedAt = Date.now(); } });
      return editResult(`Changed “${ev.title}” to ${CATEGORY_META[cat]?.label || cap(cat)}.`);
    }
    if (noun === 'task' || noun === 'todo' || noun === 'to-do' || findTask(state, q)) {
      const cat = taskCatAlias[keyRaw] || (TASK_CATEGORIES[keyRaw] ? keyRaw : null);
      const task = findTask(state, q);
      if (!cat) return fail(`Unknown task category. Try study, gym, health, personal or admin.`);
      if (!task) return fail(`I could not find a task called “${cap(q)}”.`);
      api.perform((s) => { const t = s.tasks.find((x) => x.id === task.id); if (t) { t.category = cat; t.updatedAt = Date.now(); } });
      return editResult(`Changed “${task.title}” to ${TASK_CATEGORIES[cat].label}.`);
    }
    if (expenseCatAlias[keyRaw]) {
      const ex = findExpense(state, q);
      if (ex) {
        api.perform((s) => { const x = s.expenses.find((e) => e.id === ex.id); if (x) { x.category = expenseCatAlias[keyRaw]; x.updatedAt = Date.now(); } });
        return editResult(`Changed “${ex.title}” to ${EXPENSE_CATEGORIES[expenseCatAlias[keyRaw]].label}.`);
      }
    }
  }

  /* ---------- Habits and wellness ---------- */
  if (/^(?:complete|finish|tick(?:\s+off)?|check(?:\s+off)?|do)\s+(?:all|every)\s+(?:of\s+)?(?:my\s+|the\s+)?habits?(?:\s+for\s+today)?\??$/.test(lower)) {
    const open = (state.habits || []).filter((h) => !habitDone(h, today));
    if (!open.length) return result((state.habits || []).length ? 'All habits are already ticked for today.' : 'You have no habits yet.');
    const ids = new Set(open.map((h) => h.id));
    api.perform((s) => {
      const now = Date.now();
      for (const h of s.habits || []) if (ids.has(h.id)) {
        h.completions = h.completions || {};
        const dayKey = `habitday:${h.id}:${today}`;
        const oldMark = Number(s.tombstones?.[dayKey]) || 0;
        const stamp = Math.max(now, oldMark + 1);
        h.completions[today] = stamp;
        if (s.tombstones) delete s.tombstones[dayKey];
        h.updatedAt = stamp;
      }
    }, { active: true, xp: 10, key: `habits:${today}` });
    return editResult(`Ticked ${open.length} habit${open.length === 1 ? '' : 's'} for today: ${open.map((h) => h.name).join(', ')}.`);
  }
  if (/^(?:clear|reset|untick|uncheck|remove)\s+(?:all\s+)?(?:my\s+|the\s+)?habit\s+(?:ticks?|marks?|checks?|completions?)(?:\s+for\s+today)?\??$/.test(lower)
    || /^(?:clear|reset|untick|uncheck)\s+(?:all\s+)?(?:my\s+)?habits?(?:\s+for\s+today)?\??$/.test(lower)) {
    const done = (state.habits || []).filter((h) => habitDone(h, today));
    if (!done.length) return result('No habits are ticked for today.');
    const ids = new Set(done.map((h) => h.id));
    api.perform((s) => {
      const mark = Date.now();
      if (!s.tombstones || typeof s.tombstones !== 'object') s.tombstones = {};
      for (const h of s.habits || []) if (ids.has(h.id)) {
        if (h.completions) delete h.completions[today];
        s.tombstones[`habitday:${h.id}:${today}`] = mark;
        h.updatedAt = mark;
      }
    });
    return editResult(`Cleared ${done.length} habit tick${done.length === 1 ? '' : 's'} for today.`);
  }
  if (/^(?:log|record|do|done|completed?|finish(?:ed)?|add)\s+(?:a\s+|one\s+|another\s+)?breathing(?:\s+(?:session|exercise|reset))?\b.*$/i.test(cleaned)
    || /^(?:i\s+)?(?:did|finished|completed)\s+(?:a\s+)?breathing(?:\s+(?:session|exercise|reset))?\b.*$/i.test(cleaned)) {
    const count = (Number(state.wellness?.breathing?.[today]) || 0) + 1;
    api.perform((s) => { s.wellness = s.wellness || { water: {}, sleep: {}, breathing: {} }; s.wellness.breathing = s.wellness.breathing || {}; s.wellness.breathing[today] = count; }, { active: true, xp: 5, key: `breathing:${today}` });
    return editResult(`Logged a breathing session. That is ${count} today.${count >= 2 ? ' Nicely done.' : ''}`);
  }
  if ((m = cleaned.match(/^(?:i\s+)?slept\s+from\s+(.+?)\s+(?:to|until|till)\s+(.+?)\??$/i))
    || (m = cleaned.match(/^(?:i\s+)?(?:went to bed|fell asleep)\s+(?:at\s+)?(.+?)\s+and\s+(?:woke|got)\s+up\s+(?:at\s+)?(.+?)\??$/i))) {
    const parseClock = (tok) => {
      const t = String(tok || '').toLowerCase().replace(/[.?!]/g, '').trim();
      const mm = t.match(/^(\d{1,2})(?::(\d{2}))?\s*(am|pm|a\.m\.|p\.m\.)?$/);
      if (!mm) return null;
      let h = Number(mm[1]); const min = mm[2] ? Number(mm[2]) : 0;
      const mer = (mm[3] || '').replace(/\./g, '');
      if (h > 23 || min > 59) return null;
      if (mer === 'pm' && h < 12) h += 12;
      if (mer === 'am' && h === 12) h = 0;
      return { mins: h * 60 + min, h, mer };
    };
    const a = parseClock(m[1]), b = parseClock(m[2]);
    if (a && b) {
      let start = a.mins, end = b.mins;
      if (!a.mer && !b.mer) {
        if (end <= start) { if (a.h < 12) start += 12 * 60; if (b.h < 12) end += 12 * 60; }
      }
      if (end <= start) end += 24 * 60;
      const hours = clamp(round((end - start) / 60, 1), 0, 16);
      if (!hours) return fail('That came out as zero hours. Check the bed and wake times.');
      api.perform((s) => { s.wellness = s.wellness || { water: {}, sleep: {}, breathing: {} }; s.wellness.sleep = s.wellness.sleep || {}; s.wellness.sleep[today] = hours; markWellness(s, 'sleep', today); }, { active: true, xp: 5, key: `sleep:${today}` });
      return editResult(`Logged ${fmtNum(hours, 1)} hour${hours === 1 ? '' : 's'} of sleep for last night.`);
    }
  }
  if ((m = cleaned.match(/^(?:set|change|update|mark)\s+(?:my\s+)?water(?:\s+intake)?\s+(?:to|at)\s+(.+?)(?:\s+glasses?)?\??$/i))) {
    let n = extractNumber(m[1]);
    if (n === null) {
      const raw = m[1].trim().toLowerCase().split(/\s+/)[0];
      n = numberFromToken(raw);
    }
    if (n === null) return fail('Tell me how many glasses, like “set water to 5”.');
    const next = clamp(Math.round(n), 0, 8);
    api.perform((s) => { s.wellness = s.wellness || { water: {}, sleep: {}, breathing: {} }; s.wellness.water = s.wellness.water || {}; s.wellness.water[today] = next; markWellness(s, 'water', today); }, { active: next > 0, xp: next >= 8 ? 10 : 0, key: `water:${today}` });
    return editResult(`Water set to ${next} of 8 glasses today.${next >= 8 ? ' Beautifully hydrated.' : ''}`);
  }
  if ((m = cleaned.match(/^(?:i(?:'m| am)\s+(?:at|on)|i\s+have)\s+(.+?)\s+(?:glasses?|cups?)\s+(?:of\s+)?water(?:\s+today)?\??$/i))) {
    const n = extractNumber(m[1]) ?? numberFromToken(m[1].trim());
    if (n !== null) {
      const next = clamp(Math.round(n), 0, 8);
      api.perform((s) => { s.wellness = s.wellness || { water: {}, sleep: {}, breathing: {} }; s.wellness.water = s.wellness.water || {}; s.wellness.water[today] = next; markWellness(s, 'water', today); }, { active: next > 0, key: `water:${today}` });
      return editResult(`Water set to ${next} of 8 glasses today.`);
    }
  }
  if (/^(?:reset|clear|remove|delete)\s+(?:my\s+|today'?s\s+)?water(?:\s+(?:intake|log|count))?(?:\s+(?:for\s+)?today)?\??$/.test(lower)) {
    api.perform((s) => { s.wellness = s.wellness || { water: {}, sleep: {}, breathing: {} }; s.wellness.water = s.wellness.water || {}; s.wellness.water[today] = 0; markWellness(s, 'water', today); }, { key: `water:${today}` });
    return editResult('Water count reset to 0 for today.');
  }

  /* ---------- Timer edits ---------- */
  if ((m = cleaned.match(/^(?:add|give|extend)\s+(.+?)\s+(?:more\s+)?(?:minutes?|mins?)\s+to\s+(?:my\s+|the\s+)?(?:focus\s+|study\s+)?timer\??$/i))
    || (m = cleaned.match(/^(?:add|give|extend)\s+(.+?)\s+to\s+(?:my\s+|the\s+)?(?:focus\s+|study\s+)?timer\??$/i))) {
    const raw = m[1].trim();
    const minutes = extractMinutes(/\d|minute|hour|half/.test(raw) ? raw : `${raw} minutes`) ?? extractNumber(raw);
    if (!minutes) return fail('Tell me how many minutes to add, like “add 5 minutes to my timer”.');
    const t = state.focusTimer || {};
    const nextSec = (Number(t.remainingSec) || 0) + minutes * 60;
    api.perform((s) => {
      s.focusTimer = s.focusTimer || {};
      s.focusTimer.remainingSec = nextSec;
      if (s.focusTimer.running) s.focusTimer.endsAt = (Number(s.focusTimer.endsAt) || Date.now()) + minutes * 60000;
      else s.focusTimer.endsAt = null;
    }, { key: 'focus:timer' });
    return editResult(`Added ${durText(minutes)} to your timer. It now has ${durText(Math.round(nextSec / 60))} on it.`);
  }

  /* ---------- Workout edits ---------- */
  if ((m = cleaned.match(/^(?:remove|delete|take out|drop)\s+(.+?)\s+from\s+(?:my\s+|the\s+)?(?:last|latest|most recent|last workout with)?\s*workout\??$/i))) {
    const found = findExerciseWorkout(state, m[1]);
    if (!found) return fail(`I could not find “${cap(cleanQuery(m[1]))}” in your recent workouts.`);
    const workoutId = found.workout.id;
    const exName = found.exercise.name;
    api.perform((s) => { const w = s.workouts.find((x) => x.id === workoutId); if (w) { w.exercises = (w.exercises || []).filter((ex) => ex.name !== exName); w.updatedAt = Date.now(); } });
    return editResult(`Removed ${exName} from “${found.workout.name}” (${fmtDate(found.workout.date)}).`);
  }
  if ((m = cleaned.match(/^(?:set|change|update)\s+(?:the\s+)?weight\s+(?:of|for|on)\s+(.+?)\s+(?:to|at)\s+(.+)$/i))
    || (m = cleaned.match(/^(?:set|change|update)\s+(.+?)\s+weight\s+(?:to|at)\s+(.+)$/i))) {
    const found = findExerciseWorkout(state, m[1]);
    if (found) {
      const raw = m[2].trim();
      const num = extractNumber(raw);
      if (num === null) return fail('Tell me the new weight, like “60kg”.');
      const isLb = /\b(?:lb|lbs|pounds?)\b/i.test(raw);
      const kg = isLb ? displayToKg(num, 'lb') : num;
      const weight = round(kg, 1);
      api.perform((s) => {
        const w = s.workouts.find((x) => x.id === found.workout.id);
        const ex = w?.exercises?.find((e) => e.name === found.exercise.name);
        if (ex) for (const set of ex.sets || []) set.weight = weight;
        if (ex && w) w.updatedAt = Date.now();
      });
      return editResult(`Set ${found.exercise.name} to ${fmtNum(weight, 1)} kg in “${found.workout.name}”.`);
    }
  }
  if ((m = cleaned.match(/^(?:add|append|write|log)\s+(?:a\s+)?note\s+(?:to|on|for)\s+(?:my\s+|the\s+)?(?:(?:last|latest|most recent)\s+)?workout\s*[:,\-]?\s*(.+)$/i))
    || (m = cleaned.match(/^(?:set|change|update)\s+(?:the\s+)?note\s+(?:on|for)\s+(?:my\s+|the\s+)?(?:(?:last|latest|most recent)\s+)?workout\s+to\s*[:,\-]?\s*(.+)$/i))) {
    const w = latestWorkout(state);
    if (!w) return fail('You have no workouts logged yet.');
    const text = cleanPunct(m[1]);
    if (!text) return fail('What should the note say?');
    api.perform((s) => { const x = s.workouts.find((y) => y.id === w.id); if (x) { x.notes = /^add|^append|^write|^log/i.test(cleaned) && x.notes ? `${x.notes}\n${text}` : text; x.updatedAt = Date.now(); } });
    return editResult(`Saved a note on “${w.name}”.`);
  }

  /* ---------- Money edits ---------- */
  if ((m = cleaned.match(/^(increase|raise|bump|add|decrease|reduce|lower|cut|drop)\s+(?:my\s+|the\s+)?(?:monthly\s+)?budget\s+by\s+(.+)$/i))) {
    const up = /^(?:increase|raise|bump|add)/.test(m[1].toLowerCase());
    const delta = extractNumber(m[2]);
    if (delta === null) return fail('How much should the budget change by? Try “by 100”.');
    const next = Math.max(0, round((Number(state.profile?.monthlyBudget) || 0) + (up ? delta : -delta), 2));
    api.perform((s) => { s.profile.monthlyBudget = next; s.profile.updatedAt = Date.now(); });
    return editResult(`Monthly budget ${up ? 'increased' : 'decreased'} to ${money(next, state)}.`);
  }
  if (/^(?:remove|clear|delete|reset|drop)\s+(?:my\s+|the\s+)?(?:monthly\s+)?budget\??$/.test(lower)) {
    if (!state.profile?.monthlyBudget) return result('You have no monthly budget set right now.');
    api.perform((s) => { s.profile.monthlyBudget = 0; s.profile.updatedAt = Date.now(); });
    return editResult('Monthly budget removed. Spending totals still work as usual.');
  }
  if ((m = cleaned.match(/^(?:change|set|update|edit|fix)\s+(?:the\s+)?amount\s+(?:of|for|on)\s+(.+?)(?:\s+expense)?\s+(?:to|at)\s+(.+)$/i))) {
    const ex = findExpense(state, m[1]);
    if (ex) {
      const amount = extractNumber(m[2]);
      if (amount === null) return fail('Tell me the new amount, like 11 or 12.50.');
      if (amount < 0) return fail('An expense amount cannot be negative.');
      api.perform((s) => { const x = s.expenses.find((e) => e.id === ex.id); if (x) { x.amount = round(amount, 2); x.updatedAt = Date.now(); } });
      return editResult(`Changed “${ex.title}” to ${money(amount, state)}.`);
    }
    return fail(`I could not find an expense called “${cap(cleanQuery(m[1], ['expense']))}”.`);
  }

  /* ---------- Note edits ---------- */
  if ((m = cleaned.match(/^replace\s+(?:the\s+|my\s+)?(?:note\s+)?(.+?)\s+with\s*[:,\-]?\s*(.+)$/i))) {
    const note = findNote(state, m[1]);
    if (note) {
      const body = m[2].trim();
      api.perform((s) => { const n = s.notes.find((x) => x.id === note.id); if (n) { n.body = body; n.updatedAt = Date.now(); } });
      return editResult(`Replaced the body of “${note.title}”.`);
    }
  }
  if ((m = cleaned.match(/^(?:duplicate|copy|clone)\s+(?:the\s+|my\s+)?note\s+(.+)$/i))) {
    const note = findNote(state, m[1]);
    if (note) {
      const copy = { ...note, id: uid('n'), title: `${note.title} (copy)`, pinned: false, createdAt: Date.now(), updatedAt: Date.now() };
      api.perform((s) => { s.notes = s.notes || []; s.notes.push(copy); });
      return editResult(`Duplicated “${note.title}” as “${copy.title}”.`);
    }
    return fail(`I could not find a note called “${cap(cleanQuery(m[1]))}”.`);
  }
  if ((m = cleaned.match(/^(?:clear|empty|wipe|erase)\s+(?:the\s+|my\s+)?note\s+(.+)$/i))) {
    const note = findNote(state, m[1]);
    if (note) {
      api.perform((s) => { const n = s.notes.find((x) => x.id === note.id); if (n) { n.body = ''; n.updatedAt = Date.now(); } });
      return editResult(`Emptied the body of “${note.title}”. The note is still on your board.`);
    }
    return fail(`I could not find a note called “${cap(cleanQuery(m[1]))}”.`);
  }

  /* ---------- Goal edits ---------- */
  if ((m = cleaned.match(/^(?:reset|clear|zero)\s+(?:the\s+)?progress\s+(?:on|of|for)\s+(?:my\s+)?(.+?)(?:\s+goal)?\??$/i))
    || (m = cleaned.match(/^(?:reset|clear|zero)\s+(?:my\s+)?(.+?)\s+goal(?:\s+progress)?\??$/i))) {
    const goal = findGoal(state, m[1]);
    if (goal) {
      api.perform((s) => { const g = s.goals.find((x) => x.id === goal.id); if (g) { g.current = 0; g.completed = false; g.completedAt = null; g.updatedAt = Date.now(); } });
      return editResult(`Reset “${goal.title}” progress to 0 of ${fmtNum(goal.target)} ${goal.unit || ''}. A fresh start.`);
    }
  }
  if ((m = cleaned.match(/^(?:reduce|lower|decrease|subtract|take)\s+(?:the\s+)?progress\s+(?:on|of|for)\s+(?:my\s+)?(.+?)(?:\s+goal)?\s+by\s+(.+)$/i))
    || (m = cleaned.match(/^(?:reduce|lower|decrease|subtract)\s+(?:my\s+)?(.+?)\s+goal(?:\s+progress)?\s+by\s+(.+)$/i))) {
    const goal = findGoal(state, m[1]);
    if (goal) {
      const delta = extractNumber(m[2]);
      if (delta === null) return fail('Tell me how much to reduce it by, like “by 1”.');
      const next = Math.max(0, round((Number(goal.current) || 0) - delta, 2));
      api.perform((s) => { const g = s.goals.find((x) => x.id === goal.id); if (g) { g.current = next; if (next < (Number(g.target) || 0)) { g.completed = false; g.completedAt = null; } g.updatedAt = Date.now(); } });
      return editResult(`Reduced “${goal.title}” by ${fmtNum(delta)} to ${fmtNum(next)} of ${fmtNum(goal.target)} ${goal.unit || ''}.`);
    }
  }
  if ((m = cleaned.match(/^(?:set|change|update)\s+(?:the\s+)?why\s+(?:for|of|on)\s+(?:the\s+|my\s+)?(?:goal\s+)?(.+?)\s+to\s*[:,\-]?\s*(.+)$/i))) {
    const goal = findGoal(state, m[1]);
    if (goal) {
      const why = m[2].trim();
      api.perform((s) => { const g = s.goals.find((x) => x.id === goal.id); if (g) { g.why = why; g.updatedAt = Date.now(); } });
      return editResult(`Updated the why for “${goal.title}”.`);
    }
  }

  /* ---------- Book edits ---------- */
  if ((m = cleaned.match(/^(?:set|change|update)\s+(?:the\s+)?author\s+(?:of|for|on)\s+(.+?)\s+to\s+(.+)$/i))) {
    const book = findBook(state, m[1]);
    if (book) {
      const author = cleanPunct(m[2]);
      api.perform((s) => { const b = s.books.find((x) => x.id === book.id); if (b) { b.author = author; b.updatedAt = Date.now(); } });
      return editResult(`Set the author of “${book.title}” to ${author}.`);
    }
    return fail(`I could not find a book called “${cap(cleanQuery(m[1]))}”.`);
  }

  /* ---------- Flashcard edits ---------- */
  if ((m = cleaned.match(/^(?:set|change|update)\s+(?:the\s+)?back\s+(?:of\s+(?:the\s+)?card\s+)?(.+?)\s+to\s*[:,\-]?\s*(.+)$/i))) {
    const found = findCard(state, m[1]);
    if (found) {
      const back = m[2].trim();
      api.perform((s) => { const d = s.decks.find((x) => x.id === found.deck.id); const c = d?.cards?.find((y) => y.id === found.card.id); if (c) { c.back = back; c.updatedAt = Date.now(); } if (d) d.updatedAt = Date.now(); });
      return editResult(`Updated the back of “${found.card.front}” in ${found.deck.name}.`);
    }
    return fail(`I could not find a card with “${cap(cleanQuery(m[1]))}” on the front.`);
  }

  /* ---------- Journal edits ---------- */
  if (/^(?:clear|remove|delete|reset|wipe)\s+(?:today'?s|my)\s+gratitude(?:\s+for\s+today)?\??$/.test(lower)) {
    const entry = (state.journal || []).find((j) => j.date === today);
    if (!entry || !String(entry.gratitude || '').trim()) return result('You have no gratitude saved for today.');
    api.perform((s) => { const j = s.journal.find((x) => x.id === entry.id); if (j) { j.gratitude = ''; j.updatedAt = Date.now(); } });
    return editResult('Cleared today’s gratitude.');
  }
  if ((m = cleaned.match(/^(?:add|append|write|note)\s+(.+?)\s+to\s+(?:my\s+|today'?s\s+)?gratitude\??$/i))) {
    const add = cleanPunct(m[1]);
    if (!add) return fail('What are you grateful for?');
    const existing = (state.journal || []).find((j) => j.date === today);
    const nextEntry = existing ? { ...existing, gratitude: existing.gratitude ? `${existing.gratitude}\n${add}` : add, updatedAt: Date.now() } : {
      id: uid('j'), date: today, mood: 3, energy: 3, prompt: 'What made today feel lighter?', text: '', gratitude: add, createdAt: Date.now(), updatedAt: Date.now()
    };
    api.perform((s) => {
      s.journal = s.journal || [];
      const idx = s.journal.findIndex((j) => j.date === today);
      if (idx >= 0) s.journal[idx] = nextEntry; else s.journal.push(nextEntry);
    }, { active: true, xp: 10, key: `journal:${today}` });
    return editResult(`Added “${add}” to today’s gratitude.`);
  }

  /* ---------- Settings edits ---------- */
  if ((m = cleaned.match(/^(?:set|change|update)\s+(?:my\s+|your\s+)?name\s+(?:to\s+)?(.+)$/i))) {
    if (/^my name$/i.test(m[1])) return null;
    const name = cleanPunct(m[1]).slice(0, 30);
    if (!name) return fail('What name should I use?');
    api.perform((s) => { s.profile.name = name; s.profile.updatedAt = Date.now(); });
    return editResult(`I’ll call you ${name}.`);
  }

  return null;
}

/* ============================================================
   LOOSE FALLBACK — unusual voice phrasing that still sounds clear
   ============================================================ */
export function handleLooseFallback(cleaned, lower, state, api) {
  let m;
  const today = todayKey();

  // Water phrased without a verb: "two glasses of water", "water: 3 glasses"
  if ((m = cleaned.match(/^(?:water\s*[: ]\s*)?(?:i\s+drank\s+|drank\s+|had\s+)?(.+?)\s+(?:glasses?|cups?)\s+(?:of\s+)?water(?:\s+today)?$/i))) {
    const raw = m[1].trim();
    const n = extractNumber(raw) ?? numberFromToken(raw.split(/\s+/)[0]);
    const fp = findNumberPhrase(raw);
    const single = /^[a-z0-9]+$/i.test(raw) && numberFromToken(raw) !== null;
    const leftover = fp ? raw.toLowerCase().replace(fp.matched.toLowerCase(), '').replace(/\b(?:of|more|just|about)\b/g, '').trim() : (single ? '' : raw);
    if (n !== null && n > 0 && n <= 12 && (fp || single) && !leftover) {
      const current = Number(state.wellness?.water?.[today]) || 0;
      const next = Math.min(8, current + Math.round(n));
      api.perform((s) => { s.wellness = s.wellness || { water: {}, sleep: {}, breathing: {} }; s.wellness.water = s.wellness.water || {}; s.wellness.water[today] = next; markWellness(s, 'water', today); }, { active: next > 0, xp: next >= 8 ? 10 : 0, key: `water:${today}` });
      return editResult(`Logged ${n} glass${n === 1 ? '' : 'es'} of water. You are at ${next} of 8 today.`);
    }
  }
  // Sleep without "I": "got 8 hours of sleep", "7 and a half hours sleep"
  if ((m = cleaned.match(/^(?:i\s+)?(?:got|had|logged?)\s+(.+?)\s*(?:hours?|hrs?)?\s+(?:of\s+)?sleep\b.*$/i))) {
    const hours = extractMinutes(m[1]) ?? extractNumber(m[1]);
    if (hours !== null) {
      const h = clamp(round(hours > 24 ? hours / 60 : hours, 1), 0, 14);
      if (h > 0) {
        api.perform((s) => { s.wellness = s.wellness || { water: {}, sleep: {}, breathing: {} }; s.wellness.sleep = s.wellness.sleep || {}; s.wellness.sleep[today] = h; markWellness(s, 'sleep', today); }, { active: true, xp: 5, key: `sleep:${today}` });
        return editResult(`Logged ${fmtNum(h, 1)} hour${h === 1 ? '' : 's'} of sleep for last night.`);
      }
    }
  }
  // Reading progress on the spot: "I'm on page 210 of The Overstory"
  if ((m = cleaned.match(/^(?:i(?:'m| am)\s+(?:on|at)|i\s+reached|i\s+finished)\s+page\s+(\d+(?:\.\d+)?|\w+)\s+(?:of|in|from)\s+(.+?)\??$/i))) {
    const book = findBook(state, m[2]);
    const pageNum = extractNumber(m[1]);
    if (book && pageNum !== null) {
      const page = clamp(Math.round(pageNum), 0, Number(book.totalPages) || 100000);
      const reading = page >= (Number(book.totalPages) || Infinity);
      api.perform((s) => {
        const b = s.books.find((x) => x.id === book.id);
        if (b) { b.currentPage = page; b.readingPos = null; b.status = reading ? 'finished' : 'reading'; b.startedAt = b.startedAt || today; if (reading) b.finishedAt = today; b.updatedAt = Date.now(); }
      }, { active: true, xp: 10, key: `book:${book.id}` });
      return editResult(reading ? `“${book.title}” is finished — page ${fmtNum(page)} of ${fmtNum(book.totalPages)}.` : `“${book.title}” is now at page ${fmtNum(page)} of ${fmtNum(book.totalPages)}.`);
    }
  }
  // Sleep with spoken numbers: "I slept for eight hours", "slept seven and a half hours"
  if ((m = cleaned.match(/^(?:i\s+)?(?:slept|sleep)(?:\s+for)?\s+(.+?)\s*$/i))) {
    const raw = m[1].trim();
    if (raw && !/\b(?:from|to|until|till)\b/i.test(raw)) {
      let mins = extractMinutes(`${raw.replace(/\b(?:hours?|hrs?)\b/i, '').trim()} hours`);
      if (mins === null) { const n = extractNumber(raw); if (n !== null) mins = n * 60; }
      if (mins !== null && mins > 0) {
        const h = clamp(round(mins / 60, 1), 0, 16);
        if (h > 0) {
          api.perform((s) => { s.wellness = s.wellness || { water: {}, sleep: {}, breathing: {} }; s.wellness.sleep = s.wellness.sleep || {}; s.wellness.sleep[today] = h; markWellness(s, 'sleep', today); }, { active: true, xp: 5, key: `sleep:${today}` });
          return editResult(`Logged ${fmtNum(h, 1)} hour${h === 1 ? '' : 's'} of sleep for last night.`);
        }
      }
    }
  }
  // Reading with spoken numbers: "read twenty pages of The Overstory"
  if ((m = cleaned.match(/^(?:i\s+)?read\s+(.+?)\s+pages?\s+(?:of|in|from)\s+(.+)$/i))) {
    const pages = extractNumber(m[1]);
    const book = findBook(state, m[2]);
    if (pages !== null && pages > 0 && book) {
      const total = Number(book.totalPages) || 0;
      const count = Math.round(pages);
      const next = clamp((Number(book.currentPage) || 0) + count, 0, total || 100000);
      const finished = total > 0 && next >= total;
      api.perform((s) => {
        const b = s.books.find((x) => x.id === book.id);
        if (b) { b.currentPage = next; b.readingPos = null; b.status = finished ? 'finished' : 'reading'; b.startedAt = b.startedAt || today; if (finished) b.finishedAt = today; b.updatedAt = Date.now(); }
        s.booksPagesLog = s.booksPagesLog || {};
        s.booksPagesLog[today] = (Number(s.booksPagesLog[today]) || 0) + count;
      }, { active: true, xp: 10, key: `book:${book.id}:${today}` });
      return editResult(finished ? `Finished “${book.title}” at ${fmtNum(total)} pages.` : `Logged ${count} page${count === 1 ? '' : 's'} of “${book.title}”. You are on page ${fmtNum(next)} of ${fmtNum(total)}.`);
    }
  }
  // "put dinner with Alex on my calendar tomorrow at 7"
  if ((m = cleaned.match(/^(?:put|add|schedule|plan)\s+(.+?)\s+(?:on|in|to)\s+(?:my\s+)?calendar(?:\s+(?:for|on|at|starting)?\s*(.*))?$/i))) {
    const title = cap(cleanPunct(m[1]).replace(/^(?:a|an|the)\s+/i, ''));
    if (title) {
      const qp = parseQuickCapture(m[2] || '');
      const date = qp.due || today;
      const start = qp.time || '09:00';
      const end = minutesToTime(Math.min(23 * 60 + 59, timeToMinutes(start) + 60));
      const ev = { id: uid('e'), title, date, start, end, category: 'personal', notes: '', source: 'jarvis', createdAt: Date.now(), updatedAt: Date.now() };
      api.perform((s) => { s.events = s.events || []; s.events.push(ev); }, { active: true });
      return editResult(`Added “${title}” to your calendar on ${dayName(date)} at ${timeLabel(start)}.`);
    }
  }
  // "Lunch was $12" / "the coffee cost 4 dollars"
  if ((m = cleaned.match(/^(.+?)\s+(?:was|were|cost|costs|came to|totalled|totaled)\s+(?:about\s+|around\s+)?(\$\s*\d+(?:[.,]\d+)?|\d+(?:[.,]\d+)?\s*(?:dollars?|bucks?|euros?|pounds?|rupees?|usd|eur|gbp|inr))\b(.*)$/i))) {
    const title = cap(cleanPunct(m[1]).replace(/^(?:the|a|an|my)\s+/i, ''));
    const amount = extractNumber(m[2]);
    if (title && amount !== null && amount > 0 && amount < 100000) {
      const category = guessExpenseCategory(title);
      const ex = { id: uid('x'), title, amount: round(amount, 2), category, date: today, createdAt: Date.now(), updatedAt: Date.now() };
      api.perform((s) => { s.expenses = s.expenses || []; s.expenses.push(ex); }, { active: true, xp: 5 });
      return editResult(`Logged ${money(ex.amount, state)} for “${title}” under ${EXPENSE_CATEGORIES[category].label}.`);
    }
  }
  // "paid 12 dollars for lunch"
  if ((m = cleaned.match(/^(?:i\s+)?paid\s+(.+?)\s+(?:for|on)\s+(.+)$/i))) {
    const amount = extractNumber(m[1]);
    const title = cap(cleanPunct(m[2]).replace(/^(?:the|a|an|my)\s+/i, ''));
    if (amount !== null && amount > 0 && title && /\d/.test(m[1])) {
      const category = guessExpenseCategory(title);
      const ex = { id: uid('x'), title, amount: round(amount, 2), category, date: today, createdAt: Date.now(), updatedAt: Date.now() };
      api.perform((s) => { s.expenses = s.expenses || []; s.expenses.push(ex); }, { active: true, xp: 5 });
      return editResult(`Logged ${money(ex.amount, state)} for “${title}” under ${EXPENSE_CATEGORIES[category].label}.`);
    }
  }
  // "remind me about X" / "don't let me forget X"
  if ((m = cleaned.match(/^(?:remind me about|don'?t let me forget|do not let me forget)\s+(.+)$/i))
    || (m = cleaned.match(/^(?:add|put)\s+(.+?)\s+(?:to|on)\s+(?:my\s+)?(?:to-?do|task)(?:\s+list)?$/i))) {
    const content = m[1].trim();
    const qp = parseQuickCapture(content);
    const title = cleanPunct(qp.title || content);
    if (title) {
      const task = { id: uid('t'), title: cap(title), due: qp.due || today, time: qp.time || '', end: qp.end || '', priority: 'medium', category: 'personal', notes: '', done: false, createdAt: Date.now(), updatedAt: Date.now(), recurrence: '', source: 'jarvis' };
      api.perform((s) => { s.tasks = s.tasks || []; s.tasks.push(task); }, { active: true, xp: 5 });
      return editResult(`Added “${task.title}” to your to-dos${task.due ? ` for ${relativeDay(task.due).toLowerCase()}` : ''}.`);
    }
  }
  // "jot down X" / "write down X" / "remember X" without "that" → note
  if ((m = cleaned.match(/^(?:jot down|write down|note down|remember(?!\s+to\b))\s+(.+)$/i))) {
    const text = cleanPunct(m[1]);
    if (text && text.split(/\s+/).length >= 2) {
      const note = { id: uid('n'), title: cap(text.split(/\n/)[0].slice(0, 42)), body: text, color: '#f6ead6', pinned: false, createdAt: Date.now(), updatedAt: Date.now() };
      api.perform((s) => { s.notes = s.notes || []; s.notes.push(note); }, { active: false });
      return editResult(`Saved a note: “${note.title}”.`);
    }
  }
  // "start studying math for 30 minutes"
  if ((m = cleaned.match(/^(?:start|begin)\s+(?:studying|a study session on|studying for)\s+(.+?)(?:\s+for\s+(.+))?$/i))) {
    const subjText = m[1].trim();
    const subject = STUDY_SUBJECTS.find((s) => subjText.toLowerCase().includes(s.toLowerCase())) || cap(subjText);
    const minutes = extractMinutes(m[2] || m[1]) || 25;
    const session = { id: uid('s'), date: today, subject, minutes, mode: 'manual', createdAt: Date.now(), completedAt: Date.now() };
    api.perform((s) => { s.studySessions = s.studySessions || []; s.studySessions.push(session); }, { active: true, xp: 10, key: `study:${today}` });
    return editResult(`Logged ${durText(minutes)} of ${subject} study.`);
  }
  // "worked out for 45 minutes" / "did a 30 minute workout"
  if ((m = cleaned.match(/^(?:i\s+)?(?:worked out|did (?:a\s+)?workout|exercised|went to the gym)(?:\s+for)?\s+(.+)$/i))) {
    const minutes = extractMinutes(m[1]) ?? extractNumber(m[1]);
    if (minutes) {
      const workout = { id: uid('w'), name: 'Workout', type: 'Other', date: today, durationMin: Math.round(minutes), notes: '', exercises: [], source: 'manual', createdAt: Date.now(), updatedAt: Date.now() };
      api.perform((s) => { s.workouts = s.workouts || []; s.workouts.push(workout); }, { active: true, xp: 20 });
      return editResult(`Logged a ${durText(minutes)} workout.`);
    }
  }
  // "what's for today" style tiny asks
  if (/^(?:what(?:'s| is) (?:for|on) today|today'?s plan|what does today look like|what(?:'s| is) my plan(?: for today)?)\??$/.test(lower)) {
    return result(briefReply(state));
  }
  return null;
}

/* ============================================================
   HELP BY TOPIC
   ============================================================ */
const TOPIC_GROUPS = {
  habits: ['habits', 'wellness'], wellness: ['wellness', 'habits'], health: ['wellness', 'habits'],
  study: ['study'], focus: ['study'], timer: ['study'],
  settings: ['settings'], general: ['settings', 'planning'], setup: ['settings'],
  today: ['widgets', 'art'], todays: ['widgets', 'art'], home: ['widgets', 'art'], dashboard: ['widgets', 'art'],
  widgets: ['widgets'], widget: ['widgets'], layout: ['widgets'],
  art: ['art'], artwork: ['art'], animation: ['art'], animations: ['art'], illustration: ['art'], illustrations: ['art'], scene: ['art'], scenes: ['art'], hero: ['art'], background: ['art'],
  voice: ['voice'], voices: ['voice'], sound: ['voice'], sounds: ['voice'], speaking: ['voice'], volume: ['voice'], accent: ['voice'],
  planning: ['planning'], brief: ['planning'], day: ['planning'],
  tasks: ['tasks'], task: ['tasks'], todo: ['tasks'], 'to-dos': ['tasks'],
  events: ['events'], event: ['events'], calendar: ['events'],
  gym: ['gym'], workout: ['gym'], workouts: ['gym'], fitness: ['gym'],
  money: ['money'], budget: ['money'], spending: ['money'], expenses: ['money'],
  notes: ['notes'], note: ['notes'],
  goals: ['goals'], goal: ['goals'],
  books: ['books'], reading: ['books'], book: ['books'],
  flashcards: ['flashcards'], flashcard: ['flashcards'], 'flash cards': ['flashcards'], 'flash card': ['flashcards'], cards: ['flashcards'], decks: ['flashcards'], studycards: ['flashcards'],
  journal: ['journal'], mood: ['journal'], gratitude: ['journal'],
  bills: ['bills'], bill: ['bills'], subscriptions: ['bills'], subscription: ['bills'], recurring: ['bills'],
  'big 3': ['tasks'], big3: ['tasks'], 'top 3': ['tasks'], repeat: ['tasks'], repeating: ['tasks'],
  web: ['web'], website: ['web'], websites: ['web'], site: ['web'], sites: ['web'], links: ['web'], link: ['web'], bookmarks: ['web'], bookmark: ['web'], browser: ['web'],
  course: ['course'], courses: ['course'], biology: ['course'], bio: ['course'], usabo: ['course'], 'biology course': ['course'], 'usabo course': ['course'], 'bio course': ['course'], 'biology olympiad': ['course'], olympiad: ['course'],
  ai: ['ai'], ais: ['ai'], 'artificial intelligence': ['ai'], chatgpt: ['ai'], gemini: ['ai'], groq: ['ai'], openrouter: ['ai'], llm: ['ai'], 'ai answers': ['ai'], 'ai actions': ['ai'], 'ai setup': ['ai'], smart: ['ai']
};
export function skillHelpTopic(name) {
  const key = String(name || '').toLowerCase().trim().replace(/[^a-z\s-]/g, '').replace(/\s+/g, ' ');
  const groups = TOPIC_GROUPS[key] || TOPIC_GROUPS[key.replace(/\s+/g, '')] || (TOPIC_GROUPS[key.split(/\s+/)[0]] || null);
  if (!groups) return null;
  const all = SKILL_COMMANDS.filter((c) => groups.includes(c.topic));
  const list = all.slice(0, groups.includes('course') ? all.length : groups.length > 1 ? 12 : 8);
  if (!list.length) return null;
  return `${cap(key)} — you can say:\n${list.map((c) => `• “${c.example}”`).join('\n')}\nMix the words however feels natural. I will do my best to understand.`;
}

/* ============================================================
   CATALOG — the Jarvis command catalog (also used by help and tests)
   ============================================================ */
export const SKILL_COMMANDS = [
  // Planning and briefing
  { id: 'brief-me', topic: 'planning', kind: 'query', example: 'brief me' },
  { id: 'next-task', topic: 'planning', kind: 'query', example: 'what should I do next?' },
  { id: 'today-recap', topic: 'planning', kind: 'query', example: 'how did today go?' },
  { id: 'wrap-day', topic: 'planning', kind: 'query', example: 'wrap up my day' },
  { id: 'week-load', topic: 'planning', kind: 'query', example: 'how busy is my week?' },
  { id: 'next-free-day', topic: 'planning', kind: 'query', example: 'when is my next free day?' },
  { id: 'days-until-date', topic: 'planning', kind: 'query', example: 'how many days until Friday?' },
  { id: 'days-until-event', topic: 'planning', kind: 'query', example: 'how many days until Organic chemistry lab?' },
  { id: 'event-location', topic: 'planning', kind: 'query', example: 'where is Lunch with Sam?' },
  { id: 'event-duration', topic: 'planning', kind: 'query', example: 'how long is Organic chemistry lab?' },
  { id: 'tip', topic: 'planning', kind: 'query', example: 'give me a tip' },
  { id: 'help-topic', topic: 'planning', kind: 'query', example: 'help with money' },
  // Tasks
  { id: 'task-set-due', topic: 'tasks', kind: 'edit', example: 'set due date of Call Grandma to tomorrow' },
  { id: 'task-clear-due', topic: 'tasks', kind: 'edit', example: 'clear due date of Call Grandma' },
  { id: 'task-set-time', topic: 'tasks', kind: 'edit', example: 'set time of Call Grandma to 6pm' },
  { id: 'task-clear-time', topic: 'tasks', kind: 'edit', example: 'clear time of Call Grandma' },
  { id: 'task-raise-priority', topic: 'tasks', kind: 'edit', example: 'raise priority of Call Grandma' },
  { id: 'task-lower-priority', topic: 'tasks', kind: 'edit', example: 'lower priority of Review cell signaling notes' },
  { id: 'task-duplicate', topic: 'tasks', kind: 'edit', example: 'duplicate task Call Grandma' },
  { id: 'task-find', topic: 'tasks', kind: 'query', example: 'find my task about cell signaling' },
  { id: 'tasks-high', topic: 'tasks', kind: 'query', example: 'what are my high priority tasks?' },
  { id: 'tasks-category', topic: 'tasks', kind: 'query', example: 'what study tasks do I have?' },
  { id: 'tasks-due-today', topic: 'tasks', kind: 'query', example: 'what tasks are due today?' },
  { id: 'tasks-due-tomorrow', topic: 'tasks', kind: 'query', example: 'what tasks are due tomorrow?' },
  { id: 'tasks-no-date', topic: 'tasks', kind: 'query', example: 'what tasks have no due date?' },
  { id: 'complete-tasks-today', topic: 'tasks', kind: 'edit', example: 'complete all tasks due today' },
  { id: 'move-overdue-today', topic: 'tasks', kind: 'edit', example: 'move all overdue tasks to today' },
  { id: 'focus-task', topic: 'tasks', kind: 'edit', example: 'focus on task Call Grandma' },
  { id: 'task-count', topic: 'tasks', kind: 'query', example: 'how many tasks do I have left?' },
  { id: 'task-clear-notes', topic: 'tasks', kind: 'edit', example: 'clear notes on Meal prep for the week' },
  // Events
  { id: 'event-category', topic: 'events', kind: 'edit', example: 'set the category of Lunch with Sam to study' },
  { id: 'event-clear-notes', topic: 'events', kind: 'edit', example: 'clear the note on event Lunch with Sam' },
  { id: 'event-set-duration', topic: 'events', kind: 'edit', example: 'set duration of Lunch with Sam to 90 minutes' },
  { id: 'event-duplicate', topic: 'events', kind: 'edit', example: 'duplicate event Lunch with Sam' },
  { id: 'events-on-day', topic: 'events', kind: 'query', example: 'what do I have on Friday?' },
  { id: 'events-weekend', topic: 'events', kind: 'query', example: "what's on this weekend?" },
  { id: 'events-month', topic: 'events', kind: 'query', example: 'what events do I have this month?' },
  { id: 'event-start-time', topic: 'events', kind: 'edit', example: 'set start time of Lunch with Sam to 1pm' },
  { id: 'event-extend', topic: 'events', kind: 'edit', example: 'extend Lunch with Sam by 30 minutes' },
  { id: 'events-count-week', topic: 'events', kind: 'query', example: 'how many events do I have this week?' },
  // Habits and wellness
  { id: 'habits-complete-all', topic: 'habits', kind: 'edit', example: 'complete all my habits for today' },
  { id: 'habits-clear-today', topic: 'habits', kind: 'edit', example: 'clear my habit ticks for today' },
  { id: 'habit-streak', topic: 'habits', kind: 'query', example: "what's my streak for Morning stretch?" },
  { id: 'habit-status', topic: 'habits', kind: 'query', example: 'is Morning stretch done today?' },
  { id: 'habit-last-done', topic: 'habits', kind: 'query', example: 'when did I last do 10-minute walk?' },
  { id: 'habit-times-week', topic: 'habits', kind: 'query', example: 'how many times did I do Morning stretch this week?' },
  { id: 'habits-left', topic: 'habits', kind: 'query', example: 'which habits are left today?' },
  { id: 'habit-best-streak', topic: 'habits', kind: 'query', example: "what's my best habit streak?" },
  { id: 'breathe-log', topic: 'wellness', kind: 'edit', example: 'log a breathing session' },
  { id: 'breathe-count', topic: 'wellness', kind: 'query', example: 'how many breathing sessions did I do today?' },
  { id: 'sleep-range', topic: 'wellness', kind: 'edit', example: 'I slept from 11pm to 7am' },
  { id: 'sleep-week', topic: 'wellness', kind: 'query', example: 'how much sleep did I get this week?' },
  { id: 'water-set-words', topic: 'wellness', kind: 'edit', example: 'set water to five' },
  { id: 'water-clear', topic: 'wellness', kind: 'edit', example: 'reset my water today' },
  // Study and focus
  { id: 'study-subject-week', topic: 'study', kind: 'query', example: 'how much biology have I studied this week?' },
  { id: 'study-yesterday', topic: 'study', kind: 'query', example: 'what did I study yesterday?' },
  { id: 'focus-count-week', topic: 'study', kind: 'query', example: 'how many focus sessions did I do this week?' },
  { id: 'study-streak', topic: 'study', kind: 'query', example: 'how many days in a row have I studied?' },
  { id: 'study-goal-left', topic: 'study', kind: 'query', example: 'how much more do I need for my study goal?' },
  { id: 'timer-setup', topic: 'study', kind: 'query', example: 'how long is my timer set for?' },
  { id: 'timer-add-minutes', topic: 'study', kind: 'edit', example: 'add 5 minutes to my timer' },
  { id: 'timer-subject', topic: 'study', kind: 'query', example: 'what subject is my timer on?' },
  { id: 'last-study-session', topic: 'study', kind: 'query', example: 'how long was my last study session?' },
  { id: 'last-studied', topic: 'study', kind: 'query', example: 'when did I last study?' },
  // Gym
  { id: 'gym-prs', topic: 'gym', kind: 'query', example: 'what are my personal records?' },
  { id: 'gym-volume-week', topic: 'gym', kind: 'query', example: 'how much did I lift this week?' },
  { id: 'gym-week-list', topic: 'gym', kind: 'query', example: 'what workouts did I do this week?' },
  { id: 'exercise-last', topic: 'gym', kind: 'query', example: 'when did I last do bench press?' },
  { id: 'exercise-remove', topic: 'gym', kind: 'edit', example: 'remove bench press from my last workout' },
  { id: 'exercise-weight', topic: 'gym', kind: 'edit', example: 'set bench press weight to 60kg' },
  { id: 'workout-note', topic: 'gym', kind: 'edit', example: 'add a note to my last workout: felt strong' },
  { id: 'workout-length', topic: 'gym', kind: 'query', example: 'how long was my last workout?' },
  { id: 'gym-goal-left', topic: 'gym', kind: 'query', example: 'how many workouts do I need for my gym goal?' },
  // Money
  { id: 'spend-today', topic: 'money', kind: 'query', example: 'how much did I spend today?' },
  { id: 'spend-week', topic: 'money', kind: 'query', example: 'how much did I spend this week?' },
  { id: 'spend-last-month', topic: 'money', kind: 'query', example: 'how much did I spend last month?' },
  { id: 'biggest-expense', topic: 'money', kind: 'query', example: 'what was my biggest expense this month?' },
  { id: 'spend-breakdown', topic: 'money', kind: 'query', example: 'where did my money go?' },
  { id: 'recent-expenses', topic: 'money', kind: 'query', example: 'what did I buy today?' },
  { id: 'daily-budget', topic: 'money', kind: 'query', example: 'how much can I spend a day?' },
  { id: 'budget-increase', topic: 'money', kind: 'edit', example: 'increase my budget by 100' },
  { id: 'budget-decrease', topic: 'money', kind: 'edit', example: 'decrease my budget by 100' },
  { id: 'budget-remove', topic: 'money', kind: 'edit', example: 'remove my budget' },
  { id: 'expense-category', topic: 'money', kind: 'edit', example: 'change the category of Yoga class expense to fun' },
  { id: 'expense-amount', topic: 'money', kind: 'edit', example: 'change the amount of Phone bill to 42' },
  // Notes
  { id: 'note-replace', topic: 'notes', kind: 'edit', example: 'replace the note Gift ideas with: Mom — a scarf' },
  { id: 'note-search', topic: 'notes', kind: 'query', example: 'search my notes for scarf' },
  { id: 'notes-pinned', topic: 'notes', kind: 'query', example: 'show pinned notes' },
  { id: 'note-duplicate', topic: 'notes', kind: 'edit', example: 'duplicate note Gift ideas' },
  { id: 'note-empty', topic: 'notes', kind: 'edit', example: 'clear the note Essay thoughts' },
  { id: 'note-count', topic: 'notes', kind: 'query', example: 'how many notes do I have?' },
  // Goals
  { id: 'goal-progress', topic: 'goals', kind: 'query', example: 'how am I doing on my reading goal?' },
  { id: 'goals-due-soon', topic: 'goals', kind: 'query', example: 'what goals are due this week?' },
  { id: 'goals-completed-count', topic: 'goals', kind: 'query', example: 'how many goals have I completed?' },
  { id: 'goal-reset', topic: 'goals', kind: 'edit', example: 'reset progress on my study goal' },
  { id: 'goal-reduce', topic: 'goals', kind: 'edit', example: 'reduce progress on my gym goal by 1' },
  { id: 'goal-why', topic: 'goals', kind: 'edit', example: 'set why for goal Save for a spring trip to: keep me steady' },
  // Books
  { id: 'book-pages-left', topic: 'books', kind: 'query', example: 'how many pages are left in The Overstory?' },
  { id: 'book-current-page', topic: 'books', kind: 'query', example: 'what page am I on in Braiding Sweetgrass?' },
  { id: 'pages-today', topic: 'books', kind: 'query', example: 'how many pages did I read today?' },
  { id: 'pages-week', topic: 'books', kind: 'query', example: 'how many pages did I read this week?' },
  { id: 'books-finished', topic: 'books', kind: 'query', example: 'which books have I finished?' },
  { id: 'book-author', topic: 'books', kind: 'edit', example: 'set the author of Piranesi to Susanna Clarke' },
  { id: 'book-search', topic: 'books', kind: 'query', example: 'do I have a book by Susanna?' },
  // Flashcards
  { id: 'deck-cards-list', topic: 'flashcards', kind: 'query', example: 'what cards are in Cell biology?' },
  { id: 'deck-card-count', topic: 'flashcards', kind: 'query', example: 'how many cards are in Cell biology?' },
  { id: 'card-set-back', topic: 'flashcards', kind: 'edit', example: 'set the back of the card What is apoptosis? to Programmed cell death' },
  { id: 'quiz-me', topic: 'flashcards', kind: 'action', example: 'quiz me' },
  { id: 'cards-due-count', topic: 'flashcards', kind: 'query', example: 'how many flashcards are due today?' },
  // Journal
  { id: 'journal-by-day', topic: 'journal', kind: 'query', example: 'what did I write yesterday?' },
  { id: 'journal-count', topic: 'journal', kind: 'query', example: 'how many journal pages have I written?' },
  { id: 'mood-week', topic: 'journal', kind: 'query', example: 'what was my mood this week?' },
  { id: 'gratitude-clear', topic: 'journal', kind: 'edit', example: "clear today's gratitude" },
  { id: 'gratitude-add', topic: 'journal', kind: 'edit', example: 'add sunset to my gratitude' },
  // Settings and general
  { id: 'export-calendar', topic: 'settings', kind: 'action', example: 'export my calendar' },
  { id: 'set-name', topic: 'settings', kind: 'edit', example: 'set my name to Alex' },
  { id: 'query-theme', topic: 'settings', kind: 'query', example: 'what theme am I using?' },
  { id: 'query-xp-next', topic: 'settings', kind: 'query', example: 'how much xp to the next level?' },
  { id: 'query-gym-goal', topic: 'settings', kind: 'query', example: "what's my gym goal?" },
  { id: 'query-accent', topic: 'settings', kind: 'query', example: "what's my accent colour?" },
  // Today page widgets and living hero illustration
  { id: 'query-today-widgets', topic: 'widgets', kind: 'query', example: 'what widgets are on today?' },
  { id: 'hide-today-widget', topic: 'widgets', kind: 'edit', example: 'hide the score widget' },
  { id: 'hide-today-widgets-many', topic: 'widgets', kind: 'edit', example: 'hide the gym and mood cards' },
  { id: 'show-today-widget', topic: 'widgets', kind: 'edit', example: 'show the mood widget' },
  { id: 'show-all-widgets', topic: 'widgets', kind: 'edit', example: 'show all today widgets' },
  { id: 'hide-all-widgets', topic: 'widgets', kind: 'edit', example: 'hide all widgets' },
  { id: 'customize-today', topic: 'widgets', kind: 'action', example: 'customize today' },
  { id: 'query-hero-art', topic: 'art', kind: 'query', example: "what's today's illustration?" },
  { id: 'set-hero-art', topic: 'art', kind: 'edit', example: "set today's art to aurora" },
  { id: 'set-hero-art-aliases', topic: 'art', kind: 'edit', example: 'use the star map animation' },
  { id: 'switch-hero-art', topic: 'art', kind: 'edit', example: 'switch the animation' },
  // Jarvis voice and volume
  { id: 'volume-set', topic: 'voice', kind: 'edit', example: 'set volume to 70' },
  { id: 'volume-up', topic: 'voice', kind: 'edit', example: 'volume up' },
  { id: 'volume-down', topic: 'voice', kind: 'edit', example: 'quieter' },
  { id: 'volume-max', topic: 'voice', kind: 'edit', example: 'max volume' },
  { id: 'query-volume', topic: 'voice', kind: 'query', example: "what's your volume?" },
  { id: 'query-voice', topic: 'voice', kind: 'query', example: 'what voice do you use?' },
  { id: 'voice-british', topic: 'voice', kind: 'edit', example: 'use a British voice' },
  { id: 'voice-change', topic: 'voice', kind: 'edit', example: 'change your voice' },
  { id: 'voice-pick', topic: 'voice', kind: 'edit', example: 'use voice Daniel' },
  { id: 'voice-reset', topic: 'voice', kind: 'edit', example: 'reset your voice' },
  { id: 'voice-mute', topic: 'voice', kind: 'edit', example: 'be quiet' },
  { id: 'voice-unmute', topic: 'voice', kind: 'edit', example: 'start talking' },
  // Web page launcher
  { id: 'web-list', topic: 'web', kind: 'query', example: 'what websites do I have?' },
  { id: 'web-list-category', topic: 'web', kind: 'query', example: 'what study sites do I have?' },
  { id: 'web-page', topic: 'web', kind: 'action', example: 'open my web page' },
  { id: 'web-open', topic: 'web', kind: 'action', example: 'open Schoology' },
  { id: 'web-open-url', topic: 'web', kind: 'action', example: 'open schoology.com' },
  { id: 'web-add', topic: 'web', kind: 'edit', example: 'add website Schoology at schoology.com' },
  { id: 'web-remove', topic: 'web', kind: 'edit', example: 'remove website Schoology' },
  { id: 'web-pin', topic: 'web', kind: 'edit', example: 'pin website Google Drive' },
  { id: 'web-unpin', topic: 'web', kind: 'edit', example: 'unpin website Google Drive' },
  // Open a book from the shelf
  { id: 'book-open', topic: 'books', kind: 'action', example: 'open the book The Overstory' },
  { id: 'book-open-own', topic: 'books', kind: 'action', example: 'open up the book Plant Bio' },
  // Jarvis AI answers and actions
  { id: 'ai-ask', topic: 'ai', kind: 'query', example: 'ask ai why is the sky blue?' },
  { id: 'ai-ask-plain', topic: 'ai', kind: 'query', example: 'explain photosynthesis simply' },
  { id: 'ai-act', topic: 'ai', kind: 'action', example: 'could you pull up the book The Overstory for me?' },
  { id: 'ai-act-add', topic: 'ai', kind: 'action', example: 'ask ai to add a task to revise biology tomorrow at 5pm' },
  { id: 'ai-help', topic: 'ai', kind: 'query', example: 'help with ai' },
  // Full planner coverage: Big 3, repeats, bills, workout fields, website edits and more
  { id: 'task-big3', topic: 'tasks', kind: 'edit', example: 'add task Call Grandma to my big 3' },
  { id: 'task-big3-remove', topic: 'tasks', kind: 'edit', example: 'remove Call Grandma from my big 3' },
  { id: 'task-big3-clear', topic: 'tasks', kind: 'edit', example: 'clear my big 3' },
  { id: 'task-big3-query', topic: 'tasks', kind: 'query', example: "what's my big 3?" },
  { id: 'task-repeat', topic: 'tasks', kind: 'edit', example: 'make Call Grandma repeat every week' },
  { id: 'task-repeat-set', topic: 'tasks', kind: 'edit', example: 'set repeat on Call Grandma to every month' },
  { id: 'task-repeat-stop', topic: 'tasks', kind: 'edit', example: 'stop Call Grandma from repeating' },
  { id: 'habit-target', topic: 'habits', kind: 'edit', example: 'set target of habit Morning stretch to 5 days a week' },
  { id: 'bill-add', topic: 'bills', kind: 'edit', example: 'add bill Rent $900 due day 1' },
  { id: 'bill-add-sub', topic: 'bills', kind: 'edit', example: 'add subscription Netflix 15.99 due day 5 category fun' },
  { id: 'bill-list', topic: 'bills', kind: 'query', example: 'what bills do I have?' },
  { id: 'bill-due-query', topic: 'bills', kind: 'query', example: 'when is bill Phone plan due?' },
  { id: 'bill-paid-query', topic: 'bills', kind: 'query', example: 'is bill Gym membership paid this month?' },
  { id: 'bill-paid', topic: 'bills', kind: 'edit', example: 'mark bill Phone plan paid' },
  { id: 'bill-unpaid', topic: 'bills', kind: 'edit', example: 'mark bill Gym membership as unpaid' },
  { id: 'bill-amount', topic: 'bills', kind: 'edit', example: 'set amount of bill Phone plan to 40' },
  { id: 'bill-due-day', topic: 'bills', kind: 'edit', example: 'set due day of bill Phone plan to 12' },
  { id: 'bill-category', topic: 'bills', kind: 'edit', example: 'set category of bill Gym membership to wellness' },
  { id: 'bill-note', topic: 'bills', kind: 'edit', example: 'add note to bill Phone plan: auto-pays from checking' },
  { id: 'bill-rename', topic: 'bills', kind: 'edit', example: 'rename bill Phone plan to Mobile plan' },
  { id: 'bill-delete', topic: 'bills', kind: 'edit', example: 'delete bill Music subscription' },
  { id: 'workout-type', topic: 'gym', kind: 'edit', example: 'set last workout type to Strength' },
  { id: 'workout-date', topic: 'gym', kind: 'edit', example: 'set date of last workout to yesterday' },
  { id: 'workout-sets', topic: 'gym', kind: 'edit', example: 'set sets of Bench Press in my last workout to 4' },
  { id: 'workout-reps', topic: 'gym', kind: 'edit', example: 'set reps of Bench Press in my last workout to 10' },
  { id: 'book-current-page', topic: 'books', kind: 'edit', example: 'set current page of The Overstory to 250' },
  { id: 'book-reading', topic: 'books', kind: 'edit', example: 'mark Piranesi as reading' },
  { id: 'goal-reopen', topic: 'goals', kind: 'edit', example: 'reopen goal Read 12 books this year' },
  { id: 'goal-progress-set', topic: 'goals', kind: 'edit', example: 'set progress on reading goal to 9' },
  { id: 'goal-category', topic: 'goals', kind: 'edit', example: 'set category of goal Study 120 hours this semester to wellness' },
  { id: 'goal-unit', topic: 'goals', kind: 'edit', example: 'set unit of goal Read 12 books this year to volumes' },
  { id: 'web-rename', topic: 'web', kind: 'edit', example: 'rename website Notion to Notes' },
  { id: 'web-address', topic: 'web', kind: 'edit', example: 'set website Notion address to notion.so/notes' },
  { id: 'web-category', topic: 'web', kind: 'edit', example: 'set category of website Notion to fun' },
  { id: 'web-note', topic: 'web', kind: 'edit', example: 'add note to website Schoology: grades live here' },
  { id: 'focus-room-open', topic: 'study', kind: 'action', example: 'open focus room' },
  { id: 'expense-date', topic: 'money', kind: 'edit', example: 'change date of Flat white & croissant expense to yesterday' },
  { id: 'journal-replace', topic: 'journal', kind: 'edit', example: "replace today's journal with: a calmer start today" },
  { id: 'card-front', topic: 'flashcards', kind: 'edit', example: 'set the front of card What is apoptosis? to What is programmed cell death?' },
  { id: 'ai-full-guide-bill', topic: 'ai', kind: 'action', example: 'ask ai to add bill Rent $900 due day 1' },
  { id: 'ai-full-guide-paid', topic: 'ai', kind: 'action', example: 'ask ai to mark bill Phone plan paid' },
  { id: 'ai-full-guide-big3', topic: 'ai', kind: 'action', example: 'ask ai to add task Call Grandma to my big 3' },
  { id: 'task-rename', topic: 'tasks', kind: 'edit', example: 'rename task Call Grandma to Call Grandma about Sunday' },
  { id: 'event-rename', topic: 'events', kind: 'edit', example: 'rename event Lunch with Sam to Lunch with Maya' },
  { id: 'habit-rename', topic: 'habits', kind: 'edit', example: 'rename habit Morning stretch to Morning mobility' },
  { id: 'goal-rename', topic: 'goals', kind: 'edit', example: 'rename goal Save for a spring trip to Spring trip fund' },
  { id: 'book-rename', topic: 'books', kind: 'edit', example: 'rename book Piranesi to Piranesi novel' },
  { id: 'card-rename', topic: 'flashcards', kind: 'edit', example: 'rename card What is apoptosis? to What is programmed cell death?' },
  { id: 'read-note', topic: 'notes', kind: 'query', example: 'read note Gift ideas' },
  { id: 'delete-last-session', topic: 'study', kind: 'edit', example: 'delete last study session' },
  { id: 'web-clear-note', topic: 'web', kind: 'edit', example: 'clear the note on website Schoology' },
  // USABO Biology course
  { id: 'course-open', topic: 'course', kind: 'action', example: 'open my biology course' },
  { id: 'course-continue', topic: 'course', kind: 'action', example: 'continue my biology course' },
  { id: 'course-next-lesson', topic: 'course', kind: 'query', example: "what's my next biology lesson?" },
  { id: 'course-start-next', topic: 'course', kind: 'action', example: 'start my next biology lesson' },
  { id: 'course-start-lesson', topic: 'course', kind: 'action', example: 'start the lesson Cell Theory' },
  { id: 'course-review', topic: 'course', kind: 'action', example: 'start my biology review' },
  { id: 'course-checkpoint', topic: 'course', kind: 'action', example: 'start the unit 2 biology checkpoint' },
  { id: 'course-guidebook', topic: 'course', kind: 'action', example: 'open the biology guidebook' },
  { id: 'course-notes', topic: 'course', kind: 'action', example: 'read the biology guidebook for DNA Structure & Replication' },
  { id: 'course-goal', topic: 'course', kind: 'edit', example: 'set my biology daily goal to 50 XP' },
  { id: 'course-sound', topic: 'course', kind: 'edit', example: 'turn biology sounds off' },
  { id: 'course-progress', topic: 'course', kind: 'query', example: 'how is my biology course going?' },
  { id: 'course-unit', topic: 'course', kind: 'query', example: 'what unit am I on in biology?' },
  { id: 'course-unit-lessons', topic: 'course', kind: 'query', example: 'what lessons are in biology unit 3?' },
  { id: 'course-streak', topic: 'course', kind: 'query', example: "what's my biology streak?" },
  { id: 'course-xp', topic: 'course', kind: 'query', example: 'how much biology XP do I have?' },
  { id: 'course-due-review', topic: 'course', kind: 'query', example: 'how many biology questions are due for review?' },
  { id: 'course-answered', topic: 'course', kind: 'query', example: 'how many biology questions have I answered?' },
  { id: 'course-exam', topic: 'course', kind: 'query', example: 'how many days until the USABO exam?' },
  { id: 'course-jump-ahead', topic: 'course', kind: 'edit', example: 'jump ahead to unit 5 in biology' }
];
