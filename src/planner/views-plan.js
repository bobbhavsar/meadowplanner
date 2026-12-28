// Meadow Planner — Calendar, To-dos and Goals views.
import {
  icon, esc, todayKey, parseDateKey, addDays, dateKey, startOfWeek, weekKeys, fmtDate, fmtLongDate,
  fmtMonthYear, timeLabel, timeRange, timeToMinutes, relativeDay, diffDays, pct, fmtNum, fmtMoneyShort,
  CATEGORY_META, TASK_CATEGORIES, TASK_RECURRENCE, PRIORITY_META, GOAL_AREAS, habitDone, CATEGORY_META as CM
} from './core.js';
import { pageHead, emptyState, catPill, widgetGate, widgetEmptyHtml } from './views-core.js';

/* ============================================================
   CALENDAR
   ============================================================ */
function eventsOn(state, key) {
  return (state.events || []).filter((e) => e.date === key).sort((a, b) => (a.start || '99').localeCompare(b.start || '99'));
}
function tasksOn(state, key) {
  return (state.tasks || []).filter((t) => t.due === key).sort((a, b) => (a.time || '99').localeCompare(b.time || '99'));
}

function eventChip(ev, compact = false) {
  const meta = CATEGORY_META[ev.category] || CATEGORY_META.personal;
  return `<button class="event-chip ${compact ? 'compact' : ''}" draggable="true" data-action="edit-event" data-id="${esc(ev.id)}" data-event-id="${esc(ev.id)}" style="--cat:${meta.color}" title="${esc(ev.title)} · ${esc(timeRange(ev.start, ev.end))}">
    <span class="ev-dot"></span><span class="ev-time">${esc(ev.start ? timeLabel(ev.start) : '')}</span><span class="ev-title">${esc(ev.title)}</span>
  </button>`;
}

function renderMonth(state, ui, cursor) {
  const y = cursor.getFullYear(), m = cursor.getMonth();
  const first = new Date(y, m, 1, 12);
  const offset = (first.getDay() + 6) % 7; // Monday-first
  const gridStart = addDays(first, -offset);
  const today = todayKey();
  const selected = ui.calSelected || today;
  const cells = [];
  for (let i = 0; i < 42; i++) {
    const d = addDays(gridStart, i);
    const key = dateKey(d);
    const evs = eventsOn(state, key);
    const tks = tasksOn(state, key);
    const inMonth = d.getMonth() === m;
    const show = evs.slice(0, 3);
    cells.push(`<div class="cal-cell ${inMonth ? '' : 'outside'} ${key === today ? 'today' : ''} ${key === selected ? 'selected' : ''} ${evs.length ? 'has-events' : ''}" data-action="cal-select" data-date="${key}" data-drop-date="${key}" role="button" tabindex="0" aria-label="${esc(fmtLongDate(key))}, ${evs.length} events">
      <div class="cal-cell-head"><span class="cal-daynum">${d.getDate()}</span>${tks.length ? `<span class="cal-taskdot" title="${tks.length} to-dos">${icon('todo', 'ic-xs')}${tks.length}</span>` : ''}</div>
      <div class="cal-cell-events">${show.map((e) => eventChip(e, true)).join('')}${evs.length > 3 ? `<span class="cal-more">+${evs.length - 3} more</span>` : ''}</div>
    </div>`);
  }
  return `<div class="cal-month">
    <div class="cal-weekdays">${['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => `<span>${d}</span>`).join('')}</div>
    <div class="cal-grid">${cells.join('')}</div>
  </div>`;
}

