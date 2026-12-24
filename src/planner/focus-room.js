// Meadow Planner — clean full-screen focus timer view and native full-screen helpers.
// The view is presentation only: main.js passes a timer snapshot, so the Study
// page, the book reader and this room always show the same running timer.
import { icon, esc } from './core.js';

export const FOCUS_RING_R = 148;
export const FOCUS_RING_C = 2 * Math.PI * FOCUS_RING_R;

function clamp01(n) {
  return Math.max(0, Math.min(1, Number(n) || 0));
}

// Slow drifting fireflies / pollen dots. Deterministic so every open looks the
// same and renders are stable for tests. Positions avoid the very bottom.
function buildMotes(count = 16) {
  let seed = 20261224;
  const rnd = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const kinds = ['', 'gold', 'blue'];
  return Array.from({ length: count }, () => ({
    left: +(3 + rnd() * 94).toFixed(2),
    top: +(10 + rnd() * 74).toFixed(2),
    size: +(2.4 + rnd() * 3.4).toFixed(1),
    dx: Math.round(rnd() * 36 - 18),
    delay: +(rnd() * 10).toFixed(2),
    dur: +(10 + rnd() * 11).toFixed(1),
    opacity: +(0.42 + rnd() * 0.48).toFixed(2),
    kind: kinds[Math.floor(rnd() * kinds.length)]
  }));
}

// Tiny stars scattered across the upper sky. Deterministic like the motes.
function buildStars(count = 26) {
  let seed = 74031;
  const rnd = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const kinds = ['', 'blue', 'gold'];
  return Array.from({ length: count }, () => ({
    left: +(2 + rnd() * 96).toFixed(2),
    top: +(2 + rnd() * 72).toFixed(2),
    size: +(1.2 + rnd() * 1.3).toFixed(1),
    delay: +(rnd() * 8).toFixed(2),
    dur: +(4 + rnd() * 5).toFixed(1),
    opacity: +(0.25 + rnd() * 0.6).toFixed(2),
    kind: kinds[Math.floor(rnd() * kinds.length)]
  }));
}

/**
 * Full-screen focus room markup.
 * `vm` is the timer view model from main.js: running, countUp, canFinish, isBreak,
 * progress (0–1), label, sub, display, subject, taskTitle, toggleLabel.
 */
export function focusRoomHtml(vm = {}) {
  const running = !!vm.running;
  const countUp = !!vm.countUp;
  const canFinish = !!vm.canFinish;
  const isBreak = !!vm.isBreak;
  const progress = clamp01(vm.progress);
  const offset = (FOCUS_RING_C * (1 - progress)).toFixed(2);
  const label = String(vm.label || 'Focus');
  const sub = String(vm.sub || '');
  const display = String(vm.display || '00:00');
  const subject = String(vm.subject || 'Biology');
  const taskTitle = String(vm.taskTitle || '');
  const toggleLabel = String(vm.toggleLabel || (running ? 'Pause' : 'Begin focus'));

  const stars = buildStars(26).map((s) => (
    `<span class="focus-star${s.kind ? ` ${s.kind}` : ''}" style="left:${s.left}%;top:${s.top}%;--sz:${s.size}px;--delay:${s.delay}s;--dur:${s.dur}s;--o:${s.opacity}" aria-hidden="true"></span>`
  )).join('');
  const motes = buildMotes(16).map((m) => (
    `<span class="focus-mote${m.kind ? ` ${m.kind}` : ''}" style="left:${m.left}%;top:${m.top}%;--sz:${m.size}px;--dx:${m.dx}px;--delay:${m.delay}s;--dur:${m.dur}s;--o:${m.opacity}" aria-hidden="true"></span>`
  )).join('');
  const task = taskTitle
    ? `<span class="focus-task-chip" title="${esc(taskTitle)}">${icon('target', 'ic-xs')}<span>${esc(taskTitle)}</span></span>`
    : '';

  return `<div class="focus-room${running ? ' is-running' : ''}${isBreak ? ' is-break' : ''}${countUp ? ' is-countup' : ''}" role="dialog" aria-modal="true" aria-label="Focus timer in full screen" tabindex="-1">
  <div class="focus-room-bg" aria-hidden="true">
    <div class="focus-aurora"><span class="focus-aurora-blob a"></span><span class="focus-aurora-blob b"></span><span class="focus-aurora-blob c"></span></div>
    <div class="focus-stars">${stars}</div>
    <div class="focus-motes">${motes}</div>
    <svg class="focus-hills" viewBox="0 0 1440 420" preserveAspectRatio="none" focusable="false" aria-hidden="true">
      <path class="focus-hill back" d="M0 250 C 220 150 420 230 640 200 C 880 166 1080 90 1440 180 L1440 420 L0 420 Z"/>
      <path class="focus-hill mid" d="M0 310 C 260 250 470 300 780 270 C 1040 245 1240 300 1440 260 L1440 420 L0 420 Z"/>
      <path class="focus-hill front" d="M0 365 C 300 320 560 372 900 344 C 1130 326 1280 356 1440 334 L1440 420 L0 420 Z"/>
    </svg>
    <div class="focus-vignette"></div>
  </div>
  <button type="button" class="focus-exit" data-action="focus-exit" aria-label="Exit full screen timer" title="Exit full screen (Esc)">${icon('shrink', 'ic-sm')}<span>Exit</span><kbd>Esc</kbd></button>
  <div class="focus-content">
    <div class="focus-eyebrow"><span class="focus-dot" aria-hidden="true"></span><span id="focus-mode-label">${esc(label)}</span></div>
    <div class="focus-ring-wrap">
      <svg class="focus-ring" viewBox="0 0 320 320" aria-hidden="true" focusable="false">
        <circle class="focus-ring-track" cx="160" cy="160" r="${FOCUS_RING_R}" stroke-width="4" fill="none"/>
        <circle id="focus-ring-fill" class="focus-ring-fill" cx="160" cy="160" r="${FOCUS_RING_R}" stroke-width="4" fill="none" stroke-dasharray="${FOCUS_RING_C.toFixed(2)}" stroke-dashoffset="${offset}" transform="rotate(-90 160 160)"/>
      </svg>
      <div class="focus-center">
        <strong id="focus-display" class="focus-digits">${esc(display)}</strong>
        <span class="focus-sub" id="focus-sub">${esc(sub)}</span>
      </div>
    </div>
    <div class="focus-meta"><span class="focus-subject">${icon('study', 'ic-xs')} ${esc(subject)}</span>${task}</div>
    <div class="focus-controls">
      <button type="button" class="focus-btn ghost" data-action="focus-reset" aria-label="Reset timer" title="Reset timer">${icon('restart', 'ic-sm')} Reset</button>
      <button type="button" class="focus-btn primary" id="focus-toggle" data-action="focus-toggle">${icon(running ? 'pause' : 'play', 'ic-sm')} <span>${esc(toggleLabel)}</span></button>
      <button type="button" class="focus-btn soft" data-action="focus-finish"${canFinish ? '' : ' hidden'}>${icon('check', 'ic-sm')} Finish &amp; log</button>
    </div>
    <p class="focus-hint" aria-hidden="true">Space to start or pause · Esc to exit</p>
  </div>
</div>`;
}

