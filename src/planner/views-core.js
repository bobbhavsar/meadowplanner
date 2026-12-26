// Meadow Planner — shared UI helpers, app shell and Today view.
import {
  icon, esc, fmtLongDate, fmtDate, relativeDay, timeLabel, timeRange, todayKey, greeting, dateKey, parseDateKey, addDays, startOfWeek,
  getLevelInfo, computeStreak, pct, fmtNum, fmtMoney, weekKeys, weekWorkouts, missedOnDay,
  weekStudyMinutes, buildWeekBarData, habitDone, habitStreak, habitWeekCount, workoutVolume,
  kgToDisplay, weightText, fmtMonthYear, THEMES, CATEGORY_META, TASK_CATEGORIES, TASK_RECURRENCE,
  HERO_ART_OPTIONS, HERO_ART_IDS, TODAY_WIDGETS, TODAY_WIDGET_IDS, VIEW_WIDGETS, VIEW_WIDGET_IDS
} from './core.js';
import { SCORE_TIERS, dailyScore, scoreBoost } from './score.js';
import { daypartOf, clockText, longDateText, dayDialHtml, gardenBloomHtml } from './delight.js';

export const NAV_GROUPS = [
  { label: '', items: [{ view: 'today', label: 'Today', icon: 'today' }, { view: 'insights', label: 'Insights', icon: 'chart' }] },
  { label: 'Plan', items: [
    { view: 'calendar', label: 'Calendar', icon: 'calendar' },
    { view: 'todos', label: 'To-dos', icon: 'todo' },
    { view: 'goals', label: 'Goals', icon: 'target' },
    { action: 'open-reset', label: 'Weekly reset', icon: 'reset' }
  ] },
  { label: 'Grow', items: [
    { view: 'habits', label: 'Habits & wellness', icon: 'habits' },
    { view: 'gym', label: 'Gym', icon: 'gym' },
    { view: 'study', label: 'Study', icon: 'study' }
  ] },
  { label: 'Life', items: [
    { view: 'journal', label: 'Journal', icon: 'journal' },
    { view: 'books', label: 'Books', icon: 'books' },
    { view: 'music', label: 'Music', icon: 'music' },
    { view: 'money', label: 'Money', icon: 'money' },
    { view: 'notes', label: 'Notes', icon: 'notes' },
    { view: 'web', label: 'Web', icon: 'globe' },
    { view: 'settings', label: 'Settings', icon: 'settings' }
  ] }
];

export const VIEW_TITLES = {
  today: 'Today', insights: 'Insights', calendar: 'Calendar', todos: 'To-dos', goals: 'Goals', habits: 'Habits & wellness',
  gym: 'Gym', study: 'Study', journal: 'Journal', books: 'Books', music: 'Music', money: 'Money', notes: 'Notes', web: 'Web', settings: 'Settings'
};

export function ring(percent, innerHtml = '', size = 96, stroke = 8, cls = '') {
  const p = Math.max(0, Math.min(100, Number(percent) || 0));
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  return `<div class="ring ${cls}" style="width:${size}px;height:${size}px">
    <svg viewBox="0 0 ${size} ${size}" aria-hidden="true">
      <circle class="ring-track" cx="${size / 2}" cy="${size / 2}" r="${r}" stroke-width="${stroke}" fill="none"/>
      <circle class="ring-fill" cx="${size / 2}" cy="${size / 2}" r="${r}" stroke-width="${stroke}" fill="none"
        stroke-dasharray="${c.toFixed(2)}" stroke-dashoffset="${(c * (1 - p / 100)).toFixed(2)}" transform="rotate(-90 ${size / 2} ${size / 2})"/>
    </svg>
    <div class="ring-inner">${innerHtml}</div>
  </div>`;
}

export const MOODS = [
  { value: 1, label: 'Low', color: '#8d8aa8' },
  { value: 2, label: 'Tender', color: '#7e9ab0' },
  { value: 3, label: 'Okay', color: '#c2a36b' },
  { value: 4, label: 'Good', color: '#83a07a' },
  { value: 5, label: 'Bright', color: '#d08c5c' }
];

export function moodFace(level, size = 22) {
  const l = Math.max(1, Math.min(5, Number(level) || 3));
  const mouths = { 1: 'M8.3 16.2 Q12 12.4 15.7 16.2', 2: 'M8.8 15.6 Q12 13.8 15.2 15.6', 3: 'M9 15.2 H15', 4: 'M8.8 14.2 Q12 17.8 15.2 14.2', 5: 'M8.2 13.8 Q12 18.8 15.8 13.8' };
  const eyes = l === 5
    ? '<path d="M8.2 10.2q1.4-1.6 2.8 0M13 10.2q1.4-1.6 2.8 0"/>'
    : l === 1
      ? '<circle cx="9.4" cy="10.2" r=".9" fill="currentColor" stroke="none"/><circle cx="14.6" cy="10.2" r=".9" fill="currentColor" stroke="none"/><path d="M7.8 8.2l2.4.8M16.2 8.2l-2.4.8"/>'
      : '<circle cx="9.4" cy="10.2" r=".95" fill="currentColor" stroke="none"/><circle cx="14.6" cy="10.2" r=".95" fill="currentColor" stroke="none"/>';
  return `<svg class="mood-face" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><g>${eyes}</g><path d="${mouths[l]}"/></svg>`;
}

export function moodMeta(value) {
  return MOODS.find((m) => m.value === Number(value)) || MOODS[2];
}

export function catPill(key, map = CATEGORY_META, extra = '') {
  const meta = map[key] || { label: key || 'Other', color: '#9a8d82', icon: 'more' };
  return `<span class="cat-pill ${extra}" style="--cat:${meta.color}">${icon(meta.icon, 'ic-xs')}<span>${esc(meta.label)}</span></span>`;
}

export function emptyState(iconName, title, text, btnLabel = '', action = '', actionView = '') {
  return `<div class="empty-state">
    <div class="empty-icon">${icon(iconName)}</div>
    <h3>${esc(title)}</h3>
    <p>${esc(text)}</p>
    ${btnLabel ? `<button class="btn btn-soft btn-sm" data-action="${esc(action)}" ${actionView ? `data-view="${esc(actionView)}"` : ''}>${esc(btnLabel)}</button>` : ''}
  </div>`;
}

/* ============================================================
   TODAY WIDGETS
   ============================================================ */