function renderWeek(state, ui, cursor) {
  const days = weekKeys(cursor);
  const today = todayKey();
  const selected = ui.calSelected || today;
  const HOUR_START = 7, HOUR_END = 23, ROW_H = 52;
  const totalH = (HOUR_END - HOUR_START) * ROW_H;
  const hours = Array.from({ length: HOUR_END - HOUR_START }, (_, i) => HOUR_START + i);
  const timedFor = (key) => eventsOn(state, key).filter((e) => e.start);
  const untimedFor = (key) => eventsOn(state, key).filter((e) => !e.start);

  const head = `<div class="wk-row wk-head">
    <div class="wk-gutter"></div>
    ${days.map((k) => {
      const d = parseDateKey(k);
      const tks = tasksOn(state, k).filter((t) => !t.done).length;
      return `<button class="wk-dayhead ${k === today ? 'today' : ''} ${k === selected ? 'selected' : ''}" data-action="cal-select" data-date="${k}">
        <span>${fmtDate(k, { weekday: 'short' })}</span><strong>${d.getDate()}</strong>${tks ? `<small>${tks} to-do${tks > 1 ? 's' : ''}</small>` : ''}
      </button>`;
    }).join('')}
  </div>`;

  const allday = days.some((k) => untimedFor(k).length) ? `<div class="wk-row wk-allday">
    <div class="wk-gutter"><span>All day</span></div>
    ${days.map((k) => `<div class="wk-allday-cell">${untimedFor(k).map((e) => eventChip(e, true)).join('')}</div>`).join('')}
  </div>` : '';

  const body = `<div class="wk-body">
    <div class="wk-gutter wk-times">${hours.map((h) => `<span style="height:${ROW_H}px">${timeLabel(`${String(h).padStart(2, '0')}:00`)}</span>`).join('')}</div>
    ${days.map((k) => {
      const blocks = timedFor(k).map((e) => {
        const meta = CATEGORY_META[e.category] || CATEGORY_META.personal;
        let startMin = timeToMinutes(e.start);
        let endMin = Math.max(startMin + 25, timeToMinutes(e.end || e.start));
        const top = Math.max(0, ((startMin - HOUR_START * 60) / 60) * ROW_H);
        const height = Math.max(26, ((Math.min(endMin, HOUR_END * 60) - Math.max(startMin, HOUR_START * 60)) / 60) * ROW_H);
        return `<button class="wk-event ${endMin - startMin <= 30 ? 'short' : ''}" data-action="edit-event" data-id="${esc(e.id)}" style="--cat:${meta.color};top:${top}px;height:${height}px">
          <strong>${esc(e.title)}</strong><span>${esc(timeRange(e.start, e.end))}</span>
        </button>`;
      }).join('');
      return `<div class="wk-col ${k === today ? 'today' : ''}" data-action="week-slot-new" data-date="${k}" data-top="${HOUR_START}" style="height:${totalH}px" title="Click to add an event">
        ${blocks}
      </div>`;
    }).join('')}
  </div>`;

  return `<div class="week-scroll"><div class="week-view" style="--wk-cols:repeat(7,minmax(112px,1fr))">${head}${allday}${body}</div></div>`;
}

function renderDayPanel(state, ui, selectedKey) {
  const evs = eventsOn(state, selectedKey);
  const tks = tasksOn(state, selectedKey);
  const d = parseDateKey(selectedKey);
  const isToday = selectedKey === todayKey();
  return `<aside class="card day-panel">
    <div class="day-panel-head">
      <div class="day-badge"><strong>${d.getDate()}</strong><span>${fmtDate(selectedKey, { month: 'short' })}</span></div>
      <div class="day-panel-title"><span class="eyebrow">${esc(fmtDate(selectedKey, { weekday: 'long' }))}${isToday ? ' · Today' : ''}</span><h2>${evs.length || tks.length ? 'A day in view' : 'Wide open'}</h2></div>
      <button class="icon-btn sm" data-action="cal-new-event" data-date="${selectedKey}" aria-label="Add event on this day">${icon('plus', 'ic-sm')}</button>
    </div>
    <div class="day-panel-list">
      ${evs.length ? evs.map((e) => {
        const meta = CATEGORY_META[e.category] || CATEGORY_META.personal;
        return `<div class="day-event" style="--cat:${meta.color}">
          <span class="de-bar"></span>
          <div class="de-main">
            <span class="de-time">${esc(timeRange(e.start, e.end))}</span>
            <strong>${esc(e.title)}</strong>
            ${e.location ? `<span class="de-meta">${icon('pin', 'ic-xs')} ${esc(e.location)}</span>` : ''}
            ${e.notes ? `<p class="de-notes">${esc(e.notes)}</p>` : ''}
            <div class="de-actions">
              <button class="text-btn" data-action="edit-event" data-id="${esc(e.id)}">Edit</button>
              <button class="text-btn danger" data-action="delete-event" data-id="${esc(e.id)}">Remove</button>
            </div>
          </div>
        </div>`;
      }).join('') : `<div class="day-empty">${icon('sunrise', 'ic-md')}<p>No plans yet. Leave room for rest, or add something gentle.</p></div>`}
      ${tks.length ? `<div class="day-tasks"><div class="eyebrow">To-dos due</div>${tks.map((t) => `<div class="day-task ${t.done ? 'done' : ''}">
        <button class="todo-check sm ${t.done ? 'done' : ''}" data-action="toggle-task" data-id="${esc(t.id)}" aria-label="Toggle task">${t.done ? icon('check', 'ic-xs') : ''}</button>
        <span>${esc(t.title)}</span>${t.time ? `<small>${esc(timeRange(t.time, t.end || ''))}</small>` : ''}
      </div>`).join('')}</div>` : ''}
    </div>
    <button class="btn btn-soft btn-sm btn-block" data-action="cal-new-event" data-date="${selectedKey}">${icon('plus', 'ic-xs')} New event</button>
  </aside>`;
}

