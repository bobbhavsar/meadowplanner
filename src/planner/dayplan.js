// Meadow Planner — minute-by-minute day plan: today's to-dos as blocks,
// smart rebuilds with breaks, oversleep and running-late shifts, and the widget.
import {
  icon, esc, dateKey, timeLabel, timeRange, timeToMinutes, minutesToTime,
  fmtLongDate, CATEGORY_META, TASK_CATEGORIES
} from './core.js';
import { daypartOf, dayDialHtml } from './delight.js';

export const PLAN_BREAK_SHORT = 10;   // break after a shorter to-do
export const PLAN_BREAK_LONG = 15;    // break after a 50+ minute to-do
export const PLAN_LONG_BLOCK = 50;    // a block this long earns the longer break
export const PLAN_DAY_START = 8 * 60; // 8:00 AM when nothing sets a start
export const PLAN_DAY_END = 23 * 60;  // 11:00 PM latest planned end
export const PLAN_DEFAULT_MINS = 30;  // length of a timed to-do with no end time

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
let jumpTimer = 0;

export function validPlanTime(t) { return TIME_RE.test(String(t || '')); }
export function roundUp5(mins) { return Math.ceil((Number(mins) || 0) / 5) * 5; }
export function planItemColor(category, kind = 'plan') {
  if (kind === 'event' && CATEGORY_META[category]) return CATEGORY_META[category].color;
  return (TASK_CATEGORIES[category] || CATEGORY_META[category] || TASK_CATEGORIES.personal).color;
}
export function clockLabel(mins) {
  return timeLabel(minutesToTime(Math.max(0, Math.min(1439, Math.round(Number(mins) || 0)))));
}
export function fmtDur(mins) {
  const total = Math.max(0, Math.round(Number(mins) || 0));
  const h = Math.floor(total / 60), m = total % 60;
  if (h && m) return `${h} h ${m} min`;
  if (h) return `${h} h`;
  return `${m} min`;
}

/** Start and end minutes for a calendar event that has a valid start time. */
export function blockSpan(b) {
  if (!b || !validPlanTime(b.start)) return null;
  const s = timeToMinutes(b.start);
  let e = validPlanTime(b.end) ? timeToMinutes(b.end) : 0;
  if (e <= s) e = Math.min(1439, s + 30);
  return { s, e, mins: e - s };
}

/** How long a to-do needs: its start-to-end range if it has one, else its stored minutes (or 30). */
export function taskMinutes(task) {
  if (task && validPlanTime(task.time) && validPlanTime(task.end)) {
    const s = timeToMinutes(task.time);
    const e = timeToMinutes(task.end);
    if (e > s) return Math.max(5, Math.min(1439, e - s));
  }
  const m = Math.round(Number(task && task.mins));
  return Math.max(5, Math.min(600, Number.isFinite(m) && m > 0 ? m : PLAN_DEFAULT_MINS));
}

/** Span for a timed to-do: its saved end time, or its stored length (30 minutes by default). */
export function todoSpan(task) {
  if (!task || !validPlanTime(task.time)) return null;
  const s = timeToMinutes(task.time);
  if (s >= 1439) return null;
  const endMin = validPlanTime(task.end) ? timeToMinutes(task.end) : 0;
  const dur = endMin > s ? endMin - s : taskMinutes(task);
  const e = Math.min(1439, s + dur);
  return e > s ? { s, e } : null;
}

/** Merge overlapping intervals into sorted, non-overlapping ones. */
export function mergeIntervals(intervals) {
  const list = (Array.isArray(intervals) ? intervals : [])
    .filter((x) => x && Number.isFinite(Number(x.s)) && Number.isFinite(Number(x.e)) && Number(x.e) > Number(x.s))
    .map((x) => ({ s: Number(x.s), e: Number(x.e) }))
    .sort((a, b) => a.s - b.s || a.e - b.e);
  const out = [];
  for (const iv of list) {
    const last = out[out.length - 1];
    if (last && iv.s <= last.e) last.e = Math.max(last.e, iv.e);
    else out.push({ ...iv });
  }
  return out;
}

/** Open stretches between items inside [from, to]. */
export function freeGaps(items, from, to) {
  const a = Math.max(0, Math.round(Number(from) || 0));
  const b = Math.min(1440, Math.round(Number(to) || 0));
  if (b <= a) return [];
  const merged = mergeIntervals((Array.isArray(items) ? items : [])
    .filter((x) => x && Number(x.e) > a && Number(x.s) < b)
    .map((x) => ({ s: Math.max(a, Number(x.s)), e: Math.min(b, Number(x.e)) })));
  const gaps = [];
  let cur = a;
  for (const iv of merged) {
    if (iv.s > cur) gaps.push({ s: cur, e: iv.s, mins: iv.s - cur });
    cur = Math.max(cur, iv.e);
  }
  if (cur < b) gaps.push({ s: cur, e: b, mins: b - cur });
  return gaps;
}