export function widgetHiddenSet(profile, view = 'today') {
  const allowed = Object.prototype.hasOwnProperty.call(VIEW_WIDGET_IDS, view) ? VIEW_WIDGET_IDS[view] : [];
  if (!allowed.length) return new Set();
  if (view === 'today' && profile && Array.isArray(profile.todayHidden)) {
    return new Set(profile.todayHidden.filter((id) => allowed.includes(id)));
  }
  const map = profile && profile.widgetHidden && typeof profile.widgetHidden === 'object' && !Array.isArray(profile.widgetHidden) ? profile.widgetHidden : {};
  const picked = Array.isArray(map[view]) ? map[view] : [];
  return new Set(picked.filter((id) => allowed.includes(id)));
}
export function widgetShownCount(profile, view = 'today') {
  const hidden = widgetHiddenSet(profile, view);
  const list = Object.prototype.hasOwnProperty.call(VIEW_WIDGETS, view) ? VIEW_WIDGETS[view] : [];
  return list.filter((w) => !hidden.has(w.id)).length;
}
export function widgetListHtml(profile, view = 'today') {
  const list = Object.prototype.hasOwnProperty.call(VIEW_WIDGETS, view) ? VIEW_WIDGETS[view] : [];
  const hidden = widgetHiddenSet(profile, view);
  const action = view === 'today' ? 'today-widget-toggle' : 'view-widget-toggle';
  return list.map((w) => {
    const on = !hidden.has(w.id);
    return `<button type="button" class="today-widget-row ${on ? 'on' : 'off'}" data-action="${action}" data-view="${view}" data-widget="${w.id}" aria-pressed="${on}">
      <span class="today-widget-ico" aria-hidden="true">${icon(w.icon, 'ic-sm')}</span>
      <span class="today-widget-copy"><strong>${esc(w.name)}</strong><small>${esc(w.hint)}</small></span>
      <span class="today-widget-switch" aria-hidden="true"><i></i></span>
    </button>`;
  }).join('');
}
export function widgetGate(profile, view) {
  const ids = Object.prototype.hasOwnProperty.call(VIEW_WIDGET_IDS, view) ? VIEW_WIDGET_IDS[view] : [];
  const hidden = widgetHiddenSet(profile, view);
  return {
    hidden,
    show: (id) => ids.includes(id) && !hidden.has(id),
    allHidden: ids.length > 0 && ids.every((id) => hidden.has(id)),
    shown: ids.filter((id) => !hidden.has(id)).length,
    total: ids.length
  };
}
export function widgetEmptyHtml(view) {
  const title = Object.prototype.hasOwnProperty.call(VIEW_TITLES, view) ? VIEW_TITLES[view] : 'this';
  return `<section class="card page-empty-widgets" data-widget-empty>${emptyState('settings', `A clean ${title} page`, 'Every widget is hidden. Bring back the ones you use, or keep just the page header and quick actions.', 'Choose widgets', 'open-view-widgets', view)}</section>`;
}
function todayHiddenSet(profile) {
  return widgetHiddenSet(profile, 'today');
}
export function todayWidgetShownCount(profile) {
  return widgetShownCount(profile, 'today');
}
export function todayWidgetListHtml(profile) {
  return widgetListHtml(profile, 'today');
}

/* ============================================================
   SHELL
   ============================================================ */
