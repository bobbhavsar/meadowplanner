// Meadow Planner — Habits & wellness, Gym and Study views.
import {
  icon, esc, todayKey, weekKeys, parseDateKey, addDays, dateKey, startOfWeek, fmtDate, relativeDay, timeLabel,
  pct, fmtNum, fmtMoney, round, kgToDisplay, weightText, kgToDisplay as k2d, weekWorkouts, workoutVolume,
  workoutSetCount, formatExercise, personalRecords, lastNWeeksWorkouts, weekStudyMinutes, buildWeekBarData,
  dueFlashcards, STUDY_SUBJECTS, HABIT_COLORS, WORKOUT_TYPES, CATEGORY_META, habitDone, habitStreak, habitWeekCount,
  computeStreak
} from './core.js';
import { pageHead, emptyState, ring, catPill, widgetGate, widgetEmptyHtml } from './views-core.js';
import { SOUNDSCAPES, getSoundState } from './focus-sounds.js';

/* ============================================================
   HABITS & WELLNESS
   ============================================================ */
export function renderHabits(state, ui) {
  const wg = widgetGate(state.profile, 'habits');
  const wellnessShown = ['water', 'sleep', 'breathe'].filter((id) => wg.show(id)).length;
  const today = todayKey();
  const now = new Date();
  const keys = weekKeys(now);
  const habits = state.habits || [];
  const streak = computeStreak(state);
  const freeDays = state.freeDays || 0;
  const activeCount = Number(state.activeDayCount) || 0;
  const cycleFull = activeCount > 0 && activeCount % 7 === 0;
  const intoCycle = activeCount === 0 ? 0 : (activeCount % 7 === 0 ? 7 : activeCount % 7);
  const nextTokenIn = cycleFull ? 0 : 7 - (activeCount % 7);
  const cycleDoneCopy = 'All 7 active days complete — a day off earned.';
  const water = state.wellness?.water?.[today] || 0;
  const sleep = Number(state.wellness?.sleep?.[today] ?? 0);
  const breaths = state.wellness?.breathing?.[today] || 0;
  const waterGoal = 8;
  const waterCopy = water === 0 ? 'A glass to begin.' : water < 4 ? 'A gentle start.' : water < 8 ? `${8 - water} more to go.` : 'Beautifully hydrated.';
  const sleepCopy = sleep === 0 ? 'Not logged yet' : sleep >= 7 && sleep <= 9 ? 'Restful — just right.' : sleep < 7 ? 'A little short. Be kind to yourself.' : 'Plenty of rest.';
  const breathRunning = !!ui.breathRunning;

  const headCells = keys.map((k) => {
    const d = parseDateKey(k);
    const isToday = k === today;
    const future = k > today;
    return `<div class="hg-day ${isToday ? 'today' : ''} ${future ? 'future' : ''}"><span>${fmtDate(k, { weekday: 'narrow' })}</span><strong>${d.getDate()}</strong></div>`;
  }).join('');

  const habitRows = habits.map((h) => {
    const wc = habitWeekCount(h, keys);
    const hs = habitStreak(h);
    const cells = keys.map((k) => {
      const done = habitDone(h, k);
      const future = k > today;
      return `<div class="hg-cell"><button class="hg-check ${done ? 'done' : ''} ${k === today ? 'today' : ''}" style="--hc:${h.color}" ${future ? 'disabled' : ''} data-action="toggle-habit" data-id="${esc(h.id)}" data-date="${k}" aria-label="${esc(h.name)} on ${esc(fmtDate(k, { weekday: 'long' }))}${done ? ', done' : ''}" aria-pressed="${done}">${done ? icon('check', 'ic-sm') : ''}</button></div>`;
    }).join('');
    return `<div class="hg-row">
      <div class="hg-habit">
        <span class="ritual-ico" style="--hc:${h.color}">${icon(h.icon)}</span>
        <div class="hg-habit-copy"><strong>${esc(h.name)}</strong><span>${wc}/${h.targetPerWeek} this week${hs ? ` · ${hs}-day streak` : ''}</span></div>
        <button class="icon-btn xs" data-action="edit-habit" data-id="${esc(h.id)}" aria-label="Edit ${esc(h.name)}">${icon('edit', 'ic-xs')}</button>
      </div>
      <div class="hg-week">${cells}</div>
    </div>`;
  }).join('');

  const glasses = Array.from({ length: waterGoal }, (_, i) => {
    const target = water === i + 1 ? i : i + 1;
    const targetText = target === 0 ? 'clear water log' : `set water to ${target} glass${target === 1 ? '' : 'es'}`;
    return `<button class="glass-btn ${i < water ? 'filled' : ''}" data-action="water-set" data-count="${i + 1}" aria-label="Glass ${i + 1} of ${waterGoal}: ${targetText}" title="${targetText}">${icon('droplet', 'ic-sm')}</button>`;
  }).join('');

  const orbitDots = Array.from({ length: 7 }, (_, i) => {
    const angle = ((-90 + (360 / 7) * i) * Math.PI) / 180;
    const x = (66 + Math.cos(angle) * 54).toFixed(1);
    const y = (66 + Math.sin(angle) * 54).toFixed(1);
    const on = i < intoCycle;
    const next = !on && i === intoCycle;
    return `<circle class="orbit-dot ${on ? 'on' : ''} ${next ? 'next' : ''}" cx="${x}" cy="${y}" r="4.6" />`;
  }).join('');
  const orbitLabel = `${streak ? `${streak}-day streak.` : 'A fresh start.'} ${cycleFull ? cycleDoneCopy : `${intoCycle} of 7 active days toward your next day off.`}`;
  const streakOrbit = `<div class="streak-orbit" role="img" aria-label="${esc(orbitLabel)}">
    <span class="orbit-spark" aria-hidden="true"></span>
    <svg class="orbit-svg" viewBox="0 0 132 132" aria-hidden="true">
      <circle class="orbit-path" cx="66" cy="66" r="54" />
      ${orbitDots}
    </svg>
    <div class="streak-flame">${icon('flame')}<strong>${streak}</strong><span>day streak</span></div>
  </div>`;

  return `<div class="view-wrap habits-view">
    ${pageHead('Little things, kept', 'Habits & wellness', 'Come back to yourself a little each day. Miss a day? A saved day off has your back.',
      `<button class="btn btn-primary btn-sm" data-action="add-habit">${icon('plus', 'ic-sm')} New habit</button>`, 'habits')}

    ${wg.show('streak') ? `<section class="streak-hero card">
      <div class="streak-copy">
        <span class="eyebrow">${icon('flame', 'ic-xs')} Soft streaks</span>
        <h2 class="serif">${streak > 0 ? `${streak} day${streak === 1 ? '' : 's'} of showing up.` : 'Today is a lovely place to begin.'}</h2>
        <p>A missed day does not erase your progress. Every seven active days earns one day off, saved for the days life gets full.</p>
        <div class="streak-progress">
          <div class="progress-bar w-48"><span style="width:${Math.round((intoCycle / 7) * 100)}%"></span></div>
          <span>${cycleFull ? cycleDoneCopy : `${nextTokenIn} more active ${nextTokenIn === 1 ? 'day' : 'days'} to your next day off`}</span>
        </div>
      </div>
      <div class="streak-visual">
        ${streakOrbit}
        <div class="streak-tokens"><span class="token-pill">${icon('moon', 'ic-xs')} <strong>${freeDays}</strong> day${freeDays === 1 ? '' : 's'} off saved</span><small>${freeDays > 0 ? 'Auto-used if you miss a day.' : 'Earn one every 7 active days.'}</small></div>
      </div>
    </section>` : ''}

    ${wg.show('rituals') ? `<section class="card habit-week-card">
      <div class="card-head"><div><div class="eyebrow">This week</div><h2>Your rituals</h2></div><span class="soft-count">${habits.filter((h) => habitDone(h, today)).length} / ${habits.length} today</span></div>
      ${habits.length ? `<div class="habit-grid-scroll"><div class="habit-grid">
        <div class="hg-row hg-head"><div class="hg-habit hg-habit-head"><span>Habit</span></div><div class="hg-week">${headCells}</div></div>
        ${habitRows}
      </div></div>
      <p class="tiny-note">${icon('info', 'ic-xs')} You can tick off today or any earlier day this week. Future days will wait for you.</p>` : emptyState('habits', 'No rituals yet', 'Start with something so small it feels almost easy. A stretch, a glass of water, a page before bed.', 'Add your first ritual', 'add-habit')}
    </section>` : ''}

    ${wellnessShown ? `<div class="section-head"><h2>Wellbeing</h2><span>Water, rest and a minute to breathe.</span></div>
    <div class="grid ${wellnessShown === 3 ? 'grid-3' : ''} gap-lg wellness-grid cols-${wellnessShown}">
      ${wg.show('water') ? `<section class="card wellness-card water-card">
        <div class="wellness-head"><span class="wellness-ico blue">${icon('droplet')}</span><div><span class="eyebrow">Hydration</span><h3>Water</h3></div><strong class="wellness-big">${water}<span>/${waterGoal}</span></strong></div>
        <p class="wellness-copy">${esc(waterCopy)}</p>
        <div class="glass-row">${glasses}</div>
        <div class="wellness-foot"><div class="progress-bar"><span style="width:${pct(water, waterGoal)}%"></span></div><span>${pct(water, waterGoal)}%</span></div>
      </section>` : ''}

      ${wg.show('sleep') ? `<section class="card wellness-card sleep-card">
        <div class="wellness-head"><span class="wellness-ico purple">${icon('moon')}</span><div><span class="eyebrow">Rest</span><h3>Last night's sleep</h3></div><strong class="wellness-big">${sleep ? sleep.toFixed(sleep % 1 ? 1 : 0) : '—'}<span>h</span></strong></div>
        <p class="wellness-copy">${esc(sleepCopy)}</p>
        <div class="sleep-stepper">
          <button class="step-btn" data-action="sleep-step" data-delta="-0.5" aria-label="Half an hour less">${icon('minus', 'ic-sm')}</button>
          <div class="sleep-track"><div class="sleep-fill" style="width:${Math.min(100, (sleep / 10) * 100)}%"></div><div class="sleep-target"></div><span>0h</span><span>5h</span><span>10h</span></div>
          <button class="step-btn" data-action="sleep-step" data-delta="0.5" aria-label="Half an hour more">${icon('plus', 'ic-sm')}</button>
        </div>
        <div class="wellness-foot"><span class="tiny-note">${icon('sparkle', 'ic-xs')} Logging rest earns +5 XP once a day.</span></div>
      </section>` : ''}

      ${wg.show('breathe') ? `<section class="card wellness-card breathe-card ${breathRunning ? 'running' : ''}">
        <div class="wellness-head"><span class="wellness-ico green">${icon('wind')}</span><div><span class="eyebrow">A small pause</span><h3>60-second reset</h3></div><span class="round-count">${breaths} round${breaths === 1 ? '' : 's'} today</span></div>
        <div class="breathe-stage">
          <div class="breath-orb ${breathRunning ? 'active' : ''}" id="breath-orb"><span id="breath-phase">${breathRunning ? 'Breathe in' : 'Ready'}</span><small id="breath-count">${breathRunning ? '4' : '4 · 4 · 4 · 4'}</small></div>
        </div>
        <button class="btn ${breathRunning ? 'btn-soft' : 'btn-primary'} btn-sm btn-block" data-action="breathe-toggle">${breathRunning ? 'Stop breathing' : `${icon('wind', 'ic-xs')} Start 4 rounds`}</button>
        <p class="tiny-note center">In 4 · hold 4 · out 4 · hold 4</p>
      </section>` : ''}
    </div>` : ''}
    ${wg.allHidden ? widgetEmptyHtml('habits') : ''}
  </div>`;
}