/* ============================================================
   SMART REBUILD
   Packs today's open to-dos in order from a start time. Every
   placed to-do keeps a 10 or 15 minute gap around it. Calendar
   events stay where they are and count as breaks too.
   ============================================================ */

const breakAfter = (mins) => (mins >= PLAN_LONG_BLOCK ? PLAN_BREAK_LONG : PLAN_BREAK_SHORT);

/**
 * Rebuild today's open to-dos around fixed intervals (calendar events).
 * Each to-do is one block. A later, shorter to-do fills an earlier free gap
 * when it fits. Returns { placed, unplaced, summary }; `placed` holds { id, task, s, e, mins }.
 */
export function planDay({ tasks = [], fixed = [], startMin = 0, endMin = PLAN_DAY_END } = {}) {
  const list = (Array.isArray(tasks) ? tasks : []).filter((t) => t && typeof t === 'object');
  const obstacles = mergeIntervals(fixed);
  const start = Math.max(0, Math.min(1439, Math.round(Number(startMin) || 0)));
  const limit = Math.max(60, Math.min(1439, Math.round(Number.isFinite(Number(endMin)) ? Number(endMin) : PLAN_DAY_END)));
  const placed = [];
  const unplaced = [];

  for (const task of list) {
    const dur = Math.min(taskMinutes(task), limit);
    const br = breakAfter(dur);
    // A to-do needs its break before the next placed to-do, and the to-do before
    // it needs its own break. Fixed events are solid blocks.
    const blockers = mergeIntervals([
      ...obstacles,
      ...placed.map((p) => ({ s: Math.max(0, p.s - br), e: Math.min(1440, p.e + breakAfter(p.mins)) }))
    ]);
    let s = start;
    for (const iv of blockers) {
      if (s + dur <= iv.s) break;
      if (s >= iv.e) continue;
      s = iv.e;
    }
    if (s + dur > limit) { unplaced.push(task); continue; }
    placed.push({ id: task.id, task, s, e: s + dur, mins: dur });
  }

  const summary = {
    startMin: null, endMin: null, placedCount: placed.length, unplacedCount: unplaced.length,
    focusMinutes: 0, breakMinutes: 0, limitMin: limit
  };
  if (placed.length) {
    const firstS = Math.min(...placed.map((x) => x.s));
    const lastE = Math.max(...placed.map((x) => x.e));
    const gaps = freeGaps([...placed, ...obstacles.filter((iv) => iv.e > firstS && iv.s < lastE)], firstS, lastE);
    summary.startMin = firstS;
    summary.endMin = lastE;
    summary.focusMinutes = placed.reduce((n, x) => n + x.mins, 0);
    summary.breakMinutes = gaps.filter((g) => g.mins >= 5).reduce((n, g) => n + g.mins, 0);
  }
  return { placed, unplaced, summary };
}

/** Today's fixed items: calendar events. Everything else can be repacked. */
export function planObstacles(state, date) {
  const list = [];
  for (const e of state?.events || []) {
    if (!e || e.date !== date) continue;
    const sp = blockSpan(e);
    if (sp) list.push({ s: sp.s, e: sp.e });
  }
  return mergeIntervals(list);
}

/** Where a normal rebuild should start: the first timed to-do, or now if that time has passed. */
export function defaultPlanStart({ tasks = [], nowMin = 0 } = {}) {
  const nowUp = roundUp5(nowMin);
  const starts = (tasks || [])
    .filter((t) => t && !t.done)
    .map((t) => todoSpan(t)?.s)
    .filter((n) => typeof n === 'number');
  if (starts.length) {
    const earliest = Math.min(...starts);
    return earliest >= nowUp ? earliest : nowUp;
  }
  return Math.max(PLAN_DAY_START, nowUp);
}

