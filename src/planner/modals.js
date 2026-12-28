// Meadow Planner — dialog templates.
import {
  icon, esc, todayKey, fmtDate, fmtLongDate, fmtMoney, fmtNum, fmtMoneyShort, fmtFileSize, relativeDay, pct, getLevelInfo, timeRange,
  computeStreak, TROPHIES, unlockedTrophies, THEMES, STUDY_SUBJECTS, WORKOUT_TYPES, WORKOUT_DATALIST,
  TASK_CATEGORIES, TASK_RECURRENCE, CATEGORY_META, GOAL_AREAS, EXPENSE_CATEGORIES, BOOK_COLORS, NOTE_COLORS, DECK_COLORS,
  HABIT_COLORS, HABIT_ICONS, TODAY_WIDGETS, VIEW_WIDGETS, WEB_CATEGORIES, WEB_COLORS
} from './core.js';
import { ring, moodFace, moodMeta, MOODS, catPill, widgetListHtml, widgetShownCount, VIEW_TITLES } from './views-core.js';
import { searchPlanner } from './search.js';

export function modalShell(inner, opts = {}) {
  return `<div class="modal-overlay" data-overlay="1">
    <div class="modal-card ${opts.size || ''}" role="dialog" aria-modal="true" aria-labelledby="modal-title">
      <button class="modal-close" data-action="close-modal" aria-label="Close dialog">${icon('close', 'ic-sm')}</button>
      ${inner}
    </div>
  </div>`;
}

function mHead(eyebrow, title, sub = '') {
  return `<div class="modal-head"><span class="eyebrow">${esc(eyebrow)}</span><h2 id="modal-title" class="serif">${esc(title)}</h2>${sub ? `<p>${esc(sub)}</p>` : ''}</div>`;
}

/* ---------- Quick add ---------- */
export function modalQuickAdd() {
  const examples = ['Review notes tomorrow at 5pm #study', 'Leg day Friday 6pm #gym !high', 'Call Mom Sunday #personal'];
  return modalShell(`
    ${mHead('Get it out of your head', 'Quick add', 'Type it the way you would say it. Meadow picks out the date, time, category and priority. Save it as a to-do or as a calendar event.')}
    <form data-form="quick-add-modal" autocomplete="off" class="modal-form">
      <div class="qc-icon large">${icon('sparkle')}</div>
      <label class="sr-only" for="quick-add-modal-input">To-do</label>
      <input id="quick-add-modal-input" class="modal-input big" name="text" type="text" maxlength="180" placeholder="e.g. Organic chem review tomorrow at 5pm #study !high" required>
      <div id="quick-preview-modal" class="quick-preview" hidden></div>
      <div class="example-chips">${examples.map((ex) => `<button type="button" class="example-chip" data-action="fill-example" data-text="${esc(ex)}">${esc(ex)}</button>`).join('')}</div>
      <div class="modal-actions"><button type="button" class="btn btn-ghost" data-action="close-modal">Cancel</button><button type="button" class="btn btn-soft" data-action="quick-add-event">${icon('calendar', 'ic-xs')} Add as event</button><button type="submit" class="btn btn-primary">Add to-do ${icon('arrowRight', 'ic-xs')}</button></div>
    </form>`, { size: 'md' });
}

/* ---------- Search ---------- */
export function searchResultsHtml(state, query) {
  const q = String(query || '').trim();
  if (!q) {
    return `<div class="search-hint">
      <span class="search-hint-ico">${icon('search', 'ic-md')}</span>
      <p class="search-hint-title">Find anything in your planner.</p>
      <p>Search to-dos, events, notes, goals, books, journal pages, habits, workouts, flashcards, expenses, bills, study sessions, websites and settings. You can also type something new and add it below.</p>
    </div>`;
  }
  const groups = searchPlanner(state, q);
  const total = groups.reduce((n, g) => n + g.items.length, 0);
  if (!total) {
    return `<div class="search-empty">${icon('search', 'ic-md')}<p><strong>No matches for “${esc(q)}”.</strong></p><p>Try a shorter word or a category like “workouts” or “bills”, or add it as a new to-do or event below.</p></div>`;
  }
  return groups.map((g) => `<div class="search-group">
    <div class="search-group-label">${icon(g.icon, 'ic-xs')}<span>${esc(g.label)}</span><span class="search-count">${g.items.length}</span></div>
    <div class="search-group-items">${g.items.map((it) => `<button type="button" class="search-result" data-action="search-open" data-kind="${esc(it.kind)}" data-id="${esc(it.id || '')}">
      <span class="search-result-ico">${icon(it.icon || g.icon, 'ic-sm')}</span>
      <span class="search-result-main"><strong>${esc(it.title)}</strong><small>${esc(it.sub || '')}</small></span>
      ${icon('arrowRight', 'ic-xs search-result-arrow')}
    </button>`).join('')}</div>
  </div>`).join('');
}

export function modalSearch(state, query = '') {
  const q = String(query || '');
  const hasQuery = !!q.trim();
  return modalShell(`
    ${mHead('Find anything', 'Search', 'Type to search everything at once. Press Enter to open the first match, or add what you typed as a new to-do or event.')}
    <div class="modal-form search-form" role="search">
      <label class="sr-only" for="search-input">Search your planner</label>
      <div class="search-field">
        <span class="search-field-ico">${icon('search', 'ic-sm')}</span>
        <input id="search-input" class="modal-input big search-input" name="q" type="search" maxlength="120" placeholder="Search or type something new…" value="${esc(q)}" autocomplete="off" spellcheck="false">
      </div>
      <div id="search-results" class="search-results" aria-live="polite">${searchResultsHtml(state, q)}</div>
      <div class="modal-actions search-actions">
        <button type="button" class="btn btn-ghost" data-action="close-modal">Close</button>
        <span class="push-left"></span>
        <button type="button" class="btn btn-soft search-add" data-action="search-add-event" ${hasQuery ? '' : 'disabled'}>${icon('calendar', 'ic-xs')} Add as event</button>
        <button type="button" class="btn btn-primary search-add" data-action="search-add-task" ${hasQuery ? '' : 'disabled'}>${icon('todo', 'ic-xs')} Add as to-do</button>
      </div>
    </div>`, { size: 'md search-modal' });
}

function modalFoot(cancel = 'Cancel', submit = 'Save', extra = '') {
  return `<div class="modal-actions">${extra}<button type="button" class="btn btn-ghost" data-action="close-modal">${esc(cancel)}</button><button type="submit" class="btn btn-primary">${esc(submit)}</button></div>`;
}