export function renderShell(state, ui, contentHtml = '') {
  const view = ui.view || 'today';
  const profile = state.profile;
  const level = getLevelInfo(state.xp);
  const streak = computeStreak(state);
  const initial = (profile.name || 'M').trim().charAt(0).toUpperCase() || 'M';
  const now = new Date();
  const daypart = daypartOf(now);
  const clockNow = clockText(now);

  const sideNav = NAV_GROUPS.map((group) => `
    <div class="nav-group">
      ${group.label ? `<div class="nav-label">${esc(group.label)}</div>` : ''}
      ${group.items.map((item) => {
        if (item.action) {
          return `<button class="nav-item" data-action="${item.action}">${icon(item.icon)}<span>${esc(item.label)}</span></button>`;
        }
        const active = view === item.view;
        const badge = item.view === 'todos' ? (state.tasks || []).filter((t) => !t.done).length : 0;
        return `<button class="nav-item ${active ? 'active' : ''}" data-action="nav" data-view="${item.view}" ${active ? 'aria-current="page"' : ''}>
          ${icon(item.icon)}<span>${esc(item.label)}</span>${badge ? `<span class="nav-badge">${badge}</span>` : ''}
        </button>`;
      }).join('')}
    </div>`).join('');

  const mobileTabs = [
    { view: 'today', label: 'Today', icon: 'today' },
    { view: 'habits', label: 'Habits', icon: 'habits' },
    { view: 'gym', label: 'Gym', icon: 'gym' },
    { view: 'study', label: 'Study', icon: 'study' }
  ];
  const moreActive = ['insights', 'calendar', 'todos', 'goals', 'journal', 'books', 'music', 'money', 'notes', 'web', 'settings'].includes(view);

  const moreSheet = ui.moreOpen ? `
    <div class="sheet-backdrop" data-action="close-more"></div>
    <div class="more-sheet" role="dialog" aria-modal="true" aria-label="More sections">
      <div class="sheet-handle"></div>
      <div class="sheet-head"><h3>More of your space</h3><button class="icon-btn" data-action="close-more" aria-label="Close">${icon('close')}</button></div>
      <div class="more-grid">
        ${[
          ['insights', 'Insights', 'chart'], ['calendar', 'Calendar', 'calendar'], ['todos', 'To-dos', 'todo'], ['goals', 'Goals', 'target'],
          ['journal', 'Journal', 'journal'], ['books', 'Books', 'books'], ['music', 'Music', 'music'], ['money', 'Money', 'money'],
          ['notes', 'Notes', 'notes'], ['web', 'Web', 'globe'], ['settings', 'Settings', 'settings']
        ].map(([v, l, ic]) => `<button class="more-item ${view === v ? 'active' : ''}" data-action="nav" data-view="${v}"><span class="more-ico">${icon(ic)}</span><span>${l}</span></button>`).join('')}
        <button class="more-item" data-action="open-search"><span class="more-ico">${icon('search')}</span><span>Search</span></button>
        <button class="more-item" data-action="install-app"><span class="more-ico">${icon('download')}</span><span>Install app</span></button>
        <button class="more-item" data-action="open-reset"><span class="more-ico">${icon('reset')}</span><span>Weekly reset</span></button>
        <button class="more-item" data-action="open-trophies"><span class="more-ico">${icon('trophy')}</span><span>Garden & trophies</span></button>
      </div>
    </div>` : '';

  return `
    <aside class="sidebar" aria-label="Main navigation">
      <button class="brand" data-action="nav" data-view="today" aria-label="Meadow home">
        <span class="brand-mark">${icon('logo')}</span>
        <span class="brand-text"><span class="brand-name">Meadow</span><span class="brand-sub">life, gently tended</span></span>
      </button>
      <nav class="side-nav">${sideNav}</nav>
      <button class="side-level" data-action="open-trophies" aria-label="Open your garden and trophies">
        <div class="side-level-top">
          <span class="level-badge">${icon(level.icon)}</span>
          <span class="side-level-text"><span class="eyebrow">Your garden</span><strong>Level ${level.number} · ${esc(level.name)}</strong></span>
          <span class="side-level-xp">${icon('sparkle', 'ic-xs')} ${fmtNum(level.xp)}</span>
        </div>
        <div class="progress-bar sm"><span style="width:${level.progress}%"></span></div>
        <span class="side-level-next">${level.next ? `${fmtNum(level.toNext)} XP to ${esc(level.next.name)}` : 'In full bloom — keep tending.'}</span>
      </button>
    </aside>

    <div class="app-main">
      <header class="topbar">
        <button class="mobile-brand" data-action="nav" data-view="today" aria-label="Meadow home">
          <span class="brand-mark sm">${icon('logo')}</span><span class="brand-name">Meadow</span>
        </button>
        <div class="topbar-date clock-capsule" data-live-clock data-daypart="${daypart.id}" title="${esc(daypart.label)} · ${esc(longDateText(now))}">
          <span class="clock-orb" aria-hidden="true" data-daypart-orb data-icon="${daypart.icon}">${icon(daypart.icon, 'ic-sm')}</span>
          <span class="clock-copy"><span class="clock-date" data-clock-date>${esc(longDateText(now))}</span><span class="clock-time"><i class="clock-pulse" aria-hidden="true"></i><span data-clock-time>${esc(clockNow)}</span><small data-clock-label>${esc(daypart.label)}</small></span></span>
        </div>
        <div class="topbar-actions">
          <button class="top-pill theme-pill" data-action="cycle-theme" title="Switch theme" aria-label="Switch colour theme">${icon('palette', 'ic-sm')}<span class="hide-sm">${esc(THEMES.find((t) => t.id === profile.theme)?.name || 'Cream')}</span></button>
          <button class="top-pill streak-pill" data-action="open-trophies" title="Your soft streak">${icon('flame', 'ic-sm')}<span>${streak} ${streak === 1 ? 'day' : 'days'}</span><span class="streak-ember" aria-hidden="true"><i></i><i></i><i></i></span></button>
          <button class="top-pill xp-pill" data-action="open-trophies" title="Experience points and level">${icon('sparkle', 'ic-sm')}<span id="topbar-xp">${fmtNum(state.xp)} XP</span></button>
          <button class="top-pill search-pill" data-action="open-search" title="Search your planner (Ctrl+K or /)" aria-label="Search your planner">${icon('search', 'ic-sm')}<span class="hide-sm">Search</span></button>
          ${ui.installReady && !ui.installStandalone ? `<button class="top-pill install-pill" data-action="install-app" title="Install Meadow on this device" aria-label="Install Meadow">${icon('download', 'ic-sm')}<span>Install</span></button>` : ''}
          <button class="top-add" data-action="open-quick-add" aria-label="Quick add">${icon('plus', 'ic-sm')}<span class="hide-sm">Quick add</span></button>
          <button class="avatar" data-action="nav" data-view="settings" aria-label="Profile and settings">${esc(initial)}</button>
        </div>
      </header>
      <main id="main-content" class="view-root" data-view="${esc(view)}" tabindex="-1">
        ${contentHtml || renderToday(state, ui)}
      </main>
    </div>

    <nav class="mobile-nav" aria-label="Mobile navigation">
      ${mobileTabs.map((t) => `<button class="mobile-tab ${view === t.view ? 'active' : ''}" data-action="nav" data-view="${t.view}" ${view === t.view ? 'aria-current="page"' : ''}>${icon(t.icon)}<span>${t.label}</span></button>`).join('')}
      <button class="mobile-tab ${moreActive ? 'active' : ''}" data-action="open-more" aria-haspopup="dialog" aria-expanded="${ui.moreOpen ? 'true' : 'false'}" ${moreActive ? 'aria-current="page"' : ''}>${icon('more')}<span>More</span></button>
    </nav>
    ${moreSheet}
  `;
}

function pageHead(eyebrow, title, subtitle, actionsHtml = '', view = '') {
  const widgetBtn = view && view !== 'today'
    ? `<button class="btn btn-soft btn-sm page-widgets-btn" type="button" data-action="open-view-widgets" data-view="${esc(view)}" title="Choose widgets on ${esc(title)}">${icon('settings', 'ic-sm')} Widgets</button>`
    : '';
  const allActions = `${actionsHtml || ''}${widgetBtn}`;
  return `<div class="page-head">
    <div class="page-head-copy"><div class="eyebrow">${esc(eyebrow)}</div><h1>${title}</h1><p>${esc(subtitle)}</p></div>
    ${allActions ? `<div class="page-actions">${allActions}</div>` : ''}
  </div>`;
}
export { pageHead };

/* ============================================================
   DAILY PRODUCTIVITY SCORE (Today card)
   ============================================================ */
