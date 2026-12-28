// Meadow Planner — application logic, interactions and modal control.
import {
  icon, esc, STORAGE_KEY, APP_NAME, LEVELS, THEMES, TROPHIES, CATEGORY_META, TASK_CATEGORIES, GOAL_AREAS, EXPENSE_CATEGORIES, NOTE_COLORS, BOOK_COLORS,
  loadState, saveState, createSeedState, createBlankState, importStateFromBackup, reconcileStreak, touchActiveDay,
  getLevelInfo, computeStreak, unlockedTrophies, todayKey, dateKey, parseDateKey, addDays, startOfWeek, weekKeys,
  fmtDate, fmtLongDate, relativeDay, timeLabel, timeRange, timeToMinutes, minutesToTime, weekWorkouts, workoutVolume,
  pct, fmtNum, fmtFileSize, fmtMoney, clamp, round, uid, kgToDisplay, displayToKg, dueFlashcards, nextRecurringDue, TASK_RECURRENCE,
  snapshotItems, recordDeletions, reconcileRestoredState, HERO_ART_OPTIONS, HERO_ART_IDS, TODAY_WIDGETS, TODAY_WIDGET_IDS, VIEW_WIDGETS, VIEW_WIDGET_IDS,
  normalizeWebUrl, WEB_CATEGORIES, WEB_COLORS, WEB_PRESETS
} from './core.js';
import { parseQuickCapture, parsePlanBlock, parseWorkoutFile, sampleWorkoutCsv, parseCardImport } from './parsers.js';
import { renderShell, catPill, MOODS, VIEW_TITLES, moodMeta } from './views-core.js';
import { renderView } from './views.js';
import { filterWebCardsDom } from './views-web.js';
import {
  modalShell, modalQuickAdd, modalTask, modalEvent, modalHabit, modalWorkout, modalImport, modalDeck, modalStudy, modalTimerCustom,
  modalReview, modalGoal, modalGoalProgress, modalBook, modalExpense, modalBudget, modalNote, modalTrophies,
  modalReset, modalConfirm, modalPhoto, modalSearch, searchResultsHtml,
  modalBill, modalIcsImport, modalBig3, modalWeekCard, modalInstallHelp, modalTodayWidgets, modalWidgets, modalWebLink
} from './modals.js';
import {
  planDay, planObstacles, defaultPlanStart, rebuildMessage, todoSpan, roundUp5, validPlanTime,
  PLAN_DAY_END, fmtDur, syncDayPlanDom, scrollDayPlanToMin, jumpDayPlanToNow, refreshDayPlanNow
} from './dayplan.js';
import { firstSearchResult } from './search.js';
import { buildCalendarIcs, calendarFileName } from './export-ics.js';
import { parseIcsEvents } from './import-ics.js';
import { makeWeekCardPreview } from './insights.js';
import { SOUNDSCAPES, getSoundState, toggleSoundscape, setSoundscapeVolume, pauseSoundscapeForPage, resumeSoundscapeForPage } from './focus-sounds.js';
import { formatClock } from './views-grow.js';
import {
  initMusic, getMusicSnapshot, musicStartDemo, musicExitDemo, musicToggle, musicSkip, musicSeek, musicPlayItem,
  musicSetVolume, musicToggleMute, musicSearch, musicClearSearch, musicRefresh, musicTransferDevice, musicDisconnect,
  musicForgetClient, musicClearError, connectSpotify, musicRedirectUri, updateMusicProgressDom, formatClock as formatMusicClock,
  musicStartYouTube, musicExitYouTube, preloadYouTubeApi, syncYouTubeOverlay,
  musicPlay, musicPause, musicStop, lastYouTubeUrl
} from './music.js';
import { focusRoomHtml, updateFocusRoom, enterNativeFullscreen, exitNativeFullscreen, isNativeFullscreen, FOCUS_RING_C } from './focus-room.js';
import { createJarvis } from './jarvis.js';
import { AI_PROVIDERS, normalizeAiConfig, saveAiConfig, askJarvisAi, aiStatus } from './jarvis-ai.js';
import { mountHeroArt } from './hero-art.js';
import { startDelight, launchPetals as confetti } from './delight.js';
import { updateJournalSky } from './views-life.js';
import { dailyScore } from './score.js';
import { openBookReader, isReaderOpen, inspectPdf, isPdfFile, pdfErrorMessage, titleFromPdfFile } from './book-reader.js';
/* The USABO Biology course loads on demand so it never slows down planner boot. */
let bioCourseMod = null;
function loadBioCourse() {
  if (!bioCourseMod) {
    bioCourseMod = import('./bio-course/index.js').catch((err) => { bioCourseMod = null; throw err; });
  }
  return bioCourseMod;
}
async function openBioCourseLazy(target) {
  try {
    const m = await loadBioCourse();
    return m.openBioCourse(bioHooks(), target);
  } catch (err) {
    console.error('Bio course failed to load', err);
    try { toast('The biology course could not load. Check your connection and try again.'); } catch (e) { /* ok */ }
    return null;
  }
}
async function syncBioStateLazy() {
  if (!bioCourseMod) return;
  try {
    const m = await bioCourseMod;
    if (m && m.syncBioState) m.syncBioState();
  } catch (e) { /* not open */ }
}
/* Warm the course shell (not the unit data) once Study is on screen, so the first open feels instant. */
let bioPrefetchArmed = false;
function prefetchBioCourse() {
  if (bioPrefetchArmed || bioCourseMod) return;
  bioPrefetchArmed = true;
  const run = () => { loadBioCourse().catch(() => { bioPrefetchArmed = false; }); };
  if (typeof requestIdleCallback === 'function') requestIdleCallback(run, { timeout: 2500 });
  else setTimeout(run, 600);
}
import { saveBookPdf, deleteBookPdf, clearBookPdfs, pruneBookPdfs, ensurePdfRoom } from './book-storage.js';
import {
  startSync, syncStatus, syncNow, sendSignInEmail, verifyCode, signInWithGoogle, signOutSync, turnOffSync,
  revertLastSync, getSyncBackup, saveSyncBackup, enablePush
} from './sync.js';

/* ============================================================
   STATE + UI
   ============================================================ */
let state = loadState();
reconcileStreak(state);
saveState(state);

const pwaState = { prompt: null, ready: false, standalone: false };
const freshUi = () => ({
  view: 'today',
  moreOpen: false,
  calMode: 'month', calCursor: todayKey(), calSelected: todayKey(),
  taskFilter: 'all', taskDay: '',
  gymMosaicDay: '',
  moneyMonth: todayKey().slice(0, 7),
  journalDraft: null, journalMoodPreset: null,
  breathRunning: false, breathInterval: null, breathStartAt: 0, breathEndAt: 0,
  workoutDraft: null, workoutEditing: false, workoutOriginal: null,
  importState: null,
  icsImport: null, weekCard: null,
  installReady: pwaState.ready, installStandalone: pwaState.standalone || isStandaloneMode(),
  bookPdfDraft: null, bookPdfRemove: false, bookBusy: false,
  musicOpen: false, musicQuery: '', musicClientDraft: '', musicYouTubeDraft: '',
  deckDraft: null, deckEditing: false, deckImportOpen: false, deckImportText: '',
  resetDraft: { step: 0, wentWell: '', canWait: '', next: '' },
  searchQuery: '',
  notesFilter: 'all', webCategory: 'all', webQuery: '', moneyCategory: '', bookSelected: '', scoreDay: null, scoreDaySetOn: null, dayPlanOverslept: false,
  review: null, pendingLevelUp: null, pendingFocusDone: null, newPRs: null, modalTrigger: null, focusRoomOpen: false,
  sync: syncStatus(), syncDraft: { step: 'email', email: '', code: '' }, syncNotice: '', syncBackupAvailable: !!getSyncBackup(),
  modal: null
});
let ui = freshUi();
let jarvis = null;
let syncRedrawHook = null;
let focusRoomTrigger = null;

const appEl = document.getElementById('app');
const modalRoot = document.getElementById('modal-root');
const toastRoot = document.getElementById('toast-root');

/* ============================================================
   THEME + RENDER
   ============================================================ */
function applyTheme() {
  const p = state.profile || {};
  const theme = THEMES.find((t) => t.id === p.theme) || THEMES[0];
  document.documentElement.dataset.theme = theme.id;
  const rootStyle = document.documentElement.style;
  if (p.accent) {
    rootStyle.setProperty('--accent', p.accent);
    rootStyle.setProperty('--accent-ink', isLightHex(p.accent) ? '#2b211b' : '#fffaf4');
  } else {
    rootStyle.removeProperty('--accent');
    rootStyle.removeProperty('--accent-ink');
  }
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', theme.hex);
  if (p.background) {
    document.body.classList.add('has-bg-photo');
    document.body.style.setProperty('--bg-photo', `url("${p.background}")`);
  } else {
    document.body.classList.remove('has-bg-photo');
    document.body.style.removeProperty('--bg-photo');
  }
}
function isLightHex(hex) {
  const h = String(hex || '').replace('#', '');
  if (h.length !== 6) return false;
  const r = parseInt(h.slice(0, 2), 16), g = parseInt(h.slice(2, 4), 16), b = parseInt(h.slice(4, 6), 16);
  return (0.299 * r + 0.587 * g + 0.114 * b) > 165;
}

let scoreCountRaf = 0;
let scoreAnimSig = '';
function animateScoreNumber() {
  if (scoreCountRaf) { cancelAnimationFrame(scoreCountRaf); scoreCountRaf = 0; }
  const el = document.querySelector('[data-score-num]');
  if (!el) { scoreAnimSig = ''; return; }
  const card = el.closest('[data-score-card]');
  const target = Math.max(0, Math.min(100, Number(el.dataset.scoreNum) || 0));
  const ring = card ? card.querySelector('.score-ring-fill') : null;
  // Only count up and sweep the ring when the day or score really changed.
  // A re-render for an unrelated tap keeps the finished dial still.
  const sig = `${card ? card.dataset.scoreSelected || '' : ''}:${target}`;
  if (sig === scoreAnimSig) {
    el.textContent = String(target);
    if (ring) ring.style.animation = 'none';
    return;
  }
  scoreAnimSig = sig;
  const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduce) { el.textContent = String(target); if (ring) ring.style.animation = 'none'; return; }
  const start = performance.now();
  const dur = 850;
  el.textContent = '0';
  const step = (now) => {
    const k = Math.min(1, (now - start) / dur);
    const eased = 1 - Math.pow(1 - k, 3);
    el.textContent = String(Math.round(target * eased));
    if (k < 1) scoreCountRaf = requestAnimationFrame(step); else scoreCountRaf = 0;
  };
  scoreCountRaf = requestAnimationFrame(step);
}

function scoreSelectedDay() {
  const today = todayKey();
  if (ui.scoreDaySetOn !== today) return today;
  const k = String(ui.scoreDay || '');
  return /^\d{4}-\d{2}-\d{2}$/.test(k) && k <= today ? k : today;
}

function ensureGlideVisible() {
  const track = appEl.querySelector('.cal-glide-track');
  const picked = track && track.querySelector('.glide-day.selected');
  if (!track || !picked || track.scrollWidth <= track.clientWidth + 1) return;
  const g = picked.getBoundingClientRect(), t = track.getBoundingClientRect();
  const pad = 8;
  if (g.left >= t.left + pad && g.right <= t.right - pad) return;
  const target = Math.max(0, Math.min(track.scrollWidth - track.clientWidth, track.scrollLeft + (g.left + g.width / 2) - (t.left + t.width / 2)));
  track.scrollLeft = target;
}

function renderApp(opts = {}) {
  const preserveScroll = opts.preserveScroll && !opts.scrollTop;
  const y = window.scrollY;
  const prevDayPlan = appEl.querySelector('[data-dayplan-scroll]');
  const dayPlanScrollTop = prevDayPlan ? prevDayPlan.scrollTop : null;
  const content = renderView(state, ui);
  appEl.innerHTML = renderShell(state, ui, content);
  applyTheme();
  mountHeroArt();
  animateScoreNumber();
  syncDayPlanDom(dayPlanScrollTop);
  document.title = `${VIEW_TITLES[ui.view] || 'Today'} · ${APP_NAME}`;
  if (opts.scrollTop) window.scrollTo(0, 0);
  else if (preserveScroll) window.scrollTo(0, y);
  if (ui.view === 'calendar') ensureGlideVisible();
  updateTimerDom();
  if (ui.focusRoomOpen) updateFocusRoomDom();
  syncYouTubeOverlay();
}

function navigate(view, opts = {}) {
  if (!VIEW_TITLES[view]) view = 'today';
  stopBreathingRuntime(false);
  const pendingFocus = ui.pendingFocusDone;
  ui.pendingFocusDone = null;
  ui.view = view;
  if (view === 'study') prefetchBioCourse();
  if (view === 'music') preloadYouTubeApi().catch(() => {});
  ui.moreOpen = false;
  ui.newPRs = null;
  if (view === 'journal') {
    if (opts.mood) ui.journalMoodPreset = Number(opts.mood);
    ensureJournalDraft();
  }
  if (view === 'calendar' && opts.date) { ui.calSelected = opts.date; ui.calCursor = opts.date; }
  if (view === 'money' && opts.month) setMoneyMonth(opts.month);
  ui.modal = null;
  ui.review = null;
  renderModal();
  renderApp({ scrollTop: true });
  if (pendingFocus) setTimeout(() => showFocusDone(pendingFocus), 320);
}

/* ============================================================
   MODALS
   ============================================================ */
function openModal(config) {
  if (config.type === 'book') { ui.bookPdfDraft = null; ui.bookPdfRemove = false; }
  if (config.type === 'deck') { ui.deckImportOpen = false; ui.deckImportText = ''; }
  if (!ui.modal) {
    if (config && config.trigger) ui.modalTrigger = config.trigger;
    else if (document.activeElement && document.activeElement !== document.body) ui.modalTrigger = document.activeElement;
  }
  ui.modal = config;
  renderModal();
  const focusTarget = modalRoot.querySelector('[data-autofocus], .modal-card input:not([type="hidden"]):not([type="file"]):not([type="radio"]):not([type="checkbox"]), .modal-card textarea, .modal-card select, .modal-card .review-card, .modal-card .import-dropzone');
  if (focusTarget) setTimeout(() => { try { focusTarget.focus({ preventScroll: true }); } catch { /* noop */ } }, 40);
}
function restoreModalTrigger(trigger, widgetsFallback = false) {
  setTimeout(() => {
    let target = trigger && document.contains(trigger) ? trigger : null;
    // If the trigger was an empty-state Choose widgets card that reset removed, land on the page picker button.
    if (!target && widgetsFallback) target = document.querySelector('.view-root .page-widgets-btn') || document.querySelector('.view-root [data-action="open-today-widgets"]');
    if (target) { try { target.focus({ preventScroll: true }); } catch { /* noop */ } }
  }, 30);
}
function dismissModal() {
  const fromWidgets = isWidgetsModal(ui.modal);
  const trigger = ui.modalTrigger;
  ui.modalTrigger = null;
  ui.modal = null;
  ui.review = null;
  renderModal();
  restoreModalTrigger(trigger, fromWidgets);
  if (syncRedrawHook) syncRedrawHook();
}
function closeModal() {
  const pendingFocus = ui.pendingFocusDone;
  ui.pendingFocusDone = null;
  const pending = ui.pendingLevelUp;
  ui.pendingLevelUp = null;
  const wasReview = ui.modal?.type === 'review';
  const fromWidgets = isWidgetsModal(ui.modal);
  const trigger = ui.modalTrigger;
  ui.modalTrigger = null;
  ui.modal = null;
  ui.review = null;
  renderModal();
  if (wasReview) renderApp({ preserveScroll: true });
  if (pendingFocus) setTimeout(() => showFocusDone(pendingFocus), 280);
  else if (pending) setTimeout(() => showLevelUp(pending), 280);
  else restoreModalTrigger(trigger, fromWidgets);
  if (syncRedrawHook) syncRedrawHook();
}
const isWidgetsModal = (m) => !!m && (m.type === 'today-widgets' || m.type === 'widgets');
const isViewKey = (view) => typeof view === 'string' && Object.prototype.hasOwnProperty.call(VIEW_WIDGETS, view);
function renderModal() {
  if (!ui.modal) {
    modalRoot.innerHTML = '';
    document.body.classList.remove('modal-open');
    syncYouTubeOverlay();
    return;
  }
  document.body.classList.add('modal-open');
  const prevCard = modalRoot.querySelector('.modal-card');
  let keepFocus = null, keepScroll = 0;
  if (prevCard && isWidgetsModal(ui.modal)) {
    const active = document.activeElement;
    const list = prevCard.querySelector('.today-widget-list');
    if (list) keepScroll = list.scrollTop;
    if (active && prevCard.contains(active)) keepFocus = { action: active.getAttribute('data-action'), widget: active.getAttribute('data-widget') };
  }
  let html = '';
  const m = ui.modal;
  const payload = m.payload || {};
  try {
    switch (m.type) {
      case 'custom': html = m.html; break;
      case 'quickadd': html = modalQuickAdd(); break;
      case 'search': html = modalSearch(state, ui.searchQuery || ''); break;
      case 'task': html = modalTask(payload.id ? state.tasks.find((t) => t.id === payload.id) : null, payload.defaults || {}); break;
      case 'event': html = modalEvent(payload.id ? state.events.find((e) => e.id === payload.id) : null, payload.defaults || {}); break;
      case 'habit': html = modalHabit(payload.id ? state.habits.find((h) => h.id === payload.id) : null); break;
      case 'workout': html = modalWorkout(ui.workoutDraft || {}, state.profile.weightUnit || 'kg', !!ui.workoutEditing); break;
      case 'import': html = modalImport(ui.importState); break;
      case 'deck': html = modalDeck(ui.deckDraft || { name: '', color: '#6c86a3', cards: [] }, !!ui.deckEditing, !!ui.deckImportOpen, ui.deckImportText || ''); break;
      case 'bill': html = modalBill(payload.id ? state.bills.find((b) => b.id === payload.id) : null, state.profile.currency); break;
      case 'ics-import': html = modalIcsImport(ui.icsImport); break;
      case 'big3': html = modalBig3(state); break;
      case 'today-widgets': html = modalTodayWidgets(state); break;
      case 'widgets': html = modalWidgets(state, m.view || 'today'); break;
      case 'install-help': html = modalInstallHelp(); break;
      case 'week-card': html = modalWeekCard(ui.weekCard); break;
      case 'study': html = modalStudy(); break;
      case 'timer-custom': html = modalTimerCustom(state.focusTimer.durations || {}); break;
      case 'review': html = ui.review ? modalReview(state, ui.review) : ''; break;
      case 'goal': html = modalGoal(payload.id ? state.goals.find((g) => g.id === payload.id) : null); break;
      case 'goal-progress': html = modalGoalProgress(state.goals.find((g) => g.id === payload.id), state.profile.currency); break;
      case 'book': html = modalBook(payload.id ? state.books.find((b) => b.id === payload.id) : null); break;
      case 'expense': html = modalExpense(payload.date || todayKey(), state.profile.currency); break;
      case 'budget': html = modalBudget(state.profile.currency); break;
      case 'note': html = modalNote(payload.id ? state.notes.find((n) => n.id === payload.id) : null); break;
      case 'web-link': html = modalWebLink(payload.id ? (state.webLinks || []).find((x) => x.id === payload.id) : null, payload.preset || {}); break;
      case 'trophies': html = modalTrophies(state); break;
      case 'reset': html = modalReset(ui.resetDraft); break;
      case 'confirm': html = modalConfirm(m); break;
      case 'photo': {
        const w = state.workouts.find((x) => x.id === payload.id);
        if (w) html = modalPhoto(w);
        break;
      }
      default: html = '';
    }
  } catch (err) {
    console.error('Meadow modal error', err);
    html = modalShell(`<div class="confirm-modal"><h2 id="modal-title" class="serif">Something went wrong</h2><p>The dialog could not be opened. Please close it and try again.</p><div class="modal-actions center"><button class="btn btn-primary" data-action="close-modal">Close</button></div></div>`);
  }
  if (!html) { ui.modal = null; modalRoot.innerHTML = ''; document.body.classList.remove('modal-open'); syncYouTubeOverlay(); return; }
  modalRoot.innerHTML = html;
  bindModalDom();
  if (isWidgetsModal(ui.modal)) {
    const list = modalRoot.querySelector('.today-widget-list');
    if (list) list.scrollTop = keepScroll;
    if (keepFocus) {
      let target = null;
      if (keepFocus.widget) target = modalRoot.querySelector(`.today-widget-list [data-widget="${keepFocus.widget}"]`);
      if (!target && keepFocus.action) target = modalRoot.querySelector(`.today-widget-actions [data-action="${keepFocus.action}"]:not([disabled])`);
      if (!target) target = modalRoot.querySelector('.today-widget-actions [data-action="close-modal"]');
      if (target) { try { target.focus({ preventScroll: true }); } catch { /* noop */ } }
    }
  }
  syncYouTubeOverlay();
}

function bindModalDom() {
  const dz = modalRoot.querySelector('#import-dropzone');
  if (dz) {
    const stop = (e) => { e.preventDefault(); e.stopPropagation(); };
    ['dragenter', 'dragover'].forEach((ev) => dz.addEventListener(ev, (e) => { stop(e); dz.classList.add('dragging'); }));
    ['dragleave', 'dragend'].forEach((ev) => dz.addEventListener(ev, (e) => { stop(e); dz.classList.remove('dragging'); }));
    dz.addEventListener('drop', (e) => {
      stop(e); dz.classList.remove('dragging');
      const file = e.dataTransfer?.files?.[0];
      if (file) handleImportFile(file);
    });
  }
}

/* ============================================================
   FEEDBACK: TOASTS, FLOATING XP, CONFETTI, LEVEL UP
   ============================================================ */
function toast(message, iconName = 'sparkle', tone = '', action = null) {
  if (!toastRoot) return;
  while (toastRoot.children.length >= 4) toastRoot.firstElementChild.remove();
  const el = document.createElement('div');
  el.className = `toast ${tone}`;
  el.innerHTML = `<span class="toast-ico">${icon(iconName, 'ic-sm')}</span><span>${esc(message)}</span>${action ? `<button type="button" class="toast-action">${esc(action.label || 'Undo')}</button>` : ''}`;
  el.addEventListener('click', (e) => {
    const btn = e.target.closest?.('.toast-action');
    if (btn && action) {
      e.stopPropagation();
      el.remove();
      try { action.onClick(); } catch (err) { console.error('Meadow toast action error', err); }
      return;
    }
    el.remove();
  });
  toastRoot.appendChild(el);
  const life = action ? 7000 : 3600;
  setTimeout(() => { el.classList.add('leaving'); setTimeout(() => el.remove(), 320); }, life);
}

function anchorRect(el) {
  if (el && el.getBoundingClientRect) {
    const r = el.getBoundingClientRect();
    if (r.width || r.height) return { left: r.left + r.width / 2, top: r.top, right: r.right, bottom: r.bottom };
  }
  return null;
}
function floatXp(amount, anchor) {
  if (!amount) return;
  const el = document.createElement('div');
  el.className = 'xp-float';
  el.textContent = `+${amount} XP`;
  let x = window.innerWidth / 2, y = 80;
  if (anchor) { x = clamp(anchor.left, 50, window.innerWidth - 50); y = Math.max(30, anchor.top - 6); }
  else {
    const xpEl = document.getElementById('topbar-xp');
    if (xpEl) { const r = xpEl.getBoundingClientRect(); x = r.left + r.width / 2; y = r.bottom; }
  }
  el.style.left = `${x}px`; el.style.top = `${y}px`;
  el.style.transform = 'translate(-50%, 0)';
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 1350);
}

function showLevelUp(index) {
  const lv = LEVELS[index];
  if (!lv) return;
  if (ui.modal) { ui.pendingLevelUp = index; return; }
  confetti();
  openModal({
    type: 'custom',
    html: modalShell(`<div class="levelup-card">
      <div class="levelup-burst">${icon(lv.icon)}</div>
      <span class="eyebrow">A new bloom · Level ${index + 1}</span>
      <h2 id="modal-title" class="serif">${esc(lv.name)}</h2>
      <p>${esc(lv.blurb)} You reached level ${index + 1} by showing up for the little things.</p>
      <div class="levelup-xp">${icon('sparkle', 'ic-sm')} ${fmtNum(state.xp)} XP and growing</div>
      <button class="btn btn-primary btn-block" data-action="close-modal">Keep tending</button>
    </div>`, { size: 'sm' })
  });
}

/* ============================================================
   XP + ACTION ENGINE
   ============================================================ */
