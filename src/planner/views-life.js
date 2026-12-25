// Meadow Planner — Journal, Books, Money, Notes and Settings views.
import {
  icon, esc, todayKey, dateKey, addDays, parseDateKey, fmtDate, fmtLongDate, fmtMonthYear, relativeDay, pct,
  fmtNum, fmtFileSize, fmtMoney, fmtMoneyShort, monthExpenses, monthKey, GOAL_AREAS, EXPENSE_CATEGORIES, BOOK_COLORS,
  THEMES, ACCENT_PRESETS, currencySymbol, daysInMonth, billsTotal, billDueInfo, monthSpendingForecast,
  HERO_ART_OPTIONS, HERO_ART_IDS, VIEW_WIDGETS
} from './core.js';
import { pageHead, emptyState, moodFace, MOODS, moodMeta, catPill, widgetListHtml, widgetShownCount, widgetGate, widgetEmptyHtml, VIEW_TITLES } from './views-core.js';
import { heroArtPreviewSvg } from './hero-art.js';
import { AI_PROVIDERS, AI_PROVIDER_ORDER, loadAiConfig, aiStatus } from './jarvis-ai.js';

const JOURNAL_PROMPTS = [
  'What made today feel lighter?',
  'What is one thing you want to remember?',
  'Where did you give yourself grace today?',
  'What are you looking forward to?',
  'What is taking up space in your head?',
  'What was a quiet, good moment today?'
];

function stableHash(value) {
  let h = 0;
  const s = String(value || '');
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h);
}

const JOURNAL_SKY = {
  1: { title: 'Soft rain, slow pace.', sub: 'Low days deserve a gentler sky.', tag: 'A low day' },
  2: { title: 'Mist over the hills.', sub: 'Tender days still count. Hold them softly.', tag: 'A tender day' },
  3: { title: 'A calm, even sky.', sub: 'Okay is a steady place to stand.', tag: 'An okay day' },
  4: { title: 'Warm light on the meadow.', sub: 'Good days are worth noticing.', tag: 'A good day' },
  5: { title: 'Bright sun, wide open sky.', sub: 'Let today feel big and warm.', tag: 'A bright day' }
};

export function journalSkyMeta(moodValue) {
  const mood = moodMeta(moodValue);
  return { value: mood.value, label: mood.label, color: mood.color, ...JOURNAL_SKY[mood.value] };
}

/** Update the open mood sky in place, so typing in the journal is never lost. */
export function updateJournalSky(moodValue, root = null) {
  const sky = root || (typeof document !== 'undefined' ? document.querySelector('[data-journal-sky]') : null);
  if (!sky || !sky.dataset) return null;
  const meta = journalSkyMeta(moodValue);
  sky.dataset.mood = String(meta.value);
  sky.style.setProperty('--mood', meta.color);
  sky.setAttribute('aria-label', `${meta.tag}: ${meta.title} ${meta.sub}`);
  const face = sky.querySelector('[data-sky-face]');
  const label = sky.querySelector('[data-sky-label]');
  const title = sky.querySelector('[data-sky-title]');
  const sub = sky.querySelector('[data-sky-sub]');
  if (face) face.innerHTML = moodFace(meta.value, 30);
  if (label) label.textContent = meta.label;
  if (title) title.textContent = meta.title;
  if (sub) sub.textContent = meta.sub;
  return meta;
}

function skyHtml(moodValue) {
  const meta = journalSkyMeta(moodValue);
  const stars = Array.from({ length: 10 }, (_, i) => `<i style="--x:${8 + ((i * 37) % 84)}%;--y:${10 + ((i * 23) % 42)}%;--d:${(2.4 + (i % 5) * 0.7).toFixed(1)}s;--delay:${(i * 0.35).toFixed(2)}s"></i>`).join('');
  const rain = Array.from({ length: 11 }, (_, i) => `<i style="--x:${6 + ((i * 29) % 88)}%;--d:${(0.85 + (i % 4) * 0.3).toFixed(2)}s;--delay:${(i * 0.19).toFixed(2)}s"></i>`).join('');
  return `<section class="journal-sky" data-journal-sky data-mood="${meta.value}" style="--mood:${meta.color}" role="img" aria-label="${esc(meta.tag)}: ${esc(meta.title)} ${esc(meta.sub)}">
    <div class="sky-stars" aria-hidden="true">${stars}</div>
    <div class="sky-orb" aria-hidden="true"><span class="sky-orb-halo"></span><span class="sky-orb-disc"></span></div>
    <div class="sky-clouds" aria-hidden="true"><span class="sky-cloud sc1"></span><span class="sky-cloud sc2"></span><span class="sky-cloud sc3"></span></div>
    <div class="sky-rain" aria-hidden="true">${rain}</div>
    <div class="sky-birds" aria-hidden="true"><i></i><i></i><i></i></div>
    <div class="sky-hills" aria-hidden="true"><svg viewBox="0 0 800 120" preserveAspectRatio="none"><path d="M0 86 C120 44 220 54 330 78 C450 102 540 42 680 58 C740 65 780 78 800 72 L800 120 L0 120Z" fill="rgba(73, 102, 75, .42)"/><path d="M0 102 C140 74 260 92 390 96 C520 100 650 72 800 88 L800 120 L0 120Z" fill="rgba(58, 86, 63, .62)"/></svg></div>
    <div class="sky-copy">
      <span class="eyebrow">Sky over today’s page</span>
      <h2 class="serif" data-sky-title>${esc(meta.title)}</h2>
      <p data-sky-sub>${esc(meta.sub)}</p>
    </div>
    <div class="sky-now">
      <span class="sky-face" data-sky-face>${moodFace(meta.value, 30)}</span>
      <span class="sky-now-text"><small>Today feels</small><strong data-sky-label>${esc(meta.label)}</strong></span>
    </div>
  </section>`;
}

/* ============================================================
   JOURNAL
   ============================================================ */
export function renderJournal(state, ui) {
  const wg = widgetGate(state.profile, 'journal');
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
    return `<article class="journal-entry" id="journal-entry-${esc(e.id)}" style="--mood:${meta.color}">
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
      `<span class="head-stat">${icon('feather', 'ic-xs')} ${entries.length} page${entries.length === 1 ? '' : 's'}</span>`, 'journal')}
    ${wg.show('sky') ? skyHtml(draft.mood) : ''}
    ${wg.show('editor') || wg.show('trend') || wg.show('history') ? `<div class="journal-layout ${wg.show('editor') && (wg.show('trend') || wg.show('history')) ? '' : 'solo'}">
      ${wg.show('editor') ? `<section class="card journal-editor">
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
      </section>` : ''}
      ${wg.show('trend') || wg.show('history') ? `<div class="journal-side">
        ${wg.show('trend') ? `<section class="card mood-trend-card">
          <div class="card-head compact"><div><div class="eyebrow">Mood lately</div><h2>Two gentle weeks</h2></div><span class="trend-legend">${MOODS.map((m) => `<i style="background:${m.color}" title="${m.label}"></i>`).join('')}</span></div>
          <div class="mood-trend">${trend}</div>
        </section>` : ''}
        ${wg.show('history') ? `<section class="journal-history">
          <div class="section-head"><h2>Earlier pages</h2><span>${past.length} entr${past.length === 1 ? 'y' : 'ies'}</span></div>
          ${historyHtml}
        </section>` : ''}
      </div>` : ''}
    </div>` : ''}
    ${wg.allHidden ? widgetEmptyHtml('journal') : ''}
  </div>`;
}

/* ============================================================
   BOOKS
   ============================================================ */
function bookCover(book) {
  const color = book.color || '#71875f';
  return `<div class="book-cover" style="--cover:${color}">
    <div class="cover-spine"></div>
    <div class="cover-art"><span class="cover-leaf">${icon('leaf', 'ic-sm')}</span><span class="cover-rule"></span></div>
    <div class="cover-text"><strong>${esc(book.title)}</strong><span>${esc(book.author || '')}</span></div>
  </div>`;
}

