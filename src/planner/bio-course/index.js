// USABO Biology course — path home, unit guidebook, intro screens and event wiring.
// Notes are adapted from BiOGuide (bioguide.world), CC BY-NC-SA 4.0.
import {
  B, COURSE, UNITS, SECTION_COLORS, esc, fmtNum, todayKey, unitMeta, lessonInfo,
  loadUnit, ls, isDone, isLessonUnlocked, checkpointState, nextTarget, allDoneCount,
  totalLessonCount, streakDisplay, daysToExam, examLabel, dueCount, mistakeCount, weakCount as weakQuestionCount,
  blankBio, ensureBio, save, toast, pct, learnCards, enterScreen, setActive, freshQuests,
  QUESTION_TYPES, questList, claimQuest,
} from './runtime.js';
import { sfx, unlockAudio } from './sound.js';
import {
  playerActions, startLesson, startCheckpoint, startReview, startPractice, startDrill,
  startMockExam, renderPlayer, escapePlayer, syncActiveSave, stopMockTimer,
} from './player.js';
import { notesActions, openNotes } from './notes.js';
import { renderPractice, practiceActions } from './practice.js';
import { ico } from './icons.js';

const NODE_X = [0, 46, 64, 46, 0, -46, -64, -46];

function activeLesson() {
  const a = B.s.active;
  if (!a || !a.lessonId) return null;
  const info = lessonInfo(a.lessonId);
  if (!info) return null;
  const unitId = a.unitId || info.unit.id;
  if (unitId !== info.unit.id) return null;
  return { snap: a, unitId, info };
}

function targetInfo() {
  const a = activeLesson();
  if (a) return { type: 'lesson', unitId: a.unitId, lessonId: a.snap.lessonId, label: 'Resume', title: a.info.meta.title, resuming: true, doneCount: allDoneCount() };
  const t = nextTarget();
  if (!t) return null;
  if (t.type === 'checkpoint') return { type: 'checkpoint', unitId: t.unit.id, label: 'Unit ' + t.unit.num + ' checkpoint', title: t.unit.title };
  return { type: 'lesson', unitId: t.unit.id, lessonId: t.lesson.id, label: 'Continue', title: t.lesson.title, doneCount: allDoneCount() };
}