/** Short sentence for the toast after a rebuild. */
export function rebuildMessage(result, opts = {}) {
  const s = (result && result.summary) || {};
  const skipped = Math.max(0, Math.round(Number(opts.skipped) || 0));
  const skippedText = skipped ? `Skipped ${skipped} past to-do${skipped === 1 ? '' : 's'} · ` : '';
  if (!s.placedCount) {
    const limitMin = Math.min(1439, Number(opts.endMin) || s.limitMin || PLAN_DAY_END);
    return `${skippedText}Nothing fit before ${clockLabel(limitMin)}. Try an earlier start or shorter to-dos.`;
  }
  const parts = [`${s.placedCount} to-do${s.placedCount === 1 ? '' : 's'}`];
  if (s.breakMinutes >= 5) parts.push(`${s.breakMinutes} min of breaks`);
  let msg = `${skippedText}Day rebuilt from ${clockLabel(s.startMin)}: ${parts.join(', ')}`;
  if (s.endMin != null) msg += `, done by ${clockLabel(s.endMin)}`;
  if (s.unplacedCount) {
    msg += `. ${s.unplacedCount} to-do${s.unplacedCount === 1 ? '' : 's'} did not fit and ${s.unplacedCount === 1 ? 'is' : 'are'} back in Anytime today`;
  }
  return `${msg}.`;
}

/* ============================================================
   DAY PLAN VIEW MODEL
   ============================================================ */

function layoutColumns(items) {
  let cluster = [];
  let active = [];
  let clusterEnd = -1;
  const flush = () => {
    const cols = cluster.reduce((m, x) => Math.max(m, x.col + 1), 0);
    cluster.forEach((x) => { x.cols = Math.max(1, cols); });
    cluster = [];
    active = [];
    clusterEnd = -1;
  };
  for (const it of items) {
    if (cluster.length && it.s >= clusterEnd) flush();
    active = active.filter((a) => a.e > it.s);
    const used = new Set(active.map((a) => a.col));
    let col = 0;
    while (used.has(col)) col++;
    it.col = col;
    active.push({ col, e: it.e });
    cluster.push(it);
    clusterEnd = Math.max(clusterEnd, it.e);
  }
  flush();
  return items;
}

/** Everything that shows on today's timeline: timed to-dos and calendar events. */
export function dayPlanModel(state, date, now = new Date()) {
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const scheduled = [];
  const anytime = [];
  let todoTotal = 0;
  let todoDone = 0;
  let todoOpen = 0;
  let anytimeOpen = 0;

  for (const e of state?.events || []) {
    if (!e || e.date !== date) continue;
    const span = blockSpan(e);
    const cat = CATEGORY_META[e.category] ? e.category : 'personal';
    const title = e.title || 'Event';
    if (!span) { anytime.push({ kind: 'event', id: e.id, title, category: cat, ref: e }); continue; }
    scheduled.push({ kind: 'event', id: e.id, title, category: cat, s: span.s, e: span.e, ref: e });
  }
  for (const t of state?.tasks || []) {
    if (!t || t.due !== date) continue;
    const cat = TASK_CATEGORIES[t.category] ? t.category : 'personal';
    const title = t.title || 'To-do';
    todoTotal++;
    if (t.done) todoDone++; else todoOpen++;
    const span = todoSpan(t);
    if (!span) {
      if (!t.done) anytimeOpen++;
      anytime.push({ kind: 'todo', id: t.id, title, category: cat, done: !!t.done, ref: t });
      continue;
    }
    scheduled.push({ kind: 'todo', id: t.id, title, category: cat, s: span.s, e: span.e, done: !!t.done, ref: t });
  }
  anytime.sort((a, b) => Number(a.done) - Number(b.done) || String(a.title).localeCompare(String(b.title)));
  scheduled.sort((a, b) => a.s - b.s || a.e - b.e || String(a.title).localeCompare(String(b.title)));
  layoutColumns(scheduled);
  const gaps = [];
  if (scheduled.length) {
    const from = scheduled[0].s;
    const to = Math.max(...scheduled.map((x) => x.e));
    for (const g of freeGaps(scheduled, from, to)) if (g.mins >= 5) gaps.push(g);
  }
  return {
    date, nowMin, scheduled, gaps, anytime, anytimeOpen, todoTotal, todoDone, todoOpen,
    breakMinutes: gaps.filter((g) => g.mins <= 30).reduce((n, g) => n + g.mins, 0)
  };
}