function perform(mutator, opts = {}) {
  const prevTrophies = new Set(unlockedTrophies(state));
  const prevLevel = getLevelInfo(state.xp).index;
  const itemsBefore = snapshotItems(state);
  if (typeof mutator === 'function') mutator(state);
  recordDeletions(itemsBefore, state);
  let tokenEarned = false;
  if (opts.active) tokenEarned = touchActiveDay(state).tokenEarned;
  let awarded = 0;
  if (opts.xp && opts.xp > 0 && opts.key && !state.xpLog[opts.key]) {
    state.xpLog[opts.key] = opts.xp;
    state.xp = Math.max(0, Number(state.xp) || 0) + opts.xp;
    awarded = opts.xp;
  }
  reconcileStreak(state);
  const saved = saveState(state);
  if (!saved) toast('Storage is full — try removing a background photo or workout image.', 'info');
  enablePush();
  if (opts.render !== false) renderApp({ preserveScroll: true });
  if (awarded) floatXp(awarded, opts.anchor || null);
  const newLevel = getLevelInfo(state.xp).index;
  if (newLevel > prevLevel) {
    confetti();
    if (opts.deferLevelUp) ui.pendingLevelUp = newLevel;
    else setTimeout(() => showLevelUp(newLevel), 420);
  }
  if (tokenEarned && !opts.silent) setTimeout(() => toast(`You earned a day off — ${state.freeDays} saved for a softer day.`, 'moon'), 520);
  if (!opts.noTrophies) {
    const newTrophies = unlockedTrophies(state).filter((id) => !prevTrophies.has(id));
    newTrophies.forEach((id, i) => {
      const t = TROPHIES.find((x) => x.id === id);
      if (t) setTimeout(() => toast(`Trophy unlocked · ${t.title}`, 'trophy'), 780 + i * 900);
    });
  }
  return { awarded, newLevel, prevLevel, tokenEarned };
}

/** Save a change made outside perform() and tell sync about it. */
function commitLocal() {
  const ok = saveState(state);
  enablePush();
  return ok;
}

/** Remove one item and offer a short Undo in the toast. Undo puts the item
 *  back with a fresh edit time and clears its deletion mark, so sync keeps it. */
function removeWithUndo(collection, id, message, iconName) {
  const list = state[collection] || [];
  const index = list.findIndex((x) => x.id === id);
  if (index < 0) return;
  const item = JSON.parse(JSON.stringify(list[index]));
  perform((s) => { s[collection] = s[collection].filter((x) => x.id !== id); });
  toast(message, iconName, '', {
    label: 'Undo',
    onClick: () => {
      perform((s) => {
        const key = `${collection}:${item.id}`;
        const mark = Number(s.tombstones?.[key]) || 0;
        if (!s[collection].some((x) => x.id === item.id)) {
          const at = Math.min(index, s[collection].length);
          s[collection].splice(at, 0, { ...item, updatedAt: Math.max(Date.now(), mark + 1) });
        }
        if (s.tombstones) delete s.tombstones[key];
      }, { silent: true, noTrophies: true });
      toast('Put back.', 'undo');
    }
  });
}

/** Take a next repeat back out when its missed copy is put back. */
function removeUntouchedNext(s, nextId) {
  if (!nextId) return;
  const n = (s.tasks || []).find((x) => x.id === nextId);
  if (n && !n.done && !n.top3Date && !n.updatedAt) s.tasks = s.tasks.filter((x) => x.id !== nextId);
}

/** Set a to-do aside as missed: it leaves the open list without counting as
 *  done. Repeating to-dos still get their next date. Undo puts it back. */
function markTaskMissed(id, anchorEl) {
  const t = (state.tasks || []).find((x) => x.id === id);
  if (!t || t.done) return;
  const anchor = anchorRect(anchorEl);
  const original = JSON.parse(JSON.stringify(t));
  const rec = TASK_RECURRENCE[t.recurrence] ? t.recurrence : '';
  let nextTask = null;
  if (rec) {
    const already = t.nextId ? state.tasks.some((x) => x.id === t.nextId) : false;
    const due = already ? null : nextRecurringDue(t.due, rec);
    if (due) {
      nextTask = {
        id: uid('t'), title: t.title, due, time: t.time || '', end: t.end || '', category: t.category || 'personal',
        priority: t.priority || 'medium', notes: t.notes || '', done: false, createdAt: Date.now(), recurrence: rec
      };
    }
  }
  const now = Date.now();
  const missed = JSON.parse(JSON.stringify(t));
  missed.missedAt = now;
  missed.updatedAt = now;
  delete missed.completedAt;
  if (nextTask) missed.nextId = nextTask.id;
  let undone = false;
  perform((s) => {
    s.tasks = (s.tasks || []).filter((x) => x.id !== id);
    s.missedTasks = s.missedTasks || [];
    s.missedTasks.unshift(missed);
    if (s.focusTimer && s.focusTimer.taskId === id) s.focusTimer.taskId = null;
    if (nextTask) s.tasks.push(nextTask);
  }, { anchor });
  toast('To-do marked as missed. It will not count as done.', 'missed', '', {
    label: 'Undo',
    onClick: () => {
      undone = true;
      perform((s) => {
        s.missedTasks = (s.missedTasks || []).filter((x) => x.id !== id);
        const key = `tasks:${id}`;
        const mark = Number(s.tombstones?.[key]) || 0;
        if (!s.tasks.some((x) => x.id === id)) {
          s.tasks.unshift({ ...original, updatedAt: Math.max(Date.now(), mark + 1) });
        }
        if (s.tombstones) delete s.tombstones[key];
        if (nextTask) removeUntouchedNext(s, nextTask.id);
      }, { silent: true, noTrophies: true });
      toast('Put back on your list.', 'undo');
    }
  });
  if (nextTask) {
    setTimeout(() => {
      if (!undone) toast(`Repeats ${TASK_RECURRENCE[rec].toLowerCase()} · next on ${fmtDate(nextTask.due, { month: 'short', day: 'numeric' })}.`, 'todo');
    }, 560);
  }
}

/** Move one to-do from the missed list back to the open list. */
function restoreMissedTask(id) {
  const list = state.missedTasks || [];
  const index = list.findIndex((x) => x.id === id);
  if (index < 0) return false;
  const item = JSON.parse(JSON.stringify(list[index]));
  const nextId = item.nextId || '';
  delete item.missedAt;
  delete item.updatedAt;
  if (ui.taskFilter === 'missed' && list.length <= 1) ui.taskFilter = 'all';
  perform((s) => {
    s.missedTasks = (s.missedTasks || []).filter((x) => x.id !== id);
    const key = `tasks:${id}`;
    const mark = Number(s.tombstones?.[key]) || 0;
    if (!s.tasks.some((x) => x.id === id)) {
      s.tasks.splice(Math.min(index, s.tasks.length), 0, { ...item, done: false, completedAt: null, updatedAt: Math.max(Date.now(), mark + 1) });
    }
    if (s.tombstones) delete s.tombstones[key];
    removeUntouchedNext(s, nextId);
  }, { silent: true, noTrophies: true });
  return true;
}

/* ============================================================
   QUICK PREVIEW + JOURNAL
   ============================================================ */
function updateQuickPreview(input) {
  const preview = input.closest('form')?.querySelector('.quick-preview') || document.getElementById('quick-preview');
  if (!preview) return;
  const text = input.value.trim();
  if (!text) { preview.hidden = true; preview.innerHTML = ''; return; }
  const p = parseQuickCapture(text);
  const dueChip = p.due ? `<span class="qp-chip">${icon('calendar', 'ic-xs')} ${esc(relativeDay(p.due))}${p.due !== todayKey() && relativeDay(p.due).length <= 6 ? '' : `, ${esc(fmtDate(p.due, { month: 'short', day: 'numeric' }))}`}</span>` : `<span class="qp-chip">${icon('leaf', 'ic-xs')} Someday</span>`;
  const timeChip = p.time ? `<span class="qp-chip">${icon('clock', 'ic-xs')} ${esc(timeRange(p.time, p.end || ''))}</span>` : '';
  const prioChip = p.priority === 'high' ? `<span class="qp-chip prio high">${icon('flame', 'ic-xs')} High priority</span>` : p.priority === 'low' ? `<span class="qp-chip">Low priority</span>` : '';
  preview.hidden = false;
  preview.innerHTML = `<span class="qp-label">Meadow hears</span>${dueChip}${timeChip}${catPill(p.category, TASK_CATEGORIES)}${prioChip}<span class="qp-title">“${esc(p.title)}”</span>`;
}

function journalPromptForToday() {
  const prompts = ['What made today feel lighter?', 'What is one thing you want to remember?', 'Where did you give yourself grace today?', 'What are you looking forward to?', 'What is taking up space in your head?', 'What was a quiet, good moment today?'];
  return prompts[new Date().getDate() % prompts.length];
}
function ensureJournalDraft() {
  const today = todayKey();
  const existing = (state.journal || []).find((j) => j.date === today);
  if (!ui.journalDraft || ui.journalDraft.date !== today) {
    ui.journalDraft = {
      date: today,
      mood: existing?.mood || ui.journalMoodPreset || 3,
      energy: existing?.energy || 3,
      text: existing?.text || '',
      gratitude: existing?.gratitude || '',
      prompt: existing?.prompt || journalPromptForToday()
    };
  } else if (ui.journalMoodPreset && !existing) {
    ui.journalDraft.mood = ui.journalMoodPreset;
  }
  ui.journalMoodPreset = null;
}

/* ============================================================
   TASKS / EVENTS / CALENDAR
   ============================================================ */
function addParsedTask(text, anchor) {
  const parsed = parseQuickCapture(text);
  if (!parsed.title) return null;
  const task = { id: uid('t'), title: parsed.title, due: parsed.due, time: parsed.time, end: parsed.end || '', category: parsed.category, priority: parsed.priority, notes: '', done: false, createdAt: Date.now() };
  perform((s) => { s.tasks.push(task); }, { anchor });
  toast(`Added: ${task.title}${task.due ? ` · ${relativeDay(task.due)}` : ''}`, 'todo');
  return task;
}

function addEventFromText(text, anchor) {
  const raw = String(text || '').trim();
  if (!raw) return null;
  const parsed = parseQuickCapture(raw);
  if (!parsed.title) return null;
  const date = parsed.due || todayKey();
  const start = parsed.time || '';
  const end = start ? (parsed.end || minutesToTime(Math.min(23 * 60 + 59, timeToMinutes(start) + 60))) : '';
  const event = {
    id: uid('e'), title: parsed.title, date, start, end,
    category: CATEGORY_META[parsed.category] ? parsed.category : 'personal', location: '', notes: ''
  };
  ui.calSelected = date;
  if (ui.view === 'calendar') {
    if ((ui.calMode || 'month') === 'week') {
      if (!weekKeys(parseDateKey(ui.calCursor || date)).includes(date)) ui.calCursor = date;
    } else if (String(ui.calCursor || '').slice(0, 7) !== date.slice(0, 7)) ui.calCursor = date;
  }
  perform((s) => { s.events.push(event); }, { anchor });
  toast(`Added to your calendar · ${relativeDay(date)}${start ? ` · ${timeLabel(start)}` : ''}`, 'calendar');
  return event;
}

/* ============================================================
   DAY PLAN (Today's minute-by-minute schedule)
   ============================================================ */
/** Add a to-do for today from the Day plan add box. Timed to-dos become blocks on the timeline. */
function addDayTodo(data, opts = {}) {
  const title = String(data.title || '').trim().slice(0, 120);
  if (!title) return null;
  const nowMs = Date.now();
  const rawMins = Math.round(Number(data.mins) || 0);
  let mins = clamp(rawMins > 0 ? rawMins : 30, 5, 600);
  let start = '';
  let end = '';
  if (validPlanTime(data.start)) {
    const sMin = timeToMinutes(String(data.start));
    if (sMin < 23 * 60 + 59) {
      let eMin = validPlanTime(data.end) ? timeToMinutes(String(data.end)) : 0;
      if (eMin <= sMin) eMin = Math.min(23 * 60 + 59, sMin + mins);
      start = minutesToTime(sMin);
      end = minutesToTime(eMin);
      mins = clamp(eMin - sMin, 5, 600);
    }
  }
  const task = {
    id: uid('t'), title, due: todayKey(), time: start, end, mins,
    category: TASK_CATEGORIES[data.category] ? data.category : 'personal',
    priority: 'medium', notes: '', done: false, createdAt: nowMs, updatedAt: nowMs
  };
  perform((s) => { if (!Array.isArray(s.tasks)) s.tasks = []; s.tasks.push(task); }, { anchor: opts.anchor });
  if (start) toast(`Added to today: ${title} · ${timeRange(start, end)}`, 'calendar');
  else toast(`Added to today: ${title} · ${fmtDur(mins)}, no time yet. Tap Optimize my day to place it.`, 'clock');
  return task;
}

/** Rebuild today's open to-dos around calendar events. Used by Optimize, Overslept and shifts. */
function runPlanRebuild(opts = {}) {
  const today = todayKey();
  const now = new Date();
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const nowUp = roundUp5(nowMin);
  const all = Array.isArray(state.tasks) ? state.tasks : [];
  const isOpenToday = (t) => !!(t && t.due === today && !t.done);
  let flex = all.filter(isOpenToday);
  if (!flex.length) { toast('Add a to-do first — try “Bio HW 1pm–2pm”.', 'calendar'); return null; }
  // Take the time off a to-do but keep how long it takes, so it still shows a length in Anytime today.
  const clearSpan = (t, nowMs) => {
    const sp = todoSpan(t);
    if (sp) t.mins = clamp(Math.round(sp.e - sp.s), 5, 600);
    if (t.time || t.end) { t.time = ''; t.end = ''; t.updatedAt = nowMs; }
  };
  let skipped = 0;
  const skippedIds = [];
  if (opts.skipBefore != null) {
    const cutoff = Number(opts.skipBefore);
    const keep = [];
    for (const t of flex) {
      const sp = todoSpan(t);
      if (sp && sp.e <= cutoff) { skipped++; skippedIds.push(t.id); continue; }
      keep.push(t);
    }
    flex = keep;
    if (!flex.length) {
      const nowMs = Date.now();
      perform((s) => {
        for (const t of s.tasks || []) if (t && skippedIds.includes(t.id)) clearSpan(t, nowMs);
      });
      toast(`Skipped ${skipped} missed to-do${skipped === 1 ? '' : 's'}. They are back in Anytime today — add something new when you are ready.`, 'sunrise');
      return null;
    }
  }
  // Timed to-dos keep their order; untimed ones follow in the order they were added.
  flex.sort((a, b) => {
    const sa = todoSpan(a)?.s;
    const sb = todoSpan(b)?.s;
    if (sa != null && sb != null) return sa - sb;
    if (sa != null) return -1;
    if (sb != null) return 1;
    return (Number(a.createdAt) || 0) - (Number(b.createdAt) || 0);
  });
  const fixed = planObstacles(state, today);
  const latestFixedEnd = fixed.reduce((m, iv) => Math.max(m, iv.e), 0);
  const endMin = Math.max(PLAN_DAY_END, latestFixedEnd, Math.min(1439, nowUp + 30));
  let startMin;
  if (opts.startMin != null) {
    startMin = Math.max(roundUp5(Number(opts.startMin) || 0), nowUp);
  } else if (opts.shiftMins) {
    const starts = flex.map((t) => todoSpan(t)?.s).filter((n) => typeof n === 'number');
    const base = starts.length ? Math.min(...starts) : nowUp;
    startMin = Math.max(nowUp, base + Math.round(Number(opts.shiftMins) || 0));
  } else {
    startMin = defaultPlanStart({ tasks: flex, nowMin });
  }
  startMin = Math.max(0, Math.min(1439, Math.round(startMin)));
  const res = planDay({ tasks: flex, fixed, startMin, endMin });
  const placedById = new Map(res.placed.map((p) => [p.id, p]));
  const nowMs = Date.now();
  perform((s) => {
    for (const t of s.tasks || []) {
      if (!t) continue;
      if (skippedIds.includes(t.id)) { clearSpan(t, nowMs); continue; }
      if (!isOpenToday(t)) continue;
      const p = placedById.get(t.id);
      if (p) {
        t.time = minutesToTime(p.s);
        t.end = minutesToTime(p.e);
        t.mins = p.mins;
      } else {
        clearSpan(t, nowMs);
      }
      t.updatedAt = nowMs;
    }
  });
  toast(rebuildMessage(res, { skipped, endMin }), 'sparkle');
  if (res.summary.startMin != null) scrollDayPlanToMin(res.summary.startMin, { smooth: true });
  return res;
}

function updateSearchResultsDom() {
  const box = document.getElementById('search-results');
  if (!box) return;
  box.innerHTML = searchResultsHtml(state, ui.searchQuery || '');
  const hasQuery = !!(ui.searchQuery || '').trim();
  modalRoot.querySelectorAll('.search-add').forEach((btn) => { btn.disabled = !hasQuery; });
}

/** Open a saved site in a new tab. Returns the safe link, or null if it is not valid. */
function openWebUrl(raw) {
  const safe = normalizeWebUrl(raw);
  if (!safe) return null;
  try {
    const a = document.createElement('a');
    a.href = safe;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    a.remove();
  } catch { /* the browser may block the tab, but the link itself is safe */ }
  return safe;
}

function openSearchResult(kind, id) {
  const trigger = ui.modalTrigger;
  const reopen = (config) => { dismissModal(); openModal(config); ui.modalTrigger = trigger; };
  const has = (list) => (list || []).some((x) => x.id === id);
  const editors = { task: ['tasks', 'task'], event: ['events', 'event'], habit: ['habits', 'habit'], goal: ['goals', 'goal'], note: ['notes', 'note'], bill: ['bills', 'bill'] };
  if (editors[kind]) {
    const [collection, type] = editors[kind];
    if (has(state[collection])) reopen({ type, payload: { id } });
    return;
  }
  if (kind === 'workout') {
    const w = (state.workouts || []).find((x) => x.id === id);
    if (!w) return;
    dismissModal(); openWorkoutModal(w); ui.modalTrigger = trigger;
    return;
  }
  if (kind === 'deck') {
    const deck = (state.decks || []).find((x) => x.id === id);
    if (!deck) return;
    ui.deckEditing = true;
    ui.deckDraft = { id: deck.id, name: deck.name, color: deck.color || '#6c86a3', cards: (deck.cards || []).map((c) => ({ ...c })) };
    reopen({ type: 'deck' });
    return;
  }
  if (kind === 'book') {
    const book = (state.books || []).find((b) => b.id === id);
    if (!book) return;
    dismissModal();
    if (book.pdf) openBookForReading(book.id); else { openModal({ type: 'book', payload: { id } }); ui.modalTrigger = trigger; }
    return;
  }
  if (kind === 'journal') {
    const entry = (state.journal || []).find((j) => j.id === id);
    if (!entry) return;
    dismissModal();
    navigate('journal');
    if (entry.date !== todayKey()) {
      requestAnimationFrame(() => {
        const el = document.getElementById(`journal-entry-${id}`);
        if (!el) return;
        el.scrollIntoView({ block: 'center', behavior: 'smooth' });
        el.classList.add('search-hit');
        setTimeout(() => el.classList.remove('search-hit'), 2200);
      });
    }
    return;
  }
  if (kind === 'expense') {
    const exp = (state.expenses || []).find((e) => e.id === id);
    if (!exp) return;
    dismissModal();
    const month = String(exp.date || '').slice(0, 7);
    ui.moneyCategory = '';
    navigate('money', month ? { month } : undefined);
  }
  if (kind === 'study') {
    if (!has(state.studySessions)) return;
    dismissModal();
    navigate('study');
    return;
  }
  if (kind === 'setting') {
    dismissModal();
    navigate('settings');
  }
  if (kind === 'web') {
    const link = (state.webLinks || []).find((x) => x.id === id);
    if (!link) return;
    dismissModal();
    openWebUrl(link.url);
  }
}

function shiftCalendar(delta) {
  const cursor = parseDateKey(ui.calCursor || todayKey());
  const selected = parseDateKey(ui.calSelected || dateKey(cursor));
  if ((ui.calMode || 'month') === 'month') {
    const next = new Date(cursor.getFullYear(), cursor.getMonth() + delta, 1, 12);
    const lastDay = new Date(next.getFullYear(), next.getMonth() + 1, 0, 12).getDate();
    ui.calCursor = dateKey(next);
    ui.calSelected = dateKey(new Date(next.getFullYear(), next.getMonth(), Math.min(selected.getDate(), lastDay), 12));
  } else {
    const start = startOfWeek(cursor);
    const inWeek = startOfWeek(selected).getTime() === start.getTime();
    const offset = inWeek ? Math.round((selected.getTime() - start.getTime()) / 86400000) : (cursor.getDay() + 6) % 7;
    const nextStart = addDays(start, delta * 7);
    ui.calCursor = dateKey(addDays(cursor, delta * 7));
    ui.calSelected = dateKey(addDays(nextStart, offset));
  }
  renderApp({ preserveScroll: true });
}

function handleDragStart(e) {
  const chip = e.target.closest?.('.event-chip');
  if (!chip) return;
  e.dataTransfer.setData('text/plain', chip.dataset.eventId);
  e.dataTransfer.effectAllowed = 'move';
  setTimeout(() => chip.classList.add('dragging'), 0);
}
function handleDragOver(e) {
  const cell = e.target.closest?.('[data-drop-date]');
  if (!cell) return;
  e.preventDefault();
  e.dataTransfer.dropEffect = 'move';
  appEl.querySelectorAll('[data-drop-date].drag-over').forEach((c) => { if (c !== cell) c.classList.remove('drag-over'); });
  cell.classList.add('drag-over');
}
function handleDrop(e) {
  const cell = e.target.closest?.('[data-drop-date]');
  if (!cell) return;
  e.preventDefault();
  const id = e.dataTransfer.getData('text/plain');
  const ev = state.events.find((x) => x.id === id);
  document.querySelectorAll('.drag-over').forEach((c) => c.classList.remove('drag-over'));
  document.querySelectorAll('.event-chip.dragging').forEach((c) => c.classList.remove('dragging'));
  if (!ev || !id || ev.date === cell.dataset.dropDate) return;
  const oldDate = ev.date;
  const newDate = cell.dataset.dropDate;
  perform(() => { ev.date = newDate; ui.calSelected = newDate; });
  toast(`Moved “${ev.title}” to ${fmtDate(newDate, { month: 'short', day: 'numeric' })}`, 'calendar');
}

/* ============================================================
   FILES: WORKOUT IMPORT, PHOTOS, BACKGROUND, BACKUP
   ============================================================ */
function isStandaloneMode() {
  try {
    return (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || window.navigator.standalone === true;
  } catch { return false; }
}

function handleIcsFile(file) {
  if (!file) return;
  const name = file.name || 'calendar.ics';
  if (file.size > 5 * 1024 * 1024) { toast('That calendar file is larger than 5 MB. Try exporting a smaller date range.', 'info'); return; }
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const res = parseIcsEvents(String(reader.result || ''));
      const eventKey = (e) => `${String(e.title || '').trim().toLowerCase()}|${e.date}|${String(e.start || '')}`;
      const existingKeys = new Set((state.events || []).map(eventKey));
      const fresh = res.events.filter((ev) => !existingKeys.has(eventKey(ev)));
      const duplicates = res.events.length - fresh.length;
      const freshRecurring = fresh.filter((ev) => /Recurring event — added once/i.test(ev.notes || '')).length;
      if (!fresh.length) {
        const why = [
          duplicates ? `${duplicates} event${duplicates === 1 ? ' is' : 's are'} already in your calendar` : '',
          res.skipped ? `${res.skipped} entr${res.skipped === 1 ? 'y' : 'ies'} could not be read` : ''
        ].filter(Boolean).join(' and ');
        toast(why ? `Nothing new to import: ${why}.` : 'No events were found in that file.', 'calendar');
        return;
      }
      ui.icsImport = { fileName: name, events: fresh, skipped: res.skipped, duplicates, recurring: freshRecurring, total: res.total };
      openModal({ type: 'ics-import' });
    } catch (err) {
      console.error('ICS import error', err);
      toast('That file could not be read as a calendar (.ics) file.', 'info');
    }
  };
  reader.onerror = () => toast('That file could not be opened. Please try again.', 'info');
  reader.readAsText(file);
}

function handleImportFile(file) {
  if (!file) return;
  const name = file.name || 'workout';
  if (file.size > 2_000_000) {
    ui.importState = { fileName: name, error: 'This file is larger than 2 MB. Please choose a smaller file.' };
    renderModal(); return;
  }
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const res = parseWorkoutFile(name, String(reader.result || ''));
      ui.importState = { fileName: name, format: res.format, workouts: res.workouts };
    } catch (err) {
      ui.importState = { fileName: name, error: err.message || 'We could not read this file.' };
    }
    if (ui.modal?.type === 'import') { renderModal(); }
  };
  reader.onerror = () => {
    ui.importState = { fileName: name, error: 'This file could not be opened. Please try again.' };
    renderModal();
  };
  reader.readAsText(file);
}

