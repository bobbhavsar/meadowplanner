// Meadow Planner — Jarvis commands for the USABO Biology course.
// Pure module (no DOM): reads state.bioCourse and calls api.openBioCourse(target) to open the course,
// a lesson, a review session, a checkpoint, the guidebook or lesson notes.
import { COURSE, UNITS } from './bio-course/units.js';
import { ensureBio, RETIRED_IDS } from './bio-course/runtime.js';
import { todayKey, dateKey, addDays, parseDateKey, fmtNum } from './core.js';
import { result, cap, cleanPunct, stripQuotes, matchScore, wordsOnlyNumber } from './jarvis-utils.js';

const LESSON_COUNT = COURSE.stats.lessons;
const UNIT_COUNT = UNITS.length;
const QUESTION_COUNT = COURSE.stats.questions;
const EXAM_NAME = COURSE.examName || 'USABO Semifinal';
const LESSON_INDEX = UNITS.flatMap((unit) => unit.lessons.map((lesson, index) => ({ lesson, unit, index })));

const EXAM_WORD = '(?:usabo(?:\\s+(?:biology\\s+)?(?:semifinal|exam))?|(?:biology|bio)\\s+olympiad(?:\\s+semifinal)?)';
const RE_EXAM_WHEN = new RegExp('^(?:' + [
  `when(?:'s| is| do i (?:take|sit|write))\\s+(?:the\\s+)?${EXAM_WORD}(?:\\s+(?:exam|exam day|date|semifinal))?(?:\\s+(?:this year|next year))?`,
  `when(?:'s| is) (?:the\\s+)?date of (?:the\\s+)?${EXAM_WORD}(?:\\s+(?:exam|exam day|semifinal))?`,
  `what(?:'s| is) (?:the\\s+)?(?:date of\\s+(?:the\\s+)?)?${EXAM_WORD}(?:\\s+(?:exam|exam day|date|semifinal))?`,
  `what(?:'s| is) (?:the\\s+)?${EXAM_WORD}\\s+(?:exam\\s+)?date`,
  `what date is (?:the\\s+)?${EXAM_WORD}(?:\\s+(?:exam|semifinal))?`,
  `what day is (?:the\\s+)?${EXAM_WORD}(?:\\s+(?:exam|semifinal))?`
].join('|') + ')\\??$');
const RE_EXAM_DAYS = new RegExp(`^(?:how many days|how long)\\s+(?:until|till|til|to|before|left until|left to|do i have until)\\s+(?:the\\s+)?${EXAM_WORD}(?:\\s+(?:exam|exam day|semifinal))?\\??$`);

function fail(reply) { return result(reply, { understood: true }); }
function editResult(reply, extra = {}) { return result(reply, { changed: true, ...extra }); }
function norm(s) {
  return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[’']/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
}
function unitNumOf(text) {
  const t = String(text || '').trim();
  if (/^\d+$/.test(t)) return Number(t);
  const n = wordsOnlyNumber(t);
  return n == null ? NaN : n;
}
function plural(n, word) { return `${n} ${word}${Number(n) === 1 ? '' : 's'}`; }

/* ---------- read-only view of state.bioCourse (mirrors runtime rules, no DOM) ---------- */
function bioState(state) {
  const raw = state && typeof state.bioCourse === 'object' && state.bioCourse ? state.bioCourse : {};
  const lessons = raw.lessons && typeof raw.lessons === 'object' ? raw.lessons : {};
  const units = raw.units && typeof raw.units === 'object' ? raw.units : {};
  const dropRetired = (o) => {
    const out = {};
    for (const [k, v] of Object.entries(o)) if (!RETIRED_IDS.has(k)) out[k] = v;
    return out;
  };
  const mastery = dropRetired(raw.mastery && typeof raw.mastery === 'object' ? raw.mastery : {});
  const mistakes = dropRetired(raw.mistakes && typeof raw.mistakes === 'object' ? raw.mistakes : {});
  let unlocked = raw.unlocked && typeof raw.unlocked === 'object' && Object.keys(raw.unlocked).length ? { ...raw.unlocked } : { u01: 'pass' };
  if (!unlocked.u01) unlocked = { ...unlocked, u01: 'pass' };
  const today = todayKey();
  const goalNum = Math.round(Number(raw.goal) || 30);
  return {
    raw, lessons, units, mastery, mistakes, unlocked,
    xp: Math.max(0, Number(raw.xp) || 0),
    streak: Math.max(0, Number(raw.streak) || 0),
    best: Math.max(0, Number(raw.best) || 0, Number(raw.streak) || 0),
    lastDay: typeof raw.lastDay === 'string' ? raw.lastDay : '',
    goal: Math.max(10, Math.min(200, goalNum)),
    dailyXp: raw.daily && raw.daily.day === today ? Math.max(0, Number(raw.daily.xp) || 0) : 0,
    sound: raw.sound !== false,
    started: Math.max(0, Number(raw.xp) || 0) > 0 || Object.keys(mastery).length > 0 || Object.values(lessons).some((l) => l && l.done),
    today,
  };
}
const lessonDone = (b, id) => !!(b.lessons[id] && b.lessons[id].done);
const unitUnlocked = (b, id) => !!b.unlocked[id];
const unitFree = (b, id) => b.unlocked[id] === 'jump';
const unitPassed = (b, id) => !!(b.units[id] && b.units[id].checkpoint && b.units[id].checkpoint.passed);
function unitProg(b, u) {
  let done = 0;
  for (const l of u.lessons) if (lessonDone(b, l.id)) done++;
  return { done, total: u.lessons.length, allDone: done >= u.lessons.length && u.lessons.length > 0 };
}
function checkpointInfo(b, u) {
  const prog = unitProg(b, u);
  const cp = (b.units[u.id] && b.units[u.id].checkpoint) || {};
  return {
    ...prog,
    passed: !!cp.passed,
    best: Number(cp.best) || 0,
    attempts: Number(cp.attempts) || 0,
    unlocked: unitUnlocked(b, u.id) && (prog.allDone || unitFree(b, u.id)),
    ready: prog.allDone,
  };
}
function lessonUnlocked(b, u, i) {
  if (!unitUnlocked(b, u.id)) return false;
  if (unitFree(b, u.id)) return true;
  if (i <= 0) return true;
  return lessonDone(b, u.lessons[i].id) || lessonDone(b, u.lessons[i - 1].id);
}
function nextTargetFor(b) {
  for (const u of UNITS) {
    if (!unitUnlocked(b, u.id)) continue;
    for (let i = 0; i < u.lessons.length; i++) {
      if (lessonUnlocked(b, u, i) && !lessonDone(b, u.lessons[i].id)) return { type: 'lesson', unit: u, index: i, lesson: u.lessons[i] };
    }
    const cp = checkpointInfo(b, u);
    if (cp.ready && !cp.passed) return { type: 'checkpoint', unit: u };
  }
  for (const u of UNITS) {
    if (!unitUnlocked(b, u.id)) continue;
    for (let i = 0; i < u.lessons.length; i++) if (!lessonDone(b, u.lessons[i].id)) return { type: 'lesson', unit: u, index: i, lesson: u.lessons[i] };
  }
  return null;
}
function activeUnit(b) {
  const next = nextTargetFor(b);
  if (next) return next.unit;
  for (let i = UNITS.length - 1; i >= 0; i--) {
    const u = UNITS[i];
    if (unitProg(b, u).done > 0 || unitPassed(b, u.id) || unitUnlocked(b, u.id)) return u;
  }
  return UNITS[0];
}
function readyCheckpointUnit(b) {
  for (const u of UNITS) {
    if (!unitUnlocked(b, u.id)) continue;
    const cp = checkpointInfo(b, u);
    if (cp.ready && !cp.passed) return u;
  }
  return null;
}
function doneLessonCount(b) { let n = 0; for (const u of UNITS) for (const l of u.lessons) if (lessonDone(b, l.id)) n++; return n; }
function passedUnitCount(b) { let n = 0; for (const u of UNITS) if (unitPassed(b, u.id)) n++; return n; }
function streakNow(b) {
  if (!b.lastDay) return 0;
  if (b.lastDay === b.today || b.lastDay === dateKey(addDays(new Date(), -1))) return b.streak;
  return 0;
}
function masteryStats(b) {
  let seen = 0, due = 0, solid = 0;
  for (const m of Object.values(b.mastery)) {
    if (!m || typeof m !== 'object') continue;
    seen++;
    if (m.due && String(m.due) <= b.today) due++;
    if ((Number(m.box) || 0) >= 3) solid++;
  }
  return { seen, due, solid, mistakes: Object.keys(b.mistakes).length };
}
function examInfo() {
  const parts = String(COURSE.examDate || '2027-03-03').split('-').map(Number);
  const dt = new Date(parts[0], (parts[1] || 1) - 1, parts[2] || 1, 12);
  const now = parseDateKey(todayKey());
  const days = Math.round((dt - new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12)) / 86400000);
  const label = `${dt.toLocaleDateString('en-US', { month: 'long' })} ${dt.getDate()}, ${dt.getFullYear()}`;
  return { days, label, key: COURSE.examDate };
}
function unitByNum(n) {
  return Number.isFinite(n) ? UNITS.find((u) => u.num === n) || null : null;
}
function unitLabel(u) { return `Unit ${u.num} · ${u.title}`; }
function checkpointTotals(u) {
  let sum = 0;
  for (const l of u.lessons) sum += Math.max(1, Number(l.q) || 0);
  const total = Math.max(1, Math.min(10, sum));
  const passMark = Math.min(8, Math.ceil(total * 0.8));
  return { total, passMark };
}

