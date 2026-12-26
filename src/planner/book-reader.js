// Meadow Planner — in-app PDF book reader.
// Uploads are inspected with PDF.js (bundled in assets/pdfjs). Pages are
// rendered lazily in a continuous scroll, like a normal PDF viewer, so large
// books stay light on memory while you scroll, pan and zoom.
import { icon, esc, clamp } from './core.js';
import { getBookPdf } from './book-storage.js';

const ZOOM_MIN = 0.5;
const ZOOM_MAX = 5;
const ZOOM_STEP = 1.25;
const TIMER_PRESETS = [10, 15, 25, 45, 60];
const DEFAULT_TIMER_MIN = 25;
const MAX_CANVAS_PIXELS = 20_000_000;
// A reading spot in the gap after a page can pass 1 by the gap/page-height ratio.
const FRAC_MAX = 1.25;

let active = null;
let notePanelMemory = null;
let noteDraftMemory = null;

let pdfjsPromise = null;
function loadPdfJs() {
  if (!pdfjsPromise) {
    pdfjsPromise = import('../../assets/pdfjs/pdf.min.mjs').then((lib) => {
      const base = new URL('../../assets/pdfjs/', import.meta.url).href;
      lib.GlobalWorkerOptions.workerSrc = `${base}pdf.worker.min.mjs`;
      return { lib, base };
    }).catch((err) => {
      pdfjsPromise = null;
      throw err;
    });
  }
  return pdfjsPromise;
}

export function isPdfFile(file) {
  if (!file) return false;
  const name = String(file.name || '').toLowerCase();
  return file.type === 'application/pdf' || name.endsWith('.pdf');
}

export function pdfErrorMessage(err) {
  const name = err?.name || '';
  if (name === 'PasswordException') return 'This PDF is password protected. Remove the password and try again.';
  if (name === 'InvalidPDFException' || name === 'NotAPdfError' || name === 'FormatError') return 'That file could not be read as a PDF.';
  if (name === 'QuotaExceededError') return 'There is not enough browser storage for this PDF. Try a smaller file or free some space.';
  if (name === 'UnknownError' && /quota/i.test(String(err?.message || ''))) return 'There is not enough browser storage for this PDF. Try a smaller file or free some space.';
  return 'This PDF could not be opened. The file may be damaged or incomplete.';
}

function cleanMetaText(value, max = 100) {
  let s = String(value || '').replace(/\s+/g, ' ').trim();
  if (!s) return '';
  if (/^(untitled|unknown|document\d*|microsoft word|book\d*|title)$/i.test(s)) return '';
  if (s.length > max) s = s.slice(0, max).trim();
  return s;
}

export function titleFromPdfFile(file) {
  const raw = String(file?.name || 'My book').replace(/\.pdf$/i, '').replace(/[_]+/g, ' ').replace(/\s+/g, ' ').trim();
  return (raw || 'My book').slice(0, 100);
}

async function checkPdfHeader(file) {
  let head = '';
  try { head = await file.slice(0, 1024).text(); } catch { head = ''; }
  if (!head.includes('%PDF-')) {
    const err = new Error('This file does not look like a PDF.');
    err.name = 'NotAPdfError';
    throw err;
  }
}

/** Read page count and title/author from a PDF file before adding it to the shelf. */
export async function inspectPdf(file) {
  if (!file) throw new Error('No file.');
  await checkPdfHeader(file);
  const { lib, base } = await loadPdfJs();
  const url = URL.createObjectURL(file);
  let task = null;
  try {
    task = lib.getDocument({
      url,
      cMapUrl: `${base}cmaps/`,
      cMapPacked: true,
      standardFontDataUrl: `${base}standard_fonts/`,
      isEvalSupported: false
    });
    const doc = await task.promise;
    const numPages = Math.max(1, Number(doc.numPages) || 0);
    let info = {};
    try { info = (await doc.getMetadata())?.info || {}; } catch { info = {}; }
    return {
      numPages,
      title: cleanMetaText(info.Title, 100),
      author: cleanMetaText(info.Author, 80)
    };
  } finally {
    try { if (task) await task.destroy(); } catch { /* ignore */ }
    URL.revokeObjectURL(url);
  }
}