/* ============================================================
   GYM
   ============================================================ */
export function renderGym(state, ui) {
  const wg = widgetGate(state.profile, 'gym');
  const unit = state.profile.weightUnit || 'kg';
  const now = new Date();
  const today = todayKey();
  const workouts = [...(state.workouts || [])].sort((a, b) => (b.date || '').localeCompare(a.date || '') || (b.importedAt || 0) - (a.importedAt || 0));
  const ww = weekWorkouts(workouts, now);
  const goal = state.profile.weeklyGymGoal || 4;
  const pctGoal = pct(ww.length, goal);
  const keys = weekKeys(now);
  const workoutDates = new Set(ww.map((w) => w.date));
  const volumeWeek = ww.reduce((n, w) => n + workoutVolume(w), 0);
  const totalMinutes = workouts.reduce((n, w) => n + (Number(w.durationMin) || 0), 0);
  const prs = personalRecords(workouts).slice(0, 5);
  const weeks = lastNWeeksWorkouts(workouts, 8, now);
  const maxVol = Math.max(1, ...weeks.map((w) => w.volume));
  const recentVolumeAvg = Math.max(1, weeks.reduce((n, w) => n + w.volume, 0) / 8);
  const firstWorkout = workouts[0];
  const newPRs = ui.newPRs || [];

  const weekBars = weeks.map((w) => `<div class="gym-bar-col" title="${w.label}: ${fmtNum(kgToDisplay(w.volume, unit))} ${unit} across ${w.sessions} session${w.sessions === 1 ? '' : 's'}">
    <span class="gym-bar-val">${w.volume ? fmtNum(kgToDisplay(w.volume, unit)) : ''}</span>
    <div class="gym-bar-track"><div class="gym-bar-fill ${w.start === dateKey(requireWeekStart(now)) ? 'current' : ''}" style="height:${w.volume ? Math.max(8, Math.round((w.volume / maxVol) * 100)) : 3}%"></div></div>
    <small>${w.label}</small>
  </div>`).join('');

  const weekDots = keys.map((k, i) => {
    const done = workoutDates.has(k);
    const count = ww.filter((w) => w.date === k).length;
    return `<div class="gym-day ${done ? 'done' : ''} ${k === today ? 'today' : ''}"><span>${fmtDate(k, { weekday: 'narrow' })}</span><div class="gym-day-dot">${done ? icon('check', 'ic-xs') : `<small>${i + 1}</small>`}</div>${count > 1 ? `<small class="gym-day-count">${count} sessions</small>` : ''}</div>`;
  }).join('');

  const cards = workouts.map((w) => {
    const vol = workoutVolume(w);
    const setCount = workoutSetCount(w);
    const exHtml = (w.exercises || []).map((ex) => {
      const text = formatExercise(ex, unit);
      return `<li><span class="ex-name">${esc(ex.name)}</span>${text ? `<span class="ex-detail">${esc(text)}</span>` : ''}</li>`;
    }).join('');
    const sourceLabel = w.source === 'imported' ? `${icon('upload', 'ic-xs')} Imported${w.importedFrom ? ` · ${esc(w.importedFrom)}` : ''}` : w.photo ? `${icon('camera', 'ic-xs')} Photo attached` : `${icon('feather', 'ic-xs')} Logged by you`;
    return `<article class="card workout-card ${w.type === 'Cardio' ? 'cardio' : w.type === 'Mobility' ? 'mobility' : ''}">
      <div class="workout-top">
        <span class="type-pill ${w.type.toLowerCase()}">${icon(w.type === 'Cardio' ? 'walk' : w.type === 'Mobility' ? 'stretch' : 'dumbbell', 'ic-xs')} ${esc(w.type)}</span>
        <span class="workout-date">${esc(relativeDay(w.date))}${w.date !== today ? ` · ${esc(fmtDate(w.date, { month: 'short', day: 'numeric' }))}` : ''}</span>
        <div class="workout-menu"><button class="icon-btn sm" data-action="edit-workout" data-id="${esc(w.id)}" aria-label="Edit workout">${icon('edit', 'ic-sm')}</button><button class="icon-btn sm" data-action="delete-workout" data-id="${esc(w.id)}" aria-label="Delete workout">${icon('trash', 'ic-sm')}</button></div>
      </div>
      <h3>${esc(w.name)}</h3>
      <div class="workout-metrics">
        <span>${icon('clock', 'ic-xs')} ${w.durationMin ? `${w.durationMin} min` : 'Duration —'}</span>
        ${setCount ? `<span>${icon('dumbbell', 'ic-xs')} ${setCount} sets</span>` : ''}
        ${vol > 0 ? `<span>${icon('flame', 'ic-xs')} ${fmtNum(kgToDisplay(vol, unit))} ${unit} volume</span>` : ''}
      </div>
      <ul class="exercise-list">${exHtml || '<li><span class="ex-name">Session logged</span></li>'}</ul>
      ${w.photo ? `<button class="workout-photo" data-action="view-photo" data-id="${esc(w.id)}" aria-label="View workout photo"><img src="${esc(w.photo)}" alt="Photo attached to ${esc(w.name)}" loading="lazy"><span>${icon('image', 'ic-xs')} View photo</span></button>` : ''}
      ${w.notes ? `<p class="workout-notes">“${esc(w.notes)}”</p>` : ''}
      <footer class="workout-foot"><span class="source-tag">${sourceLabel}</span></footer>
    </article>`;
  }).join('');

  const byDate = new Map();
  for (const w of workouts) {
    if (!byDate.has(w.date)) byDate.set(w.date, []);
    byDate.get(w.date).push(w);
  }
  const MOSAIC_WEEKS = 12;
  const mosaicStart = addDays(startOfWeek(now), -7 * (MOSAIC_WEEKS - 1));
  const mosaicDays = Array.from({ length: MOSAIC_WEEKS * 7 }, (_, i) => {
    const d = addDays(mosaicStart, i);
    const key = dateKey(d);
    const list = byDate.get(key) || [];
    const vol = list.reduce((n, w) => n + workoutVolume(w), 0);
    const mins = list.reduce((n, w) => n + (Number(w.durationMin) || 0), 0);
    return { key, d, list, vol, mins, future: key > today, today: key === today };
  });
  const mosaicDetail = (d) => {
    const dateLabel = fmtDate(d.key, { weekday: 'short', month: 'short', day: 'numeric' });
    if (d.future) return `${dateLabel}: coming up`;
    if (!d.list.length) return `${dateLabel}: rest day`;
    return `${dateLabel}: ${d.list.length} workout${d.list.length === 1 ? '' : 's'}${d.vol ? ` · ${fmtNum(kgToDisplay(d.vol, unit))} ${unit} volume` : ''}${d.mins ? ` · ${d.mins} min` : ''}`;
  };
  const mosaicPicked = mosaicDays.find((d) => d.key === ui.gymMosaicDay) || null;
  const mosaicMaxVol = Math.max(1, ...mosaicDays.map((d) => d.vol));
  const mosaicCells = mosaicDays.map((d) => {
    let level = 0;
    if (!d.future && d.list.length) {
      level = d.vol > 0 ? Math.max(1, Math.min(4, Math.ceil((d.vol / mosaicMaxVol) * 4))) : Math.max(1, Math.min(4, Math.ceil(d.mins / 25)));
    }
    const detail = mosaicDetail(d);
    const picked = d.key === ui.gymMosaicDay;
    const cls = `mosaic-cell l${level}${d.future ? ' future' : ''}${d.today ? ' is-today' : ''}${picked ? ' picked' : ''}`;
    const attrs = `class="${cls}" title="${esc(detail)}"`;
    if (!d.future && (d.list.length || d.today)) {
      return `<button type="button" ${attrs} data-action="mosaic-day" data-day="${d.key}" aria-pressed="${picked}" aria-label="${esc(detail)}"></button>`;
    }
    return `<span ${attrs}></span>`;
  }).join('');
  const pickedDetail = mosaicPicked ? mosaicDetail(mosaicPicked) : '';
  const mosaicMoved = mosaicDays.filter((d) => !d.future && d.list.length).length;
  const mosaicWeeks = Array.from({ length: MOSAIC_WEEKS }, (_, w) => {
    const days = mosaicDays.slice(w * 7, w * 7 + 7);
    return { sessions: days.reduce((n, d) => n + d.list.length, 0), start: days[0].key };
  });
  const mosaicActiveWeeks = mosaicWeeks.filter((w) => w.sessions > 0).length;
  const mosaicBest = [...mosaicWeeks].sort((a, b) => b.sessions - a.sessions)[0];
  const mosaicCard = `<section class="card gym-mosaic-card">
    <div class="card-head">
      <div><div class="eyebrow">Last 12 weeks</div><h2>Movement mosaic</h2></div>
      <span class="soft-count">${mosaicMoved} day${mosaicMoved === 1 ? '' : 's'} moved</span>
    </div>
    <div class="mosaic-layout">
      <div class="mosaic-chart">
        <div class="mosaic-dows" aria-hidden="true"><span>Mon</span><span></span><span>Wed</span><span></span><span>Fri</span><span></span><span>Sun</span></div>
        <div class="mosaic-grid" role="group" aria-label="Movement mosaic for the last twelve weeks. ${mosaicMoved} active day${mosaicMoved === 1 ? '' : 's'} in ${mosaicActiveWeeks} of 12 weeks.">${mosaicCells}</div>
      </div>
      <div class="mosaic-side">
        <div class="mosaic-stats">
          <div><strong>${mosaicMoved}</strong><span>days moved</span></div>
          <div><strong>${mosaicActiveWeeks}<small>/12</small></strong><span>weeks active</span></div>
          <div><strong>${mosaicBest?.sessions || '—'}</strong><span>best week</span></div>
        </div>
        <div class="mosaic-legend" aria-hidden="true"><span>Rest</span><i class="l0"></i><i class="l1"></i><i class="l2"></i><i class="l3"></i><i class="l4"></i><span>Strong</span></div>
        ${mosaicPicked
          ? `<p class="mosaic-note mosaic-pick" aria-live="polite">${icon('sparkle', 'ic-xs')} <strong>${esc(pickedDetail)}</strong><span>Select again to clear.</span></p>`
          : `<p class="mosaic-note">${icon('sparkle', 'ic-xs')} Each square is one day. Deeper sage means a bigger session, and the ring marks today. Hover or tap a coloured square for that day's numbers.</p>`}
      </div>
    </div>
  </section>`;

  return `<div class="view-wrap gym-view">
    ${pageHead('Move well, rest well', 'Gym', 'Strength, runs, stretches — every kind of movement counts. Upload your workouts or log them here.',
      `<button class="btn btn-soft btn-sm" data-action="open-import">${icon('upload', 'ic-sm')} Upload workouts</button>
       <button class="btn btn-primary btn-sm" data-action="log-workout">${icon('plus', 'ic-sm')} Log workout</button>`, 'gym')}

    ${wg.show('hero') || wg.show('stats') ? `<div class="gym-hero-grid ${wg.show('hero') && wg.show('stats') ? '' : 'solo'}">
      ${wg.show('hero') ? `<section class="card gym-hero-card">
        <div class="gym-hero-copy">
          <span class="eyebrow">This week's movement</span>
          <h2 class="serif">${pctGoal >= 100 ? `Goal met — <em>${ww.length} of ${goal}</em> sessions. Lovely.` : `${ww.length} of ${goal} sessions, <em>gently done</em>.`}</h2>
          <p>${pctGoal >= 100 ? 'Your weekly goal is met. Anything else is a bonus — rest is welcome too.' : 'Consistency is a quiet kind of confidence. One more session is enough; no need to overdo it.'}</p>
          <div class="gym-week-dots">${weekDots}</div>
          <div class="snap-actions"><button class="btn btn-soft btn-sm" data-action="log-workout">${icon('plus', 'ic-xs')} Log a session</button><button class="btn btn-ghost btn-sm" data-action="open-import">${icon('upload', 'ic-xs')} Upload file</button></div>
        </div>
        <div class="gym-hero-ring">${ring(pctGoal, `<strong>${ww.length}</strong><span>of ${goal}</span><small>sessions</small>`, 150, 11, 'ring-accent')}</div>
      </section>` : ''}
      ${wg.show('stats') ? `<div class="gym-side">
        <section class="card gym-mini"><span class="gym-mini-ico sage">${icon('dumbbell')}</span><div><span class="eyebrow">Volume this week</span><strong>${volumeWeek > 0 ? `${fmtNum(kgToDisplay(volumeWeek, unit))} ${unit}` : '—'}</strong><small>across ${ww.length} session${ww.length === 1 ? '' : 's'}</small></div></section>
        <section class="card gym-mini"><span class="gym-mini-ico terracotta">${icon('clock')}</span><div><span class="eyebrow">Time moved</span><strong>${totalMinutes ? `${fmtNum(Math.round(totalMinutes / 60 * 10) / 10, 1)} hrs` : '—'}</strong><small>${workouts.length} workout${workouts.length === 1 ? '' : 's'} logged</small></div></section>
        <section class="card gym-mini"><span class="gym-mini-ico gold">${icon('flame')}</span><div><span class="eyebrow">Personal bests</span><strong>${prs.length || '—'}</strong><small>${prs[0] ? `top lift: ${fmtNum(round(kgToDisplay(prs[0].weight, unit), 1), 1)} ${unit} ${esc(prs[0].name)}` : 'log a weighted set to see yours'}</small></div></section>
      </div>` : ''}
    </div>` : ''}

    ${wg.show('mosaic') ? mosaicCard : ''}

    ${wg.show('chart') || wg.show('prs') ? `<div class="gym-chart-grid ${wg.show('chart') && wg.show('prs') ? '' : 'solo'}">
      ${wg.show('chart') ? `<section class="card gym-chart-card">
        <div class="card-head"><div><div class="eyebrow">Last 8 weeks</div><h2>Training volume</h2></div><span class="chart-total">${fmtNum(kgToDisplay(recentVolumeAvg, unit))} ${unit} <small>avg / week</small></span></div>
        <div class="gym-chart">${weekBars}</div>
        <p class="tiny-note">${icon('info', 'ic-xs')} Bars show total weight moved each week (reps × weight). Hover a bar for details.</p>
      </section>` : ''}
      ${wg.show('prs') ? `<section class="card pr-card">
        <div class="card-head"><div><div class="eyebrow">Your strength shelf</div><h2>Personal bests</h2></div><span class="pr-ico">${icon('trophy')}</span></div>
        ${prs.length ? `<div class="pr-list">${prs.map((p, i) => `<div class="pr-row"><span class="pr-rank">${i + 1}</span><div class="pr-main"><strong>${esc(p.name)}</strong><span>${p.reps ? `${p.reps} reps · ` : ''}${esc(relativeDay(p.date))}</span></div><span class="pr-weight">${fmtNum(round(kgToDisplay(p.weight, unit), 1), 1)} <small>${unit}</small></span></div>`).join('')}</div>` : `<div class="pr-empty">${icon('dumbbell')}<p>Log a weighted exercise and your best lifts will gather here.</p></div>`}
      </section>` : ''}
    </div>` : ''}

    ${wg.show('log') ? `<div class="section-head workout-section-head"><div><h2>Workout log</h2><span>${workouts.length} session${workouts.length === 1 ? '' : 's'} in your book</span></div>
      <button class="btn btn-ghost btn-sm" data-action="open-import">${icon('upload', 'ic-xs')} Import from Hevy, Strong or a spreadsheet</button></div>
    ${workouts.length ? `<div class="workout-grid">${cards}</div>` : `<div class="card">${emptyState('gym', 'Your workout book is open', 'Log a session by hand, attach a photo, or upload a CSV, JSON or TXT file from another app.', 'Log first workout', 'log-workout')}</div>`}` : ''}
    ${wg.allHidden ? widgetEmptyHtml('gym') : ''}
  </div>`;
}

function requireWeekStart(now) {
  // Monday of the current week as a Date (local helpers).
  const d = parseDateKey(dateKey(now));
  const day = d.getDay();
  d.setDate(d.getDate() + (day === 0 ? -6 : 1 - day));
  return d;
}

/* ============================================================
   STUDY
   ============================================================ */
function timerElapsed(t) {
  if (t?.running && t.sessionStart) return Math.max(0, Math.floor((Date.now() - t.sessionStart) / 1000));
  return Math.max(0, Number(t?.elapsedSec) || 0);
}
function timerRemaining(t) {
  if (t.countUp) return timerElapsed(t);
  if (t.running && t.endsAt) return Math.max(0, Math.ceil((t.endsAt - Date.now()) / 1000));
  return Math.max(0, Number(t.remainingSec) || 0);
}

export function formatClock(totalSec) {
  const s = Math.max(0, Math.floor(totalSec));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

export function renderStudy(state, ui) {
  const wg = widgetGate(state.profile, 'study');
  const now = new Date();
  const today = todayKey();
  const t = state.focusTimer || {};
  const durations = { focus: 25, deep: 50, break: 5, custom: 30, ...(t.durations || {}) };
  const mode = t.mode || 'focus';
  const countUp = !!t.countUp;
  const totalSec = countUp ? 0 : (durations[mode] || 25) * 60;
  const remain = timerRemaining(t);
  const elapsed = timerElapsed(t);
  const progress = countUp || !totalSec ? 0 : 1 - remain / totalSec;
  const R = 108, C = 2 * Math.PI * R;
  const sessions = state.studySessions || [];
  const weekMin = weekStudyMinutes(sessions, now);
  const goal = state.profile.weeklyStudyGoal || 300;
  const bars = buildWeekBarData(sessions, now);
  const weekSessions = sessions.filter((s) => weekKeys(now).includes(s.date)).length;
  const totalHours = sessions.reduce((n, s) => n + (Number(s.minutes) || 0), 0) / 60;
  const recent = [...sessions].sort((a, b) => (b.completedAt || 0) - (a.completedAt || 0) || (b.date || '').localeCompare(a.date || '')).slice(0, 4);
  const modeLabels = { focus: 'Focus', deep: 'Deep work', break: 'Short break', custom: 'My time' };
  const isBreak = mode === 'break' && !countUp;
  const timerLabel = countUp ? 'Count up' : modeLabels[mode];
  const timerSub = t.running
    ? (countUp ? 'Counting up — stay as long as you like.' : 'In session — you’re doing it.')
    : countUp
      ? (elapsed > 0 ? 'Paused — finish and log when ready.' : 'No finish line. Stop when you like.')
      : isBreak ? 'Breathe, stretch, look away.' : 'Small block, full attention.';
  const sound = getSoundState();
  const taskDueRank = (task) => (!task.due ? 3 : task.due < today ? 0 : task.due === today ? 1 : 2);
  const openTasks = (state.tasks || []).filter((task) => !task.done).sort((a, b) => (taskDueRank(a) - taskDueRank(b)) || String(a.due || '9999').localeCompare(String(b.due || '9999')) || String(a.time || '99').localeCompare(String(b.time || '99')) || String(a.title || '').localeCompare(String(b.title || ''))).slice(0, 40);
  const linkedTask = openTasks.find((task) => task.id === t.taskId) || null;
  const taskLabel = (task) => {
    const title = String(task.title || 'To-do');
    const short = title.length > 38 ? `${title.slice(0, 37).trimEnd()}…` : title;
    return `${short}${task.due === today ? ' · today' : ''}`;
  };
  const soundHtml = sound.supported ? `<div class="sound-strip ${sound.playing ? 'playing' : ''}">
        <span class="sound-label">${icon('wind', 'ic-xs')} <span>Ambient sound</span></span>
        <div class="sound-chips">${SOUNDSCAPES.map((sc) => {
          const on = sound.playing && sound.activeId === sc.id;
          return `<button type="button" class="sound-chip ${on ? 'on' : ''}" data-action="soundscape-toggle" data-sound="${sc.id}" aria-pressed="${on}" title="${esc(sc.hint)}">${icon(sc.icon, 'ic-xs')} ${esc(sc.name)}</button>`;
        }).join('')}</div>
        <label class="sound-volume ${sound.volume === 0 ? 'muted' : ''}" title="Sound volume">${icon(sound.volume > 0 ? 'volume' : 'volumeOff', 'ic-xs')}<input id="focus-sound-volume" type="range" min="0" max="100" step="5" value="${sound.volume}" aria-label="Ambient sound volume"></label>
      </div>` : '';

  const deckCards = (state.decks || []).map((d) => {
    const cards = d.cards || [];
    const dueCards = dueFlashcards(d);
    const due = dueCards.length;
    const mastered = cards.filter((c) => (c.box || 0) >= 3).length;
    const topCard = dueCards[0] || cards[0];
    const peekText = topCard ? String(topCard.front || '').trim().replace(/\s+/g, ' ') : '';
    const peek = peekText ? (peekText.length > 88 ? `${peekText.slice(0, 87).trimEnd()}…` : peekText) : '';
    return `<article class="card deck-card deck-stack" style="--deck:${d.color || '#6c86a3'}">
      <span class="deck-ghost g2" aria-hidden="true"></span><span class="deck-ghost g1" aria-hidden="true"></span>
      <div class="deck-face">
        <div class="deck-top"><span class="deck-dot"></span><span class="eyebrow">${cards.length} card${cards.length === 1 ? '' : 's'}</span><button class="icon-btn xs" data-action="edit-deck" data-id="${esc(d.id)}" aria-label="Edit deck">${icon('edit', 'ic-xs')}</button></div>
        <h3>${esc(d.name)}</h3>
        ${peek ? `<div class="deck-peek"><span class="eyebrow">${due ? 'Next card due' : 'Top card'}</span><p>${esc(peek)}</p></div>` : ''}
        <div class="deck-meta"><span>${due ? `<strong>${due}</strong> due to review` : 'All caught up for now'}</span><span>${mastered}/${cards.length} mastered</span></div>
        <div class="progress-bar"><span style="width:${pct(mastered, cards.length)}%"></span></div>
        <button class="btn btn-soft btn-sm btn-block" data-action="start-review" data-id="${esc(d.id)}" ${cards.length ? '' : 'disabled'}>${icon('cards', 'ic-xs')} ${cards.length ? 'Review deck' : 'Add cards to review'}</button>
      </div>
    </article>`;
  }).join('');

  const recentHtml = recent.length ? recent.map((s) => `<div class="session-row"><span class="session-dot"></span><div class="session-main"><strong>${esc(s.subject || 'Study')}</strong><span>${esc(relativeDay(s.date))} · ${s.mode === 'manual' ? 'Logged session' : s.mode === 'deep' ? 'Deep work' : 'Focus session'}</span></div><span class="session-min">${s.minutes} min</span></div>`).join('') : `<p class="muted small">No sessions yet. Even five quiet minutes counts.</p>`;

  return `<div class="view-wrap study-view">
    ${pageHead('One thing at a time', 'Study', 'A calm room to focus, remember what you learn and see your effort add up.',
      `<button class="btn btn-soft btn-sm" data-action="log-study">${icon('plus', 'ic-sm')} Log a session</button>`, 'study')}
    ${wg.show('timer') || wg.show('rhythm') ? `<div class="study-layout ${wg.show('timer') && wg.show('rhythm') ? '' : 'solo'}">
      ${wg.show('timer') ? `<section class="card timer-card ${t.running ? 'is-running' : ''} ${isBreak ? 'is-break' : ''}">
        <div class="timer-head">
          <div><div class="eyebrow">Focus room</div><h2 class="serif">${isBreak ? 'A little pause.' : 'What deserves your attention?'}</h2></div>
          <div class="seg-control sm" role="tablist" aria-label="Timer mode">
            <button class="${!countUp && mode === 'focus' ? 'active' : ''}" data-action="study-mode" data-mode="focus">Focus · ${durations.focus}m</button>
            <button class="${!countUp && mode === 'deep' ? 'active' : ''}" data-action="study-mode" data-mode="deep">Deep · ${durations.deep}m</button>
            <button class="${!countUp && mode === 'break' ? 'active' : ''}" data-action="study-mode" data-mode="break">Break · ${durations.break}m</button>
            <button class="${!countUp && mode === 'custom' ? 'active' : ''}" data-action="study-mode" data-mode="custom">Custom · ${durations.custom}m</button>
          </div>
        </div>
        <div class="timer-stage">
          <div class="timer-ring-wrap">
            <svg class="timer-ring" viewBox="0 0 240 240" aria-hidden="true">
              <circle class="timer-track" cx="120" cy="120" r="${R}" stroke-width="9" fill="none"/>
              <circle id="timer-ring-fill" class="timer-fill" cx="120" cy="120" r="${R}" stroke-width="9" fill="none" stroke-dasharray="${C.toFixed(2)}" stroke-dashoffset="${(C * (1 - Math.max(0, Math.min(1, progress)))).toFixed(2)}" transform="rotate(-90 120 120)"/>
            </svg>
            <div class="timer-center"><span class="eyebrow" id="timer-mode-label">${timerLabel}</span><strong id="timer-display" class="timer-digits">${formatClock(remain)}</strong><span class="timer-sub" id="timer-sub">${timerSub}</span></div>
          </div>
        </div>
        <div class="timer-controls">
          <button class="btn btn-ghost icon-text" data-action="timer-reset" aria-label="Reset timer">${icon('restart', 'ic-sm')} Reset</button>
          <button class="btn btn-primary btn-lg" id="timer-toggle-btn" data-action="timer-toggle">${t.running ? `${icon('pause', 'ic-sm')} Pause` : `${icon('play', 'ic-sm')} ${countUp ? (elapsed > 0 ? 'Resume' : 'Start counting') : isBreak ? 'Start break' : 'Begin focus'}`}</button>
          <button class="btn btn-ghost icon-text" data-action="timer-countup-toggle" aria-pressed="${countUp ? 'true' : 'false'}">${icon('timer', 'ic-sm')} ${countUp ? 'Countdown' : 'Count up'}</button>
          ${countUp ? `<button class="btn btn-soft icon-text" data-action="timer-finish">${icon('check', 'ic-sm')} Finish &amp; log</button>` : ''}
          <button class="btn btn-ghost icon-text" data-action="timer-custom">${icon('timer', 'ic-sm')} Set my time</button>
          <button class="btn btn-soft icon-text" data-action="timer-fullscreen" title="Open the focus timer in full screen">${icon('expand', 'ic-sm')} Full screen</button>
          <label class="timer-subject"><span class="sr-only">Subject</span>${icon('study', 'ic-xs')}<select id="focus-subject" aria-label="Subject for this focus session">${STUDY_SUBJECTS.map((s) => `<option ${s === (t.subject || 'Biology') ? 'selected' : ''}>${s}</option>`).join('')}</select></label>
        </div>
        <div class="timer-extras">
          <label class="focus-task" title="Link a to-do to this focus session">
            <span class="focus-task-ico">${icon('todo', 'ic-xs')}</span>
            <span class="sr-only">Task to focus on</span>
            <select id="focus-task-select" aria-label="Task to focus on">
              <option value="">Just focus — no task</option>
              ${openTasks.map((task) => `<option value="${esc(task.id)}" ${linkedTask && task.id === linkedTask.id ? 'selected' : ''}>${esc(taskLabel(task))}</option>`).join('')}
            </select>
          </label>
          ${soundHtml}
        </div>
        <p class="timer-note">${countUp ? 'Count up as long as you like. Pause, then choose <strong>Finish &amp; log</strong> to save your session (+80 XP) after at least 1 minute.' : isBreak ? 'Breaks do not earn XP — they are their own reward.' : `Finish a focus or deep-work session to earn <strong>+80 XP</strong>. Your timer keeps going while you wander.`}${linkedTask ? ` <span class="timer-task-note">${icon('target', 'ic-xs')} Linked to “${esc(linkedTask.title)}”.</span>` : ''}</p>
      </section>` : ''}

      ${wg.show('rhythm') ? `<section class="card study-stats-card">
        <div class="card-head"><div><div class="eyebrow">This week</div><h2>Study rhythm</h2></div><span class="soft-count">${weekSessions} session${weekSessions === 1 ? '' : 's'}</span></div>
        <div class="study-total"><strong class="serif">${Math.floor(weekMin / 60)}<small>h</small> ${weekMin % 60}<small>m</small></strong><span>of your ${Math.floor(goal / 60)}h ${goal % 60 ? `${goal % 60}m ` : ''}weekly goal</span></div>
        <div class="progress-bar lg"><span style="width:${pct(weekMin, goal)}%"></span></div>
        <div class="study-bars">${bars.map((b) => `<div class="study-bar-col ${b.today ? 'today' : ''}" title="${b.value} min"><span>${b.value ? b.value + 'm' : ''}</span><div class="study-bar-track"><div style="height:${b.value ? Math.max(10, b.height) : 4}%"></div></div><small>${b.label}</small></div>`).join('')}</div>
        <div class="study-summary-row"><div><strong>${Math.round(totalHours * 10) / 10}h</strong><span>total studied</span></div><div><strong>${sessions.length}</strong><span>sessions logged</span></div><div><strong>${(state.decks || []).reduce((n, d) => n + dueFlashcards(d).length, 0)}</strong><span>cards due</span></div></div>
        <div class="study-recent"><div class="eyebrow">Recent sessions</div>${recentHtml}</div>
      </section>` : ''}
    </div>` : ''}

    ${wg.show('decks') ? `<div class="section-head flash-section-head"><div><h2>Flashcards</h2><span>Active recall, a few cards at a time. Spaced repetition is built in.</span></div><button class="btn btn-primary btn-sm" data-action="add-deck">${icon('plus', 'ic-sm')} New deck</button></div>
    ${(state.decks || []).length ? `<div class="deck-grid">${deckCards}</div>` : `<div class="card">${emptyState('cards', 'Make a little deck', 'Turn facts you want to remember into question-and-answer cards. Review them here as they come due.', 'Create a deck', 'add-deck')}</div>`}` : ''}
    ${wg.allHidden ? widgetEmptyHtml('study') : ''}
    <section class="card study-bio-card">
      <div class="study-bio-art" aria-hidden="true">🧬</div>
      <div class="study-bio-text">
        <div class="eyebrow">USABO prep · New course</div>
        <h2 class="serif">Biology, the Duolingo way.</h2>
        <p class="muted">Every BiOGuide theory note turned into a game: 126 bite-size lessons with fill-in-the-blanks, true/false, select-all, ordering, calculation, table and matching questions, plus hints and instant explanations. Add rapid drills, weak-spot practice, a daily mix, daily quests and a 25-question timed mock exam. Keep a streak and walk into March 3 ready.</p>
        <div class="study-bio-meta"><span>126 lessons</span><span>38 units</span><span>1,916 questions</span><span>Drills + mock exam</span></div>
      </div>
      <button class="btn btn-primary study-bio-btn" type="button" data-action="open-bio-course">Open the biology course →</button>
    </section>
  </div>`;
}