/* ---------- lesson title matching ---------- */
function cleanLessonQuery(text) {
  return cleanPunct(stripQuotes(String(text || '')))
    .replace(/^(?:the|my|a|an)\s+/i, '')
    .replace(/^(?:(?:usabo|biology|bio)\s+)?(?:course\s+)?(?:lesson|topic|unit)\s+(?:on\s+|about\s+|for\s+|called\s+|titled\s+)?/i, '')
    .replace(/\s+(?:in|from|of)\s+(?:the\s+)?(?:(?:usabo|biology|bio)\s+)?(?:course|guidebook|notes?)\s*$/i, '')
    .trim();
}
function lessonCandidates(text, min = 0.5) {
  const q = norm(cleanLessonQuery(text));
  if (!q) return [];
  const words = q.split(' ').filter((w) => w.length >= 3);
  const out = [];
  for (const entry of LESSON_INDEX) {
    const title = norm(entry.lesson.title);
    let score = matchScore(q, title);
    if (title === q) score = 1;
    else if (q.length >= 4 && title.includes(q)) score = Math.max(score, 0.9);
    if (words.length && words.every((w) => title.includes(w))) score = Math.max(score, 0.86);
    score = Math.max(score, matchScore(q, norm(`${entry.lesson.title} ${entry.unit.title}`)) * 0.95);
    if (score >= min) out.push({ ...entry, score });
  }
  out.sort((a, b) => b.score - a.score || a.unit.num - b.unit.num || a.index - b.index);
  return out;
}
function lessonNotFound(query) {
  const sug = lessonCandidates(query, 0.3).slice(0, 3);
  const hint = sug.length ? ` Closest lessons: ${sug.map((x) => `“${x.lesson.title}”`).join(', ')}.` : '';
  return fail(`I could not find a biology lesson matching “${cap(cleanLessonQuery(query))}”.${hint} Say “open the biology guidebook” to browse the units.`);
}