function shelfBook(book, index, selectedId) {
  const color = book.color || BOOK_COLORS[index % BOOK_COLORS.length] || '#71875f';
  const n = stableHash(book.id || book.title);
  const total = Math.max(1, Number(book.totalPages) || 1);
  const current = Math.min(total, Number(book.currentPage) || 0);
  const percent = pct(current, total);
  const status = book.status === 'reading' ? 'reading' : book.status === 'want' ? 'want' : 'finished';
  const width = 46 + (n % 15);
  const height = status === 'finished' ? 132 + (n % 26) : status === 'want' ? 134 + (n % 24) : 146 + (n % 24);
  const lean = (((n >> 3) % 5) - 2) * 0.35;
  const selected = selectedId === book.id;
  const statusLabel = status === 'reading' ? `Currently reading, ${percent} percent` : status === 'want' ? 'Up next' : 'Finished';
  return `<button type="button" class="book-spine ${selected ? 'selected' : ''}" data-action="books-select" data-id="${esc(book.id)}" aria-pressed="${selected}" aria-label="${esc(book.title)} by ${esc(book.author || 'Unknown author')} — ${statusLabel}" title="${esc(book.title)}" style="--spine:${color};--spine-w:${width}px;--spine-h:${height}px;--lean:${lean}deg;--i:${index}">
    <span class="spine-band top" aria-hidden="true"></span>
    <span class="spine-band bottom" aria-hidden="true"></span>
    <span class="spine-title">${esc(book.title)}</span>
    ${book.pdf ? `<span class="spine-pdf" aria-hidden="true">${icon('file', 'ic-xs')}</span>` : ''}
    ${selected ? '<span class="spine-ribbon" aria-hidden="true"></span>' : ''}
  </button>`;
}

function shelfDecor(kind) {
  if (kind === 'reading') return `<svg class="shelf-decor decor-candle" viewBox="0 0 60 78" aria-hidden="true">
    <ellipse cx="30" cy="73" rx="24" ry="4" fill="rgba(45,28,14,.16)"/>
    <ellipse cx="30" cy="26" rx="22" ry="20" fill="rgba(247,196,104,.16)"/>
    <rect x="16" y="36" width="28" height="36" rx="8" fill="#f4e7d3" stroke="rgba(110,80,50,.2)"/>
    <rect x="20" y="41" width="20" height="25" rx="5" fill="#fcf5e8"/>
    <ellipse cx="30" cy="37" rx="14" ry="4" fill="#e6cfb0"/>
    <rect x="28.4" y="27" width="3.2" height="11" rx="1.5" fill="#755538"/>
    <path d="M30 12c8 9 7 15 0 20-7-5-8-11 0-20z" fill="#f1b25b"/>
    <path d="M30 20c3.6 4.5 3.4 8 0 10.5-3.4-2.5-3.6-6 0-10.5z" fill="#fff4c9"/>
  </svg>`;
  if (kind === 'want') return `<svg class="shelf-decor decor-stack" viewBox="0 0 96 52" aria-hidden="true">
    <ellipse cx="50" cy="48" rx="38" ry="4" fill="rgba(45,28,14,.16)"/>
    <rect x="12" y="34" width="72" height="12" rx="3.5" fill="#7c8f6d"/>
    <rect x="18" y="23" width="62" height="12" rx="3.5" fill="#c0924d"/>
    <rect x="14" y="12" width="66" height="12" rx="3.5" fill="#a76f7b"/>
    <rect x="16" y="36.5" width="10" height="7" rx="2" fill="rgba(255,250,242,.55)"/>
    <rect x="22" y="25.5" width="10" height="7" rx="2" fill="rgba(255,250,242,.5)"/>
    <rect x="18" y="14.5" width="10" height="7" rx="2" fill="rgba(255,250,242,.5)"/>
    <path d="M32 18h42M36 29h38M30 40h46" stroke="rgba(255,250,242,.35)" stroke-width="2.4" stroke-linecap="round"/>
  </svg>`;
  return `<svg class="shelf-decor decor-plant" viewBox="0 0 76 82" aria-hidden="true">
    <ellipse cx="38" cy="77" rx="24" ry="4" fill="rgba(45,28,14,.16)"/>
    <path d="M38 58C34 44 24 34 10 32c6 8 14 18 20 28z" fill="#7f9a76"/>
    <path d="M38 56C40 40 50 28 64 24c-5 9-12 21-18 34z" fill="#93aa85"/>
    <path d="M38 56C32 44 22 42 10 46c7 3 15 8 21 14z" fill="#6f8867"/>
    <path d="M38 54C46 44 58 40 70 44c-7 4-15 9-21 15z" fill="#8aa07b"/>
    <path d="M28 58h20l-3 17c-.4 3-2.5 5-5.5 5H36.5c-3 0-5.1-2-5.5-5z" fill="#c0805d"/>
    <rect x="25" y="53" width="26" height="8" rx="4" fill="#d39b78"/>
  </svg>`;
}

function shelfRowHtml(kind, label, list, emptyCopy, selectedId) {
  const booksHtml = list.length
    ? `${list.map((b, i) => shelfBook(b, i, selectedId)).join('')}<span class="shelf-bookend" aria-hidden="true"></span>`
    : `<span class="shelf-empty">${esc(emptyCopy)}</span>`;
  return `<div class="shelf-row">
    <div class="shelf-row-head"><span class="shelf-row-label"><i></i>${esc(label)}</span><span class="shelf-row-count">${list.length} ${list.length === 1 ? 'book' : 'books'}</span></div>
    <div class="shelf-stage">
      <div class="shelf-books" role="group" aria-label="${esc(label)}">${booksHtml}${shelfDecor(kind)}</div>
      <div class="shelf-board" aria-hidden="true"></div>
    </div>
  </div>`;
}

