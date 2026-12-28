// Practice hub for the USABO Biology course: mastery overview, daily mix, weak spots,
// review, mock exam and rapid drills.
import {
  B, COURSE, UNITS, SECTION_COLORS, esc, fmtNum, dueCount, mistakeCount, weakCount,
  lessonInfo, questionSectionId, loadDrills, streakDisplay, daysToExam, examLabel,
} from './runtime.js';
import { startPractice, startDrill, startMockExam, startReview } from './player.js';
import { sfx } from './sound.js';
import { ico } from './icons.js';

function sectionMastery() {
  const totals = new Map();
  for (const sec of COURSE.sections) totals.set(sec.id, 0);
  for (const u of UNITS) {
    let t = 0;
    for (const l of u.lessons) t += Number(l.q) || 0;
    totals.set(u.section, (totals.get(u.section) || 0) + t);
  }
  const got = new Map();
  for (const sec of COURSE.sections) got.set(sec.id, { seen: 0, mastered: 0 });
  for (const [id, m] of Object.entries(B.s.mastery || {})) {
    let sid = null;
    if (String(id).startsWith('drill-')) sid = questionSectionId({ id }) || null;
    else {
      const info = lessonInfo(String(id).split('#')[0]);
      sid = info ? info.unit.section : null;
    }
    if (!sid || !got.has(sid)) continue;
    const box = Number(m && m.box) || 0;
    const rec = got.get(sid);
    if (box >= 1) rec.seen++;
    if (box >= 3) rec.mastered++;
  }
  return COURSE.sections.map((sec) => {
    const total = totals.get(sec.id) || 0;
    const rec = got.get(sec.id) || { seen: 0, mastered: 0 };
    const cap = Math.max(total, rec.mastered, 1);
    return {
      id: sec.id, title: sec.title, color: SECTION_COLORS[sec.id] || 'green',
      total, seen: rec.seen, mastered: rec.mastered,
      masteredPct: Math.min(100, Math.round((rec.mastered / cap) * 100)),
      seenPct: Math.min(100, Math.round((rec.seen / cap) * 100)),
    };
  });
}

