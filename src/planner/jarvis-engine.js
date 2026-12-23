// Meadow Planner — Jarvis assistant language engine (no DOM; runs on plain state + API hooks).
import {
  uid, clamp, round, todayKey, dateKey, addDays, monthKey, monthExpenses,
  fmtDate, fmtLongDate, relativeDay, timeLabel, minutesToTime, timeToMinutes, pct, fmtNum, fmtMoney,
  weekWorkouts, weekStudyMinutes, studyMinutesOn, dueFlashcards, habitStreak, habitWeekCount, habitDone,
  getLevelInfo, computeStreak, THEMES, STUDY_SUBJECTS, TASK_CATEGORIES, EXPENSE_CATEGORIES,
  NOTE_COLORS, BOOK_COLORS, GOAL_AREAS, HABIT_COLORS
} from './core.js';
import { parseQuickCapture } from './parsers.js';
import { moodMeta } from './views-core.js';

/* ============================================================
   SMALL HELPERS
   ============================================================ */
const result = (reply, extra = {}) => ({ reply, changed: false, undoable: true, pending: null, ...extra });

export function stripWake(text) {
  return String(text || '')
    .replace(/[\u2018\u2019\u02bc]/g, "'")
    .replace(/[\u201c\u201d]/g, '"')
    .replace(/\s*(?:[\u2013\u2014])\s*/g, ' - ')
    .replace(/^\s*(?:(?:hey|hi|hello|ok|okay|yo|oi)\s+)?(?:jarvis|meadow assistant|meadow)\b[\s,!:.\-]*/i, '')
    .replace(/\s+please[.!?]*\s*$/i, '')
    .trim();
}

const cap = (s) => { const t = String(s || '').trim(); return t ? t.charAt(0).toUpperCase() + t.slice(1) : ''; };
const cleanPunct = (s) => String(s || '').replace(/^[\s,;:\-–—]+|[\s,;:\-–—]+$/g, '').replace(/\s+/g, ' ').trim();

const STOP = new Set(['the', 'a', 'an', 'my', 'to', 'on', 'for', 'of', 'in', 'at', 'and', 'with', 'some', 'this', 'that', 'me', 'i']);
function tokens(s) {
  return String(s || '').toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter((w) => w && !STOP.has(w));
}
function matchScore(query, candidate) {
  const q = tokens(query), c = tokens(candidate);
  if (!q.length || !c.length) return 0;
  let hits = 0;
  for (const t of q) {
    if (c.includes(t) || c.some((w) => w.length >= 4 && (w.startsWith(t) || t.startsWith(w)))) hits++;
  }
  let score = hits / q.length;
  if (` ${c.join(' ')} `.includes(` ${q.join(' ')} `)) score = Math.max(score, 0.95);
  return score;
}
function bestMatch(items, query, textFn, min = 0.5) {
  let best = null, bestScore = 0;
  for (const item of items || []) {
    const s = matchScore(query, textFn(item));
    if (s > bestScore) { bestScore = s; best = item; }
  }
  return bestScore >= min ? { item: best, score: bestScore } : null;
}

/* ============================================================
   PHRASE EXTRACTION
   ============================================================ */
function extractMinutes(text) {
  const s = String(text || '').toLowerCase();
  if (/\bhalf an hour\b|\bhalf hour\b/.test(s)) return 30;
  if (/\bquarter of an hour\b|\bquarter hour\b/.test(s)) return 15;
  if (/\ban hour\b|\bone hour\b/.test(s)) return 60;
  const m = s.match(/(\d+(?:\.\d+)?)\s*(hours?|hrs?|h|minutes?|mins?|m)\b/);
  if (!m) return null;
  const n = Number(m[1]);
  if (!Number.isFinite(n) || n <= 0) return null;
  return Math.round(/^h/.test(m[2]) ? n * 60 : n);
}

function extractNumber(text) {
  const m = String(text || '').match(/(?:\$|€|£|₹)?\s*(\d+(?:[.,]\d+)?)/);
  if (!m) return null;
  const n = Number(String(m[1]).replace(',', '.'));
  return Number.isFinite(n) ? n : null;
}

function stripDuration(text) {
  return String(text || '')
    .replace(/\b(?:for\s+)?(?:about\s+|around\s+)?\d+(?:\.\d+)?\s*(?:hours?|hrs?|h|minutes?|mins?|m)\b/gi, ' ')
    .replace(/\b(?:for\s+)?(?:half an hour|half hour|an hour|one hour|quarter of an hour|quarter hour)\b/gi, ' ')
    .replace(/\s+/g, ' ').trim();
}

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
function fmtClockText(totalSec) {
  const s = Math.max(0, Math.floor(totalSec));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}