/* ============================ PATH ============================ */
export function renderPath() {
  stopMockTimer();
  const enter = enterScreen('path');
  B.session = null;
  B.confirm = null;
  B.intro = null;
  B.guide = null;
  B.notes = null;
  B.resetArm = false;
  B.screen = 'path';
  const s = B.s;
  if (s.daily.day !== todayKey()) s.daily = { day: todayKey(), xp: 0 };
  if (!s.quests || s.quests.day !== todayKey()) s.quests = freshQuests();
  const target = targetInfo();
  const done = allDoneCount();
  const total = totalLessonCount();
  const days = daysToExam();
  const streak = streakDisplay();
  const daily = s.daily.xp;
  const goal = s.goal;
  const goalPct = Math.min(1, daily / goal);
  const R = 25, C = 2 * Math.PI * R;
  const due = dueCount();
  const mistakes = mistakeCount();
  // Weak spots share the runtime rule with the practice hub.
  const weakCount = weakQuestionCount();
  const quests = questList();
  const questsDone = quests.filter((q) => q.done).length;
  const questsReady = quests.filter((q) => q.done && !q.claimed).length;
  const ring = `<svg class="bio-ring" viewBox="0 0 60 60" aria-hidden="true">
      <circle cx="30" cy="30" r="${R}" class="bio-ring-track"/>
      <circle cx="30" cy="30" r="${R}" class="bio-ring-fill" stroke-dasharray="${C.toFixed(1)}" stroke-dashoffset="${(C * (1 - goalPct)).toFixed(1)}" transform="rotate(-90 30 30)"/>
    </svg><span class="bio-ring-ico">${daily >= goal ? ico('check', 22) : ico('target', 22)}</span>`;

  const examCopy = days > 0
    ? `<strong>${days}</strong><span>day${days === 1 ? '' : 's'} to go</span>`
    : days === 0 ? `<strong>Today</strong><span>is the day — you've got this</span>` : `<strong>${Math.abs(days)}</strong><span>days since exam day — keep growing</span>`;

  const hero = `<section class="bio-hero" data-color="green">
    <div class="bio-hero-top">
      <div class="bio-hero-exam">
        <span class="bio-eyebrow">${esc(COURSE.examName)} · ${esc(examLabel())}</span>
        <div class="bio-countdown">${examCopy}</div>
        <p class="bio-hero-progress">${done} of ${total} lessons complete</p>
        <div class="bio-bar bio-bar-dark"><span style="width:${pct(done, total)}%"></span></div>
      </div>
      <div class="bio-goal" title="Daily goal: ${goal} XP">
        <div class="bio-ring-wrap">${ring}</div>
        <div class="bio-goal-text"><strong>${daily}/${goal} XP</strong><span>daily goal</span></div>
      </div>
    </div>
    <div class="bio-hero-cta">
      ${target
    ? `<button type="button" class="bio-btn bio-btn-hero bio-continue" data-bio-action="continue-next"><span class="bio-continue-kicker">${target.type === 'checkpoint' ? 'Checkpoint ready' : target.resuming ? 'Resume lesson' : 'Continue'}</span><span class="bio-continue-title">${esc(target.title)}</span></button>`
    : `<button type="button" class="bio-btn bio-btn-hero" data-bio-action="start-review"><span class="bio-continue-kicker">Course complete</span><span class="bio-continue-title">🎉 All lessons done — keep it fresh with review</span></button>`}
      <button type="button" class="bio-btn bio-btn-review ${due ? '' : 'is-quiet'}" data-bio-action="start-review" title="${due ? due + ' questions due for review' : 'Nothing due right now'}">
        <span class="bio-review-ico">${ico('refresh', 18)}</span>
        <span class="bio-review-text"><strong>Review</strong><span>${due ? due + ' due' : mistakes ? 'nothing due' : 'all clear'}</span></span>
      </button>
    </div>
  </section>`;

  const quick = `<section class="bio-quick" aria-label="Quick practice">
    <button type="button" class="bio-quick-btn" data-bio-action="practice-mix" data-color="green">
      <span class="bio-quick-ico" aria-hidden="true">${ico('sparkle', 18)}</span>
      <span class="bio-quick-text"><strong>Daily mix</strong><small>10 mixed questions</small></span>
    </button>
    <button type="button" class="bio-quick-btn" data-bio-action="practice-weak" data-color="orange">
      <span class="bio-quick-ico" aria-hidden="true">${ico('target', 18)}</span>
      <span class="bio-quick-text"><strong>Weak spots</strong><small>${weakCount ? weakCount + ' to fix' : 'nothing pending'}</small></span>
    </button>
    <button type="button" class="bio-quick-btn" data-bio-action="practice-mock" data-color="blue">
      <span class="bio-quick-ico" aria-hidden="true">${ico('timer', 18)}</span>
      <span class="bio-quick-text"><strong>Mock exam</strong><small>25 Q · 25 min</small></span>
    </button>
    <button type="button" class="bio-quick-btn" data-bio-action="open-practice" data-color="purple">
      <span class="bio-quick-ico" aria-hidden="true">${ico('chart', 18)}</span>
      <span class="bio-quick-text"><strong>Progress &amp; drills</strong><small>Mastery hub</small></span>
    </button>
  </section>`;

  const questCard = `<section class="bio-quests" aria-label="Daily quests">
    <div class="bio-quests-head">
      <div>
        <span class="bio-eyebrow">Daily quests</span>
        <h3>${questsReady ? `${questsReady} quest${questsReady === 1 ? '' : 's'} ready to claim` : questsDone === quests.length ? 'All quests claimed — see you tomorrow!' : 'Three small wins for today'}</h3>
      </div>
      <span class="bio-quests-count" aria-label="${questsDone} of ${quests.length} quests complete">${questsDone}/${quests.length}</span>
    </div>
    <div class="bio-quest-list">
      ${quests.map((q) => {
    const width = Math.round((q.value / q.target) * 100);
    const act = q.claimed
      ? `<span class="bio-quest-done">${ico('check', 14)} Claimed</span>`
      : q.done
        ? `<button type="button" class="bio-btn bio-btn-primary bio-btn-sm bio-quest-claim" data-bio-action="claim-quest" data-quest="${esc(q.id)}">${ico('sparkle', 13)} Claim +${q.reward} XP</button>`
        : `<span class="bio-quest-reward">+${q.reward} XP</span>`;
    return `<div class="bio-quest ${q.done ? 'is-done' : ''} ${q.claimed ? 'is-claimed' : ''}">
          <span class="bio-quest-ico" aria-hidden="true">${ico(q.icon, 17)}</span>
          <div class="bio-quest-body">
            <strong>${esc(q.title)}</strong>
            <small>${esc(q.sub)}</small>
            <div class="bio-bar bio-quest-bar"><span style="width:${width}%"></span></div>
            <small class="bio-quest-prog">${q.value}/${q.target}</small>
          </div>
          <div class="bio-quest-act">${act}</div>
        </div>`;
  }).join('')}
    </div>
  </section>`;

  // sections + units + path
  let html = '';
  let sectionNo = 0;
  for (const sec of COURSE.sections) {
    const secUnits = UNITS.filter((u) => u.section === sec.id);
    if (!secUnits.length) continue;
    sectionNo++;
    const secColor = SECTION_COLORS[sec.id] || 'green';
    html += `<div class="bio-section-head" data-color="${secColor}">
      <span class="bio-section-kicker">Section ${sectionNo}</span>
      <h2>${esc(sec.title)}</h2>
      <p>${esc(sec.sub || '')}</p>
    </div>`;
    for (const u of secUnits) {
      const unlocked = !!B.s.unlocked[u.id];
      const free = B.s.unlocked[u.id] === 'jump';
      const prog = { done: 0, total: u.lessons.length };
      for (const l of u.lessons) if (isDone(l.id)) prog.done++;
      const allDone = prog.done >= prog.total;
      const cp = checkpointState(u.id);
      const entries = [];
      u.lessons.forEach((l, i) => {
        const lDone = isDone(l.id);
        const lUnlocked = unlocked && (free || i === 0 || lDone || isDone(u.lessons[i - 1].id));
        const isCurrent = !!(target && target.type === 'lesson' && target.lessonId === l.id);
        entries.push({ kind: 'lesson', meta: l, index: i, done: lDone, unlocked: lUnlocked, current: isCurrent });
      });
      entries.push({ kind: 'checkpoint', done: cp.passed, unlocked: cp.unlocked, ready: cp.unlocked && !cp.passed, current: !!(target && target.type === 'checkpoint' && target.unitId === u.id), cp });
      let nodes = '';
      entries.forEach((e, i) => {
        const x = NODE_X[i % NODE_X.length];
        const xn = NODE_X[(i + 1) % NODE_X.length];
        let btn = '', label = '', cls = '', bubble = '';
        if (e.kind === 'lesson') {
          cls = e.done ? 'is-done' : !e.unlocked ? 'is-locked' : e.current ? 'is-current' : 'is-open';
          const nodeIco = e.done ? ico('star', 32) : ico('play', 28);
          if (e.current && e.unlocked) bubble = '<span class="bio-start-bubble">START</span>';
          btn = `<button type="button" class="bio-node-btn" data-bio-action="open-lesson" data-unit="${u.id}" data-lesson="${esc(e.meta.id)}" aria-label="${esc(e.meta.title)}${e.done ? ' (completed)' : !e.unlocked ? ' (opens anyway)' : ''}" title="${e.unlocked ? '' : 'Not unlocked yet — opens anyway'}">${nodeIco}</button>`;
          label = `<span class="bio-node-label">${esc(e.meta.title)}</span>`;
        } else {
          cls = e.done ? 'is-cp is-done' : e.ready ? 'is-cp is-current' : 'is-cp is-locked';
          if (e.ready) bubble = '<span class="bio-start-bubble bio-checkpoint-bubble">CHECKPOINT</span>';
          const nodeIco = e.done ? ico('trophy', 30) : ico('flag', 28);
          btn = `<button type="button" class="bio-node-btn" data-bio-action="open-checkpoint" data-unit="${u.id}" aria-label="Unit ${u.num} checkpoint${e.done ? ' (passed)' : e.ready ? ' (ready)' : ' (opens anyway)'}" title="${e.ready ? '' : 'Not ready yet — opens anyway'}">${nodeIco}</button>`;
          label = `<span class="bio-node-label bio-node-cplabel">${e.done ? 'Checkpoint ✓' : 'Unit checkpoint'}</span>`;
        }
        const hasNext = i < entries.length - 1;
        const link = hasNext ? `<svg class="bio-link ${e.done ? 'is-done' : ''}" viewBox="0 0 160 126" width="160" height="126" aria-hidden="true"><path d="M ${80 + x} 0 C ${80 + x} 58, ${80 + xn} 68, ${80 + xn} 126" fill="none" stroke-width="6" stroke-linecap="round" stroke-dasharray="0.1 13"/></svg>` : '';
        nodes += `<li class="bio-node ${cls}" style="--x:${x}px">${link}<div class="bio-node-holder">${bubble}${btn}</div>${label}</li>`;
      });
      const lockedStrip = !unlocked
        ? `<div class="bio-unit-lockstrip"><span>🗺️ Later unit — you can open any lesson or checkpoint anyway.</span><button type="button" class="bio-linkbtn" data-bio-action="jump-unit" data-unit="${u.id}">Jump ahead</button></div>`
        : '';
      html += `<section class="bio-unit ${unlocked ? '' : 'is-locked'}" data-unit="${u.id}" data-color="${u.color}">
        <header class="bio-unit-head">
          <div class="bio-unit-badge">${u.icon}</div>
          <div class="bio-unit-text">
            <span class="bio-eyebrow">Unit ${u.num}${free ? ' · jumped ahead' : ''}</span>
            <h3>${esc(u.title)}</h3>
            <p>${esc(u.blurb)}</p>
            <div class="bio-unit-prog"><div class="bio-bar"><span style="width:${pct(prog.done, prog.total)}%"></span></div><span class="bio-unit-count">${prog.done}/${prog.total}</span></div>
          </div>
          <button type="button" class="bio-btn bio-btn-guide" data-bio-action="open-guidebook" data-unit="${u.id}" title="Read all notes in this unit">${ico('book', 15)} Guidebook</button>
        </header>
        ${lockedStrip}
        <ol class="bio-path" aria-label="${esc(u.title)} lessons">${nodes}</ol>
      </section>`;
    }
  }

  const topbar = `<header class="bio-topbar">
    <button type="button" class="bio-icon-btn bio-close" data-bio-action="close-course" aria-label="Close course" title="Close course">${ico('x', 17)}</button>
    <div class="bio-brand"><span class="bio-brand-ico">🧬</span><div class="bio-brand-text"><strong>USABO Biology</strong><span>${COURSE.stats.lessons} lessons · exam ${esc(examLabel())}</span></div></div>
    <button type="button" class="bio-topbtn" data-bio-action="open-practice" title="Practice hub">${ico('target', 16)}<span>Practice</span></button>
    <div class="bio-chips">
      <span class="bio-chip-stat bio-chip-streak" title="Day streak">${ico('flame', 15)} ${streak}</span>
      <span class="bio-chip-stat bio-chip-xp" title="Course XP">${ico('bolt', 15)} ${fmtNum(s.xp)}</span>
      <button type="button" class="bio-icon-btn bio-sound" data-bio-action="toggle-sound" aria-label="${s.sound ? 'Turn sound off' : 'Turn sound on'}" title="${s.sound ? 'Sound on' : 'Sound off'}">${s.sound ? ico('speaker', 18) : ico('mute', 18)}</button>
    </div>
  </header>`;

  const foot = `<footer class="bio-foot">
    <div class="bio-foot-card">
      <p><strong>Notes from BiOGuide.</strong> Lesson notes are adapted from <a href="https://bioguide.world/" target="_blank" rel="noopener">BiOGuide</a> (bioguide.world) under the <a href="${esc(COURSE.attribution.licenseUrl)}" target="_blank" rel="noopener">${esc(COURSE.attribution.license)}</a> licence. Practice questions, course structure and interface are original to Meadow. Free and non-commercial.</p>
      <p class="bio-foot-stats">${COURSE.stats.lessons} lessons · ${COURSE.stats.units} units · ${fmtNum(COURSE.stats.questions)} questions · ${fmtNum(COURSE.stats.words)} words of notes</p>
      <div class="bio-foot-row">
        <button type="button" class="bio-linkbtn ${B.resetArm ? 'is-danger' : ''}" data-bio-action="reset-progress">${B.resetArm ? 'Tap again to erase all course progress' : 'Reset course progress'}</button>
        <span class="bio-foot-note">Progress saves on this device and syncs with your planner.</span>
      </div>
    </div>
  </footer>`;

  B.root.innerHTML = `<div class="bio-overlay bio-path-overlay ${enter ? 'bio-enter' : ''}" data-bio-screen="path">${topbar}<div class="bio-shell">${hero}${quick}${questCard}${html}${foot}</div></div>`;
  const ov = B.root.querySelector('.bio-overlay');
  if (ov) {
    const y = Math.max(0, Number(B.pathScroll) || 0);
    ov.scrollTop = y;
    ov.addEventListener('scroll', () => { B.pathScroll = ov.scrollTop; }, { passive: true });
  }
}