export function renderBooks(state, ui) {
  const wg = widgetGate(state.profile, 'books');
  const books = state.books || [];
  const reading = books.filter((b) => b.status === 'reading');
  const want = books.filter((b) => b.status === 'want');
  const finished = books.filter((b) => b.status === 'finished').sort((a, b) => String(b.finishedAt || '').localeCompare(String(a.finishedAt || '')));
  const pagesRead = books.reduce((n, b) => n + (Number(b.currentPage) || 0), 0);
  const goal = state.profile.booksGoal || 12;
  const yearFinished = finished.filter((b) => String(b.finishedAt || '').startsWith(String(new Date().getFullYear()))).length;
  const logDays = Object.keys(state.booksPagesLog || {}).length;
  const selected = books.find((b) => b.id === ui.bookSelected) || reading[0] || want[0] || finished[0] || null;
  const selectedId = selected?.id || '';
  const selectedStatus = selected ? (selected.status === 'reading' ? 'reading' : selected.status === 'want' ? 'want' : 'finished') : '';

  let detailHtml = `<aside class="card book-detail book-detail-empty"><div class="empty-state"><div class="empty-icon">${icon('bookOpen')}</div><h3>Your next book</h3><p>Add a book you keep meaning to open. It will take a place on the shelf.</p><button class="btn btn-soft btn-sm" type="button" data-action="add-book">${icon('plus', 'ic-sm')} Add a book</button></div></aside>`;
  if (selected) {
    const total = Math.max(1, Number(selected.totalPages) || 1);
    const current = Math.min(total, Number(selected.currentPage) || 0);
    const percent = pct(current, total);
    const statusEyebrow = selectedStatus === 'reading' ? 'Currently reading' : selectedStatus === 'want' ? 'Up next' : 'Finished';
    const pagesLine = selectedStatus === 'reading'
      ? `p. ${current} of ${total}${current > 0 && current < total ? ` · ${total - current} pages to go` : ''}`
      : selectedStatus === 'finished'
        ? `${fmtNum(total)} pages${selected.finishedAt ? ` · finished ${esc(fmtDate(selected.finishedAt, { month: 'short', day: 'numeric', year: 'numeric' }))}` : ''}`
        : `${fmtNum(total)} pages · waiting on your nightstand`;
    const readLabel = selectedStatus === 'finished' ? 'Read again' : selectedStatus === 'want' ? 'Read PDF' : current >= total ? 'Read again' : current > 0 ? 'Continue reading' : 'Read now';
    const pdfRow = selected.pdf
      ? `<div class="reading-read-row book-detail-read-row"><button class="btn ${selectedStatus === 'reading' && current < total ? 'btn-primary' : 'btn-soft'} btn-sm" type="button" data-action="read-book" data-id="${esc(selected.id)}">${icon('bookOpen', 'ic-xs')} ${readLabel}</button><span class="pdf-chip" title="PDF attached">${icon('file', 'ic-xs')} PDF${selected.pdf.size ? ` · ${esc(fmtFileSize(selected.pdf.size))}` : ''}</span></div>`
      : '';
    const actionHtml = selectedStatus === 'reading'
      ? `<form class="log-pages-form book-detail-log" data-form="log-pages" data-id="${esc(selected.id)}" autocomplete="off">
          <label class="sr-only" for="pages-${esc(selected.id)}">Pages read</label>
          <input id="pages-${esc(selected.id)}" name="pages" type="number" min="1" max="${Math.max(1, total - current)}" placeholder="Pages read today" ${current >= total ? 'disabled' : ''}>
          <button class="btn ${selected.pdf ? 'btn-soft' : 'btn-primary'} btn-sm" type="submit" ${current >= total ? 'disabled' : ''}>${icon('bookOpen', 'ic-xs')} Log pages</button>
        </form>
        <p class="tiny-note">${icon('sparkle', 'ic-xs')} +20 XP once a day for reading</p>`
      : selectedStatus === 'want'
        ? `<div class="book-detail-cta"><button class="btn btn-primary btn-block" type="button" data-action="start-book" data-id="${esc(selected.id)}">${icon('bookOpen', 'ic-sm')} Start reading</button><p class="tiny-note">${icon('leaf', 'ic-xs')} It will move to Currently reading and earn a ribbon.</p></div>`
        : `<p class="finished-note">${icon('sparkle', 'ic-xs')} A whole book, read. Let it sit on the shelf a while.</p>`;
    detailHtml = `<aside class="card book-detail" aria-live="polite">
      <div class="book-detail-head">
        <span class="eyebrow">${statusEyebrow}</span>
        <button class="icon-btn sm" type="button" data-action="edit-book" data-id="${esc(selected.id)}" aria-label="Edit book">${icon('edit', 'ic-sm')}</button>
      </div>
      <div class="book-detail-hero">
        ${bookCover(selected)}
        <div class="book-detail-meta">
          <h3 class="serif">${esc(selected.title)}</h3>
          <p class="book-author">${esc(selected.author || 'Unknown author')}</p>
          <div class="book-detail-stats">
            <div><strong>${percent}%</strong><small>read</small></div>
            <div><strong>${fmtNum(current)}</strong><small>of ${fmtNum(total)} pages</small></div>
          </div>
        </div>
      </div>
      ${pdfRow}
      <div class="book-progress"><div class="progress-bar lg"><span style="width:${percent}%"></span></div><strong>${percent}%</strong></div>
      <span class="book-pages">${pagesLine}</span>
      ${actionHtml}
      <div class="reading-foot book-detail-foot">
        <span class="tiny-note">${selectedStatus === 'finished' ? `${icon('check', 'ic-xs')} On the finished shelf` : selectedStatus === 'want' ? `${icon('pin', 'ic-xs')} Waiting on your shelf` : `${icon('bookOpen', 'ic-xs')} Every page counts`}</span>
        ${selected.pdf ? '' : `<span class="reading-tools"><button class="text-btn" type="button" data-action="edit-book" data-id="${esc(selected.id)}" title="Attach a PDF in Edit book">${icon('file', 'ic-xs')} Add PDF</button></span>`}
      </div>
    </aside>`;
  }

  return `<div class="view-wrap books-view">
    ${pageHead('You used to read', 'Books', 'Keep the book where you can see it. Log a few pages at night and watch the ribbon move.',
      `<input type="file" id="book-pdf-input" accept="application/pdf,.pdf" hidden>
       <button class="btn btn-primary btn-sm" data-action="upload-book-pdf">${icon('upload', 'ic-sm')} Upload PDF</button>
       <button class="btn btn-soft btn-sm" data-action="add-book">${icon('plus', 'ic-sm')} Add a book</button>`, 'books')}
    ${wg.show('stats') ? `<div class="books-stats">
      <div class="card book-stat"><span class="bs-ico terracotta">${icon('books')}</span><div><strong>${yearFinished}<span> / ${goal}</span></strong><small>books finished this year</small></div></div>
      <div class="card book-stat"><span class="bs-ico sage">${icon('bookOpen')}</span><div><strong>${fmtNum(pagesRead)}</strong><small>pages read across your shelf</small></div></div>
      <div class="card book-stat"><span class="bs-ico gold">${icon('feather')}</span><div><strong>${reading.length}</strong><small>in progress right now</small></div></div>
      <div class="card book-stat"><span class="bs-ico blue">${icon('calendar')}</span><div><strong>${logDays}</strong><small>days with pages logged</small></div></div>
    </div>` : ''}

    ${wg.show('shelf') || wg.show('detail') ? `<div class="section-head"><h2>The reading room</h2><span>${books.length ? 'Pick a spine to see it up close.' : 'Add a book and give it a home on the shelf.'}</span></div>
    <div class="books-room ${wg.show('shelf') && wg.show('detail') ? '' : 'solo'}">
      ${wg.show('shelf') ? `<section class="card bookshelf-card" aria-label="Your bookshelf">
        <div class="bookshelf-head">
          <div><span class="eyebrow">${icon('books', 'ic-xs')} The reading room</span><h2 class="serif">Your bookshelf</h2><p>Pick a spine to see it up close.</p></div>
          <svg class="shelf-plant" viewBox="0 0 100 92" aria-hidden="true">
            <path d="M50 62C46 44 32 32 16 30c8 9 18 20 24 32z" fill="#7f9a76"/>
            <path d="M50 60C52 42 64 26 82 22c-7 11-16 24-22 38z" fill="#93aa85"/>
            <path d="M50 60C42 46 28 44 14 48c9 4 19 10 26 16z" fill="#6f8867"/>
            <path d="M50 58C58 46 74 42 88 46c-8 5-18 11-24 18z" fill="#8aa07b"/>
            <path d="M37 62h26l-4 22c-.5 3-3 5-6 5H47c-3 0-5.5-2-6-5z" fill="#c0805d"/>
            <rect x="34" y="57" width="32" height="8" rx="4" fill="#d39b78"/>
          </svg>
        </div>
        <div class="bookshelf">
          ${shelfRowHtml('reading', 'Currently reading', reading, 'No book in progress. Pick one from Up next.', selectedId)}
          ${shelfRowHtml('want', 'Up next', want, 'Nothing waiting. Add a book you are curious about.', selectedId)}
          ${shelfRowHtml('finished', 'Finished', finished, 'Finished books will sit here like little trophies.', selectedId)}
        </div>
      </section>` : ''}
      ${wg.show('detail') ? detailHtml : ''}
    </div>` : ''}
    ${wg.allHidden ? widgetEmptyHtml('books') : ''}
  </div>`;
}

/* ============================================================
   MONEY
   ============================================================ */