function scoreDateLabel(key, today) {
  if (key === today) return 'Today';
  const sameYear = key.slice(0, 4) === today.slice(0, 4);
  return fmtDate(key, sameYear ? { weekday: 'short', month: 'short', day: 'numeric' } : { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
}
function scoreWeekRangeLabel(keys) {
  const a = keys[0], b = keys[6];
  const sameMonth = a.slice(0, 7) === b.slice(0, 7);
  const sameYear = a.slice(0, 4) === b.slice(0, 4);
  const yearTail = sameYear ? '' : `, ${b.slice(0, 4)}`;
  if (sameMonth) return `${fmtDate(a, { month: 'short', day: 'numeric' })} – ${fmtDate(b, { day: 'numeric' })}${yearTail}`;
  return `${fmtDate(a, { month: 'short', day: 'numeric' })} – ${fmtDate(b, { month: 'short', day: 'numeric' })}${yearTail}`;
}
function scoreCtaAttrs(cta) {
  if (!cta) return '';
  if (cta.action === 'nav') return `data-action="nav" data-view="${esc(cta.view || 'today')}"`;
  return `data-action="${esc(cta.action)}"`;
}

function scoreCardHtml(state, ui, todayDetail, todayBoost) {
  const today = todayKey();
  const stored = ui.scoreDaySetOn === today && /^\d{4}-\d{2}-\d{2}$/.test(String(ui.scoreDay || '')) ? ui.scoreDay : '';
  const selected = stored && stored <= today ? stored : today;
  const weekStart = startOfWeek(parseDateKey(selected));
  const keys = Array.from({ length: 7 }, (_, i) => dateKey(addDays(weekStart, i)));
  const isCurrentWeek = dateKey(weekStart) === dateKey(startOfWeek(parseDateKey(today)));
  const selectedIsToday = selected === today;
  const detail = selectedIsToday ? todayDetail : dailyScore(state, selected);
  const boost = selectedIsToday ? (todayBoost || scoreBoost(detail)) : null;
  const tier = detail.tier;
  const next = detail.nextTier;
  const R = 56, STROKE = 9, C = 2 * Math.PI * R;
  const offset = C * (1 - clampScore(detail.score) / 100);
  const tierIdx = Math.max(0, SCORE_TIERS.findIndex((t) => t.key === tier.key));
  const ladder = SCORE_TIERS.map((t, i) => `<i class="${i <= tierIdx ? 'on' : ''}${t.key === tier.key ? ' now' : ''}" style="--dot:${t.color}" title="${esc(t.name)} · ${t.min}+"></i>`).join('');

  const daysHtml = keys.map((k, i) => {
    const d = k === today ? todayDetail : dailyScore(state, k);
    const future = k > today;
    const isSel = k === selected;
    const label = fmtDate(k, { weekday: 'long', month: 'short', day: 'numeric' });
    const aria = future ? `${label}, not here yet` : `${label}: ${d.score} out of 100, ${d.tier.name}`;
    return `<button type="button" class="score-day ${isSel ? 'selected' : ''} ${k === today ? 'today' : ''} ${future ? 'future' : ''} ${d.hasActivity ? 'active' : ''}" data-action="score-select-day" data-date="${k}" ${future ? 'disabled' : ''} aria-pressed="${isSel}" aria-label="${esc(aria)}">
      <span class="score-day-name">${'MTWTFSS'[i]}</span>
      <span class="score-day-meter" aria-hidden="true"><i style="height:${future ? 0 : Math.max(8, d.score)}%;--tier:${d.tier.color}"></i></span>
      <span class="score-day-num">${future ? '·' : d.score}</span>
    </button>`;
  }).join('');

  const partsHtml = detail.parts.map((p) => {
    const excluded = !p.max;
    const pctVal = p.max ? Math.round((p.points / p.max) * 100) : 0;
    const full = p.max && p.points >= p.max;
    return `<div class="score-part ${full ? 'full' : ''} ${excluded ? 'excluded' : ''}" style="--pc:${p.color}">
      <span class="score-part-ico">${icon(p.icon, 'ic-sm')}</span>
      <div class="score-part-main">
        <div class="score-part-top"><strong>${esc(p.label)}</strong><span class="score-part-pts">${excluded ? '—' : `${p.points}<small>/${p.max}</small>`}</span></div>
        <div class="score-part-bar"><span style="width:${pctVal}%"></span></div>
        <small class="score-part-detail">${esc(p.detail)}</small>
      </div>
    </div>`;
  }).join('');

  let noteHtml = '';
  if (boost) {
    noteHtml = `<div class="score-boost">
      <div class="score-boost-copy"><span class="eyebrow">Next best move</span><strong>+${boost.points} point${boost.points === 1 ? '' : 's'} <span>· ${esc(boost.label)}</span></strong></div>
      <button class="btn btn-primary btn-sm" ${scoreCtaAttrs(boost.cta)}>${icon(boost.icon, 'ic-sm')} ${esc(boost.button)}</button>
    </div>`;
  } else if (detail.score >= 100 && selectedIsToday) {
    noteHtml = `<div class="score-complete">${icon('flower', 'ic-sm')} Every part of today is tended. Beautiful work.</div>`;
  } else if (!selectedIsToday && detail.hasActivity) {
    noteHtml = `<div class="score-past-note">${icon('feather', 'ic-xs')} A day to look back on. Pick Today to see your next best move.</div>`;
  } else if (!selectedIsToday) {
    noteHtml = `<div class="score-past-note">${icon('moon', 'ic-xs')} A quiet day with nothing logged. Rest counts too.</div>`;
  }

  return `<section class="card score-card ${selectedIsToday ? 'is-today' : ''}" data-score-card data-score-selected="${selected}" style="--tier:${tier.color}">
    <div class="score-main-grid">
      <div class="score-dial-col">
        <div class="score-dial">
          <span class="score-dial-glow" aria-hidden="true"></span>
          <button type="button" class="score-ring-btn" data-action="score-cheer" aria-label="Productivity score for ${esc(scoreDateLabel(selected, today))}: ${detail.score} out of 100, ${esc(tier.name)}. Tap for a cheer." title="Tap for a cheer">
            <svg class="score-ring-svg" viewBox="0 0 140 140" aria-hidden="true">
              <circle class="score-ring-track" cx="70" cy="70" r="${R}" stroke-width="${STROKE}" fill="none"/>
              <circle class="score-ring-fill" cx="70" cy="70" r="${R}" stroke-width="${STROKE}" fill="none" stroke-linecap="round" transform="rotate(-90 70 70)" style="--c:${C.toFixed(2)};--off:${offset.toFixed(2)};color:${tier.color}"/>
            </svg>
            <span class="score-ring-center"><strong data-score-num="${detail.score}">${detail.score}</strong><span>/ 100</span></span>
          </button>
        </div>
        <span class="score-tier-badge">${icon(tier.icon, 'ic-xs')} ${esc(tier.name)}</span>
      </div>
      <div class="score-copy">
        <span class="eyebrow">${icon('sparkle', 'ic-xs')} Daily productivity score</span>
        <h2 class="serif">${selectedIsToday ? 'Today’s momentum' : esc(scoreDateLabel(selected, today))}</h2>
        <p class="score-line">${esc(tier.message)}</p>
        <div class="score-ladder-row">
          <span class="score-ladder" aria-hidden="true">${ladder}</span>
          <span class="score-next-text">${next ? `<strong>${detail.pointsToNext}</strong> point${detail.pointsToNext === 1 ? '' : 's'} to <strong>${esc(next.name)}</strong>` : 'Top tier reached'}</span>
        </div>
        ${noteHtml}
        ${detail.normalized ? `<p class="score-fine">${icon('info', 'ic-xs')} Habits are left out until you add a ritual. <button type="button" class="text-btn" data-action="add-habit">Add a ritual</button></p>` : ''}
      </div>
      <div class="score-parts" aria-label="How this score adds up">${partsHtml}</div>
    </div>
    <div class="score-week">
      <div class="score-week-head">
        <span class="eyebrow">${icon('calendar', 'ic-xs')} ${isCurrentWeek ? 'This week' : esc(scoreWeekRangeLabel(keys))}</span>
        ${selectedIsToday ? '' : `<button type="button" class="text-btn score-back-today" data-action="score-select-day" data-date="${today}">Back to today ${icon('arrowRight', 'ic-xs')}</button>`}
      </div>
      <div class="score-week-row">
        <button type="button" class="icon-btn sm score-week-nav" data-action="score-week" data-dir="-1" aria-label="Previous week">${icon('chevronLeft', 'ic-sm')}</button>
        <div class="score-week-days" role="group" aria-label="Days of this week">${daysHtml}</div>
        <button type="button" class="icon-btn sm score-week-nav" data-action="score-week" data-dir="1" aria-label="Next week" ${isCurrentWeek ? 'disabled' : ''}>${icon('chevronRight', 'ic-sm')}</button>
      </div>
    </div>
  </section>`;
}
function clampScore(v) { return Math.max(0, Math.min(100, Number(v) || 0)); }

/* ============================================================
   TODAY
   ============================================================ */
export function renderToday(state, ui) {
  const today = todayKey();
  const profile = state.profile;
  const level = getLevelInfo(state.xp);
  const streak = computeStreak(state);
  const now = new Date();
  const daypart = daypartOf(now);
  const nameHtml = profile.name ? esc(profile.name) : 'friend';
  const tasksToday = (state.tasks || []).filter((t) => t.due === today);
  const eventsToday = (state.events || []).filter((e) => e.date === today).sort((a, b) => (a.start || '99').localeCompare(b.start || '99'));
  const habits = state.habits || [];
  const habitsDone = habits.filter((h) => habitDone(h, today)).length;
  const workoutToday = (state.workouts || []).some((w) => w.date === today);
  const journalToday = (state.journal || []).some((j) => j.date === today);
  const doneToday = tasksToday.filter((t) => t.done).length + habitsDone + (workoutToday ? 1 : 0) + (journalToday ? 1 : 0);
  const missedToday = missedOnDay(state, today).length;
  const totalToday = tasksToday.length + missedToday + habits.length + 2;
  const rhythmPct = pct(doneToday, totalToday);
  const week = weekKeys(now);

  // Unified schedule: events and timed tasks together.
  const schedule = [
    ...eventsToday.map((e) => ({ kind: 'event', time: e.start || '99:99', item: e })),
    ...tasksToday.map((t) => ({ kind: 'task', time: t.time || '99:98', item: t }))
  ].sort((a, b) => a.time.localeCompare(b.time));

  const scheduleHtml = schedule.length ? schedule.map((row) => {
    const it = row.item;
    if (row.kind === 'event') {
      const meta = CATEGORY_META[it.category] || CATEGORY_META.personal;
      return `<button class="timeline-row event-row" data-action="edit-event" data-id="${esc(it.id)}" style="--cat:${meta.color}">
        <span class="tl-time">${esc(timeLabel(it.start) || 'Anytime')}</span>
        <span class="tl-rail"><span class="tl-dot"></span></span>
        <span class="tl-body"><span class="tl-title">${esc(it.title)}</span><span class="tl-sub">${esc([meta.label, it.location].filter(Boolean).join(' · '))}</span></span>
        ${icon('chevronRight', 'ic-xs tl-arrow')}
      </button>`;
    }
    const meta = TASK_CATEGORIES[it.category] || { label: it.category, color: '#b96f52' };
    return `<div class="timeline-row task-row-mini ${it.done ? 'done' : ''}" style="--cat:${meta.color}">
      <span class="tl-time">${it.time ? esc(timeLabel(it.time)) : 'Anytime'}</span>
      <span class="tl-rail"><span class="tl-dot square"></span></span>
      <span class="tl-body"><span class="tl-title">${esc(it.title)}</span><span class="tl-sub">To-do · ${esc(meta.label)}</span></span>
      <button class="todo-check sm ${it.done ? 'done' : ''}" data-action="toggle-task" data-id="${esc(it.id)}" aria-label="${it.done ? 'Mark not done' : 'Mark done'}: ${esc(it.title)}">${it.done ? icon('check', 'ic-xs') : ''}</button>
    </div>`;
  }).join('') : emptyState('calendar', 'A little room today', 'Nothing is scheduled yet. Leave it spacious, or add one thing that matters.');

  const ritualsHtml = habits.length ? habits.map((h) => {
    const done = habitDone(h, today);
    const hs = habitStreak(h);
    const wc = habitWeekCount(h, weekKeys(now));
    return `<div class="ritual-row ${done ? 'done' : ''}">
      <span class="ritual-ico" style="--hc:${h.color}">${icon(h.icon)}</span>
      <span class="ritual-body"><span class="ritual-name">${esc(h.name)}</span><span class="ritual-sub">${hs > 0 ? `${hs}-day streak` : 'A fresh start'} · ${wc}/${h.targetPerWeek} this week</span></span>
      <button class="habit-check ${done ? 'done' : ''}" data-action="toggle-habit" data-id="${esc(h.id)}" data-date="${today}" aria-label="${done ? 'Undo' : 'Complete'} ${esc(h.name)}">${done ? icon('check', 'ic-sm') : ''}</button>
    </div>`;
  }).join('') : emptyState('habits', 'Plant a small ritual', 'Habits are the tiny things you come back to. Start with one.', 'Add a ritual', 'add-habit');

  // Gym snapshot
  const ww = weekWorkouts(state.workouts || [], now);
  const gymGoal = profile.weeklyGymGoal || 4;
  const gymPct = pct(ww.length, gymGoal);
  const lastWorkout = [...(state.workouts || [])].sort((a, b) => b.date.localeCompare(a.date))[0];
  const workoutDays = new Set(ww.map((w) => w.date));
  const gymDots = weekKeys(now).map((k, i) => `<span class="week-dot ${workoutDays.has(k) ? 'on' : ''} ${k === today ? 'today' : ''}" title="${fmtDate(k, { weekday: 'long' })}"><i></i><small>${'MTWTFSS'[i]}</small></span>`).join('');

  // Study snapshot
  const studyMin = weekStudyMinutes(state.studySessions || [], now);
  const studyGoal = profile.weeklyStudyGoal || 300;
  const studyPct = pct(studyMin, studyGoal);
  const bars = buildWeekBarData(state.studySessions || [], now);
  const barsHtml = bars.map((b) => `<span class="mini-bar-col ${b.today ? 'today' : ''}" title="${b.value} min"><i style="height:${b.value ? Math.max(12, b.height) : 6}%"></i><small>${b.label}</small></span>`).join('');

  // To-dos
  const openTasks = (state.tasks || []).filter((t) => !t.done).sort((a, b) => {
    const ad = a.due || '9999', bd = b.due || '9999';
    if (ad !== bd) return ad.localeCompare(bd);
    return (a.time || '99').localeCompare(b.time || '99');
  });
  const topTasks = openTasks.slice(0, 4);
  const tasksHtml = topTasks.length ? topTasks.map((t) => {
    const meta = { study: ['Study', '#6c86a3'], gym: ['Gym', '#71875f'], health: ['Health', '#5d9284'], personal: ['Personal', '#b96f52'], admin: ['Admin', '#8c8177'] }[t.category] || ['Personal', '#b96f52'];
    const overdue = t.due && t.due < today;
    return `<div class="todo-row" style="--cat:${meta[1]}">
      <button class="todo-check" data-action="toggle-task" data-id="${esc(t.id)}" aria-label="Complete ${esc(t.title)}">${icon('check', 'ic-xs')}</button>
      <div class="todo-main"><span class="todo-title">${esc(t.title)}</span><span class="todo-meta"><i class="dot"></i>${meta[0]}${t.due ? ` · <span class="${overdue ? 'text-danger' : ''}">${overdue ? 'Overdue' : relativeDay(t.due)}</span>` : ''}${TASK_RECURRENCE[t.recurrence] ? ` · ${esc(TASK_RECURRENCE[t.recurrence])}` : ''}</span></div>
      ${t.priority === 'high' ? '<span class="prio-pill high">High</span>' : ''}
      <button class="icon-btn xs task-miss-btn" data-action="miss-task" data-id="${esc(t.id)}" aria-label="Mark as missed: ${esc(t.title)}" title="Mark as missed">${icon('missed', 'ic-xs')}</button>
      <button class="icon-btn xs" data-action="edit-task" data-id="${esc(t.id)}" aria-label="Edit task">${icon('edit', 'ic-xs')}</button>
    </div>`;
  }).join('') : emptyState('todo', 'All clear', 'Nothing waiting on you right now. Enjoy the open space.');

  // Today's Big 3: up to three tasks picked to matter most today.
  const big3 = (state.tasks || []).filter((t) => t.top3Date === today).slice(0, 3);
  const big3Done = big3.filter((t) => t.done).length;
  const big3Heading = !big3.length ? 'What would make today feel like enough?'
    : big3Done === big3.length ? (big3.length === 3 ? 'All three, done. Lovely.' : 'Picked and done. Lovely.')
      : big3Done ? `${big3Done} of ${big3.length} done — keep going gently.`
        : big3.length === 3 ? 'Three things that matter most today.' : 'A gentle start to the day.';
  const big3Btn = big3.length === 3 ? 'Edit Big 3' : big3.length ? 'Add or change' : 'Pick your Big 3';
  const big3Html = `<section class="card big3-card ${big3.length ? 'has-picks' : ''}">
    <div class="big3-head">
      <div class="big3-head-copy">
        <span class="eyebrow">${icon('star', 'ic-xs')} Today's Big 3</span>
        <h2 class="serif">${esc(big3Heading)}</h2>
        ${big3.length ? '' : '<p>Pick up to three things. Everything else can wait its turn.</p>'}
      </div>
      <div class="big3-head-side">
        ${big3.length ? `<span class="soft-count">${big3Done} / ${big3.length} done</span>` : ''}
        <button class="btn ${big3.length ? 'btn-soft' : 'btn-primary'} btn-sm" data-action="open-big3">${icon(big3.length ? 'edit' : 'plus', 'ic-xs')} ${big3Btn}</button>
      </div>
    </div>
    ${big3.length ? `<div class="big3-list">${big3.map((t, i) => {
      const meta = TASK_CATEGORIES[t.category] || { label: 'Personal', color: '#b96f52' };
      return `<div class="big3-row ${t.done ? 'done' : ''}" style="--cat:${meta.color}">
        <span class="big3-num">${i + 1}</span>
        <button class="todo-check ${t.done ? 'done' : ''}" data-action="toggle-task" data-id="${esc(t.id)}" aria-label="${t.done ? 'Mark not done' : 'Complete'}: ${esc(t.title)}">${t.done ? icon('check', 'ic-xs') : ''}</button>
        <div class="big3-main"><span class="big3-title">${esc(t.title)}</span><span class="big3-meta">${esc(meta.label)}${t.time ? ` · ${esc(timeLabel(t.time))}` : ''}${t.due && t.due < today ? ' · Overdue' : ''}</span></div>
        <button class="icon-btn xs big3-star on" data-action="big3-toggle" data-id="${esc(t.id)}" aria-label="Remove from today's Big 3" title="Remove from today's Big 3">${icon('star', 'ic-xs')}</button>
      </div>`;
    }).join('')}</div>` : `<div class="big3-slots" aria-hidden="true"><span>1</span><span>2</span><span>3</span></div>`}
  </section>`;

  const todayEntry = (state.journal || []).find((j) => j.date === today);
  const moodColor = todayEntry ? moodMeta(todayEntry.mood).color : '#c2a36b';
  const promptList = ['What made today feel lighter?', 'What is one thing you want to remember?', 'Where did you give yourself grace today?', 'What are you looking forward to?'];
  const prompt = promptList[now.getDate() % promptList.length];
  const moodButtons = MOODS.map((m) => `<button class="mood-btn ${todayEntry && todayEntry.mood === m.value ? 'selected' : ''}" data-action="quick-mood" data-mood="${m.value}" aria-label="Mood: ${m.label}" style="--mood:${m.color}">${moodFace(m.value, 26)}<span>${m.label}</span></button>`).join('');

  // Daily productivity score + living hero art
  const todayScore = dailyScore(state, today);
  const todayBoost = scoreBoost(todayScore);
  const hiddenWidgets = todayHiddenSet(profile);
  const showWidget = (id) => !hiddenWidgets.has(id);
  const allWidgetsHidden = TODAY_WIDGETS.every((w) => hiddenWidgets.has(w.id));
  const artId = HERO_ART_IDS.includes(profile.heroArt) ? profile.heroArt : 'meadow';
  const artOpt = HERO_ART_OPTIONS.find((o) => o.id === artId) || HERO_ART_OPTIONS[0];
  const artLit = Math.min(8, Math.max(doneToday > 0 ? 1 : 0, Math.round((rhythmPct / 100) * 8)));
  const artHint = artId === 'constellation'
    ? (doneToday > 0 ? `${artLit} of 8 stars · tap to add` : 'Tap a star to light it')
    : artOpt.tip;
  const artAria = `${artOpt.alt}. ${artOpt.hint} Today: ${rhythmPct}% of your rhythm done.`;
  const heroParts = todayScore.parts.map((p) => (p.max ? (p.points / p.max).toFixed(2) : '0')).join(',');

  return `
    <div class="view-wrap today-view">
      ${!profile.welcomeDismissed ? `<div class="welcome-banner">
        <span class="wb-ico">${icon('leaf')}</span>
        <p><strong>Welcome to Meadow.</strong> This planner is filled with a sample week so you can look around. Keep it as a demo, or start with a blank page.</p>
        <div class="wb-actions"><button class="btn btn-soft btn-xs" data-action="start-fresh-prompt">Start fresh</button><button class="icon-btn xs" data-action="dismiss-welcome" aria-label="Dismiss welcome">${icon('close', 'ic-xs')}</button></div>
      </div>` : ''}

      <section class="hero hero-live" data-daypart="${daypart.id}">
        <div class="hero-aura" aria-hidden="true"><span class="aura-blob b1"></span><span class="aura-blob b2"></span><span class="aura-blob b3"></span><span class="aura-star s1"></span><span class="aura-star s2"></span><span class="aura-star s3"></span><span class="aura-star s4"></span><span class="aura-star s5"></span></div>
        <div class="hero-copy">
          <div class="hero-eyebrow-row">
            <div class="eyebrow" data-hero-date>${esc(fmtLongDate(today))}</div>
            <span class="daypart-chip"><span class="daypart-chip-ico" data-daypart-chip-icon data-icon="${daypart.icon}" aria-hidden="true">${icon(daypart.icon, 'ic-xs')}</span> <span data-daypart-chip-label>${esc(daypart.label)}</span></span>
          </div>
          <h1><span data-hero-greeting>${esc(greeting(now))}</span>, <em>${nameHtml}</em>.</h1>
          <p class="hero-lead">A little progress is still progress. Here is the shape of your day — take what helps and leave the rest.</p>
          <div class="hero-actions">
            <button class="btn btn-primary" data-action="go-focus">${icon('play', 'ic-sm')} Start focusing</button>
            <button class="btn btn-soft" data-action="open-quick-add">${icon('plus', 'ic-sm')} Add something</button>
            <button class="btn btn-soft hero-widgets-btn" data-action="open-today-widgets" title="Choose what shows on Today">${icon('settings', 'ic-sm')} Customize</button>
          </div>
          <div class="hero-momentum-row">
            <div class="hero-rhythm">
              <div class="hero-rhythm-copy"><span class="eyebrow">Today's rhythm</span><strong>${doneToday} of ${totalToday} little things</strong></div>
              <div class="progress-bar w-32"><span style="width:${rhythmPct}%"></span></div>
              <span class="hero-rhythm-pct">${rhythmPct}%</span>
            </div>
            ${showWidget('score') ? `<button type="button" class="hero-score-pill" data-action="score-jump" style="--tier:${todayScore.tier.color};--pct:${todayScore.score}%" aria-label="Today's productivity score: ${todayScore.score} out of 100, ${esc(todayScore.tier.name)}. Jump to the score breakdown.">
              <span class="hero-score-dot" aria-hidden="true"><strong>${todayScore.score}</strong></span>
              <span class="hero-score-pill-copy"><span class="eyebrow">Momentum</span><strong>${esc(todayScore.tier.name)} ${icon('arrowRight', 'ic-xs')}</strong></span>
            </button>` : ''}
          </div>
        </div>
        <div class="hero-art" data-hero-art="${artId}" data-hero-progress="${rhythmPct}" data-hero-done="${doneToday}" data-hero-total="${totalToday}" data-hero-parts="${heroParts}">
          <canvas class="hero-canvas" data-hero-canvas role="img" aria-label="${esc(artAria)}"></canvas>
          <div class="hero-art-bar">
            <span class="hero-art-badge">${icon(artOpt.icon, 'ic-xs')} ${esc(artOpt.name)}</span>
            <span class="hero-art-hint" data-hero-hint>${icon('sparkle', 'ic-xs')} <span>${esc(artHint)}</span></span>
            <button type="button" class="hero-art-switch" data-action="hero-art-cycle" title="Switch to the next illustration">${icon('palette', 'ic-xs')} <span>Switch</span></button>
          </div>
          <div class="hero-note">${icon('feather', 'ic-xs')} <span>“Almost everything will work again if you unplug it for a few minutes, including you.”</span></div>
        </div>
      </section>

      ${showWidget('big3') ? big3Html : ''}

      ${showWidget('score') ? scoreCardHtml(state, ui, todayScore, todayBoost) : ''}

      ${showWidget('schedule') || showWidget('rituals') ? `<div class="grid grid-12 gap-lg">
        ${showWidget('schedule') ? `<section class="card span-${showWidget('rituals') ? 7 : 12} schedule-card">
          <div class="card-head">
            <div><div class="eyebrow">On your plate</div><h2>Today's rhythm</h2></div>
            <div class="schedule-head-side">
              ${dayDialHtml(schedule, now, daypart)}
              <button class="link-btn" data-action="nav" data-view="calendar">Open calendar ${icon('arrowRight', 'ic-xs')}</button>
            </div>
          </div>
          <div class="timeline">${scheduleHtml}</div>
          <form class="inline-add" data-form="home-task" autocomplete="off">
            <span class="inline-add-ico">${icon('plus', 'ic-sm')}</span>
            <input name="title" type="text" placeholder="Add a to-do — try “read tomorrow at 8pm #study”" aria-label="Quick add a to-do" maxlength="140">
            <button class="btn btn-soft btn-xs" type="submit">Add</button>
          </form>
        </section>` : ''}

        ${showWidget('rituals') ? `<section class="card span-${showWidget('schedule') ? 5 : 12} rituals-card">
          <div class="card-head">
            <div><div class="eyebrow">Daily rituals</div><h2>Small things, kept</h2></div>
            <span class="soft-count">${habitsDone} / ${habits.length}</span>
          </div>
          <div class="ritual-list">${ritualsHtml}</div>
          <div class="card-foot-row">
            <button class="link-btn" data-action="nav" data-view="habits">All habits ${icon('arrowRight', 'ic-xs')}</button>
            <button class="link-btn" data-action="add-habit">${icon('plus', 'ic-xs')} Add ritual</button>
          </div>
        </section>` : ''}
      </div>` : ''}

      ${showWidget('garden') || showWidget('gym') || showWidget('study') ? `<div class="grid gap-lg today-snap-grid cols-${[showWidget('garden'), showWidget('gym'), showWidget('study')].filter(Boolean).length}">
        ${showWidget('garden') ? `<section class="card garden-card">
          <div class="card-head compact"><div><div class="eyebrow">Your garden</div><h2>${esc(level.name)}</h2></div><span class="level-num">Lv ${level.number}</span></div>
          <div class="garden-main">
            ${ring(level.progress, `${icon(level.icon, 'ic-lg')}`, 92, 8, 'ring-accent')}
            <div class="garden-copy">
              <p>${esc(level.blurb)}</p>
              <span class="garden-xp">${level.next ? `<strong>${fmtNum(level.toNext)} XP</strong> to ${esc(level.next.name)}` : 'In full bloom'}</span>
            </div>
          </div>
          ${gardenBloomHtml(level)}
          <div class="garden-stats">
            <span class="stat-chip">${icon('flame', 'ic-xs')} ${streak}-day streak</span>
            <span class="stat-chip">${icon('moon', 'ic-xs')} ${state.freeDays || 0} ${state.freeDays === 1 ? 'day' : 'days'} off saved</span>
          </div>
          <button class="link-btn" data-action="open-trophies">Visit your garden & trophies ${icon('arrowRight', 'ic-xs')}</button>
        </section>` : ''}

        ${showWidget('gym') ? `<section class="card snap-card">
          <div class="card-head compact"><div><div class="eyebrow">Movement</div><h2>Gym</h2></div><button class="icon-btn sm" data-action="nav" data-view="gym" aria-label="Open gym">${icon('arrowUpRight', 'ic-sm')}</button></div>
          <div class="snap-big"><strong>${ww.length}</strong><span>/ ${gymGoal} sessions this week</span></div>
          <div class="week-dots">${gymDots}</div>
          <p class="snap-note">${lastWorkout ? `Last time: <strong>${esc(lastWorkout.name)}</strong>${workoutVolume(lastWorkout) ? ` · ${fmtNum(kgToDisplay(workoutVolume(lastWorkout), profile.weightUnit))} ${profile.weightUnit} lifted` : ''}` : 'No workouts logged yet. Your first one counts.'}</p>
          <div class="snap-actions"><button class="btn btn-soft btn-xs" data-action="log-workout">${icon('plus', 'ic-xs')} Log workout</button><button class="link-btn" data-action="nav" data-view="gym">Open gym ${icon('arrowRight', 'ic-xs')}</button></div>
        </section>` : ''}

        ${showWidget('study') ? `<section class="card snap-card">
          <div class="card-head compact"><div><div class="eyebrow">Study & focus</div><h2>Focus</h2></div><button class="icon-btn sm" data-action="nav" data-view="study" aria-label="Open study">${icon('arrowUpRight', 'ic-sm')}</button></div>
          <div class="snap-big"><strong>${fmtNum(studyMin)}</strong><span>of ${studyGoal} min this week</span></div>
          <div class="progress-bar"><span style="width:${studyPct}%"></span></div>
          <div class="mini-bars">${barsHtml}</div>
          <div class="snap-actions"><button class="btn btn-soft btn-xs" data-action="go-focus">${icon('play', 'ic-xs')} Focus room</button><span class="snap-extra">${(state.decks || []).reduce((n, d) => n + (d.cards || []).length, 0)} cards in your decks</span></div>
        </section>` : ''}
      </div>` : ''}

      ${showWidget('todos') || showWidget('mood') ? `<div class="grid grid-12 gap-lg">
        ${showWidget('todos') ? `<section class="card span-${showWidget('mood') ? 7 : 12}">
          <div class="card-head">
            <div><div class="eyebrow">To-dos</div><h2>Next small steps</h2></div>
            <button class="link-btn" data-action="nav" data-view="todos">All to-dos ${icon('arrowRight', 'ic-xs')}</button>
          </div>
          <div class="todo-list">${tasksHtml}</div>
          ${openTasks.length > 4 ? `<div class="card-foot-row"><span class="muted">+ ${openTasks.length - 4} more waiting gently</span></div>` : ''}
        </section>` : ''}

        ${showWidget('mood') ? `<section class="card span-${showWidget('todos') ? 5 : 12} mood-card" data-mood="${todayEntry?.mood || 0}" style="--mood:${moodColor}">
          <div class="card-head compact mood-card-head">
            <div><div class="eyebrow">A line for today</div><h2>How are you arriving?</h2></div>
            <span class="mood-orb-wrap" aria-hidden="true"><span class="mood-orb" data-mood="${todayEntry?.mood || 0}"><i class="mood-orb-glow"></i><i class="mood-orb-eye l"></i><i class="mood-orb-eye r"></i><i class="mood-orb-mouth"></i></span></span>
          </div>
          ${todayEntry ? `<p class="mood-today">Today you felt <strong>${esc(moodMeta(todayEntry.mood).label.toLowerCase())}</strong>. ${todayEntry.text ? 'Your page is written — you can always add more.' : 'Your page is waiting for a line or two.'}</p>` : `<p class="mood-prompt">${esc(prompt)}</p>`}
          <div class="mood-row">${moodButtons}</div>
          <button class="link-btn" data-action="nav" data-view="journal">${todayEntry ? 'Open today’s page' : 'Write a line in your journal'} ${icon('arrowRight', 'ic-xs')}</button>
        </section>` : ''}
      </div>` : ''}

      ${allWidgetsHidden ? `<section class="card today-empty-widgets">${emptyState('settings', 'A clean Today page', 'Every widget is hidden. Bring back the ones you use, or keep just the hero and your greeting.', 'Choose widgets', 'open-today-widgets')}</section>` : ''}
    </div>`;
}
