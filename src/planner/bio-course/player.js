// Lesson, checkpoint, review, practice, drill and mock-exam player for the USABO Biology course (v2).
import {
  B, esc, todayKey, loadUnit, unitMeta, nextUnitMeta, lessonInfo, nextTarget, ls,
  checkpointState, recordAnswer, dueReviewIds, save, grantXp,
  touchStreak, shuffleWith, fmtClock, COURSE, toast, learnCards, fixNoteDom, setActive, enterScreen,
  QUESTION_TYPES, questTick, questList, questionSectionId, ensureQuestions, loadDrills, loadAllUnits,
  weakQuestionIds,
} from './runtime.js';
import { sfx } from './sound.js';
import { ico } from './icons.js';

const PASS_MARK = 8;
const PRAISE = ['Nice!', 'Correct!', 'Yes!', 'You got it!', 'Sharp!', 'Exactly!', 'Brilliant!'];
const MOCK_COUNT = 25;
const MOCK_MS = 25 * 60 * 1000;
const CHOICE_TYPES = new Set(['cloze', 'def', 'table', 'mcq', 'tf']);
let stepSeq = 0;
let mockTimerId = 0;

function withKey(st) {
  stepSeq++;
  return { ...st, k: `${st.id || 'step'}@${stepSeq}` };
}

function clip(s, n) {
  const t = String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
  return t.length > n ? t.slice(0, n - 1) + '…' : t;
}

function baseSession(kind, extra) {
  return {
    kind, mode: '', queue: [], idx: 0, hearts: kind === 'lesson' || kind === 'checkpoint' ? 5 : Infinity,
    combo: 0, maxCombo: 0, firstTry: 0, totalOrig: 0, wrong: new Set(), requeued: new Set(), graded: {},
    examDrafts: {}, checked: false, pick: null, pickRight: false, shown: false, examNotes: '',
    matchSel: null, matched: [], matchOrder: [], matchMistake: false, matchMistakeLogged: false, matchFlash: null,
    multiPick: [], order: [], numVal: '', hintUsed: false, hintText: '', elim: [], hintsTotal: 0,
    startedAt: Date.now(), finished: false, result: null, learnSkipped: false,
    examMode: false, deadline: 0, retryIds: [], ...extra,
  };
}

function hasHearts(s) { return s.kind === 'lesson' || s.kind === 'checkpoint'; }
function questionOptions(q) { return q && q.t === 'tf' ? ['True', 'False'] : ((q && q.options) || []); }
function isChoiceType(q) { return !!q && CHOICE_TYPES.has(q.t); }

function shuffleOrder(n, seedStr) {
  const out = shuffleWith(Array.from({ length: n }, (_, i) => i), seedStr);
  if (n > 1 && out.every((v, i) => v === i)) {
    const t = out[0]; out[0] = out[1]; out[1] = t;
  }
  return out;
}