/* ============================ INTRO ============================ */
export async function openIntro(unitId, lessonId) {
  const meta = unitMeta(unitId);
  if (!meta) return;
  const idx = meta.lessons.findIndex((l) => l.id === lessonId);
  if (idx < 0) return;
  const unit = await loadUnit(unitId);
  const lesson = unit.lessons.find((l) => l.id === lessonId);
  const lmeta = meta.lessons[idx];
  const st = ls(lessonId);
  const done = !!(st && st.done);
  const unlocked = isLessonUnlocked(unitId, idx);
  const enter = enterScreen('intro:' + lessonId);
  const cards = learnCards(lesson);
  const chalN = (lesson.challenge || []).length;
  const totalQ = lesson.questions.length + chalN;
  const act = B.s.active && B.s.active.lessonId === lessonId && (!B.s.active.unitId || B.s.active.unitId === unitId) ? B.s.active : null;
  const typeCounts = {};
  for (const q of lesson.questions) typeCounts[q.t] = (typeCounts[q.t] || 0) + 1;
  const mixChips = Object.entries(typeCounts).map(([t, n]) => `<span class="bio-mix-chip">${esc(QUESTION_TYPES[t] || t)} <b>×${n}</b></span>`).join('')
    + (chalN ? `<span class="bio-mix-chip bio-mix-chal">Challenge <b>×${chalN}</b></span>` : '');
  const secChips = (lesson.notes || []).map((s) => `<span class="bio-sec-chip">${esc(s.title)}</span>`).join('');
  const newTypeN = ['tf', 'multi', 'order', 'num'].reduce((n, t) => n + (typeCounts[t] || 0), 0);
  B.intro = { unitId, lessonId };
  B.session = null;
  B.guide = null;
  B.notes = null;
  B.screen = 'intro';
  B.confirm = null;
  const html = `<div class="bio-overlay bio-intro-overlay ${enter ? 'bio-enter' : ''}" data-bio-screen="intro" data-color="${meta.color}">
    <div class="bio-intro">
      <header class="bio-intro-top">
        <button type="button" class="bio-icon-btn" data-bio-action="intro-back" aria-label="Back to path" title="Back to path">${ico('back', 17)}</button>
        <span class="bio-eyebrow">Unit ${meta.num} · ${esc(meta.title)}</span>
      </header>
      <div class="bio-intro-card">
        <div class="bio-intro-ico">${meta.icon}</div>
        <h1>${esc(lesson.title)}</h1>
        <p class="bio-intro-desc">${esc(lesson.desc || '')}</p>
        <div class="bio-intro-meta">
          <span>${ico('pencil', 14)} ${totalQ} questions</span>${cards.length ? `<span>${ico('book', 14)} ${cards.length} learn card${cards.length === 1 ? '' : 's'}</span>` : ''}<span>${ico('clock', 14)} ${lmeta.minutes} min</span><span>${ico('book', 14)} ${fmtNum(lmeta.words)} words</span><span class="bio-pill">${esc(lesson.level || 'Intermediate')}</span>
        </div>
        <div class="bio-intro-plan">
          <div class="bio-intro-planrow"><span class="bio-intro-plank">You will practise</span><div class="bio-mixchips">${mixChips}</div></div>
          <div class="bio-intro-planrow"><span class="bio-intro-plank">In the guidebook</span><div class="bio-mixchips">${secChips}</div></div>
        </div>
        ${newTypeN ? `<div class="bio-intro-tip">${ico('bulb', 14)} This lesson includes true/false, select-all, ordering or calculation questions. Stuck? Tap <strong>Hint</strong> or press H — it removes one wrong option or gives you a clue.</div>` : ''}
        ${done ? `<div class="bio-intro-done">✓ Completed${st.times > 1 ? ` · ${st.times} times` : ''} · best ${st.best || 0}/${totalQ} on the first try</div>` : ''}
        ${act ? `<div class="bio-intro-resume">${ico('play', 13)} Lesson in progress · ${act.hearts} heart${act.hearts === 1 ? '' : 's'} left · progress saved</div>` : ''}
        ${!unlocked ? `<div class="bio-intro-ahead">${ico('flag', 14)} This lesson comes later in your course plan, but you can start it now anyway.</div>` : ''}
        <div class="bio-intro-btns">
          <button type="button" class="bio-btn bio-btn-primary bio-btn-wide bio-btn-lg" data-bio-action="intro-start">${act ? 'Resume lesson' : done ? 'Practice again' : unlocked ? 'Start lesson' : 'Start lesson anyway'}</button>
          ${act ? `<button type="button" class="bio-btn bio-btn-soft bio-btn-wide" data-bio-action="intro-restart">Start over from the notes</button>` : ''}
          <button type="button" class="bio-btn bio-btn-soft bio-btn-wide" data-bio-action="intro-notes">${ico('book', 16)} Read the guidebook first</button>
        </div>
        <p class="bio-intro-foot">${act ? 'Your answers, hearts and place are saved. Resume anytime.' : done ? 'Replays earn 5 XP plus combo and perfect-lesson bonuses.' : 'Earn 10 XP plus combo and perfect-lesson bonuses. First time through also earns +15 planner XP.'} Every wrong answer comes back before the Challenge and goes into your review queue.</p>
        <p class="bio-intro-keys">Keys: 1–4 or A–D pick · T / F true or false · 1–4 toggle in select-all · H hint · Enter check or continue · Esc leave</p>
      </div>
    </div>
  </div>`;
  B.root.innerHTML = html;
  const ov = B.root.querySelector('.bio-overlay');
  if (ov) ov.scrollTop = 0;
}