function compressImage(file, maxSize = 1000, quality = 0.72) {
  return new Promise((resolve, reject) => {
    if (!file || !file.type || !file.type.startsWith('image/')) { reject(new Error('Please choose an image file.')); return; }
    if (file.size > 15 * 1024 * 1024) { reject(new Error('That image is larger than 15 MB. Please choose a smaller one.')); return; }
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        try {
          const scale = Math.min(1, maxSize / Math.max(img.width || 1, img.height || 1));
          const w = Math.max(1, Math.round((img.width || 1) * scale)), h = Math.max(1, Math.round((img.height || 1) * scale));
          const canvas = document.createElement('canvas'); canvas.width = w; canvas.height = h;
          const ctx = canvas.getContext('2d');
          ctx.fillStyle = '#f6efe6'; ctx.fillRect(0, 0, w, h);
          ctx.drawImage(img, 0, 0, w, h);
          resolve(canvas.toDataURL('image/jpeg', quality));
        } catch (err) { reject(new Error('That image could not be prepared.')); }
      };
      img.onerror = () => reject(new Error('That image could not be read.'));
      img.src = String(reader.result || '');
    };
    reader.onerror = () => reject(new Error('That file could not be opened.'));
    reader.readAsDataURL(file);
  });
}

function handleWorkoutPhoto(file) {
  if (!file) return;
  syncWorkoutDraftFromDom();
  compressImage(file, 1000, 0.72).then((dataUrl) => {
    if (ui.workoutDraft) ui.workoutDraft.photo = dataUrl;
    renderModal();
    toast('Photo attached to this workout.', 'camera');
  }).catch((err) => toast(err.message || 'Could not attach that image.', 'info'));
}

function handleBgFile(file) {
  if (!file) return;
  compressImage(file, 1800, 0.76).then((dataUrl) => {
    state.profile.background = dataUrl;
    state.profile.updatedAt = Date.now();
    const ok = commitLocal();
    if (!ok) { state.profile.background = ''; toast('That photo is too large to save. Try a smaller image.', 'info'); }
    else toast('Background photo added.', 'image');
    renderApp({ preserveScroll: true });
  }).catch((err) => toast(err.message || 'Could not add that photo.', 'info'));
}

function handleBackupFile(file) {
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const parsed = JSON.parse(String(reader.result || ''));
      const next = importStateFromBackup(parsed);
      if (!next) { toast('That file does not look like a Meadow backup.', 'info'); return; }
      saveSyncBackup(state);
      state = reconcileRestoredState(state, next);
      commitLocal();
      ui.syncBackupAvailable = true;
      ui = freshUi();
      ui.sync = syncStatus();
      ui.syncBackupAvailable = !!getSyncBackup();
      ui.journalDraft = null;
      if (jarvis) jarvis.clearHistory();
      renderApp({ scrollTop: true });
      pruneBookPdfs(new Set((state.books || []).filter((b) => b.pdf).map((b) => b.id))).catch(() => {});
      toast('Backup restored. Welcome back.', 'check');
    } catch { toast('That backup could not be read. Please check the file.', 'info'); }
  };
  reader.onerror = () => toast('That backup file could not be opened.', 'info');
  reader.readAsText(file);
}

function downloadBlob(content, type, filename) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/* ============================================================
   BOOK PDFs: UPLOAD + READER
   ============================================================ */
function showBookBusy(title, detail = '') {
  hideBookBusy();
  const el = document.createElement('div');
  el.id = 'book-busy';
  el.className = 'book-busy';
  el.setAttribute('role', 'status');
  el.setAttribute('aria-live', 'polite');
  el.innerHTML = `<div class="book-busy-card"><span class="reader-spinner" aria-hidden="true"></span><strong id="book-busy-title">${esc(title)}</strong><span id="book-busy-detail">${esc(detail)}</span></div>`;
  document.body.appendChild(el);
}
function setBookBusyText(title, detail = '') {
  const t = document.getElementById('book-busy-title');
  if (t) t.textContent = title;
  const d = document.getElementById('book-busy-detail');
  if (d) d.textContent = detail;
}
function hideBookBusy() {
  document.getElementById('book-busy')?.remove();
}

async function handleBookPdfUpload(file) {
  if (!file || ui.bookBusy) return;
  if (!isPdfFile(file)) { toast('Please choose a PDF file.', 'bookOpen'); return; }
  ui.bookBusy = true;
  let storedId = null;
  let added = false;
  showBookBusy('Preparing your book', `Checking “${file.name || 'book.pdf'}”…`);
  try {
    await ensurePdfRoom(file.size);
    const info = await inspectPdf(file);
    setBookBusyText('Saving to your shelf', `“${file.name || 'book.pdf'}” · ${fmtFileSize(file.size)}`);
    const id = uid('b');
    await saveBookPdf(id, file);
    storedId = id;
    const today = todayKey();
    const title = String(info.title || titleFromPdfFile(file)).slice(0, 100);
    const author = String(info.author || '').slice(0, 80);
    const book = {
      id, title, author,
      totalPages: Math.max(1, Number(info.numPages) || 1),
      currentPage: 0,
      status: 'reading',
      color: BOOK_COLORS[(state.books || []).length % BOOK_COLORS.length],
      startedAt: today,
      finishedAt: null,
      pdf: { name: file.name || 'book.pdf', size: Number(file.size) || 0 }
    };
    perform((s) => { s.books.push(book); }, { render: false });
    added = true;
    if (ui.view !== 'books') navigate('books');
    else renderApp({ preserveScroll: true });
    hideBookBusy();
    ui.bookBusy = false;
    toast(`Added “${book.title}” · ${fmtNum(book.totalPages)} pages`, 'bookOpen');
    openBookForReading(id);
  } catch (err) {
    console.error('Book PDF upload error:', err);
    hideBookBusy();
    ui.bookBusy = false;
    if (storedId && !added) deleteBookPdf(storedId).catch(() => {});
    toast(pdfErrorMessage(err), 'info');
  }
}

function normalizeReadingPos(raw, total) {
  if (!raw || typeof raw !== 'object') return null;
  const pageNum = Number(raw.page);
  if (!Number.isFinite(pageNum)) return null;
  const maxPage = Math.max(1, Number(total) || 1);
  return {
    page: clamp(Math.round(pageNum), 1, maxPage),
    // frac can pass 1 by a little for a stop in the gap between two pages.
    frac: clamp(Number(raw.frac) || 0, 0, 1.25),
    zoom: clamp(Number(raw.zoom) || 1, 0.5, 5),
    xfrac: clamp(Number(raw.xfrac) || 0, 0, 1)
  };
}

/** Save the exact spot where the reader stopped, so the book opens there again. */
function saveBookReadingPos(bookId, pos) {
  const x = state.books.find((y) => y.id === bookId);
  if (!x || x.status === 'finished') return;
  const next = normalizeReadingPos(pos, x.totalPages);
  if (!next) return;
  const cur = x.readingPos;
  if (cur
    && Number(cur.page) === next.page
    && Math.abs((Number(cur.frac) || 0) - next.frac) < 0.0005
    && Math.abs((Number(cur.zoom) || 1) - next.zoom) < 0.0005
    && Math.abs((Number(cur.xfrac) || 0) - next.xfrac) < 0.0005) return;
  x.readingPos = next;
  x.updatedAt = Date.now();
  commitLocal();
}

function openBookForReading(bookId, atPage = null) {
  const book = state.books.find((x) => x.id === bookId);
  if (!book) return;
  if (!book.pdf) { toast('This book has no PDF attached yet. Open Edit book to add one.', 'bookOpen'); return; }
  if (ui.modal) dismissModal();
  if (book.status === 'want') {
    perform((s) => {
      const x = s.books.find((y) => y.id === bookId);
      if (x) { x.status = 'reading'; x.startedAt = x.startedAt || todayKey(); }
    });
  }
  const totalKnown = Math.max(1, Number(book.totalPages) || 1);
  const jump = Number(atPage) > 0 ? clamp(Math.round(Number(atPage)), 1, totalKnown) : null;
  // Pages are logged from the page the session started on.
  const startProgress = jump || Number(book.currentPage) || 0;
  // A finished book opens from page 1 for a re-read and keeps its finished progress.
  const finished = book.status === 'finished';
  // Resume exactly where reading stopped: the saved page, the place inside it
  // and the zoom. A note jump or a finished re-read opens at the top of a page.
  const savedPos = !finished && !jump ? normalizeReadingPos(book.readingPos, totalKnown) : null;
  const openAt = jump || (finished ? 1 : (savedPos ? savedPos.page : clamp(Math.round(Number(book.currentPage) || 1), 1, totalKnown)));
  const startPos = {
    page: openAt,
    frac: savedPos && savedPos.page === openAt ? savedPos.frac : 0,
    zoom: savedPos && savedPos.page === openAt ? savedPos.zoom : 1,
    xfrac: savedPos && savedPos.page === openAt ? savedPos.xfrac : 0
  };
  const readerBook = { ...book, currentPage: openAt, readingPos: startPos };
  // Jumping from a note does not count every page before it as read.
  let skipFirstPage = !!jump && !finished;
  openBookReader(readerBook, {
    onLoad: finished ? undefined : (info) => {
      const x = state.books.find((y) => y.id === bookId);
      if (!x || !info?.totalPages) return;
      const total = Math.max(1, Number(info.totalPages) || 1);
      let changed = x.totalPages !== total;
      if (changed) x.totalPages = total;
      if ((Number(x.currentPage) || 0) > total) { x.currentPage = total; changed = true; }
      if (x.status === 'reading' && (Number(x.currentPage) || 0) >= total) {
        x.status = 'finished'; x.finishedAt = x.finishedAt || todayKey(); x.readingPos = null; changed = true;
      }
      if (changed) { x.updatedAt = Date.now(); commitLocal(); }
    },
    onPage: finished ? undefined : (page) => {
      if (skipFirstPage) { skipFirstPage = false; if (page === jump) return; }
      const x = state.books.find((y) => y.id === bookId);
      if (!x) return;
      const current = Number(x.currentPage) || 0;
      // Do not count page 1 as read just because the book was opened.
      if (page <= Math.max(1, current)) return;
      const next = Math.min(Number(x.totalPages) || page, Math.max(current, page));
      if (next !== current) { x.currentPage = next; x.updatedAt = Date.now(); commitLocal(); }
    },
    onPosition: finished ? undefined : (pos) => saveBookReadingPos(bookId, pos),
    onClose: (info) => {
      if (finished) renderApp({ preserveScroll: true });
      else {
        if (info?.position) saveBookReadingPos(bookId, info.position);
        finishReadingSession(bookId, startProgress, info);
      }
      const pendingFocus = ui.pendingFocusDone;
      if (pendingFocus && !isReaderOpen()) {
        ui.pendingFocusDone = null;
        setTimeout(() => showFocusDone(pendingFocus), 300);
      }
    },
    onError: (message) => toast(message, 'info'),
    notify: (message, iconName) => toast(message, iconName || 'notes'),
    notes: {
      list: () => (state.notes || []).filter((n) => n.bookId === bookId),
      save: (entry) => {
        const now = Date.now();
        let noteId = entry.id || null;
        const title = `${book.title || 'Book'} · p. ${entry.page}`;
        perform((s) => {
          let n = noteId ? s.notes.find((x) => x.id === noteId) : null;
          if (!n) {
            noteId = uid('n');
            n = {
              id: noteId, title, body: entry.text, color: NOTE_COLORS[0], pinned: false,
              bookId, bookTitle: book.title || 'Untitled', bookPage: entry.page, createdAt: now, updatedAt: now
            };
            s.notes.push(n);
          } else {
            n.title = title;
            n.body = entry.text;
            n.bookId = bookId;
            n.bookTitle = book.title || n.bookTitle || 'Untitled';
            n.bookPage = entry.page;
            n.updatedAt = now;
          }
        }, { render: false, noTrophies: true, silent: true });
        return noteId;
      },
      remove: (id) => {
        perform((s) => { s.notes = s.notes.filter((n) => n.id !== id); }, { render: false, noTrophies: true, silent: true });
      }
    },
    timer: {
      get: focusTimerSnapshot,
      toggle: focusTimerToggle,
      reset: focusTimerReset,
      setMinutes: focusTimerSetMinutes,
      setCountUp: focusTimerSetCountUp,
      finish: focusTimerFinish
    }
  });
}

function finishReadingSession(bookId, startProgress, info = {}) {
  const book = state.books.find((x) => x.id === bookId);
  if (!book) { renderApp({ preserveScroll: true }); return; }
  const total = Math.max(1, Number(info.total) || Number(book.totalPages) || 1);
  const furthest = Math.min(total, Math.max(0, Number(info.furthest) || 0));
  const startPage = Math.max(1, Number(info.startPage) || 1);
  // Only count pages once at least one page turn happened in this session.
  const delta = furthest > startPage ? Math.max(0, furthest - startProgress) : 0;
  if (delta <= 0) {
    renderApp({ preserveScroll: true });
    return;
  }
  const today = todayKey();
  const newlyFinished = furthest >= total && book.status !== 'finished';
  perform((s) => {
    const x = s.books.find((y) => y.id === bookId);
    if (!x) return;
    x.currentPage = Math.max(Number(x.currentPage) || 0, furthest);
    s.booksPagesLog[today] = (Number(s.booksPagesLog[today]) || 0) + delta;
    if (newlyFinished) { x.status = 'finished'; x.finishedAt = today; x.readingPos = null; }
  }, { active: true, xp: 20, key: `book-log:${today}` });
  if (newlyFinished) {
    confetti();
    setTimeout(() => toast(`Finished “${book.title}”. A whole book, read.`, 'books'), 500);
  } else {
    toast(`${delta} page${delta === 1 ? '' : 's'} read · ${book.title}`, 'bookOpen');
  }
}

/* ============================================================
   WORKOUT DRAFT SYNC
   ============================================================ */
function syncWorkoutDraftFromDom() {
  if (!ui.workoutDraft) return;
  const get = (name) => modalRoot.querySelector(`[name="${name}"]`);
  const nameEl = get('name'); if (nameEl) ui.workoutDraft.name = nameEl.value;
  const typeEl = get('type'); if (typeEl) ui.workoutDraft.type = typeEl.value;
  const dateEl = get('date'); if (dateEl) ui.workoutDraft.date = dateEl.value;
  const durEl = get('durationMin'); if (durEl) ui.workoutDraft.durationMin = durEl.value;
  const notesEl = get('notes'); if (notesEl) ui.workoutDraft.notes = notesEl.value;
  const rows = [...modalRoot.querySelectorAll('.exercise-edit-row')];
  if (rows.length) {
    ui.workoutDraft.exercises = rows.map((row, i) => {
      const old = ui.workoutDraft.exercises[i] || {};
      const val = (f) => row.querySelector(`[data-ex-field="${f}"]`)?.value ?? '';
      return { ...old, name: val('name'), sets: val('sets'), reps: val('reps'), weight: val('weight') };
    });
  } else { ui.workoutDraft.exercises = []; }
}

function openWorkoutModal(workout) {
  ui.workoutEditing = !!workout;
  if (workout) {
    const unit = state.profile.weightUnit || 'kg';
    ui.workoutDraft = {
      id: workout.id, name: workout.name, type: workout.type || 'Strength', date: workout.date, durationMin: workout.durationMin || 45,
      notes: workout.notes || '', photo: workout.photo || '',
      exercises: (workout.exercises || []).map((ex) => {
        const sets = ex.sets || [];
        const first = sets[0];
        const firstWeight = first && first.weight ? round(kgToDisplay(first.weight, unit), 1) : '';
        return {
          name: ex.name, sets: sets.length || 1, reps: first ? first.reps : '', weight: firstWeight, detail: ex.detail || '',
          origSets: sets.length ? sets.map((s) => ({ reps: Number(s.reps) || 0, weight: s.weight ? round(kgToDisplay(s.weight, unit), 1) : 0 })) : null,
          origCount: sets.length, origReps: first ? first.reps : '', origWeight: firstWeight
        };
      })
    };
  } else {
    ui.workoutDraft = { id: null, name: '', type: 'Strength', date: todayKey(), durationMin: 45, notes: '', photo: '', exercises: [{ name: '', sets: 3, reps: 8, weight: '', detail: '' }] };
  }
  openModal({ type: 'workout' });
}

function syncDeckDraftFromDom() {
  if (!ui.deckDraft) return;
  const nameEl = modalRoot.querySelector('input[name="name"]');
  if (nameEl) ui.deckDraft.name = nameEl.value;
  const colorEl = modalRoot.querySelector('input[name="color"]:checked');
  if (colorEl) ui.deckDraft.color = colorEl.value;
  const rows = [...modalRoot.querySelectorAll('.deck-edit-row')];
  ui.deckDraft.cards = rows.map((row, i) => {
    const old = ui.deckDraft.cards[i] || {};
    return { ...old, front: row.querySelector('[data-card-field="front"]')?.value || '', back: row.querySelector('[data-card-field="back"]')?.value || '' };
  });
}

/* ============================================================
   TIMER + BREATHING
   ============================================================ */
const TIMER_R = 108;
const TIMER_C = 2 * Math.PI * TIMER_R;

function timerRemaining(t) {
  if (!t) return 0;
  if (t.running && t.endsAt) return Math.max(0, Math.ceil((t.endsAt - Date.now()) / 1000));
  return Math.max(0, Number(t.remainingSec) || 0);
}
function focusDurations(t = state.focusTimer) {
  return { focus: 25, deep: 50, break: 5, custom: 30, ...(t?.durations || {}) };
}
function focusTimerElapsed(t = state.focusTimer) {
  if (!t) return 0;
  if (t.running && t.sessionStart) return Math.max(0, Math.floor((Date.now() - t.sessionStart) / 1000));
  return Math.max(0, Number(t.elapsedSec) || 0);
}
function focusTimerSnapshot() {
  const t = state.focusTimer || {};
  const durations = focusDurations(t);
  const mode = ['focus', 'deep', 'break', 'custom'].includes(t.mode) ? t.mode : 'focus';
  const countUp = !!t.countUp;
  return {
    running: !!t.running,
    countUp,
    remainingSec: countUp ? 0 : timerRemaining(t),
    elapsedSec: countUp ? focusTimerElapsed(t) : 0,
    minutes: Math.max(1, Number(durations[mode]) || 25),
    mode,
    subject: t.subject || ''
  };
}
function focusTimerToggle() {
  const t = state.focusTimer;
  if (t.running) {
    if (t.countUp) {
      t.elapsedSec = focusTimerElapsed(t);
      t.sessionStart = null;
    } else {
      t.remainingSec = Math.max(0, Math.ceil(((t.endsAt || 0) - Date.now()) / 1000));
      t.endsAt = null;
    }
    t.running = false;
  } else {
    if (t.countUp) {
      t.sessionStart = Date.now() - Math.max(0, Number(t.elapsedSec) || 0) * 1000;
      t.endsAt = null;
      t.remainingSec = 0;
    } else {
      const durations = focusDurations(t);
      if (!t.remainingSec || t.remainingSec <= 0) t.remainingSec = (durations[t.mode] || 25) * 60;
      t.endsAt = Date.now() + t.remainingSec * 1000;
      t.sessionStart = Date.now();
    }
    t.running = true;
  }
  commitLocal();
  return focusTimerSnapshot();
}
function focusTimerReset() {
  const t = state.focusTimer;
  const durations = focusDurations(t);
  t.running = false; t.endsAt = null; t.sessionStart = null;
  t.elapsedSec = 0;
  if (t.countUp) t.remainingSec = 0;
  else t.remainingSec = (durations[t.mode] || (t.mode === 'custom' ? durations.custom : 25)) * 60;
  commitLocal();
  return focusTimerSnapshot();
}
function focusTimerSetMinutes(raw) {
  const minutes = clamp(Math.round(Number(raw) || 0), 1, 600);
  const t = state.focusTimer;
  t.durations = focusDurations(t);
  t.durations.custom = minutes;
  t.mode = 'custom'; t.countUp = false; t.elapsedSec = 0;
  t.running = false; t.endsAt = null; t.sessionStart = null; t.remainingSec = minutes * 60;
  commitLocal();
  return focusTimerSnapshot();
}
function focusTimerSetCountUp(on = true) {
  const t = state.focusTimer;
  const next = !!on;
  if (!!t.countUp === next) return focusTimerSnapshot();
  t.running = false; t.endsAt = null; t.sessionStart = null;
  t.countUp = next;
  t.elapsedSec = 0;
  if (next) t.remainingSec = 0;
  else {
    const durations = focusDurations(t);
    t.remainingSec = (durations[t.mode] || 25) * 60;
  }
  commitLocal();
  return focusTimerSnapshot();
}
function logFocusSession({ minutes, subject, mode }) {
  const t = state.focusTimer || {};
  const linked = (state.tasks || []).find((task) => task.id === t.taskId && !task.done) || null;
  const session = { id: uid('s'), date: todayKey(), minutes, subject, mode, completedAt: Date.now() };
  if (linked) { session.taskId = linked.id; session.taskTitle = linked.title; }
  const res = perform((s) => { s.studySessions.push(session); }, { active: true, xp: 80, key: `study:${session.id}`, deferLevelUp: true });
  ui.pendingLevelUp = null;
  const info = {
    minutes, subject, mode,
    taskId: linked?.id || '', taskTitle: linked?.title || '',
    leveled: res.newLevel > res.prevLevel,
    levelNumber: res.newLevel + 1,
    levelName: LEVELS[res.newLevel]?.name || ''
  };
  // Never cover a dialog, the book reader or the full-screen timer; show the celebration when they close.
  if (ui.modal || isReaderOpen() || ui.focusRoomOpen) {
    ui.pendingFocusDone = info;
    toast(`${minutes} minute${minutes === 1 ? '' : 's'} complete · +80 XP`, 'sparkle');
  } else {
    showFocusDone(info);
  }
  return info;
}
function focusTimerFinish() {
  const t = state.focusTimer;
  if (!t.countUp) return { minutes: 0 };
  const elapsed = focusTimerElapsed(t);
  if (elapsed < 60) { toast('Count up for at least 1 minute to log a session.', 'info'); return { minutes: 0 }; }
  const minutes = Math.max(1, Math.round(elapsed / 60));
  const subject = t.subject || 'Biology';
  const mode = t.mode === 'deep' ? 'deep' : 'focus';
  t.running = false; t.endsAt = null; t.sessionStart = null; t.elapsedSec = 0; t.remainingSec = 0;
  logFocusSession({ minutes, subject, mode });
  return { minutes, subject, mode };
}
function updateTimerDom() {
  const t = state.focusTimer;
  if (!t || !t.running) return;
  const remain = t.countUp ? focusTimerElapsed(t) : timerRemaining(t);
  const clock = formatClock(remain);
  const display = document.getElementById('timer-display');
  if (display) display.textContent = clock;
  const focusDisplay = document.getElementById('focus-display');
  if (focusDisplay) focusDisplay.textContent = clock;
  const durations = focusDurations(t);
  const total = t.countUp ? 0 : (durations[t.mode] || 25) * 60;
  const p = total ? 1 - remain / total : 0;
  const fill = document.getElementById('timer-ring-fill');
  if (fill) fill.setAttribute('stroke-dashoffset', t.countUp ? TIMER_C.toFixed(2) : (TIMER_C * (1 - clamp(p, 0, 1))).toFixed(2));
  const focusFill = document.getElementById('focus-ring-fill');
  if (focusFill) focusFill.setAttribute('stroke-dashoffset', (FOCUS_RING_C * (1 - clamp(p, 0, 1))).toFixed(2));
  const focusFinish = document.querySelector('#focus-root [data-action="focus-finish"]');
  if (focusFinish) focusFinish.hidden = !(t.countUp && focusTimerElapsed(t) >= 60);
}

