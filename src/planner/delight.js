// Meadow Planner — living visual details: daypart, live clock, day dial,
// garden scene, pointer-aware cards and the petal celebration.
// Pure helpers work in Node; DOM helpers check for document.
import { icon, esc, greeting, CATEGORY_META, TASK_CATEGORIES } from './core.js';

let confettiRaf = 0;

export function daypartOf(date = new Date()) {
  const h = date.getHours();
  if (h >= 5 && h < 8) return { id: 'dawn', label: 'First light', icon: 'sunrise' };
  if (h >= 8 && h < 17) return { id: 'day', label: 'Daylight', icon: 'today' };
  if (h >= 17 && h < 21) return { id: 'dusk', label: 'Evening', icon: 'sunrise' };
  return { id: 'night', label: 'Nightfall', icon: 'moon' };
}

export function clockText(date = new Date()) {
  const h = date.getHours();
  const m = date.getMinutes();
  const ampm = h >= 12 ? 'PM' : 'AM';
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${ampm}`;
}

export function longDateText(date = new Date()) {
  return date.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
}

export function dialGlyphHtml(daypart) {
  return daypart.id === 'night'
    ? '<path class="day-dial-glyph moon" d="M51.5 44.2a6 6 0 1 1-6.2 8.8 5 5 0 0 0 6.2-8.8Z"/>'
    : '<circle class="day-dial-glyph sun" cx="48" cy="48" r="3.2"/><path class="day-dial-rays" d="M48 40.5v2M48 53.5v2M40.5 48h2M53.5 48h2M42.7 42.7l1.4 1.4M51.9 51.9l1.4 1.4M53.3 42.7l-1.4 1.4M44.1 51.9l-1.4 1.4"/>';
}

export function dayDialAria(timedCount, date = new Date()) {
  return `24 hour day dial: ${timedCount} timed ${timedCount === 1 ? 'item' : 'items'} on today's schedule. Current time ${clockText(date)}.`;
}

export function dayDialHtml(schedule, now, daypart) {
  const R = 27;
  const timed = schedule.filter((row) => /^\d{2}:\d{2}$/.test(String(row.time || '')));
  const nowMins = now.getHours() * 60 + now.getMinutes();
  const handAngle = ((nowMins / 1440) * 360).toFixed(1);
  const ticks = [0, 6, 12, 18].map((h) => {
    const rad = (((h / 24) * 360 - 90) * Math.PI) / 180;
    return `<line class="day-dial-tick" x1="${(48 + Math.cos(rad) * 31.5).toFixed(1)}" y1="${(48 + Math.sin(rad) * 31.5).toFixed(1)}" x2="${(48 + Math.cos(rad) * 35.5).toFixed(1)}" y2="${(48 + Math.sin(rad) * 35.5).toFixed(1)}"/>`;
  }).join('');
  const dots = timed.map((row) => {
    const [h, m] = String(row.time).split(':').map(Number);
    const rad = ((((h * 60 + m) / 1440) * 360 - 90) * Math.PI) / 180;
    const x = (48 + Math.cos(rad) * R).toFixed(1);
    const y = (48 + Math.sin(rad) * R).toFixed(1);
    const meta = row.kind === 'event' ? (CATEGORY_META[row.item.category] || CATEGORY_META.personal) : (TASK_CATEGORIES[row.item.category] || { color: '#b6603b' });
    const done = row.kind === 'task' && row.item.done;
    return `<circle class="day-dial-dot ${row.kind}${done ? ' done' : ''}" cx="${x}" cy="${y}" r="${row.kind === 'event' ? 3.8 : 3}" style="--dot:${meta.color}"/>`;
  }).join('');
  return `<div class="day-dial" role="img" aria-label="${esc(dayDialAria(timed.length, now))}">
    <svg viewBox="0 0 96 96" aria-hidden="true">
      <circle class="day-dial-halo" cx="48" cy="48" r="45"/>
      <circle class="day-dial-track" cx="48" cy="48" r="${R}"/>
      <path class="day-dial-day" d="M75 48 A27 27 0 0 1 21 48"/>
      ${ticks}
      ${dots}
      <line class="day-dial-hand" x1="48" y1="48" x2="48" y2="25" transform="rotate(${handAngle} 48 48)" data-day-dial-hand/>
      <circle class="day-dial-hand-dot" cx="48" cy="23" r="2.4" transform="rotate(${handAngle} 48 48)" data-day-dial-hand/>
      <circle class="day-dial-hub" cx="48" cy="48" r="13"/>
      <g data-day-dial-glyph data-glyph="${daypart.id}">${dialGlyphHtml(daypart)}</g>
    </svg>
  </div>`;
}

