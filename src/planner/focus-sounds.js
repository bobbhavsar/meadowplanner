// Meadow Planner — gentle ambient sounds for the focus room.
// Every sound is made in the browser with the Web Audio API: no audio files,
// no network, and nothing leaves the device. The chosen sound and volume are
// remembered on this device only (like the focus timer).

const PREFS_KEY = 'meadow_focus_sound_v1';

export const SOUNDSCAPES = [
  { id: 'rain', name: 'Soft rain', icon: 'droplet', hint: 'Steady, quiet rain on a window.' },
  { id: 'ocean', name: 'Ocean waves', icon: 'wind', hint: 'Slow waves rolling in and out.' },
  { id: 'hum', name: 'Warm hum', icon: 'moon', hint: 'A low, cosy room tone.' }
];

let prefs = loadPrefs();
let ctx = null;
let graph = null;
let activeId = '';
let playing = false;

function loadPrefs() {
  const fallback = { id: 'rain', volume: 55 };
  try {
    const parsed = JSON.parse(localStorage.getItem(PREFS_KEY) || 'null');
    if (!parsed || typeof parsed !== 'object') return fallback;
    const id = SOUNDSCAPES.some((s) => s.id === parsed.id) ? parsed.id : fallback.id;
    const volume = Number.isFinite(Number(parsed.volume)) ? Math.max(0, Math.min(100, Math.round(Number(parsed.volume)))) : fallback.volume;
    return { id, volume };
  } catch {
    return fallback;
  }
}

function savePrefs() {
  try { localStorage.setItem(PREFS_KEY, JSON.stringify({ id: prefs.id, volume: prefs.volume })); } catch { /* ignore */ }
}

function audioSupported() {
  return typeof window !== 'undefined' && !!(window.AudioContext || window.webkitAudioContext);
}

/** Current sound state for the Study view and tests. */
export function getSoundState() {
  return {
    id: prefs.id,
    volume: prefs.volume,
    playing,
    activeId,
    supported: audioSupported()
  };
}

function masterGain(volume) {
  const v = Math.max(0, Math.min(100, Number(volume) || 0));
  if (v === 0) return 0;
  return 0.03 + (v / 100) * 0.57;
}

let noiseBuffer = null;
function getNoiseBuffer(ac) {
  if (noiseBuffer && noiseBuffer.sampleRate === ac.sampleRate) return noiseBuffer;
  const seconds = 5;
  const length = Math.floor(ac.sampleRate * seconds);
  const buffer = ac.createBuffer(1, length, ac.sampleRate);
  const data = buffer.getChannelData(0);
  // Soft pink-ish noise: a little warmer than pure white noise.
  let b0 = 0, b1 = 0, b2 = 0;
  for (let i = 0; i < length; i++) {
    const white = Math.random() * 2 - 1;
    b0 = 0.99765 * b0 + white * 0.0990460;
    b1 = 0.96300 * b1 + white * 0.2965164;
    b2 = 0.57000 * b2 + white * 1.0526913;
    data[i] = (b0 + b1 + b2 + white * 0.1848) * 0.22;
  }
  noiseBuffer = buffer;
  return buffer;
}

function teardownGraph() {
  if (!graph) return;
  const old = graph;
  graph = null;
  try {
    if (old.out && ctx) {
      const now = ctx.currentTime;
      old.out.gain.cancelScheduledValues(now);
      old.out.gain.setValueAtTime(old.out.gain.value || 0, now);
      old.out.gain.linearRampToValueAtTime(0, now + 0.18);
    }
    setTimeout(() => {
      try {
        if (old.src) { old.src.stop(); old.src.disconnect(); }
        for (const n of old.extra || []) {
          try { if (typeof n.stop === 'function') n.stop(); } catch { /* already stopped */ }
          try { n.disconnect(); } catch { /* ignore */ }
        }
        try { old.out.disconnect(); } catch { /* ignore */ }
      } catch { /* ignore */ }
    }, 210);
  } catch { /* ignore */ }
}