/* ---------------- Full-screen focus timer ---------------- */
function focusRoomSnapshot() {
  const t = state.focusTimer || {};
  const durations = focusDurations(t);
  const mode = ['focus', 'deep', 'break', 'custom'].includes(t.mode) ? t.mode : 'focus';
  const countUp = !!t.countUp;
  const running = !!t.running;
  const totalSec = countUp ? 0 : (durations[mode] || 25) * 60;
  const remain = countUp ? 0 : timerRemaining(t);
  const elapsed = countUp ? focusTimerElapsed(t) : 0;
  const progress = totalSec ? clamp(1 - remain / totalSec, 0, 1) : 0;
  const isBreak = mode === 'break' && !countUp;
  const labels = { focus: 'Focus', deep: 'Deep work', break: 'Short break', custom: 'My time' };
  const label = countUp ? 'Count up' : labels[mode];
  const sub = running
    ? (countUp ? 'Counting up — stay as long as you like.' : 'In session — you’re doing it.')
    : countUp
      ? (elapsed > 0 ? 'Paused — finish and log when ready.' : 'No finish line. Stop when you like.')
      : isBreak ? 'Breathe, stretch, look away.' : 'Small block, full attention.';
  const task = (state.tasks || []).find((x) => x.id === t.taskId && !x.done) || null;
  const toggleLabel = running ? 'Pause' : countUp ? (elapsed > 0 ? 'Resume' : 'Start counting') : isBreak ? 'Start break' : 'Begin focus';
  return {
    running, countUp, canFinish: countUp && elapsed >= 60, isBreak, mode, label, sub,
    display: formatClock(countUp ? elapsed : remain),
    progress, subject: t.subject || 'Biology', taskTitle: task ? String(task.title || '') : '', toggleLabel
  };
}
function refreshFocusRoom() {
  const rootEl = document.getElementById('focus-root');
  if (!rootEl) return;
  if (!ui.focusRoomOpen) { rootEl.innerHTML = ''; return; }
  const active = document.activeElement && rootEl.contains(document.activeElement) ? document.activeElement : null;
  const activeAction = active?.closest?.('[data-action]')?.dataset.action || '';
  const snapshot = focusRoomSnapshot();
  rootEl.innerHTML = focusRoomHtml(snapshot);
  updateFocusRoom(snapshot);
  if (activeAction) {
    const next = rootEl.querySelector(`[data-action="${activeAction}"]`);
    if (next) { try { next.focus({ preventScroll: true }); } catch { /* noop */ } }
  }
}
function updateFocusRoomDom() {
  if (!ui.focusRoomOpen) return;
  updateFocusRoom(focusRoomSnapshot());
}
function setPlannerInert(on) {
  for (const id of ['app', 'assistant-root']) {
    const el = document.getElementById(id);
    if (el) { try { el.inert = !!on; } catch { /* older browsers */ } }
  }
}
function handleNativeFullscreenChange() {
  if (!ui.focusRoomOpen) return;
  if (!isNativeFullscreen()) closeFocusRoom({ fromFullscreenChange: true });
}
function openFocusRoom() {
  if (ui.focusRoomOpen || isReaderOpen()) return;
  const rootEl = document.getElementById('focus-root');
  if (!rootEl) return;
  if (ui.modal) closeModal();
  if (jarvis && jarvis.isOpen) jarvis.close();
  focusRoomTrigger = document.activeElement && document.activeElement !== document.body ? document.activeElement : null;
  ui.focusRoomOpen = true;
  document.body.classList.add('focus-room-open');
  setPlannerInert(true);
  window.addEventListener('fullscreenchange', handleNativeFullscreenChange);
  window.addEventListener('webkitfullscreenchange', handleNativeFullscreenChange);
  refreshFocusRoom();
  enterNativeFullscreen(rootEl).then(() => {
    if (!ui.focusRoomOpen && isNativeFullscreen()) exitNativeFullscreen();
  });
  const room = rootEl.querySelector('.focus-room');
  if (room) setTimeout(() => { if (ui.focusRoomOpen && document.contains(room)) { try { room.focus({ preventScroll: true }); } catch { /* noop */ } } }, 30);
}
function closeFocusRoom(opts = {}) {
  if (!ui.focusRoomOpen) return;
  const rootEl = document.getElementById('focus-root');
  const wasNative = isNativeFullscreen();
  ui.focusRoomOpen = false;
  window.removeEventListener('fullscreenchange', handleNativeFullscreenChange);
  window.removeEventListener('webkitfullscreenchange', handleNativeFullscreenChange);
  if (wasNative && !opts.fromFullscreenChange) {
    exitNativeFullscreen().then((ok) => {
      if (ok || ui.focusRoomOpen || !isNativeFullscreen()) return;
      // One retry if the browser refused the first exit request.
      setTimeout(() => { if (!ui.focusRoomOpen && isNativeFullscreen()) exitNativeFullscreen(); }, 100);
    });
  }
  if (rootEl) rootEl.innerHTML = '';
  document.body.classList.remove('focus-room-open');
  setPlannerInert(false);
  const trigger = focusRoomTrigger;
  focusRoomTrigger = null;
  const pendingFocus = ui.pendingFocusDone;
  const restoreFocus = () => {
    if (ui.focusRoomOpen || ui.modal) return;
    if (trigger && document.contains(trigger) && !trigger.inert) {
      try { trigger.focus({ preventScroll: true }); return; } catch { /* noop */ }
    }
    const fallback = document.querySelector('[data-action="timer-fullscreen"]');
    if (fallback) { try { fallback.focus({ preventScroll: true }); } catch { /* noop */ } }
  };
  if (pendingFocus) {
    ui.pendingFocusDone = null;
    setTimeout(() => showFocusDone(pendingFocus), 260);
  } else {
    restoreFocus();
    // Leaving browser full screen moves focus back to <body>; restore it once that settles.
    if (wasNative && !opts.fromFullscreenChange) {
      setTimeout(() => { if (!document.activeElement || document.activeElement === document.body) restoreFocus(); }, 90);
    }
  }
}

function tickTimer() {
  const t = state.focusTimer;
  if (!t || !t.running) return;
  if (t.countUp) { updateTimerDom(); return; }
  if (!t.endsAt) return;
  if (t.endsAt - Date.now() > 0) { updateTimerDom(); return; }
  completeTimerSession();
}

function completeTimerSession() {
  const t = state.focusTimer;
  if (!t || !t.running || t.countUp) return;
  const mode = t.mode || 'focus';
  const durations = focusDurations(t);
  const minutes = durations[mode] || 25;
  const subject = t.subject || 'Biology';
  t.running = false; t.endsAt = null; t.remainingSec = minutes * 60; t.sessionStart = null;
  if (mode === 'break') {
    t.mode = 'focus'; t.remainingSec = (durations.focus || 25) * 60;
    commitLocal();
    renderApp({ preserveScroll: true });
    if (ui.focusRoomOpen) closeFocusRoom();
    toast('Break is over — come back when you are ready.', 'sunrise');
    return;
  }
  if (ui.focusRoomOpen) closeFocusRoom();
  logFocusSession({ minutes, subject, mode });
}

function showFocusDone(info = {}) {
  const { minutes = 25, subject = 'Biology', mode = 'focus', leveled = false, levelNumber = '', levelName = '', taskId = '', taskTitle = '' } = info;
  const taskShort = String(taskTitle || '').length > 42 ? `${String(taskTitle).slice(0, 41).trimEnd()}…` : String(taskTitle || '');
  openModal({
    type: 'custom',
    html: modalShell(`<div class="focus-done-card">
      <div class="focus-done-burst">${icon('sparkle')}</div>
      <span class="eyebrow">${mode === 'deep' ? 'Deep work complete' : 'Focus session complete'}</span>
      <h2 id="modal-title" class="serif">${minutes} minute${minutes === 1 ? '' : 's'}, fully yours.</h2>
      <p>You stayed with <strong>${esc(subject)}</strong> for ${minutes} minute${minutes === 1 ? '' : 's'}. That kind of attention adds up.</p>
      <div class="focus-reward-row"><span class="focus-reward">${icon('sparkle', 'ic-sm')} +80 XP</span><span class="focus-reward ghost">${esc(subject)} · ${minutes} min</span></div>
      ${leveled ? `<p class="focus-levelup">${icon('flower', 'ic-sm')} A new bloom — you reached <strong>Level ${levelNumber} · ${esc(levelName)}</strong>.</p>` : ''}
      ${taskId ? `<div class="focus-task-done"><span>${icon('target', 'ic-xs')} You stayed with “${esc(taskShort)}”.</span><button class="btn btn-soft btn-sm" data-action="focus-complete-task" data-id="${esc(taskId)}">${icon('check', 'ic-sm')} Mark task done</button></div>` : ''}
      <div class="modal-actions center"><button class="btn btn-soft" data-action="focus-take-break">${icon('wind', 'ic-sm')} Take a 5-minute break</button><button class="btn btn-primary" data-action="close-modal">Lovely, I'm done</button></div>
    </div>`, { size: 'sm' })
  });
}

function stopBreathingRuntime(rerender = true) {
  if (ui.breathInterval) { clearInterval(ui.breathInterval); ui.breathInterval = null; }
  const was = ui.breathRunning;
  ui.breathRunning = false;
  if (rerender && was) renderApp({ preserveScroll: true });
}
function startBreathing() {
  stopBreathingRuntime(false);
  ui.breathRunning = true;
  ui.breathStartAt = Date.now();
  ui.breathEndAt = Date.now() + 64 * 1000;
  renderApp({ preserveScroll: true });
  ui.breathInterval = setInterval(tickBreathing, 120);
  tickBreathing();
}
function tickBreathing() {
  if (!ui.breathRunning) return;
  const elapsed = (Date.now() - ui.breathStartAt) / 1000;
  if (elapsed >= 64) { finishBreathing(); return; }
  const labels = ['Breathe in', 'Hold softly', 'Breathe out', 'Hold softly'];
  const phases = ['in', 'hold', 'out', 'hold2'];
  const idx = Math.floor(elapsed / 4) % 4;
  const remaining = Math.max(1, 4 - Math.floor(elapsed) % 4);
  const orb = document.getElementById('breath-orb');
  if (orb) {
    orb.dataset.phase = phases[idx];
    const ph = document.getElementById('breath-phase'); if (ph) ph.textContent = labels[idx];
    const ct = document.getElementById('breath-count'); if (ct) ct.textContent = String(remaining);
  }
}
function finishBreathing() {
  const btn = document.getElementById('breathe-btn');
  const anchor = anchorRect(btn);
  stopBreathingRuntime(false);
  const today = todayKey();
  perform((s) => { s.wellness.breathing[today] = (Number(s.wellness.breathing[today]) || 0) + 1; }, { active: true, xp: 15, key: `breathe:${today}`, anchor });
  toast('Four rounds complete. A little more spacious.', 'wind');
}

/* ============================================================
   ACTIONS
   ============================================================ */
/** Save a hidden-widget list for one page, refresh the app and modal, and keep keyboard focus. */
function applyViewHidden(view, nextHidden, message, toastIcon) {
  const targetView = isViewKey(view) ? view : 'today';
  const active = document.activeElement;
  const focusWidget = active && active.getAttribute ? active.getAttribute('data-widget') : null;
  const focusAction = active && active.getAttribute ? active.getAttribute('data-action') : null;
  const focusView = active && active.getAttribute ? active.getAttribute('data-view') : null;
  const inSettings = !!(active && active.closest && active.closest('#settings-today-widgets'));
  const hidden = new Set(Array.isArray(nextHidden) ? nextHidden : []);
  const clean = VIEW_WIDGET_IDS[targetView].filter((id) => hidden.has(id));
  if (!state.profile.widgetHidden || typeof state.profile.widgetHidden !== 'object' || Array.isArray(state.profile.widgetHidden)) state.profile.widgetHidden = {};
  if (clean.length) state.profile.widgetHidden[targetView] = clean;
  else delete state.profile.widgetHidden[targetView];
  if (targetView === 'today') state.profile.todayHidden = clean;
  state.profile.updatedAt = Date.now();
  commitLocal();
  renderApp({ preserveScroll: true });
  if (isWidgetsModal(ui.modal)) renderModal();
  if (inSettings) {
    let target = null;
    if (focusWidget) target = document.querySelector(`#settings-today-widgets [data-widget="${focusWidget}"]`);
    if (!target && focusAction === 'settings-widget-page' && focusView) {
      target = document.querySelector(`#settings-today-widgets [data-action="settings-widget-page"][data-view="${focusView}"]`);
    }
    if (!target && (focusAction === 'today-widgets-reset' || focusAction === 'view-widgets-reset')) {
      target = document.querySelector(`#settings-today-widgets [data-action="${focusAction}"]:not([disabled])`)
        || document.querySelector('#settings-today-widgets .today-widget-list [data-widget]');
    }
    if (!target) target = document.querySelector('.view-root .page-widgets-btn');
    if (target) { try { target.focus({ preventScroll: true }); } catch { /* noop */ } }
  }
  if (message) toast(message, toastIcon);
}
function applyTodayHidden(nextHidden, message, toastIcon) {
  applyViewHidden('today', nextHidden, message, toastIcon);
}

/* ============================================================
   JARVIS AI SETTINGS
   ============================================================ */
function readAiForm(form) {
  const fd = new FormData(form);
  return normalizeAiConfig({
    provider: String(fd.get('provider') || 'free'),
    apiKey: String(fd.get('apiKey') || ''),
    model: String(fd.get('model') || ''),
    includePlanner: fd.get('includePlanner') === 'on'
  });
}
function applyAiConfig(cfg, { rerender = true } = {}) {
  const saved = saveAiConfig(cfg);
  const pill = document.querySelector('#settings-jarvis-ai [data-ai-status]');
  if (pill) pill.textContent = aiStatus(saved).text;
  if (jarvis && typeof jarvis.refreshAiUi === 'function') jarvis.refreshAiUi();
  if (rerender) renderApp({ preserveScroll: true });
  return saved;
}
function syncAiProviderFields(form) {
  if (!form) return;
  const providerId = String(form.querySelector('[name="provider"]')?.value || 'off');
  const p = AI_PROVIDERS[providerId] || null;
  const keyField = form.querySelector('[data-ai-field="key"]');
  const modelField = form.querySelector('[data-ai-field="model"]');
  const keyInput = form.querySelector('[name="apiKey"]');
  const modelInput = form.querySelector('[name="model"]');
  const note = form.querySelector('[data-ai-note]');
  const link = form.querySelector('[data-ai-key-link]');
  const linkLabel = form.querySelector('[data-ai-key-link-label]');
  if (keyField) keyField.hidden = !p || !p.needsKey;
  if (modelField) modelField.hidden = !p || !p.needsKey;
  if (keyInput) keyInput.placeholder = p && p.needsKey ? `Paste your free ${p.short} key` : 'No key needed';
  if (modelInput) {
    if (!p || !p.needsKey) { modelInput.placeholder = ''; modelInput.value = ''; }
    else {
      const cur = modelInput.value.trim();
      const isKnownDefault = Object.values(AI_PROVIDERS).some((x) => x.model === cur);
      modelInput.placeholder = p.model;
      if (!cur || isKnownDefault) modelInput.value = p.model;
    }
  }
  if (note) note.textContent = p ? p.note : 'AI is off. Basic planner commands run locally; free-form questions get the local reply.';
  if (link) {
    link.hidden = !(p && p.keyUrl);
    if (p && p.keyUrl) link.href = p.keyUrl;
  }
  if (linkLabel) linkLabel.textContent = p && p.keyUrl ? `Get a free ${p.short} key` : '';
}

let lastMusicErrorShown = '';
let lastMusicAnnounce = '';
function announceMusicChange(snapshot) {
  const pb = snapshot?.playback;
  let el = document.getElementById('music-announcer');
  if (!el) {
    if (!document.body) return;
    el = document.createElement('div');
    el.id = 'music-announcer';
    el.className = 'sr-only';
    el.setAttribute('role', 'status');
    el.setAttribute('aria-live', 'polite');
    el.setAttribute('aria-atomic', 'true');
    document.body.appendChild(el);
  }
  const key = pb?.track ? `${pb.track.key}|${pb.isPlaying ? 'playing' : 'paused'}|${pb.source || ''}` : 'idle';
  if (key === lastMusicAnnounce) return;
  lastMusicAnnounce = key;
  el.textContent = !pb?.track ? '' : `${pb.isPlaying ? 'Now playing' : 'Paused'}: ${pb.track.title} by ${pb.track.artist}${pb.source === 'demo' ? '. Demo mix, no sound.' : '.'}`;
}
function focusMusicByAttr(value) {
  const target = [...appEl.querySelectorAll('[data-music-focus]')].find((el) => el.getAttribute('data-music-focus') === value);
  if (!target) return false;
  try { target.focus({ preventScroll: true }); } catch { /* noop */ }
  return true;
}
function handleMusicChange(snapshot) {
  if (snapshot?.error) {
    if (snapshot.error !== lastMusicErrorShown) {
      lastMusicErrorShown = snapshot.error;
      toast(snapshot.error, 'info');
    }
  } else {
    lastMusicErrorShown = '';
  }
  announceMusicChange(snapshot);
  if (ui.view !== 'music' || ui.modal) return;
  const active = document.activeElement;
  let restore = null;
  if (active && appEl.contains(active) && active !== document.body) {
    restore = { id: active.id || '', focus: active.getAttribute?.('data-music-focus') || '', start: null, end: null };
    try {
      if (typeof active.selectionStart === 'number') { restore.start = active.selectionStart; restore.end = active.selectionEnd; }
    } catch { /* range inputs have no text selection */ }
  }
  const shelfBefore = appEl.querySelector('.music-sleeves');
  const sleevesLeft = shelfBefore ? shelfBefore.scrollLeft : 0;
  renderApp({ preserveScroll: true });
  if (sleevesLeft) {
    const shelfAfter = appEl.querySelector('.music-sleeves');
    if (shelfAfter) shelfAfter.scrollLeft = sleevesLeft;
  }
  if (!restore) return;
  let next = null;
  if (restore.focus) next = [...appEl.querySelectorAll('[data-music-focus]')].find((el) => el.getAttribute('data-music-focus') === restore.focus) || null;
  if (!next && restore.id) next = document.getElementById(restore.id);
  if (next && appEl.contains(next)) {
    try {
      next.focus({ preventScroll: true });
      if (restore.start != null && typeof next.setSelectionRange === 'function') next.setSelectionRange(restore.start, restore.end ?? restore.start);
    } catch { /* noop */ }
  }
}

function focusWhenReady(el) {
  if (!el) return;
  setTimeout(() => {
    if (!document.contains(el)) return;
    try { el.focus({ preventScroll: true }); } catch { /* noop */ }
  }, 30);
}
function moreSheetButton() {
  return document.querySelector('.mobile-tab[data-action="open-more"]') || null;
}
/* One close path for the mobile More sheet. Returns the fresh More tab button after the re-render. */
function closeMoreSheet(opts = {}) {
  if (!ui.moreOpen) return moreSheetButton();
  ui.moreOpen = false;
  renderApp({ preserveScroll: true });
  const moreBtn = moreSheetButton();
  if (opts.restoreFocus) focusWhenReady(moreBtn);
  return moreBtn;
}
/* Opens a dialog from the More sheet and closes the sheet first, so the dialog is not left over an open sheet. */
function openFromMoreSheet(config) {
  if (!ui.moreOpen) { openModal(config); return; }
  const moreBtn = closeMoreSheet();
  openModal({ ...config, trigger: moreBtn });
}

/* XP for the USABO biology course: first-time awards use an xpLog key so they never double up. */
function bioAward(xp, key, active) {
  perform(() => {}, {
    xp: xp > 0 && key ? xp : 0,
    key: key || undefined,
    active: !!active,
    render: false,
    silent: true,
  });
}
function bioHooks() {
  return {
    getState: () => state,
    save: () => { commitLocal(); if (syncRedrawHook) syncRedrawHook(); },
    award: bioAward,
    confetti: () => { try { confetti(); } catch (e) { /* ok */ } },
    onClose: () => { renderApp({ preserveScroll: true }); },
  };
}