/* ---------- Task ---------- */
export function modalTask(task, defaults = {}) {
  const t = task || { title: '', due: defaults.due ?? todayKey(), time: '', category: defaults.category || 'personal', priority: 'medium', notes: '', recurrence: '' };
  const editing = !!task;
  const catOpts = Object.entries(TASK_CATEGORIES).map(([k, m]) => `<option value="${k}" ${t.category === k ? 'selected' : ''}>${m.label}</option>`).join('');
  const recOpts = [['', 'Does not repeat'], ...Object.entries(TASK_RECURRENCE)].map(([v, l]) => `<option value="${v}" ${(t.recurrence || '') === v ? 'selected' : ''}>${esc(l)}</option>`).join('');
  return modalShell(`
    ${mHead(editing ? 'Edit to-do' : 'A small next step', editing ? 'Edit to-do' : 'Add a to-do')}
    <form data-form="task-form" data-id="${esc(t.id || '')}" class="modal-form form-grid two" autocomplete="off">
      <label class="field span-2"><span>What needs doing?</span><input name="title" type="text" maxlength="140" required value="${esc(t.title)}" placeholder="e.g. Review cell signaling notes"></label>
      <label class="field"><span>Due date <small>optional</small></span><input name="due" type="date" value="${esc(t.due || '')}"></label>
      <label class="field"><span>Time <small>optional</small></span><input name="time" type="time" value="${esc(t.time || '')}"></label>
      <label class="field"><span>Category</span><select name="category">${catOpts}</select></label>
      <label class="field"><span>Priority</span><select name="priority">${[['low', 'Low — no rush'], ['medium', 'Medium — this week'], ['high', 'High — needs attention']].map(([v, l]) => `<option value="${v}" ${t.priority === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      <label class="field span-2"><span>Repeats <small>when you finish it, the next one is added</small></span><select name="recurrence">${recOpts}</select></label>
      <label class="field span-2"><span>Notes <small>optional</small></span><textarea name="notes" rows="3" maxlength="600" placeholder="Anything to remember…">${esc(t.notes || '')}</textarea></label>
      <div class="span-2">${modalFoot('Cancel', editing ? 'Save changes' : 'Add to-do', editing ? `${t.done ? '' : `<button type="button" class="btn btn-ghost push-left" data-action="miss-task" data-id="${esc(t.id)}">${icon('missed', 'ic-xs')} Mark as missed</button>`}<button type="button" class="btn btn-ghost danger-text${t.done ? ' push-left' : ''}" data-action="delete-task" data-id="${esc(t.id)}">${icon('trash', 'ic-xs')} Delete</button>` : '')}</div>
    </form>`, { size: 'md' });
}

/* ---------- Event ---------- */
export function modalEvent(event, defaults = {}) {
  const ev = event || { title: '', date: defaults.date || todayKey(), start: defaults.start || '', end: defaults.end || '', category: 'personal', location: '', notes: '' };
  const editing = !!event;
  const catOpts = Object.entries(CATEGORY_META).map(([k, m]) => `<option value="${k}" ${ev.category === k ? 'selected' : ''}>${m.label}</option>`).join('');
  return modalShell(`
    ${mHead(editing ? 'Calendar event' : 'Make some room', editing ? 'Edit event' : 'New event')}
    <form data-form="event-form" data-id="${esc(ev.id || '')}" class="modal-form form-grid two" autocomplete="off">
      <label class="field span-2"><span>Event name</span><input name="title" type="text" maxlength="100" required value="${esc(ev.title)}" placeholder="e.g. Study block at the library"></label>
      <label class="field"><span>Date</span><input name="date" type="date" required value="${esc(ev.date)}"></label>
      <label class="field"><span>Category</span><select name="category">${catOpts}</select></label>
      <label class="field"><span>Starts <small>optional</small></span><input name="start" type="time" value="${esc(ev.start || '')}"></label>
      <label class="field"><span>Ends <small>optional</small></span><input name="end" type="time" value="${esc(ev.end || '')}"></label>
      <label class="field span-2"><span>Place <small>optional</small></span><input name="location" type="text" maxlength="80" value="${esc(ev.location || '')}" placeholder="Room, café, gym…"></label>
      <label class="field span-2"><span>Notes <small>optional</small></span><textarea name="notes" rows="2" maxlength="500">${esc(ev.notes || '')}</textarea></label>
      <div class="span-2">${modalFoot('Cancel', editing ? 'Save changes' : 'Add event', editing ? `<button type="button" class="btn btn-ghost danger-text push-left" data-action="delete-event" data-id="${esc(ev.id)}">${icon('trash', 'ic-xs')} Delete</button>` : '')}</div>
    </form>`, { size: 'md' });
}

/* ---------- Day plan block ---------- */
export function modalPlanBlock(block, defaults = {}) {
  const b = block || { title: '', start: defaults.start || '', end: defaults.end || '', category: defaults.category || 'study', fixed: false };
  const editing = !!block;
  const catOpts = Object.entries(TASK_CATEGORIES).map(([k, m]) => `<option value="${k}" ${b.category === k ? 'selected' : ''}>${m.label}</option>`).join('');
  return modalShell(`
    ${mHead(editing ? 'Edit block' : 'Add a block', editing ? 'Edit block' : 'New block', 'Set a start and end time, or leave the times empty to place it later.')}
    <form data-form="plan-block-form" data-id="${esc(b.id || '')}" class="modal-form form-grid two" autocomplete="off">
      <label class="field span-2"><span>What are you doing?</span><input name="title" type="text" maxlength="120" required value="${esc(b.title)}" placeholder="e.g. Biology homework"></label>
      <label class="field"><span>Starts <small>optional</small></span><input name="start" type="time" value="${esc(b.start || '')}"></label>
      <label class="field"><span>Ends <small>optional</small></span><input name="end" type="time" value="${esc(b.end || '')}"></label>
      <label class="field"><span>Category</span><select name="category">${catOpts}</select></label>
      <label class="check-field"><input type="checkbox" name="fixed" ${b.fixed ? 'checked' : ''}><span>Keep this time fixed when I optimize</span></label>
      <div class="span-2">${modalFoot('Cancel', editing ? 'Save changes' : 'Add block', editing ? `<button type="button" class="btn btn-ghost danger-text push-left" data-action="delete-plan-block" data-id="${esc(b.id)}">${icon('trash', 'ic-xs')} Delete</button>` : '')}</div>
    </form>`, { size: 'md' });
}

/* ---------- Habit ---------- */
export function modalHabit(habit) {
  const h = habit || { name: '', icon: 'stretch', color: HABIT_COLORS[0], targetPerWeek: 7 };
  const editing = !!habit;
  return modalShell(`
    ${mHead(editing ? 'Tend your ritual' : 'Plant a small ritual', editing ? 'Edit habit' : 'New habit')}
    <form data-form="habit-form" data-id="${esc(h.id || '')}" class="modal-form" autocomplete="off">
      <label class="field"><span>Habit name</span><input name="name" type="text" maxlength="60" required value="${esc(h.name)}" placeholder="e.g. Morning stretch"></label>
      <div class="field"><span>Icon</span><div class="choice-grid icons">${HABIT_ICONS.map((ic) => `<label class="icon-choice"><input type="radio" name="icon" value="${ic.id}" ${h.icon === ic.id ? 'checked' : ''}><span title="${ic.label}">${icon(ic.id)}</span></label>`).join('')}</div></div>
      <div class="field"><span>Colour</span><div class="color-row">${HABIT_COLORS.map((c) => `<label class="color-choice"><input type="radio" name="color" value="${c}" ${h.color === c ? 'checked' : ''}><span style="background:${c}"></span></label>`).join('')}</div></div>
      <label class="field"><span>Days per week <small>a gentle target</small></span><select name="targetPerWeek">${[2, 3, 4, 5, 6, 7].map((n) => `<option value="${n}" ${Number(h.targetPerWeek) === n ? 'selected' : ''}>${n} ${n === 7 ? 'days — every day' : 'days a week'}</option>`).join('')}</select></label>
      <div class="modal-actions">${editing ? `<button type="button" class="btn btn-ghost danger-text" data-action="delete-habit" data-id="${esc(h.id)}">${icon('trash', 'ic-xs')} Delete</button>` : ''}<span class="push-left"></span><button type="button" class="btn btn-ghost" data-action="close-modal">Cancel</button><button type="submit" class="btn btn-primary">${editing ? 'Save habit' : 'Plant habit'}</button></div>
    </form>`, { size: 'md' });
}

/* ---------- Workout ---------- */
export function modalWorkout(draft, unit = 'kg', editing = false) {
  const rows = (draft.exercises || []).map((ex, i) => `<div class="exercise-edit-row" data-ex-index="${i}">
      <span class="drag-dots">${icon('dumbbell', 'ic-sm')}</span>
      <input list="exercise-datalist" data-ex-field="name" type="text" maxlength="60" placeholder="Exercise name" value="${esc(ex.name || '')}" aria-label="Exercise ${i + 1} name">
      <label class="mini-field"><span>Sets</span><input data-ex-field="sets" type="number" min="1" max="30" value="${esc(ex.sets ?? 3)}" aria-label="Sets"></label>
      <label class="mini-field"><span>Reps</span><input data-ex-field="reps" type="number" min="0" max="999" value="${esc(ex.reps ?? 8)}" aria-label="Reps"></label>
      <label class="mini-field weight"><span>${esc(unit)}</span><input data-ex-field="weight" type="number" min="0" step="0.5" value="${esc(ex.weight ?? '')}" placeholder="0" aria-label="Weight in ${esc(unit)}"></label>
      <button type="button" class="icon-btn sm" data-action="w-remove-exercise" data-index="${i}" aria-label="Remove exercise">${icon('close', 'ic-sm')}</button>
    </div>`).join('');
  return modalShell(`
    ${mHead(editing ? 'Workout log' : 'One session at a time', editing ? 'Edit workout' : 'Log a workout', 'Add the exercises you did. Leave weight empty for bodyweight or cardio moves.')}
    <form data-form="workout-form" data-id="${esc(draft.id || '')}" class="modal-form" autocomplete="off">
      <div class="form-grid two">
        <label class="field span-2"><span>Workout name</span><input name="name" type="text" maxlength="80" required value="${esc(draft.name || '')}" placeholder="e.g. Lower body strength"></label>
        <label class="field"><span>Type</span><select name="type">${WORKOUT_TYPES.map((t) => `<option ${draft.type === t ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
        <label class="field"><span>Date</span><input name="date" type="date" required value="${esc(draft.date || todayKey())}"></label>
        <label class="field"><span>Duration <small>minutes</small></span><input name="durationMin" type="number" min="0" max="600" value="${esc(draft.durationMin ?? 45)}"></label>
        <label class="field"><span>Photo / screenshot <small>optional</small></span>
          <input type="file" id="workout-photo-input" accept="image/*" hidden>
          ${draft.photo ? `<div class="photo-attached"><img src="${esc(draft.photo)}" alt="Workout attachment preview"><button type="button" class="text-btn danger" data-action="w-photo-remove">Remove photo</button></div>` : `<button type="button" class="btn btn-soft btn-sm photo-pick-btn" data-action="w-photo-pick">${icon('camera', 'ic-sm')} Attach a photo</button>`}
        </label>
      </div>
      <div class="exercise-edit-head"><span class="eyebrow">Exercises</span><button type="button" class="link-btn" data-action="w-add-exercise">${icon('plus', 'ic-xs')} Add exercise</button></div>
      <div class="exercise-edit-list">${rows || '<p class="muted small">No exercises yet. Add one, or save a cardio or mobility session without sets.</p>'}</div>
      <datalist id="exercise-datalist">${WORKOUT_DATALIST.map((n) => `<option value="${esc(n)}"></option>`).join('')}</datalist>
      <label class="field"><span>Notes <small>optional</small></span><textarea name="notes" rows="2" maxlength="600" placeholder="How did it feel? Anything to remember for next time?">${esc(draft.notes || '')}</textarea></label>
      <div class="modal-actions"><button type="button" class="btn btn-ghost" data-action="close-modal">Cancel</button><button type="submit" class="btn btn-primary">${editing ? 'Save workout' : `Log workout <span class="xp-tag">+60 XP</span>`}</button></div>
    </form>`, { size: 'lg' });
}

/* ---------- Import workouts ---------- */
export function modalImport(importState) {
  const st = importState || {};
  const workouts = st.workouts || [];
  let content;
  if (st.error) {
    content = `<div class="import-error">${icon('info', 'ic-sm')}<div><strong>We couldn't read that file yet.</strong><p>${esc(st.error)}</p></div></div>`;
  } else if (workouts.length) {
    content = `<div class="import-success"><span class="success-ico">${icon('check', 'ic-sm')}</span><div><strong>${esc(st.fileName)}</strong><p>Found <strong>${workouts.length} workout${workouts.length === 1 ? '' : 's'}</strong>${st.format ? ` from a ${esc(st.format)} file` : ''}. Ready when you are.</p></div></div>
      <div class="import-preview-list">${workouts.slice(0, 8).map((w) => `<div class="import-preview-item">
        <span class="ip-date">${esc(fmtDate(w.date, { month: 'short', day: 'numeric' }))}</span>
        <div class="ip-main"><strong>${esc(w.name)}</strong><span>${esc(w.type)} · ${(w.exercises || []).length} exercise${(w.exercises || []).length === 1 ? '' : 's'}${w.durationMin ? ` · ${w.durationMin} min` : ''}</span></div>
        <span class="ip-ex">${esc((w.exercises || []).slice(0, 2).map((e) => e.name).join(', '))}${(w.exercises || []).length > 2 ? '…' : ''}</span>
      </div>`).join('')}${workouts.length > 8 ? `<p class="muted small center">+ ${workouts.length - 8} more will be added too.</p>` : ''}</div>
      <div class="modal-actions"><button type="button" class="btn btn-ghost" data-action="import-reset">Choose another file</button><button type="button" class="btn btn-primary" data-action="confirm-import">Add ${workouts.length} workout${workouts.length === 1 ? '' : 's'} ${icon('arrowRight', 'ic-xs')}</button></div>`;
  } else {
    content = `<button type="button" class="import-dropzone" id="import-dropzone" data-action="import-pick">
        <span class="drop-ico">${icon('upload')}</span>
        <strong>Drop your workout file here</strong>
        <span>or <em>browse your device</em></span>
        <small>CSV, JSON or TXT · up to 2 MB · stays on this device</small>
      </button>
      <input type="file" id="import-file-input" accept=".csv,.tsv,.json,.txt,.md,.log,text/csv,text/plain,application/json" hidden>
      <div class="import-tips">
        <div><strong>${icon('upload', 'ic-xs')} Hevy / Strong CSV exports</strong><p>Upload the CSV as it is. We group sets into workouts and convert lb to kg when needed.</p></div>
        <div><strong>${icon('file', 'ic-xs')} Spreadsheet or plain text</strong><p>Columns like Date, Workout Name, Exercise Name, Set Order, Weight, Reps — or lines like “Bench Press 3x8 60kg”.</p></div>
      </div>`;
  }
  return modalShell(`
    ${mHead('From your phone or spreadsheet', 'Upload your workouts', 'Bring your workout history into one calm place. Nothing leaves this browser.')}
    <div class="import-body">${content}</div>
    <div class="import-foot"><button type="button" class="link-btn" data-action="download-sample-csv">${icon('download', 'ic-xs')} Download a sample CSV</button><span class="muted small">Weight columns marked “kg” are kept as kg; “lbs” are converted.</span></div>`, { size: 'lg' });
}

/* ---------- Deck ---------- */
export function modalDeck(draft, editing = false, importOpen = false, importText = '') {
  const cards = draft.cards || [];
  return modalShell(`
    ${mHead(editing ? 'Edit deck' : 'Active recall', editing ? 'Edit deck' : 'New flashcard deck', 'Front is the question or cue. Back is the answer you want to recall.')}
    <form data-form="deck-form" data-id="${esc(draft.id || '')}" class="modal-form" autocomplete="off">
      <div class="form-grid two">
        <label class="field"><span>Deck name</span><input name="name" type="text" maxlength="60" required value="${esc(draft.name || '')}" placeholder="e.g. Cell biology"></label>
        <div class="field"><span>Colour</span><div class="color-row">${DECK_COLORS.map((c) => `<label class="color-choice"><input type="radio" name="color" value="${c}" ${draft.color === c ? 'checked' : ''}><span style="background:${c}"></span></label>`).join('')}</div></div>
      </div>
      <div class="exercise-edit-head"><span class="eyebrow">Cards · ${cards.length}</span><div class="deck-head-actions"><button type="button" class="link-btn" data-action="deck-add-card">${icon('plus', 'ic-xs')} Add card</button><button type="button" class="link-btn" data-action="deck-import-toggle" aria-expanded="${importOpen ? 'true' : 'false'}">${icon('upload', 'ic-xs')} Import cards</button></div></div>
      ${importOpen ? `<div class="deck-import-panel">
        <label class="eyebrow" for="deck-import-text">Paste cards</label>
        <textarea id="deck-import-text" rows="6" maxlength="60000" placeholder="Front of card | Back of card&#10;Mitochondria | The powerhouse of the cell&#10;ATP synthase | Makes ATP using a proton gradient" spellcheck="false">${esc(importText || '')}</textarea>
        <p class="tiny-note">${icon('info', 'ic-xs')} One card per line. Separate the front and back with | or a tab. A “Front | Back” header line is skipped. Up to 500 cards at once.</p>
        <div class="deck-import-actions"><button type="button" class="btn btn-ghost btn-xs" data-action="deck-import-toggle">Close</button><button type="button" class="btn btn-soft btn-xs" data-action="deck-import-add">${icon('plus', 'ic-xs')} Add to deck</button></div>
      </div>` : ''}
      <div class="deck-card-editor">${cards.map((c, i) => `<div class="deck-edit-row" data-card-index="${i}">
        <span class="deck-edit-num">${i + 1}</span>
        <div class="deck-edit-fields"><label><span>Front</span><input data-card-field="front" type="text" maxlength="300" value="${esc(c.front || '')}" placeholder="Question or cue"></label><label><span>Back</span><textarea data-card-field="back" rows="2" maxlength="600" placeholder="Answer">${esc(c.back || '')}</textarea></label></div>
        <button type="button" class="icon-btn sm" data-action="deck-remove-card" data-index="${i}" aria-label="Remove card">${icon('close', 'ic-sm')}</button>
      </div>`).join('')}</div>
      <div class="modal-actions">${editing ? `<button type="button" class="btn btn-ghost danger-text" data-action="delete-deck" data-id="${esc(draft.id)}">${icon('trash', 'ic-xs')} Delete deck</button><span class="push-left"></span>` : '<span class="push-left"></span>'}<button type="button" class="btn btn-ghost" data-action="close-modal">Cancel</button><button type="submit" class="btn btn-primary">${editing ? 'Save deck' : 'Create deck'}</button></div>
    </form>`, { size: 'lg' });
}

/* ---------- Study session ---------- */
export function modalStudy() {
  return modalShell(`
    ${mHead('Offline study', 'Log a study session', 'Studied away from the timer? Add it here so your week still reflects the effort.')}
    <form data-form="study-form" class="modal-form form-grid two" autocomplete="off">
      <label class="field span-2"><span>Subject</span><select name="subject">${STUDY_SUBJECTS.map((s) => `<option>${s}</option>`).join('')}</select></label>
      <label class="field"><span>Minutes</span><input name="minutes" type="number" min="5" max="600" step="5" value="30" required></label>
      <label class="field"><span>Date</span><input name="date" type="date" value="${todayKey()}" required></label>
      <div class="span-2">${modalFoot('Cancel', 'Log session')}</div>
    </form>`, { size: 'md' });
}

/* ---------- Custom timer length ---------- */
export function modalTimerCustom(durations = {}) {
  const current = Number(durations.custom) || 30;
  return modalShell(`
    ${mHead('Your own pace', 'Set your timer', 'Pick how many minutes you want to focus for. You can change this any time.')}
    <form data-form="timer-custom-form" class="modal-form" autocomplete="off">
      <label class="field"><span>Minutes <small>1 to 600</small></span><input name="minutes" type="number" min="1" max="600" step="1" value="${current}" required></label>
      <div class="modal-actions"><button type="button" class="btn btn-ghost" data-action="close-modal">Cancel</button><button type="submit" class="btn btn-primary">Set timer</button></div>
    </form>`, { size: 'sm' });
}

/* ---------- Flashcard review ---------- */
export function modalReview(state, review) {
  const deck = (state.decks || []).find((d) => d.id === review.deckId);
  if (!deck) return '';
  const ids = review.ids || [];
  if (review.index >= ids.length) {
    return modalShell(`
      <div class="review-done">
        <span class="review-done-ico">${icon('sparkle')}</span>
        <span class="eyebrow">Deck reviewed</span>
        <h2 id="modal-title" class="serif">A little wiser than a minute ago.</h2>
        <p>You went through <strong>${ids.length} card${ids.length === 1 ? '' : 's'}</strong> from <em>${esc(deck.name)}</em>.</p>
        <div class="review-summary"><div><strong>${review.got || 0}</strong><span>got it</span></div><div><strong>${review.again || 0}</strong><span>to revisit</span></div></div>
        <p class="tiny-note">“Again” cards return in 5 minutes. “Got it” cards move further along their spaced repetition path.</p>
        <button class="btn btn-primary btn-block" data-action="close-modal">Lovely, back to studying</button>
      </div>`, { size: 'md' });
  }
  const card = (deck.cards || []).find((c) => c.id === ids[review.index]);
  if (!card) {
    return modalShell(`<div class="review-done"><h2 id="modal-title" class="serif">Deck finished</h2><button class="btn btn-primary" data-action="close-modal">Close</button></div>`, { size: 'md' });
  }
  const progress = pct(review.index, ids.length);
  return modalShell(`
    <div class="review-head"><div><span class="eyebrow">Reviewing</span><h2 id="modal-title" class="serif">${esc(deck.name)}</h2></div><span class="soft-count">${review.index + 1} / ${ids.length}</span></div>
    <div class="progress-bar"><span style="width:${progress}%"></span></div>
    <button class="review-card ${review.flipped ? 'flipped' : ''}" data-action="review-flip" aria-label="Flip flashcard" style="--deck:${deck.color || '#6c86a3'}">
      <span class="review-side-label">${review.flipped ? 'Answer' : 'Question'}</span>
      <span class="review-text">${esc(review.flipped ? card.back : card.front)}</span>
      <span class="review-flip-hint">${review.flipped ? 'How did you do?' : `${icon('restart', 'ic-xs')} Click or press Space to reveal`}</span>
    </button>
    ${review.flipped ? `<div class="review-rate-row"><button class="btn btn-again" data-action="review-rate" data-rating="again">${icon('restart', 'ic-xs')} Again <small>in 5 min</small></button><button class="btn btn-got" data-action="review-rate" data-rating="good">${icon('check', 'ic-xs')} Got it <small>+5 XP</small></button></div>` : `<button class="btn btn-primary btn-block" data-action="review-flip">Reveal answer</button>`}
    <button class="text-btn center-btn" data-action="close-modal">End review for now</button>`, { size: 'md' });
}

/* ---------- Goals ---------- */
export function modalGoal(goal) {
  const g = goal || { title: '', why: '', category: 'personal', current: 0, target: 10, unit: '', deadline: '', completed: false };
  const editing = !!goal;
  const areaOpts = Object.entries(GOAL_AREAS).map(([k, m]) => `<option value="${k}" ${g.category === k ? 'selected' : ''}>${m.label}</option>`).join('');
  return modalShell(`
    ${mHead(editing ? 'Tend your goal' : 'What are you growing toward?', editing ? 'Edit goal' : 'New goal', 'Numbers are just a compass, not a verdict.')}
    <form data-form="goal-form" data-id="${esc(g.id || '')}" class="modal-form form-grid two" autocomplete="off">
      <label class="field span-2"><span>Goal</span><input name="title" type="text" maxlength="90" required value="${esc(g.title)}" placeholder="e.g. Read 12 books this year"></label>
      <label class="field span-2"><span>Why it matters <small>optional</small></span><input name="why" type="text" maxlength="140" value="${esc(g.why || '')}" placeholder="A little note to your future self"></label>
      <label class="field"><span>Area of life</span><select name="category">${areaOpts}</select></label>
      <label class="field"><span>Target date <small>optional</small></span><input name="deadline" type="date" value="${esc(g.deadline || '')}"></label>
      <label class="field"><span>Starting / current amount</span><input name="current" type="number" step="any" min="0" value="${esc(g.current ?? 0)}"></label>
      <label class="field"><span>Target amount</span><input name="target" type="number" step="any" min="0.01" required value="${esc(g.target ?? 10)}"></label>
      <label class="field"><span>Unit <small>optional</small></span><input name="unit" type="text" maxlength="24" value="${esc(g.unit || '')}" placeholder="books, hours, workouts…"></label>
      <div class="span-2">${modalFoot('Cancel', editing ? 'Save goal' : 'Create goal', editing ? `<button type="button" class="btn btn-ghost danger-text push-left" data-action="delete-goal" data-id="${esc(g.id)}">${icon('trash', 'ic-xs')} Delete</button>` : '')}</div>
    </form>`, { size: 'md' });
}

export function modalGoalProgress(goal, currency = 'USD') {
  const area = GOAL_AREAS[goal.category] || GOAL_AREAS.personal;
  const isMoney = goal.category === 'money';
  const remaining = Math.max(0, goal.target - goal.current);
  const bumps = isMoney ? [10, 25, 50, 100] : [1, 5, 10, 25];
  const fmt = (v) => isMoney ? fmtMoneyShort(v, currency) : `${fmtNum(v, 1)}${goal.unit ? ' ' + goal.unit : ''}`;
  return modalShell(`
    ${mHead('A little further', 'Log progress', goal.title)}
    <form data-form="goal-progress" data-id="${esc(goal.id)}" class="modal-form" autocomplete="off">
      <div class="goal-progress-top"><div><span class="eyebrow">Now</span><strong class="serif">${esc(fmt(goal.current))}</strong></div><span class="arrow-sep">${icon('arrowRight')}</span><div><span class="eyebrow">Goal</span><strong class="serif">${esc(fmt(goal.target))}</strong></div></div>
      <div class="progress-bar lg"><span style="width:${pct(goal.current, goal.target)}%;--goal:${area.color}"></span></div>
      <div class="field"><span>Add to your progress</span><div class="bump-row">${bumps.map((b) => `<button type="button" class="bump-btn" data-action="goal-bump" data-amount="${b}" ${b > remaining ? 'disabled' : ''}>+${esc(fmt(b))}</button>`).join('')}</div></div>
      <label class="field"><span>Or type your new total</span><input id="goal-progress-input" name="current" type="number" step="any" min="0" value="${esc(round2(goal.current))}" required></label>
      <div class="modal-actions"><button type="button" class="btn btn-ghost" data-action="close-modal">Cancel</button><button type="submit" class="btn btn-primary">Save progress <span class="xp-tag">+5 XP</span></button></div>
    </form>`, { size: 'sm' });
}
function round2(n) { return Math.round((Number(n) || 0) * 100) / 100; }

/* ---------- Book ---------- */
export function modalBook(book) {
  const b = book || { title: '', author: '', totalPages: 300, currentPage: 0, status: 'reading', color: BOOK_COLORS[0] };
  const editing = !!book;
  return modalShell(`
    ${mHead(editing ? 'Your shelf' : 'Something lovely to read', editing ? 'Edit book' : 'Add a book')}
    <form data-form="book-form" data-id="${esc(b.id || '')}" class="modal-form form-grid two" autocomplete="off">
      <label class="field span-2"><span>Title</span><input name="title" type="text" maxlength="100" required value="${esc(b.title)}" placeholder="Book title"></label>
      <label class="field span-2"><span>Author</span><input name="author" type="text" maxlength="80" value="${esc(b.author || '')}" placeholder="Author"></label>
      <label class="field"><span>Total pages</span><input name="totalPages" type="number" min="1" max="20000" required value="${esc(b.totalPages)}"></label>
      <label class="field"><span>Current page</span><input name="currentPage" type="number" min="0" max="20000" value="${esc(b.currentPage || 0)}"></label>
      <label class="field"><span>Shelf</span><select name="status">${[['reading', 'Currently reading'], ['want', 'Want to read'], ['finished', 'Finished']].map(([v, l]) => `<option value="${v}" ${b.status === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      <div class="field"><span>Cover colour</span><div class="color-row">${BOOK_COLORS.map((c) => `<label class="color-choice"><input type="radio" name="color" value="${c}" ${b.color === c ? 'checked' : ''}><span style="background:${c}"></span></label>`).join('')}</div></div>
      <div class="field span-2 book-pdf-field">
        <span>Book PDF <small>optional — read it inside Meadow</small></span>
        <div class="book-pdf-row">
          <span class="book-pdf-status">${b.pdf ? `${esc(b.pdf.name || 'Attached PDF')}${b.pdf.size ? ` · ${esc(fmtFileSize(b.pdf.size))}` : ''}` : 'No PDF attached. Choose one to read this book in Meadow.'}</span>
          <input type="file" id="book-pdf-file-input" accept="application/pdf,.pdf" hidden>
          <button type="button" class="btn btn-soft btn-sm" data-action="pick-book-pdf">${icon('upload', 'ic-xs')} ${b.pdf ? 'Replace PDF' : 'Choose PDF'}</button>
          ${b.pdf ? `<button type="button" class="text-btn danger" data-action="remove-book-pdf">Remove</button>` : ''}
        </div>
      </div>
      <div class="span-2">${modalFoot('Cancel', editing ? 'Save book' : 'Add to shelf', editing ? `<button type="button" class="btn btn-ghost danger-text push-left" data-action="delete-book" data-id="${esc(b.id)}">${icon('trash', 'ic-xs')} Remove</button>` : '')}</div>
    </form>`, { size: 'md' });
}

/* ---------- Money ---------- */
export function modalExpense(defaultDate = todayKey(), currency = 'USD') {
  const sym = currencySymbolLocal(currency);
  return modalShell(`
    ${mHead('Without judgement', 'Add an expense', 'Put in what you spend as you go, and the month takes care of itself.')}
    <form data-form="expense-form" class="modal-form form-grid two" autocomplete="off">
      <label class="field span-2"><span>What was it for?</span><input name="title" type="text" maxlength="80" required placeholder="e.g. Trader Joe’s run"></label>
      <label class="field"><span>Amount <small>${esc(sym)}</small></span><input name="amount" type="number" min="0.01" step="0.01" required placeholder="0.00"></label>
      <label class="field"><span>Date</span><input name="date" type="date" value="${esc(defaultDate)}" required></label>
      <label class="field span-2"><span>Category</span><div class="category-choice-grid">${Object.entries(EXPENSE_CATEGORIES).map(([k, m], i) => `<label class="cat-choice"><input type="radio" name="category" value="${k}" ${i === 0 ? 'checked' : ''}><span style="--cat:${m.color}">${icon(m.icon, 'ic-sm')}${m.label}</span></label>`).join('')}</div></label>
      <div class="span-2">${modalFoot('Cancel', 'Add expense')}</div>
    </form>`, { size: 'md' });
}
function currencySymbolLocal(c) { return { USD: '$', EUR: '€', GBP: '£', INR: '₹', CAD: 'CA$', AUD: 'A$' }[c] || '$'; }

export function modalBudget(currency = 'USD') {
  return modalShell(`
    ${mHead('A gentle boundary', 'Monthly budget', 'A number to guide you, not to scold you.')}
    <form data-form="budget-form" class="modal-form" autocomplete="off">
      <label class="field"><span>Monthly budget (${esc(currency)})</span><input name="budget" type="number" min="0" step="10" required placeholder="1200"></label>
      <div class="modal-actions"><button type="button" class="btn btn-ghost" data-action="close-modal">Cancel</button><button type="submit" class="btn btn-primary">Save budget</button></div>
    </form>`, { size: 'sm' });
}

/* ---------- Note ---------- */
export function modalNote(note) {
  const n = note || { title: '', body: '', color: NOTE_COLORS[0], pinned: false };
  const editing = !!note;
  return modalShell(`
    ${mHead(editing ? 'A little corner for thoughts' : 'A blank page', editing ? 'Edit note' : 'New note')}
    <form data-form="note-form" data-id="${esc(n.id || '')}" class="modal-form" autocomplete="off">
      ${n.bookId ? `<div class="note-source">${icon('bookOpen', 'ic-xs')}<span>From <strong>${esc(n.bookTitle || 'a book')}</strong>${n.bookPage ? ` · page ${esc(n.bookPage)}` : ''}. Edit it here or in the reader.</span></div>` : ''}
      <label class="field"><span>Title</span><input name="title" type="text" maxlength="90" value="${esc(n.title || '')}" placeholder="Untitled note"></label>
      <label class="field"><span>Note</span><textarea name="body" rows="8" maxlength="6000" placeholder="Lists, ideas, tiny observations…">${esc(n.body || '')}</textarea></label>
      <div class="form-grid two">
        <div class="field"><span>Paper colour</span><div class="color-row">${NOTE_COLORS.map((c) => `<label class="color-choice note-color-choice"><input type="radio" name="color" value="${c}" ${n.color === c ? 'checked' : ''}><span style="background:${c}"></span></label>`).join('')}</div></div>
        <label class="check-field"><input type="checkbox" name="pinned" ${n.pinned ? 'checked' : ''}><span>Pin this note to the top</span></label>
      </div>
      <div class="modal-actions">${editing ? `<button type="button" class="btn btn-ghost danger-text" data-action="delete-note" data-id="${esc(n.id)}">${icon('trash', 'ic-xs')} Delete</button><span class="push-left"></span>` : '<span class="push-left"></span>'}<button type="button" class="btn btn-ghost" data-action="close-modal">Cancel</button><button type="submit" class="btn btn-primary">${editing ? 'Save note' : 'Save note'}</button></div>
    </form>`, { size: 'md' });
}

/* ---------- Web page site ---------- */
export function modalWebLink(link, preset = {}) {
  const l = link || { name: preset.name || '', url: preset.url || '', category: preset.category || 'study', note: preset.note || '', color: preset.color || WEB_COLORS[1], pinned: !!preset.pinned };
  const editing = !!link;
  const cat = WEB_CATEGORIES[l.category] ? l.category : 'other';
  return modalShell(`
    ${mHead(editing ? 'Keep it tidy' : 'A new place to visit', editing ? 'Edit website' : 'Add website', 'Paste any link and give it a short name. It opens in a new tab, so Meadow stays open beside it.')}
    <form data-form="web-form" data-id="${esc(l.id || '')}" class="modal-form" autocomplete="off">
      <div class="form-grid two">
        <label class="field span-2"><span>Name</span><input name="name" type="text" maxlength="60" required value="${esc(l.name || '')}" placeholder="e.g. Schoology"></label>
        <label class="field span-2"><span>Web address</span><input name="url" type="text" inputmode="url" maxlength="600" required value="${esc(l.url || '')}" placeholder="schoology.com or https://…" spellcheck="false"></label>
        <label class="field span-2"><span>Category</span><div class="category-choice-grid web-cat-grid">${Object.entries(WEB_CATEGORIES).map(([k, meta]) => `<label class="cat-choice"><input type="radio" name="category" value="${k}" ${k === cat ? 'checked' : ''}><span style="--cat:${meta.color}">${icon(meta.icon, 'ic-sm')}${meta.label}</span></label>`).join('')}</div></label>
        <label class="field span-2"><span>Note <small>optional</small></span><input name="note" type="text" maxlength="120" value="${esc(l.note || '')}" placeholder="e.g. Classes, assignments and grades"></label>
        <div class="field span-2"><span>Tile colour</span><div class="color-row">${WEB_COLORS.map((c) => `<label class="color-choice"><input type="radio" name="color" value="${c}" ${String(l.color || '').toLowerCase() === c.toLowerCase() ? 'checked' : ''}><span style="background:${c}" title="${c}"></span></label>`).join('')}</div></div>
        <label class="check-field span-2"><input type="checkbox" name="pinned" ${l.pinned ? 'checked' : ''}><span>Pin this site to the top</span></label>
        <p class="tiny-note span-2">${icon('info', 'ic-xs')} Some sites, like Schoology, block being shown inside another page. Your card opens the site in a new tab, so it always works.</p>
      </div>
      <div class="modal-actions">${editing ? `<button type="button" class="btn btn-ghost danger-text" data-action="web-delete" data-id="${esc(l.id || '')}">${icon('trash', 'ic-xs')} Remove</button><span class="push-left"></span>` : ''}<button type="button" class="btn btn-ghost" data-action="close-modal">Cancel</button><button type="submit" class="btn btn-primary">${editing ? 'Save website' : 'Add website'}</button></div>
    </form>`, { size: 'md' });
}

/* ---------- Bills & subscriptions ---------- */
export function modalBill(bill, currency = 'USD') {
  const b = bill || { name: '', amount: '', dueDay: new Date().getDate(), category: 'bills', notes: '' };
  const editing = !!bill;
  const symbol = currencySymbolLocal(currency);
  const catOpts = Object.entries(EXPENSE_CATEGORIES).map(([k, m]) => `<option value="${k}" ${(b.category || 'bills') === k ? 'selected' : ''}>${esc(m.label)}</option>`).join('');
  return modalShell(`
    ${mHead(editing ? 'Tend your bill list' : 'A gentle heads-up', editing ? 'Edit bill' : 'Add a bill', 'Add rent, your phone plan or a streaming subscription once. Tick it off each month so nothing surprises you.')}
    <form data-form="bill-form" data-id="${esc(b.id || '')}" class="modal-form form-grid two" autocomplete="off">
      <label class="field span-2"><span>Bill or subscription</span><input name="name" type="text" maxlength="60" required value="${esc(b.name || '')}" placeholder="e.g. Phone plan"></label>
      <label class="field"><span>Amount <small>${esc(symbol)}</small></span><input name="amount" type="number" min="0.01" step="0.01" required value="${esc(b.amount ?? '')}" placeholder="0.00"></label>
      <label class="field"><span>Due day <small>1 to 31 each month</small></span><input name="dueDay" type="number" min="1" max="31" step="1" required value="${esc(b.dueDay ?? 1)}"></label>
      <label class="field span-2"><span>Category</span><select name="category">${catOpts}</select></label>
      <label class="field span-2"><span>Note <small>optional</small></span><input name="notes" type="text" maxlength="80" value="${esc(b.notes || '')}" placeholder="e.g. Auto-pays from checking"></label>
      <div class="span-2">${modalFoot('Cancel', editing ? 'Save bill' : 'Add bill', editing ? `<button type="button" class="btn btn-ghost danger-text push-left" data-action="delete-bill" data-id="${esc(b.id)}">${icon('trash', 'ic-xs')} Delete</button>` : '')}</div>
    </form>`, { size: 'md' });
}

/* ---------- Import calendar (.ics) ---------- */
export function modalIcsImport(importState) {
  const st = importState || {};
  const events = st.events || [];
  const skipped = Number(st.skipped) || 0;
  const duplicates = Number(st.duplicates) || 0;
  const recurring = Number(st.recurring) || 0;
  const notes = [];
  if (duplicates) notes.push(`${duplicates} event${duplicates === 1 ? ' is' : 's are'} already in your calendar and will be skipped.`);
  if (skipped) notes.push(`${skipped} entr${skipped === 1 ? 'y' : 'ies'} in the file could not be read and were skipped.`);
  if (recurring) notes.push(`${recurring} recurring event${recurring === 1 ? ' is' : 's are'} added once. Later repeats stay in your calendar app.`);
  return modalShell(`
    ${mHead('From another calendar', 'Import calendar events', `Found ${events.length} new event${events.length === 1 ? '' : 's'} in ${st.fileName || 'your calendar file'}. Check them over, then add them to Meadow.`)}
    <div class="import-preview-list ics-preview">${events.slice(0, 8).map((ev) => `<div class="import-preview-item">
      <span class="ip-date">${esc(fmtDate(ev.date, { month: 'short', day: 'numeric' }))}</span>
      <div class="ip-main"><strong>${esc(ev.title)}</strong><span>${esc(ev.start ? timeRange(ev.start, ev.end) : 'All day')}${ev.location ? ` · ${esc(ev.location)}` : ''}</span></div>
    </div>`).join('')}${events.length > 8 ? `<p class="muted small center">+ ${events.length - 8} more will be added too.</p>` : ''}</div>
    ${notes.length ? `<div class="ics-import-notes">${notes.map((n) => `<p class="tiny-note">${icon('info', 'ic-xs')} ${esc(n)}</p>`).join('')}</div>` : ''}
    <div class="modal-actions"><button type="button" class="btn btn-ghost" data-action="close-modal">Cancel</button><button type="button" class="btn btn-primary" data-action="ics-import-confirm">${icon('calendar', 'ic-xs')} Add ${events.length} event${events.length === 1 ? '' : 's'}</button></div>`, { size: 'lg' });
}

/* ---------- Today's Big 3 picker ---------- */
export function modalBig3(state) {
  const today = todayKey();
  const tasks = state.tasks || [];
  const picked = tasks.filter((t) => t.top3Date === today).slice(0, 3);
  const pickedIds = new Set(picked.map((t) => t.id));
  const dueRank = (t) => (!t.due ? 3 : t.due < today ? 0 : t.due === today ? 1 : 2);
  const highRank = (t) => (t.priority === 'high' ? 0 : t.priority === 'medium' ? 1 : 2);
  const open = tasks.filter((t) => !t.done && !pickedIds.has(t.id)).sort((a, b) => (dueRank(a) - dueRank(b)) || String(a.due || '9999').localeCompare(String(b.due || '9999')) || highRank(a) - highRank(b) || String(a.time || '99').localeCompare(String(b.time || '99')));
  const full = picked.length >= 3;
  const row = (t, on) => {
    const meta = TASK_CATEGORIES[t.category] || { label: 'Personal' };
    const due = t.done ? 'Done' : !t.due ? 'Someday' : t.due === today ? 'Today' : relativeDay(t.due);
    return `<button type="button" class="big3-pick-row ${on ? 'on' : ''} ${t.done ? 'done' : ''}" data-action="big3-toggle" data-id="${esc(t.id)}" ${(!on && full) ? 'disabled' : ''} aria-pressed="${on}">
      <span class="big3-pick-check">${on ? icon('check', 'ic-xs') : ''}</span>
      <span class="big3-pick-main"><strong>${esc(t.title)}</strong><small>${esc(meta.label)} · ${esc(due)}</small></span>
      <span class="big3-pick-tag">${on ? 'In Big 3' : t.done ? 'Done' : 'Add'}</span>
    </button>`;
  };
  const list = [...picked.map((t) => row(t, true)), ...open.map((t) => row(t, false))].join('');
  return modalShell(`
    ${mHead('Three things, gently chosen', "Today's Big 3", 'Pick up to three things that would make today feel like enough. They rest at the top of Today until tomorrow.')}
    <div class="big3-pick-summary"><span class="soft-count">${picked.length} of 3 chosen</span><span class="tiny-note">${full ? 'Your Big 3 is full. Tap one to remove it and swap it out.' : 'Tap a to-do to add or remove it.'}</span></div>
    ${tasks.length ? `<div class="big3-pick-list">${list || '<p class="muted small center">All done for now. A clear list is a lovely thing.</p>'}</div>` : `<div class="empty-state"><div class="empty-icon">${icon('todo')}</div><h3>No to-dos yet</h3><p>Add a to-do first, then choose up to three to hold close today.</p></div>`}
    <div class="modal-actions"><button type="button" class="btn btn-primary" data-action="close-modal">Done</button></div>`, { size: 'md' });
}

/* ---------- Page widgets (Today and every other tab) ---------- */
export function modalWidgets(state, view = 'today') {
  const v = typeof view === 'string' && Object.prototype.hasOwnProperty.call(VIEW_WIDGETS, view) ? view : 'today';
  const profile = state?.profile || {};
  const list = VIEW_WIDGETS[v];
  const shown = widgetShownCount(profile, v);
  const title = VIEW_TITLES[v] || v;
  const isToday = v === 'today';
  const eyebrow = isToday ? 'Make Today yours' : `Make ${title} yours`;
  const heading = isToday ? 'Today page widgets' : `${title} widgets`;
  const sub = isToday
    ? 'Choose what shows on your Today page. Turn anything off to hide it, and turn it back on any time. The hero, greeting and quick buttons always stay.'
    : `Choose what shows on your ${title} page. Turn anything off to hide it, and turn it back on any time. The page header and quick actions always stay.`;
  const resetBtn = isToday
    ? `<button type="button" class="btn btn-ghost" data-action="today-widgets-reset" ${shown === list.length ? 'disabled' : ''} data-view="today">${icon('restart', 'ic-xs')} Show all</button>`
    : `<button type="button" class="btn btn-ghost" data-action="view-widgets-reset" data-view="${v}" ${shown === list.length ? 'disabled' : ''}>${icon('restart', 'ic-xs')} Show all</button>`;
  return modalShell(`
    ${mHead(eyebrow, heading, sub)}
    <div class="today-widget-summary"><span class="soft-count">${shown} of ${list.length} showing</span><span class="tiny-note">Changes save straight away.</span></div>
    <div class="today-widget-list">${widgetListHtml(profile, v)}</div>
    <div class="modal-actions today-widget-actions">
      ${resetBtn}
      <span class="push-left"></span>
      <button type="button" class="btn btn-primary" data-action="close-modal">Done</button>
    </div>`, { size: 'md' });
}
export function modalTodayWidgets(state) {
  return modalWidgets(state, 'today');
}

/* ---------- Share week card ---------- */
export function modalWeekCard(preview) {
  const p = preview || {};
  return modalShell(`
    <div class="week-card-head"><span class="eyebrow">Share the week</span><h2 id="modal-title" class="serif">Your week, ready to share.</h2><p>A little card for your story, group chat or fridge door. It is made on this device and saved as a PNG image.</p></div>
    <div class="week-card-preview"><img src="${esc(p.dataUrl || '')}" alt="${esc(p.alt || 'Week in review card')}" width="${Number(p.width) || 1080}" height="${Number(p.height) || 1350}"></div>
    <div class="modal-actions week-card-actions"><button type="button" class="btn btn-ghost" data-action="copy-week-summary">${icon('notes', 'ic-xs')} Copy summary</button><span class="push-left"></span><button type="button" class="btn btn-ghost" data-action="close-modal">Close</button><button type="button" class="btn btn-primary" data-action="download-week-card">${icon('download', 'ic-sm')} Download PNG</button></div>
    <p class="tiny-note center">${icon('lock', 'ic-xs')} Nothing is posted anywhere. You choose where to share it.</p>`, { size: 'md week-card-modal' });
}

/* ---------- Install help ---------- */
export function modalInstallHelp() {
  const ua = typeof navigator !== 'undefined' ? String(navigator.userAgent || '') : '';
  const touchMac = /Macintosh/.test(ua) && typeof navigator !== 'undefined' && Number(navigator.maxTouchPoints) > 1;
  const iOS = /iPad|iPhone|iPod/.test(ua) || touchMac;
  const android = /Android/i.test(ua);
  let intro = 'Meadow can sit on your home screen or dock and open in its own calm window, even offline.';
  let steps;
  if (iOS) {
    intro = 'On iPhone and iPad, add Meadow to your Home Screen from Safari.';
    steps = [
      ['Open this page in Safari', 'If you are in another app’s browser, tap the compass or “Open in Safari” first.'],
      ['Tap the Share button', 'It is the square with the arrow pointing up, in the toolbar.'],
      ['Choose Add to Home Screen', 'Scroll the share sheet if you do not see it, then tap Add.'],
      ['Open Meadow from your Home Screen', 'It will open full screen with its own icon.'],
    ];
  } else if (android) {
    intro = 'On Android, install Meadow from your browser menu in a few taps.';
    steps = [
      ['Open the browser menu', 'Tap the three dots in the top corner.'],
      ['Choose Install app or Add to Home screen', 'Chrome and Edge call it “Install app”. Firefox calls it “Add to Home screen”.'],
      ['Tap Install', 'Meadow will appear on your Home screen like an app.'],
    ];
  } else {
    steps = [
      ['Look in the address bar', 'Chrome, Edge and Arc show a small install icon at the right end of the address bar when Meadow can be installed.'],
      ['Or open the browser menu', 'Choose “Install Meadow”, “Install page as app” or “Save and share → Install page as app”.'],
      ['On Safari for Mac', 'Use File → Add to Dock to keep Meadow in your Dock.'],
      ['Open Meadow from your apps', 'It opens in its own window, without the browser tabs, and works offline.'],
    ];
  }
  return modalShell(`
    <div class="install-help-head"><span class="install-help-ico">${icon('download')}</span><div><span class="eyebrow">Take Meadow with you</span><h2 id="modal-title" class="serif">Install Meadow on this device</h2><p>${esc(intro)}</p></div></div>
    <ol class="install-steps">${steps.map(([title, text], i) => `<li><span class="install-step-num">${i + 1}</span><div><strong>${esc(title)}</strong><p>${esc(text)}</p></div></li>`).join('')}</ol>
    <p class="tiny-note">${icon('lock', 'ic-xs')} Your planner stays in this browser. PDF books stay on this device. Sync is optional and off until you sign in.</p>
    <div class="modal-actions center"><button type="button" class="btn btn-primary" data-action="close-modal">Got it</button></div>`, { size: 'md' });
}

/* ---------- Garden & trophies ---------- */
export function modalTrophies(state) {
  const level = getLevelInfo(state.xp);
  const unlocked = unlockedTrophies(state);
  const streak = computeStreak(state);
  const groups = [...new Set(TROPHIES.map((t) => t.group))];
  return modalShell(`
    <div class="garden-modal-head">
      <div class="garden-modal-ring">${ring(level.progress, `${icon(level.icon, 'ic-xl')}`, 118, 9, 'ring-accent')}</div>
      <div>
        <span class="eyebrow">Your garden · Level ${level.number}</span>
        <h2 id="modal-title" class="serif">${esc(level.name)}</h2>
        <p>${esc(level.blurb)} ${level.next ? `You need <strong>${fmtNum(level.toNext)} XP</strong> to reach ${esc(level.next.name)}.` : 'You have reached the highest level — keep tending.'}</p>
        <div class="garden-modal-stats"><span class="stat-chip">${icon('sparkle', 'ic-xs')} ${fmtNum(state.xp)} XP</span><span class="stat-chip">${icon('flame', 'ic-xs')} ${streak}-day streak</span><span class="stat-chip">${icon('moon', 'ic-xs')} ${state.freeDays || 0} days off saved</span></div>
      </div>
    </div>
    <div class="garden-modal-progress"><div class="progress-bar lg"><span style="width:${level.progress}%"></span></div><span>${level.next ? `${fmtNum(level.into)} / ${fmtNum(level.span)} XP this level` : 'Full bloom'}</span></div>
    <div class="trophy-summary"><span class="eyebrow">Trophies</span><strong>${unlocked.length} of ${TROPHIES.length} collected</strong></div>
    ${groups.map((group) => {
      const items = TROPHIES.filter((t) => t.group === group);
      return `<div class="trophy-group"><div class="trophy-group-label">${esc(group)}</div><div class="trophy-grid">${items.map((t) => {
        const on = unlocked.includes(t.id);
        return `<div class="trophy-card ${on ? 'unlocked' : 'locked'}" title="${esc(t.desc)}">
          <span class="trophy-ico">${icon(on ? t.icon : 'lock')}</span>
          <div><strong>${esc(t.title)}</strong><span>${esc(t.desc)}</span></div>
        </div>`;
      }).join('')}</div></div>`;
    }).join('')}
    <p class="tiny-note center">Earn XP from to-dos, habits, workouts, focus sessions, journal pages, reading and goals.</p>`, { size: 'lg' });
}

/* ---------- Weekly reset ---------- */
const RESET_STEPS = [
  { key: 'wentWell', short: 'Look back', icon: 'feather', eyebrow: 'Step 1 of 3', title: 'What went well?', sub: 'Look back kindly. Small wins count — especially the quiet ones.', placeholder: 'A few things I am glad I did or noticed…' },
  { key: 'canWait', short: 'Set down', icon: 'wind', eyebrow: 'Step 2 of 3', title: 'What can wait?', sub: 'Give yourself permission to set something down, postpone it, or ask for help.', placeholder: 'Things that do not need my energy right now…' },
  { key: 'next', short: 'Begin', icon: 'sunrise', eyebrow: 'Step 3 of 3', title: 'What is next?', sub: 'Choose one or two gentle priorities for the week ahead. Not a whole overhaul.', placeholder: 'One or two things I want to make room for…' }
];
export function modalReset(resetDraft) {
  const step = Math.max(0, Math.min(2, resetDraft.step || 0));
  const s = RESET_STEPS[step];
  const ritualSteps = RESET_STEPS.map((it, i) => `<div class="rr-step ${i === step ? 'active' : ''} ${i < step ? 'done' : ''}" role="listitem" ${i === step ? 'aria-current="step"' : ''}>
    <span class="rr-dot">${i < step ? icon('check', 'ic-sm') : icon(it.icon, 'ic-sm')}</span>
    <span class="rr-copy"><strong>${esc(it.short)}</strong><small>Step ${i + 1} of 3</small></span>
  </div>`).join('');
  return modalShell(`
    <div class="reset-modal">
      <div class="reset-ritual" role="list" aria-label="Weekly reset steps">
        <span class="rr-track" aria-hidden="true"><i style="width:${(step / 2) * 100}%"></i></span>
        ${ritualSteps}
      </div>
      ${mHead('Your weekly reset', s.title, s.sub)}
      <form id="reset-form" data-form="reset-form" autocomplete="off">
        <label class="sr-only" for="reset-input">${esc(s.title)}</label>
        <textarea id="reset-input" name="${s.key}" class="modal-input" rows="6" maxlength="2000" placeholder="${esc(s.placeholder)}">${esc(resetDraft[s.key] || '')}</textarea>
        <div class="modal-actions">${step > 0 ? `<button type="button" class="btn btn-ghost" data-action="reset-back">${icon('chevronLeft', 'ic-xs')} Back</button>` : `<button type="button" class="btn btn-ghost" data-action="close-modal">Not now</button>`}<span class="push-left"></span><button type="submit" class="btn btn-primary">${step < 2 ? `Next ${icon('arrowRight', 'ic-xs')}` : `Finish reset <span class="xp-tag">+40 XP</span>`}</button></div>
      </form>
      <p class="tiny-note center">${icon('feather', 'ic-xs')} Saved as a note called “Weekly reset” so you can look back on it.</p>
    </div>`, { size: 'md' });
}

/* ---------- Confirm / photo ---------- */
export function modalConfirm(cfg) {
  return modalShell(`
    <div class="confirm-modal">
      <span class="confirm-ico ${cfg.danger ? 'danger' : ''}">${icon(cfg.icon || 'info')}</span>
      <h2 id="modal-title" class="serif">${esc(cfg.title || 'Are you sure?')}</h2>
      <p>${esc(cfg.text || '')}</p>
      <div class="modal-actions center"><button type="button" class="btn btn-ghost" data-action="close-modal">${esc(cfg.cancelLabel || 'Never mind')}</button><button type="button" class="btn ${cfg.danger ? 'btn-danger' : 'btn-primary'}" data-action="confirm-ok">${esc(cfg.confirmLabel || 'Yes, continue')}</button></div>
    </div>`, { size: 'sm' });
}

export function modalPhoto(workout) {
  return modalShell(`
    <div class="photo-modal-head"><span class="eyebrow">${esc(workout.name)} · ${esc(relativeDay(workout.date))}</span><h2 id="modal-title" class="serif">Workout photo</h2></div>
    <img class="photo-modal-img" src="${esc(workout.photo)}" alt="Photo attached to ${esc(workout.name)}">
    <div class="modal-actions center"><button type="button" class="btn btn-ghost" data-action="close-modal">Close</button></div>`, { size: 'lg' });
}