function renderGlide(state, ui) {
  const today = todayKey();
  const selected = ui.calSelected || today;
  const start = startOfWeek(parseDateKey(selected));
  const end = addDays(start, 13);
  const startKey = dateKey(start), endKey = dateKey(end);
  const rangeLabel = start.getMonth() === end.getMonth()
    ? `${fmtDate(startKey, { month: 'long', day: 'numeric' })} – ${end.getDate()}`
    : `${fmtDate(startKey, { month: 'short', day: 'numeric' })} – ${fmtDate(endKey, { month: 'short', day: 'numeric' })}`;
  let evTotal = 0, tkTotal = 0;
  const days = Array.from({ length: 14 }, (_, i) => {
    const d = addDays(start, i);
    const key = dateKey(d);
    const evs = eventsOn(state, key);
    const openTks = tasksOn(state, key).filter((t) => !t.done);
    evTotal += evs.length;
    tkTotal += openTks.length;
    const cats = [...new Set(evs.map((e) => e.category || 'personal'))].slice(0, 3);
    const dots = [
      ...cats.map((c) => {
        const meta = CATEGORY_META[c] || CATEGORY_META.personal;
        return `<i class="glide-dot" style="--cat:${meta.color}"></i>`;
      }),
      ...(openTks.length ? ['<i class="glide-dot todo"></i>'] : [])
    ].slice(0, 4).join('');
    const aria = `${fmtDate(key, { weekday: 'long', month: 'long', day: 'numeric' })}${evs.length ? `, ${evs.length} event${evs.length === 1 ? '' : 's'}` : ''}${openTks.length ? `, ${openTks.length} open to-do${openTks.length === 1 ? '' : 's'}` : ''}`;
    return `<button type="button" class="glide-day ${key === selected ? 'selected' : ''} ${key === today ? 'today' : ''} ${evs.length || openTks.length ? 'has-items' : ''}" data-action="cal-select" data-date="${key}" aria-pressed="${key === selected}" aria-label="${esc(aria)}" title="${esc(aria)}">
      <span class="glide-dow">${fmtDate(key, { weekday: 'short' })}</span>
      <span class="glide-date">${d.getDate()}</span>
      <span class="glide-month">${d.getDate() === 1 ? esc(fmtDate(key, { month: 'short' })) : ''}</span>
      <span class="glide-dots" aria-hidden="true">${dots || '<i class="glide-dot none"></i>'}</span>
    </button>`;
  }).join('');
  return `<section class="card cal-glide-card" aria-label="Fortnight overview">
    <div class="cal-glide-head">
      <div class="cal-glide-title"><span class="eyebrow">${icon('calendar', 'ic-xs')} Fortnight at a glance</span><strong>${esc(rangeLabel)}</strong></div>
      <span class="cal-glide-sum">${icon('leaf', 'ic-xs')} ${evTotal} event${evTotal === 1 ? '' : 's'} · ${tkTotal} open to-do${tkTotal === 1 ? '' : 's'}</span>
    </div>
    <div class="cal-glide-track" role="group" aria-label="Pick a day from these two weeks">${days}</div>
  </section>`;
}

export function renderCalendar(state, ui) {
  const wg = widgetGate(state.profile, 'calendar');
  const cursorKey = ui.calCursor || todayKey();
  const cursor = parseDateKey(cursorKey);
  const mode = ui.calMode || 'month';
  const selected = ui.calSelected || todayKey();
  const now = new Date();
  let title;
  if (mode === 'month') title = fmtMonthYear(cursor.getFullYear(), cursor.getMonth());
  else {
    const ws = startOfWeek(cursor), we = addDays(ws, 6);
    title = ws.getMonth() === we.getMonth()
      ? `${fmtDate(dateKey(ws), { month: 'long', day: 'numeric' })} – ${we.getDate()}`
      : `${fmtDate(dateKey(ws), { month: 'short', day: 'numeric' })} – ${fmtDate(dateKey(we), { month: 'short', day: 'numeric' })}`;
  }

  return `<div class="view-wrap calendar-view">
    ${pageHead('Your time', 'Calendar', 'Make room for what matters, then let the rest wait.',
      `<button class="btn btn-soft btn-sm" data-action="cal-today">Today</button>
       <div class="seg-control" role="tablist" aria-label="Calendar view">
         <button class="${mode === 'month' ? 'active' : ''}" data-action="cal-mode" data-mode="month" role="tab" aria-selected="${mode === 'month'}">Month</button>
         <button class="${mode === 'week' ? 'active' : ''}" data-action="cal-mode" data-mode="week" role="tab" aria-selected="${mode === 'week'}">Week</button>
       </div>
       <button class="btn btn-primary btn-sm" data-action="cal-new-event" data-date="${selected}">${icon('plus', 'ic-sm')} New event</button>`, 'calendar')}
    <div class="cal-topline">
      <div class="cal-nav"><button class="icon-btn" data-action="cal-prev" aria-label="Previous">${icon('chevronLeft')}</button><h2 class="serif cal-title">${esc(title)}</h2><button class="icon-btn" data-action="cal-next" aria-label="Next">${icon('chevronRight')}</button></div>
      <div class="cal-legend">${Object.entries(CATEGORY_META).map(([k, m]) => `<span style="--cat:${m.color}"><i></i>${m.label}</span>`).join('')}</div>
    </div>
    ${wg.show('fortnight') ? renderGlide(state, ui) : ''}
    ${wg.show('month') || wg.show('day') ? `<div class="cal-layout ${mode === 'week' ? 'week-mode' : ''} ${wg.show('month') && wg.show('day') ? '' : 'solo'}">
      ${wg.show('month') ? `<section class="card cal-card">
        ${mode === 'month' ? renderMonth(state, ui, cursor) : renderWeek(state, ui, cursor)}
      </section>` : ''}
      ${wg.show('day') ? renderDayPanel(state, ui, selected) : ''}
    </div>` : ''}
    <p class="cal-hint">${icon('sparkle', 'ic-xs')} Tip: drag an event to another day in month view to move it. Click a day to see its details.</p>
    ${wg.allHidden ? widgetEmptyHtml('calendar') : ''}
  </div>`;
}