const actions = {
  nav: (d) => navigate(d.view),
  'open-bio-course': () => openBioCourseLazy(),
  'close-modal': () => closeModal(),
  'open-more': () => {
    ui.moreOpen = true;
    renderApp({ preserveScroll: true });
    focusWhenReady(document.querySelector('.more-sheet .more-item'));
  },
  'close-more': () => { closeMoreSheet({ restoreFocus: true }); },
  'open-quick-add': () => openModal({ type: 'quickadd' }),
  'open-search': () => {
    ui.searchQuery = '';
    openFromMoreSheet({ type: 'search' });
  },
  'search-open': (d) => openSearchResult(d.kind, d.id),
  'search-add-task': () => {
    const text = (ui.searchQuery || '').trim();
    if (!text) return;
    dismissModal();
    addParsedTask(text, anchorRect(document.getElementById('topbar-xp')));
  },
  'search-add-event': () => {
    const text = (ui.searchQuery || '').trim();
    if (!text) return;
    dismissModal();
    addEventFromText(text, anchorRect(document.getElementById('topbar-xp')));
  },
  'fill-example': (d) => {
    const input = document.getElementById('quick-add-modal-input');
    if (input) { input.value = d.text || ''; input.focus(); updateQuickPreview(input); }
  },
  'quick-add-event': () => {
    const input = document.getElementById('quick-add-modal-input');
    const text = (input?.value || '').trim();
    if (!text) { input?.focus(); return; }
    const parsed = parseQuickCapture(text);
    if (!parsed.title) { toast('Add a few words for the event.', 'info'); return; }
    dismissModal();
    addEventFromText(text, anchorRect(document.getElementById('topbar-xp')));
  },
  'dismiss-welcome': () => { state.profile.welcomeDismissed = true; state.profile.updatedAt = Date.now(); commitLocal(); renderApp({ preserveScroll: true }); },
  'cycle-theme': () => {
    const i = THEMES.findIndex((t) => t.id === state.profile.theme);
    const next = THEMES[(i + 1) % THEMES.length];
    state.profile.theme = next.id; state.profile.accent = '';
    state.profile.updatedAt = Date.now();
    commitLocal(); renderApp({ preserveScroll: true });
    toast(`Theme changed to ${next.name}.`, 'palette');
  },
  'open-trophies': () => openFromMoreSheet({ type: 'trophies' }),
  'open-reset': () => { ui.resetDraft = { step: 0, wentWell: '', canWait: '', next: '' }; openFromMoreSheet({ type: 'reset' }); },
  'go-focus': () => navigate('study'),
  'start-fresh-prompt': () => confirmStartFresh(),
  'confirm-ok': () => {
    const fn = ui.modal?.onConfirm;
    dismissModal();
    if (typeof fn === 'function') fn();
  },

  /* tasks */
  'toggle-task': (d, el) => {
    const t = state.tasks.find((x) => x.id === d.id);
    if (!t) return;
    const anchor = anchorRect(el);
    if (!t.done) {
      let nextTask = null;
      const rec = TASK_RECURRENCE[t.recurrence] ? t.recurrence : '';
      if (rec) {
        const already = t.nextId ? state.tasks.some((x) => x.id === t.nextId) : false;
        const due = already ? null : nextRecurringDue(t.due, rec);
        if (due) {
          nextTask = {
            id: uid('t'), title: t.title, due, time: t.time || '', end: t.end || '', category: t.category || 'personal',
            priority: t.priority || 'medium', notes: t.notes || '', done: false, createdAt: Date.now(), recurrence: rec
          };
        }
      }
      const res = perform((s) => {
        t.done = true; t.completedAt = Date.now();
        if (s.focusTimer && s.focusTimer.taskId === t.id) s.focusTimer.taskId = null;
        if (nextTask) { s.tasks.push(nextTask); t.nextId = nextTask.id; }
      }, { active: true, xp: 15, key: `task:${t.id}`, anchor });
      if (res.newLevel <= res.prevLevel) confetti({ small: true, anchor });
      if (nextTask) {
        setTimeout(() => toast(`Repeats ${TASK_RECURRENCE[rec].toLowerCase()} · next on ${fmtDate(nextTask.due, { month: 'short', day: 'numeric' })}.`, 'todo'), 560);
      }
    } else {
      perform(() => { t.done = false; t.completedAt = null; }, { anchor });
    }
  },
  'edit-task': (d) => openModal({ type: 'task', payload: { id: d.id } }),
  'delete-task': (d) => {
    dismissModal();
    removeWithUndo('tasks', d.id, 'To-do removed.', 'trash');
  },
  'miss-task': (d, el) => {
    if (ui.modal) dismissModal();
    markTaskMissed(d.id, el);
  },
  'restore-task': (d) => {
    if (restoreMissedTask(d.id)) toast('To-do put back on your list.', 'undo');
  },
  'delete-missed-task': (d) => {
    if (ui.taskFilter === 'missed' && (state.missedTasks || []).length <= 1) ui.taskFilter = 'all';
    removeWithUndo('missedTasks', d.id, 'Missed to-do removed.', 'trash');
  },
  'task-filter': (d) => {
    const filter = d.filter || 'all';
    ui.taskFilter = filter;
    ui.taskDay = '';
    renderApp({ preserveScroll: true });
    const chip = [...document.querySelectorAll('.filter-chip')].find((x) => x.dataset.filter === filter);
    if (chip) { try { chip.focus({ preventScroll: true }); } catch { /* noop */ } }
  },
  'task-day': (d, el) => {
    const raw = String(d.day || '');
    const day = raw === 'overdue' || /^\d{4}-\d{2}-\d{2}$/.test(raw) ? raw : '';
    if (!day) return;
    const origin = el && el.closest ? el.closest('[data-action="task-day"]') : null;
    const isOverdue = origin ? origin.classList.contains('horizon-overdue') : day === 'overdue';
    ui.taskFilter = 'all';
    ui.taskDay = ui.taskDay === day ? '' : day;
    renderApp({ preserveScroll: true });
    const target = document.querySelector(isOverdue ? '.horizon-overdue' : `.horizon-day[data-day="${day}"]`);
    if (target) { try { target.focus({ preventScroll: true }); } catch { /* noop */ } }
  },
  'task-day-clear': () => {
    ui.taskDay = '';
    renderApp({ preserveScroll: true });
    const target = document.querySelector('.horizon-day.today') || document.querySelector('.filter-chip.active');
    if (target) { try { target.focus({ preventScroll: true }); } catch { /* noop */ } }
  },
  'quick-mood': (d) => navigate('journal', { mood: Number(d.mood) }),
  'open-big3': () => openModal({ type: 'big3' }),
  'big3-toggle': (d) => {
    const t = (state.tasks || []).find((x) => x.id === d.id);
    if (!t) return;
    const today = todayKey();
    const picked = (state.tasks || []).filter((x) => x.top3Date === today);
    const isPicked = t.top3Date === today;
    if (!isPicked && picked.length >= 3) { toast('Your Big 3 is full. Remove one first to swap it out.', 'star'); return; }
    const fromModal = ui.modal?.type === 'big3';
    perform((s) => {
      const task = s.tasks.find((x) => x.id === t.id);
      if (!task) return;
      if (isPicked) task.top3Date = null; else task.top3Date = today;
      task.updatedAt = Date.now();
    });
    if (ui.modal?.type === 'big3') renderModal();
    if (!fromModal) toast(isPicked ? 'Removed from today’s Big 3.' : 'Added to today’s Big 3.', 'star');
  },

  /* day plan */
  'dayplan-optimize': () => runPlanRebuild({}),
  'dayplan-toggle-overslept': () => {
    ui.dayPlanOverslept = !ui.dayPlanOverslept;
    renderApp({ preserveScroll: true });
    if (ui.dayPlanOverslept) {
      const input = document.getElementById('dayplan-wake');
      if (input) setTimeout(() => { try { input.focus({ preventScroll: false }); } catch { /* noop */ } }, 30);
    }
  },
  'dayplan-shift': (d) => runPlanRebuild({ shiftMins: Number(d.mins) || 30 }),
  'dayplan-now': () => jumpDayPlanToNow(new Date()),
  'dayplan-example': (d) => {
    const parsed = parsePlanBlock(d.text || '');
    if (parsed.title) addDayTodo(parsed);
  },

  /* calendar */
  'cal-prev': () => shiftCalendar(-1),
  'cal-next': () => shiftCalendar(1),
  'cal-today': () => { ui.calCursor = todayKey(); ui.calSelected = todayKey(); renderApp({ preserveScroll: true }); },
  'cal-mode': (d) => {
    ui.calMode = d.mode === 'week' ? 'week' : 'month';
    if (ui.calCursor && ui.calSelected) {
      if (ui.calMode === 'week') ui.calCursor = ui.calSelected;
      else if (ui.calCursor.slice(0, 7) !== ui.calSelected.slice(0, 7)) ui.calCursor = ui.calSelected;
    }
    renderApp({ preserveScroll: true });
  },
  'cal-select': (d, el) => {
    if (!d.date) return;
    const origin = el && el.closest ? el.closest('[data-action="cal-select"]') : null;
    ui.calSelected = d.date;
    if ((ui.calMode || 'month') === 'month' && String(ui.calCursor || '').slice(0, 7) !== d.date.slice(0, 7)) ui.calCursor = d.date;
    renderApp({ preserveScroll: true });
    if (origin) {
      const cls = origin.classList;
      const selector = cls.contains('glide-day') ? `.glide-day[data-date="${d.date}"]` : cls.contains('wk-dayhead') ? `.wk-dayhead[data-date="${d.date}"]` : `.cal-cell[data-date="${d.date}"]`;
      const target = document.querySelector(selector);
      if (target) { try { target.focus({ preventScroll: true }); } catch { /* noop */ } }
    }
    ensureGlideVisible();
  },
  'cal-new-event': (d) => openModal({ type: 'event', payload: { defaults: { date: d.date || ui.calSelected || todayKey() } } }),
  'week-slot-new': (d, el, e) => {
    const rect = el.getBoundingClientRect();
    const y = clamp(e.clientY - rect.top, 0, rect.height - 1);
    const mins = 7 * 60 + Math.floor(y / 26) * 30;
    const start = minutesToTime(mins);
    const end = minutesToTime(Math.min(23 * 60 + 30, mins + 60));
    openModal({ type: 'event', payload: { defaults: { date: d.date, start, end } } });
  },
  'edit-event': (d) => openModal({ type: 'event', payload: { id: d.id } }),
  'delete-event': (d) => {
    dismissModal();
    removeWithUndo('events', d.id, 'Event removed.', 'calendar');
  },

  /* habits + wellness */
  'toggle-habit': (d, el) => {
    const h = state.habits.find((x) => x.id === d.id);
    if (!h) return;
    const key = d.date || todayKey();
    if (key > todayKey()) return;
    if (!h.completions) h.completions = {};
    const anchor = anchorRect(el);
    if (!h.completions[key]) {
      const res = perform((s) => {
        const dayKey = `habitday:${h.id}:${key}`;
        const oldMark = Number(s.tombstones?.[dayKey]) || 0;
        const stamp = Math.max(Date.now(), oldMark + 1);
        h.completions[key] = stamp;
        if (s.tombstones) delete s.tombstones[dayKey];
        h.updatedAt = stamp;
      }, { active: key === todayKey(), xp: 10, key: `habit:${h.id}:${key}`, anchor });
      if (res.newLevel <= res.prevLevel) confetti({ small: true, anchor });
    } else {
      perform((s) => {
        delete h.completions[key];
        if (!s.tombstones || typeof s.tombstones !== 'object') s.tombstones = {};
        const mark = Date.now();
        s.tombstones[`habitday:${h.id}:${key}`] = mark;
        h.updatedAt = mark;
      }, { anchor });
    }
  },
  'add-habit': () => openModal({ type: 'habit' }),
  'edit-habit': (d) => openModal({ type: 'habit', payload: { id: d.id } }),
  'delete-habit': (d) => {
    dismissModal();
    removeWithUndo('habits', d.id, 'Habit removed.', 'habits');
  },
  'water-set': (d, el) => {
    const today = todayKey();
    const current = Number(state.wellness.water[today]) || 0;
    const count = Number(d.count) || 1;
    const next = current === count ? count - 1 : count;
    const anchor = anchorRect(el);
    perform((s) => {
      s.wellness.water[today] = Math.max(0, next);
      if (!s.wellness.updated) s.wellness.updated = {};
      s.wellness.updated[`water:${today}`] = Date.now();
    }, { active: next > 0, xp: next >= 8 ? 10 : 0, key: `water:${today}`, anchor });
    if (next === 8 && current < 8) toast('Eight glasses — beautifully hydrated.', 'droplet');
  },
  'sleep-step': (d, el) => {
    const today = todayKey();
    const prev = Number(state.wellness.sleep[today]) || 0;
    const next = clamp(round(prev + (Number(d.delta) || 0), 1), 0, 14);
    if (next === prev) return;
    perform((s) => {
      s.wellness.sleep[today] = next;
      if (!s.wellness.updated) s.wellness.updated = {};
      s.wellness.updated[`sleep:${today}`] = Date.now();
    }, { active: next > 0, xp: 5, key: `sleep:${today}`, anchor: anchorRect(el) });
  },
  'breathe-toggle': () => {
    if (ui.breathRunning) stopBreathingRuntime(true);
    else startBreathing();
  },

  /* gym */
  'open-import': () => { ui.importState = {}; openModal({ type: 'import' }); },
  'import-pick': () => { const input = document.getElementById('import-file-input'); if (input) input.click(); },
  'import-reset': () => { ui.importState = {}; renderModal(); const dz = modalRoot.querySelector('#import-dropzone'); if (dz) dz.focus(); },
  'download-sample-csv': () => {
    downloadBlob(sampleWorkoutCsv(), 'text/csv;charset=utf-8', 'meadow-sample-workouts.csv');
    toast('Sample CSV downloaded — open it to see the format.', 'download');
  },
  'confirm-import': () => {
    const st = ui.importState;
    if (!st || !st.workouts?.length) return;
    const imported = st.workouts;
    const n = imported.length;
    const anchor = anchorRect(document.getElementById('topbar-xp'));
    ui.modal = null; ui.importState = null; ui.view = 'gym'; renderModal();
    perform((s) => { s.workouts.unshift(...imported); }, { active: true, xp: Math.min(60, n * 15), key: `import:${uid('imp')}`, anchor });
    toast(`${n} workout${n === 1 ? '' : 's'} added to your log.`, 'gym');
  },
  'log-workout': () => openWorkoutModal(null),
  'mosaic-day': (d) => {
    if (!d.day) return;
    ui.gymMosaicDay = ui.gymMosaicDay === d.day ? '' : d.day;
    renderApp({ preserveScroll: true });
    const cell = [...document.querySelectorAll('.mosaic-cell[data-day]')].find((x) => x.dataset.day === d.day);
    if (cell) { try { cell.focus({ preventScroll: true }); } catch { /* noop */ } }
  },
  'edit-workout': (d) => {
    const w = state.workouts.find((x) => x.id === d.id);
    if (w) openWorkoutModal(w);
  },
  'delete-workout': (d) => {
    dismissModal();
    removeWithUndo('workouts', d.id, 'Workout removed.', 'gym');
  },
  'view-photo': (d) => openModal({ type: 'photo', payload: { id: d.id } }),
  'w-add-exercise': () => {
    syncWorkoutDraftFromDom();
    ui.workoutDraft.exercises.push({ name: '', sets: 3, reps: 8, weight: '', detail: '' });
    renderModal();
    const rows = modalRoot.querySelectorAll('.exercise-edit-row');
    const last = rows[rows.length - 1]?.querySelector('input[data-ex-field="name"]');
    if (last) last.focus();
  },
  'w-remove-exercise': (d) => {
    syncWorkoutDraftFromDom();
    ui.workoutDraft.exercises.splice(Number(d.index), 1);
    renderModal();
  },
  'w-photo-pick': () => { syncWorkoutDraftFromDom(); document.getElementById('workout-photo-input')?.click(); },
  'w-photo-remove': () => { syncWorkoutDraftFromDom(); ui.workoutDraft.photo = ''; renderModal(); },
  'focus-take-break': () => {
    const t = state.focusTimer;
    const durations = focusDurations(t);
    t.mode = 'break'; t.countUp = false; t.elapsedSec = 0; t.running = false; t.endsAt = null; t.remainingSec = (durations.break || 5) * 60;
    dismissModal(); commitLocal(); navigate('study');
  },
  'focus-complete-task': (d) => {
    const task = (state.tasks || []).find((x) => x.id === d.id);
    closeModal();
    if (!task) return;
    if (task.done) { toast('That to-do is already done.', 'check'); return; }
    actions['toggle-task']({ id: task.id }, null);
    const short = String(task.title || '').length > 44 ? `${String(task.title).slice(0, 43).trimEnd()}…` : String(task.title || '');
    setTimeout(() => toast(`“${short}” marked done.`, 'check'), 300);
  },
  'soundscape-toggle': (d) => {
    const res = toggleSoundscape(d.sound);
    if (res.error) { toast(res.error, 'info'); return; }
    const sc = SOUNDSCAPES.find((x) => x.id === res.activeId);
    renderApp({ preserveScroll: true });
    toast(res.playing ? `${sc?.name || 'Ambient sound'} playing softly.` : 'Ambient sound paused.', res.playing ? 'wind' : 'volumeOff');
  },

  /* study */
  'study-mode': (d) => {
    const t = state.focusTimer;
    const durations = focusDurations(t);
    const mode = ['focus', 'deep', 'break', 'custom'].includes(d.mode) ? d.mode : 'focus';
    t.mode = mode; t.countUp = false; t.elapsedSec = 0; t.running = false; t.endsAt = null; t.remainingSec = (durations[mode] || 25) * 60; t.sessionStart = null;
    commitLocal(); renderApp({ preserveScroll: true }); updateFocusRoomDom();
  },
  'timer-toggle': () => {
    focusTimerToggle();
    renderApp({ preserveScroll: true });
    updateFocusRoomDom();
  },
  'timer-reset': () => {
    focusTimerReset();
    renderApp({ preserveScroll: true });
    updateFocusRoomDom();
  },
  'timer-custom': () => openModal({ type: 'timer-custom' }),
  'timer-fullscreen': () => openFocusRoom(),
  'focus-exit': () => closeFocusRoom(),
  'focus-toggle': () => {
    focusTimerToggle();
    renderApp({ preserveScroll: true });
    updateFocusRoomDom();
  },
  'focus-reset': () => {
    focusTimerReset();
    renderApp({ preserveScroll: true });
    updateFocusRoomDom();
  },
  'focus-finish': () => {
    const res = focusTimerFinish();
    if (res && res.minutes > 0 && ui.focusRoomOpen) { closeFocusRoom(); return; }
    renderApp({ preserveScroll: true });
    updateFocusRoomDom();
  },
  'timer-countup-toggle': () => {
    focusTimerSetCountUp(!state.focusTimer.countUp);
    renderApp({ preserveScroll: true });
    updateFocusRoomDom();
  },
  'timer-finish': () => {
    focusTimerFinish();
    renderApp({ preserveScroll: true });
  },
  'log-study': () => openModal({ type: 'study' }),

  /* decks + review */
  'add-deck': () => { ui.deckEditing = false; ui.deckImportOpen = false; ui.deckImportText = ''; ui.deckDraft = { id: null, name: '', color: '#6c86a3', cards: [{ front: '', back: '' }] }; openModal({ type: 'deck' }); },
  'edit-deck': (d) => {
    const deck = state.decks.find((x) => x.id === d.id);
    if (!deck) return;
    ui.deckEditing = true; ui.deckImportOpen = false; ui.deckImportText = '';
    ui.deckDraft = { id: deck.id, name: deck.name, color: deck.color || '#6c86a3', cards: (deck.cards || []).map((c) => ({ ...c })) };
    openModal({ type: 'deck' });
  },
  'deck-add-card': () => {
    syncDeckDraftFromDom();
    if (!ui.deckDraft) ui.deckDraft = { id: null, name: '', color: '#6c86a3', cards: [] };
    ui.deckDraft.cards.push({ front: '', back: '' });
    renderModal();
    const rows = modalRoot.querySelectorAll('.deck-edit-row');
    rows[rows.length - 1]?.querySelector('[data-card-field="front"]')?.focus();
  },
  'deck-remove-card': (d) => {
    syncDeckDraftFromDom();
    ui.deckDraft.cards.splice(Number(d.index), 1);
    renderModal();
  },
  'deck-import-toggle': () => {
    syncDeckDraftFromDom();
    const ta = document.getElementById('deck-import-text');
    if (ta) ui.deckImportText = ta.value;
    ui.deckImportOpen = !ui.deckImportOpen;
    renderModal();
    if (ui.deckImportOpen) setTimeout(() => document.getElementById('deck-import-text')?.focus(), 40);
  },
  'deck-import-add': () => {
    syncDeckDraftFromDom();
    const ta = document.getElementById('deck-import-text');
    const text = ta ? ta.value : (ui.deckImportText || '');
    const res = parseCardImport(text, 500);
    if (!res.cards.length) { toast('Add at least one line like “Front | Back” to import.', 'cards'); if (ta) ta.focus(); return; }
    if (!ui.deckDraft) ui.deckDraft = { id: null, name: '', color: '#6c86a3', cards: [] };
    ui.deckDraft.cards.push(...res.cards);
    ui.deckImportOpen = false;
    ui.deckImportText = '';
    renderModal();
    toast(`Added ${res.cards.length} card${res.cards.length === 1 ? '' : 's'}${res.skipped ? ` · skipped ${res.skipped} line${res.skipped === 1 ? '' : 's'}` : ''}.`, 'cards');
  },
  'delete-deck': (d) => {
    dismissModal();
    removeWithUndo('decks', d.id, 'Deck removed.', 'cards');
  },
  'start-review': (d) => {
    const deck = state.decks.find((x) => x.id === d.id);
    if (!deck || !deck.cards?.length) return;
    const now = Date.now();
    const sorted = [...deck.cards].sort((a, b) => (Number(a.due || 0) <= now ? 0 : 1) - (Number(b.due || 0) <= now ? 0 : 1));
    ui.review = { deckId: deck.id, ids: sorted.map((c) => c.id), index: 0, flipped: false, got: 0, again: 0 };
    openModal({ type: 'review' });
  },
  'review-flip': () => {
    if (!ui.review) return;
    ui.review.flipped = !ui.review.flipped;
    renderModal();
    modalRoot.querySelector('.review-card')?.focus();
  },
  'review-rate': (d) => {
    const r = ui.review;
    if (!r || !r.flipped) return;
    const deck = state.decks.find((x) => x.id === r.deckId);
    const card = deck?.cards.find((c) => c.id === r.ids[r.index]);
    if (!deck || !card) return;
    const rating = d.rating === 'good' ? 'good' : 'again';
    const intervals = [5, 60 * 24, 60 * 24 * 3, 60 * 24 * 7, 60 * 24 * 14];
    const before = unlockedTrophies(state);
    const prevLevel = getLevelInfo(state.xp).index;
    card.reps = (Number(card.reps) || 0) + 1;
    if (rating === 'good') {
      card.box = Math.min(4, (Number(card.box) || 0) + 1);
      card.due = Date.now() + intervals[card.box] * 60000;
      r.got = (r.got || 0) + 1;
    } else {
      card.box = 0;
      card.lapses = (Number(card.lapses) || 0) + 1;
      card.due = Date.now() + intervals[0] * 60000;
      r.again = (r.again || 0) + 1;
    }
    let awarded = 0;
    if (rating === 'good') {
      const key = `card:${card.id}:${card.reps}`;
      if (!state.xpLog[key]) { state.xpLog[key] = 5; state.xp += 5; awarded = 5; }
    }
    deck.updatedAt = Date.now();
    commitLocal();
    r.index += 1; r.flipped = false;
    renderApp({ preserveScroll: true });
    if (awarded) floatXp(awarded, anchorRect(document.getElementById('topbar-xp')));
    const newLevel = getLevelInfo(state.xp).index;
    if (newLevel > prevLevel) { confetti(); ui.pendingLevelUp = newLevel; }
    if (r.index >= r.ids.length) confetti();
    renderModal();
    const fresh = unlockedTrophies(state).filter((id) => !before.includes(id));
    fresh.forEach((id, i) => { const t = TROPHIES.find((x) => x.id === id); if (t) setTimeout(() => toast(`Trophy unlocked · ${t.title}`, 'trophy'), 500 + i * 800); });
  },

  /* goals */
  'add-goal': () => openModal({ type: 'goal' }),
  'edit-goal': (d) => openModal({ type: 'goal', payload: { id: d.id } }),
  'delete-goal': (d) => { dismissModal(); removeWithUndo('goals', d.id, 'Goal removed.', 'target'); },
  'log-goal': (d) => openModal({ type: 'goal-progress', payload: { id: d.id } }),
  'goal-bump': (d) => {
    const goal = state.goals.find((g) => g.id === ui.modal?.payload?.id);
    const input = document.getElementById('goal-progress-input');
    if (!goal || !input) return;
    const next = Math.min(Number(goal.target) || Infinity, (Number(input.value) || 0) + (Number(d.amount) || 0));
    input.value = String(round(next, 2));
  },

  /* journal */
  'journal-mood': (d) => {
    ensureJournalDraft();
    ui.journalDraft.mood = Number(d.mood) || 3;
    document.querySelectorAll('.journal-editor .mood-btn').forEach((b) => {
      const on = Number(b.dataset.mood) === ui.journalDraft.mood;
      b.classList.toggle('selected', on); b.setAttribute('aria-pressed', String(on));
    });
    updateJournalSky(ui.journalDraft.mood);
  },
  'journal-energy': (d) => {
    ensureJournalDraft();
    ui.journalDraft.energy = Number(d.energy) || 3;
    document.querySelectorAll('.journal-editor .energy-dot').forEach((b) => b.classList.toggle('on', Number(b.dataset.energy) === ui.journalDraft.energy));
  },
  'delete-journal': (d) => { removeWithUndo('journal', d.id, 'Journal page removed.', 'feather'); },

  /* books */
  'add-book': () => openModal({ type: 'book' }),
  'edit-book': (d) => openModal({ type: 'book', payload: { id: d.id } }),
  'books-select': (d) => {
    const book = state.books.find((x) => x.id === d.id);
    if (!book || ui.bookSelected === book.id) return;
    ui.bookSelected = book.id;
    renderApp({ preserveScroll: true });
    const spine = [...document.querySelectorAll('.book-spine')].find((x) => x.dataset.id === book.id);
    if (spine) { try { spine.focus({ preventScroll: true }); } catch { /* noop */ } }
    if (window.matchMedia && window.matchMedia('(max-width: 980px)').matches) {
      const detail = document.querySelector('.book-detail');
      if (detail) {
        const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        try { detail.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'center' }); } catch { detail.scrollIntoView(); }
      }
    }
  },
  'upload-book-pdf': () => document.getElementById('book-pdf-input')?.click(),
  'pick-book-pdf': () => document.getElementById('book-pdf-file-input')?.click(),
  'remove-book-pdf': (d, btn) => {
    ui.bookPdfRemove = true;
    ui.bookPdfDraft = null;
    const input = document.getElementById('book-pdf-file-input');
    if (input) input.value = '';
    const status = modalRoot.querySelector('.book-pdf-status');
    if (status) status.textContent = 'PDF will be removed when you save.';
    btn?.remove();
  },
  'read-book': (d) => openBookForReading(d.id, d.page ? Number(d.page) : null),
  'delete-book': (d) => {
    const b = state.books.find((x) => x.id === d.id);
    if (!b) return;
    const remove = () => {
      deleteBookPdf(d.id).catch(() => {});
      perform((s) => { s.books = s.books.filter((x) => x.id !== d.id); });
      toast('Book removed from your shelf.', 'books');
    };
    if (b.pdf) {
      openModal({
        type: 'confirm', icon: 'trash', title: `Remove “${b.title}”?`,
        text: 'This also removes its PDF from this device. This cannot be undone.',
        confirmLabel: 'Remove book and PDF', danger: true,
        onConfirm: remove
      });
    } else {
      dismissModal();
      removeWithUndo('books', d.id, 'Book removed from your shelf.', 'books');
    }
  },
  'start-book': (d) => {
    const b = state.books.find((x) => x.id === d.id);
    if (!b) return;
    perform((s) => { const x = s.books.find((y) => y.id === d.id); if (x) { x.status = 'reading'; x.startedAt = x.startedAt || todayKey(); } });
    if (b.pdf) openBookForReading(d.id);
    else toast(`Enjoy “${b.title}”. A few pages is a lovely start.`, 'bookOpen');
  },

  /* money */
  'money-prev': () => shiftMoneyMonth(-1),
  'money-next': () => shiftMoneyMonth(1),
  'money-category': (d, el) => {
    const key = String(d.category || '');
    if (key && !Object.prototype.hasOwnProperty.call(EXPENSE_CATEGORIES, key)) return;
    const prev = ui.moneyCategory || '';
    const next = key && prev !== key ? key : '';
    if (prev === next) return;
    const origin = el && el.closest ? el.closest('[data-action="money-category"]') : null;
    const originKind = origin && origin.classList.contains('bloom-petal') ? 'bloom-petal' : origin && origin.classList.contains('bd-row') ? 'bd-row' : '';
    const originCategory = origin?.dataset.category || '';
    ui.moneyCategory = next;
    renderApp({ preserveScroll: true });
    let target = originKind ? [...document.querySelectorAll(`.${originKind}`)].find((x) => x.dataset.category === (key || originCategory)) : null;
    if (!target && !next && prev) target = [...document.querySelectorAll('.bd-row')].find((x) => x.dataset.category === prev) || null;
    if (!target) target = document.querySelector('.bd-row') || document.querySelector('.bloom-petal');
    if (target) { try { target.focus({ preventScroll: true }); } catch { /* noop */ } }
  },
  'add-expense': () => {
    const cur = todayKey().slice(0, 7);
    const month = ui.moneyMonth || cur;
    const defaultDate = month === cur ? todayKey() : `${month}-15`;
    openModal({ type: 'expense', payload: { date: defaultDate } });
  },
  'delete-expense': (d) => { removeWithUndo('expenses', d.id, 'Expense removed.', 'money'); },
  'edit-budget': () => openModal({ type: 'budget' }),
  'add-bill': () => openModal({ type: 'bill' }),
  'edit-bill': (d) => openModal({ type: 'bill', payload: { id: d.id } }),
  'delete-bill': (d) => { dismissModal(); removeWithUndo('bills', d.id, 'Bill removed.', 'receipt'); },
  'bill-toggle-paid': (d, el) => {
    const b = (state.bills || []).find((x) => x.id === d.id);
    if (!b) return;
    const key = todayKey().slice(0, 7);
    const paying = !(b.paid && b.paid[key]);
    const anchor = anchorRect(el);
    const now = Date.now();
    perform((s) => {
      const bill = s.bills.find((x) => x.id === b.id);
      if (!bill) return;
      if (!bill.paid || typeof bill.paid !== 'object') bill.paid = {};
      if (paying) {
        bill.paid[key] = now;
        if (bill.paidOff && typeof bill.paidOff === 'object') {
          delete bill.paidOff[key];
          if (!Object.keys(bill.paidOff).length) delete bill.paidOff;
        }
      } else {
        delete bill.paid[key];
        bill.paidOff = { ...(bill.paidOff && typeof bill.paidOff === 'object' ? bill.paidOff : {}), [key]: now };
      }
      bill.updatedAt = now;
    }, { xp: paying ? 5 : 0, key: `bill:${b.id}:${key}`, anchor });
    toast(paying ? `${b.name} marked paid.` : `${b.name} marked not paid.`, paying ? 'check' : 'undo');
  },

  /* notes */
  'add-note': () => openModal({ type: 'note' }),
  'edit-note': (d) => openModal({ type: 'note', payload: { id: d.id } }),
  'toggle-pin': (d) => {
    const n = state.notes.find((x) => x.id === d.id);
    if (!n) return;
    perform(() => { n.pinned = !n.pinned; });
    toast(n.pinned ? 'Note pinned to the top.' : 'Note unpinned.', 'pin');
  },
  'delete-note': (d) => { dismissModal(); removeWithUndo('notes', d.id, 'Note removed.', 'notes'); },
  'notes-filter': (d) => {
    const f = ['all', 'reading', 'pinned'].includes(d.filter) ? d.filter : 'all';
    if ((ui.notesFilter || 'all') === f) return;
    ui.notesFilter = f;
    renderApp({ preserveScroll: true });
  },

  /* web page */
  'web-add': (d) => openModal({ type: 'web-link', payload: { preset: WEB_PRESETS[d.preset] || {} } }),
  'web-edit': (d) => openModal({ type: 'web-link', payload: { id: d.id } }),
  'web-delete': (d) => { dismissModal(); removeWithUndo('webLinks', d.id, 'Website removed.', 'globe'); },
  'web-filter': (d) => {
    const c = d.category === 'all' || WEB_CATEGORIES[d.category] ? d.category : 'all';
    if ((ui.webCategory || 'all') === c) return;
    ui.webCategory = c;
    renderApp({ preserveScroll: true });
  },
  'web-clear-search': () => {
    ui.webQuery = '';
    const input = document.getElementById('web-search');
    if (input) { input.value = ''; input.focus(); }
    filterWebCardsDom('');
  },
  'score-select-day': (d) => {
    const today = todayKey();
    const k = String(d.date || '');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(k) || k > today) return;
    if (scoreSelectedDay() === k && ui.scoreDaySetOn === today) return;
    ui.scoreDay = k; ui.scoreDaySetOn = today;
    renderApp({ preserveScroll: true });
  },
  'score-week': (d) => {
    const today = todayKey();
    const selected = scoreSelectedDay();
    const dir = Number(d.dir) < 0 ? -1 : 1;
    let next = dateKey(addDays(parseDateKey(selected), 7 * dir));
    if (next > today) {
      if (selected === today) return;
      next = today;
    }
    if (next === selected) return;
    ui.scoreDay = next === today ? null : next;
    ui.scoreDaySetOn = today;
    renderApp({ preserveScroll: true });
  },
  'score-cheer': () => {
    const k = scoreSelectedDay();
    const detail = dailyScore(state, k);
    const card = document.querySelector('.score-card');
    if (card) {
      card.classList.remove('cheering');
      void card.offsetWidth;
      card.classList.add('cheering');
      setTimeout(() => card.classList.remove('cheering'), 950);
    }
    toast(`${detail.tier.name} · ${detail.score} out of 100. ${detail.tier.message}`, detail.tier.icon);
  },
  'score-jump': () => {
    const today = todayKey();
    if (scoreSelectedDay() !== today) {
      ui.scoreDay = null; ui.scoreDaySetOn = today;
      renderApp({ preserveScroll: true });
    }
    const card = document.querySelector('.score-card');
    if (!card) return;
    const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    card.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'center' });
    card.classList.remove('cheering');
    void card.offsetWidth;
    card.classList.add('cheering');
    setTimeout(() => card.classList.remove('cheering'), 950);
  },
  'score-focus': () => {
    const t = state.focusTimer;
    const started = !t.running;
    if (started) {
      t.mode = 'focus'; t.countUp = false; t.elapsedSec = 0;
      t.endsAt = null; t.sessionStart = null;
      t.remainingSec = 25 * 60;
      focusTimerToggle();
    }
    navigate('study');
    toast(started ? 'Your 25-minute focus session is running. You’ve got this.' : 'A focus session is already running — keep going.', 'play');
  },

  /* weekly reset */
  'reset-back': () => {
    const step = ui.resetDraft.step || 0;
    const field = ['wentWell', 'canWait', 'next'][step];
    const input = document.getElementById('reset-input');
    if (input && field) ui.resetDraft[field] = input.value;
    ui.resetDraft.step = Math.max(0, step - 1);
    renderModal();
    const nextInput = document.getElementById('reset-input'); if (nextInput) { nextInput.focus(); nextInput.setSelectionRange(nextInput.value.length, nextInput.value.length); }
  },

  /* settings */
  'theme-select': (d) => {
    const t = THEMES.find((x) => x.id === d.theme);
    if (!t) return;
    state.profile.theme = t.id; state.profile.accent = '';
    state.profile.updatedAt = Date.now();
    commitLocal(); renderApp({ preserveScroll: true });
    toast(`${t.name} theme applied.`, 'palette');
  },
  'accent-select': (d) => { state.profile.accent = d.accent || ''; state.profile.updatedAt = Date.now(); commitLocal(); renderApp({ preserveScroll: true }); },
  'accent-reset': () => { state.profile.accent = ''; state.profile.updatedAt = Date.now(); commitLocal(); renderApp({ preserveScroll: true }); },
  'hero-art-select': (d) => {
    const opt = HERO_ART_OPTIONS.find((o) => o.id === d.art);
    if (!opt) return;
    if ((state.profile.heroArt || 'meadow') === opt.id) return;
    state.profile.heroArt = opt.id;
    state.profile.updatedAt = Date.now();
    commitLocal(); renderApp({ preserveScroll: true });
    toast(`${opt.name} is now your Today illustration.`, opt.icon);
  },
  'hero-art-cycle': () => {
    const cur = HERO_ART_IDS.includes(state.profile.heroArt) ? state.profile.heroArt : 'meadow';
    const next = HERO_ART_OPTIONS[(HERO_ART_OPTIONS.findIndex((o) => o.id === cur) + 1) % HERO_ART_OPTIONS.length];
    state.profile.heroArt = next.id;
    state.profile.updatedAt = Date.now();
    commitLocal(); renderApp({ preserveScroll: true });
    toast(`Today illustration: ${next.name}. Change it any time in Settings.`, next.icon);
  },
  'open-today-widgets': () => openModal({ type: 'today-widgets' }),
  'open-view-widgets': (d) => {
    const view = isViewKey(d.view) ? String(d.view) : (isViewKey(ui.view) ? ui.view : 'today');
    if (view === 'today') openModal({ type: 'today-widgets' });
    else openModal({ type: 'widgets', view });
  },
  'today-widget-toggle': (d) => {
    const id = String(d.widget || '');
    const widget = TODAY_WIDGETS.find((w) => w.id === id);
    if (!widget) return;
    const hidden = new Set(Array.isArray(state.profile.todayHidden) ? state.profile.todayHidden : []);
    const turningOn = hidden.has(id);
    if (turningOn) hidden.delete(id); else hidden.add(id);
    applyTodayHidden([...hidden], turningOn ? `${widget.name} is back on Today.` : `${widget.name} hidden from Today.`, widget.icon);
  },
  'today-widgets-reset': () => {
    const hadHidden = Array.isArray(state.profile.todayHidden) && state.profile.todayHidden.length > 0;
    applyTodayHidden([], hadHidden ? 'All Today widgets are showing again.' : '', 'sparkle');
  },
  'view-widget-toggle': (d) => {
    const view = isViewKey(d.view) ? String(d.view) : '';
    if (!view) return;
    if (view === 'today') return actions['today-widget-toggle'](d);
    const widget = VIEW_WIDGETS[view].find((w) => w.id === String(d.widget || ''));
    if (!widget) return;
    const map = state.profile.widgetHidden && typeof state.profile.widgetHidden === 'object' && !Array.isArray(state.profile.widgetHidden) ? state.profile.widgetHidden : {};
    const hidden = new Set(Array.isArray(map[view]) ? map[view] : []);
    const turningOn = hidden.has(widget.id);
    if (turningOn) hidden.delete(widget.id); else hidden.add(widget.id);
    const pageTitle = VIEW_TITLES[view] || view;
    applyViewHidden(view, [...hidden], turningOn ? `${widget.name} is back on ${pageTitle}.` : `${widget.name} hidden from ${pageTitle}.`, widget.icon);
  },
  'view-widgets-reset': (d) => {
    const view = isViewKey(d.view) ? String(d.view) : '';
    if (!view) return;
    if (view === 'today') return actions['today-widgets-reset']();
    const map = state.profile.widgetHidden && typeof state.profile.widgetHidden === 'object' && !Array.isArray(state.profile.widgetHidden) ? state.profile.widgetHidden : {};
    const hadHidden = Array.isArray(map[view]) && map[view].length > 0;
    const pageTitle = VIEW_TITLES[view] || view;
    applyViewHidden(view, [], hadHidden ? `All ${pageTitle} widgets are showing again.` : '', 'sparkle');
  },
  'settings-widget-page': (d) => {
    const view = isViewKey(d.view) ? String(d.view) : 'today';
    ui.widgetSettingsPage = view;
    renderApp({ preserveScroll: true });
    const target = document.querySelector(`#settings-today-widgets [data-action="settings-widget-page"][data-view="${view}"]`);
    if (target) { try { target.focus({ preventScroll: true }); } catch { /* noop */ } }
  },
  'bg-upload': () => document.getElementById('bg-file-input')?.click(),
  'bg-remove': () => { state.profile.background = ''; state.profile.updatedAt = Date.now(); commitLocal(); renderApp({ preserveScroll: true }); toast('Background photo removed.', 'image'); },
  'jarvis-ai-test': async (d, btn) => {
    const form = document.querySelector('#settings-jarvis-ai form');
    if (!form) return;
    const cfg = applyAiConfig(readAiForm(form), { rerender: false });
    const info = aiStatus(cfg);
    if (cfg.provider === 'off') { toast('AI answers are off. Pick an AI service first.', 'info'); return; }
    if (!info.ready) { toast(`Add your free ${AI_PROVIDERS[cfg.provider].short} API key first, then test again.`, 'lock'); return; }
    const original = btn ? btn.innerHTML : '';
    if (btn) { btn.disabled = true; btn.textContent = 'Testing…'; }
    toast('Testing Jarvis AI…', 'sparkle');
    let out;
    try {
      out = await askJarvisAi({ text: 'Reply with exactly: Ready', state, config: cfg, timeoutMs: 20000 });
    } catch {
      out = { ok: false, error: 'The AI test did not work. Please try again.' };
    }
    if (btn) { btn.disabled = false; if (btn.isConnected) btn.innerHTML = original; }
    if (out.ok) {
      const raw = out.mode === 'commands' ? (out.commands || []).join('; ') : String(out.text || '');
      const shown = raw.length > 80 ? `${raw.slice(0, 80)}…` : raw;
      if (shown) toast(`AI replied: “${shown}”`, 'sparkle');
      else toast('The AI answered, but the reply was empty. Try Test AI again.', 'info');
    } else {
      toast(out.error || 'The AI test did not work. Please try again.', 'info');
    }
  },
  'export-data': () => {
    const payload = { app: 'meadow', version: 1, exportedAt: new Date().toISOString(), state };
    downloadBlob(JSON.stringify(payload, null, 2), 'application/json', `meadow-backup-${todayKey()}.json`);
    toast('Planner exported. PDF books stay on this device.', 'download');
  },
  'export-calendar': () => {
    downloadBlob(buildCalendarIcs(state), 'text/calendar;charset=utf-8', calendarFileName());
    toast('Calendar exported. Open the .ics file in your calendar app to see these events there.', 'calendar');
  },
  'import-calendar': () => document.getElementById('ics-file-input')?.click(),
  'ics-import-confirm': () => {
    const st = ui.icsImport;
    if (!st || !st.events || !st.events.length) { dismissModal(); return; }
    const now = Date.now();
    const added = st.events.map((ev, i) => ({
      id: uid('e'), title: ev.title, date: ev.date, start: ev.start || '', end: ev.end || '',
      category: CATEGORY_META[ev.category] ? ev.category : 'personal', location: ev.location || '', notes: ev.notes || '',
      createdAt: now + i, updatedAt: now + i
    }));
    ui.calSelected = added[0].date; ui.calCursor = added[0].date; ui.icsImport = null;
    dismissModal();
    perform((s) => { s.events.push(...added); }, { render: false, noTrophies: true });
    navigate('calendar');
    toast(`Imported ${added.length} event${added.length === 1 ? '' : 's'} into your calendar.`, 'calendar');
  },
  'share-week-card': async () => {
    let preview;
    try { preview = await makeWeekCardPreview(state); } catch (err) { console.error('Week card error', err); toast('The week card could not be drawn in this browser.', 'info'); return; }
    if (!preview) { toast('Nothing to share yet. Add a little to your week first.', 'info'); return; }
    ui.weekCard = preview;
    openModal({ type: 'week-card' });
  },
  'download-week-card': () => {
    const p = ui.weekCard;
    if (!p?.dataUrl) return;
    const a = document.createElement('a');
    a.href = p.dataUrl; a.download = p.fileName || `meadow-week-${todayKey()}.png`;
    document.body.appendChild(a); a.click(); a.remove();
    toast('Week card saved as a PNG image.', 'download');
  },
  'copy-week-summary': async () => {
    const text = ui.weekCard?.text || '';
    if (!text) return;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) { await navigator.clipboard.writeText(text); toast('Week summary copied.', 'notes'); return; }
    } catch { /* fall through to the selection fallback */ }
    try {
      const ta = document.createElement('textarea');
      ta.value = text; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      const ok = document.execCommand('copy');
      ta.remove();
      toast(ok ? 'Week summary copied.' : 'Could not copy automatically in this browser.', ok ? 'notes' : 'info');
    } catch { toast('Could not copy automatically in this browser.', 'info'); }
  },
  'install-app': async () => {
    const moreTrigger = ui.moreOpen ? closeMoreSheet() : null;
    if (pwaState.standalone || isStandaloneMode()) { ui.installStandalone = true; openModal({ type: 'install-help', trigger: moreTrigger }); return; }
    if (pwaState.prompt) {
      const prompt = pwaState.prompt;
      pwaState.prompt = null; pwaState.ready = false; ui.installReady = false;
      try {
        prompt.prompt();
        const choice = await prompt.userChoice;
        renderApp({ preserveScroll: true });
        if (choice && choice.outcome === 'accepted') { toast('Installing Meadow. Look for it on your home screen or in your apps.', 'download'); return; }
        toast('No problem — you can install any time from Settings.', 'leaf');
      } catch (err) { console.error('Install prompt error', err); openModal({ type: 'install-help', trigger: moreTrigger }); }
      return;
    }
    openModal({ type: 'install-help', trigger: moreTrigger });
  },
  'import-data': () => document.getElementById('backup-file-input')?.click(),
  'restore-sample': () => openModal({
    type: 'confirm', icon: 'reset', title: 'Restore the sample week?', text: 'This replaces everything in your planner with the original sample content. Export a backup first if you want to keep your current data.', confirmLabel: 'Restore sample week', danger: true,
    onConfirm: () => {
      saveSyncBackup(state);
      state = reconcileRestoredState(state, createSeedState());
      commitLocal();
      ui.syncBackupAvailable = true;
      clearBookPdfs().catch(() => {});
      ui = freshUi(); ui.journalDraft = null;
      ui.sync = syncStatus();
      ui.syncBackupAvailable = !!getSyncBackup();
      if (jarvis) jarvis.clearHistory();
      renderApp({ scrollTop: true });
      toast('Sample week restored. Have a wander.', 'leaf');
    }
  }),
  'start-fresh': () => confirmStartFresh(),

  /* sync */
  'sync-now': async () => {
    if (!ui.sync || !ui.sync.signedIn) return;
    const res = await syncNow();
    if (res.ok) toast('Synced.', 'restart');
    else toast(res.error || 'Sync did not finish. Your data is still here.', 'info');
  },
  'sync-revert': () => openModal({
    type: 'confirm', icon: 'reset', title: 'Revert the last sync?',
    text: 'This puts your planner back to how it was just before the last change came from sync. It removes old demo items too. This puts the restored copy on your other devices as well.',
    confirmLabel: 'Revert last sync',
    onConfirm: async () => {
      const res = await revertLastSync();
      ui.syncBackupAvailable = !!getSyncBackup();
      toast(res.message, res.ok ? 'check' : 'info');
      renderApp({ preserveScroll: true });
    }
  }),
  'sync-google': async () => {
    ui.syncNotice = '';
    const res = await signInWithGoogle();
    if (!res.ok) { ui.syncNotice = res.message; renderApp({ preserveScroll: true }); }
  },
  'sync-signout': async () => {
    await signOutSync({ keepBackup: true });
    ui.syncDraft = { step: 'email', email: '', code: '' };
    ui.syncNotice = 'Signed out. Sync is paused on this device.';
    renderApp({ preserveScroll: true });
  },
  'sync-off': () => openModal({
    type: 'confirm', icon: 'phoneOff', title: 'Turn sync off on this device?',
    text: 'Your planner stays on this device and nothing is deleted from the cloud. You can turn sync back on by signing in again.',
    confirmLabel: 'Turn sync off',
    onConfirm: () => {
      const res = turnOffSync();
      ui.syncDraft = { step: 'email', email: '', code: '' };
      ui.syncNotice = res.message;
      renderApp({ preserveScroll: true });
    }
  }),
  'sync-change-email': () => {
    ui.syncDraft = { ...(ui.syncDraft || {}), step: 'email', code: '' };
    ui.syncNotice = '';
    renderApp({ preserveScroll: true });
  },

  /* music */
  'music-toggle-lid': () => {
    ui.musicOpen = !ui.musicOpen;
    if (ui.musicOpen) preloadYouTubeApi().catch(() => {});
    renderApp({ preserveScroll: true });
    focusMusicByAttr('lid-toggle');
  },
  'music-exit-youtube': () => { musicExitYouTube(); },
  'music-open-setup': () => {
    ui.musicOpen = true;
    preloadYouTubeApi().catch(() => {});
    const snap = getMusicSnapshot();
    if (snap.youtube?.active) musicExitYouTube();
    if (snap.demo) musicExitDemo();
    renderApp({ preserveScroll: true });
    window.setTimeout(() => {
      const setup = document.getElementById('music-setup');
      if (setup) {
        const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        setup.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
      }
      const input = document.getElementById('music-client-id');
      if (input) { try { input.focus({ preventScroll: true }); } catch { /* noop */ } }
    }, 140);
  },
  'music-demo': () => {
    ui.musicOpen = true;
    ui.musicQuery = '';
    musicStartDemo();
    window.setTimeout(() => { focusMusicByAttr('deck-toggle'); }, 0);
  },
  'music-demo-connect': () => {
    musicExitDemo();
    window.setTimeout(() => {
      const input = document.getElementById('music-client-id');
      if (!input) return;
      const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      try {
        input.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'center' });
        input.focus({ preventScroll: true });
      } catch { /* noop */ }
    }, 100);
  },
  'music-exit-demo': () => {
    musicExitDemo();
    window.setTimeout(() => { focusMusicByAttr('music-open-setup-top'); }, 0);
  },
  'music-forget-client': () => {
    ui.musicClientDraft = '';
    musicForgetClient();
    toast('Saved Spotify Client ID removed from this device.', 'trash');
    window.setTimeout(() => { const input = document.getElementById('music-client-id'); if (input) { try { input.focus({ preventScroll: true }); } catch { /* noop */ } } }, 0);
  },
  'music-refresh': () => { musicRefresh().catch(() => {}); },
  'music-disconnect': () => {
    ui.musicQuery = '';
    musicDisconnect();
    toast('Spotify disconnected. Your Client ID stays on this device.', 'headphones');
    window.setTimeout(() => { const input = document.getElementById('music-client-id'); if (input) { try { input.focus({ preventScroll: true }); } catch { /* noop */ } } }, 0);
  },
  'music-clear-error': () => { musicClearError(); },
  'music-toggle': () => { musicToggle(); },
  'music-next': () => { musicSkip(1); },
  'music-prev': () => { musicSkip(-1); },
  'music-mute': () => { musicToggleMute(); },
  'music-play-item': (d) => { musicPlayItem(d.key || ''); },
  'music-device': (d) => {
    const id = String(d.deviceId || '');
    if (!id) return;
    const snap = getMusicSnapshot();
    const device = (snap.devices || []).find((x) => x.id === id);
    const name = device?.name || (snap.playback?.deviceId === id ? snap.playback?.deviceName : '') || (snap.sdk?.deviceId === id ? 'Meadow Hi-Fi' : 'the new speaker');
    if (snap.playback?.deviceId === id) { toast(`Already playing on ${name}.`, 'speaker'); return; }
    musicTransferDevice(id).then((ok) => { if (ok) toast(`Playback moved to ${name}.`, 'speaker'); });
  },
  'music-focus-search': () => {
    const input = document.getElementById('music-search-input');
    if (!input) return;
    const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    try { input.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'center' }); input.focus({ preventScroll: true }); } catch { /* noop */ }
  },
  'music-clear-search': () => {
    ui.musicQuery = '';
    musicClearSearch();
    window.setTimeout(() => { const input = document.getElementById('music-search-input'); if (input) { try { input.focus({ preventScroll: true }); } catch { /* noop */ } } }, 0);
  },
  'music-focus-crate': () => {
    const crate = document.getElementById('music-crate');
    if (!crate) return;
    const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    crate.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
    window.setTimeout(() => {
      const first = crate.querySelector('[data-action="music-play-item"]');
      if (first) { try { first.focus({ preventScroll: true }); } catch { /* noop */ } }
    }, reduce ? 40 : 360);
  },
  'music-copy-redirect': async () => {
    const value = musicRedirectUri();
    if (!value) return;
    try {
      if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(value);
      else {
        const ta = document.createElement('textarea');
        ta.value = value; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
        document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove();
      }
      toast('Redirect URI copied. Paste it into your Spotify app settings.', 'check');
    } catch {
      toast('Could not copy. Select the address and copy it by hand.', 'info');
    }
  }
};