/** One line that says what is happening now, or what comes next. */
export function dayPlanStatus(items, nowMin) {
  const all = (Array.isArray(items) ? items : []).slice().sort((a, b) => a.s - b.s || a.e - b.e);
  if (!all.length) {
    return { kind: 'empty', label: 'Your day', title: 'Nothing planned yet', detail: 'Add a to-do like “Bio HW 1pm–2pm”, or tap an idea.', icon: 'leaf' };
  }
  const live = all.filter((x) => !x.done);
  const current = live.find((x) => x.s <= nowMin && nowMin < x.e);
  if (current) {
    return { kind: 'now', label: 'Now', title: current.title, detail: `Ends ${clockLabel(current.e)} · ${fmtDur(current.e - nowMin)} left`, icon: 'play' };
  }
  const next = live.find((x) => x.s > nowMin);
  if (next) {
    const first = live[0];
    if (first && nowMin >= first.s) {
      const gapMins = next.s - nowMin;
      return {
        kind: 'gap', label: gapMins <= 30 ? 'Break' : 'Free time',
        title: `Next: ${next.title}`, detail: `At ${clockLabel(next.s)} · ${fmtDur(gapMins)} from now`, icon: 'coffee'
      };
    }
    return { kind: 'next', label: 'Next up', title: next.title, detail: `At ${clockLabel(next.s)} · in ${fmtDur(next.s - nowMin)}`, icon: 'clock' };
  }
  const last = live[live.length - 1] || all[all.length - 1];
  return { kind: 'done', label: 'All done', title: 'Your day is wrapped up', detail: `Last item ends at ${clockLabel(last.e)}`, icon: 'check' };
}

/** Status line that also accounts for open untimed to-dos due today. */
function statusInfo(items, nowMin, opts = {}) {
  const waiting = Math.max(0, Number(opts.anytime) || 0);
  if (!items.length) {
    if (waiting) {
      return {
        kind: 'anytime', label: 'Anytime today', icon: 'clock',
        title: `${waiting} untimed to-do${waiting === 1 ? '' : 's'}`,
        detail: `Tap Optimize my day to place ${waiting === 1 ? 'it' : 'them'} on the clock.`
      };
    }
    return dayPlanStatus([], nowMin);
  }
  const base = dayPlanStatus(items, nowMin);
  if (waiting && base.kind === 'done') {
    return {
      kind: 'anytime', label: 'Anytime today', icon: 'clock',
      title: `${waiting} untimed to-do${waiting === 1 ? '' : 's'} still waiting`,
      detail: `Tap Optimize my day to fit ${waiting === 1 ? 'it' : 'them'} in.`
    };
  }
  return base;
}

function statusHtml(info) {
  return `<span class="dp-status-ico">${icon(info.icon, 'ic-sm')}</span>
    <span class="dp-status-copy"><span class="eyebrow">${esc(info.label)}</span><strong>${esc(info.title)}</strong><small>${esc(info.detail)}</small></span>
    <button type="button" class="link-btn dp-status-jump" data-action="dayplan-now" title="Scroll the timeline to the current time">${icon('today', 'ic-xs')} Jump to now</button>`;
}

function daySegments(items) {
  const segs = [];
  let curEnd = null;
  for (const it of items) {
    if (curEnd == null) {
      segs.push({ type: 'items', items: [it] });
      curEnd = it.e;
    } else if (it.s >= curEnd) {
      if (it.s - curEnd >= 5) segs.push({ type: 'gap', s: curEnd, e: it.s, mins: it.s - curEnd });
      segs.push({ type: 'items', items: [it] });
      curEnd = Math.max(curEnd, it.e);
    } else {
      const last = segs[segs.length - 1];
      if (last && last.type === 'items') last.items.push(it);
      else segs.push({ type: 'items', items: [it] });
      curEnd = Math.max(curEnd, it.e);
    }
  }
  return segs;
}

function dayPosStyle(s, e) {
  const top = (s / 1440) * 100;
  const h = (Math.max(1, e - s) / 1440) * 100;
  return `top:${top.toFixed(4)}%;height:${h.toFixed(4)}%`;
}

function timelineBlockHtml(it) {
  const dur = it.e - it.s;
  // Blocks shorter than 55 minutes only fit one line on the 24-hour timeline.
  const compact = dur < 55;
  const color = planItemColor(it.category, it.kind === 'event' ? 'event' : 'plan');
  const timeText = timeRange(minutesToTime(it.s), minutesToTime(it.e));
  const kindIcon = it.kind === 'event' ? icon('calendar', 'ic-xs') : icon('todo', 'ic-xs');
  const title = `<span class="dp-block-title">${kindIcon}<span class="dp-block-name">${esc(it.title)}</span></span>`;
  let inner;
  if (compact) {
    inner = `<span class="dp-block-line">${title}<span class="dp-block-time">${esc(timeText)}</span></span>`;
  } else {
    inner = `${title}<span class="dp-block-sub">${esc(`${timeText} · ${fmtDur(dur)}`)}</span>`;
  }
  const pos = `--cat:${color};${dayPosStyle(it.s, it.e)};left:calc(${(((it.col || 0) / (it.cols || 1)) * 100).toFixed(3)}% + 4px);width:calc(${(100 / (it.cols || 1)).toFixed(3)}% - 8px)`;
  const common = `data-dp-item="1" data-start="${it.s}" data-end="${it.e}" data-title="${esc(it.title)}" data-kind="${it.kind}" data-done="${it.done ? '1' : '0'}"`;
  const kindNote = it.kind === 'event' ? ', fixed event' : ', to-do';
  const aria = `${it.title}, ${timeText}${kindNote}`;
  const cls = `dp-block dp-kind-${it.kind}${it.done ? ' done' : ''}${compact ? ' is-compact' : ''}`;
  if (it.kind === 'todo') {
    return `<div class="${cls}" ${common} style="${pos}">
      <button type="button" class="dp-block-main" data-action="edit-task" data-id="${esc(it.id)}" aria-label="Edit ${esc(aria)}">${inner}</button>
      <button type="button" class="todo-check sm ${it.done ? 'done' : ''}" data-action="toggle-task" data-id="${esc(it.id)}" aria-label="${it.done ? 'Mark not done' : 'Mark done'}: ${esc(it.title)}">${it.done ? icon('check', 'ic-xs') : ''}</button>
    </div>`;
  }
  return `<button type="button" class="${cls}" data-action="edit-event" data-id="${esc(it.id)}" ${common} style="${pos}" aria-label="Edit ${esc(aria)}">${inner}</button>`;
}