function parseNum(v) {
  const raw = String(v == null ? '' : v).trim().replace(/[−–]/g, '-').replace(/,/g, '');
  if (!raw || !/^[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?$/i.test(raw)) return NaN;
  return Number(raw);
}
function numOk(q, raw) {
  const v = parseNum(raw);
  if (!Number.isFinite(v)) return false;
  const answer = Number(q.answer);
  const tol = Number.isFinite(Number(q.tol)) ? Math.abs(Number(q.tol)) : 0.001;
  return Math.abs(v - answer) <= tol + 1e-9;
}
function sameSet(a, b) {
  const A = [...new Set(a || [])].sort((x, y) => x - y);
  const B = [...new Set(b || [])].sort((x, y) => x - y);
  return A.length === B.length && A.every((v, i) => v === B[i]);
}
function stepOk(s, q) {
  if (q.t === 'multi') return sameSet(s.multiPick, q.answers || []);
  if (q.t === 'order') return (q.items || []).every((_, i) => s.order[i] === i);
  if (q.t === 'num') return numOk(q, s.numVal);
  return s.pick === q.a;
}
function canCheck(s, q) {
  if (s.checked || !q) return false;
  if (q.t === 'multi') return s.multiPick.length > 0;
  if (q.t === 'order') return s.order.length === (q.items || []).length;
  if (q.t === 'num') return Number.isFinite(parseNum(s.numVal));
  if (q.t === 'match' || q.t === 'learn' || q.t === 'exam') return false;
  return s.pick != null;
}

function resetQuestion(s) {
  const q = s.queue[s.idx];
  s.checked = false; s.pick = null; s.pickRight = false; s.shown = false; s.examNotes = '';
  s.matchSel = null; s.matched = []; s.matchMistake = false; s.matchMistakeLogged = false; s.matchFlash = null;
  s.multiPick = []; s.order = []; s.numVal = ''; s.hintUsed = false; s.hintText = ''; s.elim = [];
  if (!q) return;
  if (q.t === 'match') s.matchOrder = shuffleWith((q.pairs || []).map((_, i) => i), q.id + ':' + s.idx);
  if (q.t === 'order') s.order = shuffleOrder((q.items || []).length, q.id + ':' + s.idx);
  if (q.t === 'learn') return;
  const key = q.k || q.id;
  if (!s.examDrafts) s.examDrafts = {};
  if (q.t === 'exam' && typeof s.examDrafts[key] === 'string') s.examNotes = s.examDrafts[key];
  const g = s.graded && s.graded[key];
  if (g) {
    // Already graded on this step: show the recorded result. Never ask it again or give credit twice.
    s.checked = true; s.pickRight = !!g.ok; s.pick = g.pick == null ? null : g.pick; s.shown = q.t === 'exam';
    if (q.t === 'match') { s.matched = (q.pairs || []).map((_, i) => i); s.matchOrder = (q.pairs || []).map((_, i) => i); }
    else if (q.t === 'multi') s.multiPick = Array.isArray(g.arr) ? g.arr.filter((i) => Number.isInteger(i) && i >= 0 && i < (q.options || []).length) : [];
    else if (q.t === 'order') s.order = Array.isArray(g.arr) && g.arr.length === (q.items || []).length ? g.arr.slice() : (q.items || []).map((_, i) => i);
    else if (q.t === 'num') s.numVal = typeof g.arr === 'string' && g.arr ? g.arr : String(q.answer);
  }
}

/* ============================ SESSION START ============================ */
function lessonSteps(lesson) {
  const cards = learnCards(lesson);
  const learn = cards.map((card, i) => ({ t: 'learn', id: `${lesson.id}#l${i + 1}`, card, no: i + 1, total: cards.length, part: 'learn' }));
  const quiz = (lesson.questions || []).map((q) => ({ ...q, part: 'quiz' }));
  const chal = (lesson.challenge || []).map((q) => ({ ...q, part: 'challenge' }));
  return [...learn, ...quiz, ...chal].map(withKey);
}

function snapshotActive(s) {
  return {
    unitId: s.unitId, lessonId: s.lessonId, idx: s.idx, hearts: s.hearts, combo: s.combo, maxCombo: s.maxCombo,
    firstTry: s.firstTry, totalOrig: s.totalOrig, wrong: [...s.wrong], requeued: [...s.requeued],
    order: s.queue.map((st) => st.id), keys: s.queue.map((st) => st.k || st.id),
    graded: s.graded || {}, examDrafts: s.examDrafts || {},
    startedAt: s.startedAt, learnSkipped: !!s.learnSkipped, checked: !!s.checked, pick: s.pick, pickRight: !!s.pickRight,
    shown: !!s.shown, examNotes: s.examNotes || '',
    matched: s.matched.slice(), matchOrder: s.matchOrder.slice(), matchSel: s.matchSel, matchMistake: !!s.matchMistake,
    matchMistakeLogged: !!s.matchMistakeLogged,
    multiPick: s.multiPick.slice(), pickOrder: s.order.slice(), numVal: s.numVal || '',
    hintUsed: !!s.hintUsed, hintText: s.hintText || '', elim: s.elim.slice(), hintsTotal: s.hintsTotal || 0,
    savedAt: Date.now(),
  };
}

function applySnapshot(s, act, baseSteps) {
  const requeued = Array.isArray(act.requeued) ? act.requeued : [];
  let queue = null;
  if (Array.isArray(act.order) && act.order.length) {
    // Rebuild the exact saved order (including requeued quiz questions) by step id.
    const pool = baseSteps.map((st) => ({ st, used: false }));
    const keys = Array.isArray(act.keys) ? act.keys : [];
    queue = [];
    for (let i = 0; i < act.order.length; i++) {
      const id = act.order[i];
      const slot = pool.find((p) => !p.used && p.st.id === id) || pool.find((p) => p.st.id === id);
      if (!slot) continue;
      slot.used = true;
      const savedKey = typeof keys[i] === 'string' && keys[i] ? keys[i] : '';
      queue.push({ ...slot.st, k: savedKey || withKey(slot.st).k });
    }
    const rest = pool.filter((p) => !p.used).map((p) => p.st);
    if (rest.length) {
      const ci = queue.findIndex((st) => st.part === 'challenge');
      const at = ci < 0 ? queue.length : ci;
      queue = [...queue.slice(0, at), ...rest.filter((st) => st.part !== 'challenge'), ...queue.slice(at), ...rest.filter((st) => st.part === 'challenge')];
    }
  }
  if (!queue || !queue.length) {
    queue = baseSteps.slice();
    if (requeued.length) {
      const moves = [];
      for (const rid of requeued) {
        const i = queue.findIndex((st) => st.t !== 'learn' && st.part !== 'challenge' && st.id === rid);
        if (i < 0) continue;
        const [st] = queue.splice(i, 1);
        moves.push({ ...st, k: `${st.k || st.id}~r` });
      }
      if (moves.length) {
        const ci = queue.findIndex((st) => st.part === 'challenge');
        queue = ci < 0 ? [...queue, ...moves] : [...queue.slice(0, ci), ...moves, ...queue.slice(ci)];
      }
    }
  }
  s.queue = queue;
  s.idx = Math.max(0, Math.min(queue.length - 1, Number(act.idx) || 0));
  const hearts = Number(act.hearts);
  s.hearts = Number.isFinite(hearts) && hearts > 0 ? Math.min(5, Math.round(hearts)) : s.hearts;
  s.combo = Math.max(0, Number(act.combo) || 0);
  s.maxCombo = Math.max(s.combo, Number(act.maxCombo) || 0);
  s.firstTry = Math.max(0, Number(act.firstTry) || 0);
  s.wrong = new Set(Array.isArray(act.wrong) ? act.wrong : []);
  s.requeued = new Set(requeued);
  s.hintsTotal = Math.max(0, Number(act.hintsTotal) || 0);
  s.graded = {};
  if (act.graded && typeof act.graded === 'object') {
    for (const [k, g] of Object.entries(act.graded)) {
      if (g && typeof g === 'object') {
        s.graded[k] = {
          ok: !!g.ok, pick: Number.isInteger(g.pick) ? g.pick : null,
          arr: Array.isArray(g.arr) ? g.arr.filter((v) => Number.isInteger(v)) : (typeof g.arr === 'string' ? g.arr.slice(0, 40) : null),
          blank: !!g.blank,
        };
      }
    }
  }
  s.examDrafts = {};
  if (act.examDrafts && typeof act.examDrafts === 'object') {
    for (const [k, v] of Object.entries(act.examDrafts)) if (typeof v === 'string') s.examDrafts[k] = v.slice(0, 4000);
  }
  s.startedAt = Number(act.startedAt) || Date.now();
  s.learnSkipped = !!act.learnSkipped;
  const q = s.queue[s.idx];
  resetQuestion(s);
  if (!q || q.t === 'learn') return;
  const key = q.k || q.id;
  if (q.t === 'exam') {
    if (!s.examDrafts[key] && typeof act.examNotes === 'string' && act.examNotes) {
      s.examNotes = act.examNotes.slice(0, 4000);
      s.examDrafts[key] = s.examNotes;
    } else if (s.examDrafts[key]) {
      s.examNotes = s.examDrafts[key];
    }
  }
  if (s.graded[key]) return;
  s.shown = !!act.shown;
  if (q.t === 'match') {
    const n = (q.pairs || []).length;
    s.matched = Array.isArray(act.matched) ? act.matched.filter((i) => Number.isInteger(i) && i >= 0 && i < n) : [];
    if (Array.isArray(act.matchOrder) && act.matchOrder.length === n) s.matchOrder = act.matchOrder.slice();
    s.matchSel = act.matchSel == null ? null : Number(act.matchSel);
    s.matchMistake = !!act.matchMistake;
    s.matchMistakeLogged = !!act.matchMistakeLogged;
  } else if (q.t === 'multi') {
    if (Array.isArray(act.multiPick)) s.multiPick = act.multiPick.filter((i) => Number.isInteger(i) && i >= 0 && i < (q.options || []).length);
  } else if (q.t === 'order') {
    const n = (q.items || []).length;
    if (Array.isArray(act.pickOrder) && act.pickOrder.length === n && sameSet(act.pickOrder, Array.from({ length: n }, (_, i) => i))) s.order = act.pickOrder.slice();
  } else if (q.t === 'num') {
    if (typeof act.numVal === 'string') s.numVal = act.numVal.slice(0, 40);
  } else if (act.pick != null && Array.isArray(questionOptions(q)) && Number(act.pick) >= 0 && Number(act.pick) < questionOptions(q).length) {
    s.pick = Number(act.pick);
  }
  if (act.hintUsed) {
    s.hintUsed = true;
    s.hintText = typeof act.hintText === 'string' ? act.hintText.slice(0, 300) : '';
    const n = questionOptions(q).length;
    s.elim = Array.isArray(act.elim) ? act.elim.filter((i) => Number.isInteger(i) && i >= 0 && i < n) : [];
  }
  if (act.checked && (q.t !== 'exam' || act.shown)) {
    s.checked = true; s.pickRight = !!act.pickRight;
    s.graded[key] = {
      ok: !!act.pickRight, pick: q.t === 'match' || s.pick == null ? null : s.pick,
      arr: q.t === 'multi' ? s.multiPick.slice() : q.t === 'order' ? s.order.slice() : q.t === 'num' ? s.numVal : null,
    };
  }
}

export async function startLesson(unitId, lessonId, opts = {}) {
  const info = lessonInfo(lessonId);
  if (!info) return;
  const unit = await loadUnit(unitId);
  if (!B.open) return;
  const lesson = unit.lessons.find((l) => l.id === lessonId);
  const steps = lesson ? lessonSteps(lesson) : [];
  if (!lesson || !steps.some((st) => st.t !== 'learn' && st.t !== 'recap')) { toast('This lesson has no questions yet.'); return; }
  const act = !opts.fresh && B.s.active && B.s.active.lessonId === lessonId && (!B.s.active.unitId || B.s.active.unitId === unitId) ? B.s.active : null;
  const s = baseSession('lesson', {
    unitId, lessonId, unitTitle: unit.title, unitIcon: unit.icon, title: lesson.title, lessonUrl: lesson.url,
    queue: steps, totalOrig: steps.filter((st) => st.t !== 'learn').length,
    doneBefore: !!(ls(lessonId) && ls(lessonId).done),
  });
  if (act) applySnapshot(s, act, steps);
  else resetQuestion(s);
  B.session = s;
  B.screen = 'player';
  B.confirm = null;
  if (opts.fresh) setActive(null);
  renderPlayer({ keepScroll: false });
}

export async function startCheckpoint(unitId) {
  const meta = unitMeta(unitId);
  if (!meta) return;
  const cp = checkpointState(unitId);
  const unit = await loadUnit(unitId);
  if (!B.open) return;
  const seed = `${unitId}:${cp.attempts}:${todayKey()}`;
  const perLesson = unit.lessons.map((l) => shuffleWith(l.questions, seed + ':' + l.id));
  const picked = [];
  for (let round = 0; picked.length < 10; round++) {
    let added = false;
    for (const arr of perLesson) {
      if (arr[round]) {
        picked.push(arr[round]);
        added = true;
        if (picked.length >= 10) break;
      }
    }
    if (!added) break;
  }
  if (picked.length < 5) { toast('Not enough questions for a checkpoint yet.'); return; }
  const queue = shuffleWith(picked, seed + ':order').map(withKey);
  const s = baseSession('checkpoint', {
    unitId, unitTitle: meta.title, unitIcon: meta.icon, title: 'Unit checkpoint',
    queue, totalOrig: queue.length, passMark: Math.min(PASS_MARK, Math.ceil(queue.length * 0.8)), attemptNo: cp.attempts + 1,
  });
  resetQuestion(s);
  B.session = s;
  B.screen = 'player';
  B.confirm = null;
  renderPlayer({ keepScroll: false });
}

export async function startReview() {
  const due = dueReviewIds();
  if (!due.length) { toast('Nothing due for review right now. Finish a lesson to add questions to your review queue.'); return; }
  const ids = due.slice(0, 30);
  await ensureQuestions(ids);
  if (!B.open) return;
  const questions = ids.map((id) => B.qMap.get(id)).filter(Boolean).slice(0, 10);
  if (!questions.length) { toast('Review queue is empty.'); return; }
  const s = baseSession('review', { title: 'Daily review', queue: questions.map(withKey), totalOrig: questions.length });
  resetQuestion(s);
  B.session = s;
  B.screen = 'player';
  B.confirm = null;
  renderPlayer({ keepScroll: false });
}

/* ---------- practice, drills and mock exam ---------- */
function weakIds() {
  // The runtime owns which ids count as weak; the player only orders them (lowest box, most missed first).
  return weakQuestionIds().map((id) => {
    const m = B.s.mastery[id] || { box: 0, due: '' };
    const miss = B.s.mistakes[id] ? Number(B.s.mistakes[id].n) || 1 : 0;
    return { id, box: Number(m.box) || 0, miss, due: String(m.due || '') };
  }).sort((a, b) => a.box - b.box || b.miss - a.miss || a.due.localeCompare(b.due) || a.id.localeCompare(b.id)).map((x) => x.id);
}

async function mixIds() {
  const out = [];
  const add = (id) => { if (id && !out.includes(id) && out.length < 10) out.push(id); };
  const due = dueReviewIds();
  due.slice(0, 4).forEach(add);
  const weak = weakIds();
  weak.filter((id) => !out.includes(id)).slice(0, 4).forEach(add);
  // Fresh questions from the next lesson (load its unit only when needed).
  const t = nextTarget();
  if (t && t.type === 'lesson') {
    const info = lessonInfo(t.lesson.id);
    if (info) {
      let unit = B.unitCache.get(info.unit.id);
      if (!unit) { try { unit = await loadUnit(info.unit.id); } catch (e) { unit = null; } }
      const lesson = unit && unit.lessons.find((l) => l.id === t.lesson.id);
      const fresh = lesson ? (lesson.questions || []).filter((q) => q.t !== 'exam' && !B.s.mastery[q.id]) : [];
      const seed = 'mix:' + todayKey() + ':' + ((B.s.stats && B.s.stats.answered) || 0);
      for (const q of shuffleWith(fresh, seed).slice(0, 5)) add(q.id);
    }
  }
  if (out.length < 10) due.slice(4).forEach(add);
  if (out.length < 10) weak.forEach(add);
  const seed = 'mixorder:' + todayKey() + ':' + ((B.s.quests && B.s.quests.answered) || 0);
  return shuffleWith(out, seed).slice(0, 10);
}

export async function startPractice(mode = 'mix') {
  let ids = mode === 'weak' ? weakIds() : await mixIds();
  if (!B.open) return false;
  if (!ids.length) {
    toast(mode === 'weak' ? 'No weak spots right now. Finish a lesson or drill first.' : 'Nothing to mix yet. Finish a lesson to unlock new questions.');
    return false;
  }
  // Try a few candidate windows so removed or exam-only ids do not empty the session.
  let questions = [];
  for (let start = 0; start < Math.min(ids.length, 30) && questions.length < 10; start += 6) {
    const batch = ids.slice(start, start + 16);
    await ensureQuestions(batch);
    for (const id of batch) {
      const q = B.qMap.get(id);
      if (q && q.t !== 'exam' && !questions.some((x) => x.id === q.id)) questions.push(q);
      if (questions.length >= 10) break;
    }
  }
  if (!questions.length) {
    toast(mode === 'weak' ? 'No weak spots to practise right now.' : 'Nothing to mix yet. Finish a lesson to unlock new questions.');
    return false;
  }
  return startPracticeQuestions(questions.slice(0, 10), { mode, title: mode === 'weak' ? 'Weak spots' : 'Daily mix' });
}

function startPracticeQuestions(questions, opts = {}) {
  const list = (questions || []).filter((q) => q && q.t !== 'exam');
  if (!list.length) { toast('Nothing to practise there yet.'); return false; }
  const mode = opts.mode || 'missed';
  const s = baseSession('practice', {
    mode, title: opts.title || (mode === 'missed' ? 'Mistake practice' : mode === 'weak' ? 'Weak spots' : 'Daily mix'),
    queue: list.map(withKey), totalOrig: list.length, retryIds: list.map((q) => q.id),
  });
  resetQuestion(s);
  B.session = s;
  B.screen = 'player';
  B.confirm = null;
  renderPlayer({ keepScroll: false });
  return true;
}

export async function startDrill(sectionId = 'all') {
  let drills;
  try { drills = await loadDrills(); } catch (e) { toast('The drills could not load. Please try again.'); return false; }
  if (!B.open) return false;
  let list = [], title = 'Rapid drill', color = 'green';
  if (sectionId === 'all') {
    list = drills.flatMap((d) => d.questions || []);
    title = 'Mixed rapid drill';
  } else {
    const d = drills.find((x) => x.id === sectionId);
    if (!d) { toast('That drill was not found.'); return false; }
    list = d.questions || [];
    title = 'Rapid drill · ' + d.title;
    color = d.color || 'green';
  }
  if (!list.length) { toast('This drill has no questions yet.'); return false; }
  const ordered = shuffleWith(list, 'drill:' + sectionId + ':' + Date.now());
  const s = baseSession('drill', {
    mode: 'drill', sectionId, title, drillTitle: title, drillColor: color,
    queue: ordered.map(withKey), totalOrig: ordered.length, retryIds: ordered.map((q) => q.id),
  });
  resetQuestion(s);
  B.session = s;
  B.screen = 'player';
  B.confirm = null;
  renderPlayer({ keepScroll: false });
  return true;
}

export function pickMockQuestions() {
  const seed = 'mock:' + Date.now() + ':' + Math.random();
  const all = [...B.qMap.values()].filter((q) => q && q.t !== 'exam');
  const bySection = new Map();
  for (const sec of COURSE.sections) bySection.set(sec.id, []);
  for (const q of all) {
    const sid = questionSectionId(q);
    if (!bySection.has(sid)) bySection.set(sid, []);
    bySection.get(sid).push(q);
  }
  const picked = [];
  const seen = new Set();
  const take = (q) => { if (q && !seen.has(q.id)) { seen.add(q.id); picked.push(q); } };
  const sectionIds = COURSE.sections.map((s) => s.id);
  for (const sid of sectionIds) {
    const pool = shuffleWith(bySection.get(sid) || [], seed + ':' + sid);
    for (const q of pool.slice(0, 2)) take(q);
  }
  // Fill up to 25 from every remaining question.
  const rest = shuffleWith(all.filter((q) => !seen.has(q.id)), seed + ':rest');
  for (const q of rest) { if (picked.length >= MOCK_COUNT) break; take(q); }
  // Make sure the new question types appear in every mock exam. Swap out a choice question without
  // dropping any section below 2 questions (every pool is far larger than that).
  for (const t of ['order', 'multi', 'num']) {
    if (picked.some((q) => q.t === t)) continue;
    const candidates = shuffleWith(all.filter((q) => q.t === t && !seen.has(q.id)), seed + ':' + t);
    if (!candidates.length) continue;
    const counts = new Map();
    for (const q of picked) { const sid = questionSectionId(q); counts.set(sid, (counts.get(sid) || 0) + 1); }
    const choiceSlots = picked.map((q, i) => ({ q, i })).reverse()
      .filter(({ q }) => isChoiceType(q) && !['order', 'multi', 'num'].includes(q.t));
    const preferSlot = (list) => list.find(({ q }) => picked.filter((x) => x.t === q.t).length > 1)
      || list.find(({ q }) => q.t === 'tf' || q.t === 'mcq') || list[0] || null;
    let swapped = false;
    for (const fresh of candidates) {
      const freshSid = questionSectionId(fresh);
      const sameSection = ({ q }) => questionSectionId(q) === freshSid;
      const keepsTwo = ({ q }) => (counts.get(questionSectionId(q)) || 0) > 2;
      const keepsOne = ({ q }) => (counts.get(questionSectionId(q)) || 0) > 1;
      const slot = preferSlot(choiceSlots.filter((s) => sameSection(s) || keepsTwo(s)))
        || preferSlot(choiceSlots.filter((s) => sameSection(s) || keepsOne(s)));
      if (!slot) continue;
      seen.delete(slot.q.id); picked[slot.i] = fresh; seen.add(fresh.id);
      swapped = true;
      break;
    }
    if (!swapped && picked.length < MOCK_COUNT) { seen.add(candidates[0].id); picked.push(candidates[0]); }
  }
  return shuffleWith(picked.slice(0, MOCK_COUNT), seed + ':order');
}

export async function startMockExam() {
  if (!B.open) return false;
  stopMockTimer();
  B.screen = 'mock-loading';
  B.session = null;
  if (B.root) {
    B.root.innerHTML = `<div class="bio-overlay bio-result-overlay" data-bio-screen="player"><div class="bio-result bio-mock-loading">
      <div class="bio-loading-spinner" aria-hidden="true"></div>
      <h1>Building your mock exam…</h1>
      <p class="bio-result-sub">Loading the full question bank. This only happens once.</p>
    </div></div>`;
  }
  try {
    await Promise.all([loadAllUnits(), loadDrills().catch(() => null)]);
  } catch (e) { /* keep going with whatever loaded */ }
  // The learner may have closed the course while the bank was loading.
  if (!B.open || B.screen !== 'mock-loading') return false;
  const qs = pickMockQuestions();
  if (qs.length < 5) { toast('Not enough questions to build a mock exam yet.'); B.go && B.go.path(); return false; }
  const s = baseSession('mock', {
    examMode: true, title: 'Mock exam', queue: qs.map(withKey), totalOrig: qs.length,
    deadline: Date.now() + MOCK_MS, retryIds: qs.map((q) => q.id),
  });
  resetQuestion(s);
  B.session = s;
  B.screen = 'player';
  B.confirm = null;
  renderPlayer({ keepScroll: false });
  return true;
}

export function stopMockTimer() {
  if (mockTimerId) { clearInterval(mockTimerId); mockTimerId = 0; }
}

function fmtCountdown(ms) {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(total / 60), sec = total % 60;
  return m + ':' + String(sec).padStart(2, '0');
}

function startMockTimer(s) {
  stopMockTimer();
  mockTimerId = setInterval(() => {
    if (B.session !== s || s.result || !B.open) { stopMockTimer(); return; }
    const left = Math.max(0, s.deadline - Date.now());
    const txt = B.root && B.root.querySelector('.bio-timer-text');
    if (txt) txt.textContent = fmtCountdown(left);
    if (left <= 0) { stopMockTimer(); s.timedOut = true; finishSession(); }
  }, 500);
}

async function restartByKind(old) {
  if (old.kind === 'lesson') { await startLesson(old.unitId, old.lessonId, { fresh: true }); return; }
  if (old.kind === 'checkpoint') { await startCheckpoint(old.unitId); return; }
  if (old.kind === 'mock') { await startMockExam(); return; }
  if (old.kind === 'drill') { await startDrill(old.sectionId || 'all'); return; }
  if (old.kind === 'practice') {
    if (old.mode === 'missed' && old.retryIds && old.retryIds.length) {
      await ensureQuestions(old.retryIds);
      const qs = old.retryIds.map((id) => B.qMap.get(id)).filter(Boolean);
      if (qs.length) { startPracticeQuestions(qs, { mode: 'missed', title: old.title }); return; }
    }
    await startPractice(old.mode === 'weak' ? 'weak' : 'mix'); return;
  }
  await startReview();
}

/* ============================ RENDERING HELPERS ============================ */
function heartsHtml(s) {
  if (!hasHearts(s)) return `<span class="bio-infinity" title="Practice mode — no hearts lost">∞</span>`;
  let out = '';
  for (let i = 0; i < 5; i++) out += `<span class="bio-heart ${i < s.hearts ? 'full' : 'empty'}" aria-hidden="true">${ico('heart', 21)}</span>`;
  return out;
}

function qsecHtml(q) {
  return q && q.sec ? `<span class="bio-qsec">${esc(q.sec)}</span>` : '';
}

function progressPct(s) {
  const total = Math.max(1, s.queue.length);
  return Math.max(4, Math.min(100, Math.round((s.idx / total) * 100)));
}

function optBtn(label, i, s, q, cls = '') {
  let state = '';
  const eliminated = s.elim.includes(i);
  if (s.checked) {
    if (i === q.a) state = 'correct';
    else if (i === s.pick) state = 'wrong';
    else state = 'dim';
  } else if (s.pick === i) state = 'sel';
  if (eliminated && !s.checked) state = 'elim';
  return `<button type="button" class="bio-opt ${cls} ${state}" data-bio-action="pick" data-i="${i}" ${s.checked || (eliminated && !s.checked) ? 'disabled' : ''}><span class="bio-opt-key">${i + 1}</span><span>${esc(label)}</span></button>`;
}

function clozeHtml(q, s) {
  const parts = String(q.text).split('____');
  const before = esc(parts[0]).replace(/\n/g, '<br>');
  const after = esc(parts.slice(1).join('____')).replace(/\n/g, '<br>');
  const chosen = s.pick != null ? esc(q.options[s.pick]) : '';
  const blankCls = s.checked ? (s.pickRight ? 'ok' : 'bad') : chosen ? 'filled' : '';
  const tiles = q.options.map((o, i) => {
    let st = '';
    const eliminated = s.elim.includes(i);
    if (s.checked) { if (i === q.a) st = 'correct'; else if (i === s.pick) st = 'wrong'; else st = 'dim'; }
    else if (s.pick === i) st = 'sel';
    if (eliminated && !s.checked) st = 'elim';
    return `<button type="button" class="bio-tile ${st}" data-bio-action="pick" data-i="${i}" ${s.checked || (eliminated && !s.checked) ? 'disabled' : ''}><span class="bio-tile-key">${i + 1}</span><span class="bio-tile-text">${esc(o)}</span></button>`;
  }).join('');
  return `<section class="bio-qcard">
    <div class="bio-qtype"><span class="bio-qico">${ico('pencil', 15)}</span> Fill in the blank${qsecHtml(q)}</div>
    <p class="bio-cloze">${before}<span class="bio-blank ${blankCls}">${chosen || '&nbsp;'}</span>${after}</p>
    <div class="bio-tiles">${tiles}</div>
  </section>`;
}

function defHtml(q, s) {
  return `<section class="bio-qcard">
    <div class="bio-qtype"><span class="bio-qico">${ico('book', 15)}</span> Which term matches this description?${qsecHtml(q)}</div>
    <div class="bio-quote">${esc(q.text)}</div>
    <div class="bio-opts">${q.options.map((o, i) => optBtn(o, i, s, q)).join('')}</div>
  </section>`;
}

function tableHtml(q, s) {
  const heads = (q.headers || []).map((h) => `<th scope="col">${esc(h)}</th>`).join('');
  const chosen = s.pick != null ? esc(q.options[s.pick]) : '?';
  const tgtCls = s.checked ? (s.pickRight ? 'ok' : 'bad') : s.pick != null ? 'sel' : '';
  const cells = (q.cells || []).map((c, i) => {
    if (i === q.ci) return `<td class="bio-tcell-target ${tgtCls}"><span>${chosen}<span class="bio-sr"> (blank cell to complete)</span></span></td>`;
    if (i === 0) return `<th scope="row">${esc(c)}</th>`;
    return `<td>${esc(c)}</td>`;
  }).join('');
  return `<section class="bio-qcard">
    <div class="bio-qtype"><span class="bio-qico">${ico('table', 15)}</span> Complete the table row${qsecHtml(q)}</div>
    <p class="bio-prompt">Which entry belongs in the highlighted cell for <strong>“${esc(q.row)}”</strong> · <strong>${esc(q.col)}</strong>?</p>
    <div class="bio-mini-table-wrap"><table class="bio-mini-table"><thead><tr>${heads}</tr></thead><tbody><tr>${cells}</tr></tbody></table></div>
    <div class="bio-opts">${q.options.map((o, i) => optBtn(o, i, s, q)).join('')}</div>
  </section>`;
}

function matchHtml(q, s) {
  const isTable = !!q.col;
  const label = isTable ? 'Match the pairs' : 'Match each term to its description';
  const prompt = isTable
    ? `<p class="bio-prompt">Pair each row with its entry under <strong>“${esc(q.col)}”</strong>.</p>`
    : `<p class="bio-prompt">Tap a term on the left, then its matching description on the right.</p>`;
  const terms = q.pairs.map((p, i) => {
    const done = s.matched.includes(i);
    const sel = s.matchSel === i;
    return `<button type="button" class="bio-match-item bio-match-term ${done ? 'matched' : ''} ${sel ? 'sel' : ''}" data-bio-action="match-term" data-i="${i}" ${done || s.checked ? 'disabled' : ''}>${done ? ico('check', 14) : ''}<span>${esc(p[0])}</span></button>`;
  }).join('');
  const descs = s.matchOrder.map((pairIdx) => {
    const done = s.matched.includes(pairIdx);
    const flash = s.matchFlash === pairIdx && !done;
    return `<button type="button" class="bio-match-item bio-match-desc ${done ? 'matched' : ''} ${flash ? 'flash' : ''}" data-bio-action="match-desc" data-i="${pairIdx}" ${done || s.checked ? 'disabled' : ''}>${done ? ico('check', 14) : ''}<span>${esc(q.pairs[pairIdx][1])}</span></button>`;
  }).join('');
  const progress = `<div class="bio-match-progress" aria-live="polite"><span class="bio-bar"><span style="width:${Math.round((s.matched.length / Math.max(1, q.pairs.length)) * 100)}%"></span></span><span>${s.matched.length}/${q.pairs.length} pairs matched</span></div>`;
  return `<section class="bio-qcard">
    <div class="bio-qtype"><span class="bio-qico">${ico('link', 15)}</span> ${label}${qsecHtml(q)}</div>
    ${prompt}
    ${progress}
    <div class="bio-match"><div class="bio-match-col">${terms}</div><div class="bio-match-col">${descs}</div></div>
  </section>`;
}

function tfHtml(q, s) {
  const opts = s.checked
    ? `<div class="bio-tf-opts">${optBtn('True', 0, s, q, 'bio-tf-opt')}${optBtn('False', 1, s, q, 'bio-tf-opt')}</div>`
    : `<div class="bio-tf-opts">${optBtn('True', 0, s, q, 'bio-tf-opt bio-tf-true')}${optBtn('False', 1, s, q, 'bio-tf-opt bio-tf-false')}</div>`;
  return `<section class="bio-qcard">
    <div class="bio-qtype"><span class="bio-qico">${ico('scale', 15)}</span> True or false?${qsecHtml(q)}</div>
    <div class="bio-quote bio-tf-statement">${esc(q.text)}</div>
    ${opts}
  </section>`;
}

function multiHtml(q, s) {
  const items = q.options.map((o, i) => {
    const picked = s.multiPick.includes(i);
    const right = (q.answers || []).includes(i);
    const eliminated = s.elim.includes(i);
    let st = '';
    if (s.checked) { if (right) st = 'correct'; else if (picked) st = 'wrong'; else st = 'dim'; }
    else if (picked) st = 'sel';
    if (eliminated && !s.checked) st = 'elim';
    return `<button type="button" class="bio-opt bio-multi-opt ${st}" data-bio-action="multi-pick" data-i="${i}" aria-pressed="${picked ? 'true' : 'false'}" ${s.checked || (eliminated && !s.checked) ? 'disabled' : ''}>
      <span class="bio-check-box" aria-hidden="true">${picked || (s.checked && right) ? ico('check', 14) : ''}</span>
      <span class="bio-multi-text">${esc(o)}</span>
    </button>`;
  }).join('');
  return `<section class="bio-qcard">
    <div class="bio-qtype"><span class="bio-qico">${ico('checkSquare', 15)}</span> Select all that apply${qsecHtml(q)}</div>
    <p class="bio-mcq-prompt">${esc(q.prompt || 'Select all correct statements.')}</p>
    <div class="bio-opts bio-opts-multi">${items}</div>
    <p class="bio-multi-hint">${s.multiPick.length}/${q.options.length} selected</p>
  </section>`;
}

function orderHtml(q, s) {
  const rows = s.order.map((itemIdx, pos) => {
    const item = (q.items || [])[itemIdx];
    let st = '';
    if (s.checked) st = itemIdx === pos ? 'ok' : 'bad';
    return `<li class="bio-order-row ${st}">
      <span class="bio-order-num">${pos + 1}</span>
      <span class="bio-order-text">${esc(item)}</span>
      <span class="bio-order-btns">
        <button type="button" class="bio-order-btn" data-bio-action="order-up" data-i="${pos}" aria-label="Move “${esc(clip(item, 30))}” up" ${pos === 0 || s.checked ? 'disabled' : ''}>${ico('up', 15)}</button>
        <button type="button" class="bio-order-btn" data-bio-action="order-down" data-i="${pos}" aria-label="Move “${esc(clip(item, 30))}” down" ${pos === s.order.length - 1 || s.checked ? 'disabled' : ''}>${ico('down', 15)}</button>
      </span>
    </li>`;
  }).join('');
  return `<section class="bio-qcard">
    <div class="bio-qtype"><span class="bio-qico">${ico('sort', 15)}</span> Put in the right order${qsecHtml(q)}</div>
    <p class="bio-mcq-prompt">${esc(q.prompt || 'Put these items in order.')}</p>
    <ol class="bio-order">${rows}</ol>
    <p class="bio-multi-hint">Use the arrows to reorder, then check your sequence.</p>
  </section>`;
}

function numHtml(q, s) {
  const unit = q.unit ? `<span class="bio-num-unit">${esc(q.unit)}</span>` : '';
  return `<section class="bio-qcard">
    <div class="bio-qtype"><span class="bio-qico">${ico('calc', 15)}</span> Calculate${qsecHtml(q)}</div>
    <p class="bio-mcq-prompt">${esc(q.prompt || '')}</p>
    <div class="bio-num-wrap">
      <input class="bio-num-input" type="text" inputmode="decimal" autocomplete="off" spellcheck="false" value="${esc(s.numVal || '')}" placeholder="Type your answer" aria-label="Your answer" ${s.checked ? 'disabled' : ''}>
      ${unit}
    </div>
    ${s.hintText ? '' : '<p class="bio-multi-hint">Give a number. Small rounding differences are accepted.</p>'}
  </section>`;
}

function learnHtml(step) {
  const dots = step.total > 1
    ? `<div class="bio-learn-dots" aria-hidden="true">${Array.from({ length: step.total }, (_, i) => `<span class="bio-learn-dot ${i + 1 === step.no ? 'on' : i + 1 < step.no ? 'done' : ''}"></span>`).join('')}</div>`
    : '';
  return `<section class="bio-qcard bio-learn-card" data-bio-part="learn">
    <div class="bio-learn-head"><span class="bio-learn-tag">${ico('book', 13)} Learn</span>${dots}<span class="bio-learn-count">Card ${step.no} of ${step.total}</span></div>
    <h1 class="bio-learn-title">${esc(step.card.title || 'Key Concepts')}</h1>
    <div class="bio-learn-body bio-note-sec">${step.card.html}</div>
  </section>`;
}

function examHtml(q, s) {
  const hasNotes = !!(s.examNotes || '').trim();
  const notesBox = `<label class="bio-exam-label" for="bio-exam-notes">${s.shown ? 'Your notes' : 'Write your answer or key points (optional)'}</label>
    <textarea id="bio-exam-notes" class="bio-exam-notes" rows="3" maxlength="4000" placeholder="Plan your answer here before you reveal the model answer…" ${s.shown ? 'disabled' : ''}>${esc(s.examNotes || '')}</textarea>`;
  const model = s.shown ? `<div class="bio-model-answer" role="region" aria-label="Model answer">
      <div class="bio-model-head">${ico('check', 14)} Model answer</div>
      <ul class="bio-model-list">${(q.answer || []).map((a) => `<li>${esc(a)}</li>`).join('')}</ul>
      ${s.checked ? '' : '<p class="bio-model-hint">Compare your answer, then mark yourself below.</p>'}
    </div>` : '';
  return `<section class="bio-qcard bio-challenge-card bio-exam-card" data-bio-part="challenge">
    <div class="bio-challenge-bar"><span class="bio-challenge-tag">${ico('star', 12)} Challenge</span><span class="bio-challenge-kind">${esc(q.kind || 'Exam question')}</span><span class="bio-challenge-mode">Written answer</span></div>
    <p class="bio-exam-prompt">${esc(q.prompt || '')}</p>
    ${s.shown && !hasNotes ? '' : notesBox}
    ${model}
  </section>`;
}

function mcqHtml(q, s) {
  const long = (q.options || []).some((o) => String(o).length > 60);
  return `<section class="bio-qcard">
    <div class="bio-qtype"><span class="bio-qico">${ico('target', 15)}</span> Statement choice${qsecHtml(q)}</div>
    <p class="bio-mcq-prompt">${esc(q.prompt || 'Which statement is correct?')}</p>
    <div class="bio-opts ${long ? 'bio-opts-long' : ''}">${(q.options || []).map((o, i) => optBtn(o, i, s, q)).join('')}</div>
  </section>`;
}

function correctAnswerText(q) {
  if (q.t === 'exam') return (q.answer || []).join(' · ');
  if (q.t === 'match') return (q.pairs || []).map((p) => `${p[0]} → ${p[1]}`).join(' · ');
  if (q.t === 'tf') return q.a === 0 ? 'True' : 'False';
  if (q.t === 'multi') return (q.answers || []).map((i) => q.options[i]).filter((x) => x != null).join('; ');
  if (q.t === 'order') return (q.items || []).join(' → ');
  if (q.t === 'num') return String(q.answer) + (q.unit ? ' ' + q.unit : '');
  return String((q.options || [])[q.a] ?? '');
}

function promptText(q) {
  if (q.t === 'match') return 'Match each pair';
  if (q.t === 'cloze') return String(q.text || '').replace(/____/g, '…');
  if (q.t === 'table') return `Complete the table: ${q.row || ''} · ${q.col || ''}`;
  return String(q.text || q.prompt || '');
}

function answerText(q, g) {
  if (!g || g.blank) return 'Not answered';
  if (q.t === 'exam') return g.ok ? 'Self-marked as correct' : 'Self-marked as not quite';
  if (q.t === 'match') return g.ok ? 'All pairs matched' : 'Some pairs mismatched';
  if (q.t === 'tf') return g.pick == null ? 'Not answered' : (g.pick === 0 ? 'True' : 'False');
  if (q.t === 'multi') {
    const picks = Array.isArray(g.arr) ? g.arr : [];
    const t = picks.map((i) => q.options[i]).filter((x) => x != null).join('; ');
    return t || 'Not answered';
  }
  if (q.t === 'order') {
    const ord = Array.isArray(g.arr) ? g.arr : [];
    const t = ord.map((i) => q.items[i]).filter((x) => x != null).join(' → ');
    return t || 'Not answered';
  }
  if (q.t === 'num') {
    const v = typeof g.arr === 'string' ? g.arr.trim() : '';
    return v ? (v + (q.unit ? ' ' + q.unit : '')) : 'Not answered';
  }
  if (g.pick == null) return 'Not answered';
  const opts = questionOptions(q);
  return opts[g.pick] == null ? 'Not answered' : String(opts[g.pick]);
}

function hintAvailable(s, q) {
  if (!q || s.checked || s.examMode) return false;
  if (q.t === 'exam' || q.t === 'learn' || q.t === 'match') return !!q.hint;
  if (q.t === 'order' || q.t === 'num') return !!q.hint;
  if (q.t === 'multi') {
    const wrongs = (q.options || []).map((_, i) => i).filter((i) => !(q.answers || []).includes(i) && !s.elim.includes(i));
    return !!q.hint || wrongs.length > 0;
  }
  if (isChoiceType(q) && q.t !== 'tf') {
    const opts = questionOptions(q);
    const wrongs = opts.map((_, i) => i).filter((i) => i !== q.a && !s.elim.includes(i));
    return !!q.hint || (opts.length >= 3 && wrongs.length > 0);
  }
  return !!q.hint;
}

function hintBoxHtml(s, q) {
  if (!s.hintUsed && !s.hintText) return '';
  const msg = s.hintText || (isChoiceType(q) && q.t !== 'tf' || q.t === 'multi' ? 'One wrong option removed.' : 'Use the hint to get started.');
  return `<div class="bio-hintbox" role="status"><span class="bio-hint-ico" aria-hidden="true">${ico('bulb', 16)}</span><span>${esc(msg)}</span></div>`;
}

function backBtnHtml(s) {
  return `<button type="button" class="bio-btn bio-btn-soft bio-back-btn" data-bio-action="back" aria-label="Back" title="Back" ${s.idx <= 0 ? 'disabled' : ''}>${ico('back', 16)}<span>Back</span></button>`;
}

function hintBtnHtml(s, q) {
  if (!hintAvailable(s, q)) return '';
  return `<button type="button" class="bio-btn bio-btn-soft bio-btn-hint" data-bio-action="hint" title="Hint (H)" aria-label="Show a hint">${ico('bulb', 16)}<span>Hint</span></button>`;
}

function footerHtml(s, q) {
  if (q.t === 'learn') {
    return `<footer class="bio-footer"><div class="bio-btn-row">${backBtnHtml(s)}<button type="button" class="bio-btn bio-btn-primary bio-btn-grow" data-bio-action="learn-next">Continue</button></div><button type="button" class="bio-learn-skip" data-bio-action="skip-learn">Skip to questions</button></footer>`;
  }
  if (q.t === 'exam') {
    if (!s.shown) {
      return `<footer class="bio-footer"><div class="bio-btn-row">${backBtnHtml(s)}<button type="button" class="bio-btn bio-btn-primary bio-btn-grow" data-bio-action="exam-reveal">Show model answer</button></div></footer>`;
    }
    if (!s.checked) {
      return `<footer class="bio-footer"><div class="bio-foot-hint">Compare your answer with the model answer, then mark yourself.</div>
        <div class="bio-btn-row">${backBtnHtml(s)}<button type="button" class="bio-btn bio-btn-soft bio-btn-grow" data-bio-action="exam-mark" data-ok="0">Not quite</button><button type="button" class="bio-btn bio-btn-primary bio-btn-grow" data-bio-action="exam-mark" data-ok="1">I got it</button></div></footer>`;
    }
    const ok = s.pickRight;
    return `<footer class="bio-footer is-feedback ${ok ? 'ok' : 'bad'}" role="status" aria-live="polite">
      <div class="bio-feedback">
        <span class="bio-feedback-ico" aria-hidden="true">${ok ? '✓' : '✕'}</span>
        <div class="bio-feedback-text"><strong>${ok ? 'Full marks — well answered' : 'Keep practising'}</strong><p class="bio-explain">${ok ? 'Counted as correct in your Challenge score.' : 'Read the model answer once more. This question goes back into Review.'}</p></div>
      </div>
      <div class="bio-btn-row">${backBtnHtml(s)}<button type="button" class="bio-btn bio-btn-grow ${ok ? 'bio-btn-primary' : 'bio-btn-danger'}" data-bio-action="continue">Continue</button></div>
    </footer>`;
  }
  if (s.checked && !s.examMode) {
    const ok = s.pickRight;
    const title = ok ? PRAISE[(s.idx + s.combo) % PRAISE.length] : 'Not quite';
    const correct = ok ? '' : `<div class="bio-correct-line">Correct answer: <strong>${esc(correctAnswerText(q))}</strong></div>`;
    const ex = q.ex ? `<p class="bio-explain"><span class="bio-why">Why</span> ${esc(q.ex)}</p>` : '';
    return `<footer class="bio-footer is-feedback ${ok ? 'ok' : 'bad'}" role="status" aria-live="polite">
      <div class="bio-feedback">
        <span class="bio-feedback-ico" aria-hidden="true">${ok ? '✓' : '✕'}</span>
        <div class="bio-feedback-text"><strong>${title}</strong>${correct}${ex}</div>
      </div>
      <div class="bio-btn-row">${backBtnHtml(s)}<button type="button" class="bio-btn bio-btn-grow ${ok ? 'bio-btn-primary' : 'bio-btn-danger'}" data-bio-action="continue">Continue</button></div>
    </footer>`;
  }
  if (q.t === 'match') {
    return `<footer class="bio-footer bio-footer-hint"><div class="bio-btn-row">${backBtnHtml(s)}${hintBtnHtml(s, q)}<div class="bio-foot-hint bio-btn-grow">Match all ${q.pairs.length} pairs to continue.</div></div></footer>`;
  }
  const ready = canCheck(s, q);
  return `<footer class="bio-footer"><div class="bio-btn-row">${backBtnHtml(s)}${hintBtnHtml(s, q)}<button type="button" class="bio-btn bio-btn-primary bio-btn-grow" data-bio-action="check" ${ready ? '' : 'disabled'}>${s.examMode ? 'Save &amp; next' : 'Check'}</button></div></footer>`;
}

function dialogHtml() {
  if (B.confirm !== 'leave') return '';
  const s = B.session;
  const saved = s && s.kind === 'lesson';
  const mock = s && s.kind === 'mock';
  const body = mock
    ? 'Leaving ends this mock exam. Your answers will not be scored, and the timer stops.'
    : saved
      ? 'Your progress is saved. Pick up where you left off anytime. Your hearts and streak are safe.'
      : 'Your answers so far will not count. Your hearts and streak are safe.';
  const title = mock ? 'Leave the exam?'
    : s && s.kind === 'lesson' ? 'Leave the lesson?'
      : s && s.kind === 'checkpoint' ? 'Leave the checkpoint?'
        : s && s.kind === 'drill' ? 'Leave the drill?' : 'Leave this session?';
  return `<div class="bio-dialog-wrap" role="dialog" aria-modal="true" aria-label="Leave session">
    <div class="bio-dialog">
      <div class="bio-dialog-ico">🤔</div>
      <h2>${title}</h2>
      <p>${body}</p>
      <div class="bio-dialog-btns">
        <button type="button" class="bio-btn bio-btn-primary" data-bio-action="confirm-stay">Keep going</button>
        <button type="button" class="bio-btn bio-btn-soft" data-bio-action="confirm-leave">Leave</button>
      </div>
    </div>
  </div>`;
}

const SCROLL_PAD = 8;

/* The clear band of the player viewport between the sticky header and the sticky footer (if one is pinned). */
function safeBand(ov) {
  const h = ov.clientHeight;
  const head = ov.querySelector('.bio-player-top');
  const ovTop = ov.getBoundingClientRect().top;
  const top = (head ? head.getBoundingClientRect().height : 0) + SCROLL_PAD;
  const foot = ov.querySelector('.bio-footer');
  const sticky = foot && getComputedStyle(foot).position === 'sticky';
  const bottom = sticky ? Math.min(h - SCROLL_PAD, foot.getBoundingClientRect().top - ovTop - SCROLL_PAD) : h - SCROLL_PAD;
  return { h, top, bottom, ovTop };
}

function setScroll(ov, y) {
  const max = Math.max(0, ov.scrollHeight - ov.clientHeight);
  ov.scrollTop = Math.max(0, Math.min(max, Math.round(y)));
}

/* Scroll the single page scroller so a feedback footer is fully readable. If the footer fits inside the
   safe band its bottom sits at the bottom edge; if it is taller, its top sits under the header and the page scrolls. */
function showFeedback(ov, footer) {
  const b = safeBand(ov);
  const fr = footer.getBoundingClientRect();
  const fTop = fr.top - b.ovTop + ov.scrollTop;
  if (fr.height <= b.bottom - b.top) setScroll(ov, fTop + fr.height - b.h + SCROLL_PAD);
  else setScroll(ov, fTop - b.top);
}

/* Bring one element (hint, model answer) into view above the sticky header and footer, moving as little as possible. */
function revealEl(ov, el) {
  if (!el) return;
  const b = safeBand(ov);
  const r = el.getBoundingClientRect();
  const top = r.top - b.ovTop;
  const bottom = r.bottom - b.ovTop;
  let delta = 0;
  if (r.height > b.bottom - b.top) {
    // Taller than the free band: put its top under the header and let the page scroll show the rest.
    if (top !== b.top) delta = top - b.top;
  } else if (bottom > b.bottom) delta = bottom - b.bottom; // below the band: scroll down
  else if (top < b.top) delta = top - b.top; // above the band: scroll up
  if (delta) setScroll(ov, ov.scrollTop + delta);
}

export function syncActiveSave() {
  const s = B.session;
  if (!s || s.kind !== 'lesson' || s.result) return;
  setActive(snapshotActive(s));
  save();
}

export function renderPlayer(opts = {}) {
  const s = B.session;
  if (!s) return;
  if (s.kind === 'lesson' && !s.result) { setActive(snapshotActive(s)); save(); }
  const enter = enterScreen('player:' + s.kind + ':' + (s.lessonId || s.unitId || s.mode || 'review'));
  const old = B.root.querySelector('.bio-overlay');
  const keep = opts.keepScroll !== false && old ? old.scrollTop : 0;
  const hadFeedback = !!(old && old.querySelector('.bio-footer.is-feedback'));
  let html;
  if (s.result) {
    html = resultHtml(s.result);
  } else {
    const q = s.queue[s.idx];
    if (!q) { html = `<div class="bio-overlay"><div class="bio-result"><h1>Loading…</h1></div></div>`; }
    else {
      let body;
      if (q.t === 'learn') body = learnHtml(q);
      else if (q.t === 'cloze') body = clozeHtml(q, s);
      else if (q.t === 'def') body = defHtml(q, s);
      else if (q.t === 'table') body = tableHtml(q, s);
      else if (q.t === 'match') body = matchHtml(q, s);
      else if (q.t === 'tf') body = tfHtml(q, s);
      else if (q.t === 'multi') body = multiHtml(q, s);
      else if (q.t === 'order') body = orderHtml(q, s);
      else if (q.t === 'num') body = numHtml(q, s);
      else if (q.t === 'exam') body = examHtml(q, s);
      else if (q.t === 'mcq') body = mcqHtml(q, s);
      else body = defHtml(q, s);
      const combo = s.combo >= 2 && !s.checked && !s.examMode && q.t !== 'learn' ? `<div class="bio-combo">${ico('flame', 15)} ${s.combo} in a row</div>` : '';
      const mainCls = q.t === 'learn' ? 'bio-player-main bio-player-learn' : 'bio-player-main';
      const total = s.queue.length;
      const right = s.kind === 'mock'
        ? `<div class="bio-timer" role="timer" aria-label="Time left">${ico('timer', 16)}<span class="bio-timer-text">${fmtCountdown(Math.max(0, s.deadline - Date.now()))}</span></div>`
        : `<div class="bio-hearts" aria-label="${hasHearts(s) ? s.hearts + ' hearts left' : 'Practice mode'}">${heartsHtml(s)}</div>`;
      const kindTag = s.kind === 'mock' ? '<span class="bio-session-tag bio-session-mock">Mock exam</span>'
        : s.kind === 'drill' ? '<span class="bio-session-tag bio-session-drill">Rapid drill</span>'
          : s.kind === 'practice' ? `<span class="bio-session-tag bio-session-practice">${esc(s.title || 'Practice')}</span>`
            : s.kind === 'review' ? '<span class="bio-session-tag bio-session-review">Review</span>'
              : s.kind === 'checkpoint' ? '<span class="bio-session-tag bio-session-cp">Checkpoint</span>' : '';
      html = `<div class="bio-overlay bio-overlay-player ${enter ? 'bio-enter' : ''}" data-bio-screen="player" data-qid="${esc(q.id)}" data-qtype="${esc(q.t)}" data-kind="${esc(s.kind)}"${s.mode ? ` data-mode="${esc(s.mode)}"` : ''}${q.part ? ` data-part="${esc(q.part)}"` : ''}>
        <div class="bio-player">
          <header class="bio-player-top">
            <button type="button" class="bio-icon-btn" data-bio-action="leave" aria-label="Close lesson" title="Close lesson (Esc)">${ico('x', 17)}</button>
            <div class="bio-progress-wrap">
              <div class="bio-progress" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${progressPct(s)}" aria-label="Lesson progress"><span style="width:${progressPct(s)}%"></span></div>
              <span class="bio-progress-text">${Math.min(s.idx + 1, total)}/${total}</span>
            </div>
            ${right}
          </header>
          ${combo}
          <main class="${mainCls}">${kindTag}${body}${hintBoxHtml(s, q)}</main>
          ${footerHtml(s, q)}
        </div>
        ${dialogHtml()}
      </div>`;
    }
  }
  B.root.innerHTML = html;
  const lb = B.root.querySelector('.bio-learn-body');
  if (lb && s.lessonUrl) fixNoteDom(lb, s.lessonUrl);
  const ov = B.root.querySelector('.bio-overlay');
  if (ov) {
    ov.scrollTop = keep;
    if (opts.reveal) revealEl(ov, ov.querySelector(opts.reveal));
    else {
      // Show the feedback when it first appears (check, match done, exam mark) or when resuming a checked step.
      // Any other re-render keeps the user's place.
      const fb = ov.querySelector('.bio-footer.is-feedback');
      if (fb && (opts.keepScroll === false || !hadFeedback)) showFeedback(ov, fb);
    }
  }
  const tw = B.root.querySelector('.bio-mini-table-wrap');
  if (tw) {
    const tgt = tw.querySelector('.bio-tcell-target');
    if (tgt) {
      const wr = tw.getBoundingClientRect(), tr = tgt.getBoundingClientRect();
      if (tr.width) tw.scrollLeft = Math.max(0, tw.scrollLeft + (tr.left + tr.width / 2) - (wr.left + wr.width / 2));
    }
  }
  if (s.kind === 'mock' && !s.result) startMockTimer(s);
  else stopMockTimer();
}

/* ============================ RESULT SCREENS ============================ */
function scoreRing(pct, label) {
  const R = 34, C = 2 * Math.PI * R;
  const p = Math.max(0, Math.min(100, Math.round(pct)));
  return `<div class="bio-score-ring" role="img" aria-label="${esc(label)}">
      <svg viewBox="0 0 84 84" aria-hidden="true"><circle cx="42" cy="42" r="${R}" class="bio-ring-track"/><circle cx="42" cy="42" r="${R}" class="bio-ring-fill" stroke-dasharray="${C.toFixed(1)}" stroke-dashoffset="${(C * (1 - p / 100)).toFixed(1)}" transform="rotate(-90 42 42)"/></svg>
      <span class="bio-score-ring-text"><strong>${p}%</strong><small>${esc(label)}</small></span>
    </div>`;
}

function missStepList(s, includeExam = false) {
  const out = [];
  const seen = new Set();
  for (const st of s.queue) {
    if (!st || st.t === 'learn') continue;
    if (st.t === 'exam' && !includeExam) continue;
    if (seen.has(st.id)) continue;
    const g = s.graded[st.k || st.id];
    if (!g || !g.ok) { seen.add(st.id); out.push({ st, g: g || null }); }
  }
  return out;
}

function recapItemHtml(st, g, showResult) {
  const ok = !!(g && g.ok);
  const mark = showResult ? `<span class="bio-recap-mark ${ok ? 'ok' : 'bad'}" aria-hidden="true">${ok ? '✓' : '✕'}</span>` : '';
  return `<details class="bio-recap-item">
    <summary>${mark}<span class="bio-recap-badge">${esc(QUESTION_TYPES[st.t] || st.t)}</span><span class="bio-recap-q">${esc(clip(promptText(st), 104))}</span></summary>
    <div class="bio-recap-body">
      <p class="bio-recap-line"><span>Your answer</span><strong>${esc(answerText(st, g))}</strong></p>
      <p class="bio-recap-line ok"><span>Correct answer</span><strong>${esc(correctAnswerText(st))}</strong></p>
      ${st.ex ? `<p class="bio-recap-ex">${esc(st.ex)}</p>` : ''}
    </div>
  </details>`;
}

function missedRecapHtml(s) {
  const missed = missStepList(s, s.kind === 'review');
  if (!missed.length) return { html: '', count: 0 };
  const items = missed.map(({ st, g }) => recapItemHtml(st, g, false)).join('');
  return {
    count: missed.length,
    html: `<section class="bio-recap" aria-label="Review your mistakes">
      <div class="bio-recap-head"><strong>Review your mistakes</strong><span>${missed.length} to look over</span></div>
      <div class="bio-recap-list">${items}</div>
    </section>`,
  };
}

function allRecapHtml(s) {
  const steps = [];
  const seen = new Set();
  for (const st of s.queue) {
    if (!st || st.t === 'learn' || st.t === 'exam' || seen.has(st.id)) continue;
    seen.add(st.id);
    steps.push({ st, g: s.graded[st.k || st.id] || null });
  }
  if (!steps.length) return '';
  const items = steps.map(({ st, g }) => recapItemHtml(st, g, true)).join('');
  return `<section class="bio-recap" aria-label="Review every question">
      <div class="bio-recap-head"><strong>Review all ${steps.length} questions</strong><span>Tap one to see the explanation</span></div>
      <div class="bio-recap-list">${items}</div>
    </section>`;
}

function questBannerHtml() {
  const ready = questList().filter((q) => q.done && !q.claimed).length;
  if (!ready) return '';
  return `<div class="bio-result-quests">${ico('sparkle', 15)} ${ready} daily quest${ready === 1 ? '' : 's'} ready to claim on the path</div>`;
}

function resultHtml(r) {
  const s = B.session;
  const missing = s ? missedRecapHtml(s) : { html: '', count: 0 };
  // Written Challenge questions are reviewed in the recap, but they are not part of weak-spot drills.
  const practiceCount = s ? missStepList(s, s.kind === 'review').filter(({ st }) => st && st.t !== 'exam').length : 0;
  const practiceBtn = practiceCount
    ? `<button type="button" class="bio-btn bio-btn-soft bio-btn-wide" data-bio-action="practice-missed">${ico('target', 15)} Practise these ${practiceCount}</button>`
    : '';
  const backBtn = `<button type="button" class="bio-btn bio-btn-soft bio-btn-wide" data-bio-action="result-back">Back to path</button>`;
  if (r.type === 'out') {
    return `<div class="bio-overlay bio-result-overlay"><div class="bio-result">
      <div class="bio-result-badge bad">${ico('heartLine', 40)}</div>
      <h1>You're out of hearts</h1>
      <p class="bio-result-sub">No worries — hearts refill as soon as you restart. There is nothing to buy here, ever.</p>
      <div class="bio-result-btns">
        <button type="button" class="bio-btn bio-btn-primary bio-btn-wide" data-bio-action="retry">Try again with 5 hearts</button>
        ${r.kind === 'lesson' ? `<button type="button" class="bio-btn bio-btn-soft bio-btn-wide" data-bio-action="result-notes">Read the guidebook first</button>` : ''}
        ${backBtn}
      </div>
    </div></div>`;
  }
  if (r.type === 'lesson') {
    return `<div class="bio-overlay bio-result-overlay"><div class="bio-result bio-result-lesson">
      <div class="bio-result-badge good">${ico('star', 42)}</div>
      <span class="bio-eyebrow">${esc(r.unitTitle || 'Lesson')}</span>
      <h1>Lesson complete!</h1>
      <p class="bio-result-sub">${esc(r.title || '')}</p>
      ${scoreRing(r.accuracy, 'first try')}
      <div class="bio-result-stats">
        <div class="bio-rstat gold"><span>Total XP</span><strong>+${r.xp}</strong></div>
        <div class="bio-rstat blue"><span>Accuracy</span><strong>${r.accuracy}%</strong></div>
        <div class="bio-rstat purple"><span>Best combo</span><strong>${r.combo} ${ico('flame', 15)}</strong></div>
      </div>
      ${r.chalTotal ? `<div class="bio-result-chal">${ico('star', 13)} Challenge: ${r.chalFirst || 0} of ${r.chalTotal} correct</div>` : ''}
      ${r.perfect ? `<div class="bio-bonus">${ico('star', 14)} Perfect lesson — bonus +5 XP</div>` : ''}
      ${r.combo >= 5 ? `<div class="bio-bonus">${ico('flame', 14)} Combo bonus +5 XP</div>` : ''}
      <div class="bio-result-meta">${esc(r.score)} correct on the first try · ${fmtClock(r.timeMs)}${r.hints ? ` · ${r.hints} hint${r.hints === 1 ? '' : 's'}` : ''}</div>
      ${questBannerHtml()}
      ${missing.html}
      <div class="bio-result-btns">
        ${r.next ? `<button type="button" class="bio-btn bio-btn-primary bio-btn-wide" data-bio-action="result-continue">${r.next.checkpoint ? 'Go to the unit checkpoint' : 'Continue'}</button>` : `<button type="button" class="bio-btn bio-btn-primary bio-btn-wide" data-bio-action="result-back">Back to path</button>`}
        ${practiceBtn}
        ${r.next ? backBtn : ''}
      </div>
    </div></div>`;
  }
  if (r.type === 'checkpoint') {
    return `<div class="bio-overlay bio-result-overlay"><div class="bio-result">
      <div class="bio-result-badge ${r.ok ? 'gold' : 'bad'}">${ico(r.ok ? 'trophy' : 'refresh', 42)}</div>
      <span class="bio-eyebrow">${esc(r.unitTitle || 'Unit')} checkpoint</span>
      <h1>${r.ok ? 'Checkpoint passed!' : 'Almost there!'}</h1>
      <p class="bio-result-sub">${r.ok ? (r.nextUnit ? `Unit unlocked: <strong>${esc(r.nextUnit.title)}</strong>` : 'You finished the whole course. Incredible.') : `You need ${r.passMark} out of ${r.total} to pass. Review the guidebook and try again — you've got this.`}</p>
      ${scoreRing(r.accuracy, 'score')}
      <div class="bio-result-stats">
        <div class="bio-rstat ${r.ok ? 'gold' : 'red'}"><span>Score</span><strong>${esc(String(r.score))}</strong></div>
        <div class="bio-rstat blue"><span>Accuracy</span><strong>${r.accuracy}%</strong></div>
        <div class="bio-rstat green"><span>XP</span><strong>+${r.xp}</strong></div>
      </div>
      <div class="bio-result-meta">${fmtClock(r.timeMs)} · pass mark ${r.passMark}/${r.total}${r.hints ? ` · ${r.hints} hint${r.hints === 1 ? '' : 's'}` : ''}</div>
      ${questBannerHtml()}
      ${missing.html}
      <div class="bio-result-btns">
        ${r.ok ? (r.nextUnit ? `<button type="button" class="bio-btn bio-btn-primary bio-btn-wide" data-bio-action="result-continue">Start the next unit</button>` : `<button type="button" class="bio-btn bio-btn-primary bio-btn-wide" data-bio-action="result-back">Back to path</button>`) : `<button type="button" class="bio-btn bio-btn-primary bio-btn-wide" data-bio-action="retry">Try the checkpoint again</button>`}
        ${practiceBtn}
        ${backBtn}
      </div>
    </div></div>`;
  }
  if (r.type === 'mock') {
    const secTitle = (id) => (COURSE.sections.find((x) => x.id === id) || {}).title || 'Other';
    const secRows = (r.bySection || []).map((row) => `<div class="bio-sec-row">
        <span class="bio-sec-name">${esc(secTitle(row.id))}</span>
        <div class="bio-bar"><span style="width:${Math.round((row.correct / Math.max(1, row.total)) * 100)}%"></span></div>
        <span class="bio-sec-score">${row.correct}/${row.total}</span>
      </div>`).join('');
    return `<div class="bio-overlay bio-result-overlay"><div class="bio-result bio-result-mock">
      <div class="bio-result-badge ${r.ok ? 'gold' : 'bad'}">${ico('medal', 42)}</div>
      <span class="bio-eyebrow">Mock exam · ${r.total} questions · 25 minutes</span>
      <h1>${r.timedOut ? 'Time is up!' : 'Mock exam complete!'}</h1>
      <p class="bio-result-sub">${r.ok ? 'Strong work. Review every question below, then lock in what you missed.' : 'Every mock exam shows you exactly where to focus next. Read the explanations below.'}</p>
      <div class="bio-result-stats">
        <div class="bio-rstat ${r.ok ? 'gold' : 'red'}"><span>Score</span><strong>${r.score}/${r.total}</strong></div>
        <div class="bio-rstat blue"><span>Accuracy</span><strong>${r.accuracy}%</strong></div>
        <div class="bio-rstat green"><span>XP</span><strong>+${r.xp}</strong></div>
      </div>
      <div class="bio-result-meta">${fmtClock(r.timeMs)} · ${r.score} correct${r.hints ? ` · ${r.hints} hint${r.hints === 1 ? '' : 's'}` : ''}</div>
      ${secRows ? `<section class="bio-result-sections"><div class="bio-recap-head"><strong>By section</strong><span>correct / total</span></div>${secRows}</section>` : ''}
      ${questBannerHtml()}
      <div class="bio-result-btns">
        <button type="button" class="bio-btn bio-btn-primary bio-btn-wide" data-bio-action="retry">${ico('refresh', 15)} Retake the mock exam</button>
        ${practiceBtn}
        ${backBtn}
      </div>
      ${s ? allRecapHtml(s) : ''}
    </div></div>`;
  }
  // review, drill and general practice
  const isDrill = r.type === 'drill';
  const isReview = r.type === 'review';
  const mode = r.mode || '';
  const eyebrow = isDrill ? 'Rapid drill' : isReview ? 'Daily review' : mode === 'weak' ? 'Weak spots' : mode === 'missed' ? 'Mistake practice' : 'Daily mix';
  const heading = isDrill ? 'Drill complete!' : isReview ? 'Review complete!' : mode === 'weak' ? 'Weak spots cleared!' : mode === 'missed' ? 'Mistakes fixed!' : 'Daily mix complete!';
  const sub = isDrill ? 'New questions, mixed formats. Every one comes with an explanation.' : isReview ? 'Every review pushes the next one further away. That is how it sticks.' : mode === 'weak' ? 'The questions that tripped you up are back in your long-term memory.' : mode === 'missed' ? 'Great — those questions are back in their review boxes.' : 'A little of everything: reviews, weak spots and something new.';
  const badge = isDrill ? ico('bolt', 42) : isReview ? ico('refresh', 40) : mode === 'weak' ? ico('target', 40) : ico('sparkle', 40);
  return `<div class="bio-overlay bio-result-overlay"><div class="bio-result">
    <div class="bio-result-badge good">${badge}</div>
    <span class="bio-eyebrow">${esc(eyebrow)}</span>
    <h1>${heading}</h1>
    <p class="bio-result-sub">${sub}</p>
    ${scoreRing(r.accuracy, 'first try')}
    <div class="bio-result-stats">
      <div class="bio-rstat gold"><span>XP</span><strong>+${r.xp}</strong></div>
      <div class="bio-rstat blue"><span>Accuracy</span><strong>${r.accuracy}%</strong></div>
      <div class="bio-rstat purple"><span>Score</span><strong>${esc(String(r.score))}</strong></div>
    </div>
    <div class="bio-result-meta">${fmtClock(r.timeMs)}${r.hints ? ` · ${r.hints} hint${r.hints === 1 ? '' : 's'}` : ''}</div>
    ${questBannerHtml()}
    ${missing.html}
    <div class="bio-result-btns">
      <button type="button" class="bio-btn bio-btn-primary bio-btn-wide" data-bio-action="result-back">Back to path</button>
      ${practiceBtn}
      <button type="button" class="bio-btn bio-btn-soft bio-btn-wide" data-bio-action="retry">${ico('refresh', 15)} ${isDrill ? 'Try another drill' : isReview ? 'Review again later' : 'Practise again'}</button>
    </div>
  </div></div>`;
}

/* ============================ GAME LOGIC ============================ */
function syncExamDraft(s, q) {
  const ta = B.root.querySelector('.bio-exam-notes');
  if (ta) s.examNotes = String(ta.value || '').slice(0, 4000);
  if (q && q.t === 'exam') {
    if (!s.examDrafts) s.examDrafts = {};
    s.examDrafts[q.k || q.id] = s.examNotes || '';
  }
}

function syncNumInput(s) {
  const el = B.root && B.root.querySelector('.bio-num-input');
  if (el) s.numVal = String(el.value || '').slice(0, 40);
}

function outOfHearts(s) {
  setActive(null);
  s.result = { type: 'out', kind: s.kind, unitId: s.unitId, lessonId: s.lessonId, title: s.title };
  save();
  renderPlayer({ keepScroll: false });
}

function gradeStep(s, q, ok, opts = {}) {
  const key = q.k || q.id;
  if (s.graded[key]) return false;
  if (!s.graded) s.graded = {};
  const arr = q.t === 'multi' ? s.multiPick.slice() : q.t === 'order' ? s.order.slice() : q.t === 'num' ? String(s.numVal || '') : null;
  s.graded[key] = { ok: !!ok, pick: q.t === 'match' || s.pick == null ? null : s.pick, arr };
  s.checked = true;
  s.pickRight = !!ok;
  if (ok) {
    s.combo++;
    s.maxCombo = Math.max(s.maxCombo, s.combo);
    if (!s.wrong.has(q.id)) s.firstTry++;
    recordAnswer(q, true);
    if (!opts.silent) sfx(opts.sfx || (s.combo >= 3 && s.combo % 3 === 0 ? 'combo' : 'correct'));
    save();
  } else {
    s.combo = 0;
    s.wrong.add(q.id);
    recordAnswer(q, false);
    if (!opts.noHearts && hasHearts(s)) s.hearts = Math.max(0, s.hearts - 1);
    if (!opts.silent) sfx(opts.sfx || 'wrong');
    if (!opts.noRequeue && s.kind === 'lesson' && !s.requeued.has(q.id)) {
      // Requeue a fresh copy with its own key so the second attempt can be answered again.
      s.requeued.add(q.id);
      const copy = { ...q, k: `${key}~r${s.requeued.size}` };
      const ci = s.queue.findIndex((st, i) => i > s.idx && st.part === 'challenge');
      if (ci >= 0) s.queue.splice(ci, 0, copy);
      else s.queue.push(copy);
    }
    if (!opts.noHearts && hasHearts(s) && s.hearts <= 0) { outOfHearts(s); return true; }
    save();
  }
  return true;
}

function matchWrong(s, q) {
  s.matchMistake = true;
  s.combo = 0;
  if (!s.matchMistakeLogged) {
    s.matchMistakeLogged = true;
    s.wrong.add(q.id);
    recordAnswer(q, false);
  }
  if (hasHearts(s)) s.hearts = Math.max(0, s.hearts - 1);
  if (!s.examMode) sfx('wrong');
  if (hasHearts(s) && s.hearts <= 0) { outOfHearts(s); return; }
  save();
}

function finishMatchMock(s) {
  const q = s.queue[s.idx];
  const key = q.k || q.id;
  if (s.graded[key]) return;
  const ok = !s.matchMistake;
  s.graded[key] = { ok, pick: null, arr: null };
  if (ok) { s.combo++; s.maxCombo = Math.max(s.maxCombo, s.combo); if (!s.wrong.has(q.id)) s.firstTry++; recordAnswer(q, true); }
  else { s.wrong.add(q.id); }
  s.checked = true; s.pickRight = ok;
  save();
  advanceSilent(s);
}

function advanceSilent(s) {
  s.idx++;
  if (s.idx >= s.queue.length) { finishSession(); return true; }
  resetQuestion(s);
  renderPlayer({ keepScroll: false });
  return true;
}

function mockSections(s) {
  const map = new Map();
  for (const st of s.queue) {
    const sid = questionSectionId(st) || 'other';
    if (!map.has(sid)) map.set(sid, { id: sid, correct: 0, total: 0 });
    const rec = map.get(sid);
    rec.total++;
    const g = s.graded[st.k || st.id];
    if (g && g.ok) rec.correct++;
  }
  return [...map.values()];
}

function finishSession() {
  const s = B.session;
  if (!s || s.finished) return;
  s.finished = true;
  stopMockTimer();
  questTick('sessions', 1);
  const today = todayKey();
  touchStreak(today);
  if (s.kind === 'lesson') {
    setActive(null);
    const info = lessonInfo(s.lessonId);
    const prev = ls(s.lessonId) || {};
    const first = !prev.done;
    const total = s.totalOrig || s.queue.length;
    const perfect = s.firstTry === total && total > 0;
    let bonus = 0;
    if (s.maxCombo >= 5) bonus += 5;
    if (perfect) bonus += 5;
    const xp = (first ? 10 : 5) + bonus;
    B.s.lessons[s.lessonId] = {
      ...prev, done: true, times: (Number(prev.times) || 0) + 1,
      best: Math.max(Number(prev.best) || 0, s.firstTry), last: today, xp: (Number(prev.xp) || 0) + xp,
    };
    B.s.lastLesson = s.lessonId;
    grantXp(xp);
    save();
    if (first) B.hooks.award(15, 'bio:lesson:' + s.lessonId, true);
    else B.hooks.award(0, null, true);
    let next = null;
    if (info) {
      const u = info.unit;
      if (info.index + 1 < u.lessons.length) {
        // Any lesson can be opened, so always offer the next one, locked or not.
        const nl = u.lessons[info.index + 1];
        next = { unitId: u.id, lessonId: nl.id, title: nl.title };
      }
      if (!next) {
        const cp = checkpointState(u.id);
        if (cp.ready && !cp.passed) next = { checkpoint: u.id, title: 'Unit checkpoint · ' + u.title };
      }
    }
    const chalSteps = s.queue.filter((st) => st.part === 'challenge' && st.t === 'exam');
    const chalTotal = chalSteps.length;
    const chalFirst = chalSteps.filter((st) => !s.wrong.has(st.id)).length;
    s.result = {
      type: 'lesson', ok: true, xp, bonus, first, perfect, unitId: s.unitId, lessonId: s.lessonId,
      title: s.title, unitTitle: s.unitTitle, combo: s.maxCombo, next, chalFirst, chalTotal,
      accuracy: total ? Math.round((s.firstTry / total) * 100) : 100, score: `${s.firstTry}/${total}`,
      timeMs: Date.now() - s.startedAt, hints: s.hintsTotal || 0,
    };
    sfx('complete');
    try { B.hooks.confetti && B.hooks.confetti(); } catch (e) { /* ok */ }
    renderPlayer({ keepScroll: false });
    return;
  }
  if (s.kind === 'checkpoint') {
    const u = B.s.units[s.unitId] || {};
    const before = u.checkpoint || { passed: false, best: 0, attempts: 0, xp: 0 };
    const passed = s.firstTry >= s.passMark;
    const firstPass = passed && !before.passed;
    const attempts = (Number(before.attempts) || 0) + 1;
    const xp = passed ? (firstPass ? 30 : 10) : 0;
    B.s.units[s.unitId] = {
      ...u, done: !!(before.passed || passed),
      checkpoint: { passed: !!(before.passed || passed), best: Math.max(Number(before.best) || 0, s.firstTry), attempts, xp: (Number(before.xp) || 0) + xp },
    };
    let nextUnit = null;
    if (passed) {
      if (!B.s.unlocked[s.unitId]) B.s.unlocked[s.unitId] = 'pass';
      const nx = nextUnitMeta(s.unitId);
      if (nx) {
        if (!B.s.unlocked[nx.id]) B.s.unlocked[nx.id] = 'pass';
        nextUnit = { unitId: nx.id, lessonId: nx.lessons[0] ? nx.lessons[0].id : null, title: nx.title };
      }
      if (xp) grantXp(xp);
    }
    save();
    B.hooks.award(firstPass ? 25 : 0, firstPass ? 'bio:checkpoint:' + s.unitId : null, true);
    s.result = {
      type: 'checkpoint', ok: passed, xp, unitId: s.unitId, unitTitle: s.unitTitle, nextUnit, firstPass,
      score: `${s.firstTry}/${s.totalOrig}`, total: s.totalOrig, passMark: s.passMark,
      accuracy: Math.round((s.firstTry / Math.max(1, s.totalOrig)) * 100), timeMs: Date.now() - s.startedAt, hints: s.hintsTotal || 0,
    };
    sfx(passed ? 'checkpoint' : 'fail');
    if (passed) { try { B.hooks.confetti && B.hooks.confetti(); } catch (e) { /* ok */ } }
    renderPlayer({ keepScroll: false });
    return;
  }
  if (s.kind === 'mock') {
    // Any unanswered steps count as skipped and wrong.
    for (const st of s.queue) {
      if (st.t === 'learn' || st.t === 'exam') continue;
      const k = st.k || st.id;
      if (!s.graded[k]) {
        s.graded[k] = { ok: false, pick: null, arr: null, blank: true };
        s.wrong.add(st.id);
        recordAnswer(st, false);
      }
    }
    const total = s.totalOrig || s.queue.length;
    const missed = missStepList(s);
    const score = Math.max(0, total - missed.length);
    s.firstTry = score;
    const accuracy = total ? Math.round((score / total) * 100) : 0;
    const xp = score + (accuracy >= 80 ? 5 : 0);
    if (xp) grantXp(xp);
    save();
    B.hooks.award(0, null, true);
    s.result = {
      type: 'mock', ok: accuracy >= 60, xp, score, total, accuracy,
      timeMs: Math.min(MOCK_MS, Date.now() - s.startedAt), timedOut: !!s.timedOut, hints: s.hintsTotal || 0,
      bySection: mockSections(s),
    };
    sfx('complete');
    if (accuracy >= 80) { try { B.hooks.confetti && B.hooks.confetti(); } catch (e) { /* ok */ } }
    renderPlayer({ keepScroll: false });
    return;
  }
  // review, drill and general practice
  const total = s.totalOrig || s.queue.length;
  const isReview = s.kind === 'review';
  const missed = missStepList(s, isReview);
  // Review can include self-marked Challenge questions, so first-try correct answers are the source of truth there.
  const score = isReview ? Math.min(total, Math.max(0, s.firstTry)) : Math.max(0, total - missed.length);
  s.firstTry = score;
  const perfect = score === total && total >= 5;
  const xp = score + (perfect ? 3 : 0);
  if (xp) grantXp(xp);
  save();
  B.hooks.award(0, null, true);
  s.result = {
    type: s.kind, mode: s.mode, title: s.title, sectionId: s.sectionId, ok: true, xp,
    accuracy: total ? Math.round((score / total) * 100) : 100, score: `${score}/${total}`,
    timeMs: Date.now() - s.startedAt, hints: s.hintsTotal || 0,
  };
  sfx('complete');
  renderPlayer({ keepScroll: false });
}

/* ============================ ACTIONS ============================ */
const actions = {
  pick: (d) => {
    const s = B.session; if (!s || s.checked || s.result) return;
    const q = s.queue[s.idx]; if (!q) return;
    const opts = questionOptions(q);
    if (!opts.length || q.t === 'multi') return;
    const i = Number(d.i);
    if (!(i >= 0 && i < opts.length)) return;
    if (s.elim.includes(i)) return;
    s.pick = s.pick === i ? null : i;
    sfx('select');
    renderPlayer();
  },
  'multi-pick': (d) => {
    const s = B.session; if (!s || s.checked || s.result) return;
    const q = s.queue[s.idx]; if (!q || q.t !== 'multi') return;
    const i = Number(d.i);
    if (!(i >= 0 && i < q.options.length)) return;
    if (s.elim.includes(i)) return;
    s.multiPick = s.multiPick.includes(i) ? s.multiPick.filter((x) => x !== i) : [...s.multiPick, i].sort((a, b) => a - b);
    sfx('select');
    renderPlayer();
  },
  'order-up': (d) => {
    const s = B.session; if (!s || s.checked || s.result) return;
    const q = s.queue[s.idx]; if (!q || q.t !== 'order') return;
    const i = Number(d.i);
    if (!(i > 0 && i < s.order.length)) return;
    const arr = s.order.slice();
    [arr[i - 1], arr[i]] = [arr[i], arr[i - 1]];
    s.order = arr;
    sfx('tap');
    renderPlayer();
  },
  'order-down': (d) => {
    const s = B.session; if (!s || s.checked || s.result) return;
    const q = s.queue[s.idx]; if (!q || q.t !== 'order') return;
    const i = Number(d.i);
    if (!(i >= 0 && i < s.order.length - 1)) return;
    const arr = s.order.slice();
    [arr[i + 1], arr[i]] = [arr[i], arr[i + 1]];
    s.order = arr;
    sfx('tap');
    renderPlayer();
  },
  hint: () => {
    const s = B.session; if (!s || s.checked || s.result || !B.open) return;
    const q = s.queue[s.idx]; if (!hintAvailable(s, q)) return;
    s.hintUsed = true;
    s.hintsTotal = (Number(s.hintsTotal) || 0) + 1;
    if (q.hint) s.hintText = String(q.hint);
    let wrongs = [];
    const opts = questionOptions(q);
    if (q.t === 'multi') wrongs = opts.map((_, i) => i).filter((i) => !(q.answers || []).includes(i) && !s.elim.includes(i));
    else if (isChoiceType(q) && q.t !== 'tf') wrongs = opts.map((_, i) => i).filter((i) => i !== q.a && !s.elim.includes(i));
    if (wrongs.length) {
      const pickIdx = wrongs[0];
      s.elim = [...s.elim, pickIdx];
      if (s.pick === pickIdx) s.pick = null;
      if (s.multiPick.includes(pickIdx)) s.multiPick = s.multiPick.filter((i) => i !== pickIdx);
      if (!s.hintText) s.hintText = 'One wrong option removed. Pick from what is left.';
    }
    sfx('hint');
    save();
    renderPlayer({ reveal: '.bio-hintbox' });
  },
  'learn-next': () => {
    const s = B.session; if (!s || s.result) return;
    const q = s.queue[s.idx]; if (!q || q.t !== 'learn') return;
    s.idx++;
    if (s.idx >= s.queue.length) { finishSession(); return; }
    resetQuestion(s);
    sfx('tap');
    renderPlayer({ keepScroll: false });
  },
  'skip-learn': () => {
    const s = B.session; if (!s || s.result) return;
    const q = s.queue[s.idx]; if (!q || q.t !== 'learn') return;
    let i = s.idx;
    while (i < s.queue.length && s.queue[i].t === 'learn') i++;
    s.idx = Math.min(i, s.queue.length - 1);
    s.learnSkipped = true;
    resetQuestion(s);
    sfx('tap');
    renderPlayer({ keepScroll: false });
  },
  check: () => {
    const s = B.session; if (!s || s.checked || s.result) return;
    const q = s.queue[s.idx]; if (!q || q.t === 'match' || q.t === 'learn' || q.t === 'exam') return;
    if (!canCheck(s, q)) return;
    if (q.t === 'num') syncNumInput(s);
    const ok = stepOk(s, q);
    if (s.examMode) {
      gradeStep(s, q, ok, { noHearts: true, noRequeue: true, silent: true });
      if (!s.result) advanceSilent(s);
      return;
    }
    gradeStep(s, q, ok);
    if (s.result) return;
    renderPlayer();
  },
  back: () => {
    const s = B.session; if (!s || s.result || s.idx <= 0) return;
    const q = s.queue[s.idx];
    if (q && q.t === 'exam') syncExamDraft(s, q);
    if (q && q.t === 'num') syncNumInput(s);
    s.idx--;
    resetQuestion(s);
    sfx('tap');
    renderPlayer({ keepScroll: false });
  },
  'exam-reveal': () => {
    const s = B.session; if (!s || s.result || s.shown) return;
    const q = s.queue[s.idx]; if (!q || q.t !== 'exam') return;
    syncExamDraft(s, q);
    s.shown = true;
    sfx('tap');
    renderPlayer({ reveal: '.bio-model-answer' });
  },
  'exam-mark': (d) => {
    const s = B.session; if (!s || s.result || s.checked) return;
    const q = s.queue[s.idx]; if (!q || q.t !== 'exam' || !s.shown) return;
    if (s.graded[q.k || q.id]) return;
    syncExamDraft(s, q);
    const ok = String(d.ok) === '1';
    gradeStep(s, q, ok, { noHearts: true, noRequeue: true, sfx: ok ? 'correct' : 'wrong' });
    renderPlayer();
  },
  continue: () => {
    const s = B.session; if (!s || s.result) return;
    const q = s.queue[s.idx];
    if (!q || !s.checked) return;
    s.idx++;
    if (s.idx >= s.queue.length) { finishSession(); return; }
    resetQuestion(s);
    sfx('tap');
    renderPlayer({ keepScroll: false });
  },
  'match-term': (d) => {
    const s = B.session; if (!s || s.checked || s.result) return;
    const q = s.queue[s.idx]; if (!q || q.t !== 'match') return;
    const i = Number(d.i);
    if (s.matched.includes(i)) return;
    s.matchSel = s.matchSel === i ? null : i;
    s.matchFlash = null;
    sfx('select');
    renderPlayer();
  },
  'match-desc': (d) => {
    const s = B.session; if (!s || s.checked || s.result) return;
    const q = s.queue[s.idx]; if (!q || q.t !== 'match') return;
    const pairIdx = Number(d.i);
    if (s.matched.includes(pairIdx)) return;
    if (s.matchSel == null) { toast('Tap a term on the left first.'); return; }
    if (s.matchSel === pairIdx) {
      s.matched.push(pairIdx);
      s.matchSel = null;
      s.matchFlash = null;
      sfx('select');
      if (s.matched.length === q.pairs.length) {
        if (s.examMode) { finishMatchMock(s); return; }
        if (!s.matchMistake) {
          gradeStep(s, q, true, { noHearts: true, noRequeue: true, sfx: 'correct' });
        } else {
          // Finished after a mistake: record the result without another heart loss or re-credit.
          const key = q.k || q.id;
          if (!s.graded[key]) s.graded[key] = { ok: false, pick: null, arr: null };
          s.checked = true;
          s.pickRight = false;
          save();
        }
      }
      renderPlayer();
    } else {
      s.matchFlash = pairIdx;
      matchWrong(s, q);
      if (s.result) return;
      renderPlayer();
    }
  },
  leave: () => {
    const s = B.session; if (!s) { B.go.path(); return; }
    if (s.result) { actions['result-back'](); return; }
    B.confirm = 'leave';
    renderPlayer();
  },
  'confirm-stay': () => {
    B.confirm = null;
    renderPlayer();
  },
  'confirm-leave': () => {
    B.confirm = null;
    stopMockTimer();
    B.session = null;
    B.go.path();
  },
  retry: async () => {
    const s = B.session; if (!s) return;
    stopMockTimer();
    // Keep the finished session until the replacement starts, so a failed restart (for example no due questions left)
    // leaves a valid result screen instead of a blank session.
    await restartByKind(s);
  },
  'practice-missed': () => {
    const s = B.session; if (!s) return;
    const steps = missStepList(s);
    const qs = [];
    const seen = new Set();
    for (const { st } of steps) {
      if (!st || st.t === 'exam' || seen.has(st.id)) continue;
      seen.add(st.id);
      const base = B.qMap.get(st.id) || st;
      qs.push({ ...base });
    }
    if (!qs.length) { toast('No mistakes to practise — nice work!'); return; }
    stopMockTimer();
    B.session = null;
    startPracticeQuestions(qs.slice(0, 12), { mode: 'missed', title: 'Mistake practice' });
  },
  'result-continue': () => {
    const s = B.session; const r = s && s.result; if (!r) return;
    if (r.type === 'lesson') {
      const next = r.next;
      B.session = null;
      if (next && next.checkpoint) { startCheckpoint(next.checkpoint); return; }
      if (next && next.lessonId) { B.go.intro(next.unitId, next.lessonId); return; }
      B.go.path();
      return;
    }
    if (r.type === 'checkpoint') {
      const nu = r.nextUnit;
      B.session = null;
      if (r.ok && nu && nu.lessonId) { B.go.intro(nu.unitId, nu.lessonId); return; }
      B.go.path();
      return;
    }
    B.session = null;
    B.go.path();
  },
  'result-back': () => {
    stopMockTimer();
    B.session = null;
    B.go.path();
  },
  'result-notes': () => {
    const s = B.session; if (!s) return;
    if (s.kind === 'lesson' && s.lessonId) {
      B.go.notes(s.unitId, s.lessonId, () => { B.notes = null; if (B.session) renderPlayer({ keepScroll: false }); else B.go.path(); });
      return;
    }
    B.go.path();
  },
};

export function escapePlayer() {
  if (!B.session) return false;
  if (B.confirm === 'leave') { B.confirm = null; renderPlayer(); return true; }
  if (B.session.result) { actions['result-back'](); return true; }
  B.confirm = 'leave';
  renderPlayer();
  return true;
}

export const playerActions = actions;
export { PASS_MARK, MOCK_COUNT };