export function renderMoney(state, ui) {
  const wg = widgetGate(state.profile, 'money');
  const currency = state.profile.currency || 'USD';
  const today = todayKey();
  const curMonth = monthKey(new Date());
  const month = ui.moneyMonth || curMonth;
  const monthDate = parseDateKey(`${month}-01`);
  const monthLabel = fmtMonthYear(monthDate.getFullYear(), monthDate.getMonth());
  const list = [...monthExpenses(state.expenses || [], month)].sort((a, b) => String(b.date).localeCompare(String(a.date)) || String(b.id).localeCompare(String(a.id)));
  const spent = list.reduce((n, e) => n + (Number(e.amount) || 0), 0);
  const isCurrent = month === curMonth;
  const budget = Number(state.profile.monthlyBudget) || 0;
  const remaining = budget - spent;
  const usedPct = pct(spent, budget);
  const now = new Date();
  const daysLeft = Math.max(1, daysInMonth(now.getFullYear(), now.getMonth()) - now.getDate() + 1);
  const perDay = remaining > 0 ? remaining / daysLeft : 0;

  const byCat = {};
  for (const e of list) { byCat[e.category] = (byCat[e.category] || 0) + (Number(e.amount) || 0); }
  const breakdown = Object.entries(byCat).sort((a, b) => b[1] - a[1]);
  const activeCategory = ui.moneyCategory && byCat[ui.moneyCategory] ? ui.moneyCategory : '';
  const filterMeta = activeCategory ? (EXPENSE_CATEGORIES[activeCategory] || EXPENSE_CATEGORIES.other) : null;
  const filteredList = activeCategory ? list.filter((e) => e.category === activeCategory) : list;

  const billList = [...(state.bills || [])].sort((a, b) => (Number(a.dueDay) || 1) - (Number(b.dueDay) || 1) || String(a.name || '').localeCompare(String(b.name || '')));
  const billInfos = billList.map((b) => ({ bill: b, info: billDueInfo(b, now) }));
  const monthlyBills = billsTotal(billList);
  const billsPaid = billInfos.filter((x) => x.info.paid).length;
  const billsLeft = billInfos.filter((x) => !x.info.paid).reduce((n, x) => n + (Number(x.bill.amount) || 0), 0);
  const billRows = billInfos.map(({ bill: b, info }) => {
    const meta = EXPENSE_CATEGORIES[b.category] || EXPENSE_CATEGORIES.bills;
    const dueText = info.paid ? 'Paid this month' : info.diff === 0 ? 'Due today' : info.diff === 1 ? 'Due tomorrow' : info.diff > 1 ? `Due in ${info.diff} days · ${fmtDate(info.dueKey, { month: 'short', day: 'numeric' })}` : `Due ${fmtDate(info.dueKey, { month: 'short', day: 'numeric' })}`;
    return `<div class="bill-row ${info.paid ? 'paid' : ''}">
      <button class="bill-check ${info.paid ? 'done' : ''}" data-action="bill-toggle-paid" data-id="${esc(b.id)}" aria-label="${info.paid ? 'Mark not paid' : 'Mark paid'}: ${esc(b.name)}" aria-pressed="${info.paid}">${info.paid ? icon('check', 'ic-xs') : ''}</button>
      <span class="bill-ico" style="--cat:${meta.color}">${icon(meta.icon, 'ic-sm')}</span>
      <div class="bill-main"><strong>${esc(b.name)}</strong><span>${esc(dueText)}${b.notes ? ` · ${esc(b.notes)}` : ''}</span></div>
      <span class="bill-amount">${esc(fmtMoney(b.amount, currency, 2))}</span>
      <button class="icon-btn xs" data-action="edit-bill" data-id="${esc(b.id)}" aria-label="Edit ${esc(b.name)}">${icon('edit', 'ic-xs')}</button>
    </div>`;
  }).join('');

  const forecast = monthSpendingForecast(state.expenses || [], month, budget, now);
  let forecastBody = '';
  if (forecast.isCurrent) {
    const spentCopy = forecast.spent > 0
      ? `About <strong>${esc(fmtMoneyShort(forecast.avgPerDay, currency))}</strong> a day so far across ${forecast.daysElapsed} day${forecast.daysElapsed === 1 ? '' : 's'}.`
      : 'No spending logged yet this month. Log as you go and this learns your pace.';
    const paceLine = forecast.spent > 0 ? `At this pace by ${fmtDate(forecast.monthEnd, { month: 'short', day: 'numeric' })}` : `Projected for ${fmtDate(forecast.monthEnd, { month: 'short', day: 'numeric' })}`;
    let compare;
    if (forecast.prevSamePoint > 0) {
      const dir = forecast.prevDelta > 0 ? 'more' : forecast.prevDelta < 0 ? 'less' : 'the same';
      const tail = forecast.prevPct == null || dir === 'the same' ? '' : ` (${Math.abs(forecast.prevPct)}% ${dir})`;
      compare = `<div class="forecast-row"><span>Same time last month</span><strong>${esc(fmtMoneyShort(forecast.prevSamePoint, currency))}${esc(tail)}</strong></div>`;
    } else {
      compare = `<div class="forecast-row"><span>Same time last month</span><strong>Nothing logged</strong></div>`;
    }
    let budgetRow;
    if (forecast.budget > 0) {
      const over = forecast.projectedDelta > 0;
      budgetRow = `<div class="forecast-row ${over ? 'warn' : 'good'}"><span>Monthly budget</span><strong>${over ? `About ${esc(fmtMoneyShort(Math.abs(forecast.projectedDelta), currency))} over at this pace` : forecast.projectedDelta < 0 ? `${esc(fmtMoneyShort(Math.abs(forecast.projectedDelta), currency))} under at this pace` : 'Right on budget at this pace'}</strong></div>`;
    } else {
      budgetRow = `<div class="forecast-row"><span>Monthly budget</span><button class="text-btn" data-action="edit-budget">Set a budget</button></div>`;
    }
    forecastBody = `
      <div class="forecast-main">
        <span class="eyebrow">${icon('chart', 'ic-xs')} ${esc(paceLine)}</span>
        <strong class="forecast-big serif">~${esc(fmtMoney(forecast.projected, currency, forecast.projected % 1 ? 2 : 0))}</strong>
        <p class="forecast-sub">${spentCopy}</p>
      </div>
      <div class="forecast-bars"><div class="progress-bar lg"><span style="width:${forecast.budget ? Math.min(100, pct(forecast.spent, forecast.budget)) : 0}%"></span></div><div class="forecast-bar-labels"><span>Spent ${esc(fmtMoneyShort(forecast.spent, currency))}</span><span>${forecast.budget ? `Budget ${esc(fmtMoneyShort(forecast.budget, currency))}` : ''}</span></div></div>
      <div class="forecast-rows">${compare}${budgetRow}</div>
      ${forecast.overBudget ? `<p class="forecast-note">${icon('leaf', 'ic-xs')} A little above budget at this pace. One small pause can shift it — no guilt needed.</p>` : ''}`;
  } else {
    const pastDelta = forecast.spent - forecast.prevFull;
    const pastPct = forecast.prevFull > 0 ? Math.round((pastDelta / forecast.prevFull) * 100) : null;
    const topCat = breakdown.length ? (EXPENSE_CATEGORIES[breakdown[0][0]] || EXPENSE_CATEGORIES.other) : null;
    forecastBody = `
      <div class="forecast-main">
        <span class="eyebrow">${icon('chart', 'ic-xs')} ${esc(monthLabel)} total</span>
        <strong class="forecast-big serif">${esc(fmtMoney(forecast.spent, currency, forecast.spent % 1 ? 2 : 0))}</strong>
        <p class="forecast-sub">${list.length ? `${list.length} expense${list.length === 1 ? '' : 's'} logged this month.` : 'No spending logged this month.'}</p>
      </div>
      <div class="forecast-rows">
        <div class="forecast-row ${pastDelta <= 0 ? 'good' : ''}"><span>Previous month</span><strong>${forecast.prevFull > 0 ? `${esc(fmtMoneyShort(forecast.prevFull, currency))}${pastPct != null && pastPct !== 0 ? ` (${pastDelta > 0 ? '+' : ''}${pastPct}%)` : ''}` : 'Nothing logged'}</strong></div>
        ${topCat ? `<div class="forecast-row"><span>Top category</span><strong>${esc(topCat.label)} · ${esc(fmtMoneyShort(breakdown[0][1], currency))}</strong></div>` : ''}
      </div>`;
  }

  const txHtml = filteredList.length ? filteredList.map((e) => {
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
    const active = activeCategory === key;
    return `<button type="button" class="bd-row ${active ? 'active' : ''}" data-action="money-category" data-category="${esc(key)}" aria-pressed="${active}" style="--cat:${meta.color}"><span class="bd-top"><span><i></i>${esc(meta.label)}</span><strong>${esc(fmtMoneyShort(amount, currency))}</strong></span><span class="bd-bar"><span style="width:${share}%"></span></span><small>${share}% of this month's spending</small></button>`;
  }).join('') : `<div class="bd-empty">${icon('leaf', 'ic-md')}<p>Once you log a few expenses, you'll see where the month went — gently.</p></div>`;

  const bloomHtml = breakdown.length ? (() => {
    const maxAmount = breakdown[0][1] || 1;
    const count = breakdown.length;
    const petals = breakdown.map(([key, amount], i) => {
      const meta = EXPENSE_CATEGORIES[key] || EXPENSE_CATEGORIES.other;
      const active = activeCategory === key;
      const len = 32 + Math.round((amount / maxAmount) * 16);
      const angle = -90 + (360 / count) * i;
      return `<button type="button" class="bloom-petal ${active ? 'active' : ''}" data-action="money-category" data-category="${esc(key)}" aria-pressed="${active}" aria-label="${esc(meta.label)}: ${esc(fmtMoney(amount, currency, 2))}, ${pct(amount, spent)} percent of this month's spending" title="${esc(meta.label)} · ${esc(fmtMoneyShort(amount, currency))}" style="--petal:${meta.color};--angle:${angle}deg;--len:${len}%;--petal-delay:${i * 70}ms"><span class="bloom-petal-shape"></span></button>`;
    }).join('');
    const activeEntry = activeCategory ? breakdown.find(([key]) => key === activeCategory) : null;
    const activeMeta = activeEntry ? (EXPENSE_CATEGORIES[activeEntry[0]] || EXPENSE_CATEGORIES.other) : null;
    const centerInner = `
          <span class="bloom-center-label">${activeEntry ? esc(activeMeta.label) : 'This month'}</span>
          <strong>${esc(fmtMoneyShort(activeEntry ? activeEntry[1] : spent, currency))}</strong>
          <small>${activeEntry ? `${pct(activeEntry[1], spent)}% of spending` : `${breakdown.length} categor${breakdown.length === 1 ? 'y' : 'ies'}`}</small>`;
    const centerHtml = activeEntry
      ? `<button type="button" class="bloom-center is-clear" data-action="money-category" data-category="" aria-label="Show all spending and clear the ${esc(activeMeta.label)} filter" title="Show all spending">${centerInner}</button>`
      : `<div class="bloom-center">${centerInner}</div>`;
    return `<div class="spending-bloom ${activeCategory ? 'has-selection' : ''}">
        <span class="bloom-halo" aria-hidden="true"></span>
        ${petals}
        ${centerHtml}
      </div>
      <p class="bloom-hint">${activeCategory ? `Showing ${esc(activeMeta.label)} only. Tap again to clear.` : 'Tap a petal to see just that category.'}</p>`;
  })() : '';

  return `<div class="view-wrap money-view">
    ${pageHead('Payday was last week. Where did it go?', 'Money', 'Put in what you spend as you go, and this number tells you what is left before you reach for your card.',
      `<div class="month-nav"><button class="icon-btn sm" data-action="money-prev" aria-label="Previous month">${icon('chevronLeft', 'ic-sm')}</button><strong>${esc(monthLabel)}</strong><button class="icon-btn sm" data-action="money-next" aria-label="Next month">${icon('chevronRight', 'ic-sm')}</button></div>
       <button class="btn btn-primary btn-sm" data-action="add-expense">${icon('plus', 'ic-sm')} Add expense</button>`, 'money')}

    ${wg.show('budget') ? `<section class="card budget-hero ${budget && remaining < 0 ? 'over' : ''}">
      <div class="budget-copy">
        <span class="eyebrow">${isCurrent ? 'Left to spend this month' : `Budget for ${esc(monthLabel)}`}</span>
        ${budget > 0 ? `<h2 class="serif budget-number">${remaining >= 0 ? esc(fmtMoney(remaining, currency, remaining % 1 ? 2 : 0)) : `Over by ${esc(fmtMoney(Math.abs(remaining), currency, 2))}`}</h2>
        <p class="budget-sub">You've spent <strong>${esc(fmtMoney(spent, currency, 2))}</strong> of your <strong>${esc(fmtMoney(budget, currency, 0))}</strong> monthly budget${isCurrent ? '' : ` in ${esc(monthLabel)}`}.</p>
        <div class="progress-bar xl"><span style="width:${Math.min(100, usedPct)}%"></span></div>
        <div class="budget-foot"><span>${remaining >= 0 ? `${esc(fmtMoney(Math.max(0, remaining), currency, 2))} still yours to spend` : 'A new month is a fresh start.'}</span><button class="text-btn" data-action="edit-budget">${icon('edit', 'ic-xs')} Set monthly budget</button></div>${isCurrent && remaining > 0 && perDay > 0 ? `<p class="budget-a-day">${icon('calendar', 'ic-xs')} About <strong>${esc(fmtMoneyShort(perDay, currency))}</strong> a day for the ${daysLeft} day${daysLeft === 1 ? '' : 's'} left this month.</p>` : ''}` : `<h2 class="serif budget-number">${esc(fmtMoney(spent, currency, 2))}</h2><p class="budget-sub">spent this month. Set a monthly budget to see what's left at a glance.</p><button class="btn btn-soft btn-sm" data-action="edit-budget">${icon('wallet', 'ic-xs')} Set monthly budget</button>`}
      </div>
      <div class="budget-ring-wrap">
        <div class="budget-donut" style="--used:${budget > 0 ? Math.min(100, usedPct) : 0}"><div class="budget-donut-inner"><strong>${budget > 0 ? `${usedPct}%` : '—'}</strong><span>${budget > 0 ? 'of budget used' : 'no budget set'}</span></div></div>
        <small>${list.length} expense${list.length === 1 ? '' : 's'} logged</small>
      </div>
    </section>` : ''}

    ${wg.show('bills') || wg.show('forecast') ? `<div class="money-smart-grid ${wg.show('bills') && wg.show('forecast') ? '' : 'solo'}">
      ${wg.show('bills') ? `<section class="card bills-card">
        <div class="card-head">
          <div><div class="eyebrow">On the horizon</div><h2>Bills &amp; subscriptions</h2></div>
          <div class="bills-head-actions">${billList.length ? `<span class="soft-count">${esc(fmtMoneyShort(monthlyBills, currency))} / mo</span>` : ''}<button class="btn btn-soft btn-sm" data-action="add-bill">${icon('plus', 'ic-xs')} Add bill</button></div>
        </div>
        ${billList.length ? `<div class="bill-list">${billRows}</div><div class="bills-foot"><span>${billsPaid} of ${billList.length} paid this month</span><span>${billsLeft > 0 ? `${esc(fmtMoneyShort(billsLeft, currency))} still to come` : 'All settled for this month'}</span></div>` : `<div class="bills-empty"><span class="bills-empty-ico">${icon('receipt', 'ic-md')}</span><p>Add rent, your phone plan or a streaming subscription so nothing takes you by surprise.</p><button class="btn btn-soft btn-sm" data-action="add-bill">${icon('plus', 'ic-xs')} Add your first bill</button></div>`}
        <p class="tiny-note">${icon('info', 'ic-xs')} Bills are reminders only. They do not change your spending totals.</p>
      </section>` : ''}

      ${wg.show('forecast') ? `<section class="card forecast-card ${forecast.isCurrent && forecast.overBudget ? 'over' : ''}">
        <div class="card-head"><div><div class="eyebrow">${forecast.isCurrent ? 'At this pace' : 'Month in view'}</div><h2>${forecast.isCurrent ? 'Spending forecast' : 'Month at a glance'}</h2></div><span class="forecast-ico">${icon('chart')}</span></div>
        ${forecastBody}
      </section>` : ''}
    </div>` : ''}

    ${wg.show('spending') || wg.show('bloom') ? `<div class="money-layout ${wg.show('spending') && wg.show('bloom') ? '' : 'solo'}">
      ${wg.show('spending') ? `<section class="card tx-card">
        <div class="card-head"><div><div class="eyebrow">${esc(monthLabel)}</div><h2>Spending</h2></div><div class="tx-head-actions">${activeCategory ? `<button type="button" class="tx-filter-chip" data-action="money-category" data-category="" aria-label="Clear category filter">${icon('close', 'ic-xs')} ${esc(filterMeta.label)}</button>` : ''}<button class="link-btn" data-action="add-expense">${icon('plus', 'ic-xs')} Add expense</button></div></div>
        ${activeCategory ? `<p class="tx-filter-note">${icon('leaf', 'ic-xs')} Showing ${filteredList.length} ${esc(filterMeta.label.toLowerCase())} expense${filteredList.length === 1 ? '' : 's'} · ${esc(fmtMoneyShort(byCat[activeCategory], currency))}</p>` : ''}
        <div class="tx-list">${txHtml}</div>
      </section>` : ''}
      ${wg.show('bloom') ? `<aside class="card breakdown-card">
        <div class="card-head"><div><div class="eyebrow">Where it went</div><h2>Spending bloom</h2></div>${breakdown.length ? `<span class="soft-count">${breakdown.length} categor${breakdown.length === 1 ? 'y' : 'ies'}</span>` : ''}</div>
        ${bloomHtml || `<div class="bd-empty">${icon('leaf', 'ic-md')}<p>Once you log a few expenses, you'll see where the month went — gently.</p></div>`}
        ${breakdown.length ? `<div class="bd-list">${breakdownHtml}</div><div class="bd-total"><span>Total spent</span><strong>${esc(fmtMoney(spent, currency, 2))}</strong></div>` : ''}
      </aside>` : ''}
    </div>` : ''}
    ${wg.allHidden ? widgetEmptyHtml('money') : ''}
  </div>`;
}

/* ============================================================
   NOTES
   ============================================================ */
// Notes can hold a numeric time or an old date-only text like "2026-12-22".
function noteTime(n) {
  const v = n.updatedAt ?? n.createdAt;
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)) return parseDateKey(v).getTime();
  if (typeof v === 'string') { const t = Date.parse(v); if (Number.isFinite(t)) return t; }
  const c = n.createdAt;
  if (typeof c === 'number' && Number.isFinite(c)) return c;
  if (typeof c === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(c)) return parseDateKey(c).getTime();
  return 0;
}
function noteDateKey(n) {
  const v = n.updatedAt ?? n.createdAt;
  if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}/.test(v)) return v.slice(0, 10);
  const t = typeof v === 'number' ? v : Date.parse(v);
  return Number.isFinite(t) ? dateKey(new Date(t)) : todayKey();
}
function noteTilt(n) {
  return (((stableHash(n.id || n.title) % 5) - 2) * 0.5).toFixed(2);
}

export function renderNotes(state, ui) {
  const wg = widgetGate(state.profile, 'notes');
  const notes = [...(state.notes || [])].sort((a, b) => (Number(b.pinned) - Number(a.pinned)) || (noteTime(b) - noteTime(a)));
  const readingNotes = notes.filter((n) => n.bookId);
  const otherNotes = notes.filter((n) => !n.bookId);
  const pinnedNotes = notes.filter((n) => n.pinned);
  const filter = ['all', 'reading', 'pinned'].includes(ui.notesFilter) ? ui.notesFilter : 'all';
  const plural = (n) => `${n} note${n === 1 ? '' : 's'}`;

  const regularCard = (n) => `<article class="note-card ${n.pinned ? 'pinned' : ''}" style="--note:${n.color || '#f4efe7'};--tilt:${noteTilt(n)}deg">
      <div class="note-top"><span class="note-pin ${n.pinned ? 'on' : ''}">${n.pinned ? `${icon('pin', 'ic-xs')} Pinned` : 'Note'}</span><button type="button" class="icon-btn xs" data-action="toggle-pin" data-id="${esc(n.id)}" aria-label="${n.pinned ? 'Unpin note' : 'Pin note'}">${icon('pin', 'ic-xs')}</button></div>
      <button class="note-open" data-action="edit-note" data-id="${esc(n.id)}">
        <h3 class="serif">${esc(n.title || 'Untitled note')}</h3>
        <p>${esc(n.body || 'Nothing written here yet.')}</p>
      </button>
      <div class="note-foot"><span>${esc(fmtDate(noteDateKey(n), { month: 'short', day: 'numeric' }))}</span><span class="note-foot-actions"><button type="button" class="text-btn" data-action="edit-note" data-id="${esc(n.id)}">Open ${icon('arrowRight', 'ic-xs')}</button></span></div>
    </article>`;

  const readingCard = (n) => {
    const linkedBook = n.bookId ? (state.books || []).find((b) => b.id === n.bookId) : null;
    const pageNum = Math.max(1, Math.round(Number(n.bookPage) || 1));
    const canJump = !!(linkedBook && linkedBook.pdf);
    const bookTitle = n.bookTitle || linkedBook?.title || 'Reading note';
    const bookColor = linkedBook?.color || '#5d9284';
    const rawTitle = String(n.title || '').trim();
    const autoTitle = !rawTitle || (rawTitle.toLowerCase().startsWith(bookTitle.toLowerCase()) && /p\.\s*\d+/i.test(rawTitle));
    const customTitle = autoTitle ? '' : rawTitle;
    const author = linkedBook?.author || '';
    return `<article class="note-card reading ${n.pinned ? 'pinned' : ''}" style="--note:${n.color || '#f4efe7'};--book:${bookColor};--tilt:${noteTilt(n)}deg">
      <div class="note-reading-head">
        <span class="reading-kicker">${icon('bookOpen', 'ic-xs')} Reading note</span>
        <span class="note-reading-actions">${n.pinned ? `<span class="note-pin on">${icon('pin', 'ic-xs')} Pinned</span>` : ''}<button type="button" class="icon-btn xs" data-action="toggle-pin" data-id="${esc(n.id)}" aria-label="${n.pinned ? 'Unpin note' : 'Pin note'}">${icon('pin', 'ic-xs')}</button></span>
      </div>
      <button class="note-open reading-open" data-action="edit-note" data-id="${esc(n.id)}">
        <span class="reading-source">
          <span class="reading-cover" aria-hidden="true">${icon('bookOpen', 'ic-sm')}</span>
          <span class="reading-source-text"><strong class="serif">${esc(bookTitle)}</strong><small>${author ? esc(author) : 'Saved while reading'}</small></span>
          ${n.bookPage ? `<span class="reading-page-badge">p. ${esc(n.bookPage)}</span>` : ''}
        </span>
        ${customTitle ? `<h3 class="serif">${esc(customTitle)}</h3>` : ''}
        <p class="reading-body">${esc(n.body || 'Nothing written here yet.')}</p>
      </button>
      <div class="note-foot">
        <span>${esc(fmtDate(noteDateKey(n), { month: 'short', day: 'numeric' }))}</span>
        <span class="note-foot-actions">
          ${canJump ? `<button type="button" class="text-btn reading-jump" data-action="read-book" data-id="${esc(linkedBook.id)}" data-page="${pageNum}" title="Open this page in the reader">${icon('bookOpen', 'ic-xs')} Read p. ${pageNum}</button>` : ''}
          <button type="button" class="text-btn" data-action="edit-note" data-id="${esc(n.id)}">Open ${icon('arrowRight', 'ic-xs')}</button>
        </span>
      </div>
    </article>`;
  };

  const readingSection = (list) => `<section class="notes-section reading-section">
      <div class="notes-section-head">
        <div><span class="eyebrow">${icon('bookOpen', 'ic-xs')} From your books</span><h2 class="serif">Reading notes</h2></div>
        <span class="soft-count">${plural(list.length)} · saved with their page</span>
      </div>
      <div class="notes-reading-grid">${list.map(readingCard).join('')}</div>
    </section>`;
  const otherSection = (list, title = 'Other notes') => `<section class="notes-section">
      <div class="notes-section-head">
        <div><span class="eyebrow">${icon('notes', 'ic-xs')} For keeping track</span><h2 class="serif">${esc(title)}</h2></div>
        <span class="soft-count">${plural(list.length)}</span>
      </div>
      <div class="notes-grid">${list.map(regularCard).join('')}</div>
    </section>`;
  const readingEmpty = `<section class="notes-section reading-section">
      <div class="card notes-reading-empty">
        <span class="notes-empty-ico">${icon('bookOpen', 'ic-md')}</span>
        <div><strong>Your reading notes will live here, in bigger type.</strong><p>Open a book or PDF, tap Note while you read, and it lands here with the page it came from — easy to reread and remember.</p></div>
        <button type="button" class="btn btn-soft btn-sm" data-action="nav" data-view="books">${icon('books', 'ic-sm')} Open books</button>
      </div>
    </section>`;

  const readingTeaser = `<div class="card notes-reading-teaser">
      <span class="notes-teaser-ico">${icon('bookOpen', 'ic-sm')}</span>
      <p><strong>Reading notes will live here, bigger.</strong> Tap <em>Note</em> in a book or PDF to keep one with its page.</p>
      <button type="button" class="btn btn-soft btn-sm" data-action="nav" data-view="books">${icon('books', 'ic-sm')} Open books</button>
    </div>`;

  let body = '';
  if (!notes.length) {
    body = `<div class="card">${emptyState('notes', 'A blank note, if you need one', 'Jot down a gift idea, a quote you liked, or a list of things that made you laugh.', 'Write a note', 'add-note')}</div>`;
  } else if (filter === 'reading') {
    body = readingNotes.length ? readingSection(readingNotes) : readingEmpty;
  } else if (filter === 'pinned') {
    if (!pinnedNotes.length) {
      body = `<div class="card">${emptyState('pin', 'Nothing pinned yet', 'Pin a note and it sits at the top of your list, ready when you come back.', '', '')}</div>`;
    } else {
      const pinReading = pinnedNotes.filter((n) => n.bookId);
      const pinOther = pinnedNotes.filter((n) => !n.bookId);
      body = `${pinReading.length ? readingSection(pinReading) : ''}${pinOther.length ? otherSection(pinOther, 'Pinned notes') : ''}`;
    }
  } else {
    body = `${readingNotes.length ? readingSection(readingNotes) : readingTeaser}${otherNotes.length ? otherSection(otherNotes) : ''}`;
  }

  const filterBtn = (id, label, count, ic) => `<button type="button" class="note-filter ${filter === id ? 'active' : ''}" data-action="notes-filter" data-filter="${id}" aria-pressed="${filter === id}">${icon(ic, 'ic-xs')} <span>${label}</span><em>${count}</em></button>`;
  const boardBody = notes.length ? `<div class="notes-pinboard"><div class="pinboard-label" aria-hidden="true">${icon('pin', 'ic-xs')} Pinboard</div>${body}</div>` : body;

  return `<div class="view-wrap notes-view">
    ${pageHead('For keeping track of things', 'Notes', 'Little lists, ideas and half-formed thoughts. Notes from your books land here too, bigger and saved with their page.',
      `<button class="btn btn-primary btn-sm" data-action="add-note">${icon('plus', 'ic-sm')} New note</button>`, 'notes')}
    ${wg.show('toolbar') && notes.length ? `<div class="notes-toolbar">
      <div class="note-filters" role="group" aria-label="Filter notes">
        ${filterBtn('all', 'All notes', notes.length, 'notes')}
        ${filterBtn('reading', 'Reading notes', readingNotes.length, 'bookOpen')}
        ${filterBtn('pinned', 'Pinned', pinnedNotes.length, 'pin')}
      </div>
      <span class="notes-count">${plural(notes.length)}${readingNotes.length ? ` · ${readingNotes.length} from books` : ''}</span>
    </div>` : ''}
    ${wg.show('board') ? boardBody : ''}
    ${wg.allHidden ? widgetEmptyHtml('notes') : (!notes.length && !wg.show('board') ? (wg.show('toolbar') ? `<div class="card">${emptyState('notes', 'A blank note, if you need one', 'Jot down a gift idea, a quote you liked, or a list of things that made you laugh.', 'Write a note', 'add-note')}</div>` : widgetEmptyHtml('notes')) : '')}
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
  const artId = HERO_ART_IDS.includes(p.heroArt) ? p.heroArt : 'meadow';
  const wg = widgetGate(p, 'settings');
  const widgetPage = ui && typeof ui.widgetSettingsPage === 'string' && Object.prototype.hasOwnProperty.call(VIEW_WIDGETS, ui.widgetSettingsPage) ? ui.widgetSettingsPage : 'today';
  const pageWidgets = VIEW_WIDGETS[widgetPage];
  const shownWidgets = widgetShownCount(p, widgetPage);
  const pageIcons = { today: 'today', insights: 'chart', calendar: 'calendar', todos: 'todo', goals: 'target', habits: 'habits', gym: 'gym', study: 'study', journal: 'journal', books: 'books', music: 'music', money: 'money', notes: 'notes', web: 'globe', settings: 'settings' };
  const widgetTabsHtml = Object.keys(VIEW_WIDGETS).map((id) => {
    const active = id === widgetPage;
    const hiddenCount = VIEW_WIDGETS[id].length - widgetShownCount(p, id);
    return `<button type="button" class="widget-page-chip ${active ? 'active' : ''}" data-action="settings-widget-page" data-view="${id}" aria-pressed="${active}">${icon(pageIcons[id] || 'settings', 'ic-xs')}<span>${esc(VIEW_TITLES[id] || id)}</span>${hiddenCount ? `<em>${hiddenCount} off</em>` : ''}</button>`;
  }).join('');
  const widgetResetBtn = widgetPage === 'today'
    ? `<button type="button" class="btn btn-soft btn-sm" data-action="today-widgets-reset" ${shownWidgets === pageWidgets.length ? 'disabled' : ''} data-view="today">${icon('restart', 'ic-sm')} Show all widgets</button>`
    : `<button type="button" class="btn btn-soft btn-sm" data-action="view-widgets-reset" data-view="${widgetPage}" ${shownWidgets === pageWidgets.length ? 'disabled' : ''}>${icon('restart', 'ic-sm')} Show all widgets</button>`;
  const aiCfg = loadAiConfig();
  const aiInfo = aiStatus(aiCfg);
  const aiProvider = AI_PROVIDERS[aiCfg.provider] || null;
  return `<div class="view-wrap settings-view">
    ${pageHead('Make it feel like your room', 'Settings', 'Your planner, your pace. Choose how Meadow looks, set your weekly rhythms and keep your data safe.', '', 'settings')}
    <div class="settings-grid">
      ${wg.show('profile') ? `<section class="card settings-card">
        <div class="settings-head"><span class="settings-ico">${icon('user')}</span><div><h2>About you</h2><p>A name for the greeting.</p></div></div>
        <form data-form="settings-profile" class="form-grid" autocomplete="off">
          <label class="field span-2"><span>Your name</span><input name="name" type="text" maxlength="30" placeholder="friend" value="${esc(p.name || '')}"></label>
          <button class="btn btn-primary btn-sm" type="submit">Save profile</button>
        </form>
      </section>` : ''}

      ${wg.show('rhythms') ? `<section class="card settings-card">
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
      </section>` : ''}

      ${wg.show('appearance') ? `<section class="card settings-card span-2 appearance-card">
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
      </section>` : ''}

      ${wg.show('illustration') ? `<section class="card settings-card span-2 hero-art-settings" id="settings-hero-art">
        <div class="settings-head"><span class="settings-ico">${icon('image')}</span><div><h2>Today illustration</h2><p>Pick the living art that sits at the top of your Today page. Each one moves, reacts to your pointer and works offline.</p></div></div>
        <div class="hero-art-options" role="group" aria-label="Today illustration">
          ${HERO_ART_OPTIONS.map((o) => `<button type="button" class="hero-art-option ${o.id === artId ? 'active' : ''}" data-action="hero-art-select" data-art="${o.id}" aria-pressed="${o.id === artId}">
            <span class="hero-art-thumb">${heroArtPreviewSvg(o.id)}${o.id === artId ? `<em class="hero-art-check">${icon('check', 'ic-xs')}</em>` : ''}</span>
            <span class="hero-art-option-copy"><strong>${icon(o.icon, 'ic-xs')} ${esc(o.name)}</strong><small>${esc(o.hint)}</small></span>
          </button>`).join('')}
        </div>
        <p class="tiny-note">${icon('sparkle', 'ic-xs')} Your pick is saved to your profile and synced. With reduced motion turned on, the art shows a calm still picture.</p>
      </section>` : ''}

      ${wg.show('widgets') ? `<section class="card settings-card span-2 today-widgets-settings" id="settings-today-widgets">
        <div class="settings-head">
          <span class="settings-ico">${icon('settings')}</span>
          <div><h2>Page widgets</h2><p>Choose what shows on each page of Meadow. Pick a page, hide what you do not use, and bring it back any time. Your choices save and sync.</p></div>
          <span class="soft-count">${shownWidgets} of ${pageWidgets.length} showing on ${esc(VIEW_TITLES[widgetPage] || widgetPage)}</span>
        </div>
        <div class="widget-page-tabs" role="group" aria-label="Choose a page to customize">${widgetTabsHtml}</div>
        <div class="today-widget-list settings-list">${widgetListHtml(p, widgetPage)}</div>
        <div class="today-widget-footer">
          ${widgetResetBtn}
          <span class="tiny-note">${icon('sparkle', 'ic-xs')} ${widgetPage === 'today' ? 'The hero, greeting and quick buttons always stay.' : 'The page header and quick actions always stay.'}</span>
        </div>
      </section>` : ''}

      ${wg.show('ai') ? `<section class="card settings-card span-2 jarvis-ai-settings" id="settings-jarvis-ai">
        <div class="settings-head">
          <span class="settings-ico">${icon('sparkle')}</span>
          <div><h2>Jarvis AI</h2><p>Jarvis sends each request to AI first, then carries it out safely on this device, or answers it — free with no key, or bring your own free key.</p></div>
          <span class="soft-count" data-ai-status>${esc(aiInfo.text)}</span>
        </div>
        <form data-form="jarvis-ai" class="form-grid two jarvis-ai-form" autocomplete="off">
          <label class="field span-2"><span>AI service</span>
            <select name="provider" data-jarvis-ai-provider>
              ${AI_PROVIDER_ORDER.map((id) => `<option value="${id}" ${aiCfg.provider === id ? 'selected' : ''}>${esc(AI_PROVIDERS[id].name)}</option>`).join('')}
              <option value="off" ${aiCfg.provider === 'off' ? 'selected' : ''}>Off — planner commands only</option>
            </select>
          </label>
          <label class="field" data-ai-field="key" ${aiProvider && aiProvider.needsKey ? '' : 'hidden'}><span>API key</span>
            <input name="apiKey" type="password" maxlength="300" autocomplete="off" spellcheck="false" placeholder="${aiProvider && aiProvider.needsKey ? `Paste your free ${esc(aiProvider.short)} key` : 'No key needed'}" value="${esc(aiCfg.apiKey)}">
          </label>
          <label class="field" data-ai-field="model" ${aiProvider && aiProvider.needsKey ? '' : 'hidden'}><span>Model <small>optional</small></span>
            <input name="model" type="text" maxlength="100" autocomplete="off" spellcheck="false" placeholder="${esc(aiProvider && aiProvider.needsKey ? aiProvider.model : '')}" value="${esc(aiProvider && aiProvider.needsKey ? aiCfg.model : '')}">
          </label>
          <p class="ai-provider-note span-2" data-ai-note>${esc(aiProvider ? aiProvider.note : 'AI is off. Basic planner commands run locally; free-form questions get the local reply.')}</p>
          <label class="ai-context-row span-2"><input type="checkbox" name="includePlanner" ${aiCfg.includePlanner ? 'checked' : ''}><span>Send a short planner summary with my question (to-dos, Big 3, events, habits, study, timer, decks, workouts, bills, recent spending, goals, books, note titles and settings)</span></label>
          <div class="data-actions span-2 jarvis-ai-actions">
            <button class="btn btn-primary btn-sm" type="submit">${icon('check', 'ic-sm')} Save AI settings</button>
            <button class="btn btn-soft btn-sm" type="button" data-action="jarvis-ai-test">${icon('send', 'ic-sm')} Test AI</button>
            <a class="btn btn-ghost btn-sm" data-ai-key-link href="${esc(aiProvider && aiProvider.keyUrl ? aiProvider.keyUrl : '#')}" target="_blank" rel="noopener noreferrer" ${aiProvider && aiProvider.keyUrl ? '' : 'hidden'}>${icon('link', 'ic-sm')} <span data-ai-key-link-label>${aiProvider && aiProvider.keyUrl ? `Get a free ${esc(aiProvider.short)} key` : ''}</span></a>
          </div>
        </form>
        <p class="tiny-note jarvis-ai-privacy">${icon('lock', 'ic-xs')} Your key stays in this browser only — it is never synced or included in backups (switching to Free AI or Off forgets a saved key). With AI on, every request you send to Jarvis (including planner commands), your recent chat turns and (when the box above is ticked) the planner summary go to the AI service; Free AI (no key) tries free public services in turn — Kilo Gateway first, then ApiAiFree, OVHcloud and Pollinations as backups — so more than one may receive the prompt when one is busy. Undo, repeat, voice and volume controls, help and basic fallback commands stay local. The planner summary never includes note bodies, journal text or API keys. Keep private planner details for your own key.</p>
      </section>` : ''}

      ${wg.show('install') ? `<section class="card settings-card span-2 install-card" id="settings-install">
        <div class="settings-head"><span class="settings-ico">${icon('download')}</span><div><h2>Take Meadow with you</h2><p>Install the app for a full-screen window, a home-screen icon and offline access to your planner.</p></div></div>
        <div class="install-row">
          <div class="install-copy">
            <strong>${ui.installStandalone ? 'You are using the installed app.' : ui.installReady ? 'Meadow is ready to install.' : 'Install on your phone or computer.'}</strong>
            <span>${ui.installStandalone ? 'Everything you need is already in its own calm window.' : ui.installReady ? 'One tap and Meadow sits on your home screen or dock. It works offline too.' : 'On iPhone or iPad: tap Share, then Add to Home Screen. On a computer: look for the install icon in the address bar, or open the browser menu and choose Install.'}</span>
          </div>
          ${ui.installStandalone ? `<span class="install-done">${icon('check', 'ic-sm')} Installed</span>` : `<button class="btn btn-primary btn-sm" data-action="install-app">${icon('download', 'ic-sm')} Install Meadow</button>`}
        </div>
        <p class="tiny-note">${icon('lock', 'ic-xs')} Your planner still lives in this browser. PDF books stay on this device. Sync is optional.</p>
      </section>` : ''}

      ${wg.show('sync') ? syncCardHtml(ui) : ''}

      ${wg.show('data') ? `<section class="card settings-card span-2 data-card">
        <div class="settings-head"><span class="settings-ico">${icon('lock')}</span><div><h2>Your data</h2><p>Saved in this browser on this device. Export a backup any time, or turn on sync above to share it with your other devices.</p></div></div>
        <div class="data-actions">
          <button class="btn btn-soft btn-sm" data-action="export-data">${icon('download', 'ic-sm')} Export everything</button>
          <button class="btn btn-soft btn-sm" data-action="export-calendar">${icon('calendar', 'ic-sm')} Export calendar (.ics)</button>
          <input type="file" id="ics-file-input" accept=".ics,text/calendar,application/octet-stream" hidden>
          <button class="btn btn-soft btn-sm" data-action="import-calendar">${icon('upload', 'ic-sm')} Import calendar (.ics)</button>
          <input type="file" id="backup-file-input" accept="application/json,.json" hidden>
          <button class="btn btn-soft btn-sm" data-action="import-data">${icon('upload', 'ic-sm')} Import a backup</button>
          <button class="btn btn-ghost btn-sm" data-action="restore-sample">${icon('reset', 'ic-sm')} Restore sample week</button>
          <button class="btn btn-ghost btn-sm danger-text" data-action="start-fresh">${icon('leaf', 'ic-sm')} Start fresh</button>
        </div>
        <div class="settings-help">
          <div><strong>${icon('search', 'ic-xs')} Search & shortcuts</strong><p>Use the Search button in the top bar, or press Ctrl+K (Cmd+K on Mac) or / to search everything at once. Press Enter to open the first match, or add what you typed as a new to-do or event straight from the search box.</p></div>
          <div><strong>${icon('calendar', 'ic-xs')} Calendar files</strong><p>Export calendar (.ics) saves your events as a file for Apple Calendar, Google Calendar or Outlook. Import calendar (.ics) brings events from another calendar into Meadow. Importing is a one-time copy; later changes in the other app do not sync back, and recurring events are added once.</p></div>
          <div><strong>${icon('chart', 'ic-xs')} Insights &amp; week card</strong><p>The Insights page shows your week in habits, focus, movement, mood, reading and money. Share week card makes a PNG image and a text summary you can post or send. Nothing leaves your device until you share it.</p></div>
          <div><strong>${icon('sparkle', 'ic-xs')} Daily score &amp; living art</strong><p>Today shows a productivity score out of 100 built from focus, movement, habits, to-dos, reading and reflection. Tap a day in the week strip to look back, or tap the ring for a cheer. Choose your Today illustration in Today illustration and switch it any time. The animation fills the hero with your greeting on top; the name and Switch button sit in the top-right corner.</p></div>
          <div><strong>${icon('settings', 'ic-xs')} Page widgets</strong><p>Every page has a Widgets button in its header. On Today, Customize in the hero opens the same picker. In Settings → Page widgets you can pick any page, hide the blocks you do not need, and bring them back with Show all widgets. On Today that includes Big 3, productivity score, schedule, rituals, garden, gym, focus, to-dos and mood; other pages hide and show their own cards the same way.</p></div>
          <div><strong>${icon('globe', 'ic-xs')} Web page</strong><p>Web keeps the sites you open for school and study in one calm place. Add a site with its name and address, pick a category and colour, and open it from its card in a new tab. Many sites, like Schoology, block being shown inside another page, so links always open in a new tab. Ask Jarvis: “open Schoology”, “add website Notion at notion.so” or “list my websites”.</p></div>
          <div><strong>${icon('receipt', 'ic-xs')} Bills &amp; forecast</strong><p>Money → Bills &amp; subscriptions keeps rent and monthly subscriptions in one list. Tick each bill off when it is paid. The spending forecast estimates your month-end total from your pace so far.</p></div>
          <div><strong>${icon('gym', 'ic-xs')} Uploading workouts</strong><p>Gym → Upload workouts accepts CSV exports from Hevy or Strong, a spreadsheet CSV with columns like Date, Workout Name, Exercise Name, Set Order, Weight, Reps, plus JSON or plain text such as “Bench Press 3x8 60kg”.</p></div>
          <div><strong>${icon('sparkle', 'ic-xs')} Quick capture</strong><p>Type things the way you would say them: “study bio tomorrow at 4pm #study !high” sets the date, time, category and priority for you.</p></div>
          <div><strong>${icon('mic', 'ic-xs')} Jarvis assistant</strong><p>Tap the glowing logo in the corner to talk straight away — it listens and does what you say without opening the chat. Tap “Jarvis” to open the chat and type. Add, change, log and delete to-dos, events, habits, study, workouts, expenses, notes, goals, books, flashcards, journal pages and settings. Ask “what’s on today?” or say “help” to see everything, and “undo” to reverse the last thing Jarvis did. With Jarvis AI on, just ask any question, ask in your own words for something to be done, or start with “ask ai”.</p></div>
          <div><strong>${icon('sparkle', 'ic-xs')} Jarvis AI</strong><p>Jarvis can answer any question and carry out requests in your own words with a real AI — for example “could you pull up the book Plant Bio for me?” or “add bill Rent $900 due day 1 and mark it paid”. It can manage every planner area (to-dos, Big 3, repeats, events, habits, wellness, journal, study, timer, flashcards, gym, expenses, budgets, bills, notes, goals, books, websites, widgets, theme and settings) and can run up to five commands at once. The AI picks Jarvis commands and the app runs them safely here, so you can say “undo” if needed. Global resets, imports, sync and AI settings stay manual. In Jarvis AI, keep Free AI (no key) for instant use (it tries several free services in turn, so it answers far more often than once a minute), or pick Google Gemini, Groq or OpenRouter and paste a free API key. Ask a question like “why is the sky blue?” or start with “ask ai …”. With AI on, every request goes to AI first, then the chosen command runs safely on this device; undo, repeat, voice controls, help and basic fallback commands stay local. Turn AI off any time to use local planner commands only. Your key stays in this browser and is never synced or included in backups; the planner summary is sent only when its box is ticked.</p></div>
          <div><strong>${icon('flame', 'ic-xs')} XP & soft streaks</strong><p>Tasks, habits, workouts, focus sessions, journal pages and reading all earn XP. Every 7 active days saves a day off to cover a missed day, up to 5.</p></div>
          <div><strong>${icon('bookOpen', 'ic-xs')} Reading PDFs</strong><p>Books → Upload PDF adds a book and opens it in the reader, with a timer, page slider and zoom. Large PDFs are kept in this browser’s own storage, stay on this device, and are not included in exported backups. Pages you turn in the reader count toward your reading progress.</p></div>
        </div>
      </section>` : ''}
      ${wg.allHidden ? widgetEmptyHtml('settings') : ''}
    </div>
  </div>`;
}
