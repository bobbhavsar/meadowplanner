// Lesson, checkpoint and review player for the USABO Biology course.
import {
  B, esc, todayKey, loadUnit, unitMeta, nextUnitMeta, lessonInfo, ls, isDone,
  isLessonUnlocked, checkpointState, recordAnswer, dueReviewIds, save, grantXp,
  touchStreak, shuffleWith, fmtClock, COURSE, toast,
} from './runtime.js';
import { sfx } from './sound.js';
import { ico } from './icons.js';

const PASS_MARK = 8;
const PRAISE = ['Nice!', 'Correct!', 'Yes!', 'You got it!', 'Sharp!', 'Exactly!'];

function baseSession(kind, extra) {
  return {
    kind, queue: [], idx: 0, hearts: kind === 'review' ? Infinity : 5, combo: 0, maxCombo: 0,
    firstTry: 0, totalOrig: 0, wrong: new Set(), requeued: new Set(), checked: false, pick: null,
    pickRight: false, matchSel: null, matched: [], matchOrder: [], matchMistake: false,
    matchMistakeLogged: false, matchFlash: null,
    startedAt: Date.now(), finished: false, result: null, ...extra,
  };
}

function resetQuestion(s) {
  const q = s.queue[s.idx];
  s.checked = false; s.pick = null; s.pickRight = false; s.matchSel = null; s.matched = [];
  s.matchMistake = false; s.matchMistakeLogged = false; s.matchFlash = null;
  s.matchOrder = q && q.t === 'match' ? shuffleWith(q.pairs.map((_, i) => i), q.id + ':' + s.idx) : [];
}

/* ---------- session start ---------- */
export async function startLesson(unitId, lessonId) {
  const info = lessonInfo(lessonId);
  if (!info) return;
  if (!isLessonUnlocked(unitId, info.index)) {
    toast('Locked for now — finish the previous lesson, or jump ahead on the unit.');
    return;
  }
  const unit = await loadUnit(unitId);
  const lesson = unit.lessons.find((l) => l.id === lessonId);
  if (!lesson || !lesson.questions.length) { toast('This lesson has no questions yet.'); return; }
  const s = baseSession('lesson', {
    unitId, lessonId, unitTitle: unit.title, unitIcon: unit.icon, title: lesson.title,
    queue: lesson.questions.slice(), totalOrig: lesson.questions.length,
    doneBefore: !!(ls(lessonId) && ls(lessonId).done),
  });
  resetQuestion(s);
  B.session = s;
  B.screen = 'player';
  B.confirm = null;
  renderPlayer({ keepScroll: false });
}

export async function startCheckpoint(unitId) {
  const meta = unitMeta(unitId);
  if (!meta) return;
  const cp = checkpointState(unitId);
  if (!cp.unlocked) {
    toast(cp.ready ? 'Unlock this unit first.' : 'Finish every lesson in this unit to unlock the checkpoint.');
    return;
  }
  const unit = await loadUnit(unitId);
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
  const queue = shuffleWith(picked, seed + ':order');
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
  const ids = due.slice(0, 10);
  const lessonIds = [...new Set(ids.map((id) => id.split('#')[0]))];
  for (const lid of lessonIds) {
    const info = lessonInfo(lid);
    if (info) await loadUnit(info.unit.id);
  }
  const questions = ids.map((id) => B.qMap.get(id)).filter(Boolean);
  if (!questions.length) { toast('Review queue is empty.'); return; }
  const s = baseSession('review', { title: 'Daily review', queue: questions, totalOrig: questions.length });
  resetQuestion(s);
  B.session = s;
  B.screen = 'player';
  B.confirm = null;
  renderPlayer({ keepScroll: false });
}

export function restartSession() {
  const s = B.session;
  if (!s) return;
  if (s.kind === 'lesson') return startLesson(s.unitId, s.lessonId);
  if (s.kind === 'checkpoint') return startCheckpoint(s.unitId);
  return startReview();
}