function setMoneyMonth(month) {
  const next = String(month || '');
  if (!next) return;
  if (ui.moneyMonth !== next) ui.moneyCategory = '';
  ui.moneyMonth = next;
}

function shiftMoneyMonth(delta) {
  const cur = ui.moneyMonth || todayKey().slice(0, 7);
  const [y, m] = cur.split('-').map(Number);
  const d = new Date(y, m - 1 + delta, 1, 12);
  setMoneyMonth(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
  renderApp({ preserveScroll: true });
}

function confirmStartFresh() {
  openModal({
    type: 'confirm', icon: 'leaf', title: 'Start with a fresh page?', text: 'This clears the sample content and starts a blank planner. Your name, theme and rhythm settings stay. This cannot be undone.', confirmLabel: 'Start fresh', danger: true,
    onConfirm: () => {
      const p = state.profile || {};
      const keep = { name: p.name || '', theme: p.theme || 'cream', accent: p.accent || '', background: p.background || '', currency: p.currency || 'USD', weightUnit: p.weightUnit || 'kg', weeklyGymGoal: p.weeklyGymGoal ?? 4, weeklyStudyGoal: p.weeklyStudyGoal ?? 300, monthlyBudget: p.monthlyBudget ?? 1200, booksGoal: p.booksGoal ?? 12, welcomeDismissed: true };
      stopBreathingRuntime(false);
      saveSyncBackup(state);
      state = reconcileRestoredState(state, createBlankState(keep));
      commitLocal();
      ui.syncBackupAvailable = true;
      clearBookPdfs().catch(() => {});
      ui = freshUi(); ui.journalDraft = null; ui.view = 'today';
      ui.sync = syncStatus();
      ui.syncBackupAvailable = !!getSyncBackup();
      if (jarvis) jarvis.clearHistory();
      renderApp({ scrollTop: true });
      toast('A fresh page. Add your first ritual or to-do whenever you like.', 'leaf');
    }
  });
}

/* ============================================================
   FORMS
   ============================================================ */
const forms = {
  'day-plan-add': (form) => {
    const input = form.querySelector('input[name="entry"]');
    const text = (input?.value || '').trim();
    if (!text) { input?.focus(); return; }
    const parsed = parsePlanBlock(text);
    if (!parsed.title) { toast('Add a name for the to-do — try “Bio HW 1pm–2pm”.', 'info'); input?.focus(); return; }
    addDayTodo(parsed, { anchor: anchorRect(form) });
  },
  'day-plan-overslept': (form, e) => {
    const fd = new FormData(form);
    const mode = String(e?.submitter?.value || 'keep') === 'skip' ? 'skip' : 'keep';
    const wakeRaw = String(fd.get('wake') || '');
    const now = new Date();
    const nowMin = now.getHours() * 60 + now.getMinutes();
    const wakeMin = validPlanTime(wakeRaw) ? timeToMinutes(wakeRaw) : nowMin;
    ui.dayPlanOverslept = false;
    const res = runPlanRebuild({ startMin: wakeMin, skipBefore: mode === 'skip' ? wakeMin : null });
    if (!res) renderApp({ preserveScroll: true });
  },
  'quick-capture': (form) => {
    const input = form.querySelector('input[name="text"]');
    const text = (input?.value || '').trim();
    if (!text) { input?.focus(); return; }
    addParsedTask(text, anchorRect(form));
  },
  'quick-add-modal': (form) => {
    const input = form.querySelector('input[name="text"]');
    const text = (input?.value || '').trim();
    if (!text) { input?.focus(); return; }
    const parsed = parseQuickCapture(text);
    if (!parsed.title) { toast('Add a few words for the to-do.', 'info'); return; }
    const task = { id: uid('t'), title: parsed.title, due: parsed.due, time: parsed.time, end: parsed.end || '', category: parsed.category, priority: parsed.priority, notes: '', done: false, createdAt: Date.now() };
    dismissModal();
    perform((s) => { s.tasks.push(task); }, { anchor: anchorRect(document.getElementById('topbar-xp')) });
    toast(`Added: ${task.title}${task.due ? ` · ${relativeDay(task.due)}` : ''}`, 'todo');
  },
  'task-form': (form) => {
    const fd = new FormData(form);
    const title = String(fd.get('title') || '').trim();
    if (!title) return;
    const recurrence = TASK_RECURRENCE[String(fd.get('recurrence') || '')] ? String(fd.get('recurrence')) : '';
    let due = String(fd.get('due') || '') || null;
    if (recurrence && !due) due = todayKey();
    const rawTime = String(fd.get('time') || '');
    const rawEnd = String(fd.get('end') || '');
    const time = validPlanTime(rawTime) && rawTime !== '23:59' ? rawTime : '';
    let end = time && validPlanTime(rawEnd) ? rawEnd : '';
    if (end && timeToMinutes(end) <= timeToMinutes(time)) end = '';
    const data = { title, due, time, end, category: String(fd.get('category') || 'personal'), priority: String(fd.get('priority') || 'medium'), recurrence, notes: String(fd.get('notes') || '').trim() };
    const id = form.dataset.id;
    dismissModal();
    if (id) {
      perform((s) => {
        const t = s.tasks.find((x) => x.id === id);
        if (!t) return;
        // Remember the old length before the times change, so clearing or shortening
        // a time keeps a sensible duration for the Day plan.
        const oldSpan = todoSpan(t);
        const oldMins = Math.round(Number(t.mins)) > 0 ? Math.round(Number(t.mins)) : 0;
        Object.assign(t, data);
        if (time) {
          const dur = end ? timeToMinutes(end) - timeToMinutes(time) : ((oldSpan ? oldSpan.e - oldSpan.s : 0) || oldMins || 30);
          t.mins = clamp(Math.round(dur), 5, 600);
        } else if (oldSpan) {
          t.mins = clamp(Math.round(oldSpan.e - oldSpan.s), 5, 600);
        }
      });
      toast('To-do updated.', 'edit');
    } else {
      perform((s) => {
        const task = { id: uid('t'), ...data, done: false, createdAt: Date.now() };
        if (time) task.mins = end ? clamp(timeToMinutes(end) - timeToMinutes(time), 5, 600) : 30;
        s.tasks.push(task);
      });
      toast('To-do added.', 'todo');
    }
  },
  'event-form': (form) => {
    const fd = new FormData(form);
    const title = String(fd.get('title') || '').trim();
    const date = String(fd.get('date') || todayKey());
    if (!title) return;
    let start = String(fd.get('start') || '');
    let end = String(fd.get('end') || '');
    if (start && !end) end = minutesToTime(Math.min(23 * 60 + 59, timeToMinutes(start) + 60));
    if (start && end && timeToMinutes(end) <= timeToMinutes(start)) end = minutesToTime(Math.min(23 * 60 + 59, timeToMinutes(start) + 30));
    if (!start) end = '';
    const data = { title, date, start, end, category: String(fd.get('category') || 'personal'), location: String(fd.get('location') || '').trim(), notes: String(fd.get('notes') || '').trim() };
    const id = form.dataset.id;
    ui.calSelected = date;
    if (ui.view === 'calendar' && (ui.calMode || 'month') === 'week' && !weekKeys(parseDateKey(ui.calCursor)).includes(date)) ui.calCursor = date;
    else if (ui.view === 'calendar' && String(ui.calCursor || '').slice(0, 7) !== date.slice(0, 7)) ui.calCursor = date;
    dismissModal();
    if (id) {
      perform((s) => { const e = s.events.find((x) => x.id === id); if (e) Object.assign(e, data); });
      toast('Event updated.', 'calendar');
    } else {
      perform((s) => { s.events.push({ id: uid('e'), ...data }); });
      toast(`Added to your calendar · ${relativeDay(date)}`, 'calendar');
    }
  },
  'habit-form': (form) => {
    const fd = new FormData(form);
    const name = String(fd.get('name') || '').trim();
    if (!name) return;
    const data = { name, icon: String(fd.get('icon') || 'stretch'), color: String(fd.get('color') || '#71875f'), targetPerWeek: clamp(Number(fd.get('targetPerWeek')) || 7, 1, 7) };
    const id = form.dataset.id;
    dismissModal();
    if (id) {
      perform((s) => { const h = s.habits.find((x) => x.id === id); if (h) Object.assign(h, data); });
      toast('Habit updated.', 'edit');
    } else {
      perform((s) => { s.habits.push({ id: uid('h'), ...data, createdAt: todayKey(), completions: {} }); });
      toast('New ritual planted. One small day at a time.', 'habits');
    }
  },
  'workout-form': (form) => {
    syncWorkoutDraftFromDom();
    const d = ui.workoutDraft;
    if (!d) return;
    const unit = state.profile.weightUnit || 'kg';
    const name = String(d.name || '').trim();
    if (!name) { toast('Give this workout a name.', 'info'); const el = form.querySelector('[name="name"]'); if (el) el.focus(); return; }
    const date = d.date || todayKey();
    const exercises = [];
    for (const ex of d.exercises || []) {
      const exName = String(ex.name || '').trim();
      const setsCount = clamp(Math.round(Number(ex.sets) || 0), 0, 30);
      const reps = clamp(Math.round(Number(ex.reps) || 0), 0, 999);
      const weightDisplay = Math.max(0, Number(ex.weight) || 0);
      const weightKg = round(displayToKg(weightDisplay, unit), 2);
      const sets = [];
      // Keep non-uniform sets from imported logs unless the sets/reps/weight fields were actually changed.
      const orig = Array.isArray(ex.origSets) ? ex.origSets : null;
      const origWeight = Math.max(0, Number(ex.origWeight) || 0);
      const untouched = !!(orig && orig.length && setsCount === (Number(ex.origCount) || orig.length) && reps === (Number(ex.origReps) || 0) && Math.abs(weightDisplay - origWeight) < 0.05);
      if (untouched) {
        for (const s of orig) sets.push({ reps: clamp(Math.round(Number(s.reps) || 0), 0, 999), weight: round(displayToKg(Math.max(0, Number(s.weight) || 0), unit), 2) });
      } else if (setsCount > 0 && (reps > 0 || weightKg > 0)) {
        for (let i = 0; i < setsCount; i++) sets.push({ reps, weight: weightKg });
      }
      if (!exName && !sets.length) continue;
      if (!exName) { toast('Every exercise row needs a name.', 'info'); return; }
      const item = { name: exName, sets };
      if (!sets.length) item.detail = ex.detail || (String(d.type) === 'Cardio' || String(d.type) === 'Mobility' ? 'Logged effort' : 'Completed');
      exercises.push(item);
    }
    if (!exercises.length && String(d.type) === 'Strength') { toast('Add at least one exercise, or choose Cardio or Mobility for a freestyle session.', 'info'); return; }
    const durationMin = clamp(Math.round(Number(d.durationMin) || 0), 0, 600);
    const notes = String(d.notes || '').trim();
    const type = WORKOUT_TYPES.includes(d.type) ? d.type : 'Strength';
    const photo = d.photo || '';
    const editingId = ui.workoutEditing && d.id ? d.id : null;
    const beforeWorkouts = state.workouts.filter((w) => w.id !== editingId);
    const oldMax = new Map();
    for (const w of beforeWorkouts) for (const ex of w.exercises || []) for (const s of ex.sets || []) {
      const k = ex.name.toLowerCase(); oldMax.set(k, Math.max(oldMax.get(k) || 0, Number(s.weight) || 0));
    }
    const prNames = [];
    for (const ex of exercises) for (const s of ex.sets) {
      if (s.weight > 0 && s.weight > (oldMax.get(ex.name.toLowerCase()) || 0) + 0.001 && !prNames.includes(ex.name)) prNames.push(ex.name);
    }
    dismissModal();
    let res;
    if (editingId) {
      res = perform((s) => {
        const w = s.workouts.find((x) => x.id === editingId);
        if (w) { Object.assign(w, { name, type, date, durationMin, notes, exercises, photo }); if (photo && !w.source) w.source = 'manual'; }
      });
      toast('Workout updated.', 'edit');
    } else {
      const newW = { id: uid('w'), name, type, date, durationMin, notes, exercises, photo, source: 'manual', createdAt: Date.now() };
      res = perform((s) => { s.workouts.unshift(newW); }, { active: true, xp: 60, key: `workout:${newW.id}`, anchor: anchorRect(document.getElementById('topbar-xp')) });
      toast(`Workout logged · ${durationMin ? durationMin + ' min · ' : ''}${exercises.length} exercise${exercises.length === 1 ? '' : 's'}`, 'gym');
    }
    if (prNames.length) {
      confetti();
      setTimeout(() => toast(`New personal best${prNames.length > 1 ? 's' : ''}: ${prNames.map((n) => `${n} ${fmtNum(kgToDisplay((() => { let m = 0; for (const ex of exercises) if (ex.name === n) for (const s of ex.sets) m = Math.max(m, s.weight); return m; })(), unit))} ${unit}`).join(' · ')}`, 'trophy'), 650);
    }
  },
  'deck-form': (form) => {
    syncDeckDraftFromDom();
    const d = ui.deckDraft;
    const name = String(d?.name || '').trim();
    if (!name) { toast('Give your deck a name.', 'info'); return; }
    const cleanCards = (d.cards || []).map((c) => ({ ...c, front: String(c.front || '').trim(), back: String(c.back || '').trim() })).filter((c) => c.front && c.back);
    if (!cleanCards.length) { toast('Add at least one card with both a front and a back.', 'info'); return; }
    const cards = cleanCards.map((c) => ({
      id: c.id || uid('c'), front: c.front, back: c.back,
      box: Number(c.box) || 0, due: Number(c.due) || 0, reps: Number(c.reps) || 0, lapses: Number(c.lapses) || 0
    }));
    const color = d.color || '#6c86a3';
    const editing = ui.deckEditing && d.id;
    dismissModal();
    if (editing) {
      perform((s) => { const deck = s.decks.find((x) => x.id === d.id); if (deck) { deck.name = name; deck.color = color; deck.cards = cards; } });
      toast('Deck saved.', 'cards');
    } else {
      perform((s) => { s.decks.push({ id: uid('d'), name, color, cards, createdAt: todayKey() }); });
      toast('Deck created. Ready when you are.', 'cards');
    }
  },
  'study-form': (form) => {
    const fd = new FormData(form);
    const subject = String(fd.get('subject') || 'Other');
    const minutes = clamp(Math.round(Number(fd.get('minutes')) || 0), 5, 600);
    const date = String(fd.get('date') || todayKey());
    if (minutes < 5) { toast('Log at least 5 minutes.', 'info'); return; }
    const session = { id: uid('s'), date, minutes, subject, mode: 'manual', completedAt: Date.now() };
    dismissModal();
    perform((s) => { s.studySessions.push(session); }, { active: date === todayKey(), xp: 25, key: `study:${session.id}`, anchor: anchorRect(document.getElementById('topbar-xp')) });
    toast(`Study session logged · ${minutes} min of ${subject}`, 'study');
  },
  'timer-custom-form': (form) => {
    const fd = new FormData(form);
    const minutes = Math.round(Number(fd.get('minutes')) || 0);
    if (!Number.isFinite(minutes) || minutes < 1 || minutes > 600) { toast('Choose between 1 and 600 minutes.', 'info'); return; }
    focusTimerSetMinutes(minutes);
    dismissModal(); renderApp({ preserveScroll: true });
    toast(`Timer set to ${minutes} minute${minutes === 1 ? '' : 's'}.`, 'timer');
  },
  'goal-form': (form) => {
    const fd = new FormData(form);
    const title = String(fd.get('title') || '').trim();
    if (!title) return;
    const target = Math.max(0.01, Number(fd.get('target')) || 1);
    const current = Math.max(0, Number(fd.get('current')) || 0);
    const data = { title, why: String(fd.get('why') || '').trim(), category: String(fd.get('category') || 'personal'), current: Math.min(current, target), target, unit: String(fd.get('unit') || '').trim(), deadline: String(fd.get('deadline') || '') || null };
    const id = form.dataset.id;
    const wasCompleted = state.goals.find((g) => g.id === id)?.completed;
    data.completed = data.current >= target;
    dismissModal();
    if (id) {
      perform((s) => { const g = s.goals.find((x) => x.id === id); if (g) { Object.assign(g, data); g.completedAt = data.completed ? (g.completedAt || Date.now()) : null; } });
      toast('Goal updated.', 'target');
    } else {
      perform((s) => { s.goals.push({ id: uid('g'), ...data, createdAt: Date.now(), completedAt: data.completed ? Date.now() : null }); });
      toast('Goal created. A compass, not a verdict.', 'target');
    }
  },
  'goal-progress': (form) => {
    const id = form.dataset.id;
    const goal = state.goals.find((g) => g.id === id);
    if (!goal) return;
    const val = Math.max(0, Number(new FormData(form).get('current')) || 0);
    const prev = Number(goal.current) || 0;
    const target = Number(goal.target) || 1;
    const newVal = Math.min(val, target);
    const wasCompleted = !!goal.completed;
    const nowCompleted = newVal >= target;
    dismissModal();
    let res;
    if (nowCompleted && !wasCompleted) {
      res = perform((s) => { goal.current = newVal; goal.completed = true; goal.completedAt = Date.now(); }, { active: true, xp: 50, key: `goal-complete:${goal.id}`, anchor: anchorRect(document.getElementById('topbar-xp')) });
      confetti();
      toast(`Goal complete: ${goal.title}. What a lovely thing.`, 'trophy');
    } else if (newVal > prev) {
      res = perform((s) => { goal.current = newVal; if (!nowCompleted) { goal.completed = false; goal.completedAt = null; } }, { active: true, xp: 5, key: `goal:${goal.id}:${todayKey()}`, anchor: anchorRect(document.getElementById('topbar-xp')) });
    } else {
      perform((s) => { goal.current = newVal; goal.completed = nowCompleted; if (!nowCompleted) goal.completedAt = null; });
    }
  },
  'journal-form': (form) => {
    ensureJournalDraft();
    const draft = ui.journalDraft;
    const text = String(draft.text || '').trim();
    const gratitude = String(draft.gratitude || '').trim();
    if (!text && !gratitude) { toast('A line or a small good thing? Even a few words count.', 'feather'); const el = document.getElementById('journal-text'); if (el) el.focus(); return; }
    const today = todayKey();
    const existing = state.journal.find((j) => j.date === today);
    const entry = { id: existing?.id || uid('j'), date: today, mood: Number(draft.mood) || 3, energy: Number(draft.energy) || 3, prompt: draft.prompt || journalPromptForToday(), text, gratitude, createdAt: existing?.createdAt || Date.now(), updatedAt: Date.now() };
    perform((s) => {
      if (existing) { const idx = s.journal.findIndex((j) => j.id === existing.id); s.journal[idx] = entry; }
      else s.journal.push(entry);
    }, { active: true, xp: 30, key: `journal:${today}`, anchor: anchorRect(form.querySelector('button[type="submit"]')) });
    ui.journalDraft = { date: today, mood: entry.mood, energy: entry.energy, text: entry.text, gratitude: entry.gratitude, prompt: entry.prompt };
    renderApp({ preserveScroll: true });
    toast(existing ? 'Today’s page updated.' : 'Today’s page saved. A small act of noticing.', 'feather');
  },
  'book-form': async (form) => {
    const fd = new FormData(form);
    const title = String(fd.get('title') || '').trim();
    if (!title) return;
    const totalPages = clamp(Math.round(Number(fd.get('totalPages')) || 1), 1, 20000);
    let currentPage = clamp(Math.round(Number(fd.get('currentPage')) || 0), 0, totalPages);
    let status = ['reading', 'want', 'finished'].includes(String(fd.get('status'))) ? String(fd.get('status')) : 'reading';
    const id = form.dataset.id;
    const existing = id ? state.books.find((b) => b.id === id) : null;
    const prevPage = Number(existing?.currentPage) || 0;
    const bookId = id || uid('b');
    const wasFinished = existing?.status === 'finished';
    const color = String(fd.get('color') || '#71875f');
    const today = todayKey();
    const draft = ui.bookPdfDraft;
    const removing = ui.bookPdfRemove;
    let pdf = existing?.pdf || null;
    let total = totalPages;
    if (draft) {
      if (!isPdfFile(draft)) { toast('Please choose a PDF file.', 'bookOpen'); return; }
      let storedNew = false;
      showBookBusy('Adding your PDF', `Checking “${draft.name || 'book.pdf'}”…`);
      try {
        await ensurePdfRoom(draft.size);
        const info = await inspectPdf(draft);
        setBookBusyText('Saving to your shelf', `“${draft.name || 'book.pdf'}” · ${fmtFileSize(draft.size)}`);
        await saveBookPdf(bookId, draft);
        storedNew = true;
        pdf = { name: draft.name || 'book.pdf', size: Number(draft.size) || 0 };
        total = clamp(Math.max(1, Number(info.numPages) || 1), 1, 20000);
        currentPage = Math.min(currentPage, total);
      } catch (err) {
        console.error('Book PDF attach error:', err);
        hideBookBusy();
        if (storedNew) deleteBookPdf(bookId).catch(() => {});
        toast(pdfErrorMessage(err), 'info');
        return;
      }
      hideBookBusy();
    } else if (removing && existing?.pdf) {
      try { await deleteBookPdf(bookId); } catch { /* ignore */ }
      pdf = null;
    }
    if (status === 'finished') currentPage = total;
    else if (currentPage >= total && status === 'reading') status = 'finished';
    const data = { title, author: String(fd.get('author') || '').trim(), totalPages: total, currentPage, status, color, pdf };
    ui.bookPdfDraft = null;
    ui.bookPdfRemove = false;
    dismissModal();
    if (existing) {
      perform((s) => {
        const b = s.books.find((x) => x.id === id);
        if (!b) return;
        Object.assign(b, data);
        // A new PDF, a removed PDF, a page edit or a finish resets the resume spot.
        if (status === 'finished' || draft || removing || currentPage !== prevPage) b.readingPos = null;
        if (status !== 'want' && !b.startedAt) b.startedAt = today;
        if (status === 'finished' && !b.finishedAt) b.finishedAt = today;
        if (status !== 'finished') b.finishedAt = null;
      });
      if (status === 'finished' && !wasFinished) { confetti(); toast(`Finished “${title}”. What a lovely thing to have read.`, 'books'); }
      else toast(draft ? 'Book saved with its PDF attached.' : removing ? 'Book saved. PDF removed.' : 'Book saved on your shelf.', 'books');
    } else {
      perform((s) => { s.books.push({ id: bookId, ...data, startedAt: status !== 'want' ? today : null, finishedAt: status === 'finished' ? today : null }); });
      if (status === 'finished') { confetti(); toast(`Finished “${title}”. What a lovely thing to have read.`, 'books'); }
      else toast(draft ? 'Added to your shelf, with the PDF ready to read.' : 'Added to your shelf.', 'bookOpen');
    }
  },
  'log-pages': (form) => {
    const id = form.dataset.id;
    const b = state.books.find((x) => x.id === id);
    if (!b) return;
    const input = form.querySelector('input[name="pages"]');
    const pages = Math.max(0, Math.round(Number(input?.value) || 0));
    const total = Math.max(1, Number(b.totalPages) || 1);
    const current = Math.min(total, Number(b.currentPage) || 0);
    if (pages <= 0) { toast('How many pages did you read? Even two counts.', 'bookOpen'); input?.focus(); return; }
    const next = Math.min(total, current + pages);
    const delta = next - current;
    if (delta <= 0) { toast('You are already at the last page. Mark it finished in Edit book.', 'bookOpen'); return; }
    const today = todayKey();
    const newlyFinished = next >= total && b.status !== 'finished';
    perform((s) => {
      b.currentPage = next;
      b.readingPos = null;
      s.booksPagesLog[today] = (Number(s.booksPagesLog[today]) || 0) + delta;
      if (newlyFinished) { b.status = 'finished'; b.finishedAt = today; }
    }, { active: true, xp: 20, key: `book-log:${today}`, anchor: anchorRect(form.querySelector('button[type="submit"]')) });
    if (newlyFinished) { confetti(); setTimeout(() => toast(`Finished “${b.title}”. A whole book, read.`, 'books'), 500); }
    else toast(`${delta} page${delta === 1 ? '' : 's'} logged · ${b.title}`, 'bookOpen');
  },
  'expense-form': (form) => {
    const fd = new FormData(form);
    const title = String(fd.get('title') || '').trim();
    const amount = round(Number(fd.get('amount')) || 0, 2);
    const date = String(fd.get('date') || todayKey());
    const category = Object.prototype.hasOwnProperty.call(EXPENSE_CATEGORIES, String(fd.get('category'))) ? String(fd.get('category')) : 'other';
    if (!title || amount <= 0) { toast('Add a name and an amount above zero.', 'money'); return; }
    dismissModal();
    perform((s) => { s.expenses.push({ id: uid('x'), title, amount, category, date }); }, { anchor: anchorRect(document.getElementById('topbar-xp')) });
    toast(`Logged ${fmtMoney(amount, state.profile.currency, 2)} · ${title}`, 'money');
  },
  'budget-form': (form) => {
    const val = Math.max(0, Number(new FormData(form).get('budget')) || 0);
    dismissModal();
    perform((s) => { s.profile.monthlyBudget = val; });
    toast(val > 0 ? `Monthly budget set to ${fmtMoney(val, state.profile.currency, 0)}.` : 'Monthly budget cleared.', 'money');
  },
  'bill-form': (form) => {
    const fd = new FormData(form);
    const name = String(fd.get('name') || '').trim().slice(0, 60);
    const amount = round(Number(fd.get('amount')) || 0, 2);
    const dueDay = clamp(Math.round(Number(fd.get('dueDay')) || 1), 1, 31);
    const category = Object.prototype.hasOwnProperty.call(EXPENSE_CATEGORIES, String(fd.get('category'))) ? String(fd.get('category')) : 'bills';
    const notes = String(fd.get('notes') || '').trim().slice(0, 80);
    if (!name || amount <= 0) { toast('Add a name and an amount above zero.', 'receipt'); return; }
    const id = form.dataset.id;
    const now = Date.now();
    dismissModal();
    if (id) {
      perform((s) => { const b = (s.bills || []).find((x) => x.id === id); if (b) Object.assign(b, { name, amount, dueDay, category, notes, updatedAt: now }); });
      toast('Bill updated.', 'edit');
    } else {
      perform((s) => { s.bills.push({ id: uid('bill'), name, amount, dueDay, category, notes, paid: {}, createdAt: now, updatedAt: now }); });
      toast(`Added “${name}” · ${fmtMoney(amount, state.profile.currency, 2)} a month.`, 'receipt');
    }
  },
  'sync-email': async (form) => {
    const email = String(new FormData(form).get('email') || '').trim().toLowerCase();
    ui.syncDraft = { step: 'email', email, code: '' };
    ui.syncNotice = '';
    const res = await sendSignInEmail(email);
    if (!res.ok) { ui.syncNotice = res.message; renderApp({ preserveScroll: true }); return; }
    ui.syncDraft = { step: 'code', email, code: '' };
    ui.syncNotice = res.message;
    renderApp({ preserveScroll: true });
  },
  'sync-code': async (form) => {
    const draft = ui.syncDraft || {};
    const code = String(new FormData(form).get('code') || '').trim();
    const res = await verifyCode(draft.email, code);
    if (!res.ok) { ui.syncNotice = res.message; renderApp({ preserveScroll: true }); return; }
    ui.syncDraft = { step: 'email', email: '', code: '' };
    ui.syncNotice = res.message;
    renderApp({ preserveScroll: true });
  },
  'note-form': (form) => {
    const fd = new FormData(form);
    const title = String(fd.get('title') || '').trim() || 'Untitled note';
    const body = String(fd.get('body') || '').trim();
    const color = NOTE_COLORS.includes(String(fd.get('color'))) ? String(fd.get('color')) : NOTE_COLORS[0];
    const pinned = fd.get('pinned') === 'on';
    if (!body && !title) return;
    const id = form.dataset.id;
    dismissModal();
    if (id) {
      perform((s) => { const n = s.notes.find((x) => x.id === id); if (n) { n.title = title; n.body = body; n.color = color; n.pinned = pinned; n.updatedAt = Date.now(); } });
    } else {
      perform((s) => { s.notes.push({ id: uid('n'), title, body, color, pinned, createdAt: Date.now(), updatedAt: Date.now() }); });
    }
    toast('Note saved.', 'notes');
  },
  'web-form': (form) => {
    const fd = new FormData(form);
    const name = String(fd.get('name') || '').trim().slice(0, 60);
    const url = normalizeWebUrl(fd.get('url'));
    if (!name) { toast('Give the site a short name.', 'globe'); return; }
    if (!url) { toast('That web address does not look right. Try something like schoology.com', 'globe'); return; }
    const category = WEB_CATEGORIES[String(fd.get('category'))] ? String(fd.get('category')) : 'other';
    const note = String(fd.get('note') || '').trim().slice(0, 120);
    const color = WEB_COLORS.includes(String(fd.get('color'))) ? String(fd.get('color')) : WEB_COLORS[0];
    const pinned = fd.get('pinned') === 'on';
    const id = form.dataset.id;
    const dup = (state.webLinks || []).find((x) => x.id !== id && (String(x.name || '').trim().toLowerCase() === name.toLowerCase() || normalizeWebUrl(x.url) === url));
    if (dup) { toast(`“${dup.name}” is already on your Web page.`, 'info'); return; }
    const now = Date.now();
    if (ui.view === 'web' && (ui.webCategory || 'all') !== 'all' && ui.webCategory !== category) ui.webCategory = 'all';
    if (!id) ui.webQuery = '';
    dismissModal();
    if (id) {
      perform((s) => { const l = (s.webLinks || []).find((x) => x.id === id); if (l) Object.assign(l, { name, url, category, note, color, pinned, updatedAt: now }); });
      toast('Website updated.', 'globe');
    } else {
      perform((s) => { if (!Array.isArray(s.webLinks)) s.webLinks = []; s.webLinks.push({ id: uid('web'), name, url, category, note, color, pinned, createdAt: now, updatedAt: now }); });
      toast(`Added ${name} to your Web page.`, 'globe');
    }
  },
  'music-youtube': (form) => {
    const input = form.querySelector('#music-youtube-input');
    ui.musicYouTubeDraft = input ? input.value : '';
    return musicStartYouTube(ui.musicYouTubeDraft);
  },
  'music-connect': (form) => {
    const input = form.querySelector('#music-client-id');
    const redirectInput = form.querySelector('#music-redirect-check');
    ui.musicClientDraft = input ? input.value : '';
    ui.musicRedirectCheck = redirectInput ? redirectInput.value : '';
    return connectSpotify(ui.musicClientDraft, ui.musicRedirectCheck);
  },
  'music-search': (form) => {
    const input = form.querySelector('#music-search-input');
    const q = input ? String(input.value || '') : '';
    ui.musicQuery = q;
    if (!q.trim()) {
      ui.musicQuery = '';
      const snap = getMusicSnapshot();
      const hadSearch = !!(snap.search.q || snap.search.done || snap.search.loading);
      if (hadSearch) musicClearSearch();
      else renderApp({ preserveScroll: true });
      window.setTimeout(() => { const el = document.getElementById('music-search-input'); if (el) { try { el.focus({ preventScroll: true }); } catch { /* noop */ } } }, 0);
      return;
    }
    return musicSearch(q);
  },
  'reset-form': (form) => {
    const step = ui.resetDraft.step || 0;
    const field = ['wentWell', 'canWait', 'next'][step];
    const input = document.getElementById('reset-input');
    if (input && field) ui.resetDraft[field] = input.value;
    if (step < 2) {
      ui.resetDraft.step = step + 1;
      renderModal();
      const nextInput = document.getElementById('reset-input'); if (nextInput) nextInput.focus();
      return;
    }
    const d = ui.resetDraft;
    const today = todayKey();
    const body = `What went well\n${(d.wentWell || '—').trim()}\n\nWhat can wait\n${(d.canWait || '—').trim()}\n\nWhat is next\n${(d.next || '—').trim()}`;
    const now = Date.now();
    dismissModal();
    perform((s) => {
      s.resets.push({ id: uid('r'), date: today, wentWell: d.wentWell || '', canWait: d.canWait || '', next: d.next || '', createdAt: now });
      s.notes.push({ id: uid('n'), title: `Weekly reset — ${fmtDate(today, { month: 'long', day: 'numeric' })}`, body, color: '#f6ead6', pinned: true, createdAt: now, updatedAt: now });
    }, { active: true, xp: 40, key: `reset:${now}`, anchor: anchorRect(document.getElementById('topbar-xp')) });
    toast('Weekly reset saved — a little more clarity for the week ahead.', 'reset');
  },
  'jarvis-ai': (form) => {
    const cfg = applyAiConfig(readAiForm(form));
    const info = aiStatus(cfg);
    if (cfg.provider === 'off') toast('AI answers are off. Jarvis still runs every planner command.', 'sparkle');
    else if (info.ready) toast(`Jarvis AI is on with ${AI_PROVIDERS[cfg.provider].name}.`, 'sparkle');
    else toast(`Saved. Add your free ${AI_PROVIDERS[cfg.provider].short} API key to switch AI answers on.`, 'lock');
  },
  'settings-profile': (form) => {
    const name = String(new FormData(form).get('name') || '').trim().slice(0, 30);
    state.profile.name = name; state.profile.updatedAt = Date.now(); commitLocal(); renderApp({ preserveScroll: true });
    toast(name ? `Saved. Lovely to meet you, ${name}.` : 'Profile saved.', 'user');
  },
  'settings-rhythm': (form) => {
    const fd = new FormData(form);
    state.profile.weeklyGymGoal = clamp(Math.round(Number(fd.get('weeklyGymGoal')) || 4), 1, 14);
    state.profile.weeklyStudyGoal = clamp(Math.round(Number(fd.get('weeklyStudyGoal')) || 300), 30, 3000);
    state.profile.monthlyBudget = Math.max(0, Number(fd.get('monthlyBudget')) || 0);
    state.profile.booksGoal = clamp(Math.round(Number(fd.get('booksGoal')) || 12), 1, 365);
    const currency = String(fd.get('currency') || 'USD');
    state.profile.currency = ['USD', 'EUR', 'GBP', 'INR', 'CAD', 'AUD'].includes(currency) ? currency : 'USD';
    state.profile.weightUnit = String(fd.get('weightUnit')) === 'lb' ? 'lb' : 'kg';
    state.profile.updatedAt = Date.now();
    commitLocal(); renderApp({ preserveScroll: true });
    toast('Your rhythms have been saved.', 'target');
  }
};

const WORKOUT_TYPES = ['Strength', 'Cardio', 'Mobility', 'Sports', 'Other'];

/* ============================================================
   GLOBAL EVENTS
   ============================================================ */
document.addEventListener('click', (e) => {
  const actionEl = e.target.closest?.('[data-action]');
  if (!actionEl) {
    if (e.target.matches?.('[data-overlay]')) closeModal();
    return;
  }
  const action = actionEl.dataset.action;
  const fn = actions[action];
  if (!fn) return;
  e.preventDefault();
  try { fn(actionEl.dataset, actionEl, e); }
  catch (err) { console.error('Meadow action error:', action, err); toast('Something went sideways. Please try again.', 'info'); }
});

document.addEventListener('submit', (e) => {
  const form = e.target.closest?.('form[data-form]');
  if (!form) return;
  e.preventDefault();
  const fn = forms[form.dataset.form];
  if (!fn) return;
  try {
    const result = fn(form, e);
    if (result && typeof result.catch === 'function') {
      result.catch((err) => { console.error('Meadow form error:', form.dataset.form, err); toast('Something went sideways saving that. Please try again.', 'info'); });
    }
  }
  catch (err) { console.error('Meadow form error:', form.dataset.form, err); toast('Something went sideways saving that. Please try again.', 'info'); }
});

document.addEventListener('input', (e) => {
  const t = e.target;
  if (!t) return;
  if (t.id === 'search-input') { ui.searchQuery = t.value; updateSearchResultsDom(); return; }
  if (t.id === 'web-search') { ui.webQuery = t.value; filterWebCardsDom(t.value); return; }
  if (t.id === 'music-search-input') { ui.musicQuery = t.value; return; }
  if (t.id === 'music-youtube-input') { ui.musicYouTubeDraft = t.value; return; }
  if (t.id === 'music-client-id') { ui.musicClientDraft = t.value; return; }
  if (t.id === 'music-redirect-check') { ui.musicRedirectCheck = t.value; return; }
  if (t.matches?.('[data-music-seek]')) {
    const max = Math.max(1, Number(t.max) || 1);
    const val = Math.max(0, Number(t.value) || 0);
    const p = Math.max(0, Math.min(100, (val / max) * 100));
    t.style.setProperty('--seek', `${p}%`);
    const row = t.closest('.music-progress-row');
    const cur = row?.querySelector('[data-music-current]');
    if (cur) cur.textContent = formatMusicClock(val);
    return;
  }
  if (t.matches?.('[data-music-volume]')) {
    const val = Math.max(0, Math.min(100, Math.round(Number(t.value) || 0)));
    t.style.setProperty('--vol', `${val}%`);
    const wrap = t.closest('.music-volume');
    const num = wrap?.querySelector('.music-volume-num');
    if (num) num.textContent = `${val}%`;
    return;
  }
  if (t.id === 'quick-capture-input' || t.id === 'quick-add-modal-input') { updateQuickPreview(t); return; }
  if (t.id === 'journal-text' || t.id === 'journal-gratitude') {
    ensureJournalDraft();
    if (t.id === 'journal-text') ui.journalDraft.text = t.value;
    else ui.journalDraft.gratitude = t.value;
    return;
  }
  if (t.id === 'deck-import-text') { ui.deckImportText = t.value; return; }
  if (t.id === 'focus-sound-volume') {
    const res = setSoundscapeVolume(Number(t.value));
    if (res) { t.closest('.sound-volume')?.classList.toggle('muted', Number(t.value) === 0); t.setAttribute('aria-valuetext', `${Number(t.value)}%`); }
    return;
  }
  if (t.dataset?.exField) { syncWorkoutDraftFromDom(); return; }
  if (t.dataset?.cardField) { syncDeckDraftFromDom(); return; }
});

document.addEventListener('change', (e) => {
  const t = e.target;
  if (!t) return;
  if (t.matches?.('[data-music-seek]')) { musicSeek(Number(t.value) || 0); return; }
  if (t.matches?.('[data-music-volume]')) { musicSetVolume(Number(t.value) || 0); return; }
  if (t.closest?.('[data-jarvis-ai-provider]')) { syncAiProviderFields(t.closest('form')); return; }
  if (t.id === 'import-file-input') { handleImportFile(t.files?.[0]); t.value = ''; return; }
  if (t.id === 'ics-file-input') { const file = t.files?.[0] || null; t.value = ''; handleIcsFile(file); return; }
  if (t.id === 'workout-photo-input') { handleWorkoutPhoto(t.files?.[0]); t.value = ''; return; }
  if (t.id === 'bg-file-input') { handleBgFile(t.files?.[0]); t.value = ''; return; }
  if (t.id === 'backup-file-input') { handleBackupFile(t.files?.[0]); t.value = ''; return; }
  if (t.id === 'book-pdf-input') { handleBookPdfUpload(t.files?.[0]); t.value = ''; return; }
  if (t.id === 'book-pdf-file-input') {
    const f = t.files?.[0] || null;
    ui.bookPdfDraft = f;
    ui.bookPdfRemove = false;
    const status = modalRoot.querySelector('.book-pdf-status');
    if (status && f) status.textContent = `${f.name || 'book.pdf'} · ${fmtFileSize(f.size)} — attaches when you save.`;
    return;
  }
  if (t.id === 'focus-subject') { state.focusTimer.subject = t.value; commitLocal(); return; }
  if (t.id === 'focus-task-select') { state.focusTimer.taskId = t.value || null; commitLocal(); renderApp({ preserveScroll: true }); return; }
  if (t.id === 'focus-sound-volume') { setSoundscapeVolume(Number(t.value)); renderApp({ preserveScroll: true }); return; }
  if (t.id === 'accent-color-input') {
    state.profile.accent = t.value; state.profile.updatedAt = Date.now(); commitLocal(); renderApp({ preserveScroll: true }); return;
  }
  if (ui.modal?.type === 'workout' && t.dataset?.exField) { syncWorkoutDraftFromDom(); return; }
  if (ui.modal?.type === 'deck' && (t.dataset?.cardField || t.name === 'color')) { syncDeckDraftFromDom(); return; }
});

document.addEventListener('keydown', (e) => {
  const target = e.target;
  const targetTag = String(target?.tagName || '').toLowerCase();
  const typingInField = targetTag === 'input' || targetTag === 'textarea' || targetTag === 'select' || !!target?.isContentEditable;
  // The full-screen focus timer owns the keyboard while it is open.
  if (ui.focusRoomOpen) {
    if (e.key === 'Escape') { e.preventDefault(); closeFocusRoom(); return; }
    if (e.key === 'Tab') {
      const rootEl = document.getElementById('focus-root');
      const room = rootEl ? rootEl.querySelector('.focus-room') : null;
      const focusables = rootEl ? [...rootEl.querySelectorAll('button:not([disabled]):not([hidden]), [href], [tabindex]:not([tabindex="-1"])')].filter((el) => el.offsetParent !== null || el === document.activeElement) : [];
      if (focusables.length) {
        const first = focusables[0], last = focusables[focusables.length - 1];
        const active = document.activeElement;
        const inRoom = !!room && rootEl.contains(active) && active !== room;
        if (e.shiftKey && (!inRoom || active === first)) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && (!inRoom || active === last)) { e.preventDefault(); first.focus(); }
      }
      return;
    }
    if ((e.key === ' ' || e.code === 'Space') && !typingInField && !target?.closest?.('button, a')) {
      e.preventDefault();
      if (e.repeat) return; // holding Space must not flip the timer on every repeat
      actions['focus-toggle']();
      return;
    }
    return;
  }
  // Music room: arrow keys skip songs, Space toggles play when not on a control and the room is shown.
  const roomHidden = !!(state.profile && state.profile.widgetHidden && Array.isArray(state.profile.widgetHidden.music) && state.profile.widgetHidden.music.includes('room'));
  if (ui.view === 'music' && ui.musicOpen && !roomHidden && !ui.modal && !typingInField && !e.ctrlKey && !e.metaKey && !e.altKey) {
    if (e.key === 'ArrowRight') { e.preventDefault(); actions['music-next'](); return; }
    if (e.key === 'ArrowLeft') { e.preventDefault(); actions['music-prev'](); return; }
    if ((e.key === ' ' || e.code === 'Space') && !target?.closest?.('button, a, input, textarea, select, [role="button"], [contenteditable="true"]')) {
      e.preventDefault();
      if (!e.repeat) actions['music-toggle']();
      return;
    }
  }
  // Search: Ctrl/Cmd+K anywhere, "/" when no dialog is open and not typing.
  if ((e.ctrlKey || e.metaKey) && !e.altKey && (e.key === 'k' || e.key === 'K')) {
    e.preventDefault();
    if (!ui.modal) actions['open-search']();
    else if (ui.modal.type === 'search') {
      const input = document.getElementById('search-input');
      if (input) { input.focus(); input.select(); }
    }
    return;
  }
  if (e.key === '/' && !ui.modal && !typingInField) {
    e.preventDefault();
    actions['open-search']();
    return;
  }
  if (e.key === 'Enter' && !e.isComposing && target?.id === 'search-input' && ui.modal?.type === 'search') {
    e.preventDefault();
    const first = firstSearchResult(state, ui.searchQuery || '');
    if (first) openSearchResult(first.kind, first.id);
    return;
  }
  if (e.key === 'Escape') {
    if (ui.modal) { closeModal(); return; }
    if (ui.moreOpen) { closeMoreSheet({ restoreFocus: true }); return; }
  }
  if (!ui.modal && ui.moreOpen && e.key === 'Tab') {
    const sheet = document.querySelector('.more-sheet');
    if (sheet) {
      const focusables = [...sheet.querySelectorAll('button:not([disabled]), [href]')].filter((el) => el.offsetParent !== null);
      if (focusables.length) {
        const first = focusables[0], last = focusables[focusables.length - 1];
        const active = document.activeElement;
        if (e.shiftKey && (active === first || !sheet.contains(active))) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && (active === last || !sheet.contains(active))) { e.preventDefault(); first.focus(); }
      }
    }
    return;
  }
  if (!ui.modal && (e.key === 'Enter' || e.key === ' ') && e.target?.matches?.('.cal-cell[data-action="cal-select"]')) {
    e.preventDefault();
    const date = e.target.dataset.date;
    actions['cal-select']({ date }, e.target);
    return;
  }
  if (!ui.modal) return;
  if (e.key === 'Tab') {
    const focusables = [...modalRoot.querySelectorAll('button:not([disabled]), [href], input:not([type="hidden"]):not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])')].filter((el) => el.offsetParent !== null || el === document.activeElement);
    if (focusables.length) {
      const first = focusables[0], last = focusables[focusables.length - 1];
      const active = document.activeElement;
      if (e.shiftKey && (active === first || !modalRoot.contains(active))) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && (active === last || !modalRoot.contains(active))) { e.preventDefault(); first.focus(); }
    }
  }
  if (ui.modal.type === 'review' && ui.review && !typingInField) {
    if (e.code === 'Space' || e.key === ' ') { e.preventDefault(); actions['review-flip'](); }
    else if (ui.review.flipped && e.key === '1') { e.preventDefault(); actions['review-rate']({ rating: 'again' }); }
    else if (ui.review.flipped && e.key === '2') { e.preventDefault(); actions['review-rate']({ rating: 'good' }); }
  }
  if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && ui.modal.type === 'workout') {
    const form = modalRoot.querySelector('form[data-form="workout-form"]');
    if (form) form.requestSubmit();
  }
});