/* ============================ GUIDEBOOK HUB ============================ */
export async function renderGuidebook(unitId) {
  const meta = unitMeta(unitId);
  if (!meta) { renderPath(); return; }
  const unit = await loadUnit(unitId);
  B.guide = { unitId };
  B.session = null;
  B.intro = null;
  B.notes = null;
  B.screen = 'guidebook';
  B.confirm = null;
  const enter = enterScreen('guidebook:' + unitId);
  const rows = unit.lessons.map((l, i) => {
    const lmeta = meta.lessons[i];
    const done = isDone(l.id);
    return `<article class="bio-gb-row ${done ? 'is-done' : ''}">
      <div class="bio-gb-num">${done ? ico('check', 16) : i + 1}</div>
      <div class="bio-gb-text"><strong>${esc(l.title)}</strong><span>${fmtNum(lmeta.words)} words · ${lmeta.minutes} min read · ${lmeta.q} questions</span></div>
      <div class="bio-gb-btns">
        <button type="button" class="bio-btn bio-btn-soft bio-btn-sm" data-bio-action="gb-notes" data-lesson="${esc(l.id)}">${ico('book', 14)} Notes</button>
        <button type="button" class="bio-btn bio-btn-primary bio-btn-sm" data-bio-action="gb-practice" data-lesson="${esc(l.id)}">${done ? 'Practice' : 'Start'}</button>
      </div>
    </article>`;
  }).join('');
  const html = `<div class="bio-overlay bio-gb-overlay ${enter ? 'bio-enter' : ''}" data-bio-screen="guidebook" data-color="${meta.color}">
    <header class="bio-gb-top">
      <button type="button" class="bio-icon-btn" data-bio-action="guide-back" aria-label="Back to path" title="Back to path">${ico('back', 17)}</button>
      <span class="bio-eyebrow">Unit ${meta.num} guidebook</span>
    </header>
    <div class="bio-gb-shell">
      <div class="bio-gb-head">
        <div class="bio-unit-badge">${meta.icon}</div>
        <div><span class="bio-eyebrow">Unit ${meta.num}</span><h1>${esc(meta.title)}</h1><p>${esc(meta.blurb)}</p></div>
      </div>
      <p class="bio-gb-note">Every lesson's full notes, straight from BiOGuide. Read first, then practice.</p>
      <div class="bio-gb-list">${rows}</div>
      <footer class="bio-gb-foot">
        <div class="bio-attr"><strong>Source &amp; licence.</strong> Notes adapted from <a href="https://bioguide.world/" target="_blank" rel="noopener">BiOGuide</a> under <a href="${esc(COURSE.attribution.licenseUrl)}" target="_blank" rel="noopener">${esc(COURSE.attribution.license)}</a>.</div>
        <button type="button" class="bio-btn bio-btn-soft" data-bio-action="guide-back">Back to path</button>
      </footer>
    </div>
  </div>`;
  B.root.innerHTML = html;
  const ov = B.root.querySelector('.bio-overlay');
  if (ov) ov.scrollTop = 0;
}