function listRowHtml(it) {
  const color = planItemColor(it.category, it.kind === 'event' ? 'event' : 'plan');
  if (it.kind === 'event') {
    const timeText = timeRange(minutesToTime(it.s), minutesToTime(it.e));
    return `<button type="button" class="dp-row dp-row-main dp-row-event" data-action="edit-event" data-id="${esc(it.id)}" style="--cat:${color}" aria-label="Edit event ${esc(it.title)}">
      <span class="dp-row-dot"></span>
      <span class="dp-row-copy"><span class="dp-row-title"><span class="dp-row-name">${esc(it.title)}</span></span><span class="dp-row-meta">${esc(timeText)} · Fixed event</span></span>
      ${icon('calendar', 'ic-xs dp-row-tail')}
    </button>`;
  }
  const hasEnd = it.ref && validPlanTime(it.ref.end) && it.e > it.s;
  const timeText = hasEnd ? timeRange(minutesToTime(it.s), minutesToTime(it.e)) : clockLabel(it.s);
  return `<div class="dp-row dp-row-todo ${it.done ? 'done' : ''}" style="--cat:${color}">
      <button type="button" class="dp-row-main" data-action="edit-task" data-id="${esc(it.id)}" aria-label="Edit to-do ${esc(it.title)}">
        <span class="dp-row-dot"></span>
        <span class="dp-row-copy"><span class="dp-row-title"><span class="dp-row-name">${esc(it.title)}</span></span><span class="dp-row-meta">${esc(hasEnd ? `${timeText} · Timed to-do` : `${clockLabel(it.s)} · To-do`)}</span></span>
      </button>
      <button type="button" class="todo-check sm ${it.done ? 'done' : ''}" data-action="toggle-task" data-id="${esc(it.id)}" aria-label="${it.done ? 'Mark not done' : 'Mark done'}: ${esc(it.title)}">${it.done ? icon('check', 'ic-xs') : ''}</button>
    </div>`;
}

function anytimeRowHtml(it) {
  const color = planItemColor(it.category, it.kind === 'event' ? 'event' : 'plan');
  if (it.kind === 'event') {
    return `<button type="button" class="dp-row dp-row-main dp-row-event" data-action="edit-event" data-id="${esc(it.id)}" style="--cat:${color}" aria-label="Edit event ${esc(it.title)}">
      <span class="dp-row-dot"></span>
      <span class="dp-row-copy"><span class="dp-row-title"><span class="dp-row-name">${esc(it.title)}</span></span><span class="dp-row-meta">Anytime today · Event</span></span>
      ${icon('calendar', 'ic-xs dp-row-tail')}
    </button>`;
  }
  const mins = taskMinutes(it.ref);
  return `<div class="dp-row dp-row-todo ${it.done ? 'done' : ''}" style="--cat:${color}">
      <button type="button" class="dp-row-main" data-action="edit-task" data-id="${esc(it.id)}" aria-label="Edit to-do ${esc(it.title)}">
        <span class="dp-row-dot"></span>
        <span class="dp-row-copy"><span class="dp-row-title"><span class="dp-row-name">${esc(it.title)}</span></span><span class="dp-row-meta">Anytime today · ${esc(fmtDur(mins))} · To-do</span></span>
      </button>
      <button type="button" class="todo-check sm ${it.done ? 'done' : ''}" data-action="toggle-task" data-id="${esc(it.id)}" aria-label="${it.done ? 'Mark not done' : 'Mark done'}: ${esc(it.title)}">${it.done ? icon('check', 'ic-xs') : ''}</button>
    </div>`;
}