/* ---------- rendering helpers ---------- */
function heartsHtml(s) {
  if (s.kind === 'review') return `<span class="bio-infinity" title="Practice mode — no hearts lost">∞</span>`;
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
  if (s.checked) {
    if (i === q.a) state = 'correct';
    else if (i === s.pick) state = 'wrong';
    else state = 'dim';
  } else if (s.pick === i) state = 'sel';
  return `<button type="button" class="bio-opt ${cls} ${state}" data-bio-action="pick" data-i="${i}" ${s.checked ? 'disabled' : ''}><span class="bio-opt-key">${i + 1}</span><span>${esc(label)}</span></button>`;
}

function clozeHtml(q, s) {
  const parts = String(q.text).split('____');
  const before = esc(parts[0]).replace(/\n/g, '<br>');
  const after = esc(parts.slice(1).join('____')).replace(/\n/g, '<br>');
  const chosen = s.pick != null ? esc(q.options[s.pick]) : '';
  const blankCls = s.checked ? (s.pickRight ? 'ok' : 'bad') : chosen ? 'filled' : '';
  const tiles = q.options.map((o, i) => {
    let st = '';
    if (s.checked) { if (i === q.a) st = 'correct'; else if (i === s.pick) st = 'wrong'; else st = 'dim'; }
    else if (s.pick === i) st = 'sel';
    return `<button type="button" class="bio-tile ${st}" data-bio-action="pick" data-i="${i}" ${s.checked ? 'disabled' : ''}><span class="bio-tile-key">${i + 1}</span><span class="bio-tile-text">${esc(o)}</span></button>`;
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
  return `<section class="bio-qcard">
    <div class="bio-qtype"><span class="bio-qico">${ico('link', 15)}</span> ${label}${qsecHtml(q)}</div>
    ${prompt}
    <div class="bio-match"><div class="bio-match-col">${terms}</div><div class="bio-match-col">${descs}</div></div>
  </section>`;
}

function correctAnswerText(q) {
  if (q.t === 'match') return q.pairs.map((p) => `${p[0]} → ${p[1]}`).join(' · ');
  return q.options[q.a];
}

function canCheck(s, q) {
  if (s.checked) return false;
  if (!q) return false;
  return s.pick != null;
}

function footerHtml(s, q) {
  if (s.checked) {
    const ok = s.pickRight;
    const title = ok ? PRAISE[(s.idx + s.combo) % PRAISE.length] : 'Not quite';
    const correct = ok ? '' : `<div class="bio-correct-line">Correct answer: <strong>${esc(correctAnswerText(q))}</strong></div>`;
    let showEx = !!q.ex && !ok;
    if (ok && q.ex && q.t === 'cloze' && String(q.text).length > 200) showEx = true;
    const ex = showEx ? `<p class="bio-explain">${esc(q.ex)}</p>` : '';
    return `<footer class="bio-footer ${ok ? 'ok' : 'bad'}" role="status" aria-live="polite">
      <div class="bio-feedback">
        <span class="bio-feedback-ico" aria-hidden="true">${ok ? '✓' : '✕'}</span>
        <div class="bio-feedback-text"><strong>${title}</strong>${correct}${ex}</div>
      </div>
      <button type="button" class="bio-btn bio-btn-wide ${ok ? 'bio-btn-primary' : 'bio-btn-danger'}" data-bio-action="continue">Continue</button>
    </footer>`;
  }
  if (q.t === 'match') {
    return `<footer class="bio-footer bio-footer-hint"><div class="bio-foot-hint">Match all ${q.pairs.length} pairs to continue.</div></footer>`;
  }
  const ready = canCheck(s, q);
  return `<footer class="bio-footer"><button type="button" class="bio-btn bio-btn-primary bio-btn-wide" data-bio-action="check" ${ready ? '' : 'disabled'}>Check</button></footer>`;
}

function dialogHtml() {
  if (B.confirm !== 'leave') return '';
  return `<div class="bio-dialog-wrap" role="dialog" aria-modal="true" aria-label="Leave lesson">
    <div class="bio-dialog">
      <div class="bio-dialog-ico">🤔</div>
      <h2>Leave the lesson?</h2>
      <p>Your answers so far will not count. Your hearts and streak are safe.</p>
      <div class="bio-dialog-btns">
        <button type="button" class="bio-btn bio-btn-primary" data-bio-action="confirm-stay">Keep going</button>
        <button type="button" class="bio-btn bio-btn-soft" data-bio-action="confirm-leave">Leave</button>
      </div>
    </div>
  </div>`;
}

export function renderPlayer(opts = {}) {
  const s = B.session;
  if (!s) return;
  const old = B.root.querySelector('.bio-overlay');
  const keep = opts.keepScroll !== false && old ? old.scrollTop : 0;
  let html;
  if (s.result) {
    html = resultHtml(s.result);
  } else {
    const q = s.queue[s.idx];
    if (!q) { html = `<div class="bio-overlay"><div class="bio-result"><h1>Loading…</h1></div></div>`; }
    else {
      let body;
      if (q.t === 'cloze') body = clozeHtml(q, s);
      else if (q.t === 'def') body = defHtml(q, s);
      else if (q.t === 'table') body = tableHtml(q, s);
      else if (q.t === 'match') body = matchHtml(q, s);
      else body = defHtml(q, s);
      const combo = s.combo >= 2 && !s.checked ? `<div class="bio-combo" key="${s.combo}">${ico('flame', 15)} ${s.combo} in a row</div>` : '';
      html = `<div class="bio-overlay bio-overlay-player" data-bio-screen="player" data-qid="${esc(q.id)}" data-qtype="${esc(q.t)}" data-kind="${esc(s.kind)}">
        <div class="bio-player">
          <header class="bio-player-top">
            <button type="button" class="bio-icon-btn" data-bio-action="leave" aria-label="Close lesson" title="Close lesson (Esc)">${ico('x', 17)}</button>
            <div class="bio-progress" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${progressPct(s)}"><span style="width:${progressPct(s)}%"></span></div>
            <div class="bio-hearts" aria-label="${s.kind === 'review' ? 'Practice mode' : s.hearts + ' hearts left'}">${heartsHtml(s)}</div>
          </header>
          ${combo}
          <main class="bio-player-main">${body}</main>
          ${footerHtml(s, q)}
        </div>
        ${dialogHtml()}
      </div>`;
    }
  }
  B.root.innerHTML = html;
  const ov = B.root.querySelector('.bio-overlay');
  if (ov) ov.scrollTop = keep;
  const tw = B.root.querySelector('.bio-mini-table-wrap');
  if (tw) {
    const tgt = tw.querySelector('.bio-tcell-target');
    if (tgt) {
      const wr = tw.getBoundingClientRect(), tr = tgt.getBoundingClientRect();
      if (tr.width) tw.scrollLeft = Math.max(0, tw.scrollLeft + (tr.left + tr.width / 2) - (wr.left + wr.width / 2));
    }
  }
}

/* ---------- result screens ---------- */
function resultHtml(r) {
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
    return `<div class="bio-overlay bio-result-overlay"><div class="bio-result">
      <div class="bio-result-badge good">${ico('star', 42)}</div>
      <span class="bio-eyebrow">${esc(r.unitTitle || 'Lesson')}</span>
      <h1>Lesson complete!</h1>
      <p class="bio-result-sub">${esc(r.title || '')}</p>
      <div class="bio-result-stats">
        <div class="bio-rstat gold"><span>Total XP</span><strong>+${r.xp}</strong></div>
        <div class="bio-rstat blue"><span>Accuracy</span><strong>${r.accuracy}%</strong></div>
        <div class="bio-rstat purple"><span>Best combo</span><strong>${r.combo} ${ico('flame', 15)}</strong></div>
      </div>
      ${r.perfect ? `<div class="bio-bonus">${ico('star', 14)} Perfect lesson — bonus +5 XP</div>` : ''}
      ${r.combo >= 5 ? `<div class="bio-bonus">${ico('flame', 14)} Combo bonus +5 XP</div>` : ''}
      <div class="bio-result-meta">${esc(r.score)} correct on the first try · ${fmtClock(r.timeMs)}</div>
      <div class="bio-result-btns">
        <button type="button" class="bio-btn bio-btn-primary bio-btn-wide" data-bio-action="result-continue">${r.next ? (r.next.checkpoint ? 'Go to the unit checkpoint' : 'Continue') : 'Back to path'}</button>
        ${backBtn}
      </div>
    </div></div>`;
  }
  if (r.type === 'checkpoint') {
    return `<div class="bio-overlay bio-result-overlay"><div class="bio-result">
      <div class="bio-result-badge ${r.ok ? 'gold' : 'bad'}">${ico(r.ok ? 'trophy' : 'refresh', 42)}</div>
      <span class="bio-eyebrow">${esc(r.unitTitle || 'Unit')} checkpoint</span>
      <h1>${r.ok ? 'Checkpoint passed!' : 'Almost there!'}</h1>
      <p class="bio-result-sub">${r.ok ? (r.nextUnit ? `Unit unlocked: <strong>${esc(r.nextUnit.title)}</strong>` : 'You finished the whole course. Incredible.') : `You need ${r.passMark} out of ${r.total} to pass. Review the guidebook and try again — you've got this.`}</p>
      <div class="bio-result-stats">
        <div class="bio-rstat ${r.ok ? 'gold' : 'red'}"><span>Score</span><strong>${r.score}</strong></div>
        <div class="bio-rstat blue"><span>Accuracy</span><strong>${r.accuracy}%</strong></div>
        <div class="bio-rstat green"><span>XP</span><strong>+${r.xp}</strong></div>
      </div>
      <div class="bio-result-meta">${fmtClock(r.timeMs)} · pass mark ${r.passMark}/${r.total}</div>
      <div class="bio-result-btns">
        ${r.ok ? `<button type="button" class="bio-btn bio-btn-primary bio-btn-wide" data-bio-action="result-continue">${r.nextUnit ? 'Start the next unit' : 'Back to path'}</button>` : `<button type="button" class="bio-btn bio-btn-primary bio-btn-wide" data-bio-action="retry">Try the checkpoint again</button>`}
        ${backBtn}
      </div>
    </div></div>`;
  }
  // review
  return `<div class="bio-overlay bio-result-overlay"><div class="bio-result">
    <div class="bio-result-badge good">${ico('refresh', 40)}</div>
    <span class="bio-eyebrow">Daily review</span>
    <h1>Review complete!</h1>
    <p class="bio-result-sub">Every review pushes the next one further away. That is how it sticks.</p>
    <div class="bio-result-stats">
      <div class="bio-rstat gold"><span>XP</span><strong>+${r.xp}</strong></div>
      <div class="bio-rstat blue"><span>Accuracy</span><strong>${r.accuracy}%</strong></div>
      <div class="bio-rstat purple"><span>Score</span><strong>${r.score}</strong></div>
    </div>
    <div class="bio-result-meta">${fmtClock(r.timeMs)}</div>
    <div class="bio-result-btns">
      <button type="button" class="bio-btn bio-btn-primary bio-btn-wide" data-bio-action="result-continue">Back to path</button>
    </div>
  </div></div>`;
}

/* ---------- game logic ---------- */
function outOfHearts(s) {
  s.result = { type: 'out', kind: s.kind, unitId: s.unitId, lessonId: s.lessonId, title: s.title };
  save();
  renderPlayer({ keepScroll: false });
}

function applyChoiceResult(s, q, correct) {
  s.checked = true;
  s.pickRight = correct;
  if (correct) {
    s.combo++;
    s.maxCombo = Math.max(s.maxCombo, s.combo);
    if (!s.wrong.has(q.id)) s.firstTry++;
    recordAnswer(q, true);
    sfx(s.combo >= 3 && s.combo % 3 === 0 ? 'combo' : 'correct');
    save();
  } else {
    s.combo = 0;
    s.wrong.add(q.id);
    recordAnswer(q, false);
    if (s.kind !== 'review') s.hearts = Math.max(0, s.hearts - 1);
    sfx('wrong');
    if (s.kind === 'lesson' && !s.requeued.has(q.id)) { s.requeued.add(q.id); s.queue.push(q); }
    if (s.kind !== 'review' && s.hearts <= 0) { outOfHearts(s); return; }
    save();
  }
}

function matchWrong(s, q) {
  s.matchMistake = true;
  s.combo = 0;
  if (!s.matchMistakeLogged) {
    s.matchMistakeLogged = true;
    s.wrong.add(q.id);
    recordAnswer(q, false);
  }
  if (s.kind !== 'review') s.hearts = Math.max(0, s.hearts - 1);
  sfx('wrong');
  if (s.kind !== 'review' && s.hearts <= 0) { outOfHearts(s); return; }
  save();
}

function finishSession() {
  const s = B.session;
  if (!s || s.finished) return;
  s.finished = true;
  const today = todayKey();
  touchStreak(today);
  if (s.kind === 'lesson') {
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
        const nl = u.lessons[info.index + 1];
        if (isLessonUnlocked(u.id, info.index + 1) || isDone(nl.id)) next = { unitId: u.id, lessonId: nl.id, title: nl.title };
      }
      if (!next) {
        const cp = checkpointState(u.id);
        if (cp.ready && !cp.passed) next = { checkpoint: u.id, title: 'Unit checkpoint · ' + u.title };
      }
    }
    s.result = {
      type: 'lesson', ok: true, xp, bonus, first, perfect, unitId: s.unitId, lessonId: s.lessonId,
      title: s.title, unitTitle: s.unitTitle, combo: s.maxCombo, next,
      accuracy: total ? Math.round((s.firstTry / total) * 100) : 100, score: `${s.firstTry}/${total}`,
      timeMs: Date.now() - s.startedAt,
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
      accuracy: Math.round((s.firstTry / Math.max(1, s.totalOrig)) * 100), timeMs: Date.now() - s.startedAt,
    };
    sfx(passed ? 'checkpoint' : 'fail');
    if (passed) { try { B.hooks.confetti && B.hooks.confetti(); } catch (e) { /* ok */ } }
    renderPlayer({ keepScroll: false });
    return;
  }
  // review
  const total = s.totalOrig;
  const perfect = s.firstTry === total && total >= 5;
  const xp = s.firstTry + (perfect ? 3 : 0);
  if (xp) grantXp(xp);
  save();
  B.hooks.award(0, null, true);
  s.result = {
    type: 'review', ok: true, xp, accuracy: Math.round((s.firstTry / Math.max(1, total)) * 100),
    score: `${s.firstTry}/${total}`, timeMs: Date.now() - s.startedAt,
  };
  sfx('complete');
  renderPlayer({ keepScroll: false });
}

/* ---------- actions ---------- */
const actions = {
  pick: (d) => {
    const s = B.session; if (!s || s.checked || s.result) return;
    const q = s.queue[s.idx]; if (!q || !q.options) return;
    const i = Number(d.i);
    if (!(i >= 0 && i < q.options.length)) return;
    s.pick = s.pick === i ? null : i;
    sfx('select');
    renderPlayer();
  },
  check: () => {
    const s = B.session; if (!s || s.checked || s.result) return;
    const q = s.queue[s.idx]; if (!q || q.t === 'match') return;
    if (s.pick == null) return;
    applyChoiceResult(s, q, s.pick === q.a);
    if (s.result) return;
    renderPlayer();
  },
  continue: () => {
    const s = B.session; if (!s || s.result) return;
    const q = s.queue[s.idx];
    if (!q || !s.checked) return;
    s.idx++;
    if (s.idx >= s.queue.length) { finishSession(); return; }
    resetQuestion(s);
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
        s.checked = true;
        if (!s.matchMistake) {
          s.pickRight = true;
          s.combo++;
          s.maxCombo = Math.max(s.maxCombo, s.combo);
          if (!s.wrong.has(q.id)) s.firstTry++;
          recordAnswer(q, true);
          save();
          sfx('correct');
        } else {
          s.pickRight = false;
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
    B.session = null;
    B.go.path();
  },
  retry: async () => {
    const s = B.session; if (!s) return;
    B.session = null;
    await restartByKind(s);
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

async function restartByKind(old) {
  for (let tries = 0; tries < 2; tries++) {
    if (old.kind === 'lesson') { await startLesson(old.unitId, old.lessonId); return; }
    if (old.kind === 'checkpoint') { await startCheckpoint(old.unitId); return; }
    await startReview(); return;
  }
}

export function escapePlayer() {
  if (!B.session) return false;
  if (B.confirm === 'leave') { B.confirm = null; renderPlayer(); return true; }
  if (B.session.result) { actions['result-back'](); return true; }
  B.confirm = 'leave';
  renderPlayer();
  return true;
}

export const playerActions = actions;
export { PASS_MARK };