/* ============================================================
   TO-DOS
   ============================================================ */
function taskRow(t, today) {
  const meta = TASK_CATEGORIES[t.category] || { label: 'Personal', color: '#b96f52' };
  const overdue = !t.done && t.due && t.due < today;
  const dueText = t.due ? (overdue ? `Overdue · ${fmtDate(t.due, { month: 'short', day: 'numeric' })}` : relativeDay(t.due)) : 'Someday';
  const picked = t.top3Date === today;
  return `<div class="task-item ${t.done ? 'done' : ''}" style="--cat:${meta.color}">
    <button class="todo-check ${t.done ? 'done' : ''}" data-action="toggle-task" data-id="${esc(t.id)}" aria-label="${t.done ? 'Mark not done' : 'Complete'}: ${esc(t.title)}">${icon('check', 'ic-xs')}</button>
    <div class="task-item-main">
      <span class="task-item-title">${esc(t.title)}</span>
      <span class="task-item-meta">
        <span class="meta-cat"><i></i>${esc(meta.label)}</span>
        <span class="meta-dot">·</span><span class="${overdue ? 'text-danger' : ''}">${esc(dueText)}</span>
        ${t.time ? `<span class="meta-dot">·</span><span>${esc(timeRange(t.time, t.end || ''))}</span>` : ''}
        ${TASK_RECURRENCE[t.recurrence] ? `<span class="meta-dot">·</span><span class="meta-repeat">${esc(TASK_RECURRENCE[t.recurrence])}</span>` : ''}
        ${t.notes ? `<span class="meta-dot">·</span><span class="meta-note">${icon('notes', 'ic-xs')} Note</span>` : ''}
      </span>
    </div>
    <div class="task-item-right">
      ${(!t.done || picked) ? `<button class="icon-btn sm big3-star ${picked ? 'on' : ''}" data-action="big3-toggle" data-id="${esc(t.id)}" aria-label="${picked ? "Remove from today's Big 3" : "Add to today's Big 3"}" aria-pressed="${picked}" title="${picked ? "In today's Big 3" : "Add to today's Big 3"}">${icon('star', 'ic-sm')}</button>` : ''}
      ${t.priority === 'high' ? '<span class="prio-pill high">High</span>' : t.priority === 'medium' ? '<span class="prio-pill med">Medium</span>' : ''}
      <button class="icon-btn sm" data-action="edit-task" data-id="${esc(t.id)}" aria-label="Edit ${esc(t.title)}">${icon('edit', 'ic-sm')}</button>
      ${!t.done ? `<button class="icon-btn sm task-miss-btn" data-action="miss-task" data-id="${esc(t.id)}" aria-label="Mark as missed: ${esc(t.title)}" title="Mark as missed — sets it aside without counting it as done">${icon('missed', 'ic-sm')}</button>` : ''}
      <button class="icon-btn sm" data-action="delete-task" data-id="${esc(t.id)}" aria-label="Delete ${esc(t.title)}">${icon('trash', 'ic-sm')}</button>
    </div>
  </div>`;
}

function missedRow(t) {
  const meta = TASK_CATEGORIES[t.category] || { label: 'Personal', color: '#b96f52' };
  const stamp = Number(t.missedAt) || 0;
  const when = stamp ? fmtDate(dateKey(new Date(stamp)), { month: 'short', day: 'numeric' }) : '';
  return `<div class="task-item missed" style="--cat:${meta.color}">
    <span class="missed-mark" aria-hidden="true">${icon('missed', 'ic-sm')}</span>
    <div class="task-item-main">
      <span class="task-item-title">${esc(t.title)}</span>
      <span class="task-item-meta">
        <span class="meta-cat"><i></i>${esc(meta.label)}</span>
        <span class="meta-dot">·</span><span>Missed${when ? ` ${esc(when)}` : ''}</span>
        ${t.due ? `<span class="meta-dot">·</span><span>Was due ${esc(fmtDate(t.due, { month: 'short', day: 'numeric' }))}</span>` : ''}
      </span>
    </div>
    <div class="task-item-right">
      <button class="btn btn-ghost btn-sm missed-put-back" data-action="restore-task" data-id="${esc(t.id)}" aria-label="Put back on the list: ${esc(t.title)}">${icon('undo', 'ic-xs')} Put back</button>
      <button class="icon-btn sm" data-action="delete-missed-task" data-id="${esc(t.id)}" aria-label="Delete missed to-do: ${esc(t.title)}">${icon('trash', 'ic-sm')}</button>
    </div>
  </div>`;
}