export function gardenBloomHtml(level) {
  const progress = Math.max(0, Math.min(100, Number(level.progress) || 0));
  const openCount = Math.max(1, Math.min(7, 1 + Math.round((progress / 100) * 6)));
  const palette = ['var(--accent)', 'var(--rose)', 'var(--gold)', 'var(--lavender)', 'var(--sage)', 'var(--accent)', 'var(--gold)'];
  const plants = Array.from({ length: 7 }, (_, i) => {
    const x = 20 + i * 32;
    const h = 28 + ((i * 13 + 7) % 16);
    const open = i < openCount;
    const color = palette[i];
    const petals = [0, 60, 120, 180, 240, 300].map((deg) => `<ellipse cx="0" cy="-6.5" rx="3.7" ry="6.4" transform="rotate(${deg})"/>`).join('');
    return `<g class="bloom-plant" transform="translate(${x} 80)" style="--c:${color};--delay:${(i * 0.45).toFixed(2)}s">
      <g class="bloom-sway">
        <path class="bloom-stem" d="M0 0 C-2 -${Math.round(h * 0.45)} 2 -${Math.round(h * 0.78)} 0 -${h}"/>
        <path class="bloom-leaf" d="M0 -${Math.round(h * 0.38)} q8 -8 12 -3 q-4 7 -12 3Z"/>
        <path class="bloom-leaf right" d="M0 -${Math.round(h * 0.56)} q-8 -7 -12 -2 q4 7 12 2Z"/>
        <g transform="translate(0 -${h})"><g class="bloom-head ${open ? 'open' : 'bud'}">${open ? `<g class="bloom-petals">${petals}</g><circle class="bloom-center" r="2.7"/>` : '<path class="bloom-bud-shape" d="M0 3 C-4.6 0 -4 -6 0 -8.5 C4 -6 4.6 0 0 3Z"/>'}</g></g>
      </g>
    </g>`;
  }).join('');
  return `<div class="garden-bloom" aria-hidden="true">
    <svg class="garden-bloom-svg" viewBox="0 0 236 88" preserveAspectRatio="xMidYMax slice">
      <circle class="bloom-moon" cx="198" cy="20" r="10"/>
      <circle class="bloom-star s1" cx="34" cy="16" r="1.2"/><circle class="bloom-star s2" cx="78" cy="11" r="1"/><circle class="bloom-star s3" cx="140" cy="22" r="1.3"/><circle class="bloom-star s4" cx="170" cy="10" r="0.9"/>
      <path class="bloom-hill back" d="M0 76 Q58 48 118 68 T236 62 V88 H0Z"/>
      <path class="bloom-hill front" d="M0 83 Q66 65 132 79 T236 75 V88 H0Z"/>
      ${plants}
      <g transform="translate(150 38)"><g class="bloom-fly f1"><path d="M0 0 q-5 -6 -9 -3 q3 5 9 3Z"/><path d="M0 0 q5 -6 9 -3 q-3 5 -9 3Z"/></g></g>
      <g transform="translate(96 48)"><g class="bloom-fly f2"><circle r="1.7"/></g></g>
    </svg>
    <div class="garden-bloom-caption"><span class="bloom-dots">${Array.from({ length: 7 }, (_, i) => `<i class="${i < openCount ? 'on' : ''}"></i>`).join('')}</span><span>${openCount} of 7 blooms open</span></div>
  </div>`;
}

/** One snapshot of every live value, so the tick and its tests agree. */
export function liveDetailState(now = new Date()) {
  const daypart = daypartOf(now);
  const dateText = longDateText(now);
  const mins = now.getHours() * 60 + now.getMinutes();
  return {
    daypart,
    clock: clockText(now),
    dateText,
    greeting: greeting(now),
    angle: ((mins / 1440) * 360).toFixed(1),
    title: `${daypart.label} · ${dateText}`
  };
}

function setIcon(el, iconName, cls) {
  if (el.dataset.icon === iconName) return;
  el.innerHTML = icon(iconName, cls);
  el.dataset.icon = iconName;
}