function buildGraph(id) {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) throw new Error('unsupported');
  if (!ctx) ctx = new AC();
  if (ctx.state === 'suspended') { try { ctx.resume(); } catch { /* ignore */ } }
  const src = ctx.createBufferSource();
  src.buffer = getNoiseBuffer(ctx);
  src.loop = true;
  const out = ctx.createGain();
  out.gain.value = 0;
  out.connect(ctx.destination);
  const extra = [];

  if (id === 'rain') {
    const highpass = ctx.createBiquadFilter();
    highpass.type = 'highpass';
    highpass.frequency.value = 420;
    const lowpass = ctx.createBiquadFilter();
    lowpass.type = 'lowpass';
    lowpass.frequency.value = 2400;
    lowpass.Q.value = 0.35;
    const air = ctx.createGain();
    air.gain.value = 0.85;
    // A slow, very light swell so the rain breathes.
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.06;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 0.05;
    lfo.connect(lfoGain);
    lfoGain.connect(air.gain);
    lfo.start();
    src.connect(highpass);
    highpass.connect(lowpass);
    lowpass.connect(air);
    air.connect(out);
    extra.push(highpass, lowpass, air, lfo, lfoGain);
  } else if (id === 'ocean') {
    const lowpass = ctx.createBiquadFilter();
    lowpass.type = 'lowpass';
    lowpass.frequency.value = 520;
    lowpass.Q.value = 0.5;
    const swell = ctx.createGain();
    swell.gain.value = 0.72;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.085;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 0.3;
    lfo.connect(lfoGain);
    lfoGain.connect(swell.gain);
    const tide = ctx.createOscillator();
    tide.frequency.value = 0.085;
    const tideGain = ctx.createGain();
    tideGain.gain.value = 180;
    tide.connect(tideGain);
    tideGain.connect(lowpass.frequency);
    lfo.start();
    tide.start();
    src.connect(lowpass);
    lowpass.connect(swell);
    swell.connect(out);
    extra.push(lowpass, swell, lfo, lfoGain, tide, tideGain);
  } else {
    const lowpass = ctx.createBiquadFilter();
    lowpass.type = 'lowpass';
    lowpass.frequency.value = 300;
    lowpass.Q.value = 0.4;
    const highpass = ctx.createBiquadFilter();
    highpass.type = 'highpass';
    highpass.frequency.value = 55;
    // Two quiet, warm tones make the hum feel like a cosy room.
    const warm = ctx.createGain();
    warm.gain.value = 0.035;
    const osc1 = ctx.createOscillator();
    osc1.type = 'sine';
    osc1.frequency.value = 92;
    const osc2 = ctx.createOscillator();
    osc2.type = 'sine';
    osc2.frequency.value = 138;
    osc1.connect(warm);
    osc2.connect(warm);
    osc1.start();
    osc2.start();
    src.connect(highpass);
    highpass.connect(lowpass);
    lowpass.connect(out);
    const body = ctx.createGain();
    body.gain.value = 0.16;
    warm.connect(body);
    body.connect(out);
    extra.push(lowpass, highpass, warm, body, osc1, osc2);
  }

  src.start();
  const now = ctx.currentTime;
  out.gain.cancelScheduledValues(now);
  out.gain.setValueAtTime(0, now);
  out.gain.linearRampToValueAtTime(masterGain(prefs.volume), now + 0.45);
  graph = { id, src, out, extra };
  return graph;
}

/** Play a soundscape, or stop it if it is already playing. */
export function toggleSoundscape(id) {
  const chosen = SOUNDSCAPES.some((s) => s.id === id) ? id : prefs.id;
  if (playing && activeId === chosen) return stopSoundscape();
  if (!audioSupported()) {
    return { ...getSoundState(), error: 'Ambient sounds are not available in this browser.' };
  }
  try {
    teardownGraph();
    playing = false;
    activeId = '';
    prefs.id = chosen;
    savePrefs();
    buildGraph(chosen);
    playing = true;
    activeId = chosen;
    return getSoundState();
  } catch (err) {
    playing = false;
    activeId = '';
    graph = null;
    return { ...getSoundState(), error: 'Could not start that sound. Try again.' };
  }
}

/** Stop any sound that is playing. */
export function stopSoundscape() {
  teardownGraph();
  playing = false;
  activeId = '';
  return getSoundState();
}

/** Change the volume (0–100) and remember it for next time. */
export function setSoundscapeVolume(value) {
  const v = Math.max(0, Math.min(100, Math.round(Number(value) || 0)));
  prefs.volume = v;
  savePrefs();
  try {
    if (graph?.out && ctx) {
      const now = ctx.currentTime;
      graph.out.gain.cancelScheduledValues(now);
      graph.out.gain.setTargetAtTime(masterGain(v), now, 0.06);
    }
  } catch { /* ignore */ }
  return getSoundState();
}

/** Stops and forgets any playing graph (used when the page hides). */
export function pauseSoundscapeForPage() {
  if (ctx && playing && ctx.state === 'running') { try { ctx.suspend(); } catch { /* ignore */ } }
}

export function resumeSoundscapeForPage() {
  if (ctx && playing && ctx.state === 'suspended') { try { ctx.resume(); } catch { /* ignore */ } }
}