export function renderTodos(state, ui) {
  const wg = widgetGate(state.profile, 'todos');
  const showAside = wg.show('momentum') || wg.show('focus') || wg.show('quote');
  const today = todayKey();
  const missedAll = state.missedTasks || [];
  const filter = ui.taskFilter === 'missed' && !missedAll.length ? 'all' : (ui.taskFilter || 'all');
  const rawDay = String(ui.taskDay || '');
  const taskDay = rawDay === 'overdue' || /^\d{4}-\d{2}-\d{2}$/.test(rawDay) ? rawDay : '';
  const all = state.tasks || [];
  const open = all.filter((t) => !t.done);
  const done = all.filter((t) => t.done);
  const overdue = open.filter((t) => t.due && t.due < today);
  const filters = [
    { id: 'all', label: 'All', count: all.length },
    { id: 'today', label: 'Today', count: open.filter((t) => t.due === today || (t.due && t.due < today)).length },
    { id: 'upcoming', label: 'Upcoming', count: open.filter((t) => t.due && t.due > today).length },
    { id: 'someday', label: 'Someday', count: open.filter((t) => !t.due).length },
    { id: 'done', label: 'Done', count: done.length },
    ...(missedAll.length ? [{ id: 'missed', label: 'Missed', count: missedAll.length }] : [])
  ];

  const sortOpen = (list) => [...list].sort((a, b) => {
    const ad = a.due || '9999-12-31', bd = b.due || '9999-12-31';
    if (ad !== bd) return ad.localeCompare(bd);
    return ((PRIORITY_META[a.priority]?.rank ?? 1) - (PRIORITY_META[b.priority]?.rank ?? 1)) || (a.time || '99').localeCompare(b.time || '99');
  });
  const sortDone = (list) => [...list].sort((a, b) => (b.completedAt || 0) - (a.completedAt || 0));
  const sortMissed = (list) => [...list].sort((a, b) => (b.missedAt || 0) - (a.missedAt || 0));

  let groups = [];
  if (taskDay === 'overdue') {
    groups.push({ title: 'Overdue', sub: `${overdue.length} waiting`, items: sortOpen(overdue), day: true });
  } else if (taskDay) {
    const dayAll = all.filter((t) => t.due === taskDay);
    const dayOpen = sortOpen(dayAll.filter((t) => !t.done));
    const dayDone = sortDone(dayAll.filter((t) => t.done));
    const dayTitle = taskDay === today ? 'Due today' : fmtDate(taskDay, { weekday: 'long', month: 'short', day: 'numeric' });
    groups.push({ title: dayTitle, sub: `${dayOpen.length} open · ${dayAll.length} total`, items: [...dayOpen, ...dayDone], day: true });
  } else if (filter === 'all') {
    const tToday = open.filter((t) => t.due && t.due <= today);
    const tUp = open.filter((t) => t.due && t.due > today);
    const tSome = open.filter((t) => !t.due);
    if (tToday.length) groups.push({ title: 'Today & overdue', sub: `${tToday.length} to tend`, items: sortOpen(tToday) });
    if (tUp.length) groups.push({ title: 'Upcoming', sub: `${tUp.length} ahead`, items: sortOpen(tUp) });
    if (tSome.length) groups.push({ title: 'Someday', sub: 'No date, no pressure', items: sortOpen(tSome) });
  } else if (filter === 'today') {
    groups.push({ title: 'Today & overdue', sub: `${overdue.length ? overdue.length + ' overdue · ' : ''}${open.filter((t) => t.due === today).length} today`, items: sortOpen(open.filter((t) => t.due && t.due <= today)) });
  } else if (filter === 'upcoming') {
    groups.push({ title: 'Coming up', sub: 'A gentle look ahead', items: sortOpen(open.filter((t) => t.due && t.due > today)) });
  } else if (filter === 'someday') {
    groups.push({ title: 'Someday', sub: 'For when the time is right', items: sortOpen(open.filter((t) => !t.due)) });
  } else if (filter === 'missed') {
    groups.push({ title: 'Missed', sub: `${missedAll.length} set aside`, items: sortMissed(missedAll), missed: true });
  }
  if (!taskDay && (filter === 'done' || (filter === 'all' && done.length))) {
    groups.push({ title: 'Completed', sub: `${done.length} little wins`, items: sortDone(done), done: true });
  }

  const listHtml = groups.filter((g) => g.items.length || filter !== 'all' || !!taskDay).map((g) => {
    if (!g.items.length) return `<div class="task-group"><div class="task-group-head"><h3>${esc(g.title)}</h3><span>${esc(g.sub)}</span></div>${emptyState('todo', 'Nothing here yet', taskDay ? (taskDay === 'overdue' ? 'No overdue tasks. Everything is gently on track.' : 'Nothing is due on this day. A little breathing room.') : filter === 'done' ? 'Finished tasks will rest here.' : 'Add a small next step above — it can wait for someday.', '', '')}</div>`;
    return `<div class="task-group ${g.done ? 'done-group' : ''}">
      <div class="task-group-head"><h3>${esc(g.title)}</h3><span>${esc(g.sub)}</span></div>
      <div class="task-items">${g.items.map((t) => (g.missed ? missedRow(t) : taskRow(t, today))).join('')}</div>
    </div>`;
  }).join('');

  const todayOpen = open.filter((t) => t.due && t.due <= today).length;
  const doneToday = done.filter((t) => t.completedAt && dateKey(new Date(t.completedAt)) === today).length;
  const focus = sortOpen(open.filter((t) => t.due && t.due <= today))[0];

  const horizonKeys = Array.from({ length: 7 }, (_, i) => dateKey(addDays(parseDateKey(today), i)));
  const horizonDays = horizonKeys.map((k) => {
    const d = parseDateKey(k);
    const dueOpen = open.filter((t) => t.due === k);
    const n = dueOpen.length;
    const cats = [...new Set(dueOpen.map((t) => t.category || 'personal'))].slice(0, 3);
    const isSel = taskDay === k;
    const isToday = k === today;
    const aria = `${fmtDate(k, { weekday: 'long', month: 'long', day: 'numeric' })}: ${n ? `${n} open to-do${n === 1 ? '' : 's'}` : 'no open to-dos'}`;
    return `<button type="button" class="horizon-day ${isSel ? 'selected' : ''} ${isToday ? 'today' : ''} ${n ? 'has-tasks' : ''}" data-action="task-day" data-day="${k}" aria-pressed="${isSel}" aria-label="${esc(aria)}" title="${esc(aria)}">
      <span class="hd-dow">${fmtDate(k, { weekday: 'short' })}</span>
      <span class="hd-date">${d.getDate()}</span>
      <span class="hd-dots" aria-hidden="true">${cats.length ? cats.map((c) => { const meta = TASK_CATEGORIES[c] || { color: '#b96f52' }; return `<i style="--cat:${meta.color}"></i>`; }).join('') : '<i class="none"></i>'}</span>
      <span class="hd-count">${n ? `${n} open` : 'free'}</span>
    </button>`;
  }).join('');
  const horizonRange = `${fmtDate(horizonKeys[0], { month: 'short', day: 'numeric' })} – ${fmtDate(horizonKeys[6], { month: 'short', day: 'numeric' })}`;
  const next7Open = horizonKeys.reduce((n, k) => n + open.filter((t) => t.due === k).length, 0);
  const horizonHtml = `<section class="card todo-horizon" aria-label="Next seven days of to-dos">
    <div class="horizon-head">
      <div class="horizon-title"><span class="eyebrow">${icon('calendar', 'ic-xs')} Week horizon</span><strong>${esc(horizonRange)}</strong></div>
      <div class="horizon-side">
        <span class="horizon-sum">${icon('sparkle', 'ic-xs')} ${next7Open} open in the next 7 days</span>
        ${overdue.length ? `<button type="button" class="horizon-overdue ${taskDay === 'overdue' ? 'active' : ''}" data-action="task-day" data-day="overdue" aria-pressed="${taskDay === 'overdue'}">${icon('flame', 'ic-xs')} ${overdue.length} overdue</button>` : ''}
      </div>
    </div>
    <div class="horizon-days" role="group" aria-label="Filter to-dos by day">${horizonDays}</div>
  </section>`;
  const dayLabel = taskDay === 'overdue' ? 'overdue tasks' : taskDay ? fmtDate(taskDay, { weekday: 'long', month: 'short', day: 'numeric' }) : '';

  return `<div class="view-wrap todos-view">
    ${pageHead('Clear head, open space', 'To-dos', 'Get it out of your head. Type it the way you would say it, and it files itself.',
      `<button class="btn btn-primary btn-sm" data-action="open-quick-add">${icon('sparkle', 'ic-sm')} Quick capture</button>`, 'todos')}
    <div class="todos-layout ${showAside ? '' : 'solo'}">
      <div class="todos-main">
        <form class="quick-capture card" data-form="quick-capture" autocomplete="off">
          <div class="qc-icon">${icon('sparkle')}</div>
          <div class="qc-field">
            <label for="quick-capture-input" class="sr-only">Quick capture a to-do</label>
            <input id="quick-capture-input" name="text" type="text" maxlength="180" placeholder="Try “Organic chem review tomorrow at 5pm #study !high”">
            <div id="quick-preview" class="quick-preview" hidden></div>
          </div>
          <button class="btn btn-primary" type="submit">Add to-do ${icon('arrowRight', 'ic-xs')}</button>
        </form>
        <div class="qc-hints"><span>${icon('calendar', 'ic-xs')} today, tomorrow, Friday, Dec 28</span><span>${icon('clock', 'ic-xs')} at 5pm</span><span>${icon('leaf', 'ic-xs')} #study #gym #health</span><span>${icon('flame', 'ic-xs')} !high</span></div>

        ${wg.show('horizon') ? horizonHtml : ''}

        ${wg.show('list') ? `<section class="card tasks-card">
          <div class="filter-row" role="tablist" aria-label="Filter to-dos">
            ${filters.map((f) => `<button class="filter-chip ${!taskDay && filter === f.id ? 'active' : ''}" data-action="task-filter" data-filter="${f.id}">${f.label}<span>${f.count}</span></button>`).join('')}
          </div>
          ${taskDay ? `<div class="task-day-banner"><span>${icon('calendar', 'ic-xs')} Showing <strong>${esc(dayLabel)}</strong></span><button type="button" class="text-btn" data-action="task-day-clear">${icon('close', 'ic-xs')} Show all days</button></div>` : ''}
          ${listHtml || emptyState('todo', 'A clear page', 'Nothing here yet. Capture one small thing above and let it be enough.', 'Quick add a to-do', 'open-quick-add')}
        </section>` : ''}
      </div>
      ${showAside ? `<aside class="todos-aside">
        ${wg.show('momentum') ? `<section class="card momentum-card">
          <div class="eyebrow">Today's momentum</div>
          <div class="momentum-ring">${(function () {
            const missedToday = missedAll.filter((t) => (t.due && t.due <= today) || t.top3Date === today).length;
            const total = todayOpen + doneToday + missedToday;
            const p = pct(doneToday, total);
            return `<div class="ring" style="width:104px;height:104px"><svg viewBox="0 0 104 104"><circle class="ring-track" cx="52" cy="52" r="46" stroke-width="8" fill="none"/><circle class="ring-fill" cx="52" cy="52" r="46" stroke-width="8" fill="none" stroke-dasharray="${(2 * Math.PI * 46).toFixed(1)}" stroke-dashoffset="${(2 * Math.PI * 46 * (1 - p / 100)).toFixed(1)}" transform="rotate(-90 52 52)"/></svg><div class="ring-inner"><strong>${doneToday}</strong><span>done today</span></div></div>`;
          })()}</div>
          <div class="momentum-stats"><div><strong>${open.length}</strong><span>open</span></div><div><strong>${overdue.length}</strong><span>overdue</span></div><div><strong>${done.length}</strong><span>finished</span></div></div>
        </section>` : ''}
        ${wg.show('focus') ? `<section class="card focus-next-card">
          <div class="eyebrow">If you do one thing</div>
          ${focus ? `<h3>${esc(focus.title)}</h3><p>${catPill(focus.category, TASK_CATEGORIES)} ${focus.due && focus.due < today ? '<span class="text-danger">A little overdue</span>' : 'One small step is enough.'}</p><button class="btn btn-soft btn-sm btn-block" data-action="toggle-task" data-id="${esc(focus.id)}">${icon('check', 'ic-xs')} Mark it done</button>` : `<h3>Nothing pressing</h3><p>Your list is clear. That counts as progress too.</p>`}
        </section>` : ''}
        ${wg.show('quote') ? `<section class="card quote-card"><p class="serif italic">“You do not have to do it all. You only have to begin.”</p><span>— a gentle reminder</span></section>` : ''}
      </aside>` : ''}
    </div>
    ${wg.allHidden ? widgetEmptyHtml('todos') : ''}
  </div>`;
}

