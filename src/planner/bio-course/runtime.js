// Shared runtime for the USABO Biology course (Duolingo-style).
// Notes are adapted from BiOGuide (bioguide.world), CC BY-NC-SA 4.0.
import { COURSE, UNITS } from './units.js';

export const B = {
  open: false, hooks: null, root: null, s: null, overlay: null,
  unitCache: new Map(), qMap: new Map(), session: null, screen: 'path',
  go: null, focusBefore: null, listening: false, resetArm: false, confirm: null,
  toastTimer: null, enterKey: null, pathScroll: 0,
};

export const INTERVALS = [1, 2, 4, 7, 15, 30];
export const SECTION_COLORS = {
  cell: 'green', anatomy: 'orange', physiology: 'red', biosystematics: 'purple',
  plantphys: 'teal', plantanat: 'green', genetics: 'blue', ecology: 'green',
  ethology: 'pink', bioinformatics: 'blue', evolution: 'orange', biostatistics: 'purple',
};

export function isObj(v) { return !!v && typeof v === 'object' && !Array.isArray(v); }

export function esc(v) {
  return String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

export function todayKey(d = new Date()) {
  const y = d.getFullYear(), m = String(d.getMonth() + 1).padStart(2, '0'), day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function addDaysKey(key, n) {
  const [y, m, d] = String(key).split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, (d || 1) + n, 12);
  return todayKey(dt);
}

export function fmtNum(n) { return Math.round(Number(n) || 0).toLocaleString('en-US'); }

export function blankBio() {
  return {
    v: 1, xp: 0, streak: 0, best: 0, lastDay: '', daily: { day: todayKey(), xp: 0 }, goal: 30, sound: true,
    units: {}, lessons: {}, mastery: {}, mistakes: {}, unlocked: { u01: 'pass' },
    lastLesson: null, startedAt: Date.now(), active: null, activeAt: 0,
  };
}

export function ensureBio(state) {
  const raw = isObj(state.bioCourse) ? state.bioCourse : {};
  const out = { ...blankBio(), ...raw };
  out.units = isObj(raw.units) ? raw.units : {};
  out.lessons = isObj(raw.lessons) ? raw.lessons : {};
  out.mastery = isObj(raw.mastery) ? raw.mastery : {};
  out.mistakes = isObj(raw.mistakes) ? raw.mistakes : {};
  out.unlocked = isObj(raw.unlocked) && Object.keys(raw.unlocked).length ? { ...raw.unlocked } : { u01: 'pass' };
  if (!out.unlocked.u01) out.unlocked.u01 = 'pass';
  out.daily = isObj(raw.daily) && raw.daily.day === todayKey() ? raw.daily : { day: todayKey(), xp: 0 };
  out.xp = Math.max(0, Number(out.xp) || 0);
  out.streak = Math.max(0, Number(out.streak) || 0);
  out.best = Math.max(Number(out.best) || 0, out.streak);
  out.goal = Math.max(10, Math.min(200, Number(out.goal) || 30));
  out.sound = raw.sound !== false;
  out.active = isObj(raw.active) && raw.active.lessonId ? raw.active : null;
  out.activeAt = Math.max(0, Number(raw.activeAt) || 0);
  state.bioCourse = out;
  return out;
}

/** Records the in-progress lesson (or clears it) and stamps the change so sync keeps the newest one. */
export function setActive(snap) {
  B.s.active = snap && typeof snap === 'object' ? snap : null;
  B.s.activeAt = Date.now();
  return B.s.active;
}

/** True only the first time a screen key is rendered, so the fade runs on open, not on every click. */
export function enterScreen(key) {
  const play = B.enterKey !== key;
  B.enterKey = key;
  return play;
}

export function save() { try { B.hooks && B.hooks.save(); } catch (e) { console.warn('bio save failed', e); } }

export function unitMeta(id) { return UNITS.find((u) => u.id === id) || null; }
export function unitIndex(id) { return UNITS.findIndex((u) => u.id === id); }
export function nextUnitMeta(id) { return UNITS[unitIndex(id) + 1] || null; }
export function prevUnitMeta(id) { return UNITS[unitIndex(id) - 1] || null; }

export function lessonUnitId(lessonId) {
  for (const u of UNITS) if (u.lessons.some((l) => l.id === lessonId)) return u.id;
  return null;
}

export async function loadUnit(unitId) {
  if (B.unitCache.has(unitId)) return B.unitCache.get(unitId);
  const meta = unitMeta(unitId);
  if (!meta) throw new Error('Unknown unit ' + unitId);
  const mod = await import(meta.file);
  const unit = mod.default;
  B.unitCache.set(unitId, unit);
  for (const l of unit.lessons) {
    for (const q of l.questions) B.qMap.set(q.id, q);
    for (const q of l.challenge || []) B.qMap.set(q.id, q);
  }
  return unit;
}

export async function ensureQuestionsLoaded() {
  // no-op placeholder; units load lazily where needed
}

export function lessonInfo(lessonId) {
  for (const u of UNITS) {
    const i = u.lessons.findIndex((l) => l.id === lessonId);
    if (i >= 0) return { unit: u, index: i, meta: u.lessons[i] };
  }
  return null;
}

export function ls(lessonId) { return B.s.lessons[lessonId] || null; }
export function isDone(lessonId) { return !!(B.s.lessons[lessonId] && B.s.lessons[lessonId].done); }

export function isUnitUnlocked(unitId) { return !!B.s.unlocked[unitId]; }
export function isUnitFree(unitId) { return B.s.unlocked[unitId] === 'jump'; }

export function unitProgress(unitId) {
  const meta = unitMeta(unitId);
  if (!meta) return { done: 0, total: 0, allDone: false };
  let done = 0;
  for (const l of meta.lessons) if (isDone(l.id)) done++;
  return { done, total: meta.lessons.length, allDone: done >= meta.lessons.length && meta.lessons.length > 0 };
}

export function isLessonUnlocked(unitId, index) {
  if (!isUnitUnlocked(unitId)) return false;
  if (isUnitFree(unitId)) return true;
  const meta = unitMeta(unitId);
  if (!meta || index <= 0) return true;
  const prev = meta.lessons[index - 1];
  return isDone(meta.lessons[index].id) || isDone(prev.id);
}

export function checkpointState(unitId) {
  const meta = unitMeta(unitId);
  const u = B.s.units[unitId] || {};
  const cp = u.checkpoint || {};
  const prog = unitProgress(unitId);
  return {
    passed: !!cp.passed, best: Number(cp.best) || 0, attempts: Number(cp.attempts) || 0,
    unlocked: isUnitUnlocked(unitId) && (prog.allDone || isUnitFree(unitId)),
    ready: prog.allDone,
  };
}

export function allDoneCount() {
  let n = 0;
  for (const u of UNITS) for (const l of u.lessons) if (isDone(l.id)) n++;
  return n;
}
export function totalLessonCount() { return COURSE.stats.lessons; }

/** First lesson (or checkpoint) the learner should do next. */
export function nextTarget() {
  for (const u of UNITS) {
    if (!isUnitUnlocked(u.id)) continue;
    for (let i = 0; i < u.lessons.length; i++) {
      if (isLessonUnlocked(u.id, i) && !isDone(u.lessons[i].id)) return { type: 'lesson', unit: u, index: i, lesson: u.lessons[i] };
    }
    const cp = checkpointState(u.id);
    if (cp.ready && !cp.passed) return { type: 'checkpoint', unit: u };
  }
  for (const u of UNITS) {
    if (!isUnitUnlocked(u.id)) continue;
    for (let i = 0; i < u.lessons.length; i++) if (!isDone(u.lessons[i].id)) return { type: 'lesson', unit: u, index: i, lesson: u.lessons[i] };
  }
  return null;
}

export function answerState(q, today = todayKey()) {
  const m = B.s.mastery[q.id];
  if (!m) return null;
  return m;
}

export function recordAnswer(q, ok, today = todayKey()) {
  const m = B.s.mastery[q.id] || { box: 0, due: today };
  if (ok) {
    const box = Math.min(5, (Number(m.box) || 0) + 1);
    B.s.mastery[q.id] = { box, due: addDaysKey(today, INTERVALS[box - 1]) };
    if (B.s.mistakes[q.id]) delete B.s.mistakes[q.id];
  } else {
    B.s.mastery[q.id] = { box: 0, due: today };
    const prev = B.s.mistakes[q.id] || { n: 0 };
    B.s.mistakes[q.id] = { n: (Number(prev.n) || 0) + 1, last: today };
  }
}

export function dueReviewIds(today = todayKey()) {
  const ids = [];
  for (const [qid, m] of Object.entries(B.s.mastery)) {
    if (!m || !m.due) continue;
    if (m.due <= today) ids.push(qid);
  }
  ids.sort((a, b) => {
    const ma = B.s.mastery[a] || {}, mb = B.s.mastery[b] || {};
    return (Number(ma.box) || 0) - (Number(mb.box) || 0) || String(ma.due || '').localeCompare(String(mb.due || ''))
      || (B.s.mistakes[b]?.n || 0) - (B.s.mistakes[a]?.n || 0);
  });
  return ids;
}

export function dueCount() { return dueReviewIds().length; }
export function mistakeCount() { return Object.keys(B.s.mistakes).length; }

export function grantXp(n) {
  n = Math.max(0, Math.round(Number(n) || 0));
  if (!n) return 0;
  const today = todayKey();
  if (B.s.daily.day !== today) B.s.daily = { day: today, xp: 0 };
  B.s.xp += n;
  B.s.daily.xp += n;
  return n;
}

export function touchStreak(today = todayKey()) {
  if (B.s.lastDay === today) return;
  if (B.s.lastDay && addDaysKey(B.s.lastDay, 1) === today) B.s.streak = (Number(B.s.streak) || 0) + 1;
  else B.s.streak = 1;
  B.s.lastDay = today;
  B.s.best = Math.max(Number(B.s.best) || 0, B.s.streak);
}

export function touchDayOnly() {
  // Keep the displayed streak honest if the day rolled over without a session yet.
  const today = todayKey();
  if (B.s.lastDay && B.s.lastDay !== today && addDaysKey(B.s.lastDay, 1) !== today) B.s.streak = 0;
}

export function streakDisplay() {
  const today = todayKey();
  if (!B.s.lastDay) return 0;
  if (B.s.lastDay === today || addDaysKey(B.s.lastDay, 1) === today) return B.s.streak || 0;
  return 0;
}

/* Deterministic RNG so question order is stable per learner + session */
export function rng(seedStr) {
  let h = 2166136261 >>> 0;
  const str = String(seedStr);
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
  let a = h || 1;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffleWith(arr, seedStr) {
  const r = rng(seedStr);
  const out = arr.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export function daysToExam() {
  const now = new Date();
  const parts = String(COURSE.examDate).split('-').map(Number);
  const exam = new Date(parts[0], (parts[1] || 1) - 1, parts[2] || 1, 12);
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12);
  return Math.round((exam - today) / 86400000);
}

export function examLabel() {
  const parts = String(COURSE.examDate).split('-').map(Number);
  const d = new Date(parts[0], (parts[1] || 1) - 1, parts[2] || 1, 12);
  return d.toLocaleDateString('en-US', { month: 'long', day: 'numeric' });
}

export function toast(msg) {
  const host = B.root;
  if (!host) return;
  let t = host.querySelector('.bio-toast');
  if (!t) { t = document.createElement('div'); t.className = 'bio-toast'; t.setAttribute('role', 'status'); host.appendChild(t); }
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(B.toastTimer);
  B.toastTimer = setTimeout(() => { t.classList.remove('show'); }, 2400);
}

export function pct(a, b) { return b > 0 ? Math.max(0, Math.min(100, Math.round((a / b) * 100))) : 0; }

export function fmtClock(ms) {
  const s = Math.max(0, Math.round(ms / 1000));
  const m = Math.floor(s / 60);
  return m > 0 ? `${m}m ${s % 60}s` : `${s}s`;
}

/* ---------- lesson notes as learn cards ---------- */
const SKIP_LEARN_SEC = /^(?:Overview|Common Exam Questions|Visual Reference|Practice\b.*|Sources?\b.*)$/i;
const WIDGET_HEAD_RE = /(?:Animator|Explorer|Matcher|Hotspot|Slider|Walkthrough|Simulator|Stepper|Carousel|Comparator|Identification Key|Gradient Chart|Hormone Cycle Chart|Conduction Race|Firing Animation)/i;
const UI_TEXT_RE = /(?:Click (?:a|the|each|on|any|your)|Hover(?: a| over| \(| a segment| each)|Score:\s*\d|Use the toggle|Next\/Previous|Toggle ["“]?Quiz|Race start|Race clock)/i;

function isWidgetHeading(t) {
  if (WIDGET_HEAD_RE.test(t)) return true;
  return /^[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(t) && /(?:Clickable\b.*\bTree|Gill Exchange|Morph)\b/i.test(t);
}

export function learnSections(lesson) {
  const secs = (lesson && lesson.notes) || [];
  const kc = secs.filter((s) => /^Key Concepts$/i.test(String(s.title || '').trim()));
  if (kc.length) return kc;
  return secs.filter((s) => {
    const title = String(s.title || '').trim();
    if (SKIP_LEARN_SEC.test(title)) return false;
    const text = String(s.html || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
    if (/^This is the section.s foundational page/i.test(text)) return false;
    return text.length > 0;
  });
}

function cleanLearnHost(host) {
  host.querySelectorAll('script, style, iframe, object, embed, form, button, input, textarea, select, link, meta, noscript').forEach((el) => el.remove());
  host.querySelectorAll('em').forEach((el) => {
    if (/^(?:Source|Credit|Image|Figure source)\b/i.test(String(el.textContent || '').trim())) el.remove();
  });
  host.querySelectorAll('*').forEach((el) => {
    if (el.closest('table')) return;
    const hasMedia = el.querySelector('img, svg, table, details, .bio-math-block');
    if (!String(el.textContent || '').trim() && !hasMedia && !/^(?:IMG|BR|HR|SVG)$/i.test(el.tagName)) el.remove();
  });
}

/** Splits a lesson's Key Concepts (or teaching sections) into short learn cards. */
export function learnCards(lesson) {
  const cards = [];
  const secs = learnSections(lesson);
  if (!secs.length || typeof document === 'undefined') return cards;
  const LIMIT = 1100;
  const multi = secs.length > 1;
  for (const sec of secs) {
    const host = document.createElement('div');
    host.innerHTML = String(sec.html || '');
    cleanLearnHost(host);
    let cur = null;
    const flush = () => { if (cur && cur.html.trim()) cards.push(cur); cur = null; };
    const start = (title) => { flush(); cur = { title: title || '', html: '', len: 0 }; };
    if (multi) start(sec.title || 'Study notes');
    const nodes = Array.from(host.childNodes);
    for (let i = 0; i < nodes.length; i++) {
      const node = nodes[i];
      if (node.nodeType === 8) continue;
      if (node.nodeType === 3) {
        const t = String(node.textContent || '').replace(/\s+/g, ' ').trim();
        if (!t || UI_TEXT_RE.test(t)) continue;
        if (!cur) start(multi ? (sec.title || 'Study notes') : '');
        cur.html += esc(t);
        cur.len += t.length;
        continue;
      }
      if (node.nodeType !== 1) continue;
      const tag = node.tagName;
      if (/^H[1-4]$/.test(tag)) {
        const t = String(node.textContent || '').replace(/\s+/g, ' ').trim();
        if (!t) continue;
        if (isWidgetHeading(t)) {
          // Interactive widgets leave heading + UI residue in the notes; drop them when they carry no prose.
          let j = i + 1;
          let chunk = '';
          while (j < nodes.length && !(nodes[j].nodeType === 1 && /^H[1-4]$/.test(nodes[j].tagName))) {
            chunk += ' ' + String(nodes[j].textContent || '');
            j++;
          }
          chunk = chunk.replace(/\s+/g, ' ').trim();
          if (!chunk || chunk.length < 90 || (UI_TEXT_RE.test(chunk) && chunk.length < 420)) { i = j - 1; continue; }
          // Real prose sits under this widget title: keep the prose, skip the widget title.
          continue;
        }
        if (cur && cur.len === 0 && !cur.html) {
          if (!cur.title || cur.title === sec.title) cur.title = t;
          else if (!cur.title.includes(t)) cur.title = cur.title + ' · ' + t;
        } else start(t);
        continue;
      }
      if (tag === 'HR') continue;
      const text = String(node.textContent || '').replace(/\s+/g, ' ').trim();
      if (tag === 'SPAN' && !/bio-math/.test(String(node.className || '')) && text.length < 40 && !node.querySelector('img, svg')) continue;
      if (UI_TEXT_RE.test(text) && /^(?:P|DIV)$/.test(tag) && !node.querySelector('a, img') && text.length < 260) continue;
      if (!text && !/^(?:IMG|SVG|FIGURE)$/.test(tag) && !node.querySelector('img, svg')) continue;
      let html = node.outerHTML;
      if (tag === 'TABLE') html = `<div class="bio-table-wrap">${html}</div>`;
      else if (tag === 'DETAILS') { node.setAttribute('open', ''); html = node.outerHTML; }
      if (cur && cur.len >= LIMIT && text.length >= 40 && /^(?:P|UL|OL|DIV|TABLE|BLOCKQUOTE|DETAILS|FIGURE)$/.test(tag)) {
        const base = (cur.title || sec.title || lesson.title || 'Key Concepts').replace(/\s*\(continued\)$/i, '');
        start(base + ' (continued)');
      }
      if (!cur) start(multi ? (sec.title || 'Study notes') : (sec.title || ''));
      cur.html += html;
      cur.len += text.length;
    }
    flush();
  }
  cards.forEach((c, i) => {
    if (!c.title) c.title = i === 0 ? (secs[0].title || lesson.title || 'Key Concepts') : (lesson.title || 'Key Concepts');
  });
  return cards;
}

function absUrl(href, base) {
  try {
    if (/^https?:\/\//i.test(href)) return href;
    if (href.startsWith('//')) return 'https:' + href;
    return new URL(href, base || 'https://bioguide.world/').href;
  } catch (e) { return href; }
}

/** Makes links open in a new tab and keeps relative images working inside learn cards. */
export function fixNoteDom(container, baseUrl) {
  if (!container) return;
  container.querySelectorAll('a[href]').forEach((a) => {
    const href = a.getAttribute('href') || '';
    if (href.startsWith('#')) return;
    a.setAttribute('href', absUrl(href, baseUrl));
    a.setAttribute('target', '_blank');
    a.setAttribute('rel', 'noopener');
    a.classList.add('bio-ext-link');
  });
  container.querySelectorAll('img[src]').forEach((img) => {
    const src = img.getAttribute('src') || '';
    if (!/^https?:\/\//i.test(src)) img.setAttribute('src', absUrl(src, baseUrl));
    img.setAttribute('loading', 'lazy');
    img.setAttribute('referrerpolicy', 'no-referrer');
    img.setAttribute('decoding', 'async');
  });
}

export { COURSE, UNITS };
