// Meadow Planner — Jarvis assistant language engine (no DOM; runs on plain state + API hooks).
import {
  uid, clamp, round, todayKey, dateKey, addDays, monthKey, monthExpenses,
  fmtDate, fmtLongDate, relativeDay, timeLabel, minutesToTime, timeToMinutes, pct, fmtNum, fmtMoney,
  weekWorkouts, weekStudyMinutes, studyMinutesOn, dueFlashcards, habitStreak, habitWeekCount, habitDone,
  getLevelInfo, computeStreak, THEMES, STUDY_SUBJECTS, TASK_CATEGORIES, EXPENSE_CATEGORIES,
  NOTE_COLORS, BOOK_COLORS, GOAL_AREAS, HABIT_COLORS, DECK_COLORS, displayToKg, TROPHIES, unlockedTrophies,
  HERO_ART_OPTIONS, TODAY_WIDGETS, TODAY_WIDGET_IDS
} from './core.js';
import { parseQuickCapture } from './parsers.js';
import { moodMeta } from './views-core.js';
import {
  result, cap, cleanPunct, stripQuotes, tokens, matchScore, bestMatch, matchItem, matchItemStrict,
  extractMinutes, extractNumber, stripDuration, findNumberPhrase, numberFromToken, loosenInput, canonicalWords
} from './jarvis-utils.js';
import { handleSkillQuery, handleSkillEdit, handleLooseFallback } from './jarvis-skills.js';
import { handleTodayDisplayCommand } from './jarvis-today.js';
import { handleWebCommand } from './jarvis-web.js';
import { handleExtrasEdit, handleExtrasQuery, extractExpenseDay } from './jarvis-extras.js';
import { handleBioCommand } from './jarvis-bio.js';
import { handleMoreCommand } from './jarvis-more.js';
import { parseYouTubeInput } from './music.js';

/* ============================================================
   WAKE WORD
   ============================================================ */
export function stripWake(text) {
  return String(text || '')
    .replace(/[\u2018\u2019\u02bc]/g, "'")
    .replace(/[\u201c\u201d]/g, '"')
    .replace(/\s*(?:[\u2013\u2014])\s*/g, ' - ')
    .replace(/^\s*(?:(?:hey|hi|hello|ok|okay|yo|oi)\s+)?(?:jarvis|meadow assistant|meadow)\b[\s,!:.\-]*/i, '')
    .replace(/\s+please[.!?]*\s*$/i, '')
    .trim();
}

/* ---------- clocks, ranges and exercise sets ---------- */
const pad2 = (n) => String(n).padStart(2, '0');
function parseClockToken(hourStr, minStr, ampm) {
  let h = Number(hourStr);
  const m = Number(minStr || 0);
  if (!Number.isFinite(h) || h < 0 || h > 23 || !Number.isFinite(m) || m < 0 || m > 59) return null;
  const ap = String(ampm || '').toLowerCase();
  if (ap === 'pm' && h < 12) h += 12;
  if (ap === 'am' && h === 12) h = 0;
  if (h > 23) return null;
  return `${pad2(h)}:${pad2(m)}`;
}
function extractTimeRange(text) {
  const s = String(text || '');
  const re = /\b(?:from\s+)?(1[0-2]|0?[1-9]|2[0-3])(?::([0-5]\d))?\s*(am|pm)?\s*(?:to|until|till|through|-|–|—)\s*(1[0-2]|0?[1-9]|2[0-3])(?::([0-5]\d))?\s*(am|pm)\b/i;
  const m = s.match(re);
  if (!m) return null;
  let startPeriod = (m[3] || '').toLowerCase();
  const endPeriod = (m[6] || '').toLowerCase();
  if (!startPeriod) {
    const sh = Number(m[1]), eh = Number(m[4]);
    if (sh === 12) startPeriod = endPeriod;
    else startPeriod = (sh > eh && endPeriod === 'pm') ? 'am' : endPeriod;
  }
  const start = parseClockToken(m[1], m[2], startPeriod);
  const end = parseClockToken(m[4], m[5], endPeriod);
  if (!start || !end) return null;
  return { start, end, text: m[0] };
}
function splitExerciseChunks(text) {
  const s = String(text || '').trim();
  let parts = s.split(/\s*[;,]\s*/).map((x) => x.trim()).filter(Boolean);
  if (parts.length === 1 && /\band\b/i.test(s)) {
    const p2 = s.split(/\s+and\s+/i).map((x) => x.trim()).filter(Boolean);
    const re = /\d+\s*(?:sets?\s*(?:of|[x×])\s*|[x×]\s*)\d+/i;
    if (p2.length > 1 && p2.every((x) => re.test(x))) parts = p2;
  }
  return parts;
}
function parseExerciseSpecs(text, unit = 'kg') {
  const chunks = splitExerciseChunks(text);
  if (!chunks.length) return null;
  const out = [];
  for (const chunk of chunks) {
    const m = chunk.match(/^(.+?)\s+(\d+)\s*(?:sets?\s*(?:of|[x×])\s*|[x×]\s*)(\d+)(?:\s*reps?)?(?:\s*(?:at|@|with|of)?\s*(\d+(?:\.\d+)?)\s*(kg|kgs?|kilograms?|lb|lbs?|pounds?)?)?$/i);
    if (!m) return null;
    const name = cleanPunct(m[1]);
    if (!name) return null;
    const setsCount = clamp(Math.round(Number(m[2]) || 1), 1, 30);
    const reps = clamp(Math.round(Number(m[3]) || 0), 0, 999);
    const weightNum = m[4] ? Number(m[4]) : 0;
    const unitWord = String(m[5] || '').toLowerCase();
    const srcUnit = /^(?:lb|lbs|pounds?)/.test(unitWord) ? 'lb' : /^(?:kg|kgs|kilograms?)/.test(unitWord) ? 'kg' : (unit || 'kg');
    const weightKg = weightNum > 0 ? round(displayToKg(weightNum, srcUnit), 2) : 0;
    out.push({ name: cap(name), sets: Array.from({ length: setsCount }, () => ({ reps, weight: weightKg })) });
  }
  return out.length ? out : null;
}
function sortedWorkouts(workouts) {
  return [...(workouts || [])].sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')) || ((Number(b.createdAt) || Number(b.importedAt) || 0) - (Number(a.createdAt) || Number(a.importedAt) || 0)));
}
function latestWorkout(workouts) { return sortedWorkouts(workouts)[0] || null; }
function eventDurationMin(ev) {
  if (ev && ev.start && ev.end) {
    const d = timeToMinutes(ev.end) - timeToMinutes(ev.start);
    if (d > 0) return d;
  }
  return 60;
}

/* ---------- categories, energy and habit icons ---------- */
const EXPENSE_CATEGORY_ALIASES = {
  groceries: ['groceries', 'grocery', 'supermarket', 'food shop'],
  eating: ['eating', 'eating out', 'food', 'dining', 'restaurants'],
  transport: ['transport', 'travel', 'transit', 'commuting'],
  home: ['home', 'household', 'rent'],
  wellness: ['wellness', 'health', 'fitness'],
  fun: ['fun', 'entertainment', 'leisure', 'shopping'],
  bills: ['bills', 'utilities'],
  other: ['other', 'misc', 'miscellaneous']
};
const EXPENSE_CAT_WORDS = { grocery: 'groceries', groceries: 'groceries', eating: 'eating', food: 'eating', restaurant: 'eating', transport: 'transport', travel: 'transport', home: 'home', wellness: 'wellness', health: 'wellness', fun: 'fun', entertainment: 'fun', bills: 'bills', bill: 'bills', other: 'other', misc: 'other', miscellaneous: 'other' };
function expenseCatFromWord(word) {
  const w = String(word || '').toLowerCase();
  return EXPENSE_CAT_WORDS[w] || EXPENSE_CAT_WORDS[w.replace(/s$/, '')] || null;
}
function extractExpenseCategory(text) {
  let s = String(text || '');
  let category = null;
  s = s.replace(/(?:#|\b(?:category|cat)\s+(?:is\s+)?)([a-z]+)\b/gi, (m0, w) => {
    const c = expenseCatFromWord(w);
    if (!c) return m0;
    category = c;
    return ' ';
  });
  return { text: s.replace(/\s+/g, ' ').trim(), category };
}
function categoryFromText(text) {
  const s = ` ${String(text || '').toLowerCase().replace(/[^a-z\s]/g, ' ').replace(/\s+/g, ' ').trim()} `;
  for (const [cat, words] of Object.entries(EXPENSE_CATEGORY_ALIASES)) {
    if (words.some((w) => s.includes(` ${w} `))) return cat;
  }
  return null;
}
const TASK_CAT_WORDS = { study: 'study', school: 'study', class: 'study', homework: 'study', gym: 'gym', workout: 'gym', fitness: 'gym', health: 'health', wellness: 'health', personal: 'personal', life: 'personal', home: 'personal', admin: 'admin', work: 'admin', errand: 'admin', errands: 'admin' };
function taskCategoryFromText(text) {
  const words = String(text || '').toLowerCase().replace(/[^a-z\s]/g, ' ').split(/\s+/).filter(Boolean);
  for (const w of words) {
    const bare = w.replace(/s$/, '');
    if (TASK_CAT_WORDS[w]) return TASK_CAT_WORDS[w];
    if (TASK_CAT_WORDS[bare]) return TASK_CAT_WORDS[bare];
  }
  return null;
}
function energyFromText(text) {
  const s = String(text || '').toLowerCase().trim();
  const num = s.match(/^\s*([1-5])\b/);
  if (num) return Number(num[1]);
  if (/\b(exhausted|drained|empty|none|very low|awful|terrible)\b/.test(s)) return 1;
  if (/\b(low|tired|sleepy|weak|sluggish)\b/.test(s)) return 2;
  if (/\b(medium|okay|ok|fine|alright|normal|steady|moderate)\b/.test(s)) return 3;
  if (/\b(high|good|energized|energetic|fresh|lively)\b/.test(s)) return 4;
  if (/\b(amazing|full|great|fantastic|unstoppable|pumped|excellent)\b/.test(s)) return 5;
  return null;
}
function inferHabitIcon(name) {
  const s = String(name || '').toLowerCase();
  if (/stretch|yoga|mobility/.test(s)) return 'stretch';
  if (/phone|screen|social media/.test(s)) return 'phoneOff';
  if (/read|book/.test(s)) return 'bookOpen';
  if (/sleep|bed|lights out|rest/.test(s)) return 'moon';
  if (/walk|step|move/.test(s)) return 'walk';
  if (/water|drink|hydrat/.test(s)) return 'droplet';
  if (/morning|sunrise|wake|early/.test(s)) return 'sunrise';
  if (/breath|meditat|calm|mindful/.test(s)) return 'wind';
  if (/journal|write|gratitude/.test(s)) return 'journal';
  if (/gym|workout|exercise|lift|run/.test(s)) return 'gym';
  if (/outside|nature|garden|sun/.test(s)) return 'leaf';
  return 'heart';
}