/**
 * Today's day plan card: header controls, 24-hour timeline with the now line,
 * an add-to-do box, oversleep options and a minute-by-minute list.
 */
export function dayPlanWidgetHtml(state, ui = {}, now = new Date()) {
  const date = dateKey(now);
  const model = dayPlanModel(state, date, now);
  const { scheduled, gaps, breakMinutes, anytime, anytimeOpen, nowMin, todoTotal, todoDone } = model;
  const daypart = daypartOf(now);
  const oversleptOpen = !!(ui && ui.dayPlanOverslept);

  const dialRows = scheduled.map((it) => (it.kind === 'event'
    ? { kind: 'event', time: minutesToTime(it.s), item: it.ref || { category: it.category } }
    : { kind: 'task', time: minutesToTime(it.s), item: it.ref || { category: it.category, done: false } }));

  const lastEnd = scheduled.length ? Math.max(...scheduled.map((x) => x.e)) : null;
  const summaryBits = [];
  if (scheduled.length) {
    summaryBits.push(`${scheduled.length} item${scheduled.length === 1 ? '' : 's'}`);
    if (breakMinutes >= 5) summaryBits.push(`${breakMinutes} min of breaks`);
    summaryBits.push(`ends ${clockLabel(lastEnd)}`);
  } else if (anytimeOpen) {
    summaryBits.push(`${anytimeOpen} untimed to-do${anytimeOpen === 1 ? '' : 's'}`);
  } else if (anytime.length) {
    summaryBits.push(`${anytime.length} untimed item${anytime.length === 1 ? '' : 's'}`);
  } else {
    summaryBits.push('No to-dos yet');
  }

  const hourLabels = Array.from({ length: 24 }, (_, h) =>
    `<span class="dp-hour-label" style="top:calc(var(--dp-hour) * ${h} + 4px)">${esc(timeLabel(`${String(h).padStart(2, '0')}:00`))}</span>`).join('');

  const gapsHtml = gaps.map((g) => {
    const showIcon = g.mins >= 25;
    return `<div class="dp-gap${showIcon ? ' tall' : ''}" style="${dayPosStyle(g.s, g.e)}" aria-hidden="true">${showIcon ? `<span>${icon(g.mins <= 30 ? 'coffee' : 'wind', 'ic-xs')}</span>` : ''}</div>`;
  }).join('');

  const blocksHtml = scheduled.map(timelineBlockHtml).join('');

  const segments = daySegments(scheduled);
  const listHtml = segments.length ? segments.map((seg) => {
    if (seg.type === 'gap') {
      const isBreak = seg.mins <= 30;
      return `<div class="dp-list-gap"><span class="dp-gap-ico">${icon(isBreak ? 'coffee' : 'wind', 'ic-xs')}</span><span>${isBreak ? 'Break' : 'Free time'} · ${esc(fmtDur(seg.mins))}</span><span class="dp-list-gap-range">${esc(timeRange(minutesToTime(seg.s), minutesToTime(seg.e)))}</span></div>`;
    }
    return seg.items.map(listRowHtml).join('');
  }).join('') : `<div class="dp-list-empty">
      <p><strong>No timed to-dos yet.</strong> Add one above, or tap an idea to see your day take shape:</p>
      <div class="example-chips">
        <button type="button" class="example-chip" data-action="dayplan-example" data-text="Bio HW 1pm-2pm">Bio HW 1pm–2pm</button>
        <button type="button" class="example-chip" data-action="dayplan-example" data-text="Chem review 45m">Chem review 45m</button>
        <button type="button" class="example-chip" data-action="dayplan-example" data-text="Gym 5pm-6pm">Gym 5pm–6pm</button>
      </div>
    </div>`;

  const anytimeHtml = anytime.length ? `<div class="dp-anytime">
    <div class="dp-list-head"><span class="eyebrow">${icon('leaf', 'ic-xs')} Anytime today</span><span class="soft-count">${anytime.length} item${anytime.length === 1 ? '' : 's'}</span></div>
    <div class="dp-list">${anytime.map(anytimeRowHtml).join('')}</div>
  </div>` : '';

  const oversleptHtml = `<div class="dp-overslept" role="region" aria-label="Overslept or running late">
    <div class="dp-overslept-head">
      <span class="eyebrow">${icon('sunrise', 'ic-xs')} Overslept or running late?</span>
      <button type="button" class="icon-btn xs" data-action="dayplan-toggle-overslept" aria-label="Close overslept options">${icon('close', 'ic-xs')}</button>
    </div>
    <p>Start the rest of the day at a new time. Calendar events stay where they are. Today's open to-dos are repacked with breaks.</p>
    <form class="dp-os-form" data-form="day-plan-overslept" autocomplete="off">
      <label class="dp-os-field"><span>Start from</span><input id="dayplan-wake" name="wake" type="time" value="${minutesToTime(nowMin)}" required></label>
      <div class="dp-os-actions">
        <button type="submit" name="mode" value="keep" class="btn btn-primary btn-sm">${icon('sparkle', 'ic-xs')} Rebuild from here</button>
        <button type="submit" name="mode" value="skip" class="btn btn-soft btn-sm">Skip missed to-dos</button>
      </div>
    </form>
    <div class="dp-os-shift">
      <span>Push everything</span>
      <button type="button" class="dp-chip" data-action="dayplan-shift" data-mins="15">+15 min</button>
      <button type="button" class="dp-chip" data-action="dayplan-shift" data-mins="30">+30 min</button>
      <button type="button" class="dp-chip" data-action="dayplan-shift" data-mins="60">+1 hour</button>
    </div>
    <p class="dp-os-note">“Skip missed” takes the time away from to-dos that ended before that time and rebuilds the rest. If the time has already passed, the plan starts from now.</p>
  </div>`;

  const emptyCopy = anytimeOpen
    ? { icon: 'clock', title: 'Nothing on the clock yet.', text: 'Tap Optimize my day to place your untimed to-dos, or add a to-do with a time like “Bio HW 1pm–2pm”.' }
    : { icon: 'sunrise', title: 'Your day is wide open.', text: 'Add a to-do like “Bio HW 1pm–2pm” and it appears on the timeline at once.' };
  const emptyOverlay = scheduled.length ? '' : `<div class="dp-empty-overlay">
    <span class="dp-empty-ico">${icon(emptyCopy.icon, 'ic-sm')}</span>
    <div><strong>${esc(emptyCopy.title)}</strong><p>${esc(emptyCopy.text)}</p></div>
  </div>`;

  return `<section class="card span-12 day-plan-card" data-day-plan data-dayplan-anytime="${anytimeOpen}" aria-label="Day plan">
    <div class="card-head day-plan-head">
      <div>
        <div class="eyebrow">${icon('clock', 'ic-xs')} Today, minute by minute</div>
        <h2>Day plan</h2>
      </div>
      <div class="day-plan-head-side">
        <button type="button" class="btn btn-primary btn-sm" data-action="dayplan-optimize" title="Pack today's open to-dos in order with breaks and calendar events in place">${icon('sparkle', 'ic-xs')} Optimize my day</button>
        <button type="button" class="btn btn-soft btn-sm${oversleptOpen ? ' is-on' : ''}" data-action="dayplan-toggle-overslept" aria-expanded="${oversleptOpen}">${icon('sunrise', 'ic-xs')} Overslept?</button>
        <div class="day-plan-dial">${dayDialHtml(dialRows, now, daypart)}</div>
        <button type="button" class="link-btn day-plan-cal-link" data-action="nav" data-view="calendar">Calendar ${icon('arrowRight', 'ic-xs')}</button>
      </div>
    </div>
    <div class="day-plan-body">
      <div class="day-plan-timeline-col">
        <div class="dp-status" data-dayplan-status>${statusHtml(statusInfo(scheduled, nowMin, { anytime: anytimeOpen }))}</div>
        <div class="dp-timeline-meta">
          <span class="eyebrow">${icon('calendar', 'ic-xs')} ${esc(fmtLongDate(date))}</span>
          <span class="soft-count">${esc(summaryBits.join(' · '))}</span>
        </div>
        <div class="dp-scroll-wrap">
          <div class="dp-scroll" data-dayplan-scroll role="group" aria-label="Today's schedule on a 24 hour timeline">
            <div class="dp-gutter" aria-hidden="true">${hourLabels}</div>
            <div class="dp-canvas">
              ${gapsHtml}
              ${blocksHtml}
              <div class="dp-now" data-dayplan-now style="top:${((nowMin / 1440) * 100).toFixed(4)}%" aria-hidden="true"><span class="dp-now-dot"></span><span class="dp-now-label" data-dayplan-now-label>${esc(clockLabel(nowMin))}</span></div>
            </div>
          </div>
          ${emptyOverlay}
        </div>
      </div>
      <div class="day-plan-side">
        <form class="dp-add" data-form="day-plan-add" autocomplete="off">
          <span class="dp-add-ico">${icon('plus', 'ic-sm')}</span>
          <label class="sr-only" for="dp-add-input">Add a to-do</label>
          <input id="dp-add-input" name="entry" type="text" maxlength="180" placeholder="Bio HW 1pm–2pm · Chem 45m · Essay">
          <button class="btn btn-soft btn-xs" type="submit">Add</button>
        </form>
        <p class="dp-add-hint">${icon('info', 'ic-xs')} <span>Type a to-do for today. Add a time range (“Bio HW 1–2pm”), a length (“45m”, “1.5h”), or just a name to plan later.</span></p>
        ${oversleptOpen ? oversleptHtml : ''}
        <div class="dp-list-head"><span class="eyebrow">${icon('clock', 'ic-xs')} Minute by minute</span>${todoTotal ? `<span class="soft-count" title="To-dos done today">${todoDone}/${todoTotal} done</span>` : ''}</div>
        <div class="dp-list">${listHtml}</div>
        ${anytimeHtml}
      </div>
    </div>
  </section>`;
}