/** Refresh every clock, daypart and dial detail without a full redraw. */
export function refreshLiveDetails(now = new Date()) {
  if (typeof document === 'undefined') return;
  const live = liveDetailState(now);
  const daypart = live.daypart;
  const setText = (sel, value) => document.querySelectorAll(sel).forEach((el) => { if (el.textContent !== value) el.textContent = value; });
  setText('[data-clock-time]', live.clock);
  setText('[data-clock-label]', daypart.label);
  setText('[data-clock-date]', live.dateText);
  setText('[data-daypart-chip-label]', daypart.label);
  setText('[data-hero-date]', live.dateText);
  setText('[data-hero-greeting]', live.greeting);
  document.querySelectorAll('[data-daypart-orb]').forEach((el) => setIcon(el, daypart.icon, 'ic-sm'));
  document.querySelectorAll('[data-daypart-chip-icon]').forEach((el) => setIcon(el, daypart.icon, 'ic-xs'));
  document.querySelectorAll('[data-day-dial-glyph]').forEach((el) => {
    if (el.dataset.glyph === daypart.id) return;
    el.innerHTML = dialGlyphHtml(daypart);
    el.dataset.glyph = daypart.id;
  });
  document.querySelectorAll('[data-live-clock]').forEach((el) => {
    if (el.dataset.daypart !== daypart.id) el.dataset.daypart = daypart.id;
    if (el.title !== live.title) el.title = live.title;
  });
  document.querySelectorAll('.hero.hero-live').forEach((el) => { if (el.dataset.daypart !== daypart.id) el.dataset.daypart = daypart.id; });
  document.querySelectorAll('.day-dial').forEach((el) => {
    const label = dayDialAria(el.querySelectorAll('.day-dial-dot').length, now);
    if (el.getAttribute('aria-label') !== label) el.setAttribute('aria-label', label);
  });
  document.querySelectorAll('[data-day-dial-hand]').forEach((el) => el.setAttribute('transform', `rotate(${live.angle} 48 48)`));
}

/** Update clocks and the day dial every ten seconds. */
export function startLiveDetails() {
  if (typeof document === 'undefined') return;
  const tick = () => refreshLiveDetails();
  tick();
  setInterval(tick, 10000);
}

/** Gentle 3D tilt and a light that follows the pointer on Today cards. */
export function startCardFx() {
  if (typeof document === 'undefined' || typeof window === 'undefined') return;
  const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const canHover = !window.matchMedia || window.matchMedia('(hover: hover)').matches;
  if (reduce || !canHover) return;
  let active = null;
  let frame = 0;
  let pending = null;
  const clear = () => {
    if (frame) { cancelAnimationFrame(frame); frame = 0; }
    pending = null;
    if (!active) return;
    active.classList.remove('fx-active');
    active.style.removeProperty('--fx-x');
    active.style.removeProperty('--fx-y');
    active.style.removeProperty('--fx-rx');
    active.style.removeProperty('--fx-ry');
    active = null;
  };
  const apply = () => {
    frame = 0;
    if (!pending) return;
    const { card, x, y } = pending;
    pending = null;
    if (!card.isConnected) { clear(); return; }
    if (active && active !== card) clear();
    active = card;
    const r = card.getBoundingClientRect();
    if (!r.width || !r.height) return;
    const px = Math.max(0, Math.min(1, (x - r.left) / r.width));
    const py = Math.max(0, Math.min(1, (y - r.top) / r.height));
    card.style.setProperty('--fx-x', `${(px * 100).toFixed(1)}%`);
    card.style.setProperty('--fx-y', `${(py * 100).toFixed(1)}%`);
    card.style.setProperty('--fx-rx', `${((0.5 - py) * 3.2).toFixed(2)}deg`);
    card.style.setProperty('--fx-ry', `${((px - 0.5) * 4.2).toFixed(2)}deg`);
    card.classList.add('fx-active');
  };
  document.addEventListener('pointermove', (e) => {
    const card = e.target?.closest?.('.today-view .card');
    if (!card) { clear(); return; }
    pending = { card, x: e.clientX, y: e.clientY };
    if (!frame) frame = requestAnimationFrame(apply);
  }, { passive: true });
  document.addEventListener('pointerout', (e) => { if (!e.relatedTarget) clear(); });
  window.addEventListener('blur', clear);
  document.addEventListener('scroll', clear, true);
}

