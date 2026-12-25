// Meadow Planner — Insights view: a calm weekly look at habits, focus,
// movement, mood, reading and money.
import {
  icon, esc, fmtDate, fmtMoney, fmtNum, pct, weekKeys, habitDone, habitStreak, habitWeekCount, getLevelInfo, dateKey
} from './core.js';
import { pageHead, moodFace, moodMeta, widgetGate, widgetEmptyHtml } from './views-core.js';
import {
  buildWeekSummary, habitHeatmap, weeklyStudySeries, weeklyWorkoutSeries, formatMinutes
} from './insights.js';

export function renderInsights(state, ui) {
  const wg = widgetGate(state.profile, 'insights');
  const now = new Date();
  const s = buildWeekSummary(state, now);
  const level = getLevelInfo(state.xp);
  const heat = habitHeatmap(state, now);
  const studySeries = weeklyStudySeries(state.studySessions || [], now, 8);
  const moveSeries = weeklyWorkoutSeries(state.workouts || [], now, 8, s.workoutGoal);
  const keys = weekKeys(now);
  const today = s.today;
  const dayInitials = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

  const taskDoneDay = (t) => {
    if (!t || !t.done) return null;
    const raw = t.completedAt;
    const stamp = typeof raw === 'number' ? raw : (typeof raw === 'string' ? Date.parse(raw) : NaN);
    if (Number.isFinite(stamp)) return dateKey(new Date(stamp));
    return t.due || null;
  };
  const tendedDays = s.elapsedKeys.filter((k) => (
    (state.habits || []).some((h) => habitDone(h, k))
    || (state.studySessions || []).some((x) => x.date === k && (Number(x.minutes) || 0) > 0)
    || (state.workouts || []).some((w) => w.date === k)
    || (state.journal || []).some((j) => j.date === k)
    || Number((state.booksPagesLog || {})[k]) > 0
    || (state.tasks || []).some((t) => taskDoneDay(t) === k)
  )).length;
  const clampPct = (v) => Math.max(0, Math.min(100, Math.round(Number(v) || 0)));
  const balanceDims = [
    { key: 'habits', label: 'Rituals', short: 'Rituals', tone: 'sage', value: s.habitsCount ? clampPct(s.habitPct) : 0 },
    { key: 'move', label: 'Movement', short: 'Movement', tone: 'blue', value: clampPct(pct(s.workoutCount, s.workoutGoal)) },
    { key: 'focus', label: 'Focus', short: 'Focus', tone: 'gold', value: clampPct(pct(s.studyMin, s.studyGoal)) },
    { key: 'mood', label: 'Mood', short: 'Mood', tone: 'lav', value: s.moodCheckins ? clampPct((s.moodAvg / 5) * 100) : 0 },
    { key: 'days', label: 'Days tended', short: 'Days', tone: 'accent', value: clampPct(s.elapsedKeys.length ? pct(tendedDays, s.elapsedKeys.length) : 0) }
  ];
  const balanceAvg = Math.round(balanceDims.reduce((n, d) => n + d.value, 0) / balanceDims.length);
  const radarPoint = (radius, index) => {
    const angle = ((-90 + (360 / 5) * index) * Math.PI) / 180;
    return [140 + Math.cos(angle) * radius, 140 + Math.sin(angle) * radius];
  };
  const radarShape = (getRadius) => balanceDims.map((d, i) => {
    const [x, y] = radarPoint(getRadius(d, i), i);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  }).join(' ');
  const balanceRings = [0.34, 0.67, 1].map((scale) => `<polygon class="balance-grid ${scale === 1 ? 'outer' : ''}" points="${radarShape(() => 100 * scale)}" />`).join('');
  const balanceSpokes = balanceDims.map((d, i) => {
    const [x, y] = radarPoint(100, i);
    return `<line class="balance-spoke" x1="140" y1="140" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" />`;
  }).join('');
  const balanceShapePoints = radarShape((d) => 100 * (d.value / 100));
  const balanceDots = balanceDims.map((d, i) => {
    const [x, y] = radarPoint(100 * (d.value / 100), i);
    return `<circle class="balance-dot tone-${d.tone}" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="4.3" />`;
  }).join('');
  const balanceLabel = `Week balance star: ${balanceDims.map((d) => `${d.label} ${d.value} percent`).join(', ')}. Average ${balanceAvg} percent.`;
  const balanceCard = `<div class="balance-card ${balanceAvg ? '' : 'is-empty'}" role="img" aria-label="${esc(balanceLabel)}">
    <div class="balance-head">
      <span class="eyebrow">${icon('sparkle', 'ic-xs')} Week balance</span>
      <span class="balance-score"><strong>${balanceAvg}%</strong><small>in rhythm</small></span>
    </div>
    <div class="balance-radar">
      <svg class="balance-svg" viewBox="0 0 280 280" aria-hidden="true">
        <circle class="balance-halo" cx="140" cy="140" r="116" />
        ${balanceRings}
        ${balanceSpokes}
        <polygon class="balance-shape" points="${balanceShapePoints}" />
        ${balanceDots}
        <circle class="balance-core" cx="140" cy="140" r="3.5" />
      </svg>
    </div>
    <div class="balance-legend">${balanceDims.map((d) => `<span class="bl-item tone-${d.tone}"><i></i>${esc(d.short)}<strong>${d.value}%</strong></span>`).join('')}</div>
  </div>`;

  const stats = [
    { cls: 'accent', icon: 'todo', label: 'To-dos done', value: fmtNum(s.tasksDone), sub: 'finished this week' },
    { cls: 'sage', icon: 'habits', label: 'Habits kept', value: fmtNum(s.habitTicks), sub: `of ${s.habitPossible} check-ins` },
    { cls: 'blue', icon: 'gym', label: 'Workouts', value: fmtNum(s.workoutCount), sub: `of ${s.workoutGoal} goal` },
    { cls: 'gold', icon: 'timer', label: 'Focus time', value: formatMinutes(s.studyMin), sub: `of ${s.studyGoal} min goal` },
    { cls: 'rose', icon: 'bookOpen', label: 'Pages read', value: fmtNum(s.pagesWeek), sub: 'turned this week' },
    { cls: 'lav', icon: 'heart', label: 'Mood', value: s.moodCheckins ? esc(s.moodLabel) : '—', sub: s.moodCheckins ? `avg · ${s.moodCheckins} check-in${s.moodCheckins === 1 ? '' : 's'}` : 'no check-ins yet' }
  ];

  const statTiles = stats.map((st) => `<div class="insight-stat t-${st.cls}">
    <span class="insight-stat-ico">${icon(st.icon, 'ic-sm')}</span>
    <span class="insight-stat-label">${esc(st.label)}</span>
    <strong class="insight-stat-value">${st.value}</strong>
    <span class="insight-stat-sub">${esc(st.sub)}</span>
  </div>`).join('');

  const heatCells = heat.days.map((d) => {
    const dateLabel = fmtDate(d.key, { weekday: 'short', month: 'short', day: 'numeric' });
    const title = d.future ? `${dateLabel}: coming up` : d.totalHabits ? `${dateLabel}: ${d.count} of ${d.totalHabits} ritual${d.totalHabits === 1 ? '' : 's'}` : `${dateLabel}: no rituals yet`;
    return `<span class="heat-cell l${d.level} ${d.future ? 'future' : ''} ${d.today ? 'is-today' : ''}" title="${esc(title)}" aria-label="${esc(title)}"></span>`;
  }).join('');

  const habitWeekRows = (state.habits || []).slice(0, 6).map((h) => {
    const streak = habitStreak(h);
    const weekCount = habitWeekCount(h, keys);
    const dots = keys.map((k) => {
      const done = habitDone(h, k);
      const future = k > today;
      const label = `${fmtDate(k, { weekday: 'short', month: 'short', day: 'numeric' })}: ${future ? 'coming up' : done ? 'done' : 'not ticked'}`;
      return `<i class="${done ? 'on' : ''} ${future ? 'future' : ''}" style="--hc:${h.color || '#71875f'}" title="${esc(label)}"></i>`;
    }).join('');
    return `<div class="heat-habit-row">
      <span class="heat-habit-mark" style="--hc:${h.color || '#71875f'}">${icon(h.icon || 'habits', 'ic-xs')}</span>
      <div class="heat-habit-main"><strong>${esc(h.name)}</strong><span>${streak ? `${streak}-day streak` : 'A fresh start'} · ${weekCount}/${h.targetPerWeek} this week</span></div>
      <div class="heat-habit-dots" style="--hc:${h.color || '#71875f'}">${dots}</div>
    </div>`;
  }).join('');
  const moreHabits = (state.habits || []).length > 6 ? `<p class="tiny-note">+ ${(state.habits || []).length - 6} more ritual${(state.habits || []).length - 6 === 1 ? '' : 's'} on the Habits page.</p>` : '';

  const journalByDate = Object.fromEntries((state.journal || []).map((j) => [j.date, j]));
  const moodCells = keys.map((k, i) => {
    const entry = journalByDate[k];
    const meta = entry ? moodMeta(entry.mood) : null;
    const future = k > today;
    const label = fmtDate(k, { weekday: 'long', month: 'short', day: 'numeric' });
    return `<div class="insight-mood-day ${k === today ? 'today' : ''} ${future ? 'future' : ''}" title="${esc(`${label}${meta ? ` · ${meta.label}` : entry ? '' : ' · no entry'}`)}">
      <span class="imd-face" style="${meta ? `--mood:${meta.color}` : ''}">${entry ? moodFace(entry.mood, 24) : '<i>·</i>'}</span>
      <small>${dayInitials[i]}</small>
    </div>`;
  }).join('');

  const obsHtml = s.observations.slice(0, 6).map((line) => `<li><span class="insight-bullet">${icon('leaf', 'ic-xs')}</span><p>${esc(line)}</p></li>`).join('');

  const studyBars = studySeries.map((it) => `<div class="trend-bar-col ${it.current ? 'current' : ''}" title="${esc(`${it.label}: ${it.value} min`)}">
    <span class="trend-bar-val">${it.value ? fmtNum(it.value) : ''}</span>
    <div class="trend-bar-track"><div style="height:${it.height}%"></div></div>
    <small>${esc(it.label)}</small>
  </div>`).join('');
  const moveBars = moveSeries.map((it) => `<div class="trend-bar-col move ${it.current ? 'current' : ''}" title="${esc(`${it.label}: ${it.value} session${it.value === 1 ? '' : 's'}`)}">
    <span class="trend-bar-val">${it.value ? it.value : ''}</span>
    <div class="trend-bar-track"><div style="height:${it.height}%"></div></div>
    <small>${esc(it.label)}</small>
  </div>`).join('');

  const moneyPct = s.budget ? Math.min(100, pct(s.spentMonth, s.budget)) : 0;
  const moneyLine = s.topCategory
    ? `Mostly ${s.topCategory.label.toLowerCase()} · ${fmtMoney(s.topCategory.amount, s.currency, 0)}`
    : 'No spending logged this month yet.';
  const readingRows = s.readingBooks.slice(0, 2).map((b) => `<div class="life-book-row">
    <div class="life-book-main"><strong>${esc(b.title)}</strong><span>p. ${fmtNum(b.current)} of ${fmtNum(b.total)} · ${b.pct}%</span></div>
    <div class="progress-bar sm"><span style="width:${b.pct}%;background:${esc(b.color)}"></span></div>
  </div>`).join('');
  const bookPct = pct(s.finishedThisYear, s.booksGoal);

  return `<div class="view-wrap insights-view">
    ${pageHead('Patterns, gently noticed', 'Insights', 'A calm look at your week — what you tended, how you felt, and where your time went. Not a scorecard.', `<button class="btn btn-primary btn-sm" data-action="share-week-card">${icon('sparkle', 'ic-sm')} Share week card</button>`, 'insights')}
    ${wg.show('hero') ? `<section class="card insights-hero">
      <div class="insights-hero-copy">
        <span class="eyebrow">${icon('calendar', 'ic-xs')} ${esc(s.weekLabel)}</span>
        <h2 class="serif">${esc(s.headline)}</h2>
        <p>Every number here is yours. Keep what helps, and let the rest be information, not a verdict.</p>
      </div>
      <div class="insights-hero-side">
        ${balanceCard}
        <div class="insights-hero-chips">
          <span class="stat-chip">${icon('flame', 'ic-xs')} ${s.streak}-day streak</span>
          <span class="stat-chip">${icon('habits', 'ic-xs')} ${s.habitTicks} ritual check-in${s.habitTicks === 1 ? '' : 's'}</span>
          <span class="stat-chip">${icon('sparkle', 'ic-xs')} Level ${level.number}</span>
        </div>
      </div>
    </section>` : ''}

    ${wg.show('stats') ? `<div class="insights-stats">${statTiles}</div>` : ''}

    ${wg.show('heat') || wg.show('notes') ? `<div class="grid grid-12 gap-lg">
      ${wg.show('heat') ? `<section class="card insights-heat-card span-${wg.show('notes') ? 7 : 12}">
        <div class="card-head">
          <div><div class="eyebrow">Rituals over time</div><h2>Twelve weeks of showing up</h2></div>
          <span class="soft-count">${s.habitsCount ? `${s.habitPct}% this week` : 'No rituals yet'}</span>
        </div>
        ${s.habitsCount ? `<div class="heat-layout">
          <div class="heat-map-wrap">
            <div class="heat-weekdays" aria-hidden="true"><span style="grid-row:1">Mon</span><span style="grid-row:3">Wed</span><span style="grid-row:5">Fri</span></div>
            <div class="heat-grid" role="img" aria-label="Habit heatmap for the last twelve weeks. ${s.habitTicks} of ${s.habitPossible} check-ins kept so far this week.">${heatCells}</div>
          </div>
          <div class="heat-habits">${habitWeekRows}${moreHabits}</div>
        </div>
        <div class="heat-foot"><span class="tiny-note">Each square is one day. Darker means more rituals kept that day.</span><span class="heat-legend"><i class="l0"></i><i class="l1"></i><i class="l2"></i><i class="l3"></i><i class="l4"></i><span>More</span></span></div>` : `<div class="insights-empty-note">${icon('habits', 'ic-md')}<p>Plant a ritual on the Habits page and a twelve-week garden will grow here.</p><button class="btn btn-soft btn-sm" data-action="nav" data-view="habits">${icon('plus', 'ic-xs')} Add a ritual</button></div>`}
      </section>` : ''}

      ${wg.show('notes') ? `<section class="card insights-notes-card span-${wg.show('heat') ? 5 : 12}">
        <div class="card-head"><div><div class="eyebrow">Gently noticed</div><h2>What your week is saying</h2></div><span class="insight-spark">${icon('sparkle', 'ic-sm')}</span></div>
        <ul class="insight-list">${obsHtml}</ul>
        <div class="insight-mood">
          <div class="insight-mood-head"><span class="eyebrow">Mood this week</span><span>${s.moodCheckins ? `Average: ${esc(s.moodLabel)}` : 'No check-ins yet'}</span></div>
          <div class="insight-mood-row">${moodCells}</div>
        </div>
        ${s.gratitude ? `<p class="insight-gratitude">${icon('heart', 'ic-xs')} <span>“${esc(s.gratitude)}”</span></p>` : ''}
      </section>` : ''}
    </div>` : ''}

    ${wg.show('trend') || wg.show('life') ? `<div class="grid grid-12 gap-lg insights-row-two">
      ${wg.show('trend') ? `<section class="card insights-trend-card span-${wg.show('life') ? 7 : 12}">
        <div class="card-head">
          <div><div class="eyebrow">Last eight weeks</div><h2>Focus &amp; movement</h2></div>
          <span class="soft-count">This week: ${formatMinutes(s.studyMin)} · ${s.workoutCount} workout${s.workoutCount === 1 ? '' : 's'}</span>
        </div>
        <div class="trend-grid">
          <div class="trend-panel">
            <div class="trend-panel-head"><strong>Focus time</strong><span>Goal ${s.studyGoal} min a week</span></div>
            <div class="trend-bars">${studyBars}</div>
          </div>
          <div class="trend-panel">
            <div class="trend-panel-head"><strong>Movement</strong><span>Goal ${s.workoutGoal} session${s.workoutGoal === 1 ? '' : 's'} a week</span></div>
            <div class="trend-bars">${moveBars}</div>
          </div>
        </div>
        <p class="tiny-note">${icon('info', 'ic-xs')} ${s.topSubject ? `Most of your focus went to ${esc(s.topSubject)} this week.` : 'Hover or tap a bar to see the week.'}</p>
      </section>` : ''}

      ${wg.show('life') ? `<section class="card insights-life-card span-${wg.show('trend') ? 5 : 12}">
        <div class="card-head"><div><div class="eyebrow">Money &amp; pages</div><h2>The wider picture</h2></div></div>
        <div class="life-metric">
          <div class="life-metric-head">
            <span class="lm-ico blue">${icon('wallet', 'ic-sm')}</span>
            <div><strong>Spending this month</strong><span>${esc(fmtMoney(s.spentMonth, s.currency, 2))}${s.budget ? ` of ${esc(fmtMoney(s.budget, s.currency, 0))}` : ' · no budget set'}</span></div>
            <strong class="life-metric-val">${s.budget ? `${Math.round(pct(s.spentMonth, s.budget))}%` : '—'}</strong>
          </div>
          <div class="progress-bar"><span style="width:${moneyPct}%"></span></div>
          <p class="tiny-note">${esc(moneyLine)}</p>
        </div>
        <div class="life-metric">
          <div class="life-metric-head">
            <span class="lm-ico sage">${icon('bookOpen', 'ic-sm')}</span>
            <div><strong>Reading this year</strong><span>${fmtNum(s.pagesWeek)} page${s.pagesWeek === 1 ? '' : 's'} this week</span></div>
            <strong class="life-metric-val">${s.finishedThisYear}/${s.booksGoal}</strong>
          </div>
          <div class="progress-bar"><span style="width:${bookPct}%"></span></div>
          ${readingRows ? `<div class="life-books">${readingRows}</div>` : `<p class="tiny-note">${s.finishedThisYear ? 'No book in progress right now.' : 'Finished books will gather here, one page at a time.'}</p>`}
        </div>
      </section>` : ''}
    </div>` : ''}
    ${wg.allHidden ? widgetEmptyHtml('insights') : ''}
  </div>`;
}