function xpNote(res) { return res && res.awarded ? ` +${res.awarded} XP.` : ''; }

/* ============================================================
   TASK / EVENT / HABIT
   ============================================================ */
function addTaskFromText(text, state, api) {
  const parsed = parseQuickCapture(text);
  const title = cleanPunct(parsed.title);
  if (!title) return null;
  const task = { id: uid('t'), title, due: parsed.due, time: parsed.time, category: parsed.category || 'personal', priority: parsed.priority || 'medium', notes: '', done: false, createdAt: Date.now() };
  api.perform((s) => { s.tasks.push(task); });
  const meta = [];
  if (task.due) meta.push(relativeDay(task.due));
  if (task.time) meta.push(task.due ? `at ${timeLabel(task.time)}` : timeLabel(task.time));
  meta.push((TASK_CATEGORIES[task.category] || { label: 'Personal' }).label);
  if (task.priority === 'high') meta.push('high priority');
  return result(`Added to your to-dos: “${title}” — ${meta.join(' · ')}.`, { changed: true });
}

function addEventFromText(text, state, api) {
  const parsed = parseQuickCapture(text);
  const title = cleanPunct(parsed.title);
  if (!title) return null;
  const date = parsed.due || todayKey();
  const start = parsed.time || '';
  const end = start ? minutesToTime(Math.min(23 * 60 + 59, timeToMinutes(start) + 60)) : '';
  const category = ['study', 'gym', 'class', 'personal', 'health', 'admin'].includes(parsed.category) ? parsed.category : 'personal';
  const event = { id: uid('e'), title, date, start, end, category, location: '', notes: '' };
  api.perform((s) => { s.events.push(event); });
  const when = `${relativeDay(date)}${start ? ` at ${timeLabel(start)}` : ' · all day'}`;
  return result(`Added to your calendar: “${title}” — ${when}.`, { changed: true });
}

