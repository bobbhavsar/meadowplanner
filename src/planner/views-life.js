// Meadow Planner — Journal, Books, Money, Notes and Settings views.
import {
  icon, esc, todayKey, dateKey, addDays, parseDateKey, fmtDate, fmtLongDate, fmtMonthYear, relativeDay, pct,
  fmtNum, fmtFileSize, fmtMoney, fmtMoneyShort, monthExpenses, monthKey, GOAL_AREAS, EXPENSE_CATEGORIES, BOOK_COLORS,
  THEMES, ACCENT_PRESETS, currencySymbol
} from './core.js';
import { pageHead, emptyState, moodFace, MOODS, moodMeta, catPill } from './views-core.js';

const JOURNAL_PROMPTS = [
  'What made today feel lighter?',
  'What is one thing you want to remember?',
  'Where did you give yourself grace today?',
  'What are you looking forward to?',
  'What is taking up space in your head?',
  'What was a quiet, good moment today?'
];

/* ============================================================
   JOURNAL
   ============================================================ */
export function renderJournal(state, ui) {
  const today = todayKey();
  const entries = [...(state.journal || [])].sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  const existing = entries.find((e) => e.date === today);
  const fromState = { date: today, mood: existing?.mood || 3, energy: existing?.energy || 3, text: existing?.text || '', gratitude: existing?.gratitude || '', prompt: existing?.prompt || JOURNAL_PROMPTS[new Date().getDate() % JOURNAL_PROMPTS.length] };
  const draft = (ui.journalDraft && ui.journalDraft.date === today) ? ui.journalDraft : fromState;
  if (!ui.journalDraft || ui.journalDraft.date !== today) {
    draft.mood = existing?.mood || ui.journalMoodPreset || 3;
    draft.energy = existing?.energy || 3;
    if (ui.journalMoodPreset && !existing) draft.mood = ui.journalMoodPreset;
  }
  const prompt = draft.prompt || JOURNAL_PROMPTS[new Date().getDate() % JOURNAL_PROMPTS.length];
  const past = entries.filter((e) => e.date !== today);

  const last14 = Array.from({ length: 14 }, (_, i) => dateKey(addDays(new Date(), i - 13)));
  const moodByDate = Object.fromEntries(entries.map((e) => [e.date, e.mood]));
  const trend = last14.map((k) => {
    const m = moodByDate[k];
    const meta = m ? moodMeta(m) : null;
    return `<span class="trend-dot ${k === today ? 'today' : ''}" style="${meta ? `--mood:${meta.color}` : ''}" title="${esc(fmtDate(k, { month: 'short', day: 'numeric' }))}${meta ? ` · ${meta.label}` : ' · no entry'}">${m ? moodFace(m, 18) : '<i></i>'}</span>`;
  }).join('');

  const moodButtons = MOODS.map((m) => `<button type="button" class="mood-btn lg ${Number(draft.mood) === m.value ? 'selected' : ''}" data-action="journal-mood" data-mood="${m.value}" style="--mood:${m.color}" aria-pressed="${Number(draft.mood) === m.value}">${moodFace(m.value, 30)}<span>${m.label}</span></button>`).join('');
  const energyButtons = [1, 2, 3, 4, 5].map((n) => `<button type="button" class="energy-dot ${Number(draft.energy) === n ? 'on' : ''}" data-action="journal-energy" data-energy="${n}" aria-label="Energy ${n} of 5">${icon('sunrise', 'ic-xs')}</button>`).join('');

  const historyHtml = past.length ? past.map((e) => {
    const meta = moodMeta(e.mood);
    return `<article class="journal-entry" style="--mood:${meta.color}">
      <div class="je-head">
        <span class="je-mood">${moodFace(e.mood, 28)}</span>
        <div class="je-date"><strong>${esc(fmtDate(e.date, { weekday: 'short', month: 'long', day: 'numeric' }))}</strong><span>${esc(meta.label)}${e.energy ? ` · energy ${'●'.repeat(e.energy)}${'○'.repeat(5 - e.energy)}` : ''}</span></div>
        <button class="icon-btn xs" data-action="delete-journal" data-id="${esc(e.id)}" aria-label="Delete journal entry">${icon('trash', 'ic-xs')}</button>
      </div>
      ${e.prompt ? `<p class="je-prompt serif italic">${esc(e.prompt)}</p>` : ''}
      ${e.text ? `<p class="je-text">${esc(e.text)}</p>` : ''}
      ${e.gratitude ? `<p class="je-gratitude">${icon('heart', 'ic-xs')} <span>${esc(e.gratitude)}</span></p>` : ''}
    </article>`;
  }).join('') : emptyState('feather', 'Your pages will gather here', 'A line is enough. Tomorrow you can read back what today felt like.', '', '');

  return `<div class="view-wrap journal-view">
    ${pageHead('Nobody asked how your day was', 'Journal', 'Pick a feeling, write a line if you feel like it. There is no right way to do this.',
      `<span class="head-stat">${icon('feather', 'ic-xs')} ${entries.length} page${entries.length === 1 ? '' : 's'}</span>`)}
    <div class="journal-layout">
      <section class="card journal-editor">
        <div class="journal-paper">
          <div class="jp-head"><div><span class="eyebrow">${esc(fmtLongDate(today))}</span><h2 class="serif">${existing ? 'Today’s page' : 'A fresh page'}</h2></div>${existing ? `<span class="saved-tag">${icon('check', 'ic-xs')} Saved</span>` : ''}</div>
          <p class="jp-label">How are you arriving today?</p>
          <div class="mood-row lg">${moodButtons}</div>
          <p class="jp-prompt serif italic">${esc(prompt)}</p>
          <form data-form="journal-form" id="journal-form" autocomplete="off">
            <label class="sr-only" for="journal-text">Journal entry</label>
            <textarea id="journal-text" name="text" rows="7" maxlength="4000" placeholder="No pressure. A sentence is enough…">${esc(draft.text || '')}</textarea>
            <div class="journal-energy-row"><span class="jp-label">Energy today</span><div class="energy-buttons">${energyButtons}</div></div>
            <label class="floating-field"><span>${icon('heart', 'ic-xs')} One small good thing</span><input id="journal-gratitude" name="gratitude" type="text" maxlength="160" placeholder="Coffee with oat milk, sunset on the walk home…" value="${esc(draft.gratitude || '')}"></label>
            <button class="btn btn-primary btn-block" type="submit">${icon('feather', 'ic-sm')} ${existing ? 'Update today’s page' : 'Save today’s page'} <span class="xp-tag">+30 XP</span></button>
          </form>
        </div>
      </section>
      <div class="journal-side">
        <section class="card mood-trend-card">
          <div class="card-head compact"><div><div class="eyebrow">Mood lately</div><h2>Two gentle weeks</h2></div><span class="trend-legend">${MOODS.map((m) => `<i style="background:${m.color}" title="${m.label}"></i>`).join('')}</span></div>
          <div class="mood-trend">${trend}</div>
        </section>
        <section class="journal-history">
          <div class="section-head"><h2>Earlier pages</h2><span>${past.length} entr${past.length === 1 ? 'y' : 'ies'}</span></div>
          ${historyHtml}
        </section>
      </div>
    </div>
  </div>`;
}