/** Botanical celebration: petals, leaves, sparkles and dots in the theme colours. */
export function launchPetals(opts = {}) {
  if (typeof document === 'undefined' || typeof window === 'undefined') return;
  const canvas = document.getElementById('confetti-canvas');
  if (!canvas || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  if (confettiRaf) cancelAnimationFrame(confettiRaf);
  confettiRaf = 0;
  const dpr = window.devicePixelRatio || 1;
  // clientWidth leaves out the scroll bar, so the canvas never causes a sideways scroll.
  const W = document.documentElement.clientWidth || window.innerWidth, H = window.innerHeight || document.documentElement.clientHeight;
  canvas.width = W * dpr; canvas.height = H * dpr;
  canvas.style.width = `${W}px`; canvas.style.height = `${H}px`;
  ctx.scale(dpr, dpr);
  const rootStyle = getComputedStyle(document.documentElement);
  const themeColors = ['--accent', '--sage', '--gold', '--rose', '--lavender', '--blue'].map((v) => rootStyle.getPropertyValue(v).trim()).filter(Boolean);
  const colors = [...themeColors, '#f6ddbf', '#fff7ea', '#d98f76'];
  const small = !!opts.small;
  const anchor = opts.anchor || null;
  const originX = anchor ? Math.min(Math.max(anchor.left, 24), W - 24) : W / 2;
  const originY = anchor ? Math.min(Math.max(anchor.top, 24), H - 24) : H * 0.34;
  const pieces = Array.from({ length: small ? 40 : 132 }, () => {
    const roll = Math.random();
    return {
      x: originX + (Math.random() - 0.5) * (small ? 92 : W * 0.32), y: originY + (Math.random() - 0.5) * (small ? 38 : 64),
      vx: (Math.random() - 0.5) * (small ? 11.5 : 13), vy: small ? -Math.random() * 7.2 - 3.4 : -Math.random() * 12.5 - 4,
      g: small ? 0.17 + Math.random() * 0.1 : 0.29 + Math.random() * 0.15,
      size: 5.2 + Math.random() * (small ? 5.2 : 7.2), color: colors[Math.floor(Math.random() * colors.length)],
      rot: Math.random() * Math.PI * 2, vr: (Math.random() - 0.5) * 0.24, phase: Math.random() * Math.PI * 2,
      shape: roll < 0.42 ? 'petal' : roll < 0.66 ? 'leaf' : roll < 0.86 ? 'sparkle' : 'dot', life: 1
    };
  });
  const start = performance.now();
  const duration = small ? 2400 : 3600;
  const fadeAt = small ? 900 : 1600;
  const draw = (now) => {
    const t = now - start;
    ctx.clearRect(0, 0, W, H);
    let alive = 0;
    for (const p of pieces) {
      p.vy += p.g; p.vx += Math.sin((t + p.phase) / 420) * 0.032;
      p.x += p.vx; p.y += p.vy; p.vx *= 0.992; p.rot += p.vr;
      if (t > fadeAt) p.life -= small ? 0.022 : 0.015;
      if (p.life <= 0 || p.y > H + 50 || p.x < -80 || p.x > W + 80) continue;
      alive++;
      ctx.save(); ctx.globalAlpha = Math.max(0, Math.min(1, p.life)); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.fillStyle = p.color;
      if (p.shape === 'petal') {
        const s = p.size;
        ctx.beginPath(); ctx.moveTo(0, -s); ctx.bezierCurveTo(s * 0.95, -s * 0.5, s * 0.78, s * 0.78, 0, s); ctx.bezierCurveTo(-s * 0.78, s * 0.78, -s * 0.95, -s * 0.5, 0, -s); ctx.fill();
        ctx.globalAlpha *= 0.35; ctx.strokeStyle = '#fff8ec'; ctx.lineWidth = 0.7; ctx.beginPath(); ctx.moveTo(0, -s * 0.55); ctx.lineTo(0, s * 0.5); ctx.stroke();
      } else if (p.shape === 'leaf') {
        const s = p.size * 0.95;
        ctx.beginPath(); ctx.moveTo(-s, s * 0.15); ctx.quadraticCurveTo(-s * 0.15, -s * 0.9, s, -s * 0.25); ctx.quadraticCurveTo(s * 0.2, s * 0.8, -s, s * 0.15); ctx.fill();
      } else if (p.shape === 'sparkle') {
        const s = p.size * 0.85;
        ctx.beginPath();
        for (let i = 0; i < 8; i++) { const rr = i % 2 ? s * 0.34 : s; const a = (i * Math.PI) / 4; const x = Math.cos(a) * rr, y = Math.sin(a) * rr; if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); }
        ctx.closePath(); ctx.fill();
      } else { ctx.beginPath(); ctx.arc(0, 0, p.size * 0.34, 0, Math.PI * 2); ctx.fill(); }
      ctx.restore();
    }
    if (alive > 0 && t < duration) confettiRaf = requestAnimationFrame(draw);
    else { ctx.clearRect(0, 0, W, H); confettiRaf = 0; }
  };
  confettiRaf = requestAnimationFrame(draw);
}

export function startDelight() {
  startLiveDetails();
  startCardFx();
}