/* ============================================================
   LIVE UPDATES + SCROLL
   ============================================================ */

/** Move the now line, refresh the status line and fade past blocks, without a redraw. */
export function refreshDayPlanNow(now = new Date()) {
  if (typeof document === 'undefined') return;
  const root = document.querySelector('[data-day-plan]');
  if (!root) return;
  const nowMin = now.getHours() * 60 + now.getMinutes();
  root.querySelectorAll('[data-dayplan-now]').forEach((line) => {
    line.style.top = `${((nowMin / 1440) * 100).toFixed(4)}%`;
  });
  root.querySelectorAll('[data-dayplan-now-label]').forEach((lbl) => { lbl.textContent = clockLabel(nowMin); });
  const nodes = [...root.querySelectorAll('[data-dp-item]')];
  const items = nodes.map((el) => ({
    s: Number(el.dataset.start), e: Number(el.dataset.end), title: el.dataset.title || '', done: el.dataset.done === '1'
  }));
  const anytime = Number(root.dataset.dayplanAnytime) || 0;
  const statusEl = root.querySelector('[data-dayplan-status]');
  if (statusEl) statusEl.innerHTML = statusHtml(statusInfo(items, nowMin, { anytime }));
  nodes.forEach((el) => {
    const s = Number(el.dataset.start), e = Number(el.dataset.end);
    el.classList.toggle('is-past', e <= nowMin);
    el.classList.toggle('is-now', s <= nowMin && nowMin < e);
  });
}