/* ---------- practice, quests and drills (v2) ---------- */
const DRILL_TOPICS = [
  { id: 'cell', label: 'Cell & Molecular Biology', keys: ['cell', 'cell biology', 'cell and molecular biology', 'molecular biology', 'molecular'] },
  { id: 'anatomy', label: 'Animal Anatomy', keys: ['anatomy', 'animal anatomy'] },
  { id: 'physiology', label: 'Animal Physiology', keys: ['physiology', 'animal physiology'] },
  { id: 'biosystematics', label: 'Biosystematics', keys: ['biosystematics', 'systematics', 'taxonomy'] },
  { id: 'plantphys', label: 'Plant Physiology', keys: ['plant physiology', 'plant phys'] },
  { id: 'plantanat', label: 'Plant Anatomy', keys: ['plant anatomy'] },
  { id: 'genetics', label: 'Genetics', keys: ['genetics', 'genetic'] },
  { id: 'ecology', label: 'Ecology', keys: ['ecology', 'ecological'] },
  { id: 'ethology', label: 'Ethology', keys: ['ethology', 'animal behaviour', 'animal behavior'] },
  { id: 'bioinformatics', label: 'Bioinformatics', keys: ['bioinformatics', 'bioinfo'] },
  { id: 'evolution', label: 'Evolution', keys: ['evolution', 'evolutionary'] },
  { id: 'biostatistics', label: 'Biostatistics', keys: ['biostatistics', 'statistics', 'stats'] },
];
const QUEST_DEFS = [
  { id: 'xp', title: 'Earn 20 XP', target: 20, reward: 10 },
  { id: 'answered', title: 'Answer 12 questions', target: 12, reward: 10 },
  { id: 'sessions', title: 'Complete a session', target: 1, reward: 15 },
];
function questInfo(b) {
  const raw = b.raw && typeof b.raw.quests === 'object' && b.raw.quests ? b.raw.quests : {};
  const q = raw.day === b.today ? raw : {};
  const claimed = q.claimed && typeof q.claimed === 'object' ? q.claimed : {};
  return QUEST_DEFS.map((d) => {
    const value = Math.min(d.target, Math.max(0, Number(q[d.id]) || 0));
    return { ...d, value, done: value >= d.target, claimed: !!claimed[d.id] };
  });
}
function weakSpotCount(b) {
  // Same rule as runtime.weakQuestionIds: missed or box 0–1, no retired ids, no written Challenge ids.
  const ids = new Set(Object.keys(b.mistakes || {}));
  for (const [id, m] of Object.entries(b.mastery || {})) if (m && (Number(m.box) || 0) <= 1) ids.add(id);
  return [...ids].filter((id) => !RETIRED_IDS.has(id) && !/#c\d+$/.test(id)).length;
}

/* ---------- handlers ---------- */
export function handleBioCommand(cleaned, lower, state, api) {
  const b = bioState(state);
  const open = (target) => {
    if (api && typeof api.openBioCourse === 'function') {
      try { api.openBioCourse(target); } catch { /* ignore UI errors */ }
    }
  };
  let m;

  /* ----- USABO exam date and countdown ----- */
  if (RE_EXAM_WHEN.test(lower) || RE_EXAM_DAYS.test(lower)) {
    const info = examInfo();
    let line;
    if (info.days > 0) line = `${EXAM_NAME} is on ${info.label} — ${plural(info.days, 'day')} from today.`;
    else if (info.days === 0) line = `${EXAM_NAME} is today. Good luck!`;
    else line = `${EXAM_NAME} was on ${info.label}.`;
    if (info.days > 0) {
      const done = doneLessonCount(b);
      line += done ? ` You have finished ${done} of ${LESSON_COUNT} lessons.` : ' You have not started the lessons yet.';
      const streak = streakNow(b);
      if (streak) line += ` Your biology streak is ${plural(streak, 'day')}.`;
    }
    return result(line);
  }

  /* ----- course progress / summary ----- */
  if (
    /^(?:how(?:'s| is) (?:my |the )?(?:(?:usabo|biology|bio) )?course(?: going| doing| progressing| looking)?|how(?:'s| is) (?:my |the )?(?:usabo|biology|bio)(?: course)? going|how am i doing(?: in| on| with)? (?:my |the )?(?:usabo|biology|bio)(?: course)?)\??$/.test(lower)
    || /^(?:how far (?:am i|have i (?:got|gotten|come))?(?: in| through| into| along in)? (?:my |the )?(?:usabo|biology|bio)(?: course)?|where am i (?:in|on|with) (?:my |the )?(?:usabo|biology|bio)(?: course)?|where am i in the course)\??$/.test(lower)
    || /^(?:(?:biology|bio|usabo)(?: course)? (?:progress|status|summary|overview|stats)|what(?:'s| is) my (?:biology|bio|usabo)(?: course)? (?:progress|status|summary|overview|stats)|(?:my )?(?:biology|bio|usabo) course(?: progress| status| summary)?)\??$/.test(lower)
  ) {
    const done = doneLessonCount(b);
    const passed = passedUnitCount(b);
    if (!b.started && !done && !b.xp) {
      const info = examInfo();
      return result(`You have not started the USABO Biology course yet. It has ${LESSON_COUNT} lessons in ${UNIT_COUNT} units, and ${EXAM_NAME} is on ${info.label} (${plural(Math.max(0, info.days), 'day')} from today). Say “open my biology course” to begin.`);
    }
    const next = nextTargetFor(b);
    const pctDone = Math.round((done / LESSON_COUNT) * 100);
    const streak = streakNow(b);
    const ms = masteryStats(b);
    const info = examInfo();
    const lines = [];
    lines.push(`USABO Biology course: ${done} of ${LESSON_COUNT} lessons done (${pctDone}%), ${passed} of ${UNIT_COUNT} units passed.`);
    if (!next && done >= LESSON_COUNT) lines.push(`You have finished every lesson. Say “start my biology review” to stay sharp.`);
    else if (next && next.type === 'checkpoint') lines.push(`Next up: the ${unitLabel(next.unit)} checkpoint — all ${next.unit.lessons.length} lessons are done.`);
    else if (next) lines.push(`Next up: “${next.lesson.title}” — ${unitLabel(next.unit)} · ${plural(Number(next.lesson.q) || 0, 'question')}.`);
    const tail = [`${fmtNum(b.xp)} XP`];
    tail.push(b.dailyXp ? `today ${b.dailyXp} of ${b.goal} XP` : `today 0 of ${b.goal} XP`);
    tail.push(streak ? `${streak}-day streak` : 'no active streak');
    if (ms.seen) tail.push(`${ms.due} due for review`);
    if (info.days > 0) tail.push(`${plural(info.days, 'day')} to the ${EXAM_NAME}`);
    lines.push(`${tail.join(' · ')}.`);
    return result(lines.join('\n'));
  }

  /* ----- next lesson ----- */
  if (
    /^(?:what(?:'s| is)|which(?: is)?|tell me)\s+(?:my\s+|the\s+)?next\s+(?:usabo\s+|biology\s+|bio\s+)?(?:course\s+)?lesson(?:\s+(?:in|of|for)\s+(?:the\s+)?(?:usabo\s+|biology\s+|bio\s+)?course)?\??$/.test(lower)
    || /^(?:what(?:'s| is) next|what(?:'s| is) next in (?:my |the )?(?:usabo|biology|bio)(?: course)?|next (?:usabo |biology |bio )?(?:course )?lesson|which (?:usabo |biology |bio )?(?:course )?lesson (?:is next|should i do(?: next)?|do i do next|is coming up)|what lesson am i (?:on|up to)|what should i (?:do|study|learn) next in (?:my |the )?(?:usabo|biology|bio)(?: course)?|what should i study next for (?:usabo|biology|bio))\??$/.test(lower)
  ) {
    const next = nextTargetFor(b);
    if (!next) {
      if (doneLessonCount(b) >= LESSON_COUNT) return result(`You have finished every lesson in the USABO Biology course. Say “start my biology review” to keep it fresh.`);
      return result('Nothing is open right now. Say “open my biology course” to see the path.');
    }
    if (next.type === 'checkpoint') {
      const { total, passMark } = checkpointTotals(next.unit);
      return result(`All lessons in ${unitLabel(next.unit)} are done. Your next step is the Unit ${next.unit.num} checkpoint — ${total} questions, pass mark ${passMark} of ${total}. Say “start my biology checkpoint” to begin.`);
    }
    const l = next.lesson;
    const left = Math.max(0, Number(l.minutes) || 0);
    const extra = [];
    if (Number(l.q)) extra.push(plural(Number(l.q), 'question'));
    if (left) extra.push(`about ${left} min`);
    const idx = `Lesson ${next.index + 1} of ${next.unit.lessons.length}`;
    return result(`Your next biology lesson is “${l.title}” — ${unitLabel(next.unit)}, ${idx}${extra.length ? ` · ${extra.join(' · ')}` : ''}. Say “start my next biology lesson” to begin.`);
  }

  /* ----- current unit ----- */
  if (
    /^(?:what|which)(?: (?:usabo|biology|bio))? unit am i (?:on|in|up to)(?: (?:in|on) (?:the )?(?:usabo|biology|bio)(?: course)?)?\??$/.test(lower)
    || /^(?:what(?:'s| is)|which is) my (?:current )?(?:usabo|biology|bio)(?: course)? unit\??$/.test(lower)
    || /^(?:what|which)(?: (?:usabo|biology|bio))? unit (?:am i (?:studying|working on|doing)|is next)(?: (?:in|on) (?:the )?(?:usabo|biology|bio)(?: course)?)?\??$/.test(lower)
  ) {
    const next = nextTargetFor(b);
    const done = doneLessonCount(b);
    if (!next && done >= LESSON_COUNT) return result(`You finished all ${UNIT_COUNT} units of the USABO Biology course. Say “start my biology review” to stay sharp.`);
    const u = next ? next.unit : activeUnit(b);
    const prog = unitProg(b, u);
    const cp = checkpointInfo(b, u);
    const bits = [`${prog.done} of ${prog.total} lessons done`];
    if (cp.passed) bits.push(`checkpoint passed (best ${cp.best}/${checkpointTotals(u).total})`);
    else if (cp.ready && unitUnlocked(b, u.id)) bits.push('checkpoint ready');
    let line = `You are on ${unitLabel(u)} — ${bits.join(', ')}.`;
    if (next && next.type === 'lesson') line += ` Next: “${next.lesson.title}”.`;
    else if (next && next.type === 'checkpoint') line += ` All lessons are done, so the unit checkpoint comes next.`;
    return result(line);
  }

  /* ----- streak ----- */
  if (
    /^(?:what(?:'s| is)|how (?:long|many days) is|tell me) my (?:usabo|biology|bio)(?: course)? streak\??$/.test(lower)
    || /^(?:usabo|biology|bio)(?: course)? streak\??$/.test(lower)
    || /^how many days in a row (?:have i|did i) (?:do|study|practise|practice|learn) (?:usabo|biology|bio)\??$/.test(lower)
  ) {
    const streak = streakNow(b);
    const best = Math.max(b.best, streak);
    if (!streak) {
      if (best) return result(`Your biology streak is not active right now. Your best is ${plural(best, 'day')}. Finish a lesson today to start a new one.`);
      return result('You do not have a biology streak yet. Finish a lesson today to start one.');
    }
    const extra = best > streak ? ` Your best is ${plural(best, 'day')}.` : '';
    return result(`Your biology streak is ${plural(streak, 'day')}.${extra}${dailyBit(b)}`);
  }

  /* ----- XP and daily goal ----- */
  if (
    /^(?:how (?:much|many) (?:usabo|biology|bio)(?: course)? (?:xp|points)(?: do i have| have i got| have i earned)?|what(?:'s| is) my (?:usabo|biology|bio)(?: course)? (?:xp|points)|(?:usabo|biology|bio)(?: course)? (?:xp|points)(?: total)?)\??$/.test(lower)
  ) {
    const todayTxt = b.dailyXp ? `Today you have earned ${b.dailyXp} XP` : 'You have not earned course XP today yet';
    const left = Math.max(0, b.goal - b.dailyXp);
    return result(`You have ${fmtNum(b.xp)} biology XP. ${todayTxt} (daily goal ${b.goal} XP)${left ? ` — ${left} XP to go.` : ' — goal reached!'}`);
  }

  /* ----- review due count and question stats ----- */
  if (
    /^(?:(?:how many|are there any|do i have any|what(?:'s| is) my) (?:usabo|biology|bio)(?: course)? (?:questions?|cards?) (?:are )?(?:due|left|to review)(?: for review)?|(?:what(?:'s| is) due (?:for|in) (?:my )?(?:usabo|biology|bio)(?: course)? review)|(?:usabo|biology|bio)(?: course)? review (?:status|count|due)|how many (?:usabo|biology|bio)(?: course)? reviews (?:are )?due)\??$/.test(lower)
  ) {
    const ms = masteryStats(b);
    if (!ms.due) {
      return result(`Nothing is due for biology review right now.${ms.seen ? ` You have answered ${ms.seen} question${ms.seen === 1 ? '' : 's'} so far.` : ' Finish a lesson to start building your review queue.'}`);
    }
    return result(`You have ${plural(ms.due, 'biology question')} due for review now. Say “start my biology review” to clear them.`);
  }
  if (/^how many (?:usabo|biology|bio)(?: course)? questions have i (?:answered|done|practi[sc]ed|seen|tried|completed)\??$/.test(lower)) {
    const ms = masteryStats(b);
    if (!ms.seen) return result(`You have not answered any biology questions yet. The course has ${fmtNum(QUESTION_COUNT)} questions — say “start my next biology lesson” to begin.`);
    const bits = [`${ms.solid} answered right several times`, `${ms.due} due for review now`];
    if (ms.mistakes) bits.push(`${ms.mistakes} in your mistake bank`);
    return result(`You have answered ${fmtNum(ms.seen)} of ${fmtNum(QUESTION_COUNT)} biology questions: ${bits.join(', ')}.`);
  }

  /* ----- lessons in a unit ----- */
  const unitListMatch = cleaned.match(/^(?:what|which)(?: are)?(?: the)? lessons (?:are )?(?:in|for) (?:the )?(?:(?:usabo|biology|bio) )?unit\s+(\d+|[a-z]+(?:-[a-z]+)?)(?: (?:in|of) (?:the )?(?:usabo|biology|bio)(?: course)?)?\??$/i)
    || cleaned.match(/^(?:list|show(?: me)?) (?:the )?(?:(?:usabo|biology|bio) )?unit\s+(\d+|[a-z]+(?:-[a-z]+)?)(?: (?:usabo|biology|bio))? lessons\??$/i)
    || cleaned.match(/^what(?:'s| is) in (?:the )?(?:(?:usabo|biology|bio) )?unit\s+(\d+|[a-z]+(?:-[a-z]+)?)(?: (?:of|in) (?:the )?(?:usabo|biology|bio)(?: course)?)?\??$/i);
  if (unitListMatch) {
    const n = unitNumOf(unitListMatch[1]);
    const u = unitByNum(n);
    if (!u) return fail(`There are ${UNIT_COUNT} units in the USABO Biology course. Try “what lessons are in biology unit 1?”`);
    const prog = unitProg(b, u);
    const cp = checkpointInfo(b, u);
    const locked = !unitUnlocked(b, u.id);
    const head = `${unitLabel(u)} — ${prog.done}/${prog.total} lessons done${cp.passed ? ' · checkpoint passed' : cp.ready && !locked ? ' · checkpoint ready' : ''}${locked ? ' · locked (say “jump ahead to unit ' + u.num + ' in biology” to unlock)' : ''}:`;
    const lines = u.lessons.map((l, i) => {
      const mark = lessonDone(b, l.id) ? '✓' : lessonUnlocked(b, u, i) ? '•' : '🔒';
      return `${mark} ${l.title} (${plural(Math.max(0, Number(l.q) || 0), 'question')}, ${Math.max(0, Number(l.minutes) || 0)} min)`;
    });
    return result(`${head}\n${lines.join('\n')}\nSay “start the lesson <title>” to open one.`);
  }

  /* ----- open the course (path) ----- */
  if (
    /^(?:open|launch|go to|goto|take me to|show(?: me)?|view|enter)\s+(?:my\s+|the\s+)?(?:usabo(?:\s+(?:biology|bio))?|biology|bio)(?:\s+(?:course|class|prep|practice|practise|app|game|duolingo))?\s*\??$/.test(lower)
    || /^(?:open|launch|go to|goto|take me to|show(?: me)?|view|enter)\s+(?:my\s+|the\s+)?(?:usabo\s+|biology\s+|bio\s+)?course\??$/.test(lower)
    || /^(?:open|launch|show(?: me)?)\s+(?:my\s+|the\s+)?(?:usabo|biology|bio)(?:\s+course)?\s+(?:duolingo|app|game|path)\??$/.test(lower)
  ) {
    open({ screen: 'path' });
    return result('Opening your USABO Biology course.', { undoable: false });
  }

  /* ----- continue / resume / start the course: next lesson intro or checkpoint ----- */
  if (
    /^(?:continue|resume|carry on(?: with)?|pick up(?: where i left off)?(?: on)?)\s+(?:my\s+|the\s+)?(?:usabo(?:\s+(?:biology|bio))?|biology|bio)(?:\s+(?:course|class|prep|practice|practise|app|game|studying|lessons?))?\s*\??$/.test(lower)
    || /^(?:start|begin)\s+(?:my\s+|the\s+)?(?:usabo(?:\s+(?:biology|bio))?|biology|bio)(?:\s+(?:course|class|prep|practice|practise|app|game|studying))?\s*\??$/.test(lower)
    || /^(?:continue|resume|carry on with|pick up)\s+(?:my\s+|the\s+)?(?:usabo\s+|biology\s+|bio\s+)?course\??$/.test(lower)
    || /^(?:open|show|view)\s+(?:my\s+|the\s+)?(?:usabo(?:\s+(?:biology|bio))?|biology|bio)(?:\s+course)?\s+lessons?\??$/.test(lower)
  ) {
    const next = nextTargetFor(b);
    if (!next) {
      if (doneLessonCount(b) >= LESSON_COUNT) {
        open({ screen: 'path' });
        return result('You have finished every lesson in the USABO Biology course. Say “start my biology review” to keep it fresh.', { undoable: false });
      }
      open({ screen: 'path' });
      return result('Opening your USABO Biology course.', { undoable: false });
    }
    if (next.type === 'checkpoint') {
      const { total, passMark } = checkpointTotals(next.unit);
      open({ screen: 'checkpoint', unitId: next.unit.id });
      return result(`All lessons in ${unitLabel(next.unit)} are done. Starting the Unit ${next.unit.num} checkpoint — ${total} questions, pass mark ${passMark} of ${total}.`, { undoable: false });
    }
    open({ screen: 'intro', unitId: next.unit.id, lessonId: next.lesson.id });
    return result(`Continuing with “${next.lesson.title}” — ${unitLabel(next.unit)}, ${plural(Number(next.lesson.q) || 0, 'question')}. Say “start my next biology lesson” to play it now.`, { undoable: false });
  }

  /* ----- start the next biology lesson directly ----- */
  if (
    /^(?:start|play|begin|do|practi[sc]e|take)\s+(?:my\s+|the\s+)?(?:(?:next|current)\s+)?(?:usabo\s+|biology\s+|bio\s+)?(?:course\s+)?lesson\??$/.test(lower)
    || /^(?:start|play|begin|do|practi[sc]e|take)\s+(?:my\s+|the\s+)?(?:next|current)\s+lesson\s+(?:in|of|for)\s+(?:usabo|biology|bio)(?: course)?\??$/.test(lower)
  ) {
    const next = nextTargetFor(b);
    if (!next) {
      if (doneLessonCount(b) >= LESSON_COUNT) return result('You have finished every lesson in the USABO Biology course. Say “start my biology review” to keep it fresh.');
      return result('Nothing is open right now. Say “open my biology course” to see the path.');
    }
    if (next.type === 'checkpoint') {
      const { total, passMark } = checkpointTotals(next.unit);
      open({ screen: 'checkpoint', unitId: next.unit.id });
      return result(`All lessons in ${unitLabel(next.unit)} are done, so I am starting the Unit ${next.unit.num} checkpoint — ${total} questions, pass mark ${passMark} of ${total}.`, { undoable: false });
    }
    const l = next.lesson;
    open({ screen: 'lesson', unitId: next.unit.id, lessonId: l.id });
    const replay = lessonDone(b, l.id) ? ' You have done this one before, so it is good practice.' : '';
    return result(`Starting “${l.title}” — ${unitLabel(next.unit)}, ${plural(Number(l.q) || 0, 'question')}.${replay}`, { undoable: false });
  }

  /* ----- start or open a named lesson ----- */
  const lessonMatch = cleaned.match(/^(?:start|play|begin|do|practi[sc]e|open|show|view|launch)\s+(?:the\s+|my\s+|a\s+)?(?:(?:usabo|biology|bio)\s+)?(?:course\s+)?lesson\s+(?:on\s+|about\s+|called\s+|for\s+)?(.+?)\??$/i)
    || cleaned.match(/^(?:start|play|begin|do|practi[sc]e|open|show|view|launch)\s+(?:the\s+|my\s+)?(?:usabo|biology|bio)\s+(?:lesson|topic)\s+(?:on\s+|about\s+|called\s+|for\s+)?(.+?)\??$/i);
  if (lessonMatch) {
    const query = lessonMatch[1];
    const found = lessonCandidates(query, 0.5)[0];
    if (!found) return lessonNotFound(query);
    const { lesson: l, unit: u, index } = found;
    const verb = (lessonMatch[0].match(/^[a-z]+/i) || [''])[0].toLowerCase();
    const wantsPlay = /^(?:start|play|begin|do|practi[sc]e)$/.test(verb) || /\bstart\b/i.test(lessonMatch[0]);
    const isOpen = lessonUnlocked(b, u, index);
    if (!isOpen) {
      open({ screen: 'intro', unitId: u.id, lessonId: l.id });
      return result(`“${l.title}” is in ${unitLabel(u)} and is locked for now. I opened its page — finish the earlier lessons first, or say “jump ahead to unit ${u.num} in biology” to unlock the unit.`, { undoable: false });
    }
    if (wantsPlay) {
      open({ screen: 'lesson', unitId: u.id, lessonId: l.id });
      const replay = lessonDone(b, l.id) ? ' You have done this one before, so it is good practice.' : ' Good luck!';
      return result(`Starting “${l.title}” — ${unitLabel(u)}, ${plural(Number(l.q) || 0, 'question')}.${replay}`, { undoable: false });
    }
    open({ screen: 'intro', unitId: u.id, lessonId: l.id });
    return result(`Opening “${l.title}” — ${unitLabel(u)}, ${plural(Number(l.q) || 0, 'question')}${lessonDone(b, l.id) ? ' · done' : ''}.`, { undoable: false });
  }

  /* ----- review session ----- */
  const reviewMain = /^(?:start|begin|do|open|run|launch|take)\s+(?:my\s+|the\s+)?(?:daily\s+|spaced\s+)?(?:usabo\s+|biology\s+|bio\s+)?(?:course\s+)?review(?:\s+(?:session|time))?\??$/.test(lower);
  const reviewNamed = /^(?:start|begin|do|open|run|launch|take)\s+(?:my\s+|the\s+)?review\s+(?:for|of)\s+(?:the\s+)?(?:usabo|biology|bio)(?:\s+course)?\??$/.test(lower)
    || /^review\s+(?:my\s+)?(?:usabo|biology|bio)(?:\s+course)?\s+(?:questions|mistakes|due|cards|review)\??$/.test(lower)
    || /^(?:usabo|biology|bio)\s+course\s+review\s+(?:session|time)\??$/.test(lower);
  const hasBioDeck = (state.decks || []).some((d) => d && typeof d.name === 'string' && /^(?:ap\s+|ib\s+)?(?:usabo|biology|bio)(?:\s+course)?$/i.test(d.name.trim()));
  if (reviewMain || (reviewNamed && (!hasBioDeck || /\bcourse\b/.test(lower)))) {
    const ms = masteryStats(b);
    if (!ms.due) {
      return result(`Nothing is due for biology review right now.${ms.mistakes ? ` You have ${plural(ms.mistakes, 'question')} in your mistake bank — they come back when a lesson or review is due.` : ' Finish a lesson to add questions to your review queue.'}`);
    }
    open({ screen: 'review' });
    return result(`Starting your biology review — ${plural(ms.due, 'question')} due. No hearts are lost in review.`, { undoable: false });
  }

  /* ----- checkpoint ----- */
  const cpMatch = cleaned.match(/^(?:start|begin|take|open|do|pass|play)\s+(?:the\s+|my\s+)?(?:(?:usabo|biology|bio)\s+)?(?:course\s+)?(?:unit\s+(\d+|[a-z]+(?:-[a-z]+)?)\s+)?(?:(?:usabo|biology|bio)\s+)?checkpoint(?:\s+(?:for|of|in)\s+unit\s+(\d+|[a-z]+(?:-[a-z]+)?))?(?:\s+(?:for|in|of)\s+(?:the\s+)?(?:usabo|biology|bio)(?: course)?)?\??$/i)
    || cleaned.match(/^(?:usabo|biology|bio)(?: course)?\s+unit\s+(\d+|[a-z]+(?:-[a-z]+)?)\s+checkpoint\??$/i);
  if (cpMatch) {
    const n = unitNumOf(cpMatch[1] || cpMatch[2] || '');
    let u;
    if (Number.isFinite(n)) {
      u = unitByNum(n);
      if (!u) return fail(`There are ${UNIT_COUNT} units in the USABO Biology course. Try “start the biology checkpoint for unit 1”.`);
    } else {
      u = readyCheckpointUnit(b) || activeUnit(b);
    }
    const cp = checkpointInfo(b, u);
    const { total, passMark } = checkpointTotals(u);
    if (!unitUnlocked(b, u.id)) {
      return result(`${unitLabel(u)} is locked. Pass the previous unit checkpoint first, or say “jump ahead to unit ${u.num} in biology”.`);
    }
    if (!cp.ready) {
      const left = Math.max(0, cp.total - cp.done);
      return result(`The ${unitLabel(u)} checkpoint is not open yet. Finish ${plural(left, 'more lesson')} in Unit ${u.num} first — say “what lessons are in biology unit ${u.num}” to see them.`);
    }
    if (!cp.unlocked) return result(`The ${unitLabel(u)} checkpoint is locked for now.`);
    open({ screen: 'checkpoint', unitId: u.id });
    if (cp.passed) return result(`Starting the Unit ${u.num} checkpoint again — ${total} questions, pass mark ${passMark} of ${total}. Your best so far is ${cp.best}/${total}.`, { undoable: false });
    return result(`Starting the Unit ${u.num} checkpoint — ${total} questions, pass mark ${passMark} of ${total}. Good luck!`, { undoable: false });
  }

  /* ----- jump ahead (unlock a unit) ----- */
  const jumpMatch = cleaned.match(/^(?:jump(?:\s+ahead)?|skip(?:\s+ahead)?|leap(?:\s+ahead)?)\s+to\s+(?:(?:usabo|biology|bio)\s+)?unit\s+(\d+|[a-z]+(?:-[a-z]+)?)(?:\s+(?:in|of|for)\s+(?:the\s+)?(?:usabo|biology|bio)(?: course)?)?\??$/i)
    || cleaned.match(/^(?:unlock|open early)\s+(?:(?:usabo|biology|bio)\s+)?(?:course\s+)?unit\s+(\d+|[a-z]+(?:-[a-z]+)?)(?:\s+(?:in|of|for)\s+(?:the\s+)?(?:usabo|biology|bio)(?: course)?)?\??$/i);
  const jumpExplicit = /\b(?:usabo|biology|bio)\b/i.test(cleaned) || /\b(?:ahead|unlock|open early)\b/i.test(cleaned);
  if (jumpMatch && jumpExplicit) {
    const n = unitNumOf(jumpMatch[1]);
    const u = unitByNum(n);
    if (!u) return fail(`There are ${UNIT_COUNT} units in the USABO Biology course. Try “jump ahead to unit 5 in biology”.`);
    if (!api || typeof api.perform !== 'function') return fail('I cannot change your course progress right now.');
    if (unitUnlocked(b, u.id)) {
      const first = u.lessons.find((l, i) => lessonUnlocked(b, u, i) && !lessonDone(b, l.id)) || u.lessons[0];
      open({ screen: 'intro', unitId: u.id, lessonId: first.id });
      return result(`${unitLabel(u)} is already unlocked. Opening “${first.title}”.`, { undoable: false });
    }
    api.perform((s) => {
      const bio = ensureBio(s);
      bio.unlocked = bio.unlocked || {};
      bio.unlocked[u.id] = 'jump';
    });
    const first = u.lessons[0];
    open({ screen: 'intro', unitId: u.id, lessonId: first.id });
    return editResult(`${unitLabel(u)} is unlocked for now. Opening its first lesson, “${first.title}”. Pass a checkpoint on the way for the full run.`);
  }

  /* ----- guidebook (hub for a unit, or notes for a lesson) ----- */
  let hubUnit = null, hubCurrent = false, topic = null;
  if (/^(?:(?:open|read|show(?: me)?|view|go to|goto|browse|launch)\s+)?(?:my\s+|the\s+)?(?:usabo|biology|bio)(?:\s+course)?\s+(?:lesson\s+)?notes\??$/i.test(lower)) {
    hubCurrent = true;
  } else if ((m = cleaned.match(/^(?:open|read|show(?: me)?|view|go to|goto|browse|launch)\s+(?:the\s+|my\s+)?unit\s+(\d+|[a-z]+(?:-[a-z]+)?)\s+(?:(?:usabo|biology|bio)\s+)?(?:course\s+)?guidebook\??$/i))) {
    hubUnit = unitNumOf(m[1]);
  } else if ((m = cleaned.match(/^(?:open|read|show(?: me)?|view|go to|goto|browse|launch)?\s*(?:the\s+|my\s+)?(?:(?:usabo|biology|bio)\s+)?(?:course\s+)?guidebook(?:\s+(.+?))?\??$/i)) && /\bguidebook\b/i.test(cleaned)) {
    const tail = (m[1] || '').trim();
    if (!tail) { hubCurrent = true; }
    else {
      const tm = tail.match(/^(?:for|of|on|in)\s+(?:the\s+)?(?:(?:usabo|biology|bio)\s+)?(?:course\s+)?unit\s+(\d+|[a-z]+(?:-[a-z]+)?)$/i) || tail.match(/^unit\s+(\d+|[a-z]+(?:-[a-z]+)?)$/i);
      if (tm) hubUnit = unitNumOf(tm[1]);
      else topic = tail.replace(/^(?:for|of|on|in|about)\s+/i, '').trim();
    }
  } else if ((m = cleaned.match(/^(?:open|read|show(?: me)?|view|go to|goto|browse)\s+(?:the\s+|my\s+)?(?:(?:usabo|biology|bio)\s+)(?:course\s+)?(?:guidebook\s+|lesson\s+)?notes?\s+(?:for|on|about|of)\s+(.+?)\??$/i))) {
    topic = m[1];
  }
  if (hubUnit !== null || hubCurrent || topic) {
    if (topic) {
      const found = lessonCandidates(topic, 0.5)[0];
      if (!found) return lessonNotFound(topic);
      open({ screen: 'notes', unitId: found.unit.id, lessonId: found.lesson.id });
      return result(`Opening the guidebook notes for “${found.lesson.title}” — ${unitLabel(found.unit)}.`, { undoable: false });
    }
    let u;
    if (hubUnit !== null) {
      u = unitByNum(hubUnit);
      if (!u) return fail(`There are ${UNIT_COUNT} units in the USABO Biology course. Try “open the biology guidebook for unit 1”.`);
    } else {
      u = activeUnit(b);
    }
    const locked = !unitUnlocked(b, u.id);
    open({ screen: 'guidebook', unitId: u.id });
    return result(`Opening the ${unitLabel(u)} guidebook — ${plural(u.lessons.length, 'lesson')} of notes${locked ? ' (the unit is locked, but you can still read the notes)' : ''}. Say “start the lesson <title>” to practise one.`, { undoable: false });
  }

  /* ----- daily goal ----- */
  const goalMatch = cleaned.match(/^(?:set|change|update)\s+(?:my\s+|the\s+)?(?:(?:usabo|biology|bio)(?:\s+course)?|course)\s+(?:daily\s+)?(?:xp\s+)?goal(?:\s+(?:for|in|of)\s+(?:the\s+)?course)?\s+(?:to\s+)?(\d+)\s*(?:xp|points?)?(?:\s+(?:a|per)\s+day)?\??$/i)
    || cleaned.match(/^(?:set|change|update)\s+(?:my\s+|the\s+)?daily\s+(?:usabo|biology|bio)(?:\s+course)?\s+(?:xp\s+)?goal\s+(?:to\s+)?(\d+)\s*(?:xp|points?)?\??$/i)
    || cleaned.match(/^(?:set|change|update)\s+(?:my\s+|the\s+)?(?:usabo|biology|bio)(?:\s+course)?\s+daily\s+(?:xp\s+)?goal\s+(?:to\s+)?(\d+)\s*(?:xp|points?)?\??$/i);
  if (goalMatch) {
    if (!api || typeof api.perform !== 'function') return fail('I cannot change your biology goal right now.');
    const asked = Math.round(Number(goalMatch[1]));
    const goal = Math.max(10, Math.min(200, asked));
    api.perform((s) => { const bio = ensureBio(s); bio.goal = goal; });
    const note = goal !== asked ? ' I keep the goal between 10 and 200 XP.' : '';
    const left = Math.max(0, goal - b.dailyXp);
    return editResult(`Daily biology goal set to ${goal} XP.${note} Today: ${b.dailyXp} XP${left ? ` — ${left} XP to go.` : ' — goal reached!'}`);
  }

  /* ----- sounds on or off ----- */
  const soundMatch = cleaned.match(/^(?:turn|switch|set)\s+(?:the\s+|my\s+)?(?:(?:usabo|biology|bio)\s+)?(?:course\s+)?sounds?\s+(?:to\s+)?(on|off)\??$/i)
    || cleaned.match(/^(?:turn|switch)\s+(on|off)\s+(?:the\s+|my\s+)?(?:(?:usabo|biology|bio)\s+)?(?:course\s+)?sounds?\??$/i)
    || cleaned.match(/^(mute|unmute)\s+(?:the\s+|my\s+)?(?:usabo|biology|bio)(?:\s+course)?(?:\s+sounds?)?\??$/i)
    || cleaned.match(/^(?:usabo|biology|bio)(?:\s+course)?\s+sounds?\s+(on|off)\??$/i);
  if (soundMatch) {
    if (!api || typeof api.perform !== 'function') return fail('I cannot change biology sounds right now.');
    const word = String(soundMatch[1]).toLowerCase();
    const on = word === 'on' || word === 'unmute';
    if (b.sound === on) return result(`Biology sounds are already ${on ? 'on' : 'off'}.`);
    api.perform((s) => { const bio = ensureBio(s); bio.sound = on; });
    return editResult(`Biology sounds are now ${on ? 'on' : 'off'}.`);
  }

  /* ----- practice hub ----- */
  if (
    /^(?:open|show(?: me)?|go to|goto|view|launch|start)\s+(?:my\s+|the\s+)?(?:(?:usabo|biology|bio)(?:\s+course)?\s+)?(?:practice\s+(?:hub|page|screen|centre|center)|practice|progress\s+hub|mastery\s+hub|practice\s+and\s+progress)\??$/.test(lower)
    || /^(?:open|show(?: me)?|view|launch)\s+(?:my\s+|the\s+)?(?:usabo|biology|bio)(?:\s+course)?\s+(?:practice|progress|mastery|stats)\??$/.test(lower)
    || /^(?:usabo|biology|bio)(?:\s+course)?\s+(?:practice\s+hub|progress\s+hub|mastery)\??$/.test(lower)
  ) {
    open({ screen: 'practice' });
    return result('Opening your biology practice hub — mastery by section, daily mix, weak spots, drills and the mock exam.', { undoable: false });
  }

  /* ----- mock exam ----- */
  if (
    /^(?:start|begin|take|do|run|launch|open)\s+(?:a\s+|the\s+|my\s+)?(?:(?:usabo|biology|bio)(?:\s+course)?\s+)?(?:mock|practice|full)\s+exam(?:\s+(?:in|for|of)\s+(?:the\s+)?(?:usabo|biology|bio)(?:\s+course)?)?\??$/.test(lower)
    || /^(?:mock|practice)\s+exam(?:\s+(?:in|for|of)\s+(?:the\s+)?(?:usabo|biology|bio)(?:\s+course)?)?\??$/.test(lower)
  ) {
    open({ screen: 'mock' });
    return result('Starting a biology mock exam — 25 questions from every section, 25-minute timer, no hearts. Answers and explanations come at the end.', { undoable: false });
  }

  /* ----- daily mix ----- */
  if (
    /^(?:start|begin|do|take|run|launch|open)\s+(?:my\s+|the\s+)?(?:daily\s+)?(?:(?:usabo|biology|bio)(?:\s+course)?\s+)?(?:daily\s+)?mix(?:ed)?(?:\s+(?:practice|practise|questions|review|session))?(?:\s+(?:in|for|of)\s+(?:the\s+)?(?:usabo|biology|bio)(?:\s+course)?)?\??$/.test(lower)
    || /^(?:daily\s+)?mix(?:ed)?(?:\s+(?:practice|practise|questions|review))?\s+(?:in|for|of)\s+(?:the\s+)?(?:usabo|biology|bio)(?:\s+course)?\??$/.test(lower)
  ) {
    open({ screen: 'mix' });
    return result('Starting your daily biology mix — up to 10 questions from reviews due, weak spots and fresh material. No hearts lost.', { undoable: false });
  }

  /* ----- weak spots ----- */
  if (
    /^(?:start|begin|do|practi[sc]e|fix|review|open|launch)\s+(?:my\s+|the\s+)?(?:(?:usabo|biology|bio)(?:\s+course)?\s+)?weak(?:\s+)?(?:spots?|areas?|questions?|points?)(?:\s+(?:in|for|of)\s+(?:the\s+)?(?:usabo|biology|bio)(?:\s+course)?)?\??$/.test(lower)
    || /^(?:what(?:'s| are)|show(?: me)?)\s+my\s+(?:(?:usabo|biology|bio)\s+)?weak\s+(?:spots?|areas?)\??$/.test(lower)
  ) {
    const n = weakSpotCount(b);
    if (!n) return result('You have no weak spots right now. Finish a lesson or drill and I will track anything you miss.');
    open({ screen: 'weak' });
    return result(`Starting biology weak-spot practice — ${plural(n, 'question')} to work on. These are questions you missed or have not locked in yet.`, { undoable: false });
  }

  /* ----- rapid drills ----- */
  const drillMatch = cleaned.match(/^(?:start|begin|do|take|run|open|launch)\s+(?:a\s+|the\s+|my\s+)?(?:(?:mixed|rapid|quick|short|daily|usabo|biology|bio|course)\s+)*drill(?:\s+(?:on|for|in|about|of)\s+(.+?))?\??$/i);
  if (drillMatch) {
    const topicRaw = String(drillMatch[1] || '').trim();
    let sec = 'all';
    let label = 'a mix of all sections';
    if (topicRaw && !/^(?:mixed|random|all|everything)$/i.test(topicRaw)) {
      const nt = norm(topicRaw);
      const hit = DRILL_TOPICS.find((d) => d.keys.some((k) => nt === k || nt.includes(k) || (nt.length >= 4 && k.includes(nt))));
      if (!hit) {
        return fail(`I could not find a biology drill on “${cap(topicRaw)}”. Try cell biology, genetics, ecology, plant physiology, anatomy, physiology, evolution, ethology or biostatistics — or say “start a mixed biology drill”.`);
      }
      sec = hit.id;
      label = hit.label;
    }
    open({ screen: 'drill', section: sec });
    return result(`Starting a rapid drill on ${label} — 6 questions, no hearts, with an explanation after each one.`, { undoable: false });
  }

  /* ----- daily quests ----- */
  if (
    /^(?:what(?:'s| are)|show(?: me)?|check|list)\s+(?:my\s+)?(?:(?:usabo|biology|bio)(?:\s+course)?\s+)?(?:daily\s+)?quests?(?:\s+(?:today|for today|in biology))?\??$/.test(lower)
    || /^(?:(?:usabo|biology|bio)(?:\s+course)?\s+)?daily\s+quests?(?:\s+(?:progress|status|today))?\??$/.test(lower)
    || /^(?:how\s+are|how\s+is)\s+my\s+(?:(?:usabo|biology|bio)\s+)?(?:daily\s+)?quests?(?:\s+going)?\??$/.test(lower)
  ) {
    const list = questInfo(b);
    const lines = list.map((q) => `${q.claimed ? '✓' : q.done ? '★' : '•'} ${q.title} — ${q.value}/${q.target}${q.claimed ? ' (claimed)' : q.done ? ` (ready: +${q.reward} XP)` : ''}`);
    const ready = list.filter((q) => q.done && !q.claimed).length;
    const tail = ready ? ' Say “claim my biology quests” to collect the bonus XP.' : ' Quests reset every day.';
    return result(`Today's biology quests:\n${lines.join('\n')}${tail}`);
  }
  if (
    /^(?:claim|collect|turn in|pick up)\s+(?:my\s+|the\s+)?(?:(?:usabo|biology|bio)(?:\s+course)?\s+)?(?:daily\s+)?quests?(?:\s+(?:rewards?|xp))?\??$/.test(lower)
    || /^(?:claim|collect)\s+(?:my\s+)?(?:(?:usabo|biology|bio)\s+)?(?:daily\s+)?quest\s+rewards?\??$/.test(lower)
  ) {
    const list = questInfo(b);
    const ready = list.filter((q) => q.done && !q.claimed);
    if (!ready.length) {
      const open_ = list.filter((q) => !q.claimed).map((q) => `${q.title} (${q.value}/${q.target})`);
      return result(open_.length ? `No biology quests are ready to claim yet. Today: ${open_.join(', ')}.` : 'You have already claimed all of today\'s biology quests. New ones arrive tomorrow.');
    }
    if (!api || typeof api.perform !== 'function') return fail('I cannot claim your biology quests right now.');
    const reward = ready.reduce((n, q) => n + q.reward, 0);
    api.perform((s) => {
      const bio = ensureBio(s);
      const day = todayKey();
      if (!bio.quests || bio.quests.day !== day) bio.quests = { day, xp: 0, answered: 0, correct: 0, sessions: 0, claimed: {} };
      bio.quests.claimed = bio.quests.claimed && typeof bio.quests.claimed === 'object' ? bio.quests.claimed : {};
      for (const q of ready) bio.quests.claimed[q.id] = true;
      if (!bio.daily || bio.daily.day !== day) bio.daily = { day, xp: 0 };
      bio.xp = (Number(bio.xp) || 0) + reward;
      bio.daily.xp = (Number(bio.daily.xp) || 0) + reward;
      // Quest rewards count toward the daily XP quest, exactly like claiming in the course UI.
      bio.quests.xp = Math.min(20, Math.max(0, Number(bio.quests.xp) || 0) + reward);
    });
    return editResult(`Claimed ${plural(ready.length, 'biology quest')}: ${ready.map((q) => q.title).join(', ')}. +${reward} XP added.`);
  }

  return null;
}

function dailyBit(b) {
  if (!b.dailyXp) return '';
  const left = Math.max(0, b.goal - b.dailyXp);
  return ` Today: ${b.dailyXp} of ${b.goal} XP${left ? ` (${left} to go).` : ' — goal reached!'}`;
}