/* ============================================================
   GOALS
   ============================================================ */
function deadlineText(goal) {
  if (!goal.deadline) return 'No deadline — steady as she goes';
  const d = diffDays(goal.deadline, todayKey());
  if (d < 0) return `Passed ${Math.abs(d)} day${Math.abs(d) === 1 ? '' : 's'} ago`;
  if (d === 0) return 'Due today';
  if (d < 45) return `${d} day${d === 1 ? '' : 's'} left`;
  if (d < 365) return `${Math.round(d / 7)} weeks left · ${fmtDate(goal.deadline, { month: 'short', day: 'numeric' })}`;
  return `${fmtDate(goal.deadline, { month: 'long', day: 'numeric', year: 'numeric' })}`;
}

function goalCard(goal, currency) {
  const area = GOAL_AREAS[goal.category] || GOAL_AREAS.personal;
  const percent = pct(goal.current, goal.target);
  const trailPct = goal.completed ? 100 : Math.max(0, Math.min(100, Number(percent) || 0));
  const unit = goal.category === 'money' ? '' : ` ${goal.unit || ''}`;
  const currentLabel = goal.category === 'money' ? fmtMoneyShort(goal.current, currency) : fmtNum(goal.current, 1);
  const targetLabel = goal.category === 'money' ? fmtMoneyShort(goal.target, currency) : fmtNum(goal.target, 1);
  return `<article class="card goal-card ${goal.completed ? 'completed' : ''}" style="--goal:${area.color}">
    <div class="goal-top">${catPill(goal.category, GOAL_AREAS)}<span class="goal-pct">${goal.completed ? `${icon('check', 'ic-xs')} Complete` : `${percent}%`}</span></div>
    <h3>${esc(goal.title)}</h3>
    ${goal.why ? `<p class="goal-why">${esc(goal.why)}</p>` : ''}
    <div class="goal-progress-row"><span class="goal-current serif">${currentLabel}</span><span class="goal-target">of ${targetLabel}${unit}</span><span class="goal-remain">${goal.completed ? 'what a lovely thing' : `${percent}% there`}</span></div>
    <div class="goal-trail ${goal.completed ? 'is-complete' : ''}" role="img" aria-label="${goal.completed ? 'Goal complete' : `${trailPct}% of the way to ${esc(goal.title)}`}">
      <div class="gt-track">
        <span class="gt-fill" style="width:${trailPct}%"></span>
        ${[25, 50, 75, 100].map((m) => `<span class="gt-node ${trailPct >= m ? 'on' : ''} ${m === 100 ? 'end' : ''}" style="left:${m}%">${m === 100 && (goal.completed || trailPct >= 100) ? icon('flower', 'ic-xs') : ''}</span>`).join('')}
        ${goal.completed ? '' : `<span class="gt-walker" style="left:${trailPct}%">${icon('leaf', 'ic-xs')}</span>`}
      </div>
    </div>
    <div class="goal-foot">
      <span class="goal-deadline">${icon('calendar', 'ic-xs')} ${esc(deadlineText(goal))}</span>
      <div class="goal-actions">
        ${goal.completed ? '' : `<button class="btn btn-soft btn-xs" data-action="log-goal" data-id="${esc(goal.id)}">${icon('plus', 'ic-xs')} Log progress</button>`}
        <button class="icon-btn sm" data-action="edit-goal" data-id="${esc(goal.id)}" aria-label="Edit goal">${icon('edit', 'ic-sm')}</button>
      </div>
    </div>
  </article>`;
}