function checkHabitMatch(h, state, api) {
  const today = todayKey();
  if (habitDone(h, today)) return result(`You already ticked off “${h.name}” today. Nicely done.`, {});
  const res = api.perform((s) => {
    const target = s.habits.find((x) => x.id === h.id);
    if (!target) return;
    target.completions = target.completions || {};
    target.completions[today] = true;
  }, { active: true, xp: 10, key: `habit:${h.id}:${today}` });
  const streak = habitStreak(h);
  return result(`Logged your “${h.name}” ritual for today.${xpNote(res)}${streak > 1 ? ` That's ${streak} days in a row.` : ''}`, { changed: true });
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
    b.status = 'finished'; b.currentPage = total; b.finishedAt = today;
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

/* ============================================================
   STUDY + WORKOUTS
   ============================================================ */
function parseStudyLog(text) {
  const s = String(text || '').trim();
  const durRe = '\\d+(?:\\.\\d+)?\\s*(?:minutes?|mins?|hours?|hrs?|h)';
  let isStudy = false;
  if (/^(?:i\s+)?studied\b/i.test(s)) isStudy = true;
  else if (new RegExp(`^${durRe}\\s+(?:of\\s+)?(?:study|studying|focus)\\b`, 'i').test(s)) isStudy = true;
  else if (/^(?:study|focus)\s+(?:session|log|block)\b/i.test(s)) isStudy = true;
  else {
    const verb = s.match(/^(?:log|add|record|enter|save)\s+(?:a\s+|an\s+|my\s+|the\s+)?(.+)$/i);
    if (verb) {
      const rest = verb[1];
      if (/^(?:study|studying|focus)\b/i.test(rest)) isStudy = true;
      else if (new RegExp(`^${durRe}\\s+(?:of\\s+)?(?:study|studying|focus)\\b`, 'i').test(rest)) isStudy = true;
      else if (new RegExp(`^${durRe}\\s+(?:of\\s+)?[a-z][a-z\\s]{1,20}?\\s+(?:study|studying|focus)\\b`, 'i').test(rest)) isStudy = true;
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

function parseWorkoutText(text) {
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
  const minutes = extractMinutes(text) || extractMinutes(raw);
  let name = stripDuration(raw).replace(/\bworkout\b/gi, ' ');
  name = name.replace(/^(?:at|in)\s+(?:the\s+)?(?:gym|home|park|studio|outside)\b/i, ' ').replace(/\s+/g, ' ').trim();
  name = cleanPunct(name).replace(/\b(?:at|in|on|for|of|to|with)\s*$/i, '');
  name = cleanPunct(name);
  if (/^(?:a|an|my|the|session|workout|gym)$/i.test(name)) name = '';
  if (name) name = name.split(/\s+/).map((w, i) => (i === 0 ? cap(w) : w)).join(' ');
  if (name.length > 60) name = name.slice(0, 60).trim();
  if (!name && activity) name = cap(activity);
  return { name, minutes };
}

function createWorkout(name, minutes, state, api, fallbackMinutes = null) {
  const duration = clamp(Math.round(minutes || fallbackMinutes || 45), 1, 600);
  const type = inferWorkoutType(name);
  const workout = { id: uid('w'), name, type, date: todayKey(), durationMin: duration, notes: '', exercises: [], source: 'manual', createdAt: Date.now() };
  const res = api.perform((s) => { s.workouts.unshift(workout); }, { active: true, xp: 60, key: `workout:${workout.id}` });
  return result(`Workout logged: “${name}” · ${duration} min · ${type}.${xpNote(res)}`, { changed: true });
}

/* ============================================================
   EXPENSES
   ============================================================ */
function parseAmountAndTitle(text) {
  let s = String(text || '').trim().replace(/^(?:that|it)\s+/i, '');
  let amount = null;
  const cur = s.match(/(?:\$|€|£|₹)\s*(\d+(?:[.,]\d{1,2})?)/);
  const numWord = s.match(/\b(\d+(?:[.,]\d{1,2})?)\s*(?:dollars?|bucks?|euros?|pounds?|rupees?)\b/i);
  const anyNum = s.match(/\b(\d+(?:[.,]\d{1,2})?)\b/);
  const m = cur || numWord || anyNum;
  if (m) amount = Math.round(Number(String(m[1]).replace(',', '.')) * 100) / 100;
  let title = s;
  if (m) title = title.replace(m[0], ' ');
  title = title.replace(/(?:\$|€|£|₹)/g, ' ').replace(/\b(?:dollars?|bucks?|euros?|pounds?|rupees?)\b/gi, ' ');
  title = title.replace(/^\s*(?:on|for|at|of)\s+/i, '').replace(/\s+(?:on|for)\s*$/i, '');
  title = cleanPunct(title);
  if (title && /^(?:on|for|at|of)$/i.test(title)) title = '';
  return { amount: amount && amount > 0 ? amount : null, title: title ? cap(title) : '' };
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

function createExpense(amount, title, state, api) {
  const amt = Math.round(Number(amount) * 100) / 100;
  if (!Number.isFinite(amt) || amt <= 0) return result('How much was it? Tell me an amount above zero.', {});
  const name = cap(cleanPunct(title)) || 'Expense';
  const category = inferExpenseCategory(name);
  const expense = { id: uid('x'), title: name, amount: amt, category, date: todayKey() };
  api.perform((s) => { s.expenses.push(expense); });
  const cur = state.profile?.currency || 'USD';
  return result(`Logged ${fmtMoney(amt, cur, 2)} for “${name}” (${(EXPENSE_CATEGORIES[category] || { label: 'Other' }).label}).`, { changed: true });
}

/* ============================================================
   JOURNAL + NOTES
   ============================================================ */
const JOURNAL_PROMPTS = [
  'What made today feel lighter?', 'What is one thing you want to remember?', 'Where did you give yourself grace today?',
  'What are you looking forward to?', 'What is taking up space in your head?', 'What was a quiet, good moment today?'
];

function writeJournal({ text = '', gratitude = '', mood = null, append = true } = {}, state, api) {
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
  if (/^(?:pause|stop|hold)\s+(?:the\s+|my\s+)?(?:focus\s+|study\s+)?timer\b/i.test(text) || /^(?:pause|stop)\s+(?:the\s+)?(?:focus|deep\s*work|break)\b/i.test(text)) {
    if (!t.running) return result("The timer isn't running right now.", {});
    const remain = Math.max(0, Math.ceil(((t.endsAt || 0) - Date.now()) / 1000));
    api.perform((s) => { s.focusTimer.remainingSec = remain; s.focusTimer.running = false; s.focusTimer.endsAt = null; });
    return result(`Timer paused at ${fmtClockText(remain)}. Say “resume timer” when you're ready.`, { changed: true });
  }
  if (/^(?:reset|restart|clear)\s+(?:the\s+|my\s+)?(?:focus\s+|study\s+)?timer\b/i.test(text)) {
    const d = durationsOf(t);
    const mins = d[t.mode] || 25;
    api.perform((s) => { s.focusTimer.running = false; s.focusTimer.endsAt = null; s.focusTimer.sessionStart = null; s.focusTimer.remainingSec = mins * 60; });
    return result(`Timer reset to ${mins} minute${mins === 1 ? '' : 's'}.`, { changed: true });
  }
  let m = text.match(/^(?:set|change|make|put)\s+(?:my\s+|the\s+)?(?:focus\s+|study\s+)?timer\s+(?:to|for)\s+(.+)$/i)
    || text.match(/^(?:custom|set)\s+(?:focus\s+|study\s+)?timer\s*[:\-]?\s*(?:to|for)?\s*(.+)$/i);
  if (m) {
    let mins = extractMinutes(m[1]);
    if (!mins) mins = extractNumber(m[1]);
    if (!mins || mins < 1 || mins > 600) return result('Choose a timer length between 1 and 600 minutes. For example, “set timer to 40 minutes”.', {});
    mins = Math.round(mins);
    api.perform((s) => {
      const ft = s.focusTimer;
      ft.durations = durationsOf(ft); ft.durations.custom = mins;
      ft.mode = 'custom'; ft.running = false; ft.endsAt = null; ft.sessionStart = null; ft.remainingSec = mins * 60;
    });
    return result(`Timer set to ${mins} minute${mins === 1 ? '' : 's'}. Say “start focus” when you're ready.`, { changed: true });
  }
  if (/^(?:resume|continue|unpause)\b/i.test(text) && (/\btimer\b|\bfocus\b|\bsession\b|^resume$/i.test(text))) {
    if (t.running) return result('The timer is already running.', {});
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
    ft.durations = durNext; ft.mode = mode; ft.subject = subjectNow;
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
  // A clear new command replaces the pending question instead of answering it.
  if (pending.kind !== 'task' && pending.kind !== 'event' && pending.kind !== 'journal' && pending.kind !== 'note'
    && /^(?:log|add|record|spent|paid|schedule|mark|open|what|how|show|start|set|call me|write|my mood|help)\b/i.test(text)) {
    return null;
  }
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
      const parsed = parseAmountAndTitle(text);
      const amount = parsed.amount || pending.amount || null;
      const title = parsed.title || pending.title || '';
      if (!amount && !title) return result('How much was it, and what was it for? For example: “12 on lunch”.', { pending });
      if (!amount) return result('How much did it cost? Tell me a number, like 12 or 12.50.', { pending: { kind: 'expense', amount: null, title } });
      if (!title) return result('What was it for? For example, lunch or groceries.', { pending: { kind: 'expense', amount, title: '' } });
      return createExpense(amount, title, state, api);
    }
    case 'journal': {
      const res = writeJournal({ text }, state, api);
      return res || null;
    }
    case 'note': {
      const res = saveNoteFromContent(text, state, api);
      return res || result('What should the note say?', { pending });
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
  'I can add, log and start things in Meadow for you. Try:',
  '• “add task study biology tomorrow at 5pm”',
  '• “remind me to call the dentist tomorrow at 10am”',
  '• “schedule lunch with Sam on Friday at noon”',
  '• “log 30 minutes of biology study” or “I studied math for 1 hour”',
  '• “I drank 2 glasses of water” or “I slept 7.5 hours”',
  '• “log a workout: push day, 45 minutes” or “I did yoga for 30 minutes”',
  '• “spent $12 on lunch” or “log expense groceries 40”',
  '• “write in my journal: today felt calm” or “my mood is good”',
  '• “I am grateful for morning coffee”',
  '• “add a note called Gift ideas: mom gloves”',
  '• “add a goal read 12 books” or “add 2 workouts to my gym goal”',
  '• “read 20 pages of The Overstory” or “start reading Dune”',
  '• “start a 25 minute focus timer on math” or “start break”',
  '• “mark call grandma as done” or “I did my morning stretch”',
  '• “set theme to midnight” or “open my calendar”',
  'Questions: “what’s on today?”, “what are my tasks?”, “how much have I studied this week?”, “what’s my budget left?”',
  'You can type, or tap the mic to talk. Say “undo” to reverse the last thing I did.'
].join('\n');

const VIEW_TARGETS = {
  today: 'today', home: 'today', dashboard: 'today', calendar: 'calendar', schedule: 'calendar',
  'to-do': 'todos', todo: 'todos', todos: 'todos', task: 'todos', tasks: 'todos',
  goal: 'goals', goals: 'goals', habit: 'habits', habits: 'habits', wellness: 'habits', 'habits & wellness': 'habits', 'habits and wellness': 'habits', 'habits wellness': 'habits',
  gym: 'gym', workout: 'gym', workouts: 'gym', study: 'study', focus: 'study', 'focus room': 'study',
  journal: 'journal', books: 'books', reading: 'books', money: 'money', budget: 'money', expenses: 'money',
  notes: 'notes', settings: 'settings', trophies: 'trophies', garden: 'trophies'
};
const VIEW_LABELS = { today: 'Today', calendar: 'Calendar', todos: 'To-dos', goals: 'Goals', habits: 'Habits & wellness', gym: 'Gym', study: 'Study', journal: 'Journal', books: 'Books', money: 'Money', notes: 'Notes', settings: 'Settings' };

function viewForTarget(target) {
  const key = String(target || '').toLowerCase().replace(/^(?:the|my|a)\s+/, '').replace(/\s+(?:page|view|section|tab)$/, '').trim();
  return VIEW_TARGETS[key] || null;
}

/* ============================================================
   MAIN ENTRY
   ============================================================ */
export function processAssistantText(rawInput, options = {}) {
  const state = options.state;
  const api = options.api || {};
  const raw = String(rawInput ?? '').trim();
  if (!raw) return result('Say or type something, and I will take care of it.');
  const cleaned = stripWake(raw);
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

  // Navigation
  if ((m = cleaned.match(/^(?:open|go to|goto|take me to|switch to|view|navigate to)\s+(.+)$/i))
    || (m = cleaned.match(/^show\s+(?:me\s+)?(?:the\s+|my\s+)?(calendar|study|gym|money|journal|books|notes|goals|habits(?:\s*(?:&|and)\s*wellness)?|settings|today|home|dashboard|garden|trophies)(?:\s+(?:page|view|section))?$/i))) {
    const view = viewForTarget(m[1]);
    if (view) {
      if (view === 'trophies') { if (api.openTrophies) api.openTrophies(); return result('Opening your garden and trophies.'); }
      api.navigate(view);
      return result(`Opening ${VIEW_LABELS[view] || view} for you.`);
    }
  }

  // Read-only questions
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
  const wParsed = parseWorkoutText(cleaned);
  if (wParsed) {
    if (!wParsed.name) return result('What workout did you do? For example, “push day” or “yoga”.', { pending: { kind: 'workout', minutes: wParsed.minutes || null } });
    return createWorkout(wParsed.name, wParsed.minutes, state, api);
  }

  // Expenses
  if (/^(?:i\s+)?(?:spent|paid)\b/i.test(cleaned)) {
    const rest = cleaned.replace(/^(?:i\s+)?(?:spent|paid)\s+/i, '');
    const p = parseAmountAndTitle(rest);
    if (!p.amount) return result('How much did it cost? Tell me a number, like 12 or 12.50.', { pending: { kind: 'expense', amount: null, title: p.title } });
    if (!p.title) return result('What was it for? For example, lunch or groceries.', { pending: { kind: 'expense', amount: p.amount, title: '' } });
    return createExpense(p.amount, p.title, state, api);
  }
  if ((m = cleaned.match(/^(?:i\s+)?(?:bought|purchased)\s+(.+?)\s+(?:for|at)\s+(.+)$/i))) {
    const p = parseAmountAndTitle(m[2]);
    const title = cleanPunct(m[1].replace(/^(?:a|an|some|the)\s+/i, ''));
    if (p.amount) return createExpense(p.amount, title, state, api);
    return result('How much did it cost? Tell me a number, like 12 or 12.50.', { pending: { kind: 'expense', amount: null, title: cap(title) } });
  }
  if ((m = cleaned.match(/^(?:log|add|record|enter)\s+(?:an?\s+)?expense\b\s*(?:for\s+|on\s+)?[:\-]?\s*(.*)$/i))) {
    const p = parseAmountAndTitle((m[1] || '').trim());
    if (!p.amount && !p.title) return result('How much was it, and what was it for? For example: “12 on lunch”.', { pending: { kind: 'expense', amount: null, title: '' } });
    if (!p.amount) return result('How much did it cost? Tell me a number, like 12 or 12.50.', { pending: { kind: 'expense', amount: null, title: p.title } });
    if (!p.title) return result('What was it for? For example, lunch or groceries.', { pending: { kind: 'expense', amount: p.amount, title: '' } });
    return createExpense(p.amount, p.title, state, api);
  }

  // Water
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

  // Notes
  if ((m = cleaned.match(/^(?:add|create|write|make|save|take|new|jot)\s+(?:down\s+)?(?:a\s+|an\s+|new\s+)?note\b\s*(?:called|titled|named)?\s*[:\-]?\s*(.*)$/i))
    || (m = cleaned.match(/^note\s*[:\-]\s*(.+)$/i))) {
    const content = (m[1] || '').trim();
    if (!content) return result('What should the note say?', { pending: { kind: 'note' } });
    const res = saveNoteFromContent(content, state, api);
    return res || result('What should the note say?', { pending: { kind: 'note' } });
  }

  // Goals
  if ((m = cleaned.match(/^(?:add|create|set|new|make|start)\s+(?:a\s+|an\s+|new\s+|myself\s+a\s+)?goal\b(?:\s+(?:to|of|for))?\s*[:\-]?\s*(.*)$/i))) {
    return startGoalFromText(m[1] || '', state, api);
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

  // To-dos
  if ((m = cleaned.match(/^(?:add|create|new|make|put|jot down|note down)\s+(?:a\s+|an\s+|new\s+)?(?:task|to-?do|todo|reminder|to-?do item)\b\s*(?:to\s+)?(?:(?:my|the)\s+(?:list|to-?do list))?\s*[:\-]?\s*(.*)$/i))) {
    const content = (m[1] || '').trim();
    if (!content) return result('What should I add to your to-dos?', { pending: { kind: 'task' } });
    const res = addTaskFromText(content, state, api);
    return res || result('What should I add to your to-dos?', { pending: { kind: 'task' } });
  }
  if ((m = cleaned.match(/^(?:remind me to|remind me)\s+(.+)$/i))) {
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

  // Delete a to-do
  if ((m = cleaned.match(/^(?:delete|remove|cancel)\s+(?:the\s+)?(?:task|to-?do|todo)\s+(.+)$/i))) {
    const found = bestMatch((state.tasks || []).filter((t) => !t.done), m[1], (t) => t.title, 0.5) || bestMatch(state.tasks || [], m[1], (t) => t.title, 0.6);
    if (!found) return result(`I could not find a to-do matching “${m[1]}”.`);
    const task = found.item;
    api.perform((s) => { s.tasks = s.tasks.filter((t) => t.id !== task.id); });
    return result(`Removed “${task.title}” from your to-dos.`, { changed: true });
  }

  // Habits
  if ((m = cleaned.match(/^(?:log|check|mark|tick|complete|do|did|record)\s+(?:the\s+|my\s+)?(?:habit|ritual)\s+(.+?)(?:\s+(?:as\s+)?(?:done|complete|completed))?$/i))) {
    const hm = bestMatch(state.habits || [], m[1], (h) => h.name, 0.3);
    if (!hm) return result(`I could not find a habit matching “${m[1]}”.${(state.habits || []).length ? ` Your habits: ${state.habits.map((h) => h.name).join(', ')}.` : ''}`);
    return checkHabitMatch(hm.item, state, api);
  }
  if ((m = cleaned.match(/^(?:log|record)\s+(.+)$/i))) {
    const hm = bestMatch(state.habits || [], m[1], (h) => h.name, 0.55);
    if (hm) return checkHabitMatch(hm.item, state, api);
  }

  // Completing things (to-dos, habits, books)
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

  return result("I'm not sure how to do that yet. Say “help” to see what I can do — for example, “add task buy milk tomorrow” or “what’s on today?”.");
}

/* ============================================================
   COMPLETE A HABIT, BOOK OR TO-DO BY NAME
   ============================================================ */
function completeAnything(query, state, api) {
  const m = cleanPunct(String(query || '').replace(/\b(?:habit|ritual|task|to-?do|todo|book)\b/gi, ' '));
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
  if (pick.kind === 'habit') return checkHabitMatch(pick.item, state, api);
  if (pick.kind === 'book') return finishBookItem(pick.item, state, api);
  if (pick.kind === 'done-task') return result(`“${pick.item.title}” is already done.`, {});
  return completeTaskItem(pick.item, state, api);
}