/* ============================================================
   BOOKS
   ============================================================ */
function bookCover(book, small = false) {
  const color = book.color || '#71875f';
  return `<div class="book-cover ${small ? 'sm' : ''}" style="--cover:${color}">
    <div class="cover-spine"></div>
    <div class="cover-art"><span class="cover-leaf">${icon('leaf', 'ic-sm')}</span><span class="cover-rule"></span></div>
    <div class="cover-text"><strong>${esc(book.title)}</strong><span>${esc(book.author || '')}</span></div>
  </div>`;
}

export function renderBooks(state, ui) {
  const books = state.books || [];
  const reading = books.filter((b) => b.status === 'reading');
  const want = books.filter((b) => b.status === 'want');
  const finished = books.filter((b) => b.status === 'finished').sort((a, b) => String(b.finishedAt || '').localeCompare(String(a.finishedAt || '')));
  const pagesRead = books.reduce((n, b) => n + (Number(b.currentPage) || 0), 0);
  const goal = state.profile.booksGoal || 12;
  const yearFinished = finished.filter((b) => String(b.finishedAt || '').startsWith(String(new Date().getFullYear()))).length;
  const logDays = Object.keys(state.booksPagesLog || {}).length;

  const readingCards = reading.map((b) => {
    const total = Math.max(1, Number(b.totalPages) || 1);
    const current = Math.min(total, Number(b.currentPage) || 0);
    const percent = pct(current, total);
    return `<article class="card reading-card">
      ${bookCover(b)}
      <div class="reading-info">
        <span class="eyebrow">Currently reading</span>
        <h3 class="serif">${esc(b.title)}</h3>
        <p class="book-author">${esc(b.author || 'Unknown author')}</p>
        <div class="book-progress"><div class="progress-bar lg"><span style="width:${percent}%"></span></div><strong>${percent}%</strong></div>
        <span class="book-pages">p. ${current} of ${total}${current > 0 && current < total ? ` · ${total - current} pages to go` : ''}</span>
        ${b.pdf ? `<div class="reading-read-row"><button class="btn btn-primary btn-sm" type="button" data-action="read-book" data-id="${esc(b.id)}">${icon('bookOpen', 'ic-xs')} ${current >= total ? 'Read again' : current > 0 ? 'Continue reading' : 'Read now'}</button><span class="pdf-chip" title="PDF attached">${icon('file', 'ic-xs')} PDF${b.pdf.size ? ` · ${esc(fmtFileSize(b.pdf.size))}` : ''}</span></div>` : ''}
        <form class="log-pages-form" data-form="log-pages" data-id="${esc(b.id)}" autocomplete="off">
          <label class="sr-only" for="pages-${esc(b.id)}">Pages read</label>
          <input id="pages-${esc(b.id)}" name="pages" type="number" min="1" max="${Math.max(1, total - current)}" placeholder="Pages read today" ${current >= total ? 'disabled' : ''}>
          <button class="btn ${b.pdf ? 'btn-soft' : 'btn-primary'} btn-sm" type="submit" ${current >= total ? 'disabled' : ''}>${icon('bookOpen', 'ic-xs')} Log pages</button>
        </form>
        <div class="reading-foot"><span class="tiny-note">${icon('sparkle', 'ic-xs')} +20 XP once a day for reading</span><span class="reading-tools">${b.pdf ? '' : `<button class="text-btn" data-action="edit-book" data-id="${esc(b.id)}" title="Attach a PDF in Edit book">Add PDF</button>`}<button class="icon-btn sm" data-action="edit-book" data-id="${esc(b.id)}" aria-label="Edit book">${icon('edit', 'ic-sm')}</button></span></div>
      </div>
    </article>`;
  }).join('');

  const wantHtml = want.length ? `<div class="shelf-cards">${want.map((b) => `<article class="shelf-card">${bookCover(b, true)}<div class="shelf-info"><strong class="serif">${esc(b.title)}</strong><span>${esc(b.author || '')}</span><div class="shelf-actions"><button class="text-btn" data-action="start-book" data-id="${esc(b.id)}">Start reading</button>${b.pdf ? `<button class="text-btn" data-action="read-book" data-id="${esc(b.id)}">Read PDF</button>` : ''}<button class="icon-btn xs" data-action="edit-book" data-id="${esc(b.id)}" aria-label="Edit book">${icon('edit', 'ic-xs')}</button></div></div></article>`).join('')}</div>` : `<p class="muted small">Your “want to read” shelf is empty. Add a book you keep meaning to open.</p>`;

  const finishedHtml = finished.length ? `<div class="finished-list">${finished.map((b) => `<article class="finished-book">${bookCover(b, true)}<div class="finished-info"><strong class="serif">${esc(b.title)}</strong><span>${esc(b.author || '')}</span><small>${b.finishedAt ? `Finished ${esc(fmtDate(b.finishedAt, { month: 'short', day: 'numeric', year: 'numeric' }))}` : 'Finished'} · ${fmtNum(b.totalPages)} pages</small><button class="text-btn" data-action="edit-book" data-id="${esc(b.id)}">Edit book</button>${b.pdf ? `<button class="text-btn" data-action="read-book" data-id="${esc(b.id)}">Read again</button>` : ''}</div></article>`).join('')}</div>` : `<p class="muted small">Finished books will sit on this shelf, like little trophies of attention.</p>`;

  return `<div class="view-wrap books-view">
    ${pageHead('You used to read', 'Books', 'Keep the book where you can see it. Log a few pages at night and watch the ribbon move.',
      `<input type="file" id="book-pdf-input" accept="application/pdf,.pdf" hidden>
       <button class="btn btn-primary btn-sm" data-action="upload-book-pdf">${icon('upload', 'ic-sm')} Upload PDF</button>
       <button class="btn btn-soft btn-sm" data-action="add-book">${icon('plus', 'ic-sm')} Add a book</button>`)}
    <div class="books-stats">
      <div class="card book-stat"><span class="bs-ico terracotta">${icon('books')}</span><div><strong>${yearFinished}<span> / ${goal}</span></strong><small>books finished this year</small></div></div>
      <div class="card book-stat"><span class="bs-ico sage">${icon('bookOpen')}</span><div><strong>${fmtNum(pagesRead)}</strong><small>pages read across your shelf</small></div></div>
      <div class="card book-stat"><span class="bs-ico gold">${icon('feather')}</span><div><strong>${reading.length}</strong><small>in progress right now</small></div></div>
      <div class="card book-stat"><span class="bs-ico blue">${icon('calendar')}</span><div><strong>${logDays}</strong><small>days with pages logged</small></div></div>
    </div>

    <div class="section-head"><h2>On your nightstand</h2><span>${reading.length ? 'A ribbon for every book in progress.' : 'Nothing in progress — pick up something lovely.'}</span></div>
    ${reading.length ? `<div class="reading-grid">${readingCards}</div>` : `<div class="card">${emptyState('bookOpen', 'What are you reading?', 'Add a book and log a few pages tonight. Ten pages is a lovely day.', 'Add a book', 'add-book')}</div>`}

    <div class="books-two-col">
      <section><div class="section-head sm"><h2>Up next</h2><span>${want.length} waiting</span></div><div class="card shelf-card-wrap">${wantHtml}</div></section>
      <section><div class="section-head sm"><h2>Finished shelf</h2><span>${finished.length} read</span></div><div class="card shelf-card-wrap">${finishedHtml}</div></section>
    </div>
  </div>`;
}