// Event drag & drop within the month view (delegated on the persistent app container).
appEl.addEventListener('dragstart', handleDragStart);
appEl.addEventListener('dragover', handleDragOver);
appEl.addEventListener('dragleave', (e) => { const cell = e.target.closest?.('[data-drop-date]'); if (cell && !cell.contains(e.relatedTarget)) cell.classList.remove('drag-over'); });
appEl.addEventListener('drop', handleDrop);
appEl.addEventListener('dragend', () => { document.querySelectorAll('.drag-over').forEach((c) => c.classList.remove('drag-over')); document.querySelectorAll('.event-chip.dragging').forEach((c) => c.classList.remove('dragging')); });

// Reconcile the streak if the day changes while the planner is open.
let lastKnownDay = todayKey();
let lastDayPlanMinute = -1;
setInterval(() => {
  const nowDay = todayKey();
  if (nowDay !== lastKnownDay) {
    lastKnownDay = nowDay;
    if (ui.journalDraft && ui.journalDraft.date !== nowDay) ui.journalDraft = null;
    reconcileStreak(state); saveState(state);
    if (!ui.modal) renderApp({ preserveScroll: true });
  }
  const planMinute = Math.floor(Date.now() / 60000);
  if (planMinute !== lastDayPlanMinute) {
    lastDayPlanMinute = planMinute;
    refreshDayPlanNow(new Date());
  }
  tickTimer();
  updateMusicProgressDom();
}, 300);