export async function renderPractice() {
  B.session = null;
  B.confirm = null;
  B.intro = null;
  B.guide = null;
  B.notes = null;
  B.resetArm = false;
  B.screen = 'practice';
  let drills = [];
  try { drills = await loadDrills(); } catch (e) { drills = []; }
  if (!B.open || B.screen !== 'practice') return;

  const s = B.s;
  const answered = Math.max(0, Number(s.stats && s.stats.answered) || 0);
  const correct = Math.max(0, Number(s.stats && s.stats.correct) || 0);
  const accuracy = answered ? Math.round((correct / answered) * 100) : 0;
  const masteredTotal = Object.values(s.mastery || {}).filter((m) => (Number(m && m.box) || 0) >= 3).length;
  const weakN = weakCount();
  const due = dueCount();
  const mistakes = mistakeCount();
  const sections = sectionMastery();
  const streak = streakDisplay();
  const days = daysToExam();

  const modes = [
    {
      id: 'mix', color: 'green', icon: 'sparkle', title: 'Daily mix', sub: 'Up to 10 questions: reviews due, weak spots and fresh questions from your next lesson.',
      meta: '~5 min · no hearts', label: 'Start daily mix', action: 'practice-mix', disabled: false,
    },
    {
      id: 'weak', color: 'orange', icon: 'target', title: 'Weak spots', sub: 'Questions you missed or have not locked in yet. Fix them before they pile up.',
      meta: weakN ? `${weakN} question${weakN === 1 ? '' : 's'} to work on` : 'Nothing pending — great work', label: 'Fix weak spots', action: 'practice-weak', disabled: weakN === 0,
    },
    {
      id: 'mock', color: 'blue', icon: 'medal', title: 'Mock exam', sub: '25 questions from every section, 25-minute timer, answers and explanations at the end.',
      meta: '25 questions · 25 min · exam conditions', label: 'Start mock exam', action: 'practice-mock', disabled: false,
    },
    {
      id: 'review', color: 'purple', icon: 'refresh', title: 'Spaced review', sub: 'Questions due today from your spaced-repetition boxes. Correct answers push them further out.',
      meta: due ? `${due} due now${mistakes ? ` · ${mistakes} in mistake bank` : ''}` : 'Nothing due right now', label: 'Review due questions', action: 'practice-review', disabled: due === 0,
    },
  ];

  const modeCards = modes.map((m) => `<article class="bio-mode-card" data-color="${m.color}">
      <div class="bio-mode-ico" aria-hidden="true">${ico(m.icon, 22)}</div>
      <h3>${esc(m.title)}</h3>
      <p>${esc(m.sub)}</p>
      <span class="bio-mode-meta">${esc(m.meta)}</span>
      <button type="button" class="bio-btn bio-btn-primary bio-btn-wide" data-bio-action="${m.action}" ${m.disabled ? 'disabled' : ''}>${esc(m.label)}</button>
    </article>`).join('');

  const masteryRows = sections.map((sec) => `<div class="bio-mastery-row" data-color="${sec.color}">
      <span class="bio-mastery-name"><span class="bio-dot" aria-hidden="true"></span>${esc(sec.title)}</span>
      <div class="bio-bar bio-mastery-bar" role="img" aria-label="${sec.mastered} of ${sec.total} mastered, ${sec.seen} practised"><span class="bio-bar-seen" style="width:${sec.seenPct}%"></span><span class="bio-bar-mastered" style="width:${sec.masteredPct}%"></span></div>
      <span class="bio-mastery-count">${sec.mastered}<small>/${sec.total || '–'}</small></span>
    </div>`).join('');

  const drillCards = (drills || []).map((d) => `<article class="bio-drill-card" data-color="${d.color || 'green'}">
      <div class="bio-drill-head"><span class="bio-drill-ico" aria-hidden="true">${ico('bolt', 16)}</span><h3>${esc(d.title)}</h3></div>
      <p>6 questions · mixed formats</p>
      <button type="button" class="bio-btn bio-btn-soft bio-btn-sm" data-bio-action="start-drill" data-section="${esc(d.id)}">Start drill ${ico('next', 13)}</button>
    </article>`).join('');

  const topbar = `<header class="bio-topbar">
    <button type="button" class="bio-icon-btn" data-bio-action="practice-back" aria-label="Back to path" title="Back to path">${ico('back', 17)}</button>
    <div class="bio-brand"><span class="bio-brand-ico">${ico('target', 20)}</span><div class="bio-brand-text"><strong>Practice hub</strong><span>USABO Biology · exam ${esc(examLabel())}</span></div></div>
    <div class="bio-chips">
      <span class="bio-chip-stat bio-chip-streak" title="Day streak">${ico('flame', 15)} ${streak}</span>
      <span class="bio-chip-stat bio-chip-xp" title="Course XP">${ico('bolt', 15)} ${fmtNum(s.xp)}</span>
    </div>
  </header>`;

  const html = `<div class="bio-overlay bio-practice-overlay" data-bio-screen="practice">
    ${topbar}
    <div class="bio-shell bio-practice-shell">
      <section class="bio-practice-hero" data-color="green">
        <div class="bio-practice-hero-text">
          <span class="bio-eyebrow">Practice hub</span>
          <h1>Train what matters.</h1>
          <p>No hearts, no pressure. Every question you answer here feeds your review schedule, so the exam feels familiar before you sit it.</p>
        </div>
        <div class="bio-practice-stats">
          <div class="bio-pstat"><strong>${fmtNum(answered)}</strong><span>answered</span></div>
          <div class="bio-pstat"><strong>${answered ? accuracy + '%' : '–'}</strong><span>accuracy</span></div>
          <div class="bio-pstat"><strong>${fmtNum(masteredTotal)}</strong><span>locked in</span></div>
          <div class="bio-pstat"><strong>${weakN}</strong><span>weak spots</span></div>
        </div>
      </section>

      <section class="bio-modes" aria-label="Practice modes">${modeCards}</section>

      <section class="bio-mastery" aria-label="Mastery by section">
        <div class="bio-panel-head">
          <div><span class="bio-eyebrow">Your progress</span><h2>Mastery by section</h2></div>
          <div class="bio-mastery-legend"><span><i class="bio-dot muted"></i>practised</span><span><i class="bio-dot"></i>mastered</span></div>
        </div>
        <div class="bio-mastery-list">${masteryRows}</div>
        <p class="bio-mastery-note">A question counts as mastered after three correct answers in a row. It drops back to weak when you miss it.</p>
      </section>

      <section class="bio-drills" aria-label="Rapid drills">
        <div class="bio-panel-head">
          <div><span class="bio-eyebrow">Rapid drills</span><h2>Six questions, one topic</h2></div>
          <button type="button" class="bio-btn bio-btn-soft bio-btn-sm" data-bio-action="start-drill" data-section="all">${ico('sparkle', 14)} Mixed rapid drill</button>
        </div>
        <p class="bio-drills-sub">New formats: select-all, put-in-order, true or false and calculation questions. Every question has an explanation.</p>
        <div class="bio-drill-grid">${drillCards || '<p class="bio-muted">Drills are not available right now.</p>'}</div>
      </section>

      <footer class="bio-foot">
        <div class="bio-foot-card">
          <p><strong>Practice is free.</strong> Drills, daily mix, weak spots, review and mock exams never cost hearts. Each answer still earns XP and feeds your spaced review.</p>
          <p class="bio-foot-stats">${COURSE.stats.lessons} lessons · ${COURSE.stats.units} units · ${fmtNum(COURSE.stats.questions)} questions${days > 0 ? ` · ${days} day${days === 1 ? '' : 's'} to the exam` : ''}</p>
        </div>
      </footer>
    </div>
  </div>`;
  B.root.innerHTML = html;
  const ov = B.root.querySelector('.bio-overlay');
  if (ov) ov.scrollTop = 0;
}

export const practiceActions = {
  'open-practice': () => { sfx('tap'); return renderPractice(); },
  'practice-back': () => renderPath(),
  'practice-mix': () => { sfx('tap'); return startPractice('mix'); },
  'practice-weak': () => { sfx('tap'); return startPractice('weak'); },
  'practice-mock': () => { sfx('tap'); return startMockExam(); },
  'practice-review': () => { sfx('tap'); return startReview(); },
  'start-drill': (d) => { sfx('tap'); return startDrill(d.section || 'all'); },
};

function renderPath() {
  if (B.go && B.go.path) B.go.path();
}