/* ============================ ACTIONS ============================ */
function continueNext() {
  const a = activeLesson();
  if (a) return openIntro(a.unitId, a.snap.lessonId);
  const t = nextTarget();
  if (!t) { startReview(); return; }
  if (t.type === 'checkpoint') return startCheckpoint(t.unit.id);
  return openIntro(t.unit.id, t.lesson.id);
}

function openLessonAction(d) {
  const info = lessonInfo(d.lesson);
  if (!info) return;
  return openIntro(info.unit.id, d.lesson);
}

function openCheckpointAction(unitId) {
  return startCheckpoint(unitId);
}

function jumpUnit(unitId) {
  const meta = unitMeta(unitId);
  if (!meta || B.s.unlocked[unitId]) return;
  B.s.unlocked[unitId] = 'jump';
  save();
  sfx('select');
  toast(`Unit ${meta.num} unlocked — you can jump straight in.`);
  renderPath();
}

function resetProgress() {
  if (!B.resetArm) {
    B.resetArm = true;
    const btn = B.root.querySelector('[data-bio-action="reset-progress"]');
    if (btn) { btn.textContent = 'Tap again to erase all course progress'; btn.classList.add('is-danger'); }
    toast('Tap again to erase all course progress: XP, streak and review history.');
    return;
  }
  const state = B.hooks.getState();
  state.bioCourse = blankBio();
  B.s = ensureBio(state);
  B.s.active = null;
  B.s.activeAt = Date.now();
  B.resetArm = false;
  save();
  toast('Course progress reset. A fresh start!');
  renderPath();
}

