// Tiny WebAudio sound effects for the biology course. No assets, no dependencies.
import { B } from './runtime.js';

let ctx = null;

function audio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume().catch(() => {}); return ctx; }
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  } catch (e) { ctx = null; }
  return ctx;
}

function note(freq, start, dur, type = 'sine', gain = 0.07, endFreq = null) {
  const c = audio();
  if (!c) return;
  const t0 = c.currentTime + start;
  const osc = c.createOscillator();
  const g = c.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (endFreq) osc.frequency.exponentialRampToValueAtTime(endFreq, t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(gain, t0 + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g); g.connect(c.destination);
  osc.start(t0); osc.stop(t0 + dur + 0.03);
}

export function sfx(kind) {
  try {
    if (!B.s || B.s.sound === false) return;
    if (kind === 'tap') return note(520, 0, 0.05, 'sine', 0.035);
    if (kind === 'select') return note(700, 0, 0.06, 'sine', 0.04);
    if (kind === 'correct') { note(660, 0, 0.1, 'triangle', 0.065); note(990, 0.085, 0.16, 'triangle', 0.065); }
    if (kind === 'combo') { note(660, 0, 0.09, 'triangle', 0.06); note(880, 0.075, 0.1, 'triangle', 0.06); note(1320, 0.15, 0.18, 'triangle', 0.065); }
    if (kind === 'wrong') { note(220, 0, 0.2, 'sawtooth', 0.05, 150); note(160, 0.09, 0.22, 'sawtooth', 0.04, 110); }
    if (kind === 'heart') return note(180, 0, 0.16, 'square', 0.035, 120);
    if (kind === 'hint') { note(520, 0, 0.08, 'sine', 0.05); note(780, 0.07, 0.14, 'sine', 0.05); }
    if (kind === 'quest') { note(880, 0, 0.1, 'triangle', 0.06); note(1108.7, 0.09, 0.12, 'triangle', 0.06); note(1318.5, 0.18, 0.22, 'triangle', 0.065); }
    if (kind === 'up') return note(520, 0, 0.05, 'sine', 0.035);
    if (kind === 'complete') {
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => note(f, i * 0.11, 0.28, 'triangle', 0.07));
      note(1318.5, 0.48, 0.5, 'triangle', 0.06);
    }
    if (kind === 'checkpoint') {
      [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => note(f, i * 0.1, 0.26, 'triangle', 0.07));
      note(1046.5, 0.56, 0.55, 'triangle', 0.05); note(1318.5, 0.56, 0.55, 'sine', 0.045);
    }
    if (kind === 'fail') { note(330, 0, 0.2, 'triangle', 0.055, 260); note(247, 0.18, 0.3, 'triangle', 0.05, 180); }
  } catch (e) { /* sound is a bonus, never a blocker */ }
}

export function unlockAudio() { audio(); }