function formatTimer(totalSec) {
  const s = Math.max(0, Math.floor(Number(totalSec) || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
  return `${m}:${String(sec).padStart(2, '0')}`;
}

/** Open the full-screen reader for a book. `book` needs id, title, author, currentPage, totalPages. */
export function openBookReader(book, hooks = {}) {
  if (active) return;
  const rootEl = document.getElementById('reader-root');
  if (!rootEl) return;
  const previousFocus = document.activeElement;
  const savedPos = book && book.readingPos && typeof book.readingPos === 'object' ? book.readingPos : null;
  const initialZoom = Math.round(clamp(Number(savedPos?.zoom) || 1, ZOOM_MIN, ZOOM_MAX) * 1000) / 1000;

  const overlay = document.createElement('div');
  overlay.className = 'reader-overlay';
  overlay.tabIndex = -1;
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');
  overlay.setAttribute('aria-label', `Reading ${book.title || 'your book'}`);
  const initialTimer = hooks.timer?.get?.() || { running: false, remainingSec: DEFAULT_TIMER_MIN * 60, minutes: DEFAULT_TIMER_MIN };
  const initialTimerText = formatTimer(initialTimer.countUp ? initialTimer.elapsedSec : initialTimer.remainingSec);
  overlay.innerHTML = `
    <header class="reader-top">
      <button type="button" class="reader-close" data-reader="close" aria-label="Close reader and return to books" title="Back to books (Esc)">${icon('chevronLeft', 'ic-sm')}<span>Books</span></button>
      <div class="reader-title"><strong>${esc(book.title || 'Untitled')}</strong>${book.author ? `<span>${esc(book.author)}</span>` : ''}</div>
      <div class="reader-top-actions">
        <button type="button" class="reader-notes-btn" data-reader="notes-toggle" aria-label="Take a note" aria-expanded="false" title="Take a note">${icon('notes', 'ic-sm')}<span class="reader-notes-label">Note</span></button>
        <div class="reader-timer" aria-label="Study timer">
          <button type="button" class="reader-timer-btn ${initialTimer.running ? 'is-running' : ''}" data-reader="timer-toggle" aria-label="${initialTimer.running ? 'Pause study timer' : 'Start study timer'}" title="Start or pause your Study timer">${icon(initialTimer.running ? 'pause' : 'play', 'ic-sm')}</button>
          <button type="button" class="reader-timer-time ${initialTimer.running ? 'is-running' : ''}" data-reader="timer-menu" aria-haspopup="true" aria-expanded="false" title="Study timer">${initialTimerText}</button>
          <div class="reader-timer-pop" role="menu" hidden>
            <div class="rtp-label">Study timer length</div>
            <div class="rtp-grid">
              ${TIMER_PRESETS.map((m) => `<button type="button" role="menuitem" data-reader="timer-preset" data-min="${m}">${m} min</button>`).join('')}
            </div>
            <form class="rtp-custom" data-reader-form="timer-custom">
              <label class="rtp-label" for="reader-timer-custom">Any time (1–600 min)</label>
              <div class="rtp-custom-row">
                <input id="reader-timer-custom" name="minutes" type="number" min="1" max="600" step="1" inputmode="numeric" required aria-label="Custom timer minutes">
                <button type="submit">Set</button>
              </div>
            </form>
            <button type="button" role="menuitem" data-reader="timer-countup">Count up</button>
            <button type="button" role="menuitem" data-reader="timer-finish" hidden>Finish &amp; log</button>
            <button type="button" role="menuitem" data-reader="timer-reset">Restart timer</button>
          </div>
        </div>
      </div>
    </header>
    <main class="reader-stage" id="reader-stage" aria-label="Book pages">
      <div class="reader-scroll" id="reader-scroll">
        <div class="reader-pages" id="reader-pages"></div>
      </div>
      <div class="reader-loading" id="reader-loading">
        <span class="reader-spinner" aria-hidden="true"></span>
        <span id="reader-loading-text">Opening your book…</span>
      </div>
      <div class="reader-error" id="reader-error" hidden></div>
      <button type="button" class="reader-side prev" data-reader="prev" aria-label="Previous page" title="Previous page (←)">${icon('chevronLeft')}</button>
      <button type="button" class="reader-side next" data-reader="next" aria-label="Next page" title="Next page (→)">${icon('chevronRight')}</button>
    </main>
    <footer class="reader-bottom">
      <div class="reader-progress" aria-hidden="true"><span id="reader-progress-bar"></span></div>
      <div class="reader-zoom" role="group" aria-label="Zoom">
        <button type="button" data-reader="zoom-out" aria-label="Zoom out" title="Zoom out (−)">${icon('minus', 'ic-xs')}</button>
        <button type="button" class="reader-zoom-label" data-reader="zoom-reset" title="Fit page width">Fit</button>
        <button type="button" data-reader="zoom-in" aria-label="Zoom in" title="Zoom in (+)">${icon('plus', 'ic-xs')}</button>
      </div>
      <input type="range" id="reader-slider" class="reader-slider" min="1" max="1" value="1" step="1" aria-label="Page slider" disabled>
      <div class="reader-pager">
        <button type="button" class="reader-pager-btn" data-reader="prev" aria-label="Previous page">${icon('chevronLeft', 'ic-xs')}</button>
        <label class="reader-page-label">
          <input id="reader-page-input" type="number" min="1" max="1" value="1" inputmode="numeric" aria-label="Page number" disabled>
          <span>/ <b id="reader-total">–</b></span>
        </label>
        <button type="button" class="reader-pager-btn" data-reader="next" aria-label="Next page">${icon('chevronRight', 'ic-xs')}</button>
      </div>
    </footer>
    <aside class="reader-notes-panel" id="reader-notes-panel" aria-label="Reading note" hidden>
      <div class="rnp-head" id="rnp-drag" title="Drag to move">
        <div><strong>Note</strong><span id="rnp-sub">${esc(book.title || 'This book')} · drag to move</span></div>
        <button type="button" class="rnp-close" data-reader="notes-close" aria-label="Close note">${icon('close', 'ic-sm')}</button>
      </div>
      <div class="rnp-compose">
        <div class="rnp-compose-top">
          <label class="rnp-label" for="reader-note-input" id="rnp-compose-label">Page 1</label>
          <span class="rnp-hint" id="rnp-page-hint">Saves to Notes</span>
        </div>
        <textarea id="reader-note-input" class="rnp-input" rows="4" maxlength="4000" placeholder="Write what struck you — names, ideas, a line to remember…"></textarea>
        <div class="rnp-foot">
          <div class="rnp-status" id="rnp-status" role="status" aria-live="polite">Ready on page 1.</div>
          <button type="button" class="rnp-save" id="rnp-save" data-reader="note-save" disabled>Save note</button>
        </div>
      </div>
    </aside>`;
  rootEl.innerHTML = '';
  rootEl.appendChild(overlay);
  document.body.classList.add('reader-open');

  const els = {
    stage: overlay.querySelector('#reader-stage'),
    scroll: overlay.querySelector('#reader-scroll'),
    pages: overlay.querySelector('#reader-pages'),
    loading: overlay.querySelector('#reader-loading'),
    loadingText: overlay.querySelector('#reader-loading-text'),
    error: overlay.querySelector('#reader-error'),
    slider: overlay.querySelector('#reader-slider'),
    pageInput: overlay.querySelector('#reader-page-input'),
    total: overlay.querySelector('#reader-total'),
    progressBar: overlay.querySelector('#reader-progress-bar'),
    timerToggle: overlay.querySelector('[data-reader="timer-toggle"]'),
    timerTime: overlay.querySelector('.reader-timer-time'),
    timerPop: overlay.querySelector('.reader-timer-pop'),
    timerCustom: overlay.querySelector('#reader-timer-custom'),
    timerCountUp: overlay.querySelector('[data-reader="timer-countup"]'),
    timerFinish: overlay.querySelector('[data-reader="timer-finish"]'),
    zoomLabel: overlay.querySelector('.reader-zoom-label'),
    notesBtn: overlay.querySelector('[data-reader="notes-toggle"]'),
    notesPanel: overlay.querySelector('#reader-notes-panel'),
    noteDrag: overlay.querySelector('#rnp-drag'),
    noteInput: overlay.querySelector('#reader-note-input'),
    noteLabel: overlay.querySelector('#rnp-compose-label'),
    noteHint: overlay.querySelector('#rnp-page-hint'),
    noteStatus: overlay.querySelector('#rnp-status'),
    noteSave: overlay.querySelector('#rnp-save')
  };

  const state = {
    closed: false,
    doc: null,
    loadingTask: null,
    objectUrl: null,
    total: 0,
    page: 1,
    startPage: 1,
    startFrac: 0,
    startXfrac: 0,
    restorePending: true,
    furthest: 0,
    zoom: initialZoom,
    baseW: 600,
    baseH: 800,
    pageStates: new Map(),
    observer: null,
    firstRendered: false,
    error: null,
    scrollRaf: 0,
    visibleTimer: null,
    relayoutTimer: null,
    posTimer: null,
    lastPos: null,
    programmaticScrollUntil: 0,
    lastZoomAt: 0,
    notesOpen: false,
    notePanelPos: notePanelMemory ? { ...notePanelMemory } : null,
    noteDrag: null,
    noteDraft: { page: 1, text: '' }
  };

  const cleanups = [];

  /* ---------------- Study timer (shared) ---------------- */
  function timerSnapshot() {
    return hooks.timer?.get?.() || { running: false, remainingSec: DEFAULT_TIMER_MIN * 60, minutes: DEFAULT_TIMER_MIN };
  }

  function updateTimerUi() {
    if (state.closed) return;
    const snap = timerSnapshot();
    const running = !!snap.running;
    const countUp = !!snap.countUp;
    els.timerToggle.innerHTML = icon(running ? 'pause' : 'play', 'ic-sm');
    els.timerToggle.setAttribute('aria-label', running ? 'Pause study timer' : 'Start study timer');
    els.timerToggle.classList.toggle('is-running', running);
    els.timerTime.textContent = formatTimer(countUp ? snap.elapsedSec : snap.remainingSec);
    els.timerTime.classList.toggle('is-running', running);
    els.timerTime.classList.toggle('is-counting-up', countUp);
    const minutes = Math.max(1, Number(snap.minutes) || 0);
    overlay.querySelectorAll('[data-reader="timer-preset"]').forEach((b) => {
      b.classList.toggle('active', !countUp && Number(b.dataset.min) === minutes);
    });
    if (els.timerCountUp) {
      els.timerCountUp.classList.toggle('active', countUp);
      els.timerCountUp.textContent = countUp ? 'Counting up' : 'Count up';
    }
    if (els.timerFinish) els.timerFinish.hidden = !countUp;
  }

  function closeTimerMenu() {
    if (!els.timerPop) return;
    els.timerPop.hidden = true;
    els.timerTime.setAttribute('aria-expanded', 'false');
  }
  function openTimerMenu() {
    if (!els.timerPop) return;
    const willOpen = els.timerPop.hidden;
    els.timerPop.hidden = !willOpen;
    els.timerTime.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
    if (willOpen) {
      const snap = timerSnapshot();
      if (els.timerCustom) els.timerCustom.value = String(Math.max(1, Number(snap.minutes) || DEFAULT_TIMER_MIN));
      updateTimerUi();
    }
  }
  function setTimerMinutes(value) {
    const minutes = Math.round(Number(value) || 0);
    if (!Number.isFinite(minutes) || minutes < 1 || minutes > 600) return;
    hooks.timer?.setMinutes?.(minutes);
    closeTimerMenu();
    updateTimerUi();
  }

  /* ---------------- Reading note composer (saved by hand, linked to pages) ---------------- */
  const notesApi = hooks.notes || {};

  function currentPageNum() {
    return clamp(Math.round(Number(state.page) || 1), 1, Math.max(1, state.total || 1));
  }
  function clampPage(p) {
    return clamp(Math.round(Number(p) || 1), 1, Math.max(1, state.total || 1));
  }
  function setNoteStatus(text, saved = false) {
    if (!els.noteStatus) return;
    els.noteStatus.textContent = text;
    els.noteStatus.classList.toggle('is-saved', saved);
  }
  function updateComposeUi() {
    const draft = state.noteDraft;
    const page = clampPage(draft.page);
    const cur = currentPageNum();
    const hasText = !!String(draft.text || '').trim();
    if (els.noteLabel) els.noteLabel.textContent = `Page ${page}`;
    if (els.noteHint) els.noteHint.textContent = hasText && page !== cur ? `You are on page ${cur}` : 'Saves to Notes';
    if (els.noteSave) els.noteSave.disabled = !hasText;
  }

  function saveNote() {
    const draft = state.noteDraft;
    const text = String(draft.text || '').trim();
    if (!text) {
      setNoteStatus('Write a few words first.');
      try { els.noteInput?.focus({ preventScroll: true }); } catch { /* ignore */ }
      return;
    }
    if (typeof notesApi.save !== 'function') {
      setNoteStatus('Notes are not available right now.');
      return;
    }
    const page = clampPage(draft.page);
    try {
      notesApi.save({ id: null, page, text });
    } catch (err) {
      console.warn('Could not save reading note:', err);
      setNoteStatus('Could not save this note. Try again.');
      return;
    }
    noteDraftMemory = null;
    state.noteDraft = { page: currentPageNum(), text: '' };
    if (els.noteInput) els.noteInput.value = '';
    setNoteStatus(`Saved to Notes · page ${page}`, true);
    updateComposeUi();
    hooks.notify?.(`Note saved to Notes · page ${page}`, 'notes');
    try { els.noteInput?.focus({ preventScroll: true }); } catch { /* ignore */ }
  }

  function notesPageChanged(page) {
    const draft = state.noteDraft;
    if (!String(draft.text || '').trim()) draft.page = clampPage(page);
    updateComposeUi();
  }

  /* ---------------- Draggable note panel ---------------- */
  function clampPanelPos(left, top) {
    const ow = overlay.clientWidth || window.innerWidth;
    const oh = overlay.clientHeight || window.innerHeight;
    const pw = els.notesPanel?.offsetWidth || 340;
    const ph = els.notesPanel?.offsetHeight || 240;
    const margin = 8;
    const maxLeft = Math.max(margin, ow - pw - margin);
    const maxTop = Math.max(margin, oh - ph - margin);
    return {
      left: clamp(Number(left) || 0, margin, maxLeft),
      top: clamp(Number(top) || 0, margin, maxTop)
    };
  }
  function placeNotePanel(pos) {
    if (!els.notesPanel) return;
    const p = clampPanelPos(pos?.left, pos?.top);
    state.notePanelPos = p;
    els.notesPanel.style.left = `${p.left}px`;
    els.notesPanel.style.top = `${p.top}px`;
  }
  function defaultPanelPos() {
    const ow = overlay.clientWidth || window.innerWidth;
    const oh = overlay.clientHeight || window.innerHeight;
    const pw = els.notesPanel?.offsetWidth || 340;
    return { left: Math.max(8, ow - pw - 18), top: clamp(78, 8, Math.max(8, oh - 60)) };
  }
  function resetPanelPosition() {
    if (state.notesOpen) placeNotePanel(state.notePanelPos || defaultPanelPos());
  }

  function openNotesPanel() {
    if (!els.notesPanel || state.closed) return;
    closeTimerMenu();
    state.notesOpen = true;
    els.notesPanel.hidden = false;
    els.notesBtn?.setAttribute('aria-expanded', 'true');
    els.notesBtn?.classList.add('is-open');
    if (!String(state.noteDraft.text || '').trim()) state.noteDraft.page = currentPageNum();
    placeNotePanel(state.notePanelPos || defaultPanelPos());
    updateComposeUi();
    setTimeout(() => { if (!state.closed && state.notesOpen) { try { els.noteInput?.focus({ preventScroll: true }); } catch { /* ignore */ } } }, 60);
  }

  function closeNotesPanel() {
    if (!state.notesOpen) return;
    state.notesOpen = false;
    if (els.notesPanel) els.notesPanel.hidden = true;
    els.notesBtn?.setAttribute('aria-expanded', 'false');
    els.notesBtn?.classList.remove('is-open');
    const text = String(state.noteDraft.text || '').trim();
    if (text) noteDraftMemory = { bookId: book.id, page: clampPage(state.noteDraft.page), text: state.noteDraft.text };
  }

  function bindNoteDrag() {
    const handle = els.noteDrag;
    if (!handle || !els.notesPanel) return;
    handle.addEventListener('pointerdown', (e) => {
      if (e.target.closest('.rnp-close')) return;
      if (Number.isFinite(e.button) && e.button !== 0) return;
      const rect = els.notesPanel.getBoundingClientRect();
      state.noteDrag = { id: e.pointerId, dx: e.clientX - rect.left, dy: e.clientY - rect.top };
      try { handle.setPointerCapture(e.pointerId); } catch { /* ignore */ }
      els.notesPanel.classList.add('is-dragging');
      e.preventDefault();
    });
    handle.addEventListener('pointermove', (e) => {
      if (!state.noteDrag || state.noteDrag.id !== e.pointerId) return;
      const ov = overlay.getBoundingClientRect();
      placeNotePanel({ left: e.clientX - ov.left - state.noteDrag.dx, top: e.clientY - ov.top - state.noteDrag.dy });
    });
    const endDrag = (e) => {
      if (!state.noteDrag || state.noteDrag.id !== e.pointerId) return;
      state.noteDrag = null;
      els.notesPanel.classList.remove('is-dragging');
      try { handle.releasePointerCapture(e.pointerId); } catch { /* ignore */ }
      if (state.notePanelPos) notePanelMemory = { ...state.notePanelPos };
    };
    handle.addEventListener('pointerup', endDrag);
    handle.addEventListener('pointercancel', endDrag);
  }

  /* ---------------- Zoom + continuous page layout ---------------- */
  function scrollPadding() {
    const cs = getComputedStyle(els.scroll);
    return {
      left: parseFloat(cs.paddingLeft) || 0,
      right: parseFloat(cs.paddingRight) || 0,
      top: parseFloat(cs.paddingTop) || 0,
      bottom: parseFloat(cs.paddingBottom) || 0
    };
  }
  function fitWidth() {
    const pad = scrollPadding();
    return Math.max(160, els.scroll.clientWidth - pad.left - pad.right);
  }
  function applyPageSize(ps) {
    const avail = fitWidth();
    ps.cssW = Math.max(1, Math.round(avail * state.zoom));
    ps.cssH = Math.max(1, Math.round(ps.cssW * (ps.baseH / ps.baseW)));
    ps.el.style.width = `${ps.cssW}px`;
    ps.el.style.height = `${ps.cssH}px`;
    if (ps.canvas) {
      ps.canvas.style.width = `${ps.cssW}px`;
      ps.canvas.style.height = `${ps.cssH}px`;
    }
  }
  function refreshTops() {
    const scrollRect = els.scroll.getBoundingClientRect();
    const origin = scrollRect.top - els.scroll.scrollTop;
    for (const ps of state.pageStates.values()) {
      const r = ps.el.getBoundingClientRect();
      ps.contentTop = r.top - origin;
      ps.contentBottom = ps.contentTop + r.height;
    }
  }
  function layoutAll() {
    for (const ps of state.pageStates.values()) applyPageSize(ps);
    refreshTops();
  }
  function updateZoomUi() {
    els.zoomLabel.textContent = Math.abs(state.zoom - 1) < 0.005 ? 'Fit' : `${Math.round(state.zoom * 100)}%`;
  }
  function invalidateRenderedPages() {
    for (const ps of state.pageStates.values()) {
      if (ps.task) { try { ps.task.cancel(); } catch { /* ignore */ } ps.task = null; }
      ps.token = (ps.token || 0) + 1;
      ps.rendering = false;
      if (ps.rendered) ps.rendered = false;
    }
  }
  function applyZoom(nextZoom, anchor = null, opts = {}) {
    const target = clamp(Number(nextZoom) || 1, ZOOM_MIN, ZOOM_MAX);
    const newZoom = Math.round(target * 1000) / 1000;
    if (Math.abs(newZoom - state.zoom) < 0.001) { updateZoomUi(); return; }
    if (!state.doc) { state.zoom = newZoom; updateZoomUi(); return; }
    state.restorePending = false;
    const scrollRect = els.scroll.getBoundingClientRect();
    const ratio = newZoom / state.zoom;
    // Button zoom keeps the page you are on and your place inside it.
    const keepPage = opts.keepPage ? clamp(Math.round(Number(opts.keepPage)) || 1, 1, Math.max(1, state.total || 1)) : 0;
    let frac = 0;
    if (keepPage) {
      const ps = state.pageStates.get(keepPage);
      const pad = scrollPadding();
      if (ps && ps.cssH > 0) {
        frac = (els.scroll.scrollTop + els.scroll.clientHeight / 2 - (ps.contentTop - pad.top)) / ps.cssH;
      }
      if (!Number.isFinite(frac)) frac = 0;
      frac = clamp(frac, 0, 1);
    }
    invalidateRenderedPages();
    if (keepPage) {
      state.zoom = newZoom;
      layoutAll();
      const ps = state.pageStates.get(keepPage);
      const pad = scrollPadding();
      const maxTop = Math.max(0, els.scroll.scrollHeight - els.scroll.clientHeight);
      if (ps) {
        const desired = (ps.contentTop - pad.top) + frac * ps.cssH - els.scroll.clientHeight / 2;
        els.scroll.scrollLeft = Math.max(0, (els.scroll.scrollWidth - els.scroll.clientWidth) / 2);
        els.scroll.scrollTop = clamp(desired, 0, maxTop);
      }
    } else {
      const hasAnchor = anchor && Number.isFinite(anchor.clientX) && Number.isFinite(anchor.clientY);
      const ax = hasAnchor ? anchor.clientX : scrollRect.left + scrollRect.width / 2;
      const ay = hasAnchor ? anchor.clientY : scrollRect.top + scrollRect.height / 2;
      const pagesRectBefore = els.pages.getBoundingClientRect();
      const cx = ax - pagesRectBefore.left;
      const cy = ay - pagesRectBefore.top;
      state.zoom = newZoom;
      layoutAll();
      const pagesRectAfter = els.pages.getBoundingClientRect();
      const dx = pagesRectAfter.left - (ax - cx * ratio);
      const dy = pagesRectAfter.top - (ay - cy * ratio);
      els.scroll.scrollLeft += dx;
      els.scroll.scrollTop += dy;
    }
    state.lastZoomAt = Date.now();
    // Keep the page you were on while it is still on screen, so zooming never skips pages.
    const pageBefore = keepPage || currentPageNum();
    const psBefore = state.pageStates.get(pageBefore);
    if (psBefore) {
      const r = psBefore.el.getBoundingClientRect();
      const sr = els.scroll.getBoundingClientRect();
      if (r.bottom > sr.top + 1 && r.top < sr.bottom - 1) {
        state.page = pageBefore;
        state.programmaticScrollUntil = Date.now() + 160;
        updatePageUi();
        notesPageChanged(pageBefore);
      }
    }
    updateZoomUi();
    scheduleVisibleRender();
    onScroll();
    schedulePositionEmit();
  }
  function zoomBy(direction) {
    const next = direction > 0 ? state.zoom * ZOOM_STEP : state.zoom / ZOOM_STEP;
    applyZoom(next, null, { keepPage: currentPageNum() });
  }
  function zoomReset() {
    if (Math.abs(state.zoom - 1) < 0.001) return;
    applyZoom(1, null, { keepPage: currentPageNum() });
  }

  /* ---------------- Page rendering ---------------- */
  function updatePageUi() {
    const total = state.total || 0;
    const page = clamp(state.page || 1, 1, Math.max(1, total));
    els.slider.max = String(Math.max(1, total));
    els.slider.value = String(page);
    els.pageInput.max = String(Math.max(1, total));
    els.pageInput.value = String(page);
    els.total.textContent = total ? String(total) : '–';
    const atStart = page <= 1;
    const atEnd = !total || page >= total;
    overlay.querySelectorAll('[data-reader="prev"]').forEach((b) => { b.disabled = atStart; });
    overlay.querySelectorAll('[data-reader="next"]').forEach((b) => { b.disabled = atEnd; });
    els.progressBar.style.width = `${total ? Math.min(100, (page / total) * 100) : 0}%`;
  }

  function setLoadingText(text) {
    if (els.loadingText) els.loadingText.textContent = text;
  }

  function showError(message) {
    state.error = message;
    els.loading.hidden = true;
    els.error.hidden = false;
    els.error.innerHTML = `<span class="reader-error-ico">${icon('info')}</span><strong>Couldn’t open this book</strong><p>${esc(message)}</p><button type="button" class="btn btn-soft btn-sm" data-reader="close">Back to books</button>`;
    hooks.onError?.(message);
  }

  function pageAtScroll() {
    // Use the padded top of the viewport, so the current page is the topmost
    // visible page and its saved fraction is never negative.
    const marker = els.scroll.scrollTop + scrollPadding().top;
    let chosen = 1;
    for (const [num, ps] of state.pageStates) {
      if (ps.contentTop <= marker) chosen = num;
      else break;
    }
    return chosen;
  }

  function scrollToPage(num) {
    const ps = state.pageStates.get(num);
    if (!ps) return;
    const padTop = scrollPadding().top;
    const top = Math.max(0, ps.contentTop - padTop);
    state.programmaticScrollUntil = Date.now() + 200;
    els.scroll.scrollLeft = 0;
    els.scroll.scrollTop = top;
  }

  /** The exact place in the book right now: the page, the fraction of that
   *  page above the top of the screen, plus zoom and pan for a zoomed page. */
  function readingPositionNow() {
    const total = Math.max(1, state.total || 1);
    const page = clamp(state.doc ? pageAtScroll() : state.page || 1, 1, total);
    const ps = state.pageStates.get(page);
    const padTop = scrollPadding().top;
    let frac = 0;
    if (ps && ps.cssH > 0) {
      frac = (els.scroll.scrollTop - (ps.contentTop - padTop)) / ps.cssH;
    }
    const maxLeft = Math.max(0, els.scroll.scrollWidth - els.scroll.clientWidth);
    const xfrac = maxLeft > 0 ? els.scroll.scrollLeft / maxLeft : 0;
    const round = (v, max = 1) => Math.round(clamp(Number.isFinite(v) ? v : 0, 0, max) * 1000) / 1000;
    return {
      page,
      // A stop in the gap between two pages sits just past the end of this one.
      frac: round(frac, FRAC_MAX),
      zoom: Math.round(state.zoom * 1000) / 1000,
      xfrac: round(xfrac)
    };
  }

  function samePosition(a, b) {
    if (!a || !b) return false;
    return a.page === b.page
      && Math.abs((Number(a.frac) || 0) - (Number(b.frac) || 0)) < 0.0006
      && Math.abs((Number(a.zoom) || 1) - (Number(b.zoom) || 1)) < 0.0006
      && Math.abs((Number(a.xfrac) || 0) - (Number(b.xfrac) || 0)) < 0.0006;
  }

  function emitPosition(force = false) {
    if (state.closed || !state.doc || typeof hooks.onPosition !== 'function') return;
    const pos = readingPositionNow();
    if (!force && samePosition(pos, state.lastPos)) return;
    state.lastPos = pos;
    hooks.onPosition(pos);
  }

  function schedulePositionEmit(delay = 300) {
    if (state.closed || !state.doc) return;
    clearTimeout(state.posTimer);
    state.posTimer = setTimeout(() => {
      state.posTimer = null;
      emitPosition();
    }, delay);
  }

  function scrollToPosition(pos) {
    const page = clamp(Math.round(Number(pos?.page) || 1), 1, Math.max(1, state.total || 1));
    const ps = state.pageStates.get(page);
    if (!ps) return;
    const padTop = scrollPadding().top;
    const top = ps.contentTop - padTop;
    const maxTop = Math.max(0, els.scroll.scrollHeight - els.scroll.clientHeight);
    const desired = top + clamp(Number(pos?.frac) || 0, 0, FRAC_MAX) * ps.cssH;
    const maxLeft = Math.max(0, els.scroll.scrollWidth - els.scroll.clientWidth);
    state.programmaticScrollUntil = Date.now() + 200;
    els.scroll.scrollLeft = maxLeft > 0 ? Math.round(clamp(Number(pos?.xfrac) || 0, 0, 1) * maxLeft) : 0;
    els.scroll.scrollTop = clamp(desired, 0, maxTop);
  }

  /** Put the view back on the saved start spot after a nearby page changes the layout. */
  function reapplyStartPosition() {
    if (state.closed || !state.doc) return;
    scrollToPosition({ page: state.startPage, frac: state.startFrac, xfrac: state.startXfrac });
    state.page = pageAtScroll();
    updatePageUi();
    notesPageChanged(state.page);
    schedulePositionEmit();
  }

  function onScroll() {
    if (state.closed || !state.doc || state.scrollRaf) return;
    state.scrollRaf = requestAnimationFrame(() => {
      state.scrollRaf = 0;
      if (state.closed || !state.doc) return;
      if (Date.now() < state.programmaticScrollUntil) return;
      state.restorePending = false;
      const page = pageAtScroll();
      if (page !== state.page) {
        state.page = page;
        updatePageUi();
        notesPageChanged(page);
        if (page > state.furthest) {
          state.furthest = page;
          hooks.onPage?.(page, state.total);
        }
      }
      schedulePositionEmit();
    });
  }

  function goTo(next) {
    if (!state.doc || state.error) return;
    state.restorePending = false;
    const target = clamp(Math.round(Number(next) || 1), 1, state.total);
    state.page = target;
    if (target > state.furthest) {
      state.furthest = target;
      hooks.onPage?.(target, state.total);
    }
    updatePageUi();
    notesPageChanged(target);
    scrollToPage(target);
    renderAround(target);
    schedulePositionEmit();
  }

  function stepPage(delta) {
    if (!state.doc || state.error) return;
    const target = clamp((state.page || 1) + delta, 1, state.total);
    if (target === state.page) return;
    goTo(target);
  }

  function scrollByScreen(direction) {
    if (!state.doc || state.error) return;
    els.scroll.scrollBy({ top: direction * els.scroll.clientHeight * 0.85, behavior: 'smooth' });
  }

  function scheduleVisibleRender() {
    if (state.closed || !state.doc) return;
    clearTimeout(state.visibleTimer);
    state.visibleTimer = setTimeout(() => {
      state.visibleTimer = null;
      if (!state.closed && state.doc) renderNearby();
    }, 50);
  }

  function renderNearby() {
    if (state.closed || !state.doc) return;
    const margin = els.scroll.clientHeight * 0.9;
    const top = els.scroll.scrollTop - margin;
    const bottom = els.scroll.scrollTop + els.scroll.clientHeight + margin;
    for (const [num, ps] of state.pageStates) {
      if (ps.contentBottom >= top && ps.contentTop <= bottom) renderPage(num);
    }
  }

  function renderAround(num) {
    for (let i = Math.max(1, num - 1); i <= Math.min(state.total, num + 1); i++) renderPage(i);
  }

  function releasePage(ps) {
    if (ps.task) { try { ps.task.cancel(); } catch { /* ignore */ } ps.task = null; }
    ps.token = (ps.token || 0) + 1;
    ps.rendering = false;
    if (ps.canvas) { ps.canvas.remove(); ps.canvas = null; }
    ps.rendered = false;
    ps.el.classList.remove('is-rendered');
  }

  async function renderPage(num) {
    const doc = state.doc;
    const ps = state.pageStates.get(num);
    if (!doc || !ps || state.closed || ps.rendered || ps.rendering) return;
    ps.rendering = true;
    const token = (ps.token || 0) + 1;
    ps.token = token;
    let page = null;
    try {
      page = await doc.getPage(num);
      if (state.closed || state.doc !== doc || ps.token !== token) return;
      const baseVp = page.getViewport({ scale: 1 });
      if (Math.abs(baseVp.width - ps.baseW) > 0.5 || Math.abs(baseVp.height - ps.baseH) > 0.5) {
        ps.baseW = baseVp.width;
        ps.baseH = baseVp.height;
        applyPageSize(ps);
        refreshTops();
        // A page at or before the start page changed height, which moves the saved
        // place. Put the view back until the reader scrolls or turns the page.
        if (state.restorePending && ps.num <= state.startPage) reapplyStartPosition();
      }
      if (!ps.canvas) {
        const c = document.createElement('canvas');
        c.className = 'reader-canvas';
        c.setAttribute('aria-label', `Page ${num}`);
        ps.el.appendChild(c);
        ps.canvas = c;
      }
      const cssW = ps.cssW;
      const cssH = ps.cssH;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      let pixelScale = (cssW / baseVp.width) * dpr;
      let pxW = Math.max(1, Math.floor(baseVp.width * pixelScale));
      let pxH = Math.max(1, Math.floor(baseVp.height * pixelScale));
      if (pxW * pxH > MAX_CANVAS_PIXELS) pixelScale *= Math.sqrt(MAX_CANVAS_PIXELS / (pxW * pxH));
      const vp = page.getViewport({ scale: pixelScale });
      const canvas = ps.canvas;
      canvas.width = Math.max(1, Math.floor(vp.width));
      canvas.height = Math.max(1, Math.floor(vp.height));
      canvas.style.width = `${cssW}px`;
      canvas.style.height = `${cssH}px`;
      const ctx = canvas.getContext('2d', { alpha: false });
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      const task = page.render({ canvasContext: ctx, viewport: vp });
      ps.task = task;
      try {
        await task.promise;
      } catch (err) {
        if (err?.name !== 'RenderingCancelledException') console.warn('Could not draw page:', err);
        if (ps.token === token) { ps.rendering = false; ps.task = null; }
        return;
      }
      if (state.closed || state.doc !== doc || ps.token !== token) return;
      ps.task = null;
      ps.rendering = false;
      ps.rendered = true;
      canvas.classList.add('is-ready');
      ps.el.classList.add('is-rendered');
      if (!state.firstRendered) {
        state.firstRendered = true;
        els.loading.hidden = true;
        els.error.hidden = true;
      }
    } catch (err) {
      if (ps.token === token) { ps.rendering = false; ps.task = null; }
      if (err?.name !== 'RenderingCancelledException') console.warn('Could not draw page:', err);
    } finally {
      if (page) { try { page.cleanup(); } catch { /* ignore */ } }
    }
  }

  function setupObserver() {
    if (typeof IntersectionObserver === 'undefined') return;
    state.observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        const num = Number(entry.target.dataset.page);
        const ps = state.pageStates.get(num);
        if (!ps) continue;
        if (entry.isIntersecting) {
          ps.visible = true;
          clearTimeout(ps.releaseTimer);
          ps.releaseTimer = null;
          if (!ps.rendered && !ps.rendering) renderPage(num);
        } else {
          ps.visible = false;
          clearTimeout(ps.releaseTimer);
          ps.releaseTimer = setTimeout(() => {
            ps.releaseTimer = null;
            if (!state.closed && !ps.visible) releasePage(ps);
          }, 900);
        }
      }
    }, { root: els.scroll, rootMargin: '80% 0px', threshold: 0.01 });
    for (const ps of state.pageStates.values()) state.observer.observe(ps.el);
  }

  function buildPages() {
    state.pageStates.clear();
    els.pages.innerHTML = '';
    const frag = document.createDocumentFragment();
    for (let num = 1; num <= state.total; num++) {
      const el = document.createElement('div');
      el.className = 'reader-page';
      el.dataset.page = String(num);
      const ps = {
        num, el, canvas: null, rendered: false, rendering: false, task: null, token: 0,
        visible: false, releaseTimer: null, baseW: state.baseW, baseH: state.baseH,
        cssW: 0, cssH: 0, contentTop: 0, contentBottom: 0
      };
      state.pageStates.set(num, ps);
      frag.appendChild(el);
    }
    els.pages.appendChild(frag);
    layoutAll();
  }

  function destroyDoc() {
    if (state.observer) { state.observer.disconnect(); state.observer = null; }
    clearTimeout(state.visibleTimer);
    state.visibleTimer = null;
    for (const ps of state.pageStates.values()) {
      clearTimeout(ps.releaseTimer);
      if (ps.task) { try { ps.task.cancel(); } catch { /* ignore */ } ps.task = null; }
      ps.token = (ps.token || 0) + 1;
    }
    state.pageStates.clear();
    if (state.loadingTask) {
      try { state.loadingTask.destroy(); } catch { /* ignore */ }
      state.loadingTask = null;
    } else if (state.doc) {
      try { state.doc.destroy(); } catch { /* ignore */ }
    }
    state.doc = null;
    if (state.objectUrl) {
      try { URL.revokeObjectURL(state.objectUrl); } catch { /* ignore */ }
      state.objectUrl = null;
    }
  }

  function scheduleRelayout(force = false) {
    if (state.closed || !state.doc) return;
    clearTimeout(state.relayoutTimer);
    state.relayoutTimer = setTimeout(() => {
      state.relayoutTimer = null;
      if (state.closed || !state.doc) return;
      // A zoom already set the layout and scroll position. Ignore the scrollbar
      // resize it causes, so the page does not jump while pinching the trackpad.
      if (!force && Date.now() - state.lastZoomAt < 320) return;
      const sc = els.scroll;
      const maxBefore = sc.scrollHeight - sc.clientHeight;
      const ratio = maxBefore > 0 ? sc.scrollTop / maxBefore : 0;
      invalidateRenderedPages();
      layoutAll();
      const maxAfter = sc.scrollHeight - sc.clientHeight;
      sc.scrollTop = ratio * Math.max(0, maxAfter);
      state.page = pageAtScroll();
      updatePageUi();
      notesPageChanged(state.page);
      scheduleVisibleRender();
      schedulePositionEmit();
      resetPanelPosition();
    }, 100);
  }

  /* ---------------- Close + actions ---------------- */
  function close() {
    if (state.closed) return;
    const pendingText = String(state.noteDraft.text || '').trim();
    if (pendingText) noteDraftMemory = { bookId: book.id, page: clampPage(state.noteDraft.page), text: state.noteDraft.text };
    const position = state.doc ? readingPositionNow() : null;
    state.closed = true;
    closeTimerMenu();
    clearTimeout(state.relayoutTimer);
    clearTimeout(state.posTimer);
    state.posTimer = null;
    if (state.scrollRaf) { cancelAnimationFrame(state.scrollRaf); state.scrollRaf = 0; }
    window.removeEventListener('keydown', onKey, true);
    cleanups.forEach((fn) => { try { fn(); } catch { /* ignore */ } });
    destroyDoc();
    rootEl.innerHTML = '';
    document.body.classList.remove('reader-open');
    active = null;
    if (previousFocus && document.contains(previousFocus)) {
      try { previousFocus.focus({ preventScroll: true }); } catch { /* ignore */ }
    }
    hooks.onClose?.({
      page: state.page,
      furthest: state.furthest,
      total: state.total,
      startPage: state.startPage,
      position
    });
  }

  function handleAction(action, btn) {
    switch (action) {
      case 'close': close(); break;
      case 'prev': stepPage(-1); break;
      case 'next': stepPage(1); break;
      case 'zoom-in': zoomBy(1); break;
      case 'zoom-out': zoomBy(-1); break;
      case 'zoom-reset': zoomReset(); break;
      case 'timer-toggle': hooks.timer?.toggle?.(); updateTimerUi(); break;
      case 'timer-menu': openTimerMenu(); break;
      case 'timer-preset': hooks.timer?.setMinutes?.(Number(btn?.dataset?.min)); closeTimerMenu(); updateTimerUi(); break;
      case 'timer-countup': hooks.timer?.setCountUp?.(true); closeTimerMenu(); updateTimerUi(); break;
      case 'timer-finish': hooks.timer?.finish?.(); closeTimerMenu(); updateTimerUi(); break;
      case 'timer-reset': hooks.timer?.reset?.(); closeTimerMenu(); updateTimerUi(); break;
      case 'notes-toggle': if (state.notesOpen) closeNotesPanel(); else openNotesPanel(); break;
      case 'notes-close': closeNotesPanel(); break;
      case 'note-save': saveNote(); break;
      default: break;
    }
  }

  function onKey(e) {
    if (state.closed) return;
    // A dialog opened above the reader (for example Search) owns the keyboard.
    if (document.querySelector('.modal-overlay')) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopImmediatePropagation();
      if (els.timerPop && !els.timerPop.hidden) closeTimerMenu();
      else if (state.notesOpen) closeNotesPanel();
      else close();
      return;
    }
    const activeEl = document.activeElement;
    const tag = (activeEl?.tagName || '').toLowerCase();
    const inField = tag === 'input' || tag === 'textarea' || tag === 'select';
    if (e.key === 'Tab') {
      const focusables = [...overlay.querySelectorAll('button:not([disabled]), input:not([disabled]), textarea:not([disabled]), [href], select:not([disabled]), [tabindex]:not([tabindex="-1"])')]
        .filter((el) => el.offsetParent !== null || el === document.activeElement);
      if (focusables.length) {
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        const current = document.activeElement;
        if (e.shiftKey && (current === first || !overlay.contains(current) || current === overlay)) { e.preventDefault(); e.stopImmediatePropagation(); last.focus(); }
        else if (!e.shiftKey && (current === last || current === overlay || !overlay.contains(current))) { e.preventDefault(); e.stopImmediatePropagation(); first.focus(); }
      }
      return;
    }
    if (inField) return;
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      e.stopImmediatePropagation();
      stepPage(1);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      e.stopImmediatePropagation();
      stepPage(-1);
    } else if (e.key === 'PageDown' || (e.key === ' ' && !e.shiftKey && tag !== 'button')) {
      e.preventDefault();
      e.stopImmediatePropagation();
      scrollByScreen(1);
    } else if (e.key === 'PageUp' || (e.key === ' ' && e.shiftKey)) {
      e.preventDefault();
      e.stopImmediatePropagation();
      scrollByScreen(-1);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      e.stopImmediatePropagation();
      els.scroll.scrollBy({ top: 120, behavior: 'smooth' });
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      e.stopImmediatePropagation();
      els.scroll.scrollBy({ top: -120, behavior: 'smooth' });
    } else if (e.key === 'Home' && state.doc) {
      e.preventDefault();
      e.stopImmediatePropagation();
      goTo(1);
    } else if (e.key === 'End' && state.doc) {
      e.preventDefault();
      e.stopImmediatePropagation();
      goTo(state.total);
    } else if (e.key === '+' || e.key === '=') {
      e.preventDefault();
      e.stopImmediatePropagation();
      zoomBy(1);
    } else if (e.key === '-' || e.key === '_') {
      e.preventDefault();
      e.stopImmediatePropagation();
      zoomBy(-1);
    }
  }

  overlay.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-reader]');
    if (btn) {
      handleAction(btn.dataset.reader, btn);
      return;
    }
    if (!e.target.closest('.reader-timer')) closeTimerMenu();
  });
  overlay.addEventListener('submit', (e) => {
    if (!e.target?.matches?.('[data-reader-form="timer-custom"]')) return;
    e.preventDefault();
    const input = e.target.querySelector('input[name="minutes"]');
    const val = Number(input?.value);
    if (!Number.isFinite(val) || val < 1 || val > 600) { try { input?.focus(); } catch { /* ignore */ } return; }
    setTimerMinutes(val);
  });

  // Trackpad pinch (Chrome/Firefox send ctrl+wheel; Safari sends gesture events).
  // Many small events arrive per pinch, so apply at most one zoom per frame.
  let pinchTarget = null;
  let pinchAnchor = null;
  let pinchRaf = 0;
  const queueZoom = (target, anchor) => {
    pinchTarget = clamp(target, ZOOM_MIN, ZOOM_MAX);
    if (anchor) pinchAnchor = anchor;
    if (pinchRaf) return;
    pinchRaf = requestAnimationFrame(() => {
      pinchRaf = 0;
      const next = pinchTarget;
      const at = pinchAnchor;
      pinchTarget = null;
      pinchAnchor = null;
      if (next != null && !state.closed) applyZoom(next, at);
    });
  };
  cleanups.push(() => { if (pinchRaf) { cancelAnimationFrame(pinchRaf); pinchRaf = 0; } });
  const onWheel = (e) => {
    if (!e.ctrlKey && !e.metaKey) return;
    e.preventDefault();
    const factor = clamp(Math.exp(-e.deltaY * (e.deltaMode === 1 ? 0.04 : 0.004)), 0.5, 2);
    const base = pinchTarget != null ? pinchTarget : state.zoom;
    queueZoom(base * factor, { clientX: e.clientX, clientY: e.clientY });
  };
  overlay.addEventListener('wheel', onWheel, { passive: false });
  let gestureStartZoom = 1;
  const onGestureStart = (e) => { e.preventDefault(); gestureStartZoom = state.zoom; pinchTarget = state.zoom; };
  const onGestureChange = (e) => { e.preventDefault(); queueZoom(gestureStartZoom * (Number(e.scale) || 1), { clientX: e.clientX, clientY: e.clientY }); };
  const onGestureEnd = (e) => { e.preventDefault(); };
  overlay.addEventListener('gesturestart', onGestureStart, { passive: false });
  overlay.addEventListener('gesturechange', onGestureChange, { passive: false });
  overlay.addEventListener('gestureend', onGestureEnd, { passive: false });

  els.scroll.addEventListener('scroll', onScroll, { passive: true });
  els.slider.addEventListener('input', () => { els.pageInput.value = els.slider.value; });
  els.slider.addEventListener('change', () => { if (state.doc) goTo(Number(els.slider.value)); });
  els.pageInput.addEventListener('change', () => { if (state.doc) goTo(Number(els.pageInput.value) || state.page); });
  els.pageInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      if (state.doc) goTo(Number(els.pageInput.value) || state.page);
      els.pageInput.blur();
    }
  });
  els.pageInput.addEventListener('focus', () => { try { els.pageInput.select(); } catch { /* ignore */ } });

  els.noteInput?.addEventListener('input', () => {
    state.noteDraft.text = els.noteInput.value;
    if (els.noteStatus && els.noteStatus.classList.contains('is-saved')) setNoteStatus(`Ready on page ${clampPage(state.noteDraft.page)}.`);
    updateComposeUi();
  });
  els.noteInput?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      e.stopPropagation();
      saveNote();
    }
  });
  bindNoteDrag();

  window.addEventListener('keydown', onKey, true);
  cleanups.push(() => window.removeEventListener('keydown', onKey, true));
  const onResize = () => scheduleRelayout(true);
  window.addEventListener('resize', onResize);
  cleanups.push(() => window.removeEventListener('resize', onResize));
  // Keep the exact place if the tab is hidden or closed without using Back.
  const flushPosition = () => {
    if (state.closed || !state.doc) return;
    clearTimeout(state.posTimer);
    state.posTimer = null;
    emitPosition(true);
  };
  const onVisibility = () => { if (document.visibilityState === 'hidden') flushPosition(); };
  window.addEventListener('pagehide', flushPosition);
  document.addEventListener('visibilitychange', onVisibility);
  cleanups.push(() => window.removeEventListener('pagehide', flushPosition));
  cleanups.push(() => document.removeEventListener('visibilitychange', onVisibility));
  if (typeof ResizeObserver !== 'undefined') {
    const ro = new ResizeObserver(() => scheduleRelayout(false));
    ro.observe(els.scroll);
    cleanups.push(() => ro.disconnect());
  }

  const timerInterval = setInterval(updateTimerUi, 250);
  cleanups.push(() => clearInterval(timerInterval));
  updateTimerUi();
  updateZoomUi();
  updatePageUi();
  if (noteDraftMemory && noteDraftMemory.bookId === book.id && String(noteDraftMemory.text || '').trim()) {
    state.noteDraft = { page: clampPage(noteDraftMemory.page), text: noteDraftMemory.text };
    if (els.noteInput) els.noteInput.value = noteDraftMemory.text;
    setNoteStatus(`Unsaved note · page ${state.noteDraft.page}`);
  }
  updateComposeUi();

  active = { close, bookId: book.id };
  try { overlay.focus({ preventScroll: true }); } catch { /* ignore */ }

  // Load the PDF, build the scrolling page stack and draw nearby pages.
  (async () => {
    try {
      let rec;
      try {
        rec = await getBookPdf(book.id);
      } catch (err) {
        if (!state.closed) showError('Book storage is not available in this browser.');
        return;
      }
      if (state.closed) return;
      if (!rec || !rec.blob) {
        showError('This PDF is not stored on this device. Open Edit book to upload it again.');
        return;
      }
      let loaded;
      try {
        loaded = await loadPdfJs();
      } catch (err) {
        if (!state.closed) showError('The PDF reader could not be loaded. Check your connection and try again.');
        return;
      }
      if (state.closed) return;
      const { lib, base } = loaded;
      state.objectUrl = URL.createObjectURL(rec.blob);
      const task = lib.getDocument({
        url: state.objectUrl,
        cMapUrl: `${base}cmaps/`,
        cMapPacked: true,
        standardFontDataUrl: `${base}standard_fonts/`,
        isEvalSupported: false
      });
      state.loadingTask = task;
      task.onProgress = ({ loaded: bytesLoaded, total: bytesTotal }) => {
        if (state.closed || state.doc || !bytesTotal) return;
        setLoadingText(`Opening your book… ${Math.min(100, Math.round((bytesLoaded / bytesTotal) * 100))}%`);
      };
      let doc;
      try {
        doc = await task.promise;
      } catch (err) {
        if (!state.closed) {
          console.error('Book reader load error:', err);
          showError(pdfErrorMessage(err));
        }
        return;
      }
      state.loadingTask = null;
      if (state.closed) { try { doc.destroy(); } catch { /* ignore */ } return; }
      state.doc = doc;
      state.total = Math.max(1, Number(doc.numPages) || 0);
      state.startPage = clamp(Math.round(Number(book.currentPage) || 1), 1, state.total);
      state.page = state.startPage;
      state.furthest = state.startPage;
      const posOnPage = savedPos && Number(savedPos.page) === state.startPage;
      state.startFrac = posOnPage ? clamp(Number(savedPos.frac) || 0, 0, FRAC_MAX) : 0;
      state.startXfrac = posOnPage ? clamp(Number(savedPos.xfrac) || 0, 0, 1) : 0;
      notesPageChanged(state.page);

      let baseW = 600, baseH = 800;
      try {
        const first = await doc.getPage(1);
        const vp1 = first.getViewport({ scale: 1 });
        if (vp1.width > 0) baseW = vp1.width;
        if (vp1.height > 0) baseH = vp1.height;
        try { first.cleanup(); } catch { /* ignore */ }
      } catch { /* keep default aspect */ }
      if (state.closed) return;
      state.baseW = baseW;
      state.baseH = baseH;

      hooks.onLoad?.({ totalPages: state.total });
      els.scroll.scrollLeft = 0;
      els.scroll.scrollTop = 0;
      buildPages();
      els.slider.disabled = false;
      els.pageInput.disabled = false;
      updatePageUi();
      hooks.onPage?.(state.page, state.total);
      state.restorePending = true;
      scrollToPosition({ page: state.page, frac: state.startFrac, xfrac: state.startXfrac });
      setupObserver();
      renderPage(state.page);
      renderAround(state.page);
      renderNearby();
      schedulePositionEmit(350);
    } catch (err) {
      if (!state.closed) {
        console.error('Book reader error:', err);
        showError(pdfErrorMessage(err));
      }
    }
  })();
}

export function isReaderOpen() {
  return !!active;
}