/* ---------- compound requests and fallback routing ---------- */
function splitCompound(text) {
  const s = String(text || '').trim();
  if (s.length < 8) return [s];
  const starter = '(?:then\\s+|also\\s+)?(?:add|create|new|log|record|save|write|make|put|schedule|set|change|update|move|rename|reschedule|mark|unmark|check|tick|uncheck|complete|finish|delete|remove|cancel|clear|open|go\\s+to|show|start|stop|pause|resume|reset|remind|spent|paid|drank|slept|studied|read|call\\s+me|my\\s+mood|i\\s+(?:drank|slept|studied|spent|paid|went|did|finished|completed))\\b';
  let parts = s.split(/\s*;\s*/).map((x) => x.trim()).filter(Boolean);
  if (parts.length < 2) parts = s.split(/\s+then\s+/i).map((x) => x.trim()).filter(Boolean);
  if (parts.length < 2 && new RegExp(`\\s+and\\s+(?=${starter})`, 'i').test(s)) {
    const re = new RegExp(`\\s+and\\s+(?=${starter})`, 'gi');
    const out = [];
    let last = 0, m;
    while ((m = re.exec(s))) {
      out.push(s.slice(last, m.index).trim());
      last = m.index + m[0].length;
    }
    out.push(s.slice(last).trim());
    parts = out.filter(Boolean);
  }
  if (parts.length < 2) return [s];
  return parts.slice(0, 6);
}
function routeIntent(text) {
  const s = String(text || '').toLowerCase()
    .replace(/^(?:please\s+)?(?:make it|save it as|add it as|log it as|put it in|put it on|put it as|it'?s|as)\s+/, '')
    .replace(/^(?:a|an|my|the)\s+/, '').trim();
  if (/^(?:cancel|never\s?mind|forget it|no|nope|nothing|stop)\b/.test(s)) return 'cancel';
  if (/^(?:task|to-?do|todo|to do|reminder|list)\b/.test(s)) return 'task';
  if (/^(?:event|calendar|appointment|meeting|schedule)\b/.test(s)) return 'event';
  if (/^(?:note|memo)\b/.test(s)) return 'note';
  if (/^(?:expense|spending|purchase|money)\b/.test(s)) return 'expense';
  if (/^(?:journal|diary|entry)\b/.test(s)) return 'journal';
  if (/^(?:goal|target)\b/.test(s)) return 'goal';
  if (/^(?:habit|ritual)\b/.test(s)) return 'habit';
  if (/^(?:book|reading)\b/.test(s)) return 'book';
  return null;
}

/* ============================================================
   PHRASE EXTRACTION
   ============================================================ */
const SUBJECT_WORDS = {
  biology: 'Biology', bio: 'Biology', chemistry: 'Chemistry', chem: 'Chemistry',
  math: 'Math', maths: 'Math', mathematics: 'Math', literature: 'Literature', english: 'Literature',
  languages: 'Languages', language: 'Languages', spanish: 'Languages', french: 'Languages', history: 'History'
};
function detectSubject(text, strict = false) {
  const s = String(text || '');
  for (const [word, subject] of Object.entries(SUBJECT_WORDS)) {
    if (new RegExp(`\\b${word}\\b`, 'i').test(s)) return subject;
  }
  if (strict) return null;
  if (/\bother\b/i.test(s)) return 'Other';
  const m = s.match(/\b(?:on|of|in|for)\s+(?:my\s+|the\s+)?([a-z][a-z\s]{1,24}?)(?:\s+(?:for|session|study|block)\b|$)/i);
  if (m) {
    const cand = cleanPunct(m[1]);
    if (cand && !/^(?:minutes?|hours?|study|studying|focus|school|class|today|tonight)$/i.test(cand)) return cap(cand);
  }
  return null;
}

function durationsOf(t) {
  return { focus: 25, deep: 50, break: 5, custom: 30, ...((t && t.durations) || {}) };
}
function elapsedOf(t) {
  if (!t) return 0;
  if (t.running && t.sessionStart) return Math.max(0, Math.floor((Date.now() - t.sessionStart) / 1000));
  return Math.max(0, Number(t.elapsedSec) || 0);
}
function fmtClockText(totalSec) {
  const s = Math.max(0, Math.floor(totalSec));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}
function xpNote(res) { return res && res.awarded ? ` +${res.awarded} XP.` : ''; }

/* ============================================================
   TASK / EVENT / HABIT
   ============================================================ */
const TASK_REPEAT_RULES = [
  ['weekdays', /\b(?:every\s+week\s*day|every\s+weekday|each\s+weekday|on\s+weekdays|mon(?:day)?\s*(?:to|-|through)\s*fri(?:day)?)\b/i, 'weekdays'],
  ['daily', /\b(?:every\s*day|each\s+day|every\s+single\s+day)\b/i, 'daily'],
  ['weekly', /\b(?:every\s+week|each\s+week|once\s+a\s+week)\b/i, 'weekly'],
  ['monthly', /\b(?:every\s+month|each\s+month|once\s+a\s+month)\b/i, 'monthly'],
  ['yearly', /\b(?:every\s+year|each\s+year|once\s+a\s+year|annually)\b/i, 'yearly']
];
const BARE_REPEAT_WORDS = { weekdays: 'weekdays', daily: 'daily', weekly: 'weekly', monthly: 'monthly', yearly: 'yearly' };
/** Pulls repeat rules out of a task title, without touching ordinary titles like “Review weekly notes”. */
function taskRepeatFromText(text) {
  let out = String(text || '');
  let key = '';
  let matched = '';
  for (const [k, re, bare] of TASK_REPEAT_RULES) {
    const m = out.match(re);
    if (m) {
      key = k;
      matched = m[0];
      break;
    }
  }
  if (!key) {
    // A bare word only counts at the end, or just before a time: “Take vitamins daily at 8am”.
    const m = out.match(/\b(daily|weekdays|weekly|monthly|yearly)\b(?=\s*(?:$|at\s+\d))/i);
    if (m) { key = BARE_REPEAT_WORDS[m[1].toLowerCase()]; matched = m[0]; }
  }
  if (key && matched) out = out.replace(matched, ' ');
  return { key, text: out.replace(/\s+/g, ' ').trim() };
}

function addTaskFromText(text, state, api) {
  const repeat = taskRepeatFromText(text);
  const parsed = parseQuickCapture(repeat.text);
  const title = cleanPunct(parsed.title);
  if (!title) return null;
  const due = parsed.due || (repeat.key ? todayKey() : null);
  const task = { id: uid('t'), title, due, time: parsed.time, end: parsed.end || '', category: parsed.category || 'personal', priority: parsed.priority || 'medium', notes: '', done: false, createdAt: Date.now(), recurrence: repeat.key || '' };
  api.perform((s) => { s.tasks.push(task); });
  const meta = [];
  if (task.due) meta.push(relativeDay(task.due));
  if (task.time) meta.push(task.due ? `at ${timeLabel(task.time)}` : timeLabel(task.time));
  meta.push((TASK_CATEGORIES[task.category] || { label: 'Personal' }).label);
  if (task.priority === 'high') meta.push('high priority');
  if (task.recurrence) meta.push(`repeats ${TASK_RECURRENCE_LABELS[task.recurrence] || task.recurrence}`);
  return result(`Added to your to-dos: “${title}” — ${meta.join(' · ')}.`, { changed: true });
}
const TASK_RECURRENCE_LABELS = { daily: 'every day', weekdays: 'every weekday', weekly: 'every week', monthly: 'every month', yearly: 'every year' };

function addEventFromText(text, state, api) {
  let source = String(text || '');
  const range = extractTimeRange(source);
  let rangeStart = null, rangeEnd = null;
  if (range) {
    rangeStart = range.start; rangeEnd = range.end;
    source = source.replace(range.text, ' ').replace(/\s+/g, ' ').trim();
  }
  const parsed = parseQuickCapture(source);
  const title = cleanPunct(parsed.title);
  if (!title) return null;
  const date = parsed.due || todayKey();
  const start = rangeStart || parsed.time || '';
  const end = rangeStart ? rangeEnd : (start ? minutesToTime(Math.min(23 * 60 + 59, timeToMinutes(start) + 60)) : '');
  const category = ['study', 'gym', 'class', 'personal', 'health', 'admin'].includes(parsed.category) ? parsed.category : 'personal';
  const event = { id: uid('e'), title, date, start, end, category, location: '', notes: '', createdAt: Date.now() };
  api.perform((s) => { s.events.push(event); });
  const when = `${relativeDay(date)}${start ? ` at ${timeLabel(start)}` : ' · all day'}${rangeStart ? ` to ${timeLabel(end)}` : ''}`;
  return result(`Added to your calendar: “${title}” — ${when}.`, { changed: true });
}

function checkHabitMatch(h, state, api, dayKey = todayKey()) {
  const today = todayKey();
  const key = dayKey > today ? today : dayKey;
  const isToday = key === today;
  if (habitDone(h, key)) return result(`You already ticked off “${h.name}” ${isToday ? 'today' : `for ${relativeDay(key).toLowerCase()}`}. Nicely done.`, {});
  const res = api.perform((s) => {
    const target = s.habits.find((x) => x.id === h.id);
    if (!target) return;
    target.completions = target.completions || {};
    const dayKey = `habitday:${target.id}:${key}`;
    const oldMark = Number(s.tombstones?.[dayKey]) || 0;
    const stamp = Math.max(Date.now(), oldMark + 1);
    target.completions[key] = stamp;
    if (s.tombstones) delete s.tombstones[dayKey];
    target.updatedAt = stamp;
  }, { active: isToday, xp: 10, key: `habit:${h.id}:${key}` });
  const streak = habitStreak(h);
  return result(`Logged your “${h.name}” ritual${isToday ? ' for today' : ` for ${relativeDay(key).toLowerCase()}`}.${xpNote(res)}${isToday && streak > 1 ? ` That's ${streak} days in a row.` : ''}`, { changed: true });
}

function completeTaskItem(task, state, api) {
  const res = api.perform((s) => {
    const x = s.tasks.find((t) => t.id === task.id);
    if (x) { x.done = true; x.completedAt = Date.now(); }
  }, { active: true, xp: 15, key: `task:${task.id}` });
  return result(`Done: “${task.title}”.${xpNote(res)}`, { changed: true });
}

function findTaskForComplete(query, state) {
  const open = (state.tasks || []).filter((t) => !t.done);
  const openMatch = bestMatch(open, query, (t) => t.title, 0.7);
  if (openMatch) return { kind: 'task', item: openMatch.item, score: openMatch.score };
  const doneMatch = bestMatch((state.tasks || []).filter((t) => t.done), query, (t) => t.title, 0.7);
  if (doneMatch) return { kind: 'done-task', item: doneMatch.item, score: doneMatch.score };
  return null;
}

function completeTaskByQuery(query, state, api) {
  const found = findTaskForComplete(query, state);
  if (!found) return result(`I couldn't find an open to-do matching “${query}”. Say “what are my tasks?” to see what is open.`, {});
  if (found.kind === 'done-task') return result(`“${found.item.title}” is already done.`, {});
  return completeTaskItem(found.item, state, api);
}

/* ============================================================
   BOOKS
   ============================================================ */
function readingBooks(state) { return (state.books || []).filter((b) => b.status === 'reading'); }

function finishBookItem(book, state, api) {
  const today = todayKey();
  const total = Math.max(1, Number(book.totalPages) || 1);
  api.perform((s) => {
    const b = s.books.find((x) => x.id === book.id);
    if (!b) return;
    b.status = 'finished'; b.currentPage = total; b.finishedAt = today; b.readingPos = null;
    if (!b.startedAt) b.startedAt = today;
  });
  return result(`Finished “${book.title}”. What a lovely thing to have read.`, { changed: true });
}

function logPages(pages, titleQuery, state, api) {
  const n = Math.round(Number(pages) || 0);
  if (n <= 0) return result('How many pages did you read? Even two counts.', {});
  let book = null;
  if (titleQuery) {
    const m = bestMatch(readingBooks(state), titleQuery, (b) => b.title, 0.5) || bestMatch(state.books || [], titleQuery, (b) => b.title, 0.6);
    book = m ? m.item : null;
    if (!book) return result(`I couldn't find a book matching “${titleQuery}” on your shelf.`, {});
  } else {
    book = readingBooks(state)[0] || null;
    if (!book) return result('You don\'t have a book in progress. Say “start reading <title>” first.', {});
  }
  const total = Math.max(1, Number(book.totalPages) || 1);
  const current = Math.min(total, Number(book.currentPage) || 0);
  if (current >= total) return result(`“${book.title}” is already finished.`, {});
  const next = Math.min(total, current + n);
  const delta = next - current;
  const today = todayKey();
  const newlyFinished = next >= total && book.status !== 'finished';
  const res = api.perform((s) => {
    const b = s.books.find((x) => x.id === book.id);
    if (!b) return;
    b.currentPage = next;
    b.readingPos = null;
    s.booksPagesLog[today] = (Number(s.booksPagesLog[today]) || 0) + delta;
    if (newlyFinished) { b.status = 'finished'; b.finishedAt = today; }
  }, { active: true, xp: 20, key: `book-log:${today}` });
  if (newlyFinished) return result(`Logged ${delta} page${delta === 1 ? '' : 's'} and finished “${book.title}”. A whole book, read.${xpNote(res)}`, { changed: true });
  return result(`${delta} page${delta === 1 ? '' : 's'} logged in “${book.title}” — now at page ${next} of ${total} (${pct(next, total)}%).${xpNote(res)}`, { changed: true });
}

function addOrStartBook(text, { want = false } = {}, state, api) {
  let body = cleanPunct(text);
  if (!body) return null;
  const by = body.match(/^(.+?)\s+by\s+(.+)$/i);
  const title = cleanPunct(by ? by[1] : body);
  const author = by ? cleanPunct(by[2]) : '';
  if (!title) return null;
  const existing = bestMatch(state.books || [], title, (b) => b.title, 0.85);
  if (existing && existing.score >= 0.85) {
    const b = existing.item;
    if (b.status === 'reading') return result(`“${b.title}” is already on your nightstand. Say “read <pages> pages” to log progress.`, {});
    if (b.status === 'finished') return result(`You already finished “${b.title}”.`, {});
    api.perform((s) => { const x = s.books.find((y) => y.id === b.id); if (x) { x.status = 'reading'; x.startedAt = x.startedAt || todayKey(); } });
    return result(`Started reading “${b.title}”. Enjoy.`, { changed: true });
  }
  const today = todayKey();
  const book = { id: uid('b'), title, author, totalPages: 300, currentPage: 0, status: want ? 'want' : 'reading', color: BOOK_COLORS[(state.books || []).length % BOOK_COLORS.length], startedAt: want ? null : today, finishedAt: null };
  api.perform((s) => { s.books.push(book); });
  return result(want ? `Added “${title}” to your want-to-read shelf.` : `Added “${title}” to your shelf and marked it as reading.`, { changed: true });
}

/** The title in “open up the book Plant Bio” / “open my Plant Bio book”; '' for a bare “open the book”, null when it is not a book-open request. */
function bookOpenTarget(cleaned) {
  const who = String(cleaned || '');
  const prefix = '(?:open(?:\\s+up)?|pull\\s+up|bring\\s+up|show(?:\\s+me)?|launch|read)';
  let m = who.match(new RegExp(`^${prefix}\\s+(?:(?:the|my|a)\\s+)?book(?:\\s+(?:(?:called|titled|named)\\s+)?(.+))?$`, 'i'));
  if (m) return String(m[1] || '').trim();
  m = who.match(new RegExp(`^${prefix}\\s+(?!(?:(?:the|my|a)\\s+)?book(?:\\s|$))(?:(?:the|my|a)\\s+)?(.+?)\\s+book$`, 'i'));
  if (m && !/^(?:the|my|a)$/i.test(String(m[1] || '').trim())) return String(m[1]).trim();
  return null;
}

/** Open a book from the shelf: the PDF reader when one is attached, otherwise its details. */
function openBookByTitle(query, state, api) {
  const rawTitle = cleanPunct(stripQuotes(String(query || '')));
  const books = Array.isArray(state.books) ? state.books : [];
  if (!rawTitle) {
    if (!books.length) return result('Your bookshelf is empty. Say “start reading Dune” to add a book.');
    return result(`Which book? You have: ${books.slice(0, 6).map((b) => b.title).join(', ')}${books.length > 6 ? ', and more' : ''}. Say “open the book <title>”.`);
  }
  const found = bestMatch(books, rawTitle, (b) => b.title, 0.5);
  if (!found) return result(`I could not find a book called “${rawTitle}” on your shelf. Say “start reading ${rawTitle}” to add it.`);
  const book = found.item;
  let mode = null;
  if (typeof api.openBook === 'function') mode = api.openBook(book.id);
  else if (typeof api.navigate === 'function') api.navigate('books');
  if (mode === 'reader' || (book.pdf && mode !== 'details' && mode !== 'modal')) return result(`Opening “${book.title}” in the reader.`);
  return result(`Opening “${book.title}” for you.`);
}

/* ============================================================
   STUDY + WORKOUTS
   ============================================================ */
function parseStudyLog(text) {
  const s = String(text || '').trim();
  // "add 30 minutes to my study goal" is goal progress, not a study session.
  if (/\bgoal\b/i.test(s)) return null;
  const durRe = '\\d+(?:\\.\\d+)?\\s*(?:minutes?|mins?|hours?|hrs?|h)';
  let isStudy = false;
  if (/^(?:i\s+)?studied\b/i.test(s)) isStudy = true;
  else if (/^(?:study|focus)\s+/.test(s) && /\d+(?:\.\d+)?\s*(?:minutes?|mins?|hours?|hrs?|h)\b/i.test(s)) isStudy = true;
  else if (new RegExp(`^${durRe}\\s+(?:of\\s+)?(?:study|studying|focus)\\b`, 'i').test(s)) isStudy = true;
  else if (/^(?:study|focus)\s+(?:session|log|block)\b/i.test(s)) isStudy = true;
  else {
    const verb = s.match(/^(?:log|add|record|enter|save)\s+(?:a\s+|an\s+|my\s+|the\s+)?(.+)$/i);
    if (verb) {
      const rest = verb[1];
      if (/^(?:study|studying|focus)\b/i.test(rest)) isStudy = true;
      else if (new RegExp(`^${durRe}\\s+(?:of\\s+)?(?:study|studying|focus)\\b`, 'i').test(rest)) isStudy = true;
      else if (new RegExp(`^${durRe}\\s+(?:of\\s+)?[a-z][a-z\\s]{1,20}?\\s+(?:study|studying|focus)\\b`, 'i').test(rest)) isStudy = true;
      else if (extractMinutes(rest) && /\b(?:study|studying|focus|studied)\b/i.test(rest)) isStudy = true;
      else if (/^studied\b/i.test(rest)) isStudy = true;
    }
  }
  if (!isStudy) return null;
  return { minutes: extractMinutes(s), subject: detectSubject(s) };
}

function logStudySession(minutes, subject, state, api) {
  const mins = clamp(Math.round(minutes), 1, 600);
  const subj = subject || 'Other';
  const session = { id: uid('s'), date: todayKey(), minutes: mins, subject: subj, mode: 'manual', completedAt: Date.now() };
  const res = api.perform((s) => { s.studySessions.push(session); }, { active: true, xp: 25, key: `study:${session.id}` });
  const label = subj && subj !== 'Other' ? ` of ${subj} study` : ' of study';
  return result(`Logged ${mins} minute${mins === 1 ? '' : 's'}${label}.${xpNote(res)}`, { changed: true });
}

function inferWorkoutType(name) {
  const s = String(name || '').toLowerCase();
  if (/\b(yoga|stretch|stretching|mobility|pilates|flexibility)\b/.test(s)) return 'Mobility';
  if (/\b(run|jog|jogging|cycle|cycling|bike|swim|swimming|cardio|walk|walking|hike|hiking|row|rowing|elliptical)\b/.test(s)) return 'Cardio';
  if (/\b(sport|sports|basketball|football|soccer|tennis|badminton|volleyball|climbing)\b/.test(s)) return 'Sports';
  return 'Strength';
}

function parseWorkoutText(text, unit = 'kg') {
  let raw = null, activity = null;
  const durPhrase = '(?:(?:for\\s+)?\\d+(?:\\.\\d+)?\\s*(?:hours?|hrs?|h|minutes?|mins?|m)\\s+)?';
  let m = String(text || '').match(new RegExp(`^(?:log|add|record|enter|save)\\s+(?:a\\s+|an\\s+|my\\s+)?${durPhrase}workout\\b(?:\\s*[:\\-]?\\s*(.*))?$`, 'i'));
  if (m) raw = m[1] || '';
  if (!m) {
    m = String(text || '').match(new RegExp(`^(?:i\\s+)?(?:did|finish(?:ed)?|complete(?:d)?|had|went to|went|logged)\\s+(?:a\\s+|an\\s+|my\\s+)?${durPhrase}(.*?\\bworkout\\b.*)$`, 'i'));
    if (m) raw = m[1] || '';
  }
  const activityRe = /(yoga(?:\s+flow)?|pilates|run|jog|jogging|cycle|cycling|bike ride|swim|swimming|hike|hiking|walk|gym session|cardio|strength training)/i;
  if (!m) {
    m = String(text || '').match(new RegExp(`^(?:log|add|record)\\s+(?:a\\s+|an\\s+|my\\s+)?${activityRe.source}\\b(.*)$`, 'i'));
    if (m) { activity = m[1]; raw = `${m[1]} ${m[2] || ''}`.trim(); }
  }
  if (!m) {
    m = String(text || '').match(new RegExp(`^(?:i\\s+)?(?:did|went for|went to|went|finished|completed|had)\\s+(?:a\\s+|an\\s+|my\\s+)?${activityRe.source}\\b(.*)$`, 'i'));
    if (m) { activity = m[1]; raw = `${m[1]} ${m[2] || ''}`.trim(); }
  }
  if (!m) {
    m = String(text || '').match(/^(?:i\s+)?(?:did|logged|finished|completed)\s+((?:push|pull|leg|upper|lower|full[- ]body)\s+day)$/i);
    if (m) { raw = m[1]; }
  }
  if (!m) {
    m = String(text || '').match(/^(?:log|record)\s+((?:push|pull|leg|upper|lower|full[- ]body)\s+day)$/i);
    if (m) { raw = m[1]; }
  }
  if (!m) {
    m = String(text || '').match(/^(?:i\s+)?worked?\s*out(?:\s+for)?\s+(.+)$/i);
    if (m) { raw = m[1]; }
  }
  if (!m) {
    m = String(text || '').match(/^(?:i\s+)?went\s+to\s+(?:the\s+)?gym(?:\s+for\s+(.+))?$/i);
    if (m) { raw = ''; }
  }
  if (!m) return null;
  let exercises = null;
  let body = String(raw || '');
  const withM = body.match(/\s+with\s+(.+)$/i);
  if (withM) {
    const specs = parseExerciseSpecs(withM[1], unit);
    if (specs) { exercises = specs; body = body.slice(0, body.length - withM[0].length); }
  }
  const minutes = extractMinutes(text) || extractMinutes(raw);
  let name = stripDuration(body).replace(/\bworkout\b/gi, ' ');
  name = name.replace(/^(?:at|in)\s+(?:the\s+)?(?:gym|home|park|studio|outside)\b/i, ' ').replace(/\s+/g, ' ').trim();
  name = cleanPunct(name).replace(/\b(?:at|in|on|for|of|to|with)\s*$/i, '');
  name = cleanPunct(name);
  if (/^(?:a|an|my|the|session|workout|gym)$/i.test(name)) name = '';
  if (name) name = name.split(/\s+/).map((w, i) => (i === 0 ? cap(w) : w)).join(' ');
  if (name.length > 60) name = name.slice(0, 60).trim();
  if (!name && activity) name = cap(activity);
  return { name, minutes, exercises };
}

function createWorkout(name, minutes, state, api, fallbackMinutes = null, exercises = null) {
  const duration = clamp(Math.round(minutes || fallbackMinutes || 45), 1, 600);
  const type = inferWorkoutType(name);
  const items = Array.isArray(exercises) ? exercises : [];
  const workout = { id: uid('w'), name, type, date: todayKey(), durationMin: duration, notes: '', exercises: items, source: 'manual', createdAt: Date.now() };
  const res = api.perform((s) => { s.workouts.unshift(workout); }, { active: true, xp: 60, key: `workout:${workout.id}` });
  const extra = items.length ? ` · ${items.length} exercise${items.length === 1 ? '' : 's'}` : '';
  return result(`Workout logged: “${name}” · ${duration} min · ${type}${extra}.${xpNote(res)}`, { changed: true });
}

/* ============================================================
   EXPENSES
   ============================================================ */
function parseAmountAndTitle(text) {
  const extracted = extractExpenseCategory(String(text || ''));
  let s = extracted.text.trim().replace(/^(?:that|it)\s+/i, '');
  let amount = null;
  const cur = s.match(/(?:\$|€|£|₹)\s*(\d+(?:[.,]\d{1,2})?)/);
  const numWord = s.match(/\b(\d+(?:[.,]\d{1,2})?)\s*(?:dollars?|bucks?|euros?|pounds?|rupees?|usd|eur|gbp|inr)\b/i);
  const anyNum = s.match(/\b(\d+(?:[.,]\d{1,2})?)\b/);
  const m = cur || numWord || anyNum;
  let matchedText = '';
  if (m) {
    amount = Math.round(Number(String(m[1]).replace(',', '.')) * 100) / 100;
    matchedText = m[0];
  } else {
    const centsWord = s.match(/\b([a-z]+)\s+(ten|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)\b/i);
    if (centsWord) {
      const whole = numberFromToken(centsWord[1]);
      const cents = numberFromToken(centsWord[2]);
      if (whole !== null && whole >= 0 && whole < 100 && cents >= 10) {
        amount = Math.round((whole + cents / 100) * 100) / 100;
        matchedText = centsWord[0];
      }
    }
    if (!matchedText) {
      const spoken = findNumberPhrase(s);
      if (spoken) {
        amount = Math.round(spoken.value * 100) / 100;
        matchedText = spoken.matched;
      }
    }
  }
  let title = s;
  if (matchedText) title = title.replace(matchedText, ' ');
  title = title.replace(/(?:\$|€|£|₹)/g, ' ').replace(/\b(?:dollars?|bucks?|euros?|pounds?|rupees?)\b/gi, ' ');
  title = title.replace(/^\s*(?:on|for|at|of)\s+/i, '').replace(/\s+(?:on|for)\s*$/i, '');
  title = cleanPunct(title);
  if (title && /^(?:on|for|at|of)$/i.test(title)) title = '';
  return { amount: amount && amount > 0 ? amount : null, title: title ? cap(title) : '', category: extracted.category };
}

function inferExpenseCategory(title) {
  const s = String(title || '').toLowerCase();
  if (/\b(groceries|grocery|market|supermarket|food shop|produce)\b/.test(s)) return 'groceries';
  if (/\b(lunch|dinner|breakfast|brunch|coffee|tea|cafe|café|restaurant|snack|takeout|take-out|eating|pizza|burger|bakery|doughnut|donut)\b/.test(s)) return 'eating';
  if (/\b(uber|bus|train|metro|subway|taxi|cab|gas|fuel|petrol|parking|toll|flight|transit)\b/.test(s)) return 'transport';
  if (/\b(rent|utility|utilities|electricity|water bill|wifi|internet|furniture|home|cleaning|laundry|pillow|soap)\b/.test(s)) return 'home';
  if (/\b(gym|yoga|doctor|pharmacy|medicine|wellness|therapy|dentist|vitamins|prescription)\b/.test(s)) return 'wellness';
  if (/\b(movie|film|game|concert|book|books|fun|gift|shopping|clothes|shoes|netflix|museum)\b/.test(s)) return 'fun';
  if (/\b(bill|invoice|phone|subscription|insurance|loan|fee)\b/.test(s)) return 'bills';
  return 'other';
}

function createExpense(amount, title, state, api, categoryOverride = null, dateOverride = null) {
  const amt = Math.round(Number(amount) * 100) / 100;
  if (!Number.isFinite(amt) || amt <= 0) return result('How much was it? Tell me an amount above zero.', {});
  const name = cap(cleanPunct(title)) || 'Expense';
  const category = categoryOverride && EXPENSE_CATEGORIES[categoryOverride] ? categoryOverride : inferExpenseCategory(name);
  const date = /^\d{4}-\d{2}-\d{2}$/.test(String(dateOverride || '')) ? dateOverride : todayKey();
  const expense = { id: uid('x'), title: name, amount: amt, category, date };
  api.perform((s) => { s.expenses.push(expense); });
  const cur = state.profile?.currency || 'USD';
  const when = date === todayKey() ? '' : ` · ${relativeDay(date)}`;
  return result(`Logged ${fmtMoney(amt, cur, 2)} for “${name}” (${(EXPENSE_CATEGORIES[category] || { label: 'Other' }).label})${when}.`, { changed: true });
}

/* ============================================================
   JOURNAL + NOTES
   ============================================================ */
const JOURNAL_PROMPTS = [
  'What made today feel lighter?', 'What is one thing you want to remember?', 'Where did you give yourself grace today?',
  'What are you looking forward to?', 'What is taking up space in your head?', 'What was a quiet, good moment today?'
];

function writeJournal({ text = '', gratitude = '', mood = null, energy = null, append = true } = {}, state, api) {
  const today = todayKey();
  const existing = (state.journal || []).find((j) => j.date === today);
  const entry = existing ? { ...existing } : {
    id: uid('j'), date: today, mood: 3, energy: 3,
    prompt: JOURNAL_PROMPTS[new Date().getDate() % JOURNAL_PROMPTS.length], text: '', gratitude: '', createdAt: Date.now()
  };
  const bits = [];
  const cleanText = String(text || '').trim();
  const cleanGrat = String(gratitude || '').trim();
  if (cleanText) {
    entry.text = append && entry.text ? `${entry.text}\n${cleanText}` : cleanText;
    bits.push(existing ? 'Added to today’s journal' : 'Journal page saved for today');
  }
  if (cleanGrat) {
    entry.gratitude = entry.gratitude ? `${entry.gratitude}\n${cleanGrat}` : cleanGrat;
    bits.push('gratitude noted');
  }
  if (mood) { entry.mood = mood; bits.push(`mood set to ${moodMeta(mood).label.toLowerCase()}`); }
  if (energy) { entry.energy = clamp(Math.round(Number(energy)), 1, 5); bits.push(`energy set to ${entry.energy} of 5`); }
  if (!bits.length) return null;
  entry.updatedAt = Date.now();
  const res = api.perform((s) => {
    s.journal = s.journal || [];
    const idx = s.journal.findIndex((j) => j.date === today);
    if (idx >= 0) s.journal[idx] = entry; else s.journal.push(entry);
  }, { active: true, xp: 30, key: `journal:${today}` });
  const first = bits[0];
  return result(`${cap(first)}${bits.length > 1 ? `, ${bits.slice(1).join(', ')}` : ''}.${xpNote(res)}`, { changed: true });
}

function moodFromText(text) {
  const s = String(text || '').toLowerCase().trim();
  const num = s.match(/\b([1-5])\b/);
  if (num && /^\s*(?:mood\s*[:\-]?\s*)?[1-5]\b/.test(s)) return Number(num[1]);
  if (/\b(awful|terrible|horrible|sad|down|low|depressed|miserable|bad)\b/.test(s)) return 1;
  if (/\b(tired|exhausted|anxious|stressed|meh|tender|soft|worried|drained|overwhelmed)\b/.test(s)) return 2;
  if (/\b(okay|ok|fine|alright|all right|normal|neutral|average)\b/.test(s)) return 3;
  if (/\b(good|happy|calm|grateful|great|positive|cheerful|content|peaceful)\b/.test(s)) return 4;
  if (/\b(amazing|awesome|bright|wonderful|excited|fantastic|energized|joyful|elated)\b/.test(s)) return 5;
  return null;
}

function saveNoteFromContent(content, state, api) {
  let text = String(content || '').trim();
  text = text.replace(/^(?:about|saying|that says|to say)\s+/i, '').trim();
  if (!text) return null;
  let title = '', body = text;
  const tm = text.match(/^(?:called|titled|named)\s+([^:\n]+?)(?:\s*[:\-]\s*([\s\S]+))?$/i);
  if (tm) {
    title = cleanPunct(tm[1]);
    body = tm[2] ? tm[2].trim() : text;
  } else {
    const colon = text.match(/^([^:\n]{1,48}):\s*([\s\S]+)$/);
    if (colon) { title = cleanPunct(colon[1]); body = colon[2].trim(); }
  }
  if (!title) {
    const words = text.split(/\s+/);
    title = cap(words.slice(0, 6).join(' ')) + (words.length > 6 ? '…' : '');
  }
  const now = Date.now();
  const note = { id: uid('n'), title, body, color: NOTE_COLORS[(state.notes || []).length % NOTE_COLORS.length], pinned: false, createdAt: now, updatedAt: now };
  api.perform((s) => { s.notes.push(note); });
  return result(`Note saved: “${title}”.`, { changed: true });
}

/* ============================================================
   GOALS
   ============================================================ */
function inferGoalCategory(title) {
  const s = String(title || '').toLowerCase();
  if (/\b(study|learn|course|class|exam|revise|semester)\b/.test(s)) return 'study';
  if (/\b(gym|workout|workouts|run|runs|lift|exercise|steps|move|marathon)\b/.test(s)) return 'gym';
  if (/\b(read|reading|book|books)\b/.test(s)) return 'books';
  if (/\b(save|saving|money|budget|spend|income|dollars|euros)\b/.test(s)) return 'money';
  if (/\b(sleep|water|health|healthier|meditate|meditation|weight|wellness)\b/.test(s)) return 'wellness';
  return 'personal';
}

function unitFromTitle(title, numMatch) {
  const after = numMatch && numMatch[2] ? numMatch[2].toLowerCase() : '';
  const stopUnits = new Set(['by', 'a', 'an', 'the', 'of', 'in', 'on', 'to', 'this', 'next', 'per', 'each', 'more', 'and', 'or', 'at']);
  if (after && !stopUnits.has(after) && /^[a-z]+$/.test(after)) return after;
  return '';
}

function createGoalFromParts({ title, target, unit = '', due = null }, state, api) {
  const cleanTitle = cleanPunct(title);
  const num = Number(target);
  if (!cleanTitle) return result('What goal would you like to set?', {});
  if (!Number.isFinite(num) || num <= 0) return result(`What number would feel like success for “${cleanTitle}”? For example, 12 books or 30 days.`, {});
  const goal = {
    id: uid('g'), title: cap(cleanTitle), why: '', category: inferGoalCategory(cleanTitle),
    current: 0, target: num, unit, deadline: due || null, createdAt: Date.now(), completed: false, completedAt: null
  };
  api.perform((s) => { s.goals.push(goal); });
  return result(`Goal created: “${goal.title}” — 0 of ${fmtNum(num, 1)}${unit ? ` ${unit}` : ''}${due ? `, by ${fmtDate(due, { month: 'short', day: 'numeric' })}` : ''}.`, { changed: true });
}

function startGoalFromText(content, state, api) {
  const raw = cleanPunct(String(content || '').replace(/^(?:to|of|for)\s+/i, ''));
  if (!raw) return result('What goal would you like to set?', { pending: { kind: 'goal_title' } });
  const parsed = parseQuickCapture(raw);
  const title = cleanPunct(parsed.title) || raw;
  let numMatch = title.match(/(\d+(?:\.\d+)?)\s*([A-Za-z]+)?/);
  if (numMatch && Number(numMatch[1]) >= 1900 && Number(numMatch[1]) <= 2100) numMatch = null;
  if (!numMatch) {
    return result(`What number would feel like success for “${title}”? For example, 12 books or 30 days.`, { pending: { kind: 'goal_target', title, due: parsed.due || null } });
  }
  return createGoalFromParts({ title, target: Number(numMatch[1]), unit: unitFromTitle(title, numMatch), due: parsed.due || null }, state, api);
}

function applyGoalProgress(goal, amount, state, api) {
  const add = Number(amount);
  if (!Number.isFinite(add) || add <= 0) return result(`How much progress should I add to “${goal.title}”?`, { pending: { kind: 'goal_progress', goalId: goal.id } });
  const prev = Number(goal.current) || 0;
  const target = Number(goal.target) || 1;
  const next = Math.min(target, prev + add);
  const wasCompleted = !!goal.completed;
  const nowCompleted = next >= target;
  let res;
  if (nowCompleted && !wasCompleted) {
    res = api.perform((s) => { const g = s.goals.find((x) => x.id === goal.id); if (g) { g.current = next; g.completed = true; g.completedAt = Date.now(); } }, { active: true, xp: 50, key: `goal-complete:${goal.id}` });
  } else if (next > prev) {
    res = api.perform((s) => { const g = s.goals.find((x) => x.id === goal.id); if (g) { g.current = next; if (!nowCompleted) { g.completed = false; g.completedAt = null; } } }, { active: true, xp: 5, key: `goal:${goal.id}:${todayKey()}` });
  } else {
    res = api.perform((s) => { const g = s.goals.find((x) => x.id === goal.id); if (g) g.current = next; });
  }
  const unit = goal.unit ? ` ${goal.unit}` : '';
  const p = pct(next, target);
  return result(`“${goal.title}” is now ${fmtNum(next, 1)} of ${fmtNum(target, 1)}${unit} (${p}%).${nowCompleted && !wasCompleted ? ' Goal complete! Well done.' : ''}${xpNote(res)}`, { changed: true });
}

/* ============================================================
   FOCUS TIMER
   ============================================================ */
function handleTimerCommand(text, state, api) {
  const t = state.focusTimer || {};
  if (/^(?:start|open|enter|launch|show|use|begin)\s+(?:the\s+)?(?:full[\s-]?screen(?:\s+(?:focus|study|timer))?|focus\s+room)\b/i.test(text)) {
    if (api.openFocusRoom) {
      if (api.getView && api.getView() !== 'study' && api.navigate) api.navigate('study');
      api.openFocusRoom();
      return result('Opening the full-screen focus room.', { undoable: false });
    }
    if (api.navigate) api.navigate('study');
    return result('Opening Study. Tap Full screen to enter the focus room.', { undoable: false });
  }
  if (/^(?:pause|stop|hold)\s+(?:the\s+|my\s+)?(?:focus\s+|study\s+)?timer\b/i.test(text) || /^(?:pause|stop)\s+(?:the\s+)?(?:focus|deep\s*work|break)\b/i.test(text)) {
    if (!t.running) return result("The timer isn't running right now.", {});
    if (t.countUp) {
      const elapsed = elapsedOf(t);
      api.perform((s) => { s.focusTimer.elapsedSec = elapsed; s.focusTimer.running = false; s.focusTimer.endsAt = null; s.focusTimer.sessionStart = null; });
      return result(`Timer paused at ${fmtClockText(elapsed)}. Say “resume timer” when you're ready.`, { changed: true });
    }
    const remain = Math.max(0, Math.ceil(((t.endsAt || 0) - Date.now()) / 1000));
    api.perform((s) => { s.focusTimer.remainingSec = remain; s.focusTimer.running = false; s.focusTimer.endsAt = null; });
    return result(`Timer paused at ${fmtClockText(remain)}. Say “resume timer” when you're ready.`, { changed: true });
  }
  if (/^(?:reset|restart|clear)\s+(?:the\s+|my\s+)?(?:focus\s+|study\s+)?timer\b/i.test(text)) {
    const d = durationsOf(t);
    const mins = d[t.mode] || 25;
    if (t.countUp) {
      api.perform((s) => { s.focusTimer.running = false; s.focusTimer.endsAt = null; s.focusTimer.sessionStart = null; s.focusTimer.elapsedSec = 0; s.focusTimer.remainingSec = 0; });
      return result('Count up timer reset to 00:00.', { changed: true });
    }
    api.perform((s) => { s.focusTimer.running = false; s.focusTimer.endsAt = null; s.focusTimer.sessionStart = null; s.focusTimer.remainingSec = mins * 60; });
    return result(`Timer reset to ${mins} minute${mins === 1 ? '' : 's'}.`, { changed: true });
  }
  let m;
  // Timer subject, mode, status and a manual finish.
  if ((m = text.match(/^(?:set|change|update|switch)\s+(?:the\s+|my\s+)?(?:timer|focus|study)\s+subject\s+(?:to\s+)?(.+)$/i))
    || (m = text.match(/^(?:set|change|update)\s+(?:the\s+|my\s+)?subject\s+(?:for\s+(?:the\s+)?(?:timer|focus|study)\s+)?to\s+(.+)$/i))) {
    const subj = detectSubject(m[1], true) || cap(cleanPunct(m[1]).slice(0, 30));
    if (!subj) return result('Which subject should the focus timer use?');
    api.perform((s) => { s.focusTimer.subject = subj; });
    return result(`Focus subject set to ${subj}.`, { changed: true });
  }
  const modeM = text.match(/^(?:switch|change|set|use|choose)\s+(?:the\s+)?(?:timer|focus|study)?\s*(?:mode\s+)?(?:to\s+)?(focus|deep(?:\s+work)?|break|custom)(?:\s+mode)?$/i)
    || text.match(/^(?:switch|change)\s+to\s+(focus|deep(?:\s+work)?|break)(?:\s+mode|\s+timer)?$/i)
    || text.match(/^(focus|deep(?:\s+work)?|break)\s+mode$/i);
  if (modeM) {
    const raw = modeM[1].toLowerCase();
    const mode = /^break/.test(raw) ? 'break' : /^deep/.test(raw) ? 'deep' : /^custom/.test(raw) ? 'custom' : 'focus';
    const d = durationsOf(t);
    const mins = d[mode] || 25;
    api.perform((s) => { const ft = s.focusTimer; ft.mode = mode; ft.countUp = false; ft.elapsedSec = 0; ft.running = false; ft.endsAt = null; ft.sessionStart = null; ft.remainingSec = mins * 60; });
    const labels = { focus: 'Focus', deep: 'Deep work', break: 'Break', custom: 'Custom' };
    return result(`Timer mode set to ${labels[mode]} — ${mins} minute${mins === 1 ? '' : 's'}. Say “start timer” when ready.`, { changed: true });
  }
  if (/^(?:what(?:'s| is) (?:left|remaining) (?:on|in) (?:the\s+)?(?:focus\s+|study\s+)?timer|how (?:long|much time) (?:is )?left (?:on|in) (?:the\s+)?(?:focus\s+|study\s+)?timer|timer (?:status|remaining|left)|(?:how long|how much time) (?:is )?(?:left|remaining) on (?:the\s+)?timer)\??$/i.test(text)) {
    if (t.countUp) {
      const elapsed = elapsedOf(t);
      if (!t.running && elapsed <= 0) return result('The timer is not running.');
      return result(`${t.running ? 'The timer is running' : 'The timer is paused'} — ${fmtClockText(elapsed)} counted up${t.subject ? ` (${t.subject})` : ''}.`);
    }
    const remain = t.running && t.endsAt ? Math.max(0, Math.ceil((t.endsAt - Date.now()) / 1000)) : Math.max(0, Number(t.remainingSec) || 0);
    const names = { focus: 'Focus', deep: 'Deep work', break: 'Break', custom: 'Custom' };
    if (!t.running && remain <= 0) return result('The timer is not running.');
    return result(`${t.running ? 'The timer is running' : 'The timer is paused'} — ${fmtClockText(remain)} left on ${names[t.mode] || 'Focus'}${t.mode !== 'break' && t.subject ? ` (${t.subject})` : ''}.`);
  }
  if (/^(?:finish|complete|end|wrap up|stop and log)\s+(?:the\s+|my\s+)?(?:focus\s+|study\s+)?(?:timer|session)\b/i.test(text) || /^(?:finish|complete)\s+(?:focus|deep\s*work)$/i.test(text)) {
    if (t.countUp) {
      const secs = elapsedOf(t);
      if (!t.running && secs <= 0) return result('The timer has not started yet. Say “start count up” to begin.');
      if (secs < 60) return result('Count up for at least 1 minute to log a session.');
      const mins = Math.max(1, Math.round(secs / 60));
      const subject = detectSubject(text, true) || t.subject || 'Biology';
      const mode = t.mode === 'deep' ? 'deep' : 'focus';
      api.perform((s) => { const ft = s.focusTimer; ft.running = false; ft.endsAt = null; ft.sessionStart = null; ft.elapsedSec = 0; ft.remainingSec = 0; });
      const session = { id: uid('s'), date: todayKey(), minutes: mins, subject, mode, completedAt: Date.now() };
      const res = api.perform((s) => { s.studySessions.push(session); }, { active: true, xp: 80, key: `study:${session.id}` });
      return result(`Timer finished. Logged ${mins} minute${mins === 1 ? '' : 's'} of ${subject} study.${xpNote(res)}`, { changed: true });
    }
    const d = durationsOf(t);
    const total = (d[t.mode] || 25) * 60;
    const remain = t.running && t.endsAt ? Math.max(0, Math.ceil((t.endsAt - Date.now()) / 1000)) : Math.max(0, Number(t.remainingSec) || 0);
    if (!t.running && remain >= total) return result('The timer has not started yet. Say “start focus” to begin.');
    const elapsed = clamp(Math.round((total - remain) / 60), 1, 600);
    const isBreak = t.mode === 'break';
    api.perform((s) => { const ft = s.focusTimer; ft.running = false; ft.endsAt = null; ft.sessionStart = null; const mins = durationsOf(ft)[ft.mode] || 25; ft.remainingSec = mins * 60; });
    if (isBreak) return result('Break ended. Ready when you are.', { changed: true });
    const subject = detectSubject(text, true) || t.subject || 'Biology';
    const session = { id: uid('s'), date: todayKey(), minutes: elapsed, subject, mode: t.mode || 'focus', completedAt: Date.now() };
    const res = api.perform((s) => { s.studySessions.push(session); }, { active: true, xp: 80, key: `study:${session.id}` });
    return result(`Timer finished. Logged ${elapsed} minute${elapsed === 1 ? '' : 's'} of ${subject} study.${xpNote(res)}`, { changed: true });
  }
  m = text.match(/^(?:set|change|make|put)\s+(?:my\s+|the\s+)?(?:focus\s+|study\s+)?timer\s+(?:to|for)\s+(.+)$/i)
    || text.match(/^(?:custom|set)\s+(?:focus\s+|study\s+)?timer\s*[:\-]?\s*(?:to|for)?\s*(.+)$/i);
  if (m) {
    let mins = extractMinutes(m[1]);
    if (!mins) mins = extractNumber(m[1]);
    if (!mins || mins < 1 || mins > 600) return result('Choose a timer length between 1 and 600 minutes. For example, “set timer to 40 minutes”.', {});
    mins = Math.round(mins);
    api.perform((s) => {
      const ft = s.focusTimer;
      ft.durations = durationsOf(ft); ft.durations.custom = mins;
      ft.mode = 'custom'; ft.countUp = false; ft.elapsedSec = 0; ft.running = false; ft.endsAt = null; ft.sessionStart = null; ft.remainingSec = mins * 60;
    });
    return result(`Timer set to ${mins} minute${mins === 1 ? '' : 's'}. Say “start focus” when you're ready.`, { changed: true });
  }
  if (/^(?:start|begin|use|switch to|set)\s+(?:a\s+|the\s+)?count[\s-]?up(?:\s+(?:timer|mode|study timer))?\b/i.test(text)) {
    const subject = detectSubject(text, true) || t.subject || 'Biology';
    api.perform((s) => { const ft = s.focusTimer; ft.countUp = true; ft.running = true; ft.endsAt = null; ft.remainingSec = 0; ft.elapsedSec = 0; ft.sessionStart = Date.now(); ft.subject = subject; });
    if (api.getView && api.getView() !== 'study') api.navigate('study');
    return result(`Count up timer started on ${subject}. I'll keep counting until you finish.`, { changed: true });
  }
  if (/^(?:resume|continue|unpause)\b/i.test(text) && (/\btimer\b|\bfocus\b|\bsession\b|^resume$/i.test(text))) {
    if (t.running) return result('The timer is already running.', {});
    if (t.countUp) {
      const elapsed = Math.max(0, Number(t.elapsedSec) || 0);
      api.perform((s) => { s.focusTimer.running = true; s.focusTimer.endsAt = null; s.focusTimer.remainingSec = 0; s.focusTimer.sessionStart = Date.now() - elapsed * 1000; });
      if (api.getView && api.getView() !== 'study') api.navigate('study');
      return result(`Resumed — counting up from ${fmtClockText(elapsed)}.`, { changed: true });
    }
    let remain = Math.max(0, Number(t.remainingSec) || 0);
    if (!remain) remain = (durationsOf(t)[t.mode] || 25) * 60;
    api.perform((s) => { s.focusTimer.running = true; s.focusTimer.endsAt = Date.now() + remain * 1000; s.focusTimer.sessionStart = s.focusTimer.sessionStart || Date.now(); });
    if (api.getView && api.getView() !== 'study') api.navigate('study');
    return result(`Resumed — ${fmtClockText(remain)} left on the timer.`, { changed: true });
  }
  const startVerb = /^(?:start|begin|run|do)\b/i.test(text);
  const timerWords = /\b(?:focus(?:\s+session|\s+timer|\s+block|\s+on)?|timer|deep[\s-]?work(?:\s+session)?|pomodoro|break|study\s+session)\b/i.test(text);
  const startsStudying = /^(?:start|begin)\s+studying\b/i.test(text);
  const startsTimed = /^(?:start|begin)\s+(?:a\s+|an\s+|my\s+)?\d+(?:\.\d+)?\s*(?:minutes?|mins?|hours?|hrs?|h)\b/i.test(text);
  const takeBreak = /^(?:take|have|need|start|begin)\s+(?:a\s+)?(?:short\s+)?break\b/i.test(text);
  if (!(startsStudying || startsTimed || takeBreak || (startVerb && timerWords))) return null;
  const isBreak = /\bbreak\b/i.test(text);
  const isDeep = /\bdeep[\s-]?work\b/i.test(text);
  const saidMinutes = extractMinutes(text);
  const durNext = durationsOf(t);
  if (saidMinutes) {
    const val = clamp(Math.round(saidMinutes), 1, 600);
    if (isBreak) durNext.break = val; else if (isDeep) durNext.deep = val; else durNext.custom = val;
  }
  const mode = isBreak ? 'break' : isDeep ? 'deep' : (saidMinutes ? 'custom' : 'focus');
  const mins = mode === 'break' ? durNext.break : mode === 'deep' ? durNext.deep : mode === 'custom' ? durNext.custom : durNext.focus;
  const subjectNow = detectSubject(text, true) || t.subject || 'Biology';
  api.perform((s) => {
    const ft = s.focusTimer;
    ft.durations = durNext; ft.mode = mode; ft.subject = subjectNow; ft.countUp = false; ft.elapsedSec = 0;
    ft.running = true; ft.endsAt = Date.now() + mins * 60 * 1000; ft.sessionStart = Date.now(); ft.remainingSec = mins * 60;
  });
  if (api.getView && api.getView() !== 'study') api.navigate('study');
  if (isBreak) return result(`Break timer started: ${mins} minute${mins === 1 ? '' : 's'}. Breathe, stretch, look away.`, { changed: true });
  return result(`${isDeep ? 'Deep work' : 'Focus'} timer started: ${mins} minute${mins === 1 ? '' : 's'} on ${subjectNow}. I'll let you know when it's done.`, { changed: true });
}

/* ============================================================
   PENDING FOLLOW-UP ANSWERS
   ============================================================ */
function handlePending(text, pending, state, api) {
  const lower = text.toLowerCase().trim();
  if (/^(?:cancel|never\s?mind|forget it|stop|no thanks?|nothing)\b/i.test(lower) && text.split(/\s+/).length <= 4) {
    return result('Okay, cancelled.', {});
  }
  // An earlier request we could not classify waits for a type: task, event, note, expense, goal, habit, book or journal.
  if (pending.kind === 'route') {
    const intent = routeIntent(text);
    if (!intent) return null;
    const original = pending.text || '';
    if (intent === 'task') {
      const res = addTaskFromText(original, state, api);
      return res || result('What should the task say?', { pending: { kind: 'task' } });
    }
    if (intent === 'event') {
      const res = addEventFromText(original, state, api);
      return res || result('What should I call the event?', { pending: { kind: 'event' } });
    }
    if (intent === 'note') {
      const res = saveNoteFromContent(original, state, api);
      return res || result('What should the note say?', { pending: { kind: 'note' } });
    }
    if (intent === 'journal') return writeJournal({ text: original }, state, api) || result('What would you like to write in your journal?', { pending: { kind: 'journal' } });
    if (intent === 'goal') return startGoalFromText(original, state, api);
    if (intent === 'habit') {
      const res = createHabitFromText(original, state, api);
      return res || result('What habit should I add?', { pending: { kind: 'habit_name' } });
    }
    if (intent === 'book') return addOrStartBook(original, {}, state, api) || result('What is the book title?');
    if (intent === 'expense') {
      const day = extractExpenseDay(original);
      const p = parseAmountAndTitle(day.text);
      const amount = p.amount || null;
      const title = p.title || '';
      const category = p.category || null;
      const date = day.date || null;
      if (!amount && !title) return result('How much was it, and what was it for? For example: “12 on lunch”.', { pending: { kind: 'expense', amount: null, title: '', category, date } });
      if (!amount) return result('How much did it cost? Tell me a number, like 12 or 12.50.', { pending: { kind: 'expense', amount: null, title, category, date } });
      if (!title) return result('What was it for? For example, lunch or groceries.', { pending: { kind: 'expense', amount, title: '', category, date } });
      return createExpense(amount, title, state, api, category, date);
    }
    return null;
  }
  const freeKinds = new Set(['task', 'event', 'journal', 'note', 'habit_name', 'note_append', 'card_front', 'card_back']);
  // A clear new command replaces the pending question instead of answering it.
  // Free-text answers (a task title, card text, note text) only give way to strong commands.
  const newCommand = /^(?:log|add|record|spent|paid|schedule|mark|open|what|how|show|start|stop|set|change|update|delete|remove|clear|rename|move|reschedule|postpone|push|delay|snooze|complete|finish|tick|uncheck|review|quiz|export|import|pause|resume|reset|cancel|call me|my mood|write|note that|remember|help|undo)\b/i;
  const strongCommand = /^(?:delete|remove|clear|rename|move|reschedule|postpone|push|delay|snooze|complete|finish|review|quiz|export|import|uncheck|tick|undo|log|record|spent|paid|schedule|start|stop|switch|change|update|call me|my mood|add\s+(?:a\s+|an\s+|new\s+|some\s+)?(?:task|to-?do|todo|event|expense|goal|habit|note|book|card|flashcard|deck)|create\s+(?:a\s+|an\s+)?(?:deck|goal|habit|note))\b/i;
  if ((freeKinds.has(pending.kind) ? strongCommand : newCommand).test(text)) return null;
  switch (pending.kind) {
    case 'task': {
      const res = addTaskFromText(text, state, api);
      return res || result("I didn't catch a task title. What should I add?", { pending });
    }
    case 'event': {
      const res = addEventFromText(text, state, api);
      return res || result("I didn't catch an event name. What should I call it?", { pending });
    }
    case 'study': {
      const mins = extractMinutes(text) || (/^\s*\d+(?:\.\d+)?\s*$/.test(text) ? Number(text) : null);
      if (!mins) return null;
      const subject = detectSubject(text) || pending.subject || null;
      return logStudySession(mins, subject, state, api);
    }
    case 'workout': {
      const minutes = extractMinutes(text) || pending.minutes || null;
      let name = cleanPunct(stripDuration(text).replace(/^(?:i\s+)?(?:did|do|finished|completed)\s+(?:a\s+|an\s+|my\s+)?/i, '').replace(/\bworkout\b/gi, ' '));
      if (/^(?:a|an|my|the|session|workout|gym)$/i.test(name)) name = '';
      if (!name) return result("What workout did you do? For example, “push day” or “yoga”.", { pending: { kind: 'workout', minutes } });
      name = name.split(/\s+/).map((w, i) => (i === 0 ? cap(w) : w)).join(' ').slice(0, 60);
      return createWorkout(name, minutes, state, api);
    }
    case 'expense': {
      const day = extractExpenseDay(text);
      const parsed = parseAmountAndTitle(day.text);
      const amount = parsed.amount || pending.amount || null;
      const title = parsed.title || pending.title || '';
      const category = parsed.category || pending.category || null;
      const date = day.date || pending.date || null;
      if (!amount && !title) return result('How much was it, and what was it for? For example: “12 on lunch”.', { pending: { ...pending, category, date } });
      if (!amount) return result('How much did it cost? Tell me a number, like 12 or 12.50.', { pending: { kind: 'expense', amount: null, title, category, date } });
      if (!title) return result('What was it for? For example, lunch or groceries.', { pending: { kind: 'expense', amount, title: '', category, date } });
      return createExpense(amount, title, state, api, category, date);
    }
    case 'journal': {
      const res = writeJournal({ text }, state, api);
      return res || null;
    }
    case 'note': {
      const res = saveNoteFromContent(text, state, api);
      return res || result('What should the note say?', { pending });
    }
    case 'habit_name': {
      const res = createHabitFromText(text, state, api);
      return res || result('What habit should I add?', { pending });
    }
    case 'note_append': {
      const note = (state.notes || []).find((n) => n.id === pending.noteId);
      if (!note) return result('I could not find that note any more.', {});
      const add = String(text || '').trim();
      if (!add) return result(`What should I add to “${note.title}”?`, { pending });
      api.perform((s) => { const n = s.notes.find((x) => x.id === note.id); if (n) { n.body = n.body ? `${n.body}\n${add}` : add; n.updatedAt = Date.now(); } });
      return result(`Added that to “${note.title}”.`, { changed: true });
    }
    case 'card_front': {
      const deck = (state.decks || []).find((d) => d.id === pending.deckId);
      if (!deck) return result('I could not find that deck any more.', {});
      const front = cleanPunct(text).slice(0, 300);
      if (!front) return result('What should the front of the card say?', { pending });
      return result('Got the front. What should the back say?', { pending: { kind: 'card_back', deckId: deck.id, front } });
    }
    case 'card_back': {
      const deck = (state.decks || []).find((d) => d.id === pending.deckId);
      if (!deck) return result('I could not find that deck any more.', {});
      const back = cleanPunct(text).slice(0, 600);
      if (!back) return result('What should the back of the card say?', { pending });
      const card = { id: uid('c'), front: pending.front, back, box: 0, due: 0, reps: 0, lapses: 0 };
      api.perform((s) => { const d = s.decks.find((x) => x.id === deck.id); if (d) { d.cards = d.cards || []; d.cards.push(card); } });
      return result(`Added a card to “${deck.name}”: “${pending.front}”.`, { changed: true });
    }
    case 'deck_name': {
      const res = createDeck(text, state, api);
      return res || result('What should the deck be called?', { pending });
    }
    case 'budget': {
      const n = extractNumber(text);
      if (n == null || n < 0 || n > 10000000) return result('What monthly budget would you like? For example, 1200.', { pending });
      return setMonthlyBudget(n, state, api);
    }
    case 'goal_title': {
      return startGoalFromText(text, state, api);
    }
    case 'goal_target': {
      const num = extractNumber(text);
      if (!num || num <= 0) return result(`What number would feel like success for “${pending.title}”?`, { pending });
      const unit = pending.unit || (() => {
        const m = text.match(/\d+(?:\.\d+)?\s+([A-Za-z]+)/);
        return m ? unitFromTitle(text, m) : '';
      })();
      return createGoalFromParts({ title: pending.title, target: num, unit, due: pending.due || null }, state, api);
    }
    case 'goal_progress': {
      const goal = (state.goals || []).find((g) => g.id === pending.goalId);
      if (!goal) return result('I could not find that goal any more.', {});
      const num = extractNumber(text);
      if (!num || num <= 0) return result(`How much progress should I add to “${goal.title}”?`, { pending });
      return applyGoalProgress(goal, num, state, api);
    }
    default: return null;
  }
}

/* ============================================================
   READ-ONLY QUESTIONS
   ============================================================ */
function openTasksSorted(state) {
  return (state.tasks || []).filter((t) => !t.done).sort((a, b) => {
    const ad = a.due || '9999', bd = b.due || '9999';
    if (ad !== bd) return ad.localeCompare(bd);
    return (a.time || '99').localeCompare(b.time || '99');
  });
}

function queryTasks(state) {
  const open = openTasksSorted(state);
  if (!open.length) return result('You are all clear — no open to-dos. Enjoy the open space.');
  const today = todayKey();
  const lines = open.slice(0, 6).map((t) => {
    const meta = (TASK_CATEGORIES[t.category] || { label: 'Personal' }).label;
    const due = t.due ? (t.due < today ? 'overdue' : relativeDay(t.due)) : '';
    const time = t.time ? timeLabel(t.time) : '';
    const when = due && time ? `${due} at ${time}` : (due || time);
    const prio = t.priority === 'high' ? ' · high priority' : '';
    return `• ${t.title}${when ? ` — ${when}` : ''} · ${meta}${prio}`;
  }).join('\n');
  return result(`You have ${open.length} open to-do${open.length === 1 ? '' : 's'}:\n${lines}${open.length > 6 ? `\n…and ${open.length - 6} more.` : ''}`);
}

function querySchedule(state, dayWord) {
  const offset = dayWord === 'tomorrow' ? 1 : dayWord === 'yesterday' ? -1 : 0;
  const key = dateKey(addDays(new Date(), offset));
  const label = offset === 1 ? 'tomorrow' : offset === -1 ? 'yesterday' : 'today';
  const events = (state.events || []).filter((e) => e.date === key);
  const tasks = (state.tasks || []).filter((t) => t.due === key);
  const rows = [
    ...events.map((e) => ({ time: e.start || '', text: `${e.start ? timeLabel(e.start) : 'All day'} — ${e.title}` })),
    ...tasks.map((t) => ({ time: t.time || '', text: `${t.time ? timeLabel(t.time) : 'Anytime'} — ${t.title} (to-do${t.done ? ', done' : ''})` }))
  ].sort((a, b) => (a.time || '99:99').localeCompare(b.time || '99:99'));
  if (!rows.length) return result(`Nothing on your schedule ${label}. A little room to breathe.`);
  return result(`Here is your schedule for ${label}:\n${rows.map((r) => `• ${r.text}`).join('\n')}`);
}

function queryStudy(state) {
  const sessions = state.studySessions || [];
  const weekMin = weekStudyMinutes(sessions, new Date());
  const goalMin = state.profile?.weeklyStudyGoal || 300;
  const todayMin = studyMinutesOn(sessions, todayKey());
  const h = Math.floor(weekMin / 60), m = weekMin % 60;
  const gh = Math.floor(goalMin / 60), gm = goalMin % 60;
  return result(`You have studied ${h ? `${h}h ` : ''}${m}m this week (goal: ${gh}h${gm ? ` ${gm}m` : ''}). Today: ${todayMin} min.`);
}

function queryWater(state) {
  const count = Number(state.wellness?.water?.[todayKey()]) || 0;
  return result(`You have had ${count} of 8 glasses of water today.${count >= 8 ? ' Beautifully hydrated.' : ''}`);
}

function querySleep(state) {
  const hours = Number(state.wellness?.sleep?.[todayKey()] ?? 0);
  if (!hours) return result('No sleep logged for last night yet. Say “I slept 7.5 hours” to log it.');
  return result(`You logged ${fmtNum(hours, 1)} hour${hours === 1 ? '' : 's'} of sleep last night.`);
}

function queryLevel(state) {
  const level = getLevelInfo(state.xp);
  const streak = computeStreak(state);
  return result(`You are Level ${level.number} · ${level.name} with ${fmtNum(state.xp)} XP and a ${streak}-day streak.${level.next ? ` ${fmtNum(level.toNext)} XP to ${level.next.name}.` : ' You are in full bloom.'}`);
}

function queryMoney(state) {
  const currency = state.profile?.currency || 'USD';
  const list = monthExpenses(state.expenses || [], monthKey(new Date()));
  const spent = list.reduce((n, e) => n + (Number(e.amount) || 0), 0);
  const budget = Number(state.profile?.monthlyBudget) || 0;
  if (!budget) return result(`This month you have spent ${fmtMoney(spent, currency, 2)}. No monthly budget is set yet.`);
  const remaining = budget - spent;
  return result(`This month you have spent ${fmtMoney(spent, currency, 2)} of your ${fmtMoney(budget, currency, 0)} budget. ${remaining >= 0 ? `${fmtMoney(remaining, currency, 2)} left to spend.` : `You are over budget by ${fmtMoney(Math.abs(remaining), currency, 2)}.`}`);
}

function queryHabits(state) {
  const habits = state.habits || [];
  if (!habits.length) return result('You do not have any habits yet. Add one on the Habits page.');
  const today = todayKey();
  const done = habits.filter((h) => habitDone(h, today));
  const openH = habits.filter((h) => !habitDone(h, today));
  const lines = [`Habits today: ${done.length} of ${habits.length} done.`];
  if (done.length) lines.push(`Done: ${done.map((h) => h.name).join(', ')}.`);
  if (openH.length) lines.push(`Still open: ${openH.map((h) => h.name).join(', ')}.`);
  return result(lines.join('\n'));
}

function queryCards(state) {
  const decks = state.decks || [];
  if (!decks.length) return result('You do not have any flashcard decks yet.');
  const rows = decks.map((d) => ({ name: d.name, due: dueFlashcards(d).length, total: (d.cards || []).length }));
  const totalDue = rows.reduce((n, r) => n + r.due, 0);
  return result(`You have ${totalDue} flashcard${totalDue === 1 ? '' : 's'} due to review.\n${rows.map((r) => `• ${r.name} — ${r.due} due of ${r.total}`).join('\n')}`);
}

function queryReading(state) {
  const reading = readingBooks(state);
  if (!reading.length) return result('You do not have a book in progress. Say “start reading <title>” to begin one.');
  const lines = reading.map((b) => {
    const total = Math.max(1, Number(b.totalPages) || 1);
    const cur = Math.min(total, Number(b.currentPage) || 0);
    return `• ${b.title}${b.author ? ` by ${b.author}` : ''} — page ${cur} of ${total} (${pct(cur, total)}%)`;
  }).join('\n');
  return result(`You are reading ${reading.length} book${reading.length === 1 ? '' : 's'}:\n${lines}`);
}

function queryGoals(state) {
  const goals = state.goals || [];
  if (!goals.length) return result('You have no goals yet. Say “add a goal read 12 books” to set one.');
  const lines = goals.map((g) => `• ${g.title} — ${fmtNum(Number(g.current) || 0, 1)} of ${fmtNum(Number(g.target) || 0, 1)}${g.unit ? ` ${g.unit}` : ''} (${pct(Number(g.current) || 0, Number(g.target) || 1)}%)${g.completed ? ' · done' : ''}`).join('\n');
  return result(`Your goals:\n${lines}`);
}

function queryGym(state) {
  const ww = weekWorkouts(state.workouts || [], new Date());
  const goal = state.profile?.weeklyGymGoal || 4;
  return result(`You have logged ${ww.length} of ${goal} workouts this week.`);
}

function greetingReply(state) {
  const name = String(state.profile?.name || '').trim();
  const today = todayKey();
  const openToday = (state.tasks || []).filter((t) => !t.done && t.due === today).length;
  const events = (state.events || []).filter((e) => e.date === today).length;
  const bits = [];
  if (events) bits.push(`${events} event${events === 1 ? '' : 's'}`);
  if (openToday) bits.push(`${openToday} to-do${openToday === 1 ? '' : 's'} due today`);
  const summary = bits.length ? `Today you have ${bits.join(' and ')}.` : 'Your day is open.';
  return `${name ? `At your service, ${name}.` : 'At your service.'} ${summary} Tell me what to add or log, or ask for a summary.`;
}

const HELP_TEXT = [
  'I can add, change, log, start, open and delete things in Meadow for you. Try:',
  '• “add task study biology tomorrow at 5pm” or “add tasks buy milk, call mom, study math”',
  '• “remind me to call the dentist tomorrow at 10am” or “move that to Friday at noon”',
  '• “schedule lunch with Sam on Friday from 12 to 1pm”',
  '• “log 30 minutes of biology study” or “I studied math for 1 hour”',
  '• “I drank 2 glasses of water” or “I slept 7.5 hours”',
  '• “log workout push day 45 minutes with bench press 4x8 50kg” or “I did yoga for 30 minutes”',
  '• “add bench press 3x8 60kg to my workout” or “set last workout duration to 40 minutes”'
  , '• “set last workout type to Strength”, “set date of last workout to yesterday”, “set reps of Bench Press in my last workout to 10”',
  '• “spent $12 on lunch yesterday” or “log expense groceries 40 category groceries” or “change category of … expense to eating”',
  '• “add bill Rent $900 due day 1” or “add subscription Netflix 15.99 due day 5 category fun”',
  '• “what bills do I have?”, “when is bill Phone plan due?”, “mark bill Phone plan paid”, “mark bill … as unpaid”',
  '• “set amount of bill Phone plan to 40”, “set due day of bill Phone plan to 12”, “set category of bill … to wellness”, “add note to bill …: …”, “rename bill … to …”, “delete bill …”',
  '• “add task Call Grandma to my big 3”, “remove Call Grandma from my big 3”, “clear my big 3”, “what’s my big 3?”',
  '• “make Call Grandma repeat every week”, “set repeat on Call Grandma to every month”, “stop Call Grandma from repeating”',
  '• “write in my journal: today felt calm” or “my mood is good” or “my energy is high”',
  '• “I am grateful for morning coffee” or “read my journal”',
  '• “add a note called Books to read: Dune” or “add milk to my note grocery list”',
  '• “add a habit called stretch before bed every day” or “I did my 10-minute walk yesterday” or “set target of habit Morning stretch to 5 days a week”',
  '• “add a goal walk 30 miles this month” or “add 2 workouts to my gym goal” or “complete goal read 12 books”',
  '• “read 20 pages of The Overstory” or “start reading Dune” or “set pages of Dune to 450”',
  '• “open the book Plant Bio” or “open up the book The Overstory” opens a book (reader for PDFs, or its details)',
  '• “start a 25 minute focus timer on math” or “switch to deep work” or “set timer subject to chemistry”',
  '• “create a deck called Biology” or “add a card to Biology: What is ATP? | Energy currency” or “review Biology”',
  '• “mark call grandma as done” or “reopen call grandma” or “set task call grandma priority high”',
  '• “move task call grandma to Friday” or “rename note Gift ideas to Presents” or “delete last expense”',
  '• “rename task …”, “rename event …”, “rename habit …”, “rename goal …”, “rename book …”, “rename card …”, “read note Gift ideas”, “delete last note” or “delete last study session”',
  '• “set theme to midnight”, “set accent to sage”, “set budget to 1500”, “set weekly gym goal to 4”',
  '• “what’s on today?”, “what’s my week?”, “what are my tasks?”, “what’s overdue?”, “how much did I spend on food?”',
  '• “export my data”, “start weekly reset”, “open my calendar” or “open settings”',
  'Today page and Jarvis voice:',
  '• “hide the score widget”, “show the mood widget”, “show all today widgets”, “what widgets are on today?”, “customize today”',
  '• “switch the animation”, “set today’s art to aurora”, “what illustration is on today?”',
  '• “set volume to 70”, “volume up”, “quieter”, “change your voice”, “use a British voice” — or use the voice and volume bar at the top of this chat',
  'Web page (your saved sites open in a new tab):',
  '• “open web”, “open Schoology”, “open Google Drive”, “open schoology.com”',
  '• “add website Schoology at schoology.com”, “add site notion.so as Notion in study”, “list my websites”, “what study sites do I have?”',
  '• “pin website Google Drive”, “unpin website Google Drive”, “remove website Schoology”',
  '• “rename website Notion to Notes”, “set website Notion address to notion.so/notes”, “set category of website Notion to fun”, “add note to website Schoology: grades live here”, “clear the note on website Schoology”',
  'USABO Biology course (the course inside Study):',
  '• “open my biology course”, “continue my biology course”, “start my next biology lesson”, “start my biology review”',
  '• “start the lesson Cell Theory”, “start the unit 2 biology checkpoint”, “open the biology guidebook”, “open unit 3 guidebook”',
  '• “read the biology guidebook for Cell Cycle, Mitosis & Meiosis”, “open biology notes on DNA Structure & Replication”, “jump ahead to unit 5 in biology”',
  '• “how is my biology course going?”, “what’s my next biology lesson?”, “what unit am I on in biology?”, “what lessons are in biology unit 3?”',
  '• “what’s my biology streak?”, “how much biology XP do I have?”, “how many biology questions are due for review?”, “how many days until the USABO exam?”',
  '• “start a biology mock exam”, “start my daily biology mix”, “practise my biology weak spots”, “start a biology drill on genetics”, “open my biology practice hub”',
  '• “what are my biology daily quests?”, “claim my biology quests”, “set my biology daily goal to 50 XP”, “turn biology sounds off”, “help with course” lists them all',
  'Pages and views:',
  '• “open insights”, “open focus room”, “start full-screen timer”, “switch to break mode”, “open the book The Overstory”',
  'Music room and YouTube (music keeps playing while you use other tabs):',
  '• “open music”, “play https://www.youtube.com/watch?v=…”, “play YouTube <playlist or video link>”',
  '• “play music”, “pause music”, “resume music”, “next song”, “previous song”, “stop music”, “play the demo mix”, “stop the demo”',
  '• “set music volume to 40”, “turn music up”, “turn music down”, “mute music”, “unmute music”, “what is playing?”',
  'AI answers and actions (on by default with free, no-key AI; change it in Settings → Jarvis AI):',
  '• Just ask me anything — “why is the sky blue?”, “explain photosynthesis simply”, “make me a 3-step study plan” — or start with “ask ai …”',
  '• With AI on, I act on requests in your own words: I send each request to AI first, the AI picks a Jarvis command, and I run it safely here. It can manage every planner area and return up to five commands at once. Try “could you pull up the book Plant Bio for me?” or “ask ai to add bill Rent $900 due day 1 and mark it paid”. Say “undo” to reverse a change',
  '• The AI can edit to-dos, Big 3, repeat rules, events, habits, wellness, journal, study, timer, flashcards, gym, expenses, budgets, bills, notes, goals, books, websites, widgets, theme and settings, control the Music room (play a YouTube link, pause, skip, stop, volume, mute and the demo mix), and run the USABO Biology course (open it, continue, start a lesson, review, checkpoint, guidebook, notes, daily mix, weak spots, drills, mock exam, practice hub, daily quests, daily goal and sounds). It cannot wipe all planner data, restore or import a backup, change AI settings, sign in or sync — do those in Settings',
  '• Free AI needs no key and tries several free services in turn, so it answers much more often than once a minute. You can also add your own free Google Gemini, Groq or OpenRouter key in Settings → Jarvis AI, or turn AI off',
  '• With AI on, every request (including planner commands) goes to the AI service; undo, repeat, voice/volume controls, help and basic fallback commands stay local. If AI is off or busy, basic planner commands still run locally. “help with ai” shows examples',
  'More commands:',
  '• “brief me”, “what should I do next?”, “wrap up my day”, “how busy is my week?”, “how many days until Friday?”',
  '• “postpone all tasks due today to tomorrow”, “what have I finished this week?”, “what have I finished today?”, “how many tasks are due tomorrow?”',
  '• “what’s my most important task?”, “how many days until the weekend?”, “what’s the date on Friday?”, “what’s the date tomorrow?”',
  '• “raise priority of Call Grandma”, “duplicate task …”, “complete all tasks due today”, “focus on task …”',
  '• “set duration of Lunch with Sam to 90 minutes”, “duplicate event …”, “what do I have on Friday?”',
  '• “complete all my habits”, “what’s my streak for Morning stretch?”, “I slept from 11pm to 7am”, “log a breathing session”',
  '• “how much biology have I studied this week?”, “what are my personal records?”, “add 5 minutes to my timer”',
  '• “how much did I spend today?”, “where did my money go?”, “increase my budget by 100”, “search my notes for …”, “duplicate note …”',
  '• “quiz me”, “what page am I on in …?”, “set why for goal … to …”, “help with money”, “export my calendar”',
  'You can type, or tap the glowing logo to talk straight away. Tap “Jarvis” to open this chat. Say “undo” to reverse the last thing I did. You can also say “say that again”, “be quiet”, “start talking”, “what’s your volume?”, “reset your voice” or “clear chat”. Say things your own way — I will work to understand.'
].join('\n');

const GOAL_CATEGORY_WORDS = {
  gym: 'gym', workout: 'gym', workouts: 'gym', fitness: 'gym', exercise: 'gym',
  study: 'study', studying: 'study', school: 'study', learning: 'study',
  books: 'books', book: 'books', reading: 'books', read: 'books',
  money: 'money', save: 'money', savings: 'money', finance: 'money', budget: 'money'
};
function findGoal(query, state) {
  const list = state.goals || [];
  const q = cleanPunct(stripQuotes(query)).replace(/\s+goal$/i, '');
  if (!q) return null;
  const direct = matchItemStrict(list, q, (g) => g.title, 0.5);
  if (direct) return direct;
  const word = q.toLowerCase();
  const cat = GOAL_CATEGORY_WORDS[word] || (list.some((g) => String(g.category || '').toLowerCase() === word) ? word : null);
  if (!cat) return null;
  const matches = list.filter((g) => String(g.category || '').toLowerCase() === cat);
  return matches.length === 1 ? matches[0] : null;
}

  const VIEW_TARGETS = {
  today: 'today', home: 'today', dashboard: 'today', insights: 'insights', calendar: 'calendar', schedule: 'calendar',
  'to-do': 'todos', 'to-dos': 'todos', 'to dos': 'todos', todo: 'todos', todos: 'todos', task: 'todos', tasks: 'todos',
  goal: 'goals', goals: 'goals', habit: 'habits', habits: 'habits', wellness: 'habits', 'habits & wellness': 'habits', 'habits and wellness': 'habits', 'habits wellness': 'habits',
  gym: 'gym', workout: 'gym', workouts: 'gym', study: 'study', focus: 'study',
  'focus-room': 'focus-room', 'focus room': 'focus-room', focusroom: 'focus-room', 'full screen': 'focus-room', 'full-screen': 'focus-room',
  'full screen timer': 'focus-room', 'full-screen timer': 'focus-room', 'fullscreen timer': 'focus-room', 'full screen study timer': 'focus-room',
  'full screen focus': 'focus-room', 'full-screen focus': 'focus-room', 'full-screen focus room': 'focus-room', 'focus room timer': 'focus-room',
  journal: 'journal', books: 'books', reading: 'books', music: 'music', 'music room': 'music', spotify: 'music', songs: 'music', playlists: 'music', money: 'money', budget: 'money', expenses: 'money',
  notes: 'notes', web: 'web', website: 'web', websites: 'web', 'web page': 'web', 'web pages': 'web', 'web links': 'web', links: 'web', bookmarks: 'web', sites: 'web',
  settings: 'settings', trophies: 'trophies', garden: 'trophies'
};
const VIEW_LABELS = { today: 'Today', insights: 'Insights', calendar: 'Calendar', todos: 'To-dos', goals: 'Goals', habits: 'Habits & wellness', gym: 'Gym', study: 'Study', 'focus-room': 'the full-screen focus room', journal: 'Journal', books: 'Books', music: 'Music', money: 'Money', notes: 'Notes', web: 'Web', settings: 'Settings' };

function viewForTarget(target) {
  const key = String(target || '').toLowerCase().replace(/^(?:the|my|a)\s+/, '').replace(/\s+(?:page|view|section|tab)$/, '').trim();
  return VIEW_TARGETS[key] || null;
}

/* ============================================================
   MORE READ-ONLY QUESTIONS
   ============================================================ */
function queryOverdue(state) {
  const today = todayKey();
  const list = (state.tasks || []).filter((t) => !t.done && t.due && t.due < today).sort((a, b) => String(a.due).localeCompare(String(b.due)));
  if (!list.length) return result('Nothing is overdue. You are all caught up.');
  const lines = list.slice(0, 8).map((t) => `• ${t.title} — due ${relativeDay(t.due)}${t.time ? ` at ${timeLabel(t.time)}` : ''}`).join('\n');
  return result(`You have ${list.length} overdue to-do${list.length === 1 ? '' : 's'}:\n${lines}${list.length > 8 ? `\n…and ${list.length - 8} more.` : ''}`);
}

function queryCompletedTasks(state) {
  const today = todayKey();
  const done = (state.tasks || []).filter((t) => t.done);
  const dayStart = new Date(); dayStart.setHours(0, 0, 0, 0);
  const todays = done.filter((t) => (t.completedAt && t.completedAt >= dayStart.getTime()) || (!t.completedAt && t.due === today));
  const list = todays.length ? todays : done;
  if (!list.length) return result('You have not checked off any to-dos yet.');
  const label = todays.length ? 'today' : 'in total';
  const lines = list.slice(0, 8).map((t) => `• ${t.title}`).join('\n');
  return result(`You finished ${list.length} to-do${list.length === 1 ? '' : 's'} ${label}:\n${lines}${list.length > 8 ? `\n…and ${list.length - 8} more.` : ''}`);
}

function queryWeek(state) {
  const keys = Array.from({ length: 7 }, (_, i) => dateKey(addDays(new Date(), i)));
  const set = new Set(keys);
  const events = (state.events || []).filter((e) => set.has(e.date));
  const tasks = (state.tasks || []).filter((t) => !t.done && t.due && set.has(t.due));
  if (!events.length && !tasks.length) return result('Your next seven days are clear. A little room to breathe.');
  const lines = keys.map((k) => {
    const evs = events.filter((e) => e.date === k);
    const tks = tasks.filter((t) => t.due === k);
    if (!evs.length && !tks.length) return null;
    const bits = [];
    if (evs.length) bits.push(`${evs.length} event${evs.length === 1 ? '' : 's'}`);
    if (tks.length) bits.push(`${tks.length} to-do${tks.length === 1 ? '' : 's'}`);
    const names = [...evs.slice(0, 2).map((e) => e.title), ...tks.slice(0, 2).map((t) => t.title)];
    return `• ${relativeDay(k)}: ${bits.join(', ')} — ${names.join(', ')}${evs.length + tks.length > names.length ? ', …' : ''}`;
  }).filter(Boolean).join('\n');
  return result(`Here is your week ahead:\n${lines}`);
}

function queryNextEvent(state) {
  const today = todayKey();
  const nowMin = new Date().getHours() * 60 + new Date().getMinutes();
  const upcoming = (state.events || [])
    .filter((e) => (e.date || '') >= today)
    .sort((a, b) => String(a.date).localeCompare(String(b.date)) || String(a.start || '00:00').localeCompare(String(b.start || '00:00')))
    .filter((e) => e.date > today || !e.start || timeToMinutes(e.start) >= nowMin);
  if (!upcoming.length) return result('You have no upcoming events in your calendar.');
  const e = upcoming[0];
  return result(`Your next event is “${e.title}” — ${relativeDay(e.date)}${e.start ? ` at ${timeLabel(e.start)}` : ' · all day'}${e.location ? ` · ${e.location}` : ''}.`);
}

function queryLastWorkout(state) {
  const w = latestWorkout(state.workouts);
  if (!w) return result('You have no workouts logged yet.');
  const names = (w.exercises || []).map((x) => x.name).filter(Boolean);
  const exText = names.length ? ` Exercises: ${names.slice(0, 4).join(', ')}${names.length > 4 ? ', and more' : ''}.` : '';
  return result(`Your last workout was “${w.name}” — ${relativeDay(w.date)}${w.durationMin ? `, ${w.durationMin} minutes` : ''} (${w.type}).${exText}`);
}

function queryJournal(state) {
  const today = todayKey();
  const entry = (state.journal || []).find((j) => j.date === today) || [...(state.journal || [])].sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')))[0];
  if (!entry) return result('You have not written a journal page yet. Say “write in my journal: today felt calm” to start one.');
  const bits = [`Journal for ${relativeDay(entry.date)}`];
  if (entry.mood) bits.push(`mood: ${moodMeta(entry.mood).label}`);
  if (entry.energy) bits.push(`energy: ${entry.energy} of 5`);
  let out = `${bits.join(' · ')}.`;
  if (entry.text) out += `\n“${entry.text.length > 400 ? `${entry.text.slice(0, 400)}…` : entry.text}”`;
  if (entry.gratitude) out += `\nGrateful for: ${entry.gratitude}`;
  return result(out);
}

function queryNotes(state) {
  const notes = [...(state.notes || [])].sort((a, b) => (Number(b.pinned) || 0) - (Number(a.pinned) || 0) || (Number(b.updatedAt) || 0) - (Number(a.updatedAt) || 0));
  if (!notes.length) return result('You have no notes yet. Say “add a note called Gift ideas: mom gloves” to make one.');
  const lines = notes.slice(0, 8).map((n) => `• ${n.title || 'Untitled'}${n.pinned ? ' (pinned)' : ''}`).join('\n');
  return result(`You have ${notes.length} note${notes.length === 1 ? '' : 's'}:\n${lines}${notes.length > 8 ? `\n…and ${notes.length - 8} more.` : ''}`);
}

function queryTrophies(state) {
  const have = new Set(unlockedTrophies(state));
  const list = TROPHIES.filter((t) => have.has(t.id));
  const next = TROPHIES.find((t) => !have.has(t.id));
  if (!list.length) return result(`You have no trophies yet.${next ? ` A good first one: “${next.title}” — ${next.desc.toLowerCase().replace(/\.$/, '')}.` : ''}`);
  return result(`You have ${list.length} of ${TROPHIES.length} trophies: ${list.slice(0, 8).map((t) => t.title).join(', ')}${list.length > 8 ? `, and ${list.length - 8} more` : ''}.${next ? ` Next up: “${next.title}” — ${next.desc.toLowerCase().replace(/\.$/, '')}.` : ' Every trophy is yours!'}`);
}

function querySettings(state) {
  const p = state.profile || {};
  const cur = p.currency || 'USD';
  const artOpt = HERO_ART_OPTIONS.find((o) => o.id === p.heroArt) || HERO_ART_OPTIONS[0];
  const hiddenSet = new Set(Array.isArray(p.todayHidden) ? p.todayHidden : []);
  const shownCount = TODAY_WIDGET_IDS.filter((id) => !hiddenSet.has(id)).length;
  return result(`Your rhythms: ${p.weeklyGymGoal ?? 4} workouts a week, ${p.weeklyStudyGoal ?? 300} study minutes a week, a monthly budget of ${fmtMoney(p.monthlyBudget ?? 0, cur, 0)}, and a reading goal of ${p.booksGoal ?? 12} books this year. Currency: ${cur}. Weight unit: ${p.weightUnit || 'kg'}. Today: ${artOpt.name} illustration, ${shownCount} of ${TODAY_WIDGETS.length} widgets showing.`);
}

function queryAllBooks(state) {
  const books = state.books || [];
  if (!books.length) return result('Your bookshelf is empty. Say “start reading Dune” to add a book.');
  const groups = { reading: [], want: [], finished: [] };
  for (const b of books) {
    if (b.status === 'reading') groups.reading.push(b);
    else if (b.status === 'finished') groups.finished.push(b);
    else groups.want.push(b);
  }
  const lines = [];
  if (groups.reading.length) lines.push(`Reading: ${groups.reading.map((b) => b.title).join(', ')}.`);
  if (groups.want.length) lines.push(`Want to read: ${groups.want.map((b) => b.title).join(', ')}.`);
  if (groups.finished.length) lines.push(`Finished: ${groups.finished.map((b) => b.title).join(', ')}.`);
  return result(`Your shelf has ${books.length} book${books.length === 1 ? '' : 's'}.\n${lines.join('\n')}`);
}

function querySpendingOn(query, state) {
  const month = monthKey(new Date());
  const currency = state.profile?.currency || 'USD';
  const cat = categoryFromText(query);
  const list = monthExpenses(state.expenses || [], month).filter((e) => (cat ? e.category === cat : matchScore(query, e.title) >= 0.5));
  const label = cat ? (EXPENSE_CATEGORIES[cat] || { label: query }).label : cap(cleanPunct(query));
  if (!list.length) return result(`I could not find any spending on ${label.toLowerCase()} this month.`);
  const total = list.reduce((n, e) => n + (Number(e.amount) || 0), 0);
  return result(`This month you spent ${fmtMoney(total, currency, 2)} on ${label.toLowerCase()} (${list.length} expense${list.length === 1 ? '' : 's'}).`);
}

/* ============================================================
   SETTINGS, BUDGETS AND PROFILE COMMANDS
   ============================================================ */
function setMonthlyBudget(amount, state, api) {
  const n = Number(amount);
  if (!Number.isFinite(n) || n < 0 || n > 10000000) return result('Choose a monthly budget between 0 and 10,000,000.');
  const budget = Math.round(n * 100) / 100;
  api.perform((s) => { s.profile.monthlyBudget = budget; });
  const cur = state.profile?.currency || 'USD';
  return result(`Monthly budget set to ${fmtMoney(budget, cur, budget % 1 ? 2 : 0)}.`, { changed: true });
}

function handleSettingsCommand(text, state, api) {
  let m;
  if ((m = text.match(/^(?:set|change|switch|update)\s+(?:my\s+|the\s+)?currency\s+(?:to\s+)?([A-Za-z]+)$/i))) {
    const map = { usd: 'USD', dollar: 'USD', dollars: 'USD', eur: 'EUR', euro: 'EUR', euros: 'EUR', gbp: 'GBP', pound: 'GBP', pounds: 'GBP', inr: 'INR', rupee: 'INR', rupees: 'INR', cad: 'CAD', aud: 'AUD' };
    const code = map[m[1].toLowerCase()];
    if (!code) return result('I know USD, EUR, GBP, INR, CAD and AUD. For example, “set currency to EUR”.');
    api.perform((s) => { s.profile.currency = code; });
    return result(`Currency set to ${code}.`, { changed: true });
  }
  if ((m = text.match(/^(?:set|change|switch|update)\s+(?:my\s+|the\s+)?(?:weight\s+unit|units?|weights?)\s+(?:to\s+)?(kg|kgs?|kilograms?|lb|lbs?|pounds?)$/i))) {
    const unit = /^(?:lb|lbs|pounds?)/i.test(m[1]) ? 'lb' : 'kg';
    api.perform((s) => { s.profile.weightUnit = unit; });
    return result(`Weight unit set to ${unit === 'lb' ? 'pounds (lb)' : 'kilograms (kg)'}.`, { changed: true });
  }
  if ((m = text.match(/^(?:set|change|update)\s+(?:my\s+|the\s+)?(?:weekly\s+)?gym\s+(?:goal|target)\s+(?:to\s+)?(\d+)\s*(?:workouts?|sessions?)?(?:\s+(?:a|per)\s+week)?$/i))) {
    const n = clamp(Math.round(Number(m[1])), 1, 14);
    api.perform((s) => { s.profile.weeklyGymGoal = n; });
    return result(`Weekly gym goal set to ${n} session${n === 1 ? '' : 's'}.`, { changed: true });
  }
  if ((m = text.match(/^(?:set|change|update)\s+(?:my\s+|the\s+)?(?:weekly\s+)?study\s+(?:goal|target)\s+(?:to\s+)?(.+)$/i))) {
    let mins = extractMinutes(m[1]);
    if (!mins) mins = extractNumber(m[1]);
    if (!mins || mins < 30 || mins > 3000) return result('Choose a weekly study goal between 30 and 3000 minutes. For example, “set study goal to 5 hours”.');
    mins = Math.round(mins);
    api.perform((s) => { s.profile.weeklyStudyGoal = mins; });
    return result(`Weekly study goal set to ${mins} minutes (${fmtNum(round(mins / 60, 1), 1)} hours).`, { changed: true });
  }
  if ((m = text.match(/^(?:set|change|update)\s+(?:my\s+|the\s+)?(?:monthly\s+)?budget\b\s*(?::|=|to|at|for)?\s*(.*)$/i))) {
    const n = extractNumber(m[1]);
    if (n == null) return result('What monthly budget would you like? For example, “set budget to 1200”.', { pending: { kind: 'budget' } });
    return setMonthlyBudget(n, state, api);
  }
  if ((m = text.match(/^(?:set|change|update)\s+(?:my\s+|the\s+)?(?:yearly\s+|annual\s+)?(?:books?|reading)\s+(?:goal|target)\s+(?:to\s+)?(\d+)\s*(?:books?)?(?:\s+(?:this|a)\s+year)?$/i))) {
    const n = clamp(Math.round(Number(m[1])), 1, 365);
    api.perform((s) => { s.profile.booksGoal = n; });
    return result(`Reading goal set to ${n} book${n === 1 ? '' : 's'} this year.`, { changed: true });
  }
  if ((m = text.match(/^(?:set|change)\s+(?:the\s+|my\s+)?accent(?:\s+colou?r)?\s+(?:to\s+)?(.+)$/i))) {
    const raw = stripQuotes(m[1]).toLowerCase();
    const named = { terracotta: '#b6603b', orange: '#b6603b', gold: '#c0883f', yellow: '#c0883f', sage: '#71875f', green: '#71875f', teal: '#5f8a86', blue: '#6d82a6', purple: '#936f9e', violet: '#936f9e', rose: '#bd6c7c', pink: '#bd6c7c', charcoal: '#4d4640', gray: '#4d4640', grey: '#4d4640' };
    const hexMatch = raw.match(/^#?([0-9a-f]{6})$/);
    const hex = named[raw] || (hexMatch ? `#${hexMatch[1]}` : null);
    if (!hex) return result('I know these accent colours: terracotta, gold, sage, teal, blue, purple, rose and charcoal. You can also give a hex colour like #b6603b.');
    api.perform((s) => { s.profile.accent = hex; });
    return result(`Accent colour set to ${hex}.`, { changed: true });
  }
  if (/^(?:reset|clear|remove)\s+(?:the\s+|my\s+)?accent(?:\s+colou?r)?$/i.test(text) || /^use\s+(?:the\s+)?theme\s+colou?r$/i.test(text)) {
    api.perform((s) => { s.profile.accent = ''; });
    return result('Accent colour reset to the theme colour.', { changed: true });
  }
  return null;
}

/* ============================================================
   HABITS, NOTES AND FLASHCARDS
   ============================================================ */
function createHabitFromText(content, state, api) {
  let text = cleanPunct(String(content || '').replace(/^(?:called|named|to)\s+/i, ''));
  if (!text) return null;
  let target = 7;
  const tm = text.match(/\b(\d+)\s*(?:times?|days?|x)\s*(?:a|per|each)?\s*week\b/i);
  if (tm) {
    target = clamp(Math.round(Number(tm[1])), 1, 7);
    text = cleanPunct(text.replace(tm[0], ' '));
  } else if (/\b(?:every\s*day|daily|each\s*day|every\s+single\s+day)\b/i.test(text)) {
    target = 7;
    text = cleanPunct(text.replace(/\b(?:every\s*day|daily|each\s*day|every\s+single\s+day)\b/gi, ' '));
  } else if (/\b(?:once\s+a\s+week|weekly)\b/i.test(text)) {
    target = 1;
    text = cleanPunct(text.replace(/\b(?:once\s+a\s+week|weekly)\b/gi, ' '));
  }
  if (!text) return null;
  const name = cap(text).slice(0, 48);
  if ((state.habits || []).some((h) => h.name.toLowerCase() === name.toLowerCase())) return result(`“${name}” is already one of your habits.`, {});
  const habit = { id: uid('h'), name, icon: inferHabitIcon(name), color: HABIT_COLORS[(state.habits || []).length % HABIT_COLORS.length], targetPerWeek: target, createdAt: todayKey(), completions: {} };
  api.perform((s) => { s.habits.push(habit); });
  return result(`New habit planted: “${name}” — ${target} day${target === 1 ? '' : 's'} a week. Say “I did ${name}” to tick it off.`, { changed: true });
}

function appendToNoteByName(query, textToAdd, state, api) {
  const q = cleanPunct(stripQuotes(query));
  if (!q) return result('Which note should I update?');
  const add = String(textToAdd || '').trim();
  const note = matchItem(state.notes || [], q, (n) => n.title, 0.5);
  if (!note) {
    // No note with that name yet: make it instead of failing.
    const title = cap(q).slice(0, 80);
    const now = Date.now();
    const created = { id: uid('n'), title, body: add, color: NOTE_COLORS[(state.notes || []).length % NOTE_COLORS.length], pinned: false, createdAt: now, updatedAt: now };
    api.perform((s) => { s.notes = s.notes || []; s.notes.push(created); });
    if (!add) return result(`I made a new note called “${title}”. What should go in it?`, { changed: true, pending: { kind: 'note_append', noteId: created.id } });
    return result(`Created a new note “${title}” with that inside.`, { changed: true });
  }
  if (!add) return result(`What should I add to “${note.title}”?`, { pending: { kind: 'note_append', noteId: note.id } });
  api.perform((s) => { const n = s.notes.find((x) => x.id === note.id); if (n) { n.body = n.body ? `${n.body}\n${add}` : add; n.updatedAt = Date.now(); } });
  return result(`Added that to “${note.title}”.`, { changed: true });
}

function setNotePinned(text, want, state, api) {
  const q = cleanPunct(stripQuotes(text));
  const note = matchItem(state.notes || [], q, (n) => n.title, 0.5);
  if (!note) return result(`I could not find a note matching “${q}”.`);
  if (!!note.pinned === want) return result(`“${note.title}” is already ${want ? 'pinned' : 'unpinned'}.`);
  api.perform((s) => { const n = s.notes.find((x) => x.id === note.id); if (n) n.pinned = want; });
  return result(`${want ? 'Pinned' : 'Unpinned'} “${note.title}”.`, { changed: true });
}

function readNoteByName(text, state) {
  const q = cleanPunct(stripQuotes(String(text || '').replace(/\s+say$/i, '')));
  const note = matchItem(state.notes || [], q, (n) => n.title, 0.5);
  if (!note) return result(`I could not find a note matching “${q}”.${(state.notes || []).length ? ` Your notes: ${(state.notes || []).map((n) => n.title).join(', ')}.` : ''}`);
  const body = note.body ? (note.body.length > 500 ? `${note.body.slice(0, 500)}…` : note.body) : '(empty)';
  return result(`“${note.title}”\n${body}`);
}

function createDeck(name, state, api) {
  const clean = cleanPunct(stripQuotes(name)).slice(0, 60);
  if (!clean) return result('What should the deck be called?', { pending: { kind: 'deck_name' } });
  const existing = (state.decks || []).find((d) => d.name.toLowerCase() === clean.toLowerCase());
  if (existing) return result(`You already have a deck called “${existing.name}”. Add a card with “add a card to ${existing.name}: question | answer”.`, {});
  const deck = { id: uid('d'), name: cap(clean), color: DECK_COLORS[(state.decks || []).length % DECK_COLORS.length], cards: [], createdAt: todayKey() };
  api.perform((s) => { s.decks.push(deck); });
  return result(`Deck created: “${deck.name}”. Add a card: “add a card to ${deck.name}: question | answer”.`, { changed: true });
}

function findDeck(query, state) {
  const list = state.decks || [];
  if (!list.length) return null;
  const q = cleanPunct(stripQuotes(query));
  if (q) {
    const exact = list.find((d) => d.name.toLowerCase() === q.toLowerCase());
    if (exact) return exact;
  }
  const found = q ? matchItemStrict(list, q, (d) => d.name, 0.6) : null;
  return found || (list.length === 1 && !q ? list[0] : null);
}

function parseCardBody(body) {
  const s = String(body || '').trim();
  let parts = s.split(/\s*(?:\||=>|::|\/\/)\s*/);
  if (parts.length < 2) {
    const backM = s.match(/^(.*?)\s+(?:back|answer)\s*[:\-]\s*(.+)$/i);
    if (backM) parts = [backM[1], backM[2]];
  }
  if (parts.length < 2) return null;
  const front = cleanPunct(parts[0]).slice(0, 300);
  const back = cleanPunct(parts.slice(1).join(' | ')).slice(0, 600);
  if (!front || !back) return null;
  return { front, back };
}

function addCardFromBody(deckQ, body, state, api) {
  let deck = deckQ ? findDeck(deckQ, state) : null;
  if (deckQ && !deck) return result(`I could not find a deck matching “${deckQ}”.${(state.decks || []).length ? ` Your decks: ${(state.decks || []).map((d) => d.name).join(', ')}.` : ' Say “create a deck called Biology” first.'}`);
  if (!deck) {
    if ((state.decks || []).length === 1) deck = state.decks[0];
    else if ((state.decks || []).length > 1) return result('Which deck should I add it to? Say the deck name, for example “add a card to Biology: question | answer”.');
    else return result('You have no decks yet. Say “create a deck called Biology” first.');
  }
  const parsed = parseCardBody(body);
  if (!parsed) return result('Give me the front and back separated by a vertical bar. For example, “add a card to Biology: What is ATP? | Energy currency of the cell”.');
  const card = { id: uid('c'), front: parsed.front, back: parsed.back, box: 0, due: 0, reps: 0, lapses: 0 };
  api.perform((s) => { const d = s.decks.find((x) => x.id === deck.id); if (d) { d.cards = d.cards || []; d.cards.push(card); } });
  return result(`Added a card to “${deck.name}”: “${parsed.front}”.`, { changed: true });
}

function handleDeckCommand(text, state, api) {
  let m;
  if ((m = text.match(/^(?:add|create|new|make|start)\s+(?:a\s+|an\s+|new\s+)?(?:flashcard\s+)?deck\b(?:\s+(?:called|named|titled))?\s*[:\-]?\s*(.*)$/i))) {
    const name = cleanPunct(stripQuotes(m[1] || '')).slice(0, 60);
    return createDeck(name, state, api);
  }
  if ((m = text.match(/^(?:add|create|new|make)\s+(?:a\s+|an\s+)?(?:flashcard|card)\b\s*(?:to\s+(?:my\s+|the\s+)?(?:deck\s+)?(.+?))?\s*[:\-]\s*(.+)$/i))) {
    return addCardFromBody(cleanPunct(stripQuotes(m[1] || '')), m[2].trim(), state, api);
  }
  if ((m = text.match(/^(?:add|create|new|make)\s+(?:a\s+|an\s+)?(?:flashcard|card)\s+to\s+(?:my\s+|the\s+)?(?:deck\s+)?(.+?)\s*$/i))) {
    const deck = findDeck(m[1], state);
    if (!deck) return result(`I could not find a deck matching “${cleanPunct(stripQuotes(m[1]))}”.${(state.decks || []).length ? ` Your decks: ${(state.decks || []).map((d) => d.name).join(', ')}.` : ' Say “create a deck called Biology” first.'}`);
    return result(`What should the front of the card say? (Deck: “${deck.name}”.)`, { pending: { kind: 'card_front', deckId: deck.id } });
  }
  if ((m = text.match(/^(?:review|quiz me on|quiz me|test me on|start review(?: of| for)?)\s+(?:my\s+|the\s+)?(?:flashcard(?:s)?\s+)?(?:deck\s+)?(.+?)(?:\s+deck)?$/i))) {
    const q = cleanPunct(stripQuotes(m[1]));
    let deck;
    if (/^(?:flashcards?|cards|due(?:\s+cards)?|due\s+flashcards?|everything|my\s+deck|my\s+flashcards?|my\s+decks?|decks?)$/i.test(q)) {
      deck = [...(state.decks || [])].sort((a, b) => dueFlashcards(b).length - dueFlashcards(a).length)[0];
    } else {
      deck = findDeck(q, state);
    }
    if (!deck) return result(`I could not find a deck matching “${q}”.${(state.decks || []).length ? ` Your decks: ${(state.decks || []).map((d) => d.name).join(', ')}.` : ' Say “create a deck called Biology” to make one.'}`);
    if (!(deck.cards || []).length) return result(`“${deck.name}” has no cards yet. Say “add a card to ${deck.name}: question | answer”.`);
    if (!api.startReview) return result(`“${deck.name}” is ready. Open Study to review it.`);
    api.startReview(deck.id);
    const due = dueFlashcards(deck).length;
    return result(`Opening “${deck.name}” for review — ${due} card${due === 1 ? '' : 's'} due now.`);
  }
  return null;
}

/* ============================================================
   DELETING, MOVING AND RENAMING THINGS
   ============================================================ */
function handleDeleteCommand(text, state, api) {
  let m;
  if (/^(?:clear|delete|remove)\s+(?:all\s+)?(?:the\s+)?(?:done|completed|finished)\s+(?:tasks|to-?dos|todos)$/i.test(text)) {
    const done = (state.tasks || []).filter((t) => t.done);
    if (!done.length) return result('You have no completed to-dos to clear.');
    api.perform((s) => { s.tasks = s.tasks.filter((t) => !t.done); });
    return result(`Cleared ${done.length} completed to-do${done.length === 1 ? '' : 's'}.`, { changed: true });
  }
  if ((m = text.match(/^(?:delete|remove|clear)\s+(?:the\s+)?(?:last|latest|most recent)\s+(task|to-?do|todo|event|appointment|meeting|habit|ritual|workout|expense|note|book|goal|deck|flashcard deck|study session|focus session|journal entry|journal page|journal)\b/i))) {
    const kind = m[1].toLowerCase();
    if (/^(?:task|to-?do|todo)$/.test(kind)) {
      const task = [...(state.tasks || []).filter((t) => !t.done)].sort((a, b) => (Number(b.createdAt) || 0) - (Number(a.createdAt) || 0))[0];
      if (!task) return result('You have no open to-dos to delete.');
      api.perform((s) => { s.tasks = s.tasks.filter((t) => t.id !== task.id); });
      return result(`Removed “${task.title}” from your to-dos.`, { changed: true });
    }
    if (/^(?:event|appointment|meeting)$/.test(kind)) {
      const list = state.events || []; const ev = list[list.length - 1];
      if (!ev) return result('Your calendar is already empty.');
      api.perform((s) => { s.events = s.events.filter((e) => e.id !== ev.id); });
      return result(`Removed “${ev.title}” from your calendar.`, { changed: true });
    }
    if (/^(?:habit|ritual)$/.test(kind)) {
      const list = state.habits || []; const h = list[list.length - 1];
      if (!h) return result('You have no habits to delete.');
      api.perform((s) => { s.habits = s.habits.filter((x) => x.id !== h.id); });
      return result(`Removed the habit “${h.name}”.`, { changed: true });
    }
    if (/^workout$/.test(kind)) {
      const w = latestWorkout(state.workouts);
      if (!w) return result('You have no workouts logged.');
      api.perform((s) => { s.workouts = s.workouts.filter((x) => x.id !== w.id); });
      return result(`Removed the workout “${w.name}”.`, { changed: true });
    }
    if (/^expense$/.test(kind)) {
      const list = state.expenses || []; const e = list[list.length - 1];
      if (!e) return result('You have no expenses logged.');
      api.perform((s) => { s.expenses = s.expenses.filter((x) => x.id !== e.id); });
      return result(`Removed the expense “${e.title}” (${fmtMoney(e.amount, state.profile?.currency || 'USD', 2)}).`, { changed: true });
    }
    if (/^note$/.test(kind)) {
      const list = state.notes || []; const n = list[list.length - 1];
      if (!n) return result('You have no notes to delete.');
      api.perform((s) => { s.notes = s.notes.filter((x) => x.id !== n.id); });
      return result(`Removed the note “${n.title}”.`, { changed: true });
    }
    if (/^book$/.test(kind)) {
      const list = state.books || []; const b = list[list.length - 1];
      if (!b) return result('Your bookshelf is empty.');
      api.perform((s) => { s.books = s.books.filter((x) => x.id !== b.id); });
      return result(`Removed “${b.title}” from your shelf.`, { changed: true });
    }
    if (/^goal$/.test(kind)) {
      const list = state.goals || []; const g = list[list.length - 1];
      if (!g) return result('You have no goals to delete.');
      api.perform((s) => { s.goals = s.goals.filter((x) => x.id !== g.id); });
      return result(`Removed the goal “${g.title}”.`, { changed: true });
    }
    if (/^(?:deck|flashcard deck)$/.test(kind)) {
      const list = state.decks || []; const d = list[list.length - 1];
      if (!d) return result('You have no decks to delete.');
      api.perform((s) => { s.decks = s.decks.filter((x) => x.id !== d.id); });
      return result(`Removed the deck “${d.name}”.`, { changed: true });
    }
    if (/^(?:study session|focus session)$/.test(kind)) {
      const latest = [...(state.studySessions || [])].sort((a, b) => (Number(b.completedAt) || 0) - (Number(a.completedAt) || 0))[0];
      if (!latest) return result('You have no study sessions logged.');
      api.perform((s) => { s.studySessions = s.studySessions.filter((x) => x.id !== latest.id); });
      return result(`Removed the ${latest.minutes} minute ${latest.subject || 'study'} session.`, { changed: true });
    }
    if (/^journal/.test(kind)) {
      const latest = [...(state.journal || [])].sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')))[0];
      if (!latest) return result('You have no journal pages to delete.');
      api.perform((s) => { s.journal = s.journal.filter((x) => x.id !== latest.id); });
      return result(`Removed your journal page for ${relativeDay(latest.date)}.`, { changed: true });
    }
  }
  if ((m = text.match(/^(?:delete|remove|drop|cancel)\s+(?:the\s+|my\s+)?(?:task|to-?do|todo)\s+(.+)$/i))) {
    const q = cleanPunct(stripQuotes(m[1]));
    const task = matchItemStrict((state.tasks || []).filter((t) => !t.done), q, (t) => t.title, 0.6) || matchItemStrict(state.tasks || [], q, (t) => t.title, 0.65);
    if (!task) return result(`I could not find a to-do matching “${q}”.`);
    api.perform((s) => { s.tasks = s.tasks.filter((t) => t.id !== task.id); });
    return result(`Removed “${task.title}” from your to-dos.`, { changed: true });
  }
  if ((m = text.match(/^(?:delete|remove|cancel)\s+(?:the\s+|my\s+)?(?:event|appointment|meeting|class|lecture)\s+(.+?)(?:\s+from\s+(?:my\s+)?calendar)?$/i))) {
    const q = cleanPunct(stripQuotes(m[1]));
    const ev = matchItemStrict(state.events || [], q, (e) => e.title, 0.6);
    if (!ev) return result(`I could not find an event matching “${q}”.`);
    api.perform((s) => { s.events = s.events.filter((e) => e.id !== ev.id); });
    return result(`Removed “${ev.title}” from your calendar.`, { changed: true });
  }
  if ((m = text.match(/^(?:delete|remove|stop tracking|stop)\s+(?:the\s+|my\s+)?(?:habit|ritual)\s+(.+)$/i))) {
    const q = cleanPunct(stripQuotes(m[1]));
    const h = matchItemStrict(state.habits || [], q, (x) => x.name, 0.6);
    if (!h) return result(`I could not find a habit matching “${q}”.`);
    api.perform((s) => { s.habits = s.habits.filter((x) => x.id !== h.id); });
    return result(`Removed the habit “${h.name}”.`, { changed: true });
  }
  if ((m = text.match(/^stop\s+tracking\s+(.+)$/i))) {
    const q = cleanPunct(stripQuotes(m[1]));
    const h = matchItemStrict(state.habits || [], q, (x) => x.name, 0.6);
    if (h) {
      api.perform((s) => { s.habits = s.habits.filter((x) => x.id !== h.id); });
      return result(`Removed the habit “${h.name}”.`, { changed: true });
    }
  }
  if ((m = text.match(/^(?:delete|remove)\s+(?:the\s+|my\s+)?workout(?:\s+(.+?))?(?:\s+from\s+(?:my\s+)?(?:log|gym))?$/i))) {
    const q = cleanPunct(stripQuotes(m[1] || ''));
    const w = (!q || /^(?:last|latest|most recent)$/i.test(q)) ? latestWorkout(state.workouts) : matchItemStrict(state.workouts || [], q, (x) => x.name, 0.6);
    if (!w) return result(q ? `I could not find a workout matching “${q}”.` : 'You have no workouts logged.');
    api.perform((s) => { s.workouts = s.workouts.filter((x) => x.id !== w.id); });
    return result(`Removed the workout “${w.name}”.`, { changed: true });
  }
  if ((m = text.match(/^(?:delete|remove)\s+(?:the\s+|my\s+)?expense(?:\s+(.+?))?$/i))) {
    const q = cleanPunct(stripQuotes(m[1] || ''));
    if (!q) return result('Which expense should I remove? For example, “delete last expense” or “delete the lunch expense”.');
    const e = matchItemStrict(state.expenses || [], q, (x) => x.title, 0.55);
    if (!e) return result(`I could not find an expense matching “${q}”.`);
    api.perform((s) => { s.expenses = s.expenses.filter((x) => x.id !== e.id); });
    return result(`Removed the expense “${e.title}” (${fmtMoney(e.amount, state.profile?.currency || 'USD', 2)}).`, { changed: true });
  }
  if ((m = text.match(/^(?:delete|remove)\s+(?:the\s+|my\s+)?(?:flashcard\s+)?deck\s+(.+)$/i))) {
    const q = cleanPunct(stripQuotes(m[1]));
    const d = matchItemStrict(state.decks || [], q, (x) => x.name, 0.6);
    if (!d) return result(`I could not find a deck matching “${q}”.`);
    api.perform((s) => { s.decks = s.decks.filter((x) => x.id !== d.id); });
    return result(`Removed the deck “${d.name}”.`, { changed: true });
  }
  if ((m = text.match(/^(?:delete|remove)\s+(?:the\s+|my\s+)?(?:flashcard|card)\s+(.+?)\s+from\s+(?:the\s+)?(?:deck\s+)?(.+)$/i))) {
    const qFront = cleanPunct(stripQuotes(m[1]));
    const deck = matchItemStrict(state.decks || [], cleanPunct(stripQuotes(m[2])), (x) => x.name, 0.6);
    if (!deck) return result(`I could not find a deck matching “${m[2]}”.`);
    const card = matchItem(deck.cards || [], qFront, (c) => c.front, 0.4);
    if (!card) return result(`I could not find a card matching “${qFront}” in “${deck.name}”.`);
    api.perform((s) => { const d = s.decks.find((x) => x.id === deck.id); if (d) d.cards = (d.cards || []).filter((c) => c.id !== card.id); });
    return result(`Removed that card from “${deck.name}”.`, { changed: true });
  }
  if ((m = text.match(/^(?:delete|remove)\s+(?:the\s+|my\s+)?book\s+(.+?)(?:\s+from\s+(?:my\s+)?(?:shelf|library|list))?$/i))) {
    const q = cleanPunct(stripQuotes(m[1]));
    const b = matchItemStrict(state.books || [], q, (x) => x.title, 0.6);
    if (!b) return result(`I could not find a book matching “${q}” on your shelf.`);
    api.perform((s) => { s.books = s.books.filter((x) => x.id !== b.id); });
    return result(`Removed “${b.title}” from your shelf.`, { changed: true });
  }
  if ((m = text.match(/^(?:delete|remove)\s+(.+?)\s+from\s+(?:my\s+|the\s+)?(?:bookshelf|shelf|reading list|library)$/i))) {
    const q = cleanPunct(stripQuotes(m[1]));
    const b = matchItemStrict(state.books || [], q, (x) => x.title, 0.6);
    if (b) {
      api.perform((s) => { s.books = s.books.filter((x) => x.id !== b.id); });
      return result(`Removed “${b.title}” from your shelf.`, { changed: true });
    }
  }
  if ((m = text.match(/^(?:delete|remove)\s+(?:the\s+|my\s+)?goal\s+(.+)$/i))) {
    const q = cleanPunct(stripQuotes(m[1]));
    const g = matchItemStrict(state.goals || [], q, (x) => x.title, 0.6);
    if (!g) return result(`I could not find a goal matching “${q}”.`);
    api.perform((s) => { s.goals = s.goals.filter((x) => x.id !== g.id); });
    return result(`Removed the goal “${g.title}”.`, { changed: true });
  }
  if ((m = text.match(/^(?:delete|remove)\s+(?:the\s+|my\s+)?note\s+(?:called\s+|titled\s+|named\s+)?(.+)$/i))) {
    const q = cleanPunct(stripQuotes(m[1]));
    const n = matchItemStrict(state.notes || [], q, (x) => x.title, 0.6);
    if (!n) return result(`I could not find a note matching “${q}”.`);
    api.perform((s) => { s.notes = s.notes.filter((x) => x.id !== n.id); });
    return result(`Removed the note “${n.title}”.`, { changed: true });
  }
  if ((m = text.match(/^(?:delete|remove)\s+(?:today'?s?\s+|the\s+|my\s+)?(?:journal|diary)(?:\s+(?:entry|page))?$/i))) {
    const today = todayKey();
    const todayEntry = (state.journal || []).find((j) => j.date === today);
    const saidToday = /\btoday'?s?\b/i.test(m[0]);
    const entry = todayEntry || (saidToday ? null : [...(state.journal || [])].sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')))[0]);
    if (!entry) return result(saidToday ? 'You have no journal page for today yet.' : 'You have no journal pages to delete.');
    api.perform((s) => { s.journal = s.journal.filter((j) => j.id !== entry.id); });
    return result(`Removed your journal page for ${relativeDay(entry.date)}.`, { changed: true });
  }
  if ((m = text.match(/^(?:delete|remove)\s+(?:the\s+|my\s+)?(?:study|focus)\s+session(?:\s+(.+?))?$/i))) {
    const q = cleanPunct(stripQuotes(m[1] || ''));
    const list = state.studySessions || [];
    const target = (!q || /^(?:last|latest)$/i.test(q))
      ? ([...list].sort((a, b) => (Number(b.completedAt) || 0) - (Number(a.completedAt) || 0))[0] || null)
      : matchItem(list, q, (x) => `${x.subject || ''} ${x.minutes || ''}`, 0.5);
    if (!target) return result('I could not find that study session.');
    api.perform((s) => { s.studySessions = s.studySessions.filter((x) => x.id !== target.id); });
    return result(`Removed the ${target.minutes} minute ${target.subject || 'study'} session.`, { changed: true });
  }
  return null;
}

const PRONOUN_ITEM = /^(?:that|it|this|that one|that (?:task|to-?do|todo|event|appointment|meeting|item)|the last one|the latest one|what i just added|the one i just added|the one i just made)$/i;
function latestAdded(state, prefer = null) {
  const newest = (list) => [...(list || [])].filter((x) => Number(x.createdAt) > 0).sort((a, b) => Number(b.createdAt) - Number(a.createdAt))[0] || null;
  const task = newest((state.tasks || []).filter((t) => !t.done));
  const ev = newest(state.events || []);
  if (prefer === 'task') return task ? { kind: 'task', item: task } : null;
  if (prefer === 'event') return ev ? { kind: 'event', item: ev } : null;
  if (task && ev) return Number(task.createdAt) >= Number(ev.createdAt) ? { kind: 'task', item: task } : { kind: 'event', item: ev };
  if (task) return { kind: 'task', item: task };
  if (ev) return { kind: 'event', item: ev };
  return null;
}

function handleMoveCommand(text, state, api) {
  let m;
  const kindRe = '(task|to-?do|todo|event|appointment|meeting|class|lecture)';
  const shiftResult = (label, item, next, time) => result(`Postponed “${label}” to ${relativeDay(next)}${time ? ` at ${timeLabel(time)}` : ''}.`, { changed: true });
  if ((m = text.match(new RegExp(`^(?:postpone|push|delay|snooze|move)\\s+(?:the\\s+|my\\s+)?(?:${kindRe}\\s+)?(.+?)\\s+by\\s+(\\d+)\\s+(day|days|week|weeks)$`, 'i')))) {
    const kindRaw = (m[1] || '').toLowerCase();
    const q = cleanPunct(stripQuotes(m[2]));
    const days = clamp(Number(m[3]) * (/week/i.test(m[4]) ? 7 : 1), 1, 365);
    const moveTask = (task) => {
      const next = dateKey(addDays(task.due || todayKey(), days));
      api.perform((s) => { const t = s.tasks.find((x) => x.id === task.id); if (t) t.due = next; });
      return shiftResult(task.title, task, next, task.time);
    };
    const moveEvent = (ev) => {
      const next = dateKey(addDays(ev.date || todayKey(), days));
      api.perform((s) => { const e = s.events.find((x) => x.id === ev.id); if (e) e.date = next; });
      return shiftResult(ev.title, ev, next, ev.start);
    };
    if (/^(?:task|to-?do|todo)$/.test(kindRaw)) {
      const task = PRONOUN_ITEM.test(q) ? ((latestAdded(state, 'task') || {}).item || null) : matchItem(openTasksSorted(state), q, (t) => t.title, 0.5);
      if (!task) return result(PRONOUN_ITEM.test(q) ? 'Which to-do should I postpone? Add one first, or say its name.' : `I could not find an open to-do matching “${q}”.`);
      return moveTask(task);
    }
    if (/^(?:event|appointment|meeting|class|lecture)$/.test(kindRaw)) {
      const ev = PRONOUN_ITEM.test(q) ? ((latestAdded(state, 'event') || {}).item || null) : matchItem(state.events || [], q, (e) => e.title, 0.5);
      if (!ev) return result(PRONOUN_ITEM.test(q) ? 'Which event should I postpone? Add one first, or say its name.' : `I could not find an event matching “${q}”.`);
      return moveEvent(ev);
    }
    if (kindRaw) return null;
    if (PRONOUN_ITEM.test(q)) {
      const last = latestAdded(state);
      if (!last) return result('Which item should I postpone? Add a to-do or event first, or say its name.');
      return last.kind === 'task' ? moveTask(last.item) : moveEvent(last.item);
    }
    const taskM = bestMatch(openTasksSorted(state), q, (t) => t.title, 0.62);
    const evM = bestMatch(state.events || [], q, (e) => e.title, 0.62);
    if (taskM && (!evM || taskM.score >= evM.score)) return moveTask(taskM.item);
    if (evM) return moveEvent(evM.item);
    return null;
  }
  if ((m = text.match(new RegExp(`^(?:move|reschedule|shift|push|postpone|change)\\s+(?:the\\s+|my\\s+)?(?:${kindRe}\\s+)?(.+?)\\s+(?:to|until|for)\\s+(.+)$`, 'i')))) {
    const kindRaw = (m[1] || '').toLowerCase();
    const q = cleanPunct(stripQuotes(m[2]));
    const isPronoun = PRONOUN_ITEM.test(q);
    const probe = parseQuickCapture(cleanPunct(m[3]));
    if (!probe.due && !probe.time) return null;
    const moveTask = (task) => {
      api.perform((s) => { const t = s.tasks.find((x) => x.id === task.id); if (t) { if (probe.due) t.due = probe.due; if (probe.time) t.time = probe.time; } });
      const due = probe.due || task.due;
      const time = probe.time || task.time;
      return result(`Moved “${task.title}” to ${due ? relativeDay(due) : 'someday'}${time ? ` at ${timeLabel(time)}` : ''}.`, { changed: true });
    };
    const moveEvent = (ev) => {
      const dur = eventDurationMin(ev);
      const nextDate = probe.due || ev.date;
      const nextStart = probe.time || ev.start || '';
      const nextEnd = nextStart ? minutesToTime(Math.min(23 * 60 + 59, timeToMinutes(nextStart) + dur)) : '';
      api.perform((s) => { const e = s.events.find((x) => x.id === ev.id); if (e) { e.date = nextDate; e.start = nextStart; e.end = nextEnd; } });
      return result(`Moved “${ev.title}” to ${relativeDay(nextDate)}${nextStart ? ` at ${timeLabel(nextStart)}` : ''}.`, { changed: true });
    };
    if (/^(?:task|to-?do|todo)$/.test(kindRaw)) {
      const task = isPronoun ? ((latestAdded(state, 'task') || {}).item || null) : (matchItem(openTasksSorted(state), q, (t) => t.title, 0.5) || matchItem(state.tasks || [], q, (t) => t.title, 0.6));
      if (!task) return result(isPronoun ? 'Which to-do should I move? Add one first, or say its name.' : `I could not find a to-do matching “${q}”.`);
      return moveTask(task);
    }
    if (/^(?:event|appointment|meeting|class|lecture)$/.test(kindRaw)) {
      const ev = isPronoun ? ((latestAdded(state, 'event') || {}).item || null) : matchItem(state.events || [], q, (e) => e.title, 0.5);
      if (!ev) return result(isPronoun ? 'Which event should I move? Add one first, or say its name.' : `I could not find an event matching “${q}”.`);
      return moveEvent(ev);
    }
    if (kindRaw) return null;
    if (isPronoun) {
      const last = latestAdded(state);
      if (!last) return result('Which item should I move? Add a to-do or event first, or say its name.');
      return last.kind === 'task' ? moveTask(last.item) : moveEvent(last.item);
    }
    const taskM = bestMatch(openTasksSorted(state), q, (t) => t.title, 0.6);
    const evM = bestMatch(state.events || [], q, (e) => e.title, 0.6);
    if (taskM && (!evM || taskM.score >= evM.score)) return moveTask(taskM.item);
    if (evM) return moveEvent(evM.item);
    return null;
  }
  return null;
}

function handleRenameCommand(text, state, api) {
  const m = text.match(/^rename\s+(?:the\s+|my\s+)?(?:(task|to-?do|todo|event|appointment|meeting|habit|ritual|book|goal|deck|flashcard deck|flashcard|card|note|workout|expense)\s+)?(.+?)\s+(?:to|as)\s+(.+)$/i);
  if (!m) return null;
  const kind = (m[1] || '').toLowerCase();
  const q = cleanPunct(stripQuotes(m[2]));
  const newName = cleanPunct(stripQuotes(m[3])).slice(0, 120);
  if (!q || !newName) return null;
  const apply = (list, id, field, label) => {
    api.perform((s) => {
      const item = (s[list] || []).find((x) => x.id === id);
      if (!item) return;
      item[field] = newName;
      if ('updatedAt' in item) item.updatedAt = Date.now();
    });
    return result(`Renamed ${label}.`, { changed: true });
  };
  if (kind) {
    if (kind === 'card' || kind === 'flashcard') {
      for (const d of state.decks || []) {
        const card = matchItemStrict(d.cards || [], q, (c) => c.front, 0.6);
        if (!card) continue;
        const oldFront = card.front;
        api.perform((s) => { const dd = (s.decks || []).find((x) => x.id === d.id); const cc = dd && (dd.cards || []).find((x) => x.id === card.id); if (cc) cc.front = newName; });
        return result(`Renamed the card “${oldFront}” to “${newName}” in “${d.name}”.`, { changed: true });
      }
      return result(`I could not find a flashcard matching “${q}”.`);
    }
    const table = [
      [['task', 'to-do', 'todo', 'to do'], 'tasks', 'title', (t) => t.title, 'to-do'],
      [['event', 'appointment', 'meeting'], 'events', 'title', (e) => e.title, 'event'],
      [['habit', 'ritual'], 'habits', 'name', (h) => h.name, 'habit'],
      [['book'], 'books', 'title', (b) => b.title, 'book'],
      [['goal'], 'goals', 'title', (g) => g.title, 'goal'],
      [['deck', 'flashcard deck'], 'decks', 'name', (d) => d.name, 'deck'],
      [['note'], 'notes', 'title', (n) => n.title, 'note'],
      [['workout'], 'workouts', 'name', (w) => w.name, 'workout'],
      [['expense'], 'expenses', 'title', (e) => e.title, 'expense']
    ];
    for (const [keys, list, field, fn, label] of table) {
      if (!keys.includes(kind)) continue;
      const item = matchItemStrict(state[list] || [], q, fn, 0.6);
      if (!item) return result(`I could not find a ${label} matching “${q}”.`);
      return apply(list, item.id, field, `“${item[field]}” to “${newName}”`);
    }
  }
  const searches = [
    ['tasks', 'title', (t) => t.title], ['events', 'title', (e) => e.title], ['habits', 'name', (h) => h.name],
    ['books', 'title', (b) => b.title], ['goals', 'title', (g) => g.title], ['decks', 'name', (d) => d.name],
    ['notes', 'title', (n) => n.title], ['workouts', 'name', (w) => w.name], ['expenses', 'title', (e) => e.title]
  ];
  let best = null;
  for (const [list, field, fn] of searches) {
    const item = matchItemStrict(state[list] || [], q, fn, 0.6);
    if (!item) continue;
    const score = matchScore(q, fn(item));
    if (!best || score > best.score) best = { score, item, list, field };
  }
  if (!best) return result(`I could not find anything matching “${q}” to rename.`);
  return apply(best.list, best.item.id, best.field, `“${best.item[best.field]}” to “${newName}”`);
}

/* ============================================================
   MUSIC ROOM AND YOUTUBE
   ============================================================ */
function musicCtx(api) {
  const music = api && api.music && typeof api.music === 'object' ? api.music : null;
  let snap = null;
  if (music && typeof music.snapshot === 'function') {
    try { snap = music.snapshot(); } catch { snap = null; }
  }
  return { music, snap: snap && typeof snap === 'object' ? snap : null };
}

function musicTrackText(pb) {
  const t = pb && pb.track;
  if (!t || !t.title) return '';
  return `“${t.title}”${t.artist ? ` by ${t.artist}` : ''}`;
}

function musicSourceText(pb) {
  if (!pb) return 'music';
  if (pb.source === 'youtube') return 'YouTube';
  if (pb.source === 'demo') return 'the demo mix';
  return `Spotify${pb.deviceName ? ` on ${pb.deviceName}` : ''}`;
}

function youtubeLinkIn(text) {
  const raw = String(text || '');
  const m = raw.match(/https?:\/\/(?:[^\s<>"']*\.)?(?:youtube(?:-nocookie)?\.com|youtu\.be)\/[^\s<>"']*/i)
    || raw.match(/\b(?:www\.|m\.|music\.)?youtube(?:-nocookie)?\.com\/[^\s<>"']*/i)
    || raw.match(/\byoutu\.be\/[^\s<>"']*/i);
  return m ? m[0].replace(/[),.;!?]+$/, '') : '';
}

function handleMusicCommand(text, lower, state, api) {
  const line = String(text || '').replace(/[\s.!?]+$/, '').trim();
  if (!line) return null;
  const rawText = String(text || '');
  const { music, snap } = musicCtx(api);
  const hasMusic = !!music;
  const yt = (snap && snap.youtube) || {};
  const pb = (snap && snap.playback) || null;
  const noMusic = () => result('Music controls are not ready yet. Open the Music tab and try again.', { undoable: false });
  const playLink = (rawLink) => {
    const parsed = parseYouTubeInput(rawLink);
    if (!parsed.ok) return result(parsed.error, { undoable: false });
    if (!hasMusic || typeof music.startYouTube !== 'function') return noMusic();
    try { music.startYouTube(parsed.url); } catch { /* the Music tab shows any player error */ }
    const what = parsed.kind === 'playlist' ? 'playlist' : 'video';
    return result(`Playing that YouTube ${what} now. It keeps playing while you use other tabs. Press pause or say “pause music” to stop it.`, { undoable: false });
  };

  // YouTube link or ID: “play https://…”, “play youtube <link>”, “play <link> on youtube”, “open youtube <link>”.
  {
    const link = youtubeLinkIn(rawText);
    if (link && /^(?:play|start|put on|queue|listen to|open|go to|load|run)\b/i.test(line)) return playLink(link);
    if (!link && /^(?:play|queue|put on|listen to|start)\b/i.test(line) && /https?:\/\//i.test(line)) {
      return result('I can only play YouTube links in the Music room. Give me a youtube.com playlist or video link.', { undoable: false });
    }
    const mLink = line.match(/^(?:play|start|put on|queue|listen to|load)\s+(?:the\s+)?(?:youtube\s+)?(?:playlist|video|song|track|link)\s+(.+)$/i)
      || line.match(/^(?:play|start|put on|queue|load)\s+youtube\s+(.+)$/i)
      || line.match(/^(?:play|put on|queue|load)\s+(.+?)\s+(?:on|from)\s+youtube$/i);
    if (mLink) {
      const attempt = String(mLink[1] || '').trim();
      if (attempt && !/\s/.test(attempt) && parseYouTubeInput(attempt).ok) return playLink(attempt);
      if (/\byoutube\b/i.test(line) || /\b(?:playlist|video|link)\b/i.test(line)) {
        return result('Give me the YouTube link to play, for example “play https://www.youtube.com/watch?v=dQw4w9WgXcQ”. I cannot search YouTube without an API key, but I can play any public video or playlist link.', { undoable: false });
      }
    }
  }

  // Music volume: “set music volume to 40”, “music volume 40”, “turn music up/down”, “raise/lower music volume”.
  let m;
  if ((m = line.match(/^(?:set|change|turn|put|make)\s+(?:the\s+|my\s+)?(?:music|youtube|player|song)\s+volume\s+(?:to\s+)?(\d{1,3})\s*%?$/i))
    || (m = line.match(/^(?:set|change)\s+(?:the\s+)?volume\s+(?:of|for)\s+(?:the\s+|my\s+)?(?:music|youtube|player|song)\s+(?:to\s+)?(\d{1,3})\s*%?$/i))
    || (m = line.match(/^music\s+volume\s+(?:to\s+)?(\d{1,3})\s*%?$/i))) {
    const pct = clamp(Math.round(Number(m[1]) || 0), 0, 100);
    if (!hasMusic || typeof music.volume !== 'function') return noMusic();
    try { music.volume(pct); } catch { return noMusic(); }
    return result(pct === 0 ? 'Music muted.' : `Music volume set to ${pct} percent.`, { undoable: false });
  }
  if ((m = line.match(/^(?:(?:turn|put|make)\s+)?(?:the\s+|my\s+)?(?:music|youtube|song|player)\s+(up|down|louder|quieter)(?:\s+by\s+(\d{1,3})\s*%?)?$/i))
    || (m = line.match(/^(?:raise|lower|increase|decrease|bump|cut)\s+(?:the\s+|my\s+)?(?:music|youtube|song|player)\s+volume(?:\s+by\s+(\d{1,3})\s*%?)?$/i))
    || (m = line.match(/^music\s+(up|down|louder|quieter)(?:\s+by\s+(\d{1,3})\s*%?)?$/i))) {
    const word = String(m[1] || '').toLowerCase();
    const up = /^(?:up|louder)$/.test(word) || /^(?:raise|increase|bump)\b/i.test(line);
    const step = clamp(Math.round(Number(m[2]) || 10), 1, 100);
    const cur = clamp(Math.round(Number(pb?.volumePercent ?? 72) || 0), 0, 100);
    const pct = clamp(up ? cur + step : cur - step, 0, 100);
    if (!hasMusic || typeof music.volume !== 'function') return noMusic();
    try { music.volume(pct); } catch { return noMusic(); }
    return result(`Music volume ${up ? 'up' : 'down'} to ${pct} percent.`, { undoable: false });
  }
  if (/^(?:mute|silence)\s+(?:the\s+|my\s+)?(?:music|youtube|song|player|audio)\b/i.test(line) || /^(?:turn|switch)\s+(?:the\s+|my\s+)?music\s+off$/i.test(line) || /^music\s+(?:mute|muted)$/i.test(line)) {
    if (!hasMusic || typeof music.mute !== 'function') return noMusic();
    const cur = Math.round(Number(pb?.volumePercent ?? 72) || 0);
    if (cur <= 0) return result('Music is already muted.', { undoable: false });
    try { music.mute(); } catch { return noMusic(); }
    return result('Music muted. Say “unmute music” to bring it back.', { undoable: false });
  }
  if (/^unmute\s+(?:the\s+|my\s+)?(?:music|youtube|song|player|audio)\b/i.test(line) || /^music\s+unmute$/i.test(line)) {
    if (!hasMusic || typeof music.mute !== 'function') return noMusic();
    const cur = Math.round(Number(pb?.volumePercent ?? 72) || 0);
    if (cur > 0) return result(`Music is not muted. Volume is ${cur} percent.`, { undoable: false });
    try { music.mute(); } catch { return noMusic(); }
    return result('Music unmuted.', { undoable: false });
  }

  // Demo mix.
  if (/^(?:play|start|put on|begin|spin|open)\s+(?:the\s+)?demo(?:\s+mix)?(?:\s+music)?$/i.test(line)) {
    if (!hasMusic || typeof music.startDemo !== 'function') return noMusic();
    try { music.startDemo(); } catch { return noMusic(); }
    return result('The demo mix is spinning in the Music room. It is silent and pretend. Give me a YouTube link when you want real music.', { undoable: false });
  }
  if (/^(?:stop|end|exit|close|turn off)\s+(?:the\s+)?demo(?:\s+mix)?$/i.test(line)) {
    if (!hasMusic || typeof music.exitDemo !== 'function') return noMusic();
    try { music.exitDemo(); } catch { return noMusic(); }
    return result('The demo mix is stopped.', { undoable: false });
  }

  // Stop music.
  const stopIt = /^(?:stop|end|shut off|kill|quit)\s+(?:it|playing|this)$/i.test(line)
    && !!(snap && (snap.youtube?.active || snap.demo || (snap.connected && snap.playback)));
  if (stopIt || /^(?:stop|end|turn off|shut off|kill|quit|exit)\s+(?:the\s+|my\s+)?(?:music|song|track|youtube|player|playback|audio|video)$/i.test(line)) {
    if (!hasMusic || typeof music.stop !== 'function') return noMusic();
    const activeYt = !!(snap && snap.youtube && snap.youtube.active);
    const activeDemo = !!(snap && snap.demo);
    const spotifyPlaying = !!(snap && snap.connected && snap.playback && snap.playback.isPlaying);
    if (!activeYt && !activeDemo && !spotifyPlaying) return result('Nothing is playing right now.', { undoable: false });
    try { music.stop(); } catch { return noMusic(); }
    return result(`Stopped ${activeYt ? 'YouTube' : activeDemo ? 'the demo mix' : 'Spotify'}.`, { undoable: false });
  }

  // Pause music.
  if (/^(?:pause|hold)\s+(?:the\s+|my\s+)?(?:music|song|track|youtube|player|playback|audio|video)$/i.test(line)
    || /^(?:pause|hold)\s+(?:it|this|that)$/i.test(line)
    || (/^(?:pause|hold)$/i.test(line) && !!(snap && (snap.youtube?.active || snap.demo || (snap.connected && snap.playback))))) {
    if (!hasMusic || typeof music.pause !== 'function') return noMusic();
    const activeYt = !!(snap && snap.youtube && snap.youtube.active);
    const activeDemo = !!(snap && snap.demo);
    if (pb && !pb.isPlaying) return result(`Music is already paused on ${musicSourceText(pb)}.`, { undoable: false });
    if (!pb && !activeYt) return result('Nothing is playing right now.', { undoable: false });
    try { music.pause(); } catch { return noMusic(); }
    return result(`Paused ${activeYt ? 'YouTube' : activeDemo ? 'the demo mix' : 'Spotify'}.`, { undoable: false });
  }

  // Resume / play music.
  if (/^(?:resume|unpause|continue)(?:\s+(?:the\s+|my\s+)?(?:music|song|track|youtube|player|playback|audio|video|it))?$/i.test(line)
    || /^(?:play|put on|start|queue|listen to)\s+(?:some\s+)?music(?:\s+on\s+youtube)?$/i.test(line)
    || /^(?:play|put on|start|queue|listen to)\s+(?:a|the|some)\s+(?:song|track|tune|playlist)$/i.test(line)
    || /^play\s+youtube$/i.test(line)) {
    if (!hasMusic || typeof music.play !== 'function') return noMusic();
    if (snap && snap.youtube?.active) {
      if (pb?.isPlaying) return result(`Music is already playing: ${musicTrackText(pb)} on YouTube.`, { undoable: false });
      try { music.play(); } catch { return noMusic(); }
      return result(pb?.track ? `Resumed ${musicTrackText(pb)} on YouTube.` : 'Starting YouTube now.', { undoable: false });
    }
    if (snap && snap.demo) {
      if (pb?.isPlaying) return result(`The demo mix is already playing: ${musicTrackText(pb)}.`, { undoable: false });
      try { music.play(); } catch { return noMusic(); }
      return result(pb?.track ? `Resumed ${musicTrackText(pb)} from the demo mix.` : 'Starting the demo mix.', { undoable: false });
    }
    if (snap && snap.connected) {
      if (pb?.isPlaying) return result(`Spotify is already playing: ${musicTrackText(pb)}.`, { undoable: false });
      try { music.play(); } catch { return noMusic(); }
      return result(pb?.track ? `Resumed ${musicTrackText(pb)} on ${musicSourceText(pb)}.` : 'Starting Spotify playback.', { undoable: false });
    }
    const last = typeof music.lastYouTubeUrl === 'function' ? music.lastYouTubeUrl() : '';
    if (last) {
      try { music.startYouTube(last); } catch { return noMusic(); }
      return result('Playing your last YouTube link. It keeps playing while you use other tabs.', { undoable: false });
    }
    if (typeof music.startDemo === 'function') {
      try { music.startDemo(); } catch { return noMusic(); }
      return result('The demo mix is playing. It is silent and pretend. Give me a YouTube link to play real music.', { undoable: false });
    }
    return noMusic();
  }

  // Skip, next and previous.
  const wantsNext = /^(?:next|skip)(?:\s+(?:the\s+|this\s+|to\s+the\s+)?(?:song|track|video|one|music))?$/i.test(line)
    || /^(?:skip|next)\s+(?:this\s+|the\s+)?(?:song|track|video)\b/i.test(line)
    || /^(?:play|go to|skip to)\s+(?:the\s+)?next\s+(?:song|track|video)$/i.test(line);
  const musicActive = !!(snap && (snap.youtube?.active || snap.demo || snap.connected));
  const wantsPrev = (/^(?:previous|prev|last|back)$/i.test(line) && musicActive)
    || /^(?:previous|prev|last|back)\s+(?:song|track|video)$/i.test(line)
    || /^(?:play|go to|go back to)\s+(?:the\s+)?(?:previous|last|prev)\s+(?:song|track|video)$/i.test(line)
    || /^go\s+back\s+a\s+(?:song|track|video)$/i.test(line);
  if (wantsNext || wantsPrev) {
    if (!hasMusic || typeof music.next !== 'function') return noMusic();
    const dir = wantsNext ? 1 : -1;
    if (snap && snap.youtube?.active) {
      if (Number(snap.youtube.count) < 2 && snap.youtube.kind !== 'playlist') {
        return result('This is one YouTube video, so there is no other song to skip to. Give me a YouTube playlist link for next and previous.', { undoable: false });
      }
      try { music.next(dir); } catch { return noMusic(); }
      return result(dir > 0 ? 'Skipping to the next YouTube video.' : 'Going to the previous YouTube video.', { undoable: false });
    }
    if (!snap || (!snap.demo && !snap.connected)) return result('Nothing is playing right now.', { undoable: false });
    try { music.next(dir); } catch { return noMusic(); }
    const next = typeof music.snapshot === 'function' ? music.snapshot() : null;
    const now = next?.playback?.track?.title ? ` Now playing ${musicTrackText(next.playback)}.` : '';
    return result(`${dir > 0 ? 'Next song.' : 'Previous song.'}${now}`, { undoable: false });
  }

  // Now playing.
  if (/^(?:what(?:'s| is) playing|what(?:'s| is) (?:on|playing on) (?:the )?(?:music|turntable|player|youtube|spotify)|what(?:'s| is) this (?:song|track|music)|what song is (?:this|playing)|what track is (?:this|playing)|now playing|what music is playing|what(?:'s| is) on the turntable)$/i.test(line)) {
    if (pb && pb.track) {
      const status = pb.isPlaying ? 'playing' : 'paused';
      const extra = pb.source === 'demo' ? ' The demo mix is silent.' : '';
      return result(`${musicTrackText(pb)} on ${musicSourceText(pb)} is ${status}.${extra}`, { undoable: false });
    }
    if (yt.active) return result('YouTube is open, but nothing is playing yet.', { undoable: false });
    return result('Nothing is playing right now. Say “play music”, give me a YouTube link, or say “play the demo mix”.', { undoable: false });
  }

  // Music volume question.
  if (/^(?:what(?:'s| is)\s+)?(?:the\s+)?music\s+volume$/i.test(line)) {
    const cur = Math.round(Number(pb?.volumePercent ?? 72) || 0);
    return result(`Music volume is ${cur} percent.`, { undoable: false });
  }

  // YouTube without a link: “play something on youtube”.
  if (/^(?:play|put on|start|queue|listen to)\b/i.test(line) && /\byoutube\b/i.test(line)) {
    if (snap && snap.youtube?.active) {
      if (pb?.isPlaying) return result('YouTube is already playing.', { undoable: false });
      if (typeof music.play === 'function') { try { music.play(); } catch { /* fall through */ } }
      return result('Resuming YouTube.', { undoable: false });
    }
    return result('Give me the YouTube link to play, for example “play https://www.youtube.com/watch?v=dQw4w9WgXcQ”, or paste a playlist link in the Music tab.', { undoable: false });
  }

  return null;
}

/* ============================================================
   MAIN ENTRY
   ============================================================ */
export function processAssistantText(rawInput, options = {}) {
  const state = options.state;
  const api = options.api || {};
  const raw = String(rawInput ?? '').trim();
  if (!raw) return result('Say or type something, and I will take care of it.');
  const woken = stripWake(raw);
  if (!woken) return result(greetingReply(state));
  const cleaned = canonicalWords(loosenInput(woken));
  if (!cleaned) return result(greetingReply(state));
  const lower = cleaned.toLowerCase().replace(/[.!?]+$/, '').trim();
  let m;

  // Social openers and help can always interrupt a pending question.
  if (/^(?:thanks|thank you|thx|cheers|appreciate it)\b/i.test(lower) && cleaned.split(/\s+/).length <= 5) return result("You're welcome. Anything else?");
  if (/^(?:help|what can you do|what can i (?:say|ask|do)|commands?|show (?:me )?(?:the )?commands|how do i use (?:you|this)|what do you do)\??$/.test(lower)) return result(HELP_TEXT);
  if (/^(?:hi|hiya|hello|hey|yo|good (?:morning|afternoon|evening)|how are you|how(?:'s| is) it going|what(?:'s| is) up)\b/i.test(lower) && cleaned.split(/\s+/).length <= 4) return result(greetingReply(state));

  const pending = options.pending || null;
  if (pending) {
    const res = handlePending(cleaned, pending, state, api);
    if (res) return res;
  }

  if (!pending && /^(?:cancel|cancel that|never\s?mind|nevermind|forget it|nothing|no thanks)$/.test(lower)) {
    return result('Nothing to cancel. What would you like to do?');
  }

  // Two or more clear requests in one sentence ("add task X and log 2 glasses of water").
  if (!pending && !options._noSplit) {
    const parts = splitCompound(cleaned);
    if (parts.length > 1) {
      let nextPending = null;
      let anyChanged = false;
      let undoable = true;
      const replies = [];
      for (const part of parts) {
        const r = processAssistantText(part, { state, api, pending: nextPending, _noSplit: true });
        if (r.reply) replies.push(r.reply);
        if (r.changed) anyChanged = true;
        if (r.undoable === false) undoable = false;
        nextPending = r.pending || null;
        if (nextPending) break;
      }
      return result(replies.join('\n'), { changed: anyChanged, undoable, pending: nextPending });
    }
  }

  // Open a book from the shelf: “open up the book Plant Bio”, “open my Plant Bio book”, “open the book”.
  {
    const bookTarget = bookOpenTarget(cleaned);
    if (bookTarget !== null) return openBookByTitle(bookTarget, state, api);
  }

  // USABO Biology course: open the course, lessons, review, checkpoints, guidebook, notes, goal and progress.
  {
    const bioRes = handleBioCommand(cleaned, lower, state, api);
    if (bioRes) return bioRes;
  }

  // Navigation
  if ((m = cleaned.match(/^(?:open|go to|goto|take me to|switch to|view|navigate to)\s+(.+)$/i))
    || (m = cleaned.match(/^show\s+(?:me\s+)?(?:the\s+|my\s+)?(insights|calendar|study|gym|money|journal|books|notes|goals|habits(?:\s*(?:&|and)\s*wellness)?|web|settings|today|home|dashboard|garden|trophies)(?:\s+(?:page|view|section))?$/i))) {
    const view = viewForTarget(m[1]);
    if (view) {
      if (view === 'trophies') { if (api.openTrophies) api.openTrophies(); return result('Opening your garden and trophies.'); }
      if (view === 'focus-room') {
        if (api.openFocusRoom) {
          if (api.getView && api.getView() !== 'study' && api.navigate) api.navigate('study');
          api.openFocusRoom();
          return result('Opening the full-screen focus room.', { undoable: false });
        }
        api.navigate('study');
        return result('Opening Study. Tap Full screen to enter the focus room.', { undoable: false });
      }
      api.navigate(view);
      return result(`Opening ${VIEW_LABELS[view] || view} for you.`);
    }
  }

  // Music room and YouTube.
  {
    const musicRes = handleMusicCommand(cleaned, lower, state, api);
    if (musicRes) return musicRes;
  }

  // Today widgets and hero illustration commands.
  {
    const todayDisplay = handleTodayDisplayCommand(cleaned, lower, state, api);
    if (todayDisplay) return todayDisplay;
  }

  // Web page: list, add, remove, pin and open saved websites.
  {
    const webRes = handleWebCommand(cleaned, lower, state, api);
    if (webRes) return webRes;
  }

  // Extra planner commands: batch postpone, weekly wins, due counts, top task, weekend and dates.
  {
    const moreRes = handleMoreCommand(cleaned, lower, state, api);
    if (moreRes) return moreRes;
  }

  // Read-only questions
  // New skill pack queries (briefings, recaps, streaks, budgets, records and more).
  {
    const skillQuery = handleSkillQuery(cleaned, lower, state, api);
    if (skillQuery) return skillQuery;
    const extraQuery = handleExtrasQuery(cleaned, lower, state, api);
    if (extraQuery) return extraQuery;
  }
  // Free-form “help me …”, “can you help …” and unknown help topics: hand them to the AI.
  if (/^(?:help(?:\s+me)?|can\s+you\s+help(?:\s+me)?|could\s+you\s+help(?:\s+me)?|assist(?:\s+me)?|guide\s+me)\b/i.test(lower)) {
    return result('I can help with that when Jarvis AI is on. For planner commands, say “help” or “help with <topic>”.', { understood: false });
  }
  if (/^(?:what(?:'s| is) overdue|what(?: are)? (?:my )?overdue|overdue (?:tasks|to-?dos?|todos)|show (?:me )?(?:my )?overdue(?: tasks| to-?dos?)?|any overdue)\??$/.test(lower)) return queryOverdue(state);
  if (/^(?:what did i (?:finish|complete|check off|get done)(?: today)?|what(?:'s| is) (?:done|completed|finished)(?: today)?|(?:show|list)(?: me)? (?:my |the )?(?:completed|finished|done) (?:tasks|to-?dos?|todos)|completed tasks|done tasks|finished tasks)\??$/.test(lower)) return queryCompletedTasks(state);
  if (/^(?:what(?:'s| is) (?:on|happening|planned|scheduled) (?:this|the next|next|coming) week|what does (?:my|the) week (?:look like|have)|what(?:'s| is) my week(?: look like)?|show (?:me )?(?:my|the) week(?: ahead)?|week ahead|my week)\??$/.test(lower)) return queryWeek(state);
  if (/^(?:what(?:'s| is) my next (?:event|appointment|meeting|class)|when(?:'s| is) my next (?:event|appointment|meeting|class|exam)|next event|next appointment|upcoming events?|what(?:'s| is) (?:coming up|next)(?: on my calendar| in my calendar)?|what(?:'s| is) next on my calendar)\??$/.test(lower)) return queryNextEvent(state);
  if (/^(?:what(?:'s| was) my last workout|when did i last (?:work out|workout|train|exercise)|last workout|latest workout|show (?:me )?my last workout)\??$/.test(lower)) return queryLastWorkout(state);
  if (/^(?:what did i (?:write|journal)(?: about)?(?: today)?|what(?:'s| is) in (?:my |today'?s? )?(?:journal|journal entry|journal page)|read (?:me )?(?:my |today'?s? )?(?:journal|journal entry|journal page)|journal entry|today'?s? journal(?: entry| page)?|my journal(?: entry| page)?)\??$/.test(lower)) return queryJournal(state);
  if (/^(?:what(?:'s| are)? (?:in )?my notes|list (?:my |the |all )?notes|what does my notes? say|show (?:me )?all (?:my )?notes)\??$/.test(lower)) return queryNotes(state);
  if (/^(?:what(?:'s| are)? my trophies|what trophies (?:do i have|have i (?:got|unlocked|earned))|my trophies|trophy (?:list|progress|status)|how many trophies(?: do i have)?|which trophies(?: do i have)?)\??$/.test(lower)) return queryTrophies(state);
  if (/^(?:what(?:'s| are)? my (?:rhythms?|targets?|settings|preferences)|show (?:me )?(?:my |the )?(?:settings|rhythms|targets)|my (?:rhythms?|targets?|settings|preferences))\??$/.test(lower)) return querySettings(state);
  if (/^(?:what books do i (?:have|own)|list (?:my |all )?books|show (?:me )?(?:my |the )?(?:books|bookshelf|library)|my (?:books|bookshelf|library|shelf))\??$/.test(lower)) return queryAllBooks(state);
  if ((m = lower.match(/^(?:how much (?:did|have) i (?:spend|spent)|how much did i pay|what did i spend|what did i pay for)\s+(?:on|for)\s+(.+?)(?:\s+this month|\s+in total)?\??$/))) return querySpendingOn(m[1], state);
  if (/^(?:what(?:'s| is) due(?: today| tomorrow)?|what(?:'s| is) coming up)\??$/.test(lower)) return querySchedule(state, /tomorrow/.test(lower) ? 'tomorrow' : 'today');
  if (/^(?:what(?:'s| are)?\s+(?:my\s+)?(?:open\s+|pending\s+|remaining\s+)?(?:tasks|to-?dos?|todos|to do list|to-?do list)|what do i (?:have|need) to do|what(?:'s| is) due(?: today| tomorrow| next)?|show(?: me)? (?:my |the )?(?:tasks|to-?dos?|todos|open tasks)|list (?:my |the )?(?:tasks|to-?dos?|todos)|(?:any|my) tasks)\??$/.test(lower)) return queryTasks(state);
  if (/^(?:what(?:'s| is) (?:on|happening|scheduled|planned)|what(?:'s| is) on (?:my )?calendar|what do i have(?: planned| scheduled)?|what have i got|what does my (?:day|schedule) look like|what(?:'s| is) my (?:day|schedule)(?: look like)?|show (?:me )?(?:my|the) schedule|my schedule)\b/.test(lower)) return querySchedule(state, /tomorrow/.test(lower) ? 'tomorrow' : /yesterday/.test(lower) ? 'yesterday' : 'today');
  if (/^(?:how (?:much|many)(?: minutes| hours| time)? (?:have i |did i |do i )?stud(?:y|ied)|how(?:'s| is) my study(?:ing)?|study (?:stats|summary|progress|status)|how much time have i (?:spent )?studying)\b/.test(lower)) return queryStudy(state);
  if (/^(?:how (?:much|many) water|how many glasses(?: of water)?|water (?:progress|status|today|intake)|my water)\b/.test(lower)) return queryWater(state);
  if (/^(?:how (?:much|many hours?) (?:did i |have i )?(?:sleep|slept)|how(?:'s| is) my sleep|sleep (?:status|today|last night)|my sleep)\b/.test(lower)) return querySleep(state);
  if (/^(?:what(?:'s| is) my (?:level|xp|experience|streak|progress)|level|xp|streak|how (?:many|much) xp(?: do i have)?|how am i doing|what level am i)\b/.test(lower)) return queryLevel(state);
  if (/^(?:what(?:'s| is) my (?:budget|spending|expenses|money)|budget|how much (?:have i|did i|do i) (?:spent|spend)|how much (?:money )?(?:is )?left|what(?:'s| is) left(?: in| of)?(?: my)? budget|monthly spending|spending this month|my budget|my spending|my expenses)\b/.test(lower)) return queryMoney(state);
  if (/^(?:what(?:'s| are) my (?:habits|rituals)|which (?:habits|rituals)|did i (?:do|finish|complete)(?: my)? (?:habits|rituals)|habit (?:status|list|progress)|my habits|my rituals|habits)\b/.test(lower)) return queryHabits(state);
  if (/^(?:(?:what(?:'s| are)?\s+)?(?:flashcards?|cards?|decks?)\s+(?:due|to review|status|progress)|what(?:'s| is) due (?:in|for) (?:my )?(?:decks?|flashcards?|cards?)|my decks|flashcard (?:status|progress)|what cards are due)\b/.test(lower)) return queryCards(state);
  if (/^(?:what am i reading|what(?:'s| is) on my (?:shelf|nightstand)|my (?:books|reading)(?: list| progress| status)?|reading (?:list|progress|status)|how many books)\b/.test(lower)) return queryReading(state);
  if (/^(?:what(?:'s| are) my goals|my goals|goal (?:list|progress|status))\b/.test(lower)) return queryGoals(state);
  if (/^(?:how many workouts|how(?:'s| is) my gym|gym (?:progress|stats|status|this week)|workouts? (?:this week|progress|stats|status)|my workouts)\b/.test(lower)) return queryGym(state);
  if (/^(?:what(?:'s| is) my name|who am i|do you know my name)\??$/.test(lower)) {
    const name = String(state.profile?.name || '').trim();
    return result(name ? `You are ${name}.` : 'You have not told me your name yet. Say “call me <name>” and I will remember.');
  }
  if (/^(?:what(?:'s| is) the (?:time|date)|what time is it|what(?:'s| is) today(?:'s date)?)\??$/.test(lower)) {
    const t = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit' }).format(new Date());
    return result(`It is ${t} on ${fmtLongDate(todayKey())}.`);
  }

  // Theme
  let tm = cleaned.match(/^(?:switch|change|set|apply|use|make)\s+(?:the\s+)?(?:theme|colour scheme|color scheme|mode)\s+(?:to\s+|as\s+)?(.+)$/i)
    || cleaned.match(/^(?:switch|change|go)\s+to\s+(?:the\s+)?(.+?)\s+(?:theme|mode)$/i)
    || cleaned.match(/^(?:use|apply|set)\s+(?:the\s+)?(.+?)\s+(?:theme|mode)$/i)
    || cleaned.match(/^(dark|light|midnight|cream|sage|plum|mocha)\s+mode$/i);
  if (tm && /^(?:focus|deep(?:\s+work)?|break|custom)$/i.test(String(tm[1] || '').trim())) tm = null; // timer mode, not a theme
  if (tm) {
    const target = tm[1].toLowerCase();
    let id = null;
    if (/\b(dark|midnight|night|black)\b/.test(target)) id = 'midnight';
    else if (/\b(light|cream|default|linen)\b/.test(target)) id = 'cream';
    else if (/\b(sage|green|herb|garden)\b/.test(target)) id = 'sage';
    else if (/\b(plum|purple|pink|evening)\b/.test(target)) id = 'plum';
    else if (/\b(mocha|brown|coffee|morning)\b/.test(target)) id = 'mocha';
    const theme = THEMES.find((x) => x.id === id);
    if (!theme) return result('I know these themes: Cream, Sage, Plum, Mocha and Midnight. For example, “set theme to midnight”.');
    api.perform((s) => { s.profile.theme = theme.id; s.profile.accent = ''; });
    return result(`Theme set to ${theme.name}.`, { changed: true });
  }
  if (/^(?:cycle|switch|change|next|toggle)\s+(?:the\s+)?theme\b/i.test(cleaned) || /^next theme$/i.test(lower)) {
    const idx = THEMES.findIndex((x) => x.id === state.profile?.theme);
    const next = THEMES[(idx + 1) % THEMES.length];
    api.perform((s) => { s.profile.theme = next.id; s.profile.accent = ''; });
    return result(`Theme changed to ${next.name}.`, { changed: true });
  }

  // Rhythms, budget, currency, weight unit, accent and other settings
  const settingsRes = handleSettingsCommand(cleaned, state, api);
  if (settingsRes) return settingsRes;

  // Export, import hint and weekly reset
  if (/^(?:export|download|back ?up)\s+(?:my\s+|all\s+)?(?:data|planner|everything|backup)(?:\s+as\s+(?:a\s+)?(?:json|file|backup))?$/i.test(cleaned)) {
    if (api.exportData) { api.exportData(); return result('Exporting your planner as a backup file.'); }
    return result('Open Settings and tap Export everything to save a backup.');
  }
  if (/^(?:import|restore)\s+(?:a\s+|my\s+|from\s+a\s+)?(?:backup|data|planner|file)$/i.test(cleaned)) {
    if (api.navigate) api.navigate('settings');
    return result('Opening Settings. Tap “Import a backup” and pick your backup file.');
  }
  if (/^(?:start|begin|do|open|take)\s+(?:a\s+|my\s+|the\s+)?(?:weekly\s+)?reset(?:\s+now)?$/i.test(cleaned) || /^weekly reset$/i.test(lower)) {
    if (api.openReset) { api.openReset(); return result('Opening the weekly reset. Three gentle questions.'); }
    return result('Open the weekly reset from the Today page when you are ready.');
  }

  // Name
  if ((m = cleaned.match(/^(?:call me|my name is|you can call me)\s+(.+)$/i))) {
    const name = cleanPunct(m[1]).slice(0, 30);
    if (!name) return result('What name should I call you?');
    api.perform((s) => { s.profile.name = name; });
    return result(`Lovely to meet you, ${name}. I will use that name from now on.`, { changed: true });
  }

  // Breathing reset
  if (/^(?:start|begin|do|take)\s+(?:a\s+|the\s+)?(?:breathing(?:\s+(?:exercise|reset))?|breath(?:ing)?\s+reset|60[- ]?second reset|breathe)\b/i.test(cleaned) || /^breathe$/i.test(lower)) {
    if (api.getView && api.getView() !== 'habits') api.navigate('habits');
    if (api.startBreathing) api.startBreathing();
    return result('Starting the 60-second breathing reset. Four rounds, in and out.', { changed: true, undoable: false });
  }

  // Focus timer
  const timerRes = handleTimerCommand(cleaned, state, api);
  if (timerRes) return timerRes;

  // Books: total pages and want-to-read shelf
  if ((m = cleaned.match(/^(?:set|change|update)\s+(?:the\s+)?(?:total\s+)?pages?(?:\s+(?:of|for))?\s+(?:the\s+book\s+)?(.+?)\s+to\s+(\d+)\s*(?:pages?)?$/i))
    || (m = cleaned.match(/^(?:set|change|update)\s+(?:the\s+)?book\s+(.+?)\s+to\s+(\d+)\s+pages?$/i))) {
    const q = cleanPunct(stripQuotes(m[1]).replace(/^the\s+book\s+/i, ''));
    const total = clamp(Math.round(Number(m[2])), 1, 100000);
    const book = matchItem(state.books || [], q, (b) => b.title, 0.5);
    if (!book) {
      const created = { id: uid('b'), title: cap(q), author: '', totalPages: total, currentPage: 0, status: 'want', color: BOOK_COLORS[(state.books || []).length % BOOK_COLORS.length], startedAt: null, finishedAt: null };
      api.perform((s) => { s.books = s.books || []; s.books.push(created); });
      return result(`Added “${created.title}” to your shelf with ${fmtNum(total)} pages.`, { changed: true });
    }
    api.perform((s) => { const b = s.books.find((x) => x.id === book.id); if (b) { b.totalPages = total; if ((Number(b.currentPage) || 0) > total) b.currentPage = total; } });
    return result(`“${book.title}” is now ${fmtNum(total)} pages long.`, { changed: true });
  }
  if ((m = cleaned.match(/^(?:mark|put|move|set)\s+(.+?)\s+(?:as\s+|to\s+|on\s+|in\s+)?(?:my\s+|the\s+)?(?:want[- ]to[- ]read|wish\s?list|want\s+list)(?:\s+(?:shelf|list))?$/i))) {
    const q = cleanPunct(stripQuotes(m[1]));
    const book = matchItem(state.books || [], q, (b) => b.title, 0.5);
    if (!book) return result(`I could not find a book matching “${q}” on your shelf.`);
    if (book.status === 'want') return result(`“${book.title}” is already on your want-to-read shelf.`);
    api.perform((s) => { const b = s.books.find((x) => x.id === book.id); if (b) { b.status = 'want'; b.startedAt = null; b.finishedAt = null; b.updatedAt = Date.now(); } });
    return result(`Moved “${book.title}” to your want-to-read shelf.`, { changed: true });
  }
  // Books
  if ((m = cleaned.match(/^(?:i\s+)?(?:read|logged?|finished)\s+(\d+)\s+pages?(?:\s+(?:of|in|from)\s+(.+))?$/i))
    || (m = cleaned.match(/^(?:log|add|record)\s+(\d+)\s+pages?(?:\s+(?:of|in|from|to)\s+(.+))?$/i))) {
    return logPages(Number(m[1]), (m[2] || '').trim(), state, api);
  }
  if ((m = cleaned.match(/^(?:i\s+)?finished\s+reading\s+(.+)$/i))) {
    const bm = bestMatch(readingBooks(state), m[1], (b) => b.title, 0.5) || bestMatch(state.books || [], m[1], (b) => b.title, 0.6);
    if (!bm) return result(`I could not find a book matching “${m[1]}” on your shelf.`);
    if (bm.item.status === 'finished') return result(`You already finished “${bm.item.title}”.`);
    if (bm.item.status !== 'reading') return result(`“${bm.item.title}” is not marked as reading yet. Say “start reading ${bm.item.title}” first.`);
    return finishBookItem(bm.item, state, api);
  }
  if ((m = cleaned.match(/^(?:add|start|begin|create|new)\s+(?:a\s+|an\s+|new\s+)?book\s+(.+)$/i))) return addOrStartBook(m[1], {}, state, api);
  if ((m = cleaned.match(/^start reading\s+(.+)$/i))) return addOrStartBook(m[1], {}, state, api);
  if ((m = cleaned.match(/^(?:i\s+)?want to read\s+(.+)$/i))) return addOrStartBook(m[1], { want: true }, state, api);
  if ((m = cleaned.match(/^add\s+(.+?)\s+to\s+(?:my\s+)?(?:bookshelf|reading list|books)\s*$/i))) return addOrStartBook(m[1], { want: true }, state, api);

  // Workouts
  const weightUnitNow = state.profile?.weightUnit || 'kg';
  if ((m = cleaned.match(/^(?:add|log|record)\s+(.+?)\s+(?:to|in)\s+(?:my\s+|the\s+)?(?:last\s+|latest\s+|most recent\s+)?workout(?:\s+(.+))?$/i))) {
    const specs = parseExerciseSpecs(m[1].trim(), weightUnitNow);
    if (specs) {
      const q = cleanPunct(stripQuotes(m[2] || ''));
      const workout = (!q || /^(?:last|latest|most recent)$/i.test(q)) ? latestWorkout(state.workouts) : matchItem(state.workouts || [], q, (w) => w.name, 0.5);
      if (!workout) return result(q ? `I could not find a workout matching “${q}”.` : 'You have no workouts logged yet. Say “log workout push day 45 minutes” first.');
      api.perform((s) => { const w = s.workouts.find((x) => x.id === workout.id); if (w) { w.exercises = w.exercises || []; w.exercises.push(...specs); } });
      return result(`Added ${specs.length} exercise${specs.length === 1 ? '' : 's'} to “${workout.name}”: ${specs.map((e) => `${e.name} ${e.sets.length}×${e.sets[0].reps}`).join(', ')}.`, { changed: true });
    }
  }
  if ((m = cleaned.match(/^(?:set|change|update)\s+(?:the\s+)?(?:duration|length|time)\s+(?:of\s+|for\s+)?(?:the\s+|my\s+)?(?:last\s+|latest\s+)?workout(?:\s+(.+?))?\s+to\s+(.+)$/i))
    || (m = cleaned.match(/^(?:set|change|update)\s+(?:the\s+|my\s+)?(?:last\s+|latest\s+)?workout\s+(?:duration|length|time)\s+to\s+(.+)$/i))
    || (m = cleaned.match(/^(?:set|change|update)\s+(?:the\s+|my\s+)?workout(?:\s+(.+?))?\s+(?:duration|length|time)\s+to\s+(.+)$/i))) {
    let q = '', minsText = '';
    if (m[2] !== undefined) { q = m[1] || ''; minsText = m[2]; } else { minsText = m[1] || ''; }
    const mins = extractMinutes(minsText) || extractNumber(minsText);
    if (!mins || mins < 1 || mins > 600) return result('How long was the workout? Give minutes between 1 and 600. For example, “set workout duration to 45 minutes”.');
    q = cleanPunct(stripQuotes(q));
    const w = (!q || /^(?:last|latest|most recent)$/i.test(q)) ? latestWorkout(state.workouts) : matchItemStrict(state.workouts || [], q, (x) => x.name, 0.6);
    if (!w) return result(q ? `I could not find a workout matching “${q}”.` : 'You have no workouts logged.');
    const duration = clamp(Math.round(mins), 1, 600);
    api.perform((s) => { const x = s.workouts.find((y) => y.id === w.id); if (x) x.durationMin = duration; });
    return result(`“${w.name}” is now ${duration} minute${duration === 1 ? '' : 's'}.`, { changed: true });
  }
  const wParsed = parseWorkoutText(cleaned, weightUnitNow);
  if (wParsed) {
    if (!wParsed.name) {
      if (wParsed.minutes && /^(?:i\s+)?(?:worked out|exercised|did (?:a\s+)?workout|had (?:a\s+)?workout|went to the gym|trained)\b/i.test(cleaned)) {
        return createWorkout('Workout', wParsed.minutes, state, api, null, wParsed.exercises);
      }
      return result('What workout did you do? For example, “push day” or “yoga”.', { pending: { kind: 'workout', minutes: wParsed.minutes || null } });
    }
    return createWorkout(wParsed.name, wParsed.minutes, state, api, null, wParsed.exercises);
  }

  // Expenses
  if (/^(?:i\s+)?(?:spent|paid)\b/i.test(cleaned)) {
    const rawRest = cleaned.replace(/^(?:i\s+)?(?:spent|paid)\s+/i, '');
    const day = extractExpenseDay(rawRest);
    const p = parseAmountAndTitle(day.text);
    if (!p.amount) return result('How much did it cost? Tell me a number, like 12 or 12.50.', { pending: { kind: 'expense', amount: null, title: p.title, category: p.category, date: day.date } });
    if (!p.title) return result('What was it for? For example, lunch or groceries.', { pending: { kind: 'expense', amount: p.amount, title: '', category: p.category, date: day.date } });
    return createExpense(p.amount, p.title, state, api, p.category, day.date);
  }
  if ((m = cleaned.match(/^(?:i\s+)?(?:bought|purchased)\s+(.+?)\s+(?:for|at)\s+(.+)$/i))) {
    const p = parseAmountAndTitle(m[2]);
    const title = cleanPunct(m[1].replace(/^(?:a|an|some|the)\s+/i, ''));
    if (p.amount) return createExpense(p.amount, title, state, api, p.category);
    return result('How much did it cost? Tell me a number, like 12 or 12.50.', { pending: { kind: 'expense', amount: null, title: cap(title), category: p.category } });
  }
  if ((m = cleaned.match(/^(?:log|add|record|enter)\s+(?:an?\s+)?expense\b\s*(?:for\s+|on\s+)?[:\-]?\s*(.*)$/i))) {
    const day = extractExpenseDay((m[1] || '').trim());
    const p = parseAmountAndTitle(day.text);
    if (!p.amount && !p.title) return result('How much was it, and what was it for? For example: “12 on lunch”.', { pending: { kind: 'expense', amount: null, title: '', category: p.category, date: day.date } });
    if (!p.amount) return result('How much did it cost? Tell me a number, like 12 or 12.50.', { pending: { kind: 'expense', amount: null, title: p.title, category: p.category, date: day.date } });
    if (!p.title) return result('What was it for? For example, lunch or groceries.', { pending: { kind: 'expense', amount: p.amount, title: '', category: p.category, date: day.date } });
    return createExpense(p.amount, p.title, state, api, p.category, day.date);
  }

  // Water
  if ((m = cleaned.match(/^(?:set|change|mark)\s+(?:my\s+)?water(?:\s+intake)?\s+(?:to\s+)?(\d+)\s*(?:glasses?)?$/i))) {
    const today = todayKey();
    const next = clamp(Math.round(Number(m[1])), 0, 8);
    const res = api.perform((s) => { s.wellness = s.wellness || { water: {}, sleep: {}, breathing: {} }; s.wellness.water = s.wellness.water || {}; s.wellness.water[today] = next; }, { active: next > 0, xp: next >= 8 ? 10 : 0, key: `water:${today}` });
    return result(`Water set to ${next} of 8 glasses today.${next >= 8 ? ' Beautifully hydrated.' : ''}${xpNote(res)}`, { changed: true });
  }
  const WATER_WORDS = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, couple: 2, few: 3 };
  let waterCount = null;
  let wm = cleaned.match(/^(?:i\s+)?(?:drank|drink|had)\s+(\w+)\s+(?:glasses?|cups?)\s+(?:of\s+)?water\b/i)
    || cleaned.match(/^(?:log|add|record)\s+(\w+)\s+(?:glasses?|cups?)\s+(?:of\s+)?water\b/i);
  if (wm) waterCount = WATER_WORDS[wm[1].toLowerCase()] ?? (/^\d+$/.test(wm[1]) ? Number(wm[1]) : null);
  if (waterCount == null) {
    const wm2 = cleaned.match(/^(?:log|add|record)\s+water(?:\s+(?:intake\s+)?(\d+))?\s*$/i)
      || cleaned.match(/^(?:i\s+)?(?:drank|had)\s+(?:some\s+)?water\s*$/i)
      || cleaned.match(/^water\s*[:\-]?\s*(\d+)\s*$/i);
    if (wm2) waterCount = wm2[1] ? Number(wm2[1]) : 1;
  }
  if (waterCount != null) {
    if (!waterCount || waterCount <= 0) return result('Tell me how many glasses, like “I drank 2 glasses of water”.');
    const today = todayKey();
    const current = Number(state.wellness?.water?.[today]) || 0;
    const next = Math.min(8, current + waterCount);
    const res = api.perform((s) => { s.wellness = s.wellness || { water: {}, sleep: {}, breathing: {} }; s.wellness.water = s.wellness.water || {}; s.wellness.water[today] = next; }, { active: next > 0, xp: next >= 8 ? 10 : 0, key: `water:${today}` });
    return result(`Logged ${waterCount} glass${waterCount === 1 ? '' : 'es'} of water. You are at ${next} of 8 today.${next >= 8 ? ' Beautifully hydrated.' : ''}${xpNote(res)}`, { changed: true });
  }

  // Sleep
  if ((m = cleaned.match(/^(?:i\s+)?(?:slept|sleep)\s+(\d+(?:\.\d+)?)\s*(?:hours?|hrs?|h)\b/i))
    || (m = cleaned.match(/^(?:log|record|add|set)\s+(\d+(?:\.\d+)?)\s*(?:hours?|hrs?|h)\s+(?:of\s+)?sleep\b/i))
    || (m = cleaned.match(/^(?:log|record|add|set)\s+sleep\s*(?:for|to)?\s*[:\-]?\s*(\d+(?:\.\d+)?)\s*(?:hours?|hrs?|h)?\s*$/i))
    || (m = cleaned.match(/^sleep\s*[:\-]\s*(\d+(?:\.\d+)?)\s*(?:hours?|hrs?|h)?\s*$/i))) {
    const hours = clamp(round(Number(m[1]), 1), 0, 14);
    if (!hours) return result('How many hours did you sleep? For example, “I slept 7.5 hours”.');
    const today = todayKey();
    const res = api.perform((s) => { s.wellness = s.wellness || { water: {}, sleep: {}, breathing: {} }; s.wellness.sleep = s.wellness.sleep || {}; s.wellness.sleep[today] = hours; }, { active: true, xp: 5, key: `sleep:${today}` });
    return result(`Logged ${fmtNum(hours, 1)} hour${hours === 1 ? '' : 's'} of sleep for last night.${xpNote(res)}`, { changed: true });
  }

  // Study sessions
  const studyParsed = parseStudyLog(cleaned);
  if (studyParsed) {
    if (!studyParsed.minutes) {
      return result(`How many minutes did you study${studyParsed.subject ? ` ${studyParsed.subject}` : ''}?`, { pending: { kind: 'study', subject: studyParsed.subject || null } });
    }
    if (studyParsed.minutes < 1 || studyParsed.minutes > 600) return result('Choose a study length between 1 and 600 minutes.');
    return logStudySession(studyParsed.minutes, studyParsed.subject, state, api);
  }

  // Journal, gratitude and mood
  if ((m = cleaned.match(/^(?:write|add|save|log|update|put)\s+(?:something\s+)?(?:in|into|to)\s+(?:my\s+|the\s+)?journal\b[\s:\-]*(.*)$/i))
    || (m = cleaned.match(/^journal\b[\s:\-]+(.+)$/i))) {
    const content = (m[1] || '').trim();
    if (!content) return result('What would you like to write in today’s journal?', { pending: { kind: 'journal' } });
    return writeJournal({ text: content }, state, api);
  }
  if (/^(?:write|add|save|log)\s+(?:a\s+|an\s+)?journal\s+entry\b[\s:\-]*$/i.test(lower)) return result('What would you like to write in today’s journal?', { pending: { kind: 'journal' } });
  if ((m = cleaned.match(/^(?:i\s+am\s+|i'm\s+|i\s+feel\s+)?grateful\s+for\s+(.+)$/i)) || (m = cleaned.match(/^(?:gratitude|one small good thing)\s*[:\-]\s*(.+)$/i))) {
    return writeJournal({ gratitude: m[1] }, state, api);
  }
  if ((m = cleaned.match(/^(?:log|set|track|record)\s+(?:my\s+)?mood(?:\s+(?:as|to|is))?\s*[:\-]?\s*(.+)$/i))
    || (m = cleaned.match(/^my mood(?:\s+(?:is|feels?|was))?\s*[:\-]?\s*(.+)$/i))
    || (m = cleaned.match(/^mood\s*[:\-]\s*(.+)$/i))
    || (m = cleaned.match(/^(?:i\s+am|i'm)\s+feeling\s+(.+)$/i))) {
    const mood = moodFromText(m[1]);
    if (!mood) return result('I can log a mood from 1 to 5, or a word like low, tender, okay, good or bright.');
    return writeJournal({ mood }, state, api);
  }

  // Energy
  if ((m = cleaned.match(/^(?:log|set|record|track)\s+(?:my\s+)?energy(?:\s+level)?(?:\s+(?:as|to|is))?\s*[:\-]?\s*(.+)$/i))
    || (m = cleaned.match(/^my energy(?:\s+(?:is|was|feels?))?\s*[:\-]?\s*(.+)$/i))) {
    const val = energyFromText(m[1]);
    if (!val) return result('I can log energy from 1 to 5, or a word like low, medium or high.');
    return writeJournal({ energy: val }, state, api);
  }

  // Notes: append, pin, unpin and read
  if ((m = cleaned.match(/^(?:add|append|write)\s+(.+?)\s+to\s+(?:my\s+|the\s+)?note\s+(?:called\s+|titled\s+|named\s+)?(.+)$/i))) {
    return appendToNoteByName(m[2], m[1], state, api);
  }
  if ((m = cleaned.match(/^(?:add|append)\s+to\s+(?:my\s+|the\s+)?note\s+(?:called\s+|titled\s+|named\s+)?(.+?)\s*[:=]\s*(.+)$/i))) {
    return appendToNoteByName(m[1], m[2], state, api);
  }
  if ((m = cleaned.match(/^(?:add|append)\s+to\s+(?:my\s+|the\s+)?note\s+(?:called\s+|titled\s+|named\s+)?(.+)$/i))) {
    return appendToNoteByName(m[1], '', state, api);
  }
  if ((m = cleaned.match(/^pin\s+(?:the\s+|my\s+)?(?:note\s+)?(.+)$/i))) return setNotePinned(m[1], true, state, api);
  if ((m = cleaned.match(/^unpin\s+(?:the\s+|my\s+)?(?:note\s+)?(.+)$/i))) return setNotePinned(m[1], false, state, api);
  if ((m = cleaned.match(/^(?:read|open|what(?:'s| is) in|what does)\s+(?:the\s+|my\s+)?note\s+(?:called\s+|titled\s+|named\s+)?(.+?)(?:\s+say)?\??$/i))) return readNoteByName(m[1], state);

  // Notes
  if ((m = cleaned.match(/^(?:add|create|write|make|save|take|new|jot)\s+(?:down\s+)?(?:a\s+|an\s+|new\s+)?note\b(?!\s+(?:to|on|for)\s+(?:(?:the|my|a)\s+)?(?:(?:last|latest|recent|current|new)\s+)?(?:task|to-?do|todo|event|appointment|meeting|workout|exercise|session|habit|goal|book|deck|bill|subscription|website|web\s?site|site|bookmark|link)\b)\s*(?:called|titled|named)?\s*[:\-]?\s*(.*)$/i))
    || (m = cleaned.match(/^note\s*[:\-]\s*(.+)$/i))) {
    const content = (m[1] || '').trim();
    if (!content) return result('What should the note say?', { pending: { kind: 'note' } });
    const res = saveNoteFromContent(content, state, api);
    return res || result('What should the note say?', { pending: { kind: 'note' } });
  }

  // Goals
  if ((m = cleaned.match(/^(?:complete|finish|achieve)\s+(?:the\s+|my\s+)?goal\s+(.+?)(?:\s+(?:as\s+)?(?:done|complete|completed))?$/i))
    || (m = cleaned.match(/^(?:mark|set)\s+(?:the\s+|my\s+)?goal\s+(.+?)\s+(?:as\s+)?(?:done|complete|completed)$/i))) {
    const q = cleanPunct(stripQuotes(m[1]));
    const goal = findGoal(m[1], state);
    if (!goal) return result(`I could not find a goal matching “${q}”.${(state.goals || []).length ? ` Your goals: ${state.goals.map((g) => g.title).join(', ')}.` : ''}`);
    if (goal.completed) return result(`“${goal.title}” is already complete.`);
    const target = Number(goal.target) || 0;
    const res = api.perform((s) => { const g = s.goals.find((x) => x.id === goal.id); if (g) { if (target > 0) g.current = target; g.completed = true; g.completedAt = Date.now(); } }, { active: true, xp: 50, key: `goal-complete:${goal.id}` });
    return result(`Goal complete: “${goal.title}”. Well done.${xpNote(res)}`, { changed: true });
  }
  if ((m = cleaned.match(/^(?:set|change|update)\s+(?:the\s+)?(?:goal\s+)?target\s+(?:of|for)\s+(?:my\s+|the\s+)?(?!\s*(?:habit|ritual)\b)(.+?)(?:\s+goal)?\s+to\s+(.+)$/i))
    || (m = cleaned.match(/^(?:set|change|update)\s+(?:my\s+|the\s+)?goal\s+(.+?)\s+target\s+to\s+(.+)$/i))) {
    const q = cleanPunct(stripQuotes(m[1])).replace(/\s+goal$/i, '');
    const goal = findGoal(m[1], state);
    if (!goal) return result(`I could not find a goal matching “${q}”.`);
    const n = extractNumber(m[2]);
    if (!n || n <= 0) return result(`What number would feel like success for “${goal.title}”?`);
    const nextTarget = Math.round(n * 100) / 100;
    const done = (Number(goal.current) || 0) >= nextTarget;
    const was = !!goal.completed;
    let res;
    if (done && !was) res = api.perform((s) => { const g = s.goals.find((x) => x.id === goal.id); if (g) { g.target = nextTarget; g.completed = true; g.completedAt = Date.now(); } }, { active: true, xp: 50, key: `goal-complete:${goal.id}` });
    else res = api.perform((s) => { const g = s.goals.find((x) => x.id === goal.id); if (g) { g.target = nextTarget; if (!done) { g.completed = false; g.completedAt = null; } } });
    return result(`“${goal.title}” target is now ${fmtNum(nextTarget, 1)}${goal.unit ? ` ${goal.unit}` : ''}.${done && !was ? ' Goal complete! Well done.' : ''}${xpNote(res)}`, { changed: true });
  }
  if ((m = cleaned.match(/^(?:set|change|update)\s+(?:the\s+)?deadline\s+(?:of|for)\s+(?:my\s+|the\s+)?(.+?)(?:\s+goal)?\s+to\s+(.+)$/i))
    || (m = cleaned.match(/^(?:set|change|update)\s+(?:my\s+|the\s+)?goal\s+(.+?)\s+deadline\s+to\s+(.+)$/i))) {
    const q = cleanPunct(stripQuotes(m[1])).replace(/\s+goal$/i, '');
    const goal = findGoal(m[1], state);
    if (!goal) return result(`I could not find a goal matching “${q}”.`);
    const parsed = parseQuickCapture(cleanPunct(m[2]));
    if (!parsed.due) return result('When should that goal be done? For example, “December 31” or “in 30 days”.');
    api.perform((s) => { const g = s.goals.find((x) => x.id === goal.id); if (g) g.deadline = parsed.due; });
    return result(`Deadline for “${goal.title}” set to ${fmtDate(parsed.due, { month: 'long', day: 'numeric', year: 'numeric' })}.`, { changed: true });
  }
  if ((m = cleaned.match(/^(?:add|create|set|new|make|start)\s+(?:a\s+|an\s+|new\s+|myself\s+a\s+)?goal\b(?:\s+(?:to|of|for))?\s*[:\-]?\s*(.*)$/i))) {
    return startGoalFromText(m[1] || '', state, api);
  }
  if ((m = cleaned.match(/^(?:add|log|record|update|put)\s+((?!\d)[a-z][a-z\s-]*?)\s+(?:more\s+)?(?:([a-z]+)\s+)?(?:to|on|towards?)\s+(?:my\s+)?(.+?)\s+goal\b/i))) {
    const spokenAmt = findNumberPhrase(m[1]);
    if (spokenAmt && spokenAmt.value > 0) {
      const goalM = bestMatch(state.goals || [], m[3], (g) => `${g.title} ${g.unit || ''} ${g.category || ''}`, 0.4);
      if (goalM) {
        let delta = spokenAmt.value;
        const givenUnit = String(m[2] || '').toLowerCase();
        const goalUnit = String(goalM.item.unit || '').toLowerCase();
        if (/^min/.test(givenUnit) && /^hour/.test(goalUnit)) delta = round(delta / 60, 2);
        else if (/^hour|^hr/.test(givenUnit) && /^min/.test(goalUnit)) delta = delta * 60;
        return applyGoalProgress(goalM.item, delta, state, api);
      }
    }
  }
  if ((m = cleaned.match(/^(?:add|log|record|update|put)\s+\+?(\d+(?:\.\d+)?)(?:\s+more)?(?:\s+[a-z]+)?\s+(?:to|on|towards?)\s+(?:my\s+)?(.+?)\s+goal\b/i))) {
    const goalM = bestMatch(state.goals || [], m[2], (g) => `${g.title} ${g.unit || ''} ${g.category || ''}`, 0.4);
    if (!goalM) return result(`I could not find a goal matching “${m[2]}”.${(state.goals || []).length ? ` Your goals: ${state.goals.map((g) => g.title).join(', ')}.` : ''}`);
    return applyGoalProgress(goalM.item, Number(m[1]), state, api);
  }
  if ((m = cleaned.match(/^(?:log|add|record|update)\s+(?:my\s+)?progress\s+(?:on|to|for)\s+(?:my\s+)?(.+?)\s+goal(?:\s+(?:by|\+|of|to)\s*\+?(\d+(?:\.\d+)?))?$/i))) {
    const goalM = bestMatch(state.goals || [], m[1], (g) => `${g.title} ${g.unit || ''} ${g.category || ''}`, 0.4);
    if (!goalM) return result(`I could not find a goal matching “${m[1]}”.`);
    if (!m[2]) return result(`How much progress should I add to “${goalM.item.title}”?`, { pending: { kind: 'goal_progress', goalId: goalM.item.id } });
    return applyGoalProgress(goalM.item, Number(m[2]), state, api);
  }

  // Every-area commands: bills, Big 3, repeat rules, workout fields, book progress and more.
  {
    const extraEdit = handleExtrasEdit(cleaned, lower, state, api);
    if (extraEdit) return extraEdit;
  }

  // Skill pack edits (due dates, times, priorities, duplicates, bulk actions, categories, budgets, notes, goals).
  {
    const skillEdit = handleSkillEdit(cleaned, lower, state, api);
    if (skillEdit) return skillEdit;
  }

  // To-dos
  // Several to-dos at once, reopen, priority, category and notes
  if ((m = cleaned.match(/^(?:add|create|new)\s+(?:these\s+|some\s+|multiple\s+|a\s+few\s+)?(?:tasks|to-?dos|todos)\b\s*[:\-]?\s*(.*)$/i))) {
    const content = (m[1] || '').trim();
    if (!content) return result('What should I add to your to-dos?', { pending: { kind: 'task' } });
    const parts = content.split(/\s*(?:;|,|\n)\s*/).map((x) => x.trim()).filter(Boolean);
    if (parts.length === 1) {
      const res = addTaskFromText(parts[0], state, api);
      return res || result('What should I add to your to-dos?', { pending: { kind: 'task' } });
    }
    const titles = [];
    for (const part of parts) {
      const parsed = parseQuickCapture(part);
      const title = cleanPunct(parsed.title);
      if (!title) continue;
      const task = { id: uid('t'), title, due: parsed.due, time: parsed.time, end: parsed.end || '', category: parsed.category || 'personal', priority: parsed.priority || 'medium', notes: '', done: false, createdAt: Date.now() };
      api.perform((s) => { s.tasks.push(task); });
      titles.push(title);
    }
    if (!titles.length) return result('What should the to-dos say?');
    return result(`Added ${titles.length} to-dos: ${titles.slice(0, 5).map((t) => `“${t}”`).join(', ')}${titles.length > 5 ? `, and ${titles.length - 5} more` : ''}.`, { changed: true });
  }
  if ((m = cleaned.match(/^(?:reopen|uncomplete)\s+(?:the\s+|my\s+)?(?:task|to-?do|todo)?\s*(.+)$/i))
    || (m = cleaned.match(/^uncheck\s+(?:the\s+|my\s+)?(?:task|to-?do|todo)\s+(.+)$/i))
    || (m = cleaned.match(/^(?:mark|set)\s+(?:the\s+)?(?:task|to-?do|todo)\s+(.+?)\s+(?:as\s+)?(?:not\s+done|open|incomplete|undone)$/i))) {
    const q = cleanPunct(stripQuotes(m[1])).replace(/\b(?:as\s+)?(?:not\s+done|open|incomplete|undone)$/i, '').trim();
    const found = matchItem((state.tasks || []).filter((t) => t.done), q, (t) => t.title, 0.55) || matchItem(state.tasks || [], q, (t) => t.title, 0.6);
    if (!found) return result(`I could not find a to-do matching “${q}”.`);
    if (!found.done) return result(`“${found.title}” is already open.`);
    api.perform((s) => { const t = s.tasks.find((x) => x.id === found.id); if (t) { t.done = false; t.completedAt = null; } });
    return result(`Reopened “${found.title}”.`, { changed: true });
  }
  if ((m = cleaned.match(/^(?:set|change|make|mark)\s+(?:the\s+)?(?:task|to-?do|todo)?\s*(.+?)\s+(?:as\s+|to\s+)?(high|medium|low|urgent|top)\s+priority$/i))
    || (m = cleaned.match(/^(?:set|change|make)\s+(?:the\s+)?(?:task|to-?do|todo)\s+(.+?)\s+priority\s+(?:to\s+|as\s+)?(high|medium|low|urgent|top)$/i))
    || (m = cleaned.match(/^(?:set|change)\s+(?:the\s+)?priority\s+(?:of|for)\s+(?:the\s+)?(?:task|to-?do|todo)?\s*(.+?)\s+to\s+(high|medium|low|urgent|top)$/i))) {
    const q = cleanPunct(stripQuotes(m[1]));
    const rawPrio = m[2].toLowerCase();
    const priority = /^(?:high|urgent|top)$/.test(rawPrio) ? 'high' : rawPrio === 'low' ? 'low' : 'medium';
    const task = matchItem(openTasksSorted(state), q, (t) => t.title, 0.55) || matchItem(state.tasks || [], q, (t) => t.title, 0.6);
    if (!task) return result(`I could not find a to-do matching “${q}”.`);
    api.perform((s) => { const t = s.tasks.find((x) => x.id === task.id); if (t) t.priority = priority; });
    return result(`“${task.title}” is now ${priority} priority.`, { changed: true });
  }
  if ((m = cleaned.match(/^(?:set|change|move|put|reassign)\s+(?:the\s+|my\s+)?(?:task|to-?do|todo)\s+(.+?)(?:\s+(?:category|tag))?\s+(?:to|into|in|under)\s+(?:the\s+)?(?:category\s+)?([A-Za-z]+)(?:\s+(?:category|tag))?$/i))
    || (m = cleaned.match(/^(?:set|change)\s+(?:the\s+)?category\s+(?:of|for)\s+(?:the\s+|my\s+)?(?:task|to-?do|todo)?\s*(.+?)\s+to\s+(.+)$/i))) {
    const cat = taskCategoryFromText(m[2]);
    if (cat) {
      const q = cleanPunct(stripQuotes(m[1]));
      const task = matchItem(openTasksSorted(state), q, (t) => t.title, 0.55) || matchItem(state.tasks || [], q, (t) => t.title, 0.6);
      if (!task) return result(`I could not find a to-do matching “${q}”.`);
      api.perform((s) => { const t = s.tasks.find((x) => x.id === task.id); if (t) t.category = cat; });
      return result(`“${task.title}” is now in ${TASK_CATEGORIES[cat].label}.`, { changed: true });
    }
  }
  if ((m = cleaned.match(/^(?:add|set)\s+(?:a\s+)?note\s+(?:to|on|for)\s+(?:the\s+)?(?:task|to-?do|todo)\s+(.+?)\s*[:=]\s*(.+)$/i))
    || (m = cleaned.match(/^(?:set|change|add)\s+(?:the\s+)?(?:task|to-?do|todo)\s+(.+?)\s+note\s+(?:to|as|:)\s*(.+)$/i))) {
    const q = cleanPunct(stripQuotes(m[1]));
    const noteText = String(m[2] || '').trim();
    const task = matchItem(openTasksSorted(state), q, (t) => t.title, 0.55) || matchItem(state.tasks || [], q, (t) => t.title, 0.6);
    if (!task) return result(`I could not find a to-do matching “${q}”.`);
    const append = /^add/i.test(cleaned);
    api.perform((s) => { const t = s.tasks.find((x) => x.id === task.id); if (t) t.notes = append && t.notes ? `${t.notes}\n${noteText}` : noteText; });
    return result(`Updated the note on “${task.title}”.`, { changed: true });
  }
  if ((m = cleaned.match(/^(?:add|create|new|make|put|jot down|note down)\s+(?:(?:a|an|new)\s+)?(?:(?:recurring|repeating)\s+)?(?:task|to-?do|todo|reminder|to-?do item)\b\s*(?:to\s+)?(?:(?:my|the)\s+(?:list|to-?do list))?\s*[:\-]?\s*(.*)$/i))) {
    const content = (m[1] || '').trim();
    if (!content) return result('What should I add to your to-dos?', { pending: { kind: 'task' } });
    const res = addTaskFromText(content, state, api);
    return res || result('What should I add to your to-dos?', { pending: { kind: 'task' } });
  }
  if ((m = cleaned.match(/^(?:remind me to|remind me about|remind me)\s+(.+)$/i))) {
    const res = addTaskFromText(m[1], state, api);
    return res || result('What should I remind you about?', { pending: { kind: 'task' } });
  }
  if ((m = cleaned.match(/^(?:add|put)\s+(.+?)\s+(?:to|on|onto)\s+(?:my\s+|the\s+)?(?:to-?do list|task list|list|tasks|to-?dos?)\s*$/i))) {
    const res = addTaskFromText(m[1], state, api);
    return res || result('What should I add to your to-dos?', { pending: { kind: 'task' } });
  }
  if ((m = cleaned.match(/^(?:task|todo)\s*[:\-]\s*(.+)$/i))) {
    const res = addTaskFromText(m[1], state, api);
    return res || result('What should I add to your to-dos?', { pending: { kind: 'task' } });
  }

  // Events
  if ((m = cleaned.match(/^(?:add|create|new|put|make)\s+(?:an?\s+|new\s+)?(?:event|calendar event|appointment|meeting)\s*(?:to\s+(?:my\s+)?calendar)?\s*[:\-]?\s*(.*)$/i))) {
    const content = (m[1] || '').trim();
    if (!content) return result('What should I call this event?', { pending: { kind: 'event' } });
    const res = addEventFromText(content, state, api);
    return res || result('What should I call this event?', { pending: { kind: 'event' } });
  }
  if ((m = cleaned.match(/^(?:add|put)\s+(.+?)\s+(?:to|in|on)\s+(?:my\s+)?calendar\s*$/i))) return addEventFromText(m[1], state, api);
  if ((m = cleaned.match(/^(?:schedule|book)\s+(.+)$/i))) return addEventFromText(m[1], state, api);
  if ((m = cleaned.match(/^(?:i\s+have|i've got)\s+(.+)$/i)) && /\b(?:appointment|meeting|event|class|lecture|party|interview|flight|exam|quiz|dinner|lunch|coffee)\b/i.test(m[1]) && /\b(?:today|tonight|tomorrow|next|on\s+\w+|at\s+\d|\d{1,2}(?::\d{2})?\s*(?:am|pm))\b/i.test(m[1])) {
    return addEventFromText(m[1], state, api);
  }

  // Events: location and notes
  if ((m = cleaned.match(/^(?:set|change|add)\s+(?:the\s+)?(?:location|place)\s+(?:for|of)\s+(?:the\s+)?(?:event\s+)?(.+?)\s+to\s+(.+)$/i))
    || (m = cleaned.match(/^(?:set|change|update)\s+(?:the\s+)?(?:event\s+)?(.+?)\s+location\s+to\s+(.+)$/i))) {
    const q = cleanPunct(stripQuotes(m[1]));
    const ev = matchItem(state.events || [], q, (e) => e.title, 0.5);
    if (!ev) return result(`I could not find an event matching “${q}”.`);
    const place = cleanPunct(stripQuotes(m[2])).slice(0, 80);
    if (!place) return result('Where is it?');
    api.perform((s) => { const e = s.events.find((x) => x.id === ev.id); if (e) e.location = place; });
    return result(`Location for “${ev.title}” set to ${place}.`, { changed: true });
  }
  if ((m = cleaned.match(/^(?:add|set)\s+(?:a\s+)?note\s+(?:to|on|for)\s+(?:the\s+)?(?:event|appointment|meeting)\s+(.+?)\s*[:=]\s*(.+)$/i))) {
    const q = cleanPunct(stripQuotes(m[1]));
    const ev = matchItem(state.events || [], q, (e) => e.title, 0.5);
    if (!ev) return result(`I could not find an event matching “${q}”.`);
    api.perform((s) => { const e = s.events.find((x) => x.id === ev.id); if (e) e.notes = String(m[2] || '').trim(); });
    return result(`Updated the note on “${ev.title}”.`, { changed: true });
  }

  // Delete, move and rename anything
  const delRes = handleDeleteCommand(cleaned, state, api);
  if (delRes) return delRes;
  const moveRes = handleMoveCommand(cleaned, state, api);
  if (moveRes) return moveRes;
  const renameRes = handleRenameCommand(cleaned, state, api);
  if (renameRes) return renameRes;

  // Habits
  if ((m = cleaned.match(/^(?:add|create|new|start|plant|track)\s+(?:a\s+|an\s+|new\s+)?(?:habit|ritual)\b(?:\s+(?:called|named|to))?\s*[:\-]?\s*(.*)$/i))) {
    const content = (m[1] || '').trim();
    if (!content) return result('What habit should I add? For example, “add a habit called read before bed every day”.', { pending: { kind: 'habit_name' } });
    const res = createHabitFromText(content, state, api);
    return res || result('What habit should I add?', { pending: { kind: 'habit_name' } });
  }
  if ((m = cleaned.match(/^(?:log|check|mark|tick|complete|do|did|record)\s+(?:the\s+|my\s+)?(?:habit|ritual)\s+(.+?)(?:\s+(?:as\s+)?(?:done|complete|completed))?$/i))) {
    let q = cleanPunct(stripQuotes(m[1]));
    let dayKey = todayKey();
    if (/\b(?:for\s+)?yesterday\b/i.test(q)) {
      dayKey = dateKey(addDays(new Date(), -1));
      q = cleanPunct(q.replace(/\b(?:for\s+)?yesterday\b/gi, ' '));
    } else if (/\b(?:for\s+)?today\b/i.test(q)) {
      q = cleanPunct(q.replace(/\b(?:for\s+)?today\b/gi, ' '));
    }
    const hm = bestMatch(state.habits || [], q, (h) => h.name, 0.3);
    if (!hm) return result(`I could not find a habit matching “${q}”.${(state.habits || []).length ? ` Your habits: ${state.habits.map((h) => h.name).join(', ')}.` : ''}`);
    return checkHabitMatch(hm.item, state, api, dayKey);
  }
  if ((m = cleaned.match(/^(?:uncheck|untick|unmark)\s+(?:the\s+|my\s+)?(?:habit|ritual)\s+(.+?)(?:\s+for\s+today)?$/i))) {
    const q = cleanPunct(stripQuotes(m[1]));
    const hm = bestMatch(state.habits || [], q, (h) => h.name, 0.5);
    if (!hm) return result(`I could not find a habit matching “${q}”.`);
    const today = todayKey();
    if (!habitDone(hm.item, today)) return result(`“${hm.item.name}” is not ticked off for today.`);
    api.perform((s) => {
      const h = s.habits.find((x) => x.id === hm.item.id);
      if (!h) return;
      if (h.completions) delete h.completions[today];
      if (!s.tombstones || typeof s.tombstones !== 'object') s.tombstones = {};
      const mark = Date.now();
      s.tombstones[`habitday:${h.id}:${today}`] = mark;
      h.updatedAt = mark;
    });
    return result(`Unticked “${hm.item.name}” for today.`, { changed: true });
  }
  if ((m = cleaned.match(/^(?:set|change|update)\s+(?:the\s+)?(?:habit|ritual)\s+(.+?)\s+(?:target|goal)?\s*(?:to\s+)?(\d+)\s*(?:times?|days?|x)?\s*(?:a|per|each)?\s*week$/i))
    || (m = cleaned.match(/^(?:set|change|update)\s+(?:the\s+)?(?:target|goal)\s+(?:of|for)\s+(?:the\s+)?(?:habit|ritual)\s+(.+?)\s+to\s+(\d+)\s*(?:times?|days?|x)?\s*(?:a|per|each)?\s*week$/i))) {
    const q = cleanPunct(stripQuotes(m[1]));
    const hm = bestMatch(state.habits || [], q, (h) => h.name, 0.5);
    if (!hm) return result(`I could not find a habit matching “${q}”.`);
    const target = clamp(Math.round(Number(m[2])), 1, 7);
    api.perform((s) => { const h = s.habits.find((x) => x.id === hm.item.id); if (h) h.targetPerWeek = target; });
    return result(`“${hm.item.name}” now has a target of ${target} day${target === 1 ? '' : 's'} a week.`, { changed: true });
  }
  if ((m = cleaned.match(/^(?:log|record)\s+(.+)$/i))) {
    const hm = bestMatch(state.habits || [], m[1], (h) => h.name, 0.55);
    if (hm) return checkHabitMatch(hm.item, state, api);
  }

  // Completing things (to-dos, habits, books)
  if ((m = cleaned.match(/^(?:set|mark)\s+(?:the\s+)?(?:task|to-?do|todo)\s+(.+?)\s+to\s+(?:done|complete|completed|finished)$/i))) {
    return completeTaskByQuery(m[1], state, api);
  }
  if ((m = cleaned.match(/^(?:mark|check(?:\s*off)?|complete|finish|tick(?:\s*off)?|done with)\s+(?:the\s+)?(?:task|to-?do|todo)\s+(.+?)(?:\s+(?:as\s+)?(?:done|complete|completed|finished))?$/i))) {
    return completeTaskByQuery(m[1], state, api);
  }
  if ((m = cleaned.match(/^(?:mark|check(?:\s*off)?|complete|finish|tick(?:\s*off)?|done with)\s+(.+?)\s+(?:as\s+)?(?:done|complete|completed|finished)\s*$/i))) {
    return completeAnything(m[1], state, api);
  }
  if ((m = cleaned.match(/^(?:i\s+)?(?:finished|completed|did|done with|checked? off|ticked? off)\s+(?:my\s+|the\s+)?(.+)$/i))) {
    return completeAnything(m[1], state, api);
  }
  if ((m = cleaned.match(/^(?:mark|complete|finish)\s+(?:the\s+|my\s+)?(.+?)(?:\s+task)?$/i))) {
    return completeAnything(m[1], state, api);
  }

  // Flashcards and decks
  const deckRes = handleDeckCommand(cleaned, state, api);
  if (deckRes) return deckRes;

  // Loose fallbacks: spoken phrasing that does not match the strict patterns above.
  {
    const loose = handleLooseFallback(cleaned, lower, state, api);
    if (loose) return loose;
  }

  // Natural fallbacks: thinking out loud becomes a to-do, a note, or a quick question.
  if ((m = cleaned.match(/^(?:remember|don't forget|dont forget)\s+to\s+(.+)$/i))
    || (m = cleaned.match(/^(?:i\s+need to|i\s+have to|i\s+must|i\s+should|i've got to|i\s+got to|i\s+want to)\s+(.+)$/i))) {
    const taskText = m[1] || m[2] || '';
    if (taskText) {
      if (/^(?:add|log|record|create|delete|remove|open|start|set|change|update|move|rename|schedule|remind|mark|check|study|call me|my mood|spent|paid|drank|slept)\b/i.test(taskText)) {
        return processAssistantText(taskText, { state, api, pending: null, _noSplit: true });
      }
      const res = addTaskFromText(taskText, state, api);
      if (res) return result(`${res.reply} I added it as a to-do.`, { changed: true });
    }
  }
  if ((m = cleaned.match(/^(?:note that|remember that|make a note that|jot down that)\s+(.+)$/i))) {
    const res = saveNoteFromContent(m[1], state, api);
    if (res) return res;
  }
  if ((m = cleaned.match(/^(?:buy|call|email|text|pay|clean|finish|submit|send|write|revise|fix|wash|cook|pick up|drop off|renew|return|check|update|print|order|prepare|prep|pack|water|feed|walk|study|review)\s+(.+)$/i))
    && !/^(?:tell|ask|show|give)\s+me\b/i.test(cleaned) && !/\?$/.test(raw.trim())) {
    const res = addTaskFromText(cleaned, state, api);
    if (res) return result(`${res.reply} I added it as a to-do.`, { changed: true });
  }

  // Generic "add …" becomes a to-do (or an event when it clearly sounds like one).
  if ((m = cleaned.match(/^(?:add|create|new)\s+(.+)$/i))) {
    const content = m[1].trim();
    if (!content) return result('What would you like me to add? For example, “add task study biology tomorrow at 5pm”.');
    if (/\b(?:appointment|meeting|event|calendar|class|lecture|party|interview|flight|concert|exam|dentist|doctor)\b/i.test(content) && /\b(?:today|tonight|tomorrow|next|on\s+\w+|at\s+\d|\d{1,2}(?::\d{2})?\s*(?:am|pm))\b/i.test(content)) {
      return addEventFromText(content, state, api);
    }
    const res = addTaskFromText(content, state, api);
    return res || result('Tell me what to add, for example “add task buy milk”.');
  }

  if (/\?$/.test(raw.trim()) || /^(?:what|why|how|when|where|who|which|whom|whose|do|does|did|is|are|am|was|were|can|could|should|would|will|have|has)\b/i.test(cleaned)) {
    return result('I do not know that one. I can answer questions about your planner — for example “what’s on today?” or “what are my tasks?”. You can also tell me to add, change, log or delete something, or say “help”.', { understood: false });
  }
  const shortText = cleaned.length > 90 ? `${cleaned.slice(0, 90)}…` : cleaned;
  return result(`I can save “${shortText}” as a to-do, an event, a note, an expense, a goal, a habit or a journal entry. Which one?`, { pending: { kind: 'route', text: cleaned }, understood: false });
}

/* ============================================================
   COMPLETE A HABIT, BOOK OR TO-DO BY NAME
   ============================================================ */
function completeAnything(query, state, api) {
  let m = cleanPunct(String(query || '').replace(/\b(?:habit|ritual|task|to-?do|todo|book)\b/gi, ' '));
  let dayKey = todayKey();
  if (/\b(?:for\s+)?yesterday\b/i.test(m)) {
    dayKey = dateKey(addDays(new Date(), -1));
    m = cleanPunct(m.replace(/\b(?:for\s+)?yesterday\b/gi, ' '));
  } else if (/\b(?:for\s+)?today\b/i.test(m)) {
    m = cleanPunct(m.replace(/\b(?:for\s+)?today\b/gi, ' '));
  }
  if (!m) return result('Which habit, book or to-do should I complete?');
  const hM = bestMatch(state.habits || [], m, (h) => h.name, 0.7);
  const bM = bestMatch(readingBooks(state), m, (b) => b.title, 0.7);
  const tFound = findTaskForComplete(m, state);
  const raw = String(query || '').toLowerCase();
  const pref = /\b(?:habit|ritual)\b/.test(raw) ? 'habit' : /\b(?:book|reading)\b/.test(raw) ? 'book' : /\b(?:task|to-?do|todo)\b/.test(raw) ? 'task' : null;
  const cands = [];
  if (hM) cands.push({ kind: 'habit', score: hM.score, item: hM.item });
  if (bM) cands.push({ kind: 'book', score: bM.score, item: bM.item });
  if (tFound) cands.push({ kind: tFound.kind === 'done-task' ? 'done-task' : 'task', score: tFound.score, item: tFound.item });
  if (!cands.length) return result(`I could not find a habit, book or to-do matching “${query}”. Try “what are my tasks?” or “what are my habits?”.`);
  cands.sort((a, b) => (b.score - a.score) || ((b.kind === pref) - (a.kind === pref)));
  const pick = cands[0];
  if (pick.kind === 'habit') return checkHabitMatch(pick.item, state, api, dayKey);
  if (pick.kind === 'book') return finishBookItem(pick.item, state, api);
  if (pick.kind === 'done-task') return result(`“${pick.item.title}” is already done.`, {});
  return completeTaskItem(pick.item, state, api);
}