function claimQuestAction(d) {
  const xp = claimQuest(d.quest);
  if (!xp) return;
  sfx('quest');
  save();
  toast(`Daily quest complete! +${xp} XP`);
  renderPath();
}

function closeCourse() {
  if (B.session && !B.session.result) { B.confirm = 'leave'; renderPlayer(); return; }
  hardClose();
}

function hardClose() {
  stopMockTimer();
  B.open = false;
  B.session = null;
  B.notes = null;
  B.intro = null;
  B.guide = null;
  B.confirm = null;
  B.resetArm = false;
  B.screen = 'path';
  B.enterKey = null;
  document.body.classList.remove('bio-open');
  if (B.root) B.root.innerHTML = '';
  try { if (B.focusBefore && typeof B.focusBefore.focus === 'function') B.focusBefore.focus({ preventScroll: true }); } catch (e) { /* ok */ }
  try { if (B.hooks && B.hooks.onClose) B.hooks.onClose(); } catch (e) { /* ok */ }
}

function openPractice() {
  B.screen = 'practice';
  B.session = null;
  B.confirm = null;
  return renderPractice();
}

const actions = {
  'close-course': closeCourse,
  escape: () => {
    if (B.screen === 'player' && B.session) { escapePlayer(); return; }
    if (B.screen === 'notes') { notesActions['notes-back'](); return; }
    if (B.screen === 'intro' || B.screen === 'guidebook' || B.screen === 'practice') { renderPath(); return; }
    hardClose();
  },
  'toggle-sound': () => {
    B.s.sound = !B.s.sound;
    save();
    if (B.s.sound) { unlockAudio(); sfx('select'); }
    const btn = B.root.querySelector('[data-bio-action="toggle-sound"]');
    if (btn) {
      btn.innerHTML = B.s.sound ? ico('speaker', 18) : ico('mute', 18);
      btn.setAttribute('aria-label', B.s.sound ? 'Turn sound off' : 'Turn sound on');
      btn.title = B.s.sound ? 'Sound on' : 'Sound off';
    }
    if (B.screen !== 'path') toast(B.s.sound ? 'Sound on' : 'Sound off');
  },
  'continue-next': continueNext,
  'start-review': () => startReview(),
  'jump-unit': (d) => jumpUnit(d.unit),
  'open-lesson': openLessonAction,
  'open-checkpoint': (d) => openCheckpointAction(d.unit),
  'open-guidebook': (d) => renderGuidebook(d.unit),
  'claim-quest': claimQuestAction,
  'intro-back': () => renderPath(),
  'intro-start': () => {
    const i = B.intro;
    if (!i) return;
    unlockAudio();
    return startLesson(i.unitId, i.lessonId);
  },
  'intro-restart': () => {
    const i = B.intro;
    if (!i) return;
    unlockAudio();
    setActive(null);
    save();
    return startLesson(i.unitId, i.lessonId, { fresh: true });
  },
  'intro-notes': () => {
    const i = B.intro;
    if (!i) return;
    return B.go.notes(i.unitId, i.lessonId, () => openIntro(i.unitId, i.lessonId));
  },
  'guide-back': () => renderPath(),
  'gb-notes': (d) => {
    const g = B.guide;
    if (!g) return;
    return B.go.notes(g.unitId, d.lesson, () => renderGuidebook(g.unitId));
  },
  'gb-practice': (d) => {
    const g = B.guide;
    if (!g) return;
    return openLessonAction({ lesson: d.lesson });
  },
  'reset-progress': resetProgress,
};
Object.assign(actions, playerActions, notesActions, practiceActions);

