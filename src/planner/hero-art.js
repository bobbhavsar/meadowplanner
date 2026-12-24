// Meadow Planner — living art for the Today hero.
// Four canvas scenes drawn in the browser: Living meadow, Aurora sky, Star map and Daily orbit.
// Each scene reacts to the pointer and to clicks, follows the colour theme, pauses when
// the tab is hidden, and shows one calm still frame when the person prefers reduced motion.
import { HERO_ART_OPTIONS, clamp } from './core.js';

const TAU = Math.PI * 2;
let activeCleanup = null;

/* ============================================================
   SMALL DRAWING HELPERS
   ============================================================ */
function hexToRgb(hex) {
  let h = String(hex || '').trim().replace('#', '');
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  if (!/^[0-9a-f]{6}$/i.test(h)) return [128, 128, 128];
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}
function rgbToHex(r, g, b) {
  const c = (v) => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0');
  return '#' + c(r) + c(g) + c(b);
}
function mix(a, b, k) {
  const A = hexToRgb(a), B = hexToRgb(b), t = clamp(Number(k) || 0, 0, 1);
  return rgbToHex(A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t);
}
function rgba(hex, a = 1) {
  const [r, g, b] = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${clamp(a, 0, 1)})`;
}
function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function glow(ctx, x, y, r, color, alpha = 1) {
  if (!(r > 0)) return;
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, rgba(color, alpha));
  g.addColorStop(0.5, rgba(color, alpha * 0.35));
  g.addColorStop(1, rgba(color, 0));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fill();
}
function sparkle(ctx, x, y, size, color, alpha = 1) {
  ctx.save();
  ctx.globalAlpha = clamp(alpha, 0, 1);
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(0.8, size * 0.22);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x - size, y);
  ctx.lineTo(x + size, y);
  ctx.moveTo(x, y - size);
  ctx.lineTo(x, y + size);
  ctx.stroke();
  ctx.restore();
}
function readPalette() {
  const cs = getComputedStyle(document.documentElement);
  const v = (name, fb) => cs.getPropertyValue(name).trim() || fb;
  const theme = document.documentElement.dataset.theme || 'cream';
  return {
    theme, dark: theme === 'midnight',
    accent: v('--accent', '#b6603b'), ink: v('--ink', '#332a24'), surface: v('--surface', '#fffaf3'),
    surface2: v('--surface-2', '#f7f0e6'), bg: v('--bg', '#f4ede3'), sage: v('--sage', '#71875f'),
    gold: v('--gold', '#bd8c45'), rose: v('--rose', '#bb6f76'), blue: v('--blue', '#6c86a3'), lavender: v('--lavender', '#8c76a3')
  };
}

/* ============================================================
   SHARED ANIMATION PIECES
   ============================================================ */
// The hero overlays its copy on top of the art. Work out a focal box that the
// scenes and their hit targets can use: the open right side on desktop, or the
// open band above the glass copy panel on narrow screens.
function computeFocal(host, W, H) {
  const hb = host.getBoundingClientRect();
  const hero = host.closest('.hero') || host;
  const copy = hero.querySelector('.hero-copy');
  const note = host.querySelector('.hero-note');
  const bar = host.querySelector('.hero-art-bar');
  const barBottom = bar ? bar.getBoundingClientRect().bottom - hb.top : 0;
  if (copy) {
    const c = copy.getBoundingClientRect();
    const left = c.left - hb.left, right = c.right - hb.left, top = c.top - hb.top;
    const glass = left < W * 0.22 && right > W * 0.78 && top > H * 0.12;
    if (glass) {
      const bandTop = Math.min(H * 0.12, Math.max(barBottom + 8, 0)) + 6;
      const bandBottom = Math.max(bandTop + 36, top - 8);
      return {
        fx: 0.5, fy: (bandTop + bandBottom) / 2 / H,
        rx: 0.40, ry: Math.max(24, (bandBottom - bandTop) / 2) / H,
        compact: true
      };
    }
    const openLeft = right + 12;
    const openRight = W - 14;
    const openTop = Math.min(H * 0.22, Math.max(barBottom + 24, 60));
    const noteTop = note && getComputedStyle(note).display !== 'none' ? note.getBoundingClientRect().top - hb.top : H;
    const openBottom = Math.max(openTop + 120, Math.min(H - 16, noteTop - 12));
    return {
      fx: (openLeft + openRight) / 2 / W, fy: (openTop + openBottom) / 2 / H,
      rx: Math.max(0.1, Math.min(0.27, (openRight - openLeft) / 2 / W)),
      ry: Math.max(0.18, Math.min(0.4, (openBottom - openTop) / 2 / H)),
      compact: false
    };
  }
  return { fx: 0.78, fy: 0.47, rx: 0.18, ry: 0.32, compact: H < 360 };
}

function drawPulses(ctx, t, pulses, color) {
  for (const p of pulses) {
    const age = t - p.born;
    if (age < 0 || age > 1.3) continue;
    const k = age / 1.3;
    ctx.save();
    ctx.globalAlpha = (1 - k) * 0.6;
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 10 + k * 74, 0, TAU);
    ctx.stroke();
    ctx.restore();
  }
}
function updateSparks(data, dt, gravity = 0) {
  if (!(dt > 0)) return;
  for (const s of data.sparks) {
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.vx *= 1 - Math.min(1, dt * 1.4);
    s.vy += gravity * dt;
    s.life -= dt;
  }
  data.sparks = data.sparks.filter((s) => s.life > 0);
}
function drawSparks(ctx, sparks) {
  for (const s of sparks) {
    const a = clamp(s.life / s.max, 0, 1);
    if (s.kind === 'petal') {
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.rotate((s.rot || 0) + (1 - a) * 3 * (s.spin || 1));
      ctx.fillStyle = rgba(s.color, a * 0.92);
      ctx.beginPath();
      ctx.ellipse(0, 0, s.size, s.size * 0.55, 0, 0, TAU);
      ctx.fill();
      ctx.restore();
    } else if (s.kind === 'star') {
      sparkle(ctx, s.x, s.y, s.size * (0.6 + a * 0.8), s.color, a);
    } else {
      ctx.fillStyle = rgba(s.color, a);
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.size * 0.7, 0, TAU);
      ctx.fill();
    }
  }
}
function updateShooting(data, t, dt, W, H) {
  if (!(dt > 0)) return;
  if (t > (data.nextShoot || 0)) {
    const dir = Math.random() < 0.5 ? -1 : 1;
    data.shooting.push({ x: (0.2 + Math.random() * 0.6) * W, y: (0.06 + Math.random() * 0.2) * H, vx: dir * (200 + Math.random() * 120), vy: 110 + Math.random() * 70, life: 0.95, max: 0.95 });
    data.nextShoot = t + 4.5 + Math.random() * 4.5;
  }
  for (const sh of data.shooting) { sh.x += sh.vx * dt; sh.y += sh.vy * dt; sh.life -= dt; }
  data.shooting = data.shooting.filter((sh) => sh.life > 0);
}
function drawShooting(ctx, data, color, head = '#fffaf0') {
  for (const sh of data.shooting || []) {
    const a = clamp(sh.life / sh.max, 0, 1);
    const tx = sh.x - sh.vx * 0.14, ty = sh.y - sh.vy * 0.14;
    const grad = ctx.createLinearGradient(tx, ty, sh.x, sh.y);
    grad.addColorStop(0, rgba(color, 0));
    grad.addColorStop(0.65, rgba(color, 0.55 * a));
    grad.addColorStop(1, rgba(head, 0.95 * a));
    ctx.save();
    ctx.strokeStyle = grad;
    ctx.lineWidth = 1.8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(tx, ty);
    ctx.lineTo(sh.x, sh.y);
    ctx.stroke();
    glow(ctx, sh.x, sh.y, 10, color, 0.55 * a);
    ctx.restore();
  }
}

/* ============================================================
   SCENE 1 — LIVING MEADOW
   ============================================================ */
function meadowHillY(kind, x, W, H, px) {
  const nx = x / W;
  if (kind === 'far') return H * 0.6 + Math.sin(nx * 2.1 + 0.4) * H * 0.055 + Math.sin(nx * 4.6 + 1.2) * H * 0.018 - (px - 0.5) * 10 * (nx - 0.5);
  if (kind === 'mid') return H * 0.7 + Math.sin(nx * 2.7 + 1.9) * H * 0.045 + Math.sin(nx * 5.3 + 0.4) * H * 0.012 - (px - 0.5) * 6 * (nx - 0.5);
  return H * 0.82 + Math.sin(nx * 2.2 + 0.7) * H * 0.028 + Math.sin(nx * 4.1 + 2) * H * 0.01;
}
function buildMeadow(rng) {
  const stars = Array.from({ length: 48 }, () => ({ x: rng(), y: rng() * 0.56, r: 0.5 + rng() * 1.3, phase: rng() * TAU, speed: 0.6 + rng() * 1.6 }));
  const clouds = Array.from({ length: 4 }, () => ({ x: rng(), y: 0.11 + rng() * 0.2, s: 0.18 + rng() * 0.16, speed: 0.004 + rng() * 0.006, alpha: 0.3 + rng() * 0.3 }));
  const petalKeys = ['accent', 'gold', 'rose', 'surface', 'blue', 'lavender'];
  const blades = Array.from({ length: 92 }, (_, i) => ({
    x: rng(), h: 0.085 + rng() * 0.155, lean: rng() - 0.5, phase: rng() * TAU, speed: 0.9 + rng() * 1.6,
    width: 1.1 + rng() * 1.3, tint: Math.floor(rng() * 3), flower: i % 5 === 0 && rng() > 0.12,
    petal: petalKeys[Math.floor(rng() * petalKeys.length)], size: 0.7 + rng() * 0.7
  }));
  const fireflies = Array.from({ length: 12 }, () => ({ x: 0.08 + rng() * 0.84, y: 0.42 + rng() * 0.3, phase: rng() * TAU, speed: 0.25 + rng() * 0.5, range: 0.02 + rng() * 0.04 }));
  return { stars, clouds, blades, fireflies, sparks: [] };
}
function drawMeadow(ctx, t, dt, W, H, pal, pointer, data, progress) {
  const now = new Date();
  const hour = now.getHours() + now.getMinutes() / 60;
  const arc = clamp((hour - 6) / 14, 0, 1);
  const day = clamp(Math.sin(Math.PI * arc) * 1.9, 0, 1);
  const night = 1 - day;

  // Sky
  const skyTop = mix(mix('#1b2a44', pal.blue, 0.28), mix(pal.blue, pal.surface, 0.5), day);
  const skyBot = mix(mix('#3a4a6b', pal.accent, 0.3), mix(pal.gold, pal.surface, 0.28), day);
  const sky = ctx.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, skyTop);
  sky.addColorStop(1, skyBot);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);

  // Stars at night
  if (night > 0.04) {
    for (const s of data.stars) {
      const a = night * (0.3 + 0.7 * (0.5 + 0.5 * Math.sin(t * s.speed + s.phase)));
      ctx.fillStyle = rgba('#fff6e4', a);
      ctx.beginPath();
      ctx.arc(s.x * W, s.y * H, s.r, 0, TAU);
      ctx.fill();
    }
  }

  // Sun by day
  const sunVisible = hour >= 5.5 && hour <= 20.5;
  if (sunVisible) {
    const a = clamp(Math.sin(Math.PI * arc) * 2.4, 0.2, 1);
    const sx = W * (0.12 + 0.76 * arc), sy = H * (0.64 - 0.44 * Math.sin(Math.PI * arc));
    const R = Math.min(W, H) * 0.065;
    ctx.save();
    ctx.globalAlpha = a;
    glow(ctx, sx, sy, R * 5.2, mix(pal.gold, '#ffe6a8', 0.35), 0.42);
    glow(ctx, sx, sy, R * 2.4, mix(pal.gold, '#fff3cf', 0.55), 0.85);
    ctx.fillStyle = mix(pal.gold, '#fff4d2', 0.55);
    ctx.beginPath();
    ctx.arc(sx, sy, R, 0, TAU);
    ctx.fill();
    ctx.fillStyle = rgba('#ffffff', 0.35);
    ctx.beginPath();
    ctx.arc(sx - R * 0.25, sy - R * 0.28, R * 0.35, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  // Moon by night
  const moonVisible = hour >= 19.5 || hour <= 6.5;
  if (moonVisible) {
    const nh = hour >= 20 ? hour - 20 : hour + 4;
    const nt = clamp(nh / 10, 0, 1);
    const mx = W * (0.16 + 0.68 * nt), my = H * (0.58 - 0.36 * Math.sin(Math.PI * nt));
    const R = Math.min(W, H) * 0.055;
    ctx.save();
    glow(ctx, mx, my, R * 4.6, '#f6eeda', 0.24);
    ctx.fillStyle = '#f8f1df';
    ctx.beginPath();
    ctx.arc(mx, my, R, 0, TAU);
    ctx.fill();
    ctx.fillStyle = rgba('#bdb39e', 0.35);
    ctx.beginPath(); ctx.arc(mx - R * 0.3, my - R * 0.2, R * 0.24, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.arc(mx + R * 0.32, my + R * 0.18, R * 0.17, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.arc(mx + R * 0.08, my - R * 0.42, R * 0.12, 0, TAU); ctx.fill();
    ctx.restore();
  }

  // Soft clouds
  for (const c of data.clouds) {
    const cx = ((((c.x + t * c.speed) % 1.2) + 1.2) % 1.2 - 0.1) * W + (pointer.x - 0.5) * -16;
    const cy = c.y * H + Math.sin(t * 0.2 + c.x * 9) * 2;
    const cw = c.s * W;
    ctx.save();
    ctx.globalAlpha = c.alpha * (0.3 + day * 0.7) * (pal.dark ? 0.55 : 1);
    ctx.fillStyle = mix(pal.surface, pal.blue, 0.14 * night);
    ctx.beginPath();
    ctx.ellipse(cx, cy, cw, cw * 0.22, 0, 0, TAU);
    ctx.ellipse(cx + cw * 0.42, cy + cw * 0.04, cw * 0.62, cw * 0.18, 0, 0, TAU);
    ctx.ellipse(cx - cw * 0.45, cy + cw * 0.06, cw * 0.55, cw * 0.16, 0, 0, TAU);
    ctx.ellipse(cx + cw * 0.05, cy - cw * 0.12, cw * 0.5, cw * 0.2, 0, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  // Hills
  const nightTint = mix('#142238', pal.blue, 0.16);
  const shade = (c) => mix(c, nightTint, night * 0.6);
  const hill = (kind, color) => {
    ctx.beginPath();
    ctx.moveTo(-12, H);
    for (let x = -12; x <= W + 12; x += 16) ctx.lineTo(x, meadowHillY(kind, x, W, H, pointer.x));
    ctx.lineTo(W + 12, H);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
  };
  hill('far', shade(mix(pal.sage, pal.blue, 0.42)));
  hill('mid', shade(mix(pal.sage, pal.blue, 0.2)));
  hill('near', shade(mix(pal.sage, '#1c2c22', 0.35)));

  // Fireflies at night
  if (night > 0.05) {
    ctx.save();
    for (const f of data.fireflies) {
      const fx = (f.x + Math.sin(t * f.speed + f.phase) * f.range) * W;
      const fy = (f.y + Math.cos(t * f.speed * 0.8 + f.phase * 1.7) * f.range * 0.8) * H;
      const a = night * (0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * (0.8 + f.speed) + f.phase)));
      glow(ctx, fx, fy, 9, '#ffe5a0', a * 0.7);
      ctx.fillStyle = rgba('#fff4c8', a);
      ctx.beginPath();
      ctx.arc(fx, fy, 1.4, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }

  // Pointer light
  if (pointer.inside) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    glow(ctx, pointer.x * W, pointer.y * H, Math.min(W, H) * 0.38, mix(pal.gold, '#fff2d2', 0.5), 0.12 + day * 0.06);
    ctx.restore();
  }

  // Grass and flowers
  const wind = (pointer.x - 0.5) * (pointer.inside ? 1.15 : 0.45) + Math.sin(t * 0.7) * 0.25;
  const bladeCols = [shade(mix(pal.sage, '#22361f', 0.25)), shade(mix(pal.sage, pal.gold, 0.22)), shade(mix(pal.sage, pal.ink, 0.28))];
  const petalMap = { accent: pal.accent, gold: mix(pal.gold, '#ffe6a8', 0.25), rose: pal.rose, surface: mix(pal.surface, '#ffffff', 0.35), blue: pal.blue, lavender: pal.lavender };
  const bloom = 0.28 + 0.72 * clamp(progress / 100, 0, 1);
  ctx.save();
  ctx.lineCap = 'round';
  for (const b of data.blades) {
    const x = b.x * W;
    const base = meadowHillY('near', x, W, H, pointer.x) + H * 0.012;
    const h = b.h * H;
    const sway = Math.sin(t * b.speed + b.phase) * h * 0.14 + Math.sin(t * 0.5 + b.x * 11) * h * 0.04 + wind * h * 0.32 * b.lean + (pointer.inside ? (pointer.y - 0.5) * h * 0.08 : 0);
    const tipX = x + sway, tipY = base - h;
    ctx.strokeStyle = bladeCols[b.tint];
    ctx.globalAlpha = 0.88;
    ctx.lineWidth = b.width;
    ctx.beginPath();
    ctx.moveTo(x, base);
    ctx.quadraticCurveTo(x + sway * 0.25, base - h * 0.55, tipX, tipY);
    ctx.stroke();
    if (b.flower) {
      const pr = (h * 0.11 + 2) * b.size * bloom;
      const col = petalMap[b.petal] || pal.accent;
      const rot = sway * 0.02 + Math.sin(t * 0.8 + b.phase) * 0.15;
      ctx.globalAlpha = 0.94;
      ctx.fillStyle = col;
      for (let k = 0; k < 5; k++) {
        const a = (k / 5) * TAU + rot;
        ctx.beginPath();
        ctx.arc(tipX + Math.cos(a) * pr * 0.95, tipY + Math.sin(a) * pr * 0.95, pr * 0.62, 0, TAU);
        ctx.fill();
      }
      ctx.fillStyle = mix(pal.gold, '#fff0c4', 0.4);
      ctx.beginPath();
      ctx.arc(tipX, tipY, pr * 0.45, 0, TAU);
      ctx.fill();
    }
  }
  ctx.restore();

  // Click petals
  updateSparks(data, dt, 26);
  drawSparks(ctx, data.sparks);
}

/* ============================================================
   SCENE 2 — AURORA SKY
   ============================================================ */
function buildAurora(rng) {
  const stars = Array.from({ length: 84 }, () => ({ x: rng(), y: rng() * 0.72, r: 0.5 + rng() * 1.4, phase: rng() * TAU, speed: 0.5 + rng() * 1.8 }));
  const ribbons = [
    { base: 0.36, amp: 0.055, amp2: 0.026, freq: 4.6, speed: 0.42, height: 0.24, phase: 0.3, colorKey: 'green' },
    { base: 0.46, amp: 0.052, amp2: 0.028, freq: 5.4, speed: -0.34, height: 0.22, phase: 2.1, colorKey: 'accent' },
    { base: 0.56, amp: 0.042, amp2: 0.022, freq: 6.2, speed: 0.3, height: 0.2, phase: 4.4, colorKey: 'blue' },
    { base: 0.65, amp: 0.036, amp2: 0.02, freq: 7, speed: -0.24, height: 0.17, phase: 1.2, colorKey: 'violet' }
  ];
  const peaks = Array.from({ length: 13 }, (_, i) => ({ x: i / 12, y: 0.76 + rng() * 0.1 }));
  const trees = Array.from({ length: 12 }, () => ({ x: 0.03 + rng() * 0.94, s: 0.55 + rng() * 0.8, h: 0.055 + rng() * 0.045 }));
  return { stars, ribbons, peaks, trees, sparks: [], shooting: [], nextShoot: 2.4 };
}
function drawAurora(ctx, t, dt, W, H, pal, pointer, data) {
  // Night sky
  const sky = ctx.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, mix('#070c1c', pal.bg, 0.06));
  sky.addColorStop(0.55, mix('#131f3a', pal.blue, 0.2));
  sky.addColorStop(0.82, mix('#2a3a5c', pal.accent, 0.22));
  sky.addColorStop(1, '#121a2d');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);

  // Stars
  for (const s of data.stars) {
    const a = 0.3 + 0.7 * (0.5 + 0.5 * Math.sin(t * s.speed + s.phase));
    const x = s.x * W + (pointer.x - 0.5) * -8, y = s.y * H + (pointer.y - 0.5) * -5;
    ctx.fillStyle = rgba('#fdf6e6', a);
    ctx.beginPath();
    ctx.arc(x, y, s.r, 0, TAU);
    ctx.fill();
  }

  // Soft glow in the sky
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  glow(ctx, W * 0.68 + Math.sin(t * 0.1) * W * 0.03, H * 0.3, W * 0.46, pal.blue, 0.16);
  glow(ctx, W * 0.26, H * 0.42, W * 0.4, pal.lavender, 0.1);
  ctx.restore();

  // Aurora ribbons
  const colors = {
    green: mix(pal.sage, '#7dffb0', 0.45),
    accent: mix(pal.accent, '#ff8fd0', 0.3),
    blue: mix(pal.blue, '#7cd2ff', 0.35),
    violet: mix(pal.lavender, '#b591ff', 0.35)
  };
  const px = pointer.x * W;
  const active = pointer.inside ? 1 : 0.35;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const r of data.ribbons) {
    const col = colors[r.colorKey];
    const xs = [], mid = [], half = [];
    for (let x = -18; x <= W + 18; x += 12) {
      const nx = x / W;
      const wave = Math.sin(nx * r.freq + t * r.speed + r.phase) * r.amp * H + Math.sin(nx * r.freq * 1.7 - t * r.speed * 0.6 + r.phase * 1.3) * r.amp2 * H;
      const d = (x - px) / (W * 0.5);
      const local = Math.exp(-d * d) * active;
      const bend = (pointer.y - 0.5) * H * 0.16 * local + (pointer.x - 0.5) * W * 0.035 * nx + Math.sin(t * 0.27 + r.phase) * H * 0.012;
      xs.push(x);
      mid.push(r.base * H + wave + bend);
      half.push(r.height * H * (0.5 + 0.18 * Math.sin(nx * 5.2 + t * r.speed * 0.8 + r.phase)));
    }
    const path = (scaleHalf) => {
      ctx.beginPath();
      ctx.moveTo(xs[0], mid[0] - half[0] * scaleHalf);
      for (let i = 1; i < xs.length; i++) ctx.lineTo(xs[i], mid[i] - half[i] * scaleHalf);
      for (let i = xs.length - 1; i >= 0; i--) ctx.lineTo(xs[i], mid[i] + half[i] * scaleHalf);
      ctx.closePath();
    };
    const top = H * (r.base - 0.34), bot = H * (r.base + 0.34);
    // Wide soft curtain
    const g = ctx.createLinearGradient(0, top, 0, bot);
    g.addColorStop(0, rgba(col, 0));
    g.addColorStop(0.45, rgba(col, 0.36));
    g.addColorStop(0.58, rgba(col, 0.3));
    g.addColorStop(1, rgba(col, 0));
    path(1);
    ctx.fillStyle = g;
    ctx.fill();
    // Bright inner streak
    const g2 = ctx.createLinearGradient(0, top, 0, bot);
    g2.addColorStop(0, rgba(col, 0));
    g2.addColorStop(0.5, rgba(mix(col, '#ffffff', 0.35), 0.32));
    g2.addColorStop(1, rgba(col, 0));
    path(0.32);
    ctx.fillStyle = g2;
    ctx.fill();
  }
  ctx.restore();

  // Mountain ridge
  const ridge = () => {
    ctx.beginPath();
    ctx.moveTo(0, H);
    ctx.lineTo(0, H * data.peaks[0].y);
    for (let i = 1; i < data.peaks.length; i++) {
      const x = data.peaks[i].x * W, y = data.peaks[i].y * H;
      const prevX = data.peaks[i - 1].x * W, prevY = data.peaks[i - 1].y * H;
      ctx.quadraticCurveTo((prevX + x) / 2, Math.min(prevY, y) - H * 0.02, x, y);
    }
    ctx.lineTo(W, H);
    ctx.closePath();
  };
  ridge();
  ctx.fillStyle = mix('#0c1527', pal.sage, 0.12);
  ctx.fill();
  // Darker foreground ridge
  ctx.save();
  ctx.translate(0, H * 0.045);
  ridge();
  ctx.fillStyle = '#080e1c';
  ctx.globalAlpha = 0.85;
  ctx.fill();
  ctx.restore();
  // Pine silhouettes
  ctx.fillStyle = '#070c18';
  for (const tr of data.trees) {
    const x = tr.x * W, h = tr.h * H * tr.s + H * 0.035, base = H + 2;
    ctx.beginPath();
    ctx.moveTo(x, base - h);
    ctx.lineTo(x + h * 0.34, base);
    ctx.lineTo(x - h * 0.34, base);
    ctx.closePath();
    ctx.fill();
  }

  // Shooting stars + click sparks
  updateShooting(data, t, dt, W, H);
  drawShooting(ctx, data, mix(pal.gold, '#fff0c8', 0.4));
  updateSparks(data, dt, 18);
  drawSparks(ctx, data.sparks);
}

/* ============================================================
   SCENE 3 — STAR MAP (constellation)
   ============================================================ */
const SPROUT_POINTS = [[0.5, 0.66], [0.5, 0.54], [0.5, 0.43], [0.5, 0.24], [0.36, 0.37], [0.22, 0.42], [0.64, 0.32], [0.8, 0.36]];
const SPROUT_SEGMENTS = [[0, 1], [1, 2], [2, 4], [4, 5], [6, 7], [2, 6], [2, 3]];
const LIGHT_ORDER = [0, 1, 2, 4, 5, 6, 7, 3];

function buildConstellation(rng) {
  const stars = Array.from({ length: 110 }, () => ({
    x: rng(), y: rng() * 0.86, r: 0.4 + rng() * 1.3, phase: rng() * TAU, speed: 0.5 + rng() * 1.7,
    depth: 0.25 + rng() * 0.75, bright: rng() < 0.12
  }));
  return { stars, extras: new Set(), flares: [], sparks: [], shooting: [], nextShoot: 3.4 };
}
function constellationPoints(W, H, pointer, focal) {
  const ox = pointer.inside ? (pointer.x - 0.5) * -10 : 0;
  const oy = pointer.inside ? (pointer.y - 0.5) * -6 : 0;
  if (!focal) return SPROUT_POINTS.map(([nx, ny]) => ({ x: nx * W + ox, y: ny * H + oy }));
  const cx = focal.fx * W, cy = focal.fy * H;
  const scale = Math.min((focal.rx * W) / 0.31, (focal.ry * H) / 0.23);
  return SPROUT_POINTS.map(([nx, ny]) => ({ x: cx + (nx - 0.51) * scale + ox, y: cy + (ny - 0.45) * scale + oy }));
}
function drawConstellation(ctx, t, dt, W, H, pal, pointer, data, progress, done, focal) {
  // Night sky
  const sky = ctx.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, mix('#070c1c', pal.bg, 0.06));
  sky.addColorStop(0.6, mix('#111d3a', pal.blue, 0.26));
  sky.addColorStop(1, mix('#2b3154', pal.lavender, 0.28));
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);

  // Nebula glow
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  glow(ctx, W * 0.72 + Math.sin(t * 0.12) * W * 0.03, H * 0.28, W * 0.42, pal.blue, 0.22);
  glow(ctx, W * 0.22 + Math.cos(t * 0.1) * W * 0.03, H * 0.42, W * 0.38, pal.lavender, 0.16);
  glow(ctx, W * 0.5, H * 0.92, W * 0.6, pal.accent, 0.12);
  ctx.restore();

  // Background stars with depth parallax
  const par = pointer.inside ? 1 : 0.35;
  for (const s of data.stars) {
    const ox = (pointer.x - 0.5) * -24 * s.depth * par;
    const oy = (pointer.y - 0.5) * -14 * s.depth * par;
    const x = s.x * W + ox, y = s.y * H + oy;
    const a = (0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * s.speed + s.phase))) * (0.5 + 0.5 * s.depth);
    if (s.bright) {
      sparkle(ctx, x, y, 2.4 + s.r, rgba('#fff5e0', a));
    } else {
      ctx.fillStyle = rgba(mix('#ffffff', pal.blue, 0.3), a);
      ctx.beginPath();
      ctx.arc(x, y, s.r * 0.85, 0, TAU);
      ctx.fill();
    }
  }

  // Which stars are lit by today's rhythm + taps
  const lit = new Set();
  const baseCount = data.baseCount != null ? data.baseCount : (done > 0 ? Math.max(1, clamp(Math.round((progress / 100) * 8), 0, 8)) : 0);
  for (let i = 0; i < baseCount; i++) lit.add(LIGHT_ORDER[i]);
  for (const i of data.extras) lit.add(i);
  const pts = constellationPoints(W, H, pointer, focal);

  // Lines between stars
  for (const [a, b] of SPROUT_SEGMENTS) {
    const pa = pts[a], pb = pts[b];
    const both = lit.has(a) && lit.has(b);
    const any = lit.has(a) || lit.has(b);
    ctx.save();
    ctx.lineCap = 'round';
    if (both) {
      ctx.lineWidth = 2.2;
      ctx.strokeStyle = rgba(mix(pal.gold, '#fff1c9', 0.4), 0.9);
      ctx.shadowColor = rgba(pal.gold, 0.9);
      ctx.shadowBlur = 12;
    } else {
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 6]);
      ctx.strokeStyle = rgba(mix(pal.surface, pal.blue, 0.35), any ? 0.36 : 0.2);
    }
    ctx.beginPath();
    ctx.moveTo(pa.x, pa.y);
    ctx.lineTo(pb.x, pb.y);
    ctx.stroke();
    ctx.restore();
  }

  // Hovered star
  let hover = -1;
  if (pointer.inside) {
    const hx = pointer.x * W, hy = pointer.y * H;
    let best = 38;
    for (let i = 0; i < pts.length; i++) {
      const d = Math.hypot(pts[i].x - hx, pts[i].y - hy);
      if (d < best) { best = d; hover = i; }
    }
  }

  // Anchor stars
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    const isLit = lit.has(i);
    const isHover = i === hover;
    const tw = 0.5 + 0.5 * Math.sin(t * 1.8 + i * 1.3);
    if (isLit) {
      glow(ctx, p.x, p.y, (isHover ? 34 : 24) + tw * 4, pal.gold, 0.42 + tw * 0.08);
      glow(ctx, p.x, p.y, 10, '#fff3d0', 0.7);
      sparkle(ctx, p.x, p.y, (isHover ? 9 : 6.5) + tw * 1.6, '#fff6df', 0.95);
      ctx.fillStyle = '#fffaf0';
      ctx.beginPath();
      ctx.arc(p.x, p.y, isHover ? 3.4 : 2.6, 0, TAU);
      ctx.fill();
    } else {
      ctx.fillStyle = rgba(mix(pal.surface, pal.blue, 0.25), isHover ? 0.92 : 0.58);
      ctx.beginPath();
      ctx.arc(p.x, p.y, isHover ? 3.8 : 2.2, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = rgba(pal.surface, isHover ? 0.55 : 0.28);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(p.x, p.y, isHover ? 8 : 5.2, 0, TAU);
      ctx.stroke();
    }
  }

  // Click flares
  if (dt > 0) { for (const f of data.flares) f.age += dt; data.flares = data.flares.filter((f) => f.age < 1.1); }
  for (const f of data.flares) {
    const k = clamp(f.age / 1.1, 0, 1);
    ctx.save();
    ctx.globalAlpha = (1 - k) * 0.8;
    ctx.strokeStyle = rgba('#fff1cc', 0.8);
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(f.x, f.y, 8 + k * 46, 0, TAU);
    ctx.stroke();
    ctx.restore();
    glow(ctx, f.x, f.y, 30 * (1 - k * 0.4), '#fff1cc', (1 - k) * 0.45);
  }

  // Horizon hills
  const horizon = () => {
    ctx.beginPath();
    ctx.moveTo(0, H);
    for (let x = 0; x <= W + 12; x += 16) {
      const nx = x / W;
      const y = H * 0.8 + Math.sin(nx * 2.3 + 0.5) * H * 0.035 + Math.sin(nx * 5 + 1.2) * H * 0.012;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(W, H);
    ctx.closePath();
  };
  ctx.save();
  horizon();
  ctx.fillStyle = mix('#0d1830', pal.sage, 0.14);
  ctx.fill();
  ctx.translate(0, H * 0.035);
  horizon();
  ctx.fillStyle = '#080f1e';
  ctx.globalAlpha = 0.9;
  ctx.fill();
  ctx.restore();

  // Shooting stars + sparks
  updateShooting(data, t, dt, W, H);
  drawShooting(ctx, data, mix(pal.gold, '#fff0c8', 0.4));
  updateSparks(data, dt, 14);
  drawSparks(ctx, data.sparks);
}

/* ============================================================
   SCENE 4 — DAILY ORBIT
   ============================================================ */
const ORBIT_FRACTIONS = [0.24, 0.38, 0.52, 0.66, 0.8, 0.94];
const ORBIT_PHASES = [0.4, 2.4, 4.3, 1.3, 3.4, 5.3];
const ORBIT_SPEEDS = [0.52, -0.4, 0.33, -0.27, 0.21, -0.17];
function orbitFrame(W, H, focal) {
  if (focal) {
    const rx = focal.rx * W, ry = focal.ry * H;
    const baseR = Math.max(20, Math.min(rx * 0.96, ry / 0.86) * 0.98);
    return { cx: focal.fx * W, cy: focal.fy * H, baseR };
  }
  const baseR = Math.min(W * 0.43, H * 0.92);
  return { cx: W * 0.5, cy: H * 0.47, baseR };
}
function orbitColors(pal) {
  return [pal.blue, pal.sage, pal.gold, pal.accent, pal.lavender, mix(pal.sage, pal.blue, 0.55)];
}
function buildOrbit(rng, ratios) {
  const dust = Array.from({ length: 64 }, () => ({ x: rng(), y: rng(), r: 0.4 + rng() * 1.3, phase: rng() * TAU, speed: 0.4 + rng() * 1.2, depth: 0.4 + rng() * 0.6 }));
  const parts = Array.isArray(ratios) && ratios.length ? ORBIT_FRACTIONS.map((_, i) => clamp(Number(ratios[i]) || 0, 0, 1)) : ORBIT_FRACTIONS.map(() => 0.5);
  return { dust, boost: 0, ratios: parts, sparks: [], shooting: [], nextShoot: 4.5 };
}
function drawOrbit(ctx, t, dt, W, H, pal, pointer, data, focal) {
  const { cx, cy, baseR } = orbitFrame(W, H, focal);
  // Background
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  if (pal.dark) {
    bg.addColorStop(0, mix(pal.bg, '#0d1022', 0.45));
    bg.addColorStop(1, mix(pal.bg, pal.accent, 0.08));
  } else {
    bg.addColorStop(0, mix(pal.bg, pal.blue, 0.1));
    bg.addColorStop(1, mix(pal.bg, pal.gold, 0.12));
  }
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  glow(ctx, cx, cy, baseR * 1.55, mix(pal.accent, pal.surface, pal.dark ? 0.15 : 0.55), pal.dark ? 0.34 : 0.42);
  ctx.restore();

  // Dust
  for (const s of data.dust) {
    const x = s.x * W + (pointer.x - 0.5) * -14 * s.depth + Math.sin(t * 0.08 * s.speed + s.phase) * 5;
    const y = s.y * H + (pointer.y - 0.5) * -8 * s.depth + Math.cos(t * 0.06 * s.speed + s.phase) * 4;
    const a = (0.25 + 0.6 * (0.5 + 0.5 * Math.sin(t * s.speed + s.phase))) * (pal.dark ? 0.55 : 0.5);
    ctx.fillStyle = rgba(mix(pal.ink, pal.surface, pal.dark ? 0.7 : 0.2), a);
    ctx.beginPath();
    ctx.arc(x, y, s.r, 0, TAU);
    ctx.fill();
  }

  const active = pointer.inside ? 1 : 0.35;
  const tilt = -0.2 + (pointer.x - 0.5) * 0.24 * active;
  const minor = clamp(0.36 + (pointer.y - 0.5) * -0.22 * active, 0.2, 0.52);
  const colors = orbitColors(pal);
  const spin = 1 + (data.boost || 0) * 2.6;
  const ca = Math.cos(tilt), sa = Math.sin(tilt);

  // Orbits and progress arcs
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(tilt);
  for (let i = 0; i < ORBIT_FRACTIONS.length; i++) {
    const R = baseR * ORBIT_FRACTIONS[i];
    ctx.beginPath();
    ctx.ellipse(0, 0, R, R * minor, 0, 0, TAU);
    ctx.strokeStyle = rgba(mix(pal.ink, pal.surface, 0.25), pal.dark ? 0.2 : 0.15);
    ctx.lineWidth = 1;
    ctx.stroke();
    const ratio = data.ratios[i] || 0;
    if (ratio > 0.008) {
      ctx.beginPath();
      ctx.ellipse(0, 0, R, R * minor, 0, -Math.PI / 2, -Math.PI / 2 + TAU * ratio);
      ctx.strokeStyle = rgba(colors[i], 0.62);
      ctx.lineWidth = 2.1;
      ctx.lineCap = 'round';
      ctx.stroke();
    }
  }
  ctx.restore();

  // Planet positions
  const bodies = [];
  for (let i = 0; i < ORBIT_FRACTIONS.length; i++) {
    const R = baseR * ORBIT_FRACTIONS[i];
    const a = ORBIT_PHASES[i] + t * ORBIT_SPEEDS[i] * spin;
    const ex = Math.cos(a) * R, ey = Math.sin(a) * R * minor;
    bodies.push({
      x: cx + ex * ca - ey * sa, y: cy + ex * sa + ey * ca,
      depth: (Math.sin(a) + 1) / 2, ratio: data.ratios[i] || 0, color: colors[i], i
    });
  }
  bodies.sort((a, b) => a.depth - b.depth);
  for (const b of bodies) {
    const size = 2.6 + b.ratio * 3.2 + b.depth * 1.4;
    const alpha = 0.5 + 0.5 * b.depth;
    glow(ctx, b.x, b.y, size * 3.6, b.color, 0.25 + 0.25 * b.ratio);
    ctx.fillStyle = rgba(mix(b.color, '#ffffff', 0.22), alpha);
    ctx.beginPath();
    ctx.arc(b.x, b.y, size, 0, TAU);
    ctx.fill();
    ctx.fillStyle = rgba('#ffffff', 0.55 * alpha);
    ctx.beginPath();
    ctx.arc(b.x - size * 0.3, b.y - size * 0.32, size * 0.34, 0, TAU);
    ctx.fill();
    if (b.ratio > 0.01) {
      ctx.save();
      ctx.strokeStyle = rgba(b.color, 0.75 * alpha);
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(b.x, b.y, size + 2.4, 0, TAU * b.ratio);
      ctx.stroke();
      ctx.restore();
    }
  }

  // Sun
  const pulse = 1 + Math.sin(t * 2.1) * 0.035;
  const sunR = baseR * 0.115 * pulse;
  glow(ctx, cx, cy, baseR * (0.34 + (data.boost || 0) * 0.22), mix(pal.gold, pal.accent, 0.35), 0.5);
  glow(ctx, cx, cy, sunR * 2.5, mix(pal.gold, '#fff2cc', 0.45), 0.85);
  const sunFill = ctx.createRadialGradient(cx - sunR * 0.3, cy - sunR * 0.32, sunR * 0.1, cx, cy, sunR);
  sunFill.addColorStop(0, '#fff8e4');
  sunFill.addColorStop(0.55, mix(pal.gold, '#ffe6a8', 0.35));
  sunFill.addColorStop(1, mix(pal.accent, pal.gold, 0.35));
  ctx.fillStyle = sunFill;
  ctx.beginPath();
  ctx.arc(cx, cy, sunR, 0, TAU);
  ctx.fill();
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(t * 0.09);
  ctx.strokeStyle = rgba(mix(pal.gold, pal.accent, 0.2), 0.46);
  ctx.lineWidth = Math.max(1, baseR * 0.007);
  ctx.lineCap = 'round';
  for (let i = 0; i < 12; i++) {
    ctx.rotate(TAU / 12);
    ctx.beginPath();
    ctx.moveTo(sunR * 1.35, 0);
    ctx.lineTo(sunR * 1.55 + (i % 2 ? 0 : sunR * 0.18), 0);
    ctx.stroke();
  }
  ctx.restore();

  // Boost ring while spinning
  if ((data.boost || 0) > 0.02) {
    const k = 1 - data.boost;
    ctx.save();
    ctx.globalAlpha = data.boost * 0.55;
    ctx.strokeStyle = mix(pal.gold, '#ffffff', 0.35);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, sunR * 1.4 + k * baseR * 0.95, 0, TAU);
    ctx.stroke();
    ctx.restore();
  }

  // Shooting stars + sparks
  updateShooting(data, t, dt, W, H);
  drawShooting(ctx, data, mix(pal.gold, pal.blue, 0.25));
  updateSparks(data, dt, 20);
  drawSparks(ctx, data.sparks);
}

/* ============================================================
   SCENE CLICKS
   ============================================================ */
function randomSpark(x, y, opts = {}) {
  const ang = opts.angle != null ? opts.angle + (Math.random() - 0.5) * (opts.spread ?? TAU) : Math.random() * TAU;
  const speed = (opts.min ?? 18) + Math.random() * ((opts.max ?? 60) - (opts.min ?? 18));
  const life = (opts.life ?? 0.9) + Math.random() * 0.5;
  return {
    x, y, vx: Math.cos(ang) * speed, vy: Math.sin(ang) * speed - (opts.lift ?? 18),
    life, max: life, size: (opts.size ?? 2.4) + Math.random() * 2.2,
    color: opts.colors ? opts.colors[Math.floor(Math.random() * opts.colors.length)] : '#fff1cc',
    kind: opts.kind || 'dot', rot: Math.random() * TAU, spin: Math.random() < 0.5 ? -1 : 1
  };
}
function sceneClick(id, x, y, W, H, pal, data, t, pointer, focal, host, still = false) {
  // With reduced motion there are no fading particles: only the star map keeps
  // a lasting change (lighting a star), so skip transient effects.
  if (still && id !== 'constellation') return;
  if (id === 'meadow') {
    const colors = [pal.accent, mix(pal.gold, '#ffe6a8', 0.25), pal.rose, mix(pal.surface, '#ffffff', 0.3), pal.blue, pal.lavender];
    for (let i = 0; i < 12; i++) data.sparks.push(randomSpark(x, y, { colors, kind: i % 3 === 0 ? 'star' : 'petal', min: 24, max: 86, lift: 34, life: 1.1, size: 2.6 }));
    if (data.sparks.length > 80) data.sparks.splice(0, data.sparks.length - 80);
  } else if (id === 'aurora') {
    data.shooting.push({ x, y, vx: 250 + Math.random() * 60, vy: 130 + Math.random() * 40, life: 1.1, max: 1.1 });
    data.nextShoot = Math.max(data.nextShoot || 0, t + 3);
    const colors = ['#fff2cc', mix(pal.gold, '#ffffff', 0.3), mix(pal.accent, '#ff9ad5', 0.35), mix(pal.blue, '#a6e4ff', 0.4)];
    for (let i = 0; i < 10; i++) data.sparks.push(randomSpark(x, y, { colors, kind: i % 3 === 0 ? 'star' : 'dot', min: 20, max: 78, lift: 10, life: 0.9 }));
    if (data.sparks.length > 80) data.sparks.splice(0, data.sparks.length - 80);
  } else if (id === 'constellation') {
    const pts = constellationPoints(W, H, pointer || { inside: true, x: x / Math.max(1, W), y: y / Math.max(1, H) }, focal);
    let nearest = -1, best = 40;
    for (let i = 0; i < pts.length; i++) {
      const d = Math.hypot(pts[i].x - x, pts[i].y - y);
      if (d < best) { best = d; nearest = i; }
    }
    let fx = x, fy = y;
    if (nearest >= 0) {
      data.extras.add(nearest);
      fx = pts[nearest].x; fy = pts[nearest].y;
      const litCount = new Set([...LIGHT_ORDER.slice(0, data.baseCount || 0), ...data.extras]).size;
      const hint = host?.querySelector('[data-hero-hint] span');
      if (hint) hint.textContent = `Tap a star to light it · ${litCount} of 8 stars shining`;
    }
    if (still) return;
    data.flares.push({ x: fx, y: fy, age: 0 });
    const colors = ['#fff2cc', mix(pal.gold, '#ffffff', 0.3), '#ffffff'];
    for (let i = 0; i < 10; i++) data.sparks.push(randomSpark(fx, fy, { colors, kind: i % 2 ? 'star' : 'dot', min: 18, max: 60, lift: 6, life: 0.9, size: 2.1 }));
    if (data.sparks.length > 80) data.sparks.splice(0, data.sparks.length - 80);
  } else if (id === 'orbit') {
    data.boost = 1;
    const { cx, cy, baseR } = orbitFrame(W, H, focal);
    const colors = orbitColors(pal).concat([mix(pal.gold, '#fff2cc', 0.4)]);
    for (let i = 0; i < 16; i++) {
      data.sparks.push(randomSpark(cx, cy, { colors, kind: i % 4 === 0 ? 'star' : 'dot', min: baseR * 0.45, max: baseR * 1.25, lift: 0, life: 0.8, size: 2.2 }));
    }
    if (data.sparks.length > 80) data.sparks.splice(0, data.sparks.length - 80);
  }
}

/* ============================================================
   MOUNT / UNMOUNT
   ============================================================ */
function buildScene(id, rng, ratios) {
  if (id === 'aurora') return buildAurora(rng);
  if (id === 'constellation') return buildConstellation(rng);
  if (id === 'orbit') return buildOrbit(rng, ratios);
  return buildMeadow(rng);
}

export function mountHeroArt() {
  if (activeCleanup) { try { activeCleanup(); } catch { /* ignore */ } activeCleanup = null; }
  const host = document.querySelector('[data-hero-art]');
  if (!host) return;
  const canvas = host.querySelector('canvas[data-hero-canvas]');
  if (!canvas || typeof canvas.getContext !== 'function') return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const id = host.dataset.heroArt || 'meadow';
  if (!HERO_ART_OPTIONS.some((o) => o.id === id)) return;

  const progress = clamp(Number(host.dataset.heroProgress) || 0, 0, 100);
  const done = Math.max(0, Number(host.dataset.heroDone) || 0);
  const ratios = String(host.dataset.heroParts || '').split(',').map((v) => Number(v)).filter((v) => Number.isFinite(v));
  const reduceQuery = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  let reduce = !!(reduceQuery && reduceQuery.matches);
  const pal = readPalette();
  const pointer = { x: 0.5, y: 0.5, tx: 0.5, ty: 0.5, inside: false };
  const pulses = [];
  let W = 0, H = 0, dpr = 1, focal = null, data = null, raf = 0, last = 0, t = 0, destroyed = false;

  function prepare() {
    const oldSparks = data?.sparks || [];
    const oldExtras = data?.extras;
    const seed = id === 'aurora' ? 23 : id === 'constellation' ? 37 : id === 'orbit' ? 53 : 11;
    data = buildScene(id, seeded(seed), ratios);
    if (oldSparks.length) data.sparks = oldSparks;
    if (oldExtras && data.extras instanceof Set) data.extras = oldExtras;
    data.baseCount = Math.max(done > 0 ? 1 : 0, clamp(Math.round((progress / 100) * 8), 0, 8));
  }
  function measure() {
    const rect = host.getBoundingClientRect();
    const nw = Math.max(1, Math.round(rect.width)), nh = Math.max(1, Math.round(rect.height));
    dpr = Math.min(2, window.devicePixelRatio || 1);
    if (nw === W && nh === H && canvas.width === Math.round(nw * dpr) && canvas.height === Math.round(nh * dpr)) return false;
    W = nw; H = nh;
    focal = computeFocal(host, W, H);
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return true;
  }
  function render(dt) {
    if (!data || W < 2 || H < 2) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    if (id === 'aurora') drawAurora(ctx, t, dt, W, H, pal, pointer, data);
    else if (id === 'constellation') drawConstellation(ctx, t, dt, W, H, pal, pointer, data, progress, done, focal);
    else if (id === 'orbit') drawOrbit(ctx, t, dt, W, H, pal, pointer, data, focal);
    else drawMeadow(ctx, t, dt, W, H, pal, pointer, data, progress);
    drawPulses(ctx, t, pulses, id === 'meadow' ? mix(pal.gold, '#fff4d6', 0.35) : id === 'orbit' ? mix(pal.accent, pal.gold, 0.35) : '#fff1cf');
  }
  function frame(ts) {
    if (destroyed || reduce) return;
    raf = requestAnimationFrame(frame);
    if (document.hidden) { last = 0; return; }
    const dt = last ? Math.min(0.05, (ts - last) / 1000) : 0.016;
    last = ts;
    t += dt;
    pointer.x += (pointer.tx - pointer.x) * Math.min(1, dt * 6);
    pointer.y += (pointer.ty - pointer.y) * Math.min(1, dt * 6);
    if (data.boost) data.boost = Math.max(0, data.boost - dt * 0.85);
    for (let i = pulses.length - 1; i >= 0; i--) if (t - pulses[i].born > 1.35) pulses.splice(i, 1);
    render(dt);
  }
  function redrawStill() {
    if (!reduce) return;
    render(0);
  }
  function localPoint(e) {
    const r = canvas.getBoundingClientRect();
    return { x: clamp((e.clientX - r.left) / Math.max(1, r.width), 0, 1) * W, y: clamp((e.clientY - r.top) / Math.max(1, r.height), 0, 1) * H };
  }
  function onMove(e) {
    if (e.target && e.target.closest && e.target.closest('button, a')) return;
    const p = localPoint(e);
    pointer.tx = clamp(p.x / Math.max(1, W), 0, 1);
    pointer.ty = clamp(p.y / Math.max(1, H), 0, 1);
    pointer.inside = true;
  }
  function onLeave() { pointer.inside = false; if (reduce) { pointer.x = pointer.tx; pointer.y = pointer.ty; redrawStill(); } }
  function onDown(e) {
    if (e.button != null && e.button !== 0) return;
    if (e.target && e.target.closest && e.target.closest('button, a')) return;
    const p = localPoint(e);
    pointer.tx = p.x / Math.max(1, W);
    pointer.ty = p.y / Math.max(1, H);
    if (reduce) { pointer.x = pointer.tx; pointer.y = pointer.ty; }
    if (!data) return;
    if (!reduce) {
      pulses.push({ x: p.x, y: p.y, born: t });
      if (pulses.length > 6) pulses.shift();
    }
    const clickPointer = { inside: true, x: p.x / Math.max(1, W), y: p.y / Math.max(1, H) };
    sceneClick(id, p.x, p.y, W, H, pal, data, t, clickPointer, focal, host, reduce);
    if (reduce) redrawStill();
  }
  function onVisibility() { last = 0; }

  measure();
  prepare();
  if (reduce) { t = 2.4; render(0); } else { raf = requestAnimationFrame(frame); }

  host.addEventListener('pointermove', onMove, { passive: true });
  host.addEventListener('pointerleave', onLeave, { passive: true });
  host.addEventListener('pointerdown', onDown, { passive: true });
  document.addEventListener('visibilitychange', onVisibility);
  const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => {
    if (destroyed) return;
    if (measure()) { prepare(); if (reduce) { render(0); } }
  }) : null;
  if (ro) ro.observe(host);
  const onReduceChange = (ev) => {
    reduce = !!ev.matches;
    if (reduce) {
      cancelAnimationFrame(raf); raf = 0;
      // Drop any particles in flight so the still frame stays clean.
      if (data) {
        if (Array.isArray(data.sparks)) data.sparks.length = 0;
        if (Array.isArray(data.shooting)) data.shooting.length = 0;
        if (Array.isArray(data.flares)) data.flares.length = 0;
        data.boost = 0;
      }
      pulses.length = 0;
      render(0);
    }
    else if (!raf && !destroyed) { last = 0; raf = requestAnimationFrame(frame); }
  };
  if (reduceQuery) {
    if (reduceQuery.addEventListener) reduceQuery.addEventListener('change', onReduceChange);
    else if (reduceQuery.addListener) reduceQuery.addListener(onReduceChange);
  }

  activeCleanup = () => {
    destroyed = true;
    cancelAnimationFrame(raf);
    host.removeEventListener('pointermove', onMove);
    host.removeEventListener('pointerleave', onLeave);
    host.removeEventListener('pointerdown', onDown);
    document.removeEventListener('visibilitychange', onVisibility);
    if (ro) ro.disconnect();
    if (reduceQuery) {
      if (reduceQuery.removeEventListener) reduceQuery.removeEventListener('change', onReduceChange);
      else if (reduceQuery.removeListener) reduceQuery.removeListener(onReduceChange);
    }
  };
}

/* ============================================================
   SETTINGS PREVIEW THUMBNAILS (inline SVG, no scripts)
   ============================================================ */
export function heroArtPreviewSvg(id) {
  if (id === 'aurora') {
    return `<svg class="hero-art-thumb-svg" viewBox="0 0 200 120" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
      <rect width="200" height="120" fill="#0b1430"/>
      <circle cx="24" cy="20" r="1.1" fill="#fff6e0"/><circle cx="58" cy="12" r="0.9" fill="#fff6e0"/><circle cx="132" cy="16" r="1.2" fill="#fff6e0"/><circle cx="172" cy="28" r="0.9" fill="#fff6e0"/><circle cx="96" cy="28" r="0.8" fill="#fff6e0"/><circle cx="188" cy="54" r="0.8" fill="#fff6e0"/>
      <path d="M-10 48C30 20 55 64 95 40 125 22 155 58 210 30V78C170 94 130 66 96 84 58 100 24 72-10 88Z" fill="#6fe3a4" opacity=".38"/>
      <path d="M-10 64C28 42 62 80 100 56 138 36 168 76 210 54V92C168 102 132 82 94 98 54 106 22 88-10 98Z" fill="#ff8fd0" opacity=".28"/>
      <path d="M-10 76C36 60 70 88 108 72 144 58 172 88 210 70V98H-10Z" fill="#7cd2ff" opacity=".26"/>
      <path d="M0 120V96L24 82 44 96 68 84 92 100 118 86 142 102 168 88 200 100V120Z" fill="#0a1122"/>
      <path d="M0 120V104L22 94 46 106 74 96 104 108 134 98 166 108 200 98V120Z" fill="#070d1b"/>
    </svg>`;
  }
  if (id === 'constellation') {
    return `<svg class="hero-art-thumb-svg" viewBox="0 0 200 120" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
      <rect width="200" height="120" fill="#0d1530"/>
      <circle cx="30" cy="24" r="1" fill="#fff6e0"/><circle cx="62" cy="14" r="0.8" fill="#fff6e0"/><circle cx="150" cy="18" r="1" fill="#fff6e0"/><circle cx="176" cy="46" r="0.8" fill="#fff6e0"/><circle cx="120" cy="24" r="0.8" fill="#fff6e0"/><circle cx="44" cy="52" r="0.8" fill="#fff6e0"/>
      <polyline points="100,78 100,64 100,50 100,28 72,44 42,50" fill="none" stroke="#f4d28e" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" opacity=".9"/>
      <polyline points="100,50 130,38 162,44" fill="none" stroke="#f4d28e" stroke-width="1.4" stroke-linecap="round" stroke-dasharray="3 4" opacity=".45"/>
      <circle cx="100" cy="78" r="2.2" fill="#fff8e8"/><circle cx="100" cy="64" r="2.2" fill="#fff8e8"/>
      <circle cx="100" cy="50" r="5.5" fill="#f4d28e" opacity=".28"/><circle cx="100" cy="50" r="2.6" fill="#fff8e8"/>
      <circle cx="72" cy="44" r="2" fill="#fff8e8"/><circle cx="42" cy="50" r="2" fill="#fff8e8"/>
      <circle cx="130" cy="38" r="1.8" fill="#d9d3f2"/><circle cx="162" cy="44" r="1.8" fill="#d9d3f2"/><circle cx="100" cy="28" r="1.8" fill="#d9d3f2"/>
      <path d="M0 120V102C40 94 70 104 104 98 140 92 170 102 200 96V120Z" fill="#080f1e"/>
    </svg>`;
  }
  if (id === 'orbit') {
    return `<svg class="hero-art-thumb-svg" viewBox="0 0 200 120" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
      <rect width="200" height="120" fill="#f6ecdf"/>
      <circle cx="100" cy="58" r="62" fill="#e9b77a" opacity=".28"/>
      <g transform="rotate(-11 100 58)" fill="none">
        <ellipse cx="100" cy="58" rx="22" ry="8" stroke="#a8907a" stroke-opacity=".35"/>
        <ellipse cx="100" cy="58" rx="36" ry="13" stroke="#6c86a3" stroke-opacity=".6" stroke-width="2"/>
        <ellipse cx="100" cy="58" rx="50" ry="18" stroke="#71875f" stroke-opacity=".55" stroke-width="2"/>
        <ellipse cx="100" cy="58" rx="64" ry="23" stroke="#bd8c45" stroke-opacity=".55" stroke-width="2"/>
        <ellipse cx="100" cy="58" rx="78" ry="28" stroke="#b6603b" stroke-opacity=".45" stroke-width="2"/>
      </g>
      <circle cx="100" cy="58" r="16" fill="#e8ad66" opacity=".45"/>
      <circle cx="100" cy="58" r="7.5" fill="#f3c681"/><circle cx="97.6" cy="55.6" r="2.4" fill="#fff5df" opacity=".8"/>
      <circle cx="132" cy="42" r="3.4" fill="#6c86a3"/><circle cx="64" cy="74" r="3.8" fill="#71875f"/>
      <circle cx="152" cy="74" r="3.6" fill="#bd8c45"/><circle cx="52" cy="38" r="3" fill="#b6603b"/>
      <circle cx="168" cy="44" r="2.6" fill="#8c76a3"/><circle cx="30" cy="52" r="2.4" fill="#6f9585"/>
      <circle cx="166" cy="24" r="1.2" fill="#6c86a3" opacity=".5"/><circle cx="38" cy="22" r="1.1" fill="#bd8c45" opacity=".55"/><circle cx="140" cy="96" r="1.1" fill="#8c76a3" opacity=".5"/>
    </svg>`;
  }
  return `<svg class="hero-art-thumb-svg" viewBox="0 0 200 120" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
    <rect width="200" height="120" fill="#c9d9e6"/>
    <rect y="52" width="200" height="68" fill="#f4dcb8"/>
    <circle cx="148" cy="38" r="24" fill="#f6d79a" opacity=".45"/>
    <circle cx="148" cy="38" r="12" fill="#f3c57e"/>
    <path d="M0 120V82C36 68 66 82 102 76 138 70 170 82 200 74V120Z" fill="#93a887"/>
    <path d="M0 120V96C40 86 82 98 118 92 150 86 176 94 200 90V120Z" fill="#637f5d"/>
    <g stroke="#3f5a3f" stroke-width="1.6" stroke-linecap="round" fill="none">
      <path d="M28 104q4-14 10-22"/><path d="M48 108q2-16 12-26"/><path d="M82 106q-2-12 6-20"/><path d="M118 108q3-14 10-22"/><path d="M146 106q0-12 8-18"/><path d="M172 106q-3-12 4-20"/>
    </g>
    <g fill="#fff7ea"><circle cx="40" cy="82" r="3.4"/><circle cx="44" cy="79" r="3"/><circle cx="37" cy="79" r="3"/></g><circle cx="40" cy="81" r="2" fill="#e2b25d"/>
    <g fill="#c8704a"><circle cx="126" cy="86" r="3.6"/><circle cx="130" cy="83" r="3"/><circle cx="123" cy="83" r="3"/></g><circle cx="126" cy="85" r="2" fill="#f6dca0"/>
    <g fill="#d7a0c0"><circle cx="160" cy="88" r="3"/><circle cx="163" cy="85.5" r="2.6"/><circle cx="157.5" cy="85.5" r="2.6"/></g><circle cx="160" cy="87" r="1.8" fill="#f6dca0"/>
    <g fill="#fff7ea" opacity=".8"><circle cx="96" cy="88" r="2.4"/><circle cx="99" cy="86" r="2.2"/><circle cx="93.5" cy="86" r="2.2"/></g>
  </svg>`;
}