/**
 * Update a mounted focus room in place (digits, ring, labels, main button).
 * Rebuilding the whole room is avoided so the focused button and the smooth
 * ring transition stay intact.
 */
export function updateFocusRoom(vm = {}) {
  if (typeof document === 'undefined') return;
  const room = document.querySelector('#focus-root .focus-room');
  if (!room) return;
  room.classList.toggle('is-running', !!vm.running);
  room.classList.toggle('is-break', !!vm.isBreak);
  room.classList.toggle('is-countup', !!vm.countUp);
  const setText = (sel, value) => {
    const el = room.querySelector(sel);
    const text = String(value ?? '');
    if (el && el.textContent !== text) el.textContent = text;
  };
  setText('#focus-display', vm.display || '00:00');
  setText('#focus-mode-label', vm.label || 'Focus');
  setText('#focus-sub', vm.sub || '');
  const fill = room.querySelector('#focus-ring-fill');
  if (fill) fill.setAttribute('stroke-dashoffset', (FOCUS_RING_C * (1 - clamp01(vm.progress))).toFixed(2));
  const toggle = room.querySelector('[data-action="focus-toggle"]');
  if (toggle) {
    const next = `${icon(vm.running ? 'pause' : 'play', 'ic-sm')} <span>${esc(String(vm.toggleLabel || (vm.running ? 'Pause' : 'Begin focus')))}</span>`;
    if (toggle.innerHTML !== next) toggle.innerHTML = next;
  }
  const finish = room.querySelector('[data-action="focus-finish"]');
  if (finish) finish.hidden = !vm.canFinish;
}

/* ---------------- Native full-screen helpers ---------------- */

function nativeFullscreenElement() {
  if (typeof document === 'undefined') return null;
  return document.fullscreenElement || document.webkitFullscreenElement || null;
}

export function isNativeFullscreen() {
  return !!nativeFullscreenElement();
}

/** Ask the browser to make `el` full screen. Never throws; resolves false when unavailable. */
export function enterNativeFullscreen(el) {
  if (!el) return Promise.resolve(false);
  const request = el.requestFullscreen || el.webkitRequestFullscreen;
  if (typeof request !== 'function') return Promise.resolve(false);
  try {
    const result = request.call(el);
    if (result && typeof result.then === 'function') {
      return result.then(() => true).catch(() => false);
    }
    return Promise.resolve(true);
  } catch {
    return Promise.resolve(false);
  }
}

/** Leave native full screen if the page is in it. Never throws; resolves true when left. */
export function exitNativeFullscreen() {
  if (typeof document === 'undefined') return Promise.resolve(false);
  const exit = document.exitFullscreen || document.webkitExitFullscreen;
  if (typeof exit !== 'function') return Promise.resolve(false);
  if (!nativeFullscreenElement()) return Promise.resolve(true);
  try {
    const result = exit.call(document);
    if (result && typeof result.then === 'function') return result.then(() => true).catch(() => false);
    return Promise.resolve(true);
  } catch {
    return Promise.resolve(false);
  }
}
