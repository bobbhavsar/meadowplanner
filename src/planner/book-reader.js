// Meadow Planner — in-app PDF book reader.
// Uploads are inspected with PDF.js (bundled in assets/pdfjs) and rendered
// one page at a time, so large books stay light on memory.
import { icon, esc, clamp } from './core.js';
import { getBookPdf } from './book-storage.js';

const ZOOM_STEPS = [1, 1.25, 1.5, 1.75, 2, 2.5, 3];
const TIMER_PRESETS = [10, 15, 25, 45, 60];
const DEFAULT_TIMER_MIN = 25;
const MAX_CANVAS_PIXELS = 20_000_000;

let active = null;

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

  const overlay = document.createElement('div');
  overlay.className = 'reader-overlay';
  overlay.tabIndex = -1;
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');
  overlay.setAttribute('aria-label', `Reading ${book.title || 'your book'}`);
  const initialTimer = hooks.timer?.get?.() || { running: false, remainingSec: DEFAULT_TIMER_MIN * 60, minutes: DEFAULT_TIMER_MIN };
  overlay.innerHTML = `
    <header class="reader-top">
      <button type="button" class="reader-close" data-reader="close" aria-label="Close reader and return to books" title="Back to books (Esc)">${icon('chevronLeft', 'ic-sm')}<span>Books</span></button>
      <div class="reader-title"><strong>${esc(book.title || 'Untitled')}</strong>${book.author ? `<span>${esc(book.author)}</span>` : ''}</div>
      <div class="reader-timer" aria-label="Study timer">
        <button type="button" class="reader-timer-btn ${initialTimer.running ? 'is-running' : ''}" data-reader="timer-toggle" aria-label="${initialTimer.running ? 'Pause study timer' : 'Start study timer'}" title="Start or pause your Study timer">${icon(initialTimer.running ? 'pause' : 'play', 'ic-sm')}</button>
        <button type="button" class="reader-timer-time ${initialTimer.running ? 'is-running' : ''}" data-reader="timer-menu" aria-haspopup="true" aria-expanded="false" title="Study timer">${formatTimer(initialTimer.remainingSec)}</button>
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
          <button type="button" role="menuitem" data-reader="timer-reset">Restart timer</button>
        </div>
      </div>
    </header>
    <main class="reader-stage" id="reader-stage" aria-label="Book pages">
      <button type="button" class="reader-side prev" data-reader="prev" aria-label="Previous page" title="Previous page (←)">${icon('chevronLeft')}</button>
      <div class="reader-page-wrap">
        <canvas id="reader-canvas" class="reader-canvas" aria-label="Book page"></canvas>
      </div>
      <div class="reader-loading" id="reader-loading">
        <span class="reader-spinner" aria-hidden="true"></span>
        <span id="reader-loading-text">Opening your book…</span>
      </div>
      <div class="reader-error" id="reader-error" hidden></div>
      <button type="button" class="reader-side next" data-reader="next" aria-label="Next page" title="Next page (→)">${icon('chevronRight')}</button>
    </main>
    <footer class="reader-bottom">
      <div class="reader-progress" aria-hidden="true"><span id="reader-progress-bar"></span></div>
      <div class="reader-zoom" role="group" aria-label="Zoom">
        <button type="button" data-reader="zoom-out" aria-label="Zoom out" title="Zoom out (−)">${icon('minus', 'ic-xs')}</button>
        <button type="button" class="reader-zoom-label" data-reader="zoom-reset" title="Fit page to the screen">Fit</button>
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
    </footer>`;
  rootEl.innerHTML = '';
  rootEl.appendChild(overlay);
  document.body.classList.add('reader-open');

  const els = {
    stage: overlay.querySelector('#reader-stage'),
    canvas: overlay.querySelector('#reader-canvas'),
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
    zoomLabel: overlay.querySelector('.reader-zoom-label')
  };

  const state = {
    closed: false,
    doc: null,
    loadingTask: null,
    objectUrl: null,
    total: 0,
    page: 1,
    startPage: 1,
    furthest: 0,
    renderedPage: 0,
    renderTask: null,
    renderToken: 0,
    zoom: 1,
    error: null
  };

  const cleanups = [];
  let resizeTimer = null;

  function timerSnapshot() {
    return hooks.timer?.get?.() || { running: false, remainingSec: DEFAULT_TIMER_MIN * 60, minutes: DEFAULT_TIMER_MIN };
  }

  function updateTimerUi() {
    if (state.closed) return;
    const snap = timerSnapshot();
    const running = !!snap.running;
    els.timerToggle.innerHTML = icon(running ? 'pause' : 'play', 'ic-sm');
    els.timerToggle.setAttribute('aria-label', running ? 'Pause study timer' : 'Start study timer');
    els.timerToggle.classList.toggle('is-running', running);
    els.timerTime.textContent = formatTimer(snap.remainingSec);
    els.timerTime.classList.toggle('is-running', running);
    const minutes = Math.max(1, Number(snap.minutes) || 0);
    overlay.querySelectorAll('[data-reader="timer-preset"]').forEach((b) => {
      b.classList.toggle('active', Number(b.dataset.min) === minutes);
    });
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

  function updateZoomUi() {
    els.zoomLabel.textContent = state.zoom === 1 ? 'Fit' : `${Math.round(state.zoom * 100)}%`;
  }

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
    els.canvas.classList.remove('is-ready');
    els.error.hidden = false;
    els.error.innerHTML = `<span class="reader-error-ico">${icon('info')}</span><strong>Couldn’t open this book</strong><p>${esc(message)}</p><button type="button" class="btn btn-soft btn-sm" data-reader="close">Back to books</button>`;
    hooks.onError?.(message);
  }

  async function renderCurrent() {
    if (state.closed || !state.doc) return;
    const token = ++state.renderToken;
    const pageNum = state.page;
    if (state.renderTask) {
      try { state.renderTask.cancel(); } catch { /* ignore */ }
      state.renderTask = null;
    }
    let page;
    try {
      page = await state.doc.getPage(pageNum);
    } catch (err) {
      if (!state.closed && token === state.renderToken && err?.name !== 'RenderingCancelledException') {
        console.warn('Could not load page:', err);
      }
      return;
    }
    if (state.closed || token !== state.renderToken) return;

    const baseVp = page.getViewport({ scale: 1 });
    const cs = getComputedStyle(els.stage);
    const padX = (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0);
    const padY = (parseFloat(cs.paddingTop) || 0) + (parseFloat(cs.paddingBottom) || 0);
    const availW = Math.max(160, els.stage.clientWidth - padX);
    const availH = Math.max(160, els.stage.clientHeight - padY);
    const fitScale = Math.min(availW / baseVp.width, availH / baseVp.height);
    const scale = fitScale * state.zoom;
    const cssW = Math.max(1, Math.floor(baseVp.width * scale));
    const cssH = Math.max(1, Math.floor(baseVp.height * scale));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    let pixelScale = scale * dpr;
    const pixels = baseVp.width * pixelScale * baseVp.height * pixelScale;
    if (pixels > MAX_CANVAS_PIXELS) pixelScale *= Math.sqrt(MAX_CANVAS_PIXELS / pixels);
    const vp = page.getViewport({ scale: pixelScale });

    const canvas = els.canvas;
    canvas.width = Math.max(1, Math.floor(vp.width));
    canvas.height = Math.max(1, Math.floor(vp.height));
    canvas.style.width = `${cssW}px`;
    canvas.style.height = `${cssH}px`;
    const ctx = canvas.getContext('2d', { alpha: false });
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const task = page.render({ canvasContext: ctx, viewport: vp });
    state.renderTask = task;
    try {
      await task.promise;
    } catch (err) {
      if (err?.name !== 'RenderingCancelledException' && !state.closed && token === state.renderToken) {
        console.warn('Could not draw page:', err);
      }
      return;
    }
    if (state.closed || token !== state.renderToken) return;
    state.renderTask = null;
    state.renderedPage = pageNum;
    try { page.cleanup(); } catch { /* ignore */ }
    els.loading.hidden = true;
    els.error.hidden = true;
    canvas.classList.add('is-ready');
    els.stage.classList.add('is-ready');
  }

  function goTo(next) {
    if (!state.doc || state.error) return;
    const target = clamp(Math.round(Number(next) || 1), 1, state.total);
    const same = target === state.page && state.renderedPage === target;
    state.page = target;
    state.furthest = Math.max(state.furthest || 0, target);
    updatePageUi();
    if (!same) {
      hooks.onPage?.(target, state.total);
      renderCurrent();
    }
  }

  function stepPage(delta) {
    if (!state.doc || state.error) return;
    const target = state.page + delta;
    if (target < 1 || target > state.total) return;
    goTo(target);
  }

  function zoomBy(direction) {
    const idx = ZOOM_STEPS.findIndex((z) => Math.abs(z - state.zoom) < 0.001);
    const cur = idx === -1 ? 0 : idx;
    const next = ZOOM_STEPS[clamp(cur + direction, 0, ZOOM_STEPS.length - 1)];
    if (next === state.zoom) return;
    state.zoom = next;
    updateZoomUi();
    renderCurrent();
  }
  function zoomReset() {
    if (state.zoom === 1) return;
    state.zoom = 1;
    updateZoomUi();
    renderCurrent();
  }

  function scheduleRerender() {
    if (state.closed || !state.doc) return;
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      if (!state.closed && state.doc) renderCurrent();
    }, 90);
  }

  function destroyDoc() {
    state.renderToken += 1;
    if (state.renderTask) { try { state.renderTask.cancel(); } catch { /* ignore */ } state.renderTask = null; }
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

  function close() {
    if (state.closed) return;
    state.closed = true;
    closeTimerMenu();
    clearTimeout(resizeTimer);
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
      startPage: state.startPage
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
      case 'timer-reset': hooks.timer?.reset?.(); closeTimerMenu(); updateTimerUi(); break;
      default: break;
    }
  }

  function onKey(e) {
    if (state.closed) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopImmediatePropagation();
      if (els.timerPop && !els.timerPop.hidden) closeTimerMenu();
      else close();
      return;
    }
    const activeEl = document.activeElement;
    const tag = (activeEl?.tagName || '').toLowerCase();
    const inField = tag === 'input' || tag === 'textarea' || tag === 'select';
    if (e.key === 'Tab') {
      const focusables = [...overlay.querySelectorAll('button:not([disabled]), input:not([disabled]), [href], select:not([disabled]), [tabindex]:not([tabindex="-1"])')]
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
    if (e.key === 'ArrowRight' || e.key === 'PageDown' || (e.key === ' ' && tag !== 'button')) {
      e.preventDefault();
      e.stopImmediatePropagation();
      stepPage(1);
    } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
      e.preventDefault();
      e.stopImmediatePropagation();
      stepPage(-1);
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

  // Touch swipe to turn pages when the page fits the screen.
  let touchX = 0;
  let touchY = 0;
  els.stage.addEventListener('touchstart', (e) => {
    if (e.touches.length !== 1) return;
    touchX = e.touches[0].clientX;
    touchY = e.touches[0].clientY;
  }, { passive: true });
  els.stage.addEventListener('touchend', (e) => {
    if (state.zoom > 1.01 || !state.doc || state.error) return;
    const t = e.changedTouches?.[0];
    if (!t) return;
    const dx = t.clientX - touchX;
    const dy = t.clientY - touchY;
    if (Math.abs(dx) < 48 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
    if (dx < 0) stepPage(1);
    else stepPage(-1);
  }, { passive: true });

  window.addEventListener('keydown', onKey, true);
  cleanups.push(() => window.removeEventListener('keydown', onKey, true));
  window.addEventListener('resize', scheduleRerender);
  cleanups.push(() => window.removeEventListener('resize', scheduleRerender));
  if (typeof ResizeObserver !== 'undefined') {
    const ro = new ResizeObserver(scheduleRerender);
    ro.observe(els.stage);
    cleanups.push(() => ro.disconnect());
  }

  const timerInterval = setInterval(updateTimerUi, 250);
  cleanups.push(() => clearInterval(timerInterval));
  updateTimerUi();
  updateZoomUi();
  updatePageUi();

  active = { close, bookId: book.id };
  try { overlay.focus({ preventScroll: true }); } catch { /* ignore */ }

  // Load the PDF and its first page.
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
      if (state.closed) { try { doc.destroy(); } catch { /* ignore */ } return; }
      state.doc = doc;
      state.total = Math.max(1, Number(doc.numPages) || 0);
      state.startPage = clamp(Math.round(Number(book.currentPage) || 1), 1, state.total);
      state.page = state.startPage;
      state.furthest = state.startPage;
      hooks.onLoad?.({ totalPages: state.total });
      els.slider.disabled = false;
      els.pageInput.disabled = false;
      updatePageUi();
      hooks.onPage?.(state.page, state.total);
      await renderCurrent();
      scheduleRerender();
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