/** Scroll the day timeline so a given minute sits about a third of the way down. */
export function scrollDayPlanToMin(mins, opts = {}) {
  if (typeof document === 'undefined') return;
  const scroller = document.querySelector('[data-dayplan-scroll]');
  if (!scroller) return;
  let hour = 48;
  try {
    const parsed = parseFloat(getComputedStyle(scroller).getPropertyValue('--dp-hour'));
    if (parsed > 0) hour = parsed;
  } catch { /* keep the default */ }
  const top = (Math.max(0, Math.min(1440, Number(mins) || 0)) / 60) * hour;
  const max = Math.max(0, scroller.scrollHeight - scroller.clientHeight);
  const target = Math.max(0, Math.min(max, top - scroller.clientHeight * 0.32));
  try { scroller.scrollTo({ top: target, behavior: opts.smooth ? 'smooth' : 'auto' }); }
  catch { scroller.scrollTop = target; }
}

/** Jump the timeline to the current time and pulse the now line so the click always answers. */
export function jumpDayPlanToNow(now = new Date()) {
  if (typeof document === 'undefined') return;
  const nowMin = now.getHours() * 60 + now.getMinutes();
  scrollDayPlanToMin(nowMin, { smooth: true });
  document.querySelectorAll('[data-dayplan-now]').forEach((el) => {
    el.classList.remove('is-jump');
    void el.offsetWidth;
    el.classList.add('is-jump');
    if (jumpTimer) clearTimeout(jumpTimer);
    jumpTimer = setTimeout(() => el.classList.remove('is-jump'), 1700);
  });
}

/** Keep the inner timeline scroll across redraws; jump to now on first show. */
export function syncDayPlanDom(prevScrollTop = null) {
  if (typeof document === 'undefined') return;
  const scroller = document.querySelector('[data-dayplan-scroll]');
  if (!scroller) return;
  if (typeof prevScrollTop === 'number' && Number.isFinite(prevScrollTop) && prevScrollTop >= 0) {
    scroller.scrollTop = prevScrollTop;
  } else {
    const now = new Date();
    scrollDayPlanToMin(now.getHours() * 60 + now.getMinutes(), { smooth: false });
  }
  refreshDayPlanNow(new Date());
}