/* ============================================================
   MONEY
   ============================================================ */
export function renderMoney(state, ui) {
  const currency = state.profile.currency || 'USD';
  const today = todayKey();
  const curMonth = monthKey(new Date());
  const month = ui.moneyMonth || curMonth;
  const monthDate = parseDateKey(`${month}-01`);
  const monthLabel = fmtMonthYear(monthDate.getFullYear(), monthDate.getMonth());
  const list = [...monthExpenses(state.expenses || [], month)].sort((a, b) => String(b.date).localeCompare(String(a.date)) || String(b.id).localeCompare(String(a.id)));
  const spent = list.reduce((n, e) => n + (Number(e.amount) || 0), 0);
  const budget = Number(state.profile.monthlyBudget) || 0;
  const remaining = budget - spent;
  const usedPct = pct(spent, budget);
  const isCurrent = month === curMonth;

  const byCat = {};
  for (const e of list) { byCat[e.category] = (byCat[e.category] || 0) + (Number(e.amount) || 0); }
  const breakdown = Object.entries(byCat).sort((a, b) => b[1] - a[1]);

  const txHtml = list.length ? list.map((e) => {
    const meta = EXPENSE_CATEGORIES[e.category] || EXPENSE_CATEGORIES.other;
    return `<div class="tx-row">
      <span class="tx-ico" style="--cat:${meta.color}">${icon(meta.icon)}</span>
      <div class="tx-main"><strong>${esc(e.title)}</strong><span>${esc(meta.label)} · ${esc(e.date === today ? 'Today' : fmtDate(e.date, { month: 'short', day: 'numeric' }))}</span></div>
      <span class="tx-amount">−${esc(fmtMoney(e.amount, currency, 2))}</span>
      <button class="icon-btn xs tx-del" data-action="delete-expense" data-id="${esc(e.id)}" aria-label="Delete expense">${icon('trash', 'ic-xs')}</button>
    </div>`;
  }).join('') : emptyState('money', 'No spending logged yet', 'Add what you spend as you go. Even small things count, without any judgement.', 'Add an expense', 'add-expense');

  const breakdownHtml = breakdown.length ? breakdown.map(([key, amount]) => {
    const meta = EXPENSE_CATEGORIES[key] || EXPENSE_CATEGORIES.other;
    const share = pct(amount, spent);
    return `<div class="bd-row" style="--cat:${meta.color}"><div class="bd-top"><span><i></i>${esc(meta.label)}</span><strong>${esc(fmtMoneyShort(amount, currency))}</strong></div><div class="bd-bar"><span style="width:${share}%"></span></div><small>${share}% of this month's spending</small></div>`;
  }).join('') : `<div class="bd-empty">${icon('leaf', 'ic-md')}<p>Once you log a few expenses, you'll see where the month went — gently.</p></div>`;

  return `<div class="view-wrap money-view">
    ${pageHead('Payday was last week. Where did it go?', 'Money', 'Put in what you spend as you go, and this number tells you what is left before you reach for your card.',
      `<div class="month-nav"><button class="icon-btn sm" data-action="money-prev" aria-label="Previous month">${icon('chevronLeft', 'ic-sm')}</button><strong>${esc(monthLabel)}</strong><button class="icon-btn sm" data-action="money-next" aria-label="Next month">${icon('chevronRight', 'ic-sm')}</button></div>
       <button class="btn btn-primary btn-sm" data-action="add-expense">${icon('plus', 'ic-sm')} Add expense</button>`)}

    <section class="card budget-hero ${budget && remaining < 0 ? 'over' : ''}">
      <div class="budget-copy">
        <span class="eyebrow">${isCurrent ? 'Left to spend this month' : `Budget for ${esc(monthLabel)}`}</span>
        ${budget > 0 ? `<h2 class="serif budget-number">${remaining >= 0 ? esc(fmtMoney(remaining, currency, remaining % 1 ? 2 : 0)) : `Over by ${esc(fmtMoney(Math.abs(remaining), currency, 2))}`}</h2>
        <p class="budget-sub">You've spent <strong>${esc(fmtMoney(spent, currency, 2))}</strong> of your <strong>${esc(fmtMoney(budget, currency, 0))}</strong> monthly budget${isCurrent ? '' : ` in ${esc(monthLabel)}`}.</p>
        <div class="progress-bar xl"><span style="width:${Math.min(100, usedPct)}%"></span></div>
        <div class="budget-foot"><span>${remaining >= 0 ? `${esc(fmtMoney(Math.max(0, remaining), currency, 2))} still yours to spend` : 'A new month is a fresh start.'}</span><button class="text-btn" data-action="edit-budget">${icon('edit', 'ic-xs')} Set monthly budget</button></div>` : `<h2 class="serif budget-number">${esc(fmtMoney(spent, currency, 2))}</h2><p class="budget-sub">spent this month. Set a monthly budget to see what's left at a glance.</p><button class="btn btn-soft btn-sm" data-action="edit-budget">${icon('wallet', 'ic-xs')} Set monthly budget</button>`}
      </div>
      <div class="budget-ring-wrap">
        <div class="budget-donut" style="--used:${budget > 0 ? Math.min(100, usedPct) : 0}"><div class="budget-donut-inner"><strong>${budget > 0 ? `${usedPct}%` : '—'}</strong><span>${budget > 0 ? 'of budget used' : 'no budget set'}</span></div></div>
        <small>${list.length} expense${list.length === 1 ? '' : 's'} logged</small>
      </div>
    </section>

    <div class="money-layout">
      <section class="card tx-card">
        <div class="card-head"><div><div class="eyebrow">${esc(monthLabel)}</div><h2>Spending</h2></div><button class="link-btn" data-action="add-expense">${icon('plus', 'ic-xs')} Add expense</button></div>
        <div class="tx-list">${txHtml}</div>
      </section>
      <aside class="card breakdown-card">
        <div class="card-head"><div><div class="eyebrow">Where it went</div><h2>By category</h2></div></div>
        <div class="bd-list">${breakdownHtml}</div>
        ${breakdown.length ? `<div class="bd-total"><span>Total spent</span><strong>${esc(fmtMoney(spent, currency, 2))}</strong></div>` : ''}
      </aside>
    </div>
  </div>`;
}

/* ============================================================
   NOTES
   ============================================================ */
export function renderNotes(state, ui) {
  const notes = [...(state.notes || [])].sort((a, b) => (Number(b.pinned) - Number(a.pinned)) || ((b.updatedAt || 0) - (a.updatedAt || 0)));
  const cards = notes.map((n) => {
    const linkedBook = n.bookId ? (state.books || []).find((b) => b.id === n.bookId) : null;
    const pageNum = Math.max(1, Math.round(Number(n.bookPage) || 1));
    const canJump = !!(linkedBook && linkedBook.pdf);
    return `<article class="note-card" style="--note:${n.color || '#f4efe7'}">
      <div class="note-top"><span class="note-pin ${n.pinned ? 'on' : ''}">${n.pinned ? `${icon('pin', 'ic-xs')} Pinned` : 'Note'}</span><button class="icon-btn xs" data-action="toggle-pin" data-id="${esc(n.id)}" aria-label="${n.pinned ? 'Unpin note' : 'Pin note'}">${icon('pin', 'ic-xs')}</button></div>
      ${n.bookId ? `<div class="note-book-tag">${icon('bookOpen', 'ic-xs')}<span>${esc(n.bookTitle || 'Reading note')}${n.bookPage ? ` · p. ${esc(n.bookPage)}` : ''}</span></div>` : ''}
      <button class="note-open" data-action="edit-note" data-id="${esc(n.id)}">
        <h3 class="serif">${esc(n.title || 'Untitled note')}</h3>
        <p>${esc(n.body || 'Nothing written here yet.')}</p>
      </button>
      <div class="note-foot"><span>${esc(fmtDate(n.updatedAt ? dateKey(new Date(n.updatedAt)) : todayKey(), { month: 'short', day: 'numeric' }))}</span><span class="note-foot-actions">${canJump ? `<button class="text-btn" data-action="read-book" data-id="${esc(linkedBook.id)}" data-page="${pageNum}" title="Open this page in the reader">${icon('bookOpen', 'ic-xs')} Read p. ${pageNum}</button>` : ''}<button class="text-btn" data-action="edit-note" data-id="${esc(n.id)}">Open ${icon('arrowRight', 'ic-xs')}</button></span></div>
    </article>`;
  }).join('');
  return `<div class="view-wrap notes-view">
    ${pageHead('For keeping track of things', 'Notes', 'Little lists, ideas and half-formed thoughts. Notes from your books land here too, saved with their page.',
      `<button class="btn btn-primary btn-sm" data-action="add-note">${icon('plus', 'ic-sm')} New note</button>`)}
    ${notes.length ? `<div class="notes-grid">${cards}</div>` : `<div class="card">${emptyState('notes', 'A blank note, if you need one', 'Jot down a gift idea, a quote you liked, or a list of things that made you laugh.', 'Write a note', 'add-note')}</div>`}
  </div>`;
}

/* ============================================================
   SETTINGS
   ============================================================ */
/** Sync card in Settings. Sync is optional and off until you sign in. */
function syncCardHtml(ui) {
  const s = ui.sync || { configured: false, signedIn: false, email: '', busy: false, error: '', lastSyncAt: 0 };
  const draft = ui.syncDraft || { step: 'email', email: '', code: '' };
  const notice = ui.syncNotice || '';
  const backup = ui.syncBackupAvailable;
  let body = '';
  if (!s.configured) {
    body = `<p class="sync-text">Sync is not turned on for this copy of Meadow yet. To turn it on, add a free Supabase project: run <code>supabase-schema.sql</code>, then save the project URL and public key in <code>sync-config.json</code> beside the app. Until then, use Export everything and Import a backup to move data between devices.</p>`;
  } else if (s.signedIn) {
    body = `
      <div class="sync-on">
        <span class="sync-dot" aria-hidden="true"></span>
        <div><strong>Sync is on</strong><span>Signed in as ${esc(s.email || 'your account')}</span></div>
      </div>
      ${s.error ? `<p class="sync-error" role="alert">${esc(s.error)}</p>` : ''}
      <div class="data-actions">
        <button class="btn btn-soft btn-sm" data-action="sync-now" ${s.busy ? 'disabled' : ''}>${icon('restart', 'ic-sm')} Sync now</button>
        ${backup ? `<button class="btn btn-soft btn-sm" data-action="sync-revert">${icon('reset', 'ic-sm')} Revert last sync</button>` : ''}
        <button class="btn btn-ghost btn-sm" data-action="sync-signout">${icon('close', 'ic-sm')} Sign out</button>
        <button class="btn btn-ghost btn-sm danger-text" data-action="sync-off">${icon('phoneOff', 'ic-sm')} Turn sync off</button>
      </div>
      <p class="sync-text">Changes save here first, then sync to your other signed-in devices. PDF books stay on this device. Turn sync off any time: your planner stays here and nothing is deleted.</p>`;
  } else if (draft.step === 'code') {
    body = `
      <form data-form="sync-code" class="form-grid" autocomplete="off">
        <label class="field span-2"><span>Sign-in code</span><input name="code" type="text" inputmode="numeric" maxlength="10" autocomplete="one-time-code" placeholder="6-digit code" value="${esc(draft.code)}" required></label>
        <p class="sync-text span-2">Sent to ${esc(draft.email)}. Check your email, then type the code or open the link on this device.</p>
        <div class="data-actions span-2"><button class="btn btn-primary btn-sm" type="submit">Sign in</button><button class="btn btn-ghost btn-sm" type="button" data-action="sync-change-email">Use another email</button></div>
      </form>`;
  } else {
    body = `
      <form data-form="sync-email" class="form-grid" autocomplete="off">
        <label class="field span-2"><span>Email for sync</span><input name="email" type="email" maxlength="120" autocomplete="email" placeholder="you@example.com" value="${esc(draft.email)}" required></label>
        <div class="data-actions span-2"><button class="btn btn-primary btn-sm" type="submit">${icon('mail', 'ic-sm')} Email me a sign-in link</button></div>
      </form>
      <div class="data-actions"><button class="btn btn-soft btn-sm" type="button" data-action="sync-google">${icon('sparkle', 'ic-sm')} Sign in with Google</button></div>
      <p class="sync-text">Use the same account on your computer and phone. You can use Google, or the email link instead. Sync is off until you sign in, and you can turn it off any time.</p>`;
  }
  return `<section class="card settings-card span-2 sync-card" id="settings-sync">
    <div class="settings-head"><span class="settings-ico">${icon('restart')}</span><div><h2>Sync across devices</h2><p>Keep your computer and phone on the same planner automatically.</p></div></div>
    ${notice ? `<p class="sync-notice" role="status">${esc(notice)}</p>` : ''}
    ${s.error && !s.signedIn ? `<p class="sync-error" role="alert">${esc(s.error)}</p>` : ''}
    ${body}
  </section>`;
}

export function renderSettings(state, ui) {
  const p = state.profile || {};
  const cur = p.currency || 'USD';
  const theme = THEMES.find((t) => t.id === p.theme) || THEMES[0];
  const accent = p.accent || theme.accent;
  return `<div class="view-wrap settings-view">
    ${pageHead('Make it feel like your room', 'Settings', 'Your planner, your pace. Choose how Meadow looks, set your weekly rhythms and keep your data safe.')}
    <div class="settings-grid">
      <section class="card settings-card">
        <div class="settings-head"><span class="settings-ico">${icon('user')}</span><div><h2>About you</h2><p>A name for the greeting.</p></div></div>
        <form data-form="settings-profile" class="form-grid" autocomplete="off">
          <label class="field span-2"><span>Your name</span><input name="name" type="text" maxlength="30" placeholder="friend" value="${esc(p.name || '')}"></label>
          <button class="btn btn-primary btn-sm" type="submit">Save profile</button>
        </form>
      </section>

      <section class="card settings-card">
        <div class="settings-head"><span class="settings-ico">${icon('target')}</span><div><h2>Your rhythms</h2><p>Gentle targets, not pressure.</p></div></div>
        <form data-form="settings-rhythm" class="form-grid two" autocomplete="off">
          <label class="field"><span>Gym sessions per week</span><input name="weeklyGymGoal" type="number" min="1" max="14" value="${esc(p.weeklyGymGoal ?? 4)}"></label>
          <label class="field"><span>Study minutes per week</span><input name="weeklyStudyGoal" type="number" min="30" max="3000" step="10" value="${esc(p.weeklyStudyGoal ?? 300)}"></label>
          <label class="field"><span>Monthly budget</span><input name="monthlyBudget" type="number" min="0" step="10" value="${esc(p.monthlyBudget ?? 1200)}"></label>
          <label class="field"><span>Books this year</span><input name="booksGoal" type="number" min="1" max="365" value="${esc(p.booksGoal ?? 12)}"></label>
          <label class="field"><span>Currency</span><select name="currency">${[['USD', '$ · US Dollar'], ['EUR', '€ · Euro'], ['GBP', '£ · Pound'], ['INR', '₹ · Rupee'], ['CAD', '$ · Canadian Dollar'], ['AUD', '$ · Australian Dollar']].map(([c, l]) => `<option value="${c}" ${c === cur ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
          <label class="field"><span>Weight unit</span><select name="weightUnit">${[['kg', 'Kilograms (kg)'], ['lb', 'Pounds (lb)']].map(([u, l]) => `<option value="${u}" ${u === (p.weightUnit || 'kg') ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
          <button class="btn btn-primary btn-sm span-2" type="submit">Save rhythms</button>
        </form>
      </section>

      <section class="card settings-card span-2 appearance-card">
        <div class="settings-head"><span class="settings-ico">${icon('palette')}</span><div><h2>Appearance</h2><p>Five themes, your own accent colour, or a photo behind it all.</p></div></div>
        <div class="theme-grid">
          ${THEMES.map((t) => `<button class="theme-option ${t.id === p.theme ? 'active' : ''}" data-action="theme-select" data-theme="${t.id}" style="--sw-bg:${t.hex};--sw-accent:${t.accent}">
            <span class="theme-preview"><i class="tp-bg"></i><i class="tp-card"></i><i class="tp-accent"></i><i class="tp-line l1"></i><i class="tp-line l2"></i></span>
            <span class="theme-copy"><strong>${esc(t.name)} ${t.id === p.theme ? `<em>${icon('check', 'ic-xs')}</em>` : ''}</strong><small>${esc(t.hint)}</small></span>
          </button>`).join('')}
        </div>
        <div class="accent-row">
          <div class="accent-copy"><strong>Accent colour</strong><span>Used for buttons, progress and little highlights.</span></div>
          <div class="accent-swatches">
            ${ACCENT_PRESETS.map((hex) => `<button class="accent-swatch ${accent.toLowerCase() === hex.toLowerCase() ? 'active' : ''}" style="--sw:${hex}" data-action="accent-select" data-accent="${hex}" aria-label="Accent ${hex}"></button>`).join('')}
            <label class="accent-custom" title="Pick a custom colour"><input type="color" id="accent-color-input" value="${esc(accent)}" aria-label="Custom accent colour"><span>Custom</span></label>
            ${p.accent ? `<button class="text-btn" data-action="accent-reset">Use theme colour</button>` : ''}
          </div>
        </div>
        <div class="bg-row">
          <div class="bg-copy"><strong>Background photo</strong><span>Upload a calm photo for your backdrop. Cards stay softly frosted so everything is readable.</span></div>
          <div class="bg-actions">
            <input type="file" id="bg-file-input" accept="image/*" hidden>
            <button class="btn btn-soft btn-sm" data-action="bg-upload">${icon('image', 'ic-sm')} ${p.background ? 'Change photo' : 'Upload photo'}</button>
            ${p.background ? `<button class="text-btn danger" data-action="bg-remove">Remove photo</button>` : ''}
          </div>
        </div>
      </section>

      ${syncCardHtml(ui)}

      <section class="card settings-card span-2 data-card">
        <div class="settings-head"><span class="settings-ico">${icon('lock')}</span><div><h2>Your data</h2><p>Everything stays in this browser on this device. No account, no cloud, no peeking.</p></div></div>
        <div class="data-actions">
          <button class="btn btn-soft btn-sm" data-action="export-data">${icon('download', 'ic-sm')} Export everything</button>
          <input type="file" id="backup-file-input" accept="application/json,.json" hidden>
          <button class="btn btn-soft btn-sm" data-action="import-data">${icon('upload', 'ic-sm')} Import a backup</button>
          <button class="btn btn-ghost btn-sm" data-action="restore-sample">${icon('reset', 'ic-sm')} Restore sample week</button>
          <button class="btn btn-ghost btn-sm danger-text" data-action="start-fresh">${icon('leaf', 'ic-sm')} Start fresh</button>
        </div>
        <div class="settings-help">
          <div><strong>${icon('gym', 'ic-xs')} Uploading workouts</strong><p>Gym → Upload workouts accepts CSV exports from Hevy or Strong, a spreadsheet CSV with columns like Date, Workout Name, Exercise Name, Set Order, Weight, Reps, plus JSON or plain text such as “Bench Press 3x8 60kg”.</p></div>
          <div><strong>${icon('sparkle', 'ic-xs')} Quick capture</strong><p>Type things the way you would say them: “study bio tomorrow at 4pm #study !high” sets the date, time, category and priority for you.</p></div>
          <div><strong>${icon('mic', 'ic-xs')} Jarvis assistant</strong><p>Tap the glowing logo in the corner to talk straight away — it listens and does what you say without opening the chat. Tap “Jarvis” to open the chat and type. Add, change, log and delete to-dos, events, habits, study, workouts, expenses, notes, goals, books, flashcards, journal pages and settings. Ask “what’s on today?” or say “help” to see everything, and “undo” to reverse the last thing Jarvis did.</p></div>
          <div><strong>${icon('flame', 'ic-xs')} XP & soft streaks</strong><p>Tasks, habits, workouts, focus sessions, journal pages and reading all earn XP. Every 7 active days saves a day off to cover a missed day, up to 5.</p></div>
          <div><strong>${icon('bookOpen', 'ic-xs')} Reading PDFs</strong><p>Books → Upload PDF adds a book and opens it in the reader, with a timer, page slider and zoom. Large PDFs are kept in this browser’s own storage, stay on this device, and are not included in exported backups. Pages you turn in the reader count toward your reading progress.</p></div>
        </div>
      </section>
    </div>
  </div>`;
}