/* ============================================================
   INIT
   ============================================================ */
function handleLaunchAction() {
  let params;
  try { params = new URLSearchParams(window.location.search); } catch { return; }
  const action = params.get('action');
  if (!action) return;
  const cleanUrl = () => {
    try {
      const url = new URL(window.location.href);
      url.searchParams.delete('action');
      window.history.replaceState(null, '', url.pathname + (url.search || '') + url.hash);
    } catch { /* noop */ }
  };
  if (action === 'quick-add') { cleanUrl(); openModal({ type: 'quickadd' }); }
  else if (action === 'focus') { cleanUrl(); navigate('study'); openFocusRoom(); }
  else if (action === 'jarvis') { cleanUrl(); if (jarvis) jarvis.open(); }
  else if (action === 'insights') { cleanUrl(); navigate('insights'); }
}

function init() {
  pwaState.standalone = isStandaloneMode();
  ui.installStandalone = pwaState.standalone;
  applyTheme();
  renderApp({ scrollTop: true });
  startDelight();
  jarvis = createJarvis({
    getState: () => state,
    getUi: () => ui,
    perform,
    navigate,
    openUrl: (url) => openWebUrl(url),
    music: {
      snapshot: () => getMusicSnapshot(),
      startYouTube: (raw) => musicStartYouTube(raw),
      exitYouTube: () => musicExitYouTube(),
      startDemo: () => musicStartDemo(),
      exitDemo: () => musicExitDemo(),
      play: () => musicPlay(),
      pause: () => musicPause(),
      toggle: () => musicToggle(),
      stop: () => musicStop(),
      next: (direction) => musicSkip(direction),
      volume: (pct) => musicSetVolume(pct),
      mute: () => musicToggleMute(),
      lastYouTubeUrl: () => lastYouTubeUrl()
    },
    revealWebLink: () => { ui.webCategory = 'all'; ui.webQuery = ''; },
    startBreathing,
    openFocusRoom,
    openBioCourse: (target) => openBioCourseLazy(target),
    openModal,
    openBook: (id) => {
      const book = state.books.find((x) => x.id === id);
      if (!book) return null;
      if (book.pdf) { openBookForReading(id); return 'reader'; }
      openModal({ type: 'book', payload: { id } });
      return 'details';
    },
    toast,
    exportData: () => actions['export-data'](),
    startReview: (id) => actions['start-review']({ id }),
    exportCalendar: () => actions['export-calendar'](),
    openReset: () => actions['open-reset'](),
    saveState: () => commitLocal(),
    renderApp,
    replaceState: (next) => {
      state = reconcileRestoredState(state, next);
      commitLocal();
      renderApp({ preserveScroll: true });
    },
    afterChange: () => {
      renderApp({ preserveScroll: true });
    }
  });
  pruneBookPdfs(new Set((state.books || []).filter((b) => b.pdf).map((b) => b.id))).catch(() => {});
  // Sync runs quietly in the background: no toast, no repeated redraws.
  // Remote changes are applied to state at once, but the screen is only
  // redrawn when you are not typing, so the page never jumps under you.
  let syncRedrawPending = false;
  const isTypingNow = () => {
    const ae = document.activeElement;
    if (!ae) return false;
    if (ae.isContentEditable) return true;
    if (ae.tagName === 'TEXTAREA') return true;
    if (ae.tagName === 'INPUT') {
      const type = String(ae.getAttribute('type') || 'text').toLowerCase();
      return !['checkbox', 'radio', 'button', 'submit', 'reset', 'file', 'range', 'color', 'hidden'].includes(type);
    }
    return false;
  };
  const redrawAfterSync = () => {
    if (!syncRedrawPending) return;
    if (ui.modal || isTypingNow()) return;
    syncRedrawPending = false;
    renderApp({ preserveScroll: true });
  };
  // Wait a little after a field loses focus, so a click on a button is not
  // lost to a redraw between mousedown and click.
  document.addEventListener('focusout', () => setTimeout(redrawAfterSync, 320));
  document.addEventListener('click', () => setTimeout(redrawAfterSync, 0));
  startSync({
    getState: () => state,
    onChange: (s) => {
      const prev = ui.sync || {};
      ui.sync = s;
      ui.syncBackupAvailable = !!getSyncBackup();
      const changed = prev.configured !== s.configured || prev.signedIn !== s.signedIn || prev.email !== s.email || prev.error !== s.error;
      if (changed && ui.view === 'settings' && !ui.modal && !isTypingNow()) renderApp({ preserveScroll: true });
    },
    applyRemote: (next) => {
      state = next;
      reconcileStreak(state);
      saveState(state);
      try { syncBioStateLazy(); } catch (e) { /* bio course not open */ }
      syncRedrawPending = true;
      redrawAfterSync();
      // Show the other device's change once the page is quiet, if no field has focus.
      setTimeout(redrawAfterSync, 650);
    }
  });
  syncRedrawHook = () => setTimeout(redrawAfterSync, 0);
  initMusic(handleMusicChange).then((res) => {
    if (res?.handledRedirect) {
      ui.musicOpen = true;
      ui.musicQuery = '';
      navigate('music');
      if (res.connectedNow) toast('Spotify connected. Welcome to the listening room.', 'headphones');
    }
  }).catch(() => {});
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
  handleLaunchAction();
}
init();

// Install prompt: keep the browser's offer until the person taps Install.
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  pwaState.prompt = e;
  pwaState.ready = true;
  ui.installReady = true;
  renderApp({ preserveScroll: true });
});
window.addEventListener('appinstalled', () => {
  pwaState.prompt = null; pwaState.ready = false; pwaState.standalone = true;
  ui.installReady = false; ui.installStandalone = true;
  if (!ui.modal) renderApp({ preserveScroll: true });
  toast('Meadow is installed. You can open it from your home screen or apps.', 'download');
});

// Pause ambient focus sound while the tab is hidden and resume when it returns.
document.addEventListener('visibilitychange', () => {
  if (document.hidden) pauseSoundscapeForPage(); else resumeSoundscapeForPage();
});

// The More sheet only exists in the mobile layout; close it if the window grows.
window.addEventListener('resize', () => {
  if (ui.moreOpen && window.innerWidth > 1024) closeMoreSheet();
});

// A small debugging/testing hook that does not expose mutation helpers.
window.__meadow = {
  get state() { return state; },
  get ui() { return ui; },
  get jarvis() { return jarvis; },
  get sync() { return syncStatus(); },
  get sound() { return getSoundState(); },
  get music() { return getMusicSnapshot(); },
  navigate,
  version: '1.1.0'
};