export function renderGoals(state, ui) {
  const wg = widgetGate(state.profile, 'goals');
  const goals = state.goals || [];
  const active = goals.filter((g) => !g.completed);
  const complete = goals.filter((g) => g.completed);
  const avg = goals.length ? Math.round(goals.reduce((n, g) => n + (g.completed ? 100 : pct(Math.min(g.current, g.target), g.target)), 0) / goals.length) : 0;
  const goalC = 2 * Math.PI * 44;
  const goalOff = goalC * (1 - Math.max(0, Math.min(100, avg)) / 100);
  return `<div class="view-wrap goals-view">
    ${pageHead('What you are growing toward', 'Goals', 'Big things, broken into gentle progress. Update them a little at a time.',
      `<button class="btn btn-primary btn-sm" data-action="add-goal">${icon('plus', 'ic-sm')} New goal</button>`, 'goals')}
    ${wg.show('summary') ? `<section class="goals-summary card">
      <div class="goals-quote"><span class="eyebrow">A thought for the season</span><p class="serif italic">“Small steps, kept gently, become the direction of a life.”</p></div>
      <div class="goals-summary-visual">
        <div class="goals-compass" role="img" aria-label="Average goal progress: ${avg} percent">
          <svg viewBox="0 0 104 104" aria-hidden="true">
            <defs><linearGradient id="goalGrad" x1="0" y1="0" x2="1" y2="1"><stop offset="0" class="gc-stop-a"/><stop offset="1" class="gc-stop-b"/></linearGradient></defs>
            <circle class="gc-track" cx="52" cy="52" r="44" />
            <circle class="gc-fill" cx="52" cy="52" r="44" stroke-dasharray="${goalC.toFixed(1)}" stroke-dashoffset="${goalOff.toFixed(1)}" transform="rotate(-90 52 52)" />
          </svg>
          <div class="gc-center"><strong>${avg}<small>%</small></strong><span>average</span></div>
        </div>
        <div class="goals-summary-stats">
          <div><strong>${active.length}</strong><span>in progress</span></div>
          <div><strong>${complete.length}</strong><span>completed</span></div>
        </div>
      </div>
    </section>` : ''}
    ${wg.show('active') ? (goals.length === 0 ? emptyState('target', 'What would make this year feel good?', 'Add a goal you care about. You can always change the number or the pace later.', 'Create a goal', 'add-goal') : `
      <div class="goals-grid">${active.map((g) => goalCard(g, state.profile.currency)).join('')}</div>
      ${!active.length ? `<div class="goals-empty card">${emptyState('sparkle', 'Everything is complete', 'A new season, a new aim. Add another goal whenever you feel ready.', 'New goal', 'add-goal')}</div>` : ''}
    `) : ''}
    ${wg.show('completed') ? (complete.length
      ? `<div class="done-section"><div class="section-head"><h2>Completed</h2><span>${complete.length} goal${complete.length === 1 ? '' : 's'} brought to life</span></div><div class="goals-grid">${complete.map((g) => goalCard(g, state.profile.currency)).join('')}</div></div>`
      : (wg.show('active') ? '' : `<div class="done-section"><div class="section-head"><h2>Completed</h2><span>Nothing finished yet</span></div><div class="goals-empty card">${emptyState('target', 'Nothing completed yet', 'When you finish a goal, it rests here. Keep going at your own pace, and it will show up on this shelf.', '', '')}</div></div>`)) : ''}
    ${wg.allHidden ? widgetEmptyHtml('goals') : ''}
  </div>`;
}