function onRootClick(e) {
  if (!B.open) return;
  const el = e.target.closest && e.target.closest('[data-bio-action]');
  if (!el || !B.root.contains(el)) return;
  const act = el.dataset.bioAction;
  const fn = actions[act];
  if (!fn) return;
  e.preventDefault();
  try {
    const res = fn(el.dataset, el, e);
    if (res && typeof res.catch === 'function') {
      res.catch((err) => { console.error('Bio course error:', act, err); toast('Something went wrong there. Please try again.'); });
    }
  } catch (err) {
    console.error('Bio course error:', act, err);
    toast('Something went wrong there. Please try again.');
  }
}

let notesSaveTimer = 0;
const NUM_RE = /^[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?$/i;
function onRootInput(e) {
  const el = e.target;
  if (!el || !el.classList) return;
  const s = B.session;
  if (!s || !s.kind) return;
  if (el.classList.contains('bio-num-input')) {
    s.numVal = String(el.value || '').slice(0, 40);
    const btn = B.root.querySelector('[data-bio-action="check"]');
    if (btn) {
      const raw = String(el.value || '').trim().replace(/[−–]/g, '-').replace(/,/g, '');
      btn.disabled = !NUM_RE.test(raw);
    }
    clearTimeout(notesSaveTimer);
    notesSaveTimer = setTimeout(() => { if (B.session === s) { try { syncActiveSave(); } catch (err) { /* ok */ } } }, 250);
    return;
  }
  if (!el.classList.contains('bio-exam-notes')) return;
  if (!s.kind) return;
  const val = String(el.value || '').slice(0, 4000);
  s.examNotes = val;
  const q = s.queue && s.queue[s.idx];
  if (q && q.t === 'exam') {
    if (!s.examDrafts) s.examDrafts = {};
    s.examDrafts[q.k || q.id] = val;
  }
  clearTimeout(notesSaveTimer);
  notesSaveTimer = setTimeout(() => { if (B.session === s) { try { syncActiveSave(); } catch (err) { /* ok */ } } }, 250);
}

function onKeyDown(e) {
  if (!B.open) return;
  const t = e.target;
  const inField = t && t.closest && t.closest('input, textarea, select, [contenteditable="true"]');
  if (e.key === 'Escape') {
    if (inField) return;
    e.preventDefault();
    e.stopPropagation();
    actions.escape();
    return;
  }
  const s = B.session;
  if (inField) {
    if (e.key === 'Enter' && s && B.screen === 'player' && !s.result && t.classList && t.classList.contains('bio-num-input')) {
      e.preventDefault();
      actions.check();
    }
    return;
  }
  e.stopPropagation();
  if (e.key === 'Escape') return;
  if (B.screen !== 'player' || !s) return;
  if (s.result) {
    if (e.key === 'Enter') {
      e.preventDefault();
      const btn = B.root.querySelector('.bio-result-btns .bio-btn-primary');
      if (btn) btn.click();
    }
    return;
  }
  if (B.confirm === 'leave') {
    if (e.key === 'Enter') { e.preventDefault(); actions['confirm-stay'](); }
    return;
  }
  const q = s.queue[s.idx];
  if (!q) return;
  if (q.t === 'learn') {
    if (e.key === 'Enter' || e.key === 'ArrowRight') { e.preventDefault(); actions['learn-next'](); }
    return;
  }
  const key = String(e.key || '').toLowerCase();
  const typeable = q.t === 'cloze' || q.t === 'def' || q.t === 'table' || q.t === 'mcq';
  const optIdx = /^[1-4]$/.test(key) ? Number(key) - 1 : key.length === 1 && key >= 'a' && key <= 'd' ? key.charCodeAt(0) - 97 : -1;
  if (key === 'h' && !s.checked && !s.examMode) {
    const btn = B.root.querySelector('[data-bio-action="hint"]');
    if (btn) { e.preventDefault(); actions.hint(); return; }
  }
  if (typeable && optIdx >= 0 && !s.checked && Array.isArray(q.options) && optIdx < q.options.length) {
    e.preventDefault();
    actions.pick({ i: optIdx });
    return;
  }
  if (q.t === 'tf' && !s.checked && (key === 't' || key === 'f' || key === '1' || key === '2')) {
    e.preventDefault();
    actions.pick({ i: key === 't' || key === '1' ? 0 : 1 });
    return;
  }
  if (q.t === 'multi' && !s.checked && /^[1-4]$/.test(key) && Array.isArray(q.options) && Number(key) - 1 < q.options.length) {
    e.preventDefault();
    actions['multi-pick']({ i: Number(key) - 1 });
    return;
  }
  if (e.key === 'Enter') {
    e.preventDefault();
    if (q.t === 'exam' && !s.checked) {
      if (!s.shown) actions['exam-reveal']();
      return;
    }
    if (s.checked) actions.continue();
    else if (q.t !== 'match' && q.t !== 'learn' && q.t !== 'exam') actions.check();
  }
}

/* ============================ LIFECYCLE ============================ */
export function openBioCourse(hooks, target = null) {
  if (!B.open) {
    const root = document.getElementById('bio-course-root');
    if (!root) { console.warn('bio-course-root is missing from index.html'); return; }
    B.hooks = hooks;
    B.root = root;
    const state = hooks.getState();
    B.s = ensureBio(state);
    B.open = true;
    B.pathScroll = 0;
    B.focusBefore = document.activeElement;
    document.body.classList.add('bio-open');
    if (!B.listening) {
      root.addEventListener('click', onRootClick);
      root.addEventListener('input', onRootInput);
      document.addEventListener('keydown', onKeyDown, true);
      B.listening = true;
    }
    B.go = {
      path: renderPath,
      intro: (unitId, lessonId) => openIntro(unitId, lessonId),
      notes: (unitId, lessonId, back) => openNotes(unitId, lessonId, back || (() => { B.notes = null; if (B.guide) renderGuidebook(B.guide.unitId); else renderPath(); })),
    };
    renderPath();
  } else {
    if (hooks) B.hooks = hooks;
    const state = B.hooks && B.hooks.getState ? B.hooks.getState() : null;
    if (state) B.s = ensureBio(state);
  }
  return routeBio(target);
}

/** Rebind the open course to the latest synced planner state. */
export function syncBioState() {
  if (!B.open || !B.hooks || !B.hooks.getState) return;
  const state = B.hooks.getState();
  if (!state) return;
  B.s = ensureBio(state);
  if (B.session) return;
  if (B.screen === 'path') renderPath();
  else if (B.screen === 'intro' && B.intro) openIntro(B.intro.unitId, B.intro.lessonId);
  else if (B.screen === 'guidebook' && B.guide) renderGuidebook(B.guide.unitId);
  else if (B.screen === 'practice') renderPractice();
}

/** Open a screen inside the course for Jarvis: path, continue, intro, lesson, review,
 *  checkpoint, guidebook, notes, practice hub, mock exam, daily mix, weak spots or a drill.
 *  Unknown targets fall back to the path. */
export async function routeBio(target) {
  if (!B.open || !target) return;
  const t = typeof target === 'string' ? { screen: target } : target;
  const screen = t.screen || 'path';
  if (screen === 'path') { renderPath(); return; }
  if (screen === 'continue') {
    const a = activeLesson();
    if (a) return openIntro(a.unitId, a.snap.lessonId);
    const next = nextTarget();
    if (!next) { renderPath(); return; }
    if (next.type === 'checkpoint') return startCheckpoint(next.unit.id);
    return openIntro(next.unit.id, next.lesson.id);
  }
  if (screen === 'checkpoint' && t.unitId) return startCheckpoint(t.unitId);
  if (screen === 'review') return startReview();
  if (screen === 'practice') return openPractice();
  if (screen === 'mock') return startMockExam();
  if (screen === 'mix') return startPractice('mix');
  if (screen === 'weak') return startPractice('weak');
  if (screen === 'drill') return startDrill(t.section || t.sectionId || t.id || 'all');
  if (screen === 'guidebook' && t.unitId) return renderGuidebook(t.unitId);
  if (screen === 'intro' && t.unitId && t.lessonId) return openIntro(t.unitId, t.lessonId);
  if (screen === 'lesson' && t.unitId && t.lessonId) return startLesson(t.unitId, t.lessonId);
  if (screen === 'notes' && t.unitId && t.lessonId) return openNotes(t.unitId, t.lessonId, () => openIntro(t.unitId, t.lessonId));
  renderPath();
}

export function closeBioCourse() {
  if (B.open) hardClose();
}

export { renderPlayer };
