// Meadow Planner — Jarvis voice character, volume and spoken voice commands.
// Pure helpers: no DOM. The runtime passes SpeechSynthesis voices and prefs in,
// so the same logic can be checked in Node and used in the browser.

export const DEFAULT_VOLUME = 85;
export const DEFAULT_VOICE_URI = 'auto';
export const MAX_VOLUME = 100;
export const MIN_VOLUME = 0;

// A calm, precise British butler feel: slower than default, lower pitch, en-GB.
export const JARVIS_STYLE = Object.freeze({ lang: 'en-GB', rate: 0.96, pitch: 0.82 });

const FEMALE_HINTS = [
  'female', 'woman', 'serena', 'kate', 'stephanie', 'sonia', 'hazel', 'libby', 'maisie',
  'samantha', 'victoria', 'karen', 'moira', 'tessa', 'fiona', 'zira', 'susan', 'allison',
  'ava', 'emma', 'amelie', 'joanna', 'salli', 'kendra', 'kimberly', 'nicole', 'ivy', 'aria',
  'jenny', 'michelle', 'monica', 'martha', 'catherine', 'chloe', 'clara', 'olivia',
  'nicky', 'zoey', 'linda', 'heather', 'sara', 'nancy', 'laura', 'cora', 'elizabeth', 'jane'
];
const MALE_HINTS = ['male', 'man', 'daniel', 'george', 'ryan', 'thomas', 'arthur', 'oliver', 'jamie', 'james', 'brian', 'guy', 'alex', 'gordon', 'alexander'];
const NOVELTY_HINTS = ['espeak', 'compact', 'robot', 'novelty', 'zarvox', 'trinoids', 'whisper', 'bells', 'bubbles', 'cellos', 'wobble', 'boing', 'superstar', 'good news', 'bad news', 'albert', 'bahh', 'jester', 'organ', 'pipe', 'santa', 'junior', 'ralph', 'fred', 'kathy', 'grandma', 'grandpa', 'rocko', 'shelley', 'flo', 'eddy', 'reed', 'sandy', 'majel', 'tristan', 'axel'];
const PREFERRED_MALE = ['google uk english male', 'daniel', 'microsoft ryan', 'microsoft george', 'microsoft thomas', 'microsoft arthur', 'oliver', 'jamie', 'gordon'];

const ONES = { zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19 };
const TENS = { twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };

export function normalizeVolume(value, fallback = DEFAULT_VOLUME) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(MIN_VOLUME, Math.min(MAX_VOLUME, Math.round(n)));
}

export function normalizePrefs(prefs = {}) {
  const p = prefs && typeof prefs === 'object' ? prefs : {};
  return {
    ...p,
    voice: typeof p.voice === 'boolean' ? p.voice : true,
    volume: normalizeVolume(p.volume, DEFAULT_VOLUME),
    voiceURI: typeof p.voiceURI === 'string' && p.voiceURI ? p.voiceURI : DEFAULT_VOICE_URI
  };
}

export function voiceKey(voice) {
  if (!voice) return '';
  if (voice.voiceURI) return String(voice.voiceURI);
  if (voice.name) return `${voice.name}|${voice.lang || ''}`;
  return '';
}

function normWords(text) {
  return String(text || '').toLowerCase().replace(/[’]/g, "'").replace(/[^a-z0-9']+/g, ' ').replace(/\s+/g, ' ').trim();
}

function hasPhrase(text, phrase) {
  const q = normWords(text), p = normWords(phrase);
  if (!q || !p) return false;
  return q === p || q.startsWith(`${p} `) || q.endsWith(` ${p}`) || q.includes(` ${p} `);
}

export function isEnglishVoice(voice) {
  return !!(voice && voice.name && String(voice.lang || '').toLowerCase().replace('_', '-').startsWith('en'));
}

/**
 * Rank installed voices for a JARVIS-style British male sound.
 * Returns -1 for voices that should not be picked automatically (female or non-English).
 */
export function voiceRank(voice) {
  if (!voice || !voice.name) return -1;
  const lang = String(voice.lang || '').toLowerCase().replace('_', '-');
  if (!lang.startsWith('en')) return -1;
  const hay = `${String(voice.name || '').toLowerCase()} ${String(voice.voiceURI || '').toLowerCase()}`;
  if (FEMALE_HINTS.some((w) => hay.includes(w))) return -1;
  const male = MALE_HINTS.some((w) => hay.includes(w));
  let score = 0;
  if (lang.startsWith('en-gb')) score += 100;
  else if (/^en-(au|ie|nz|za|in|sg)/.test(lang)) score += 48;
  else if (/^en-ca/.test(lang)) score += 38;
  else score += 18; // en-US and other English
  for (const hint of PREFERRED_MALE) {
    if (hay.includes(hint)) { score += 62; break; }
  }
  if (/\b(?:male|man)\b/.test(hay) || male) score += 22;
  if (/natural|neural|online|enhanced|premium/.test(hay)) score += 16;
  if (voice.localService === true) score += 5;
  if (NOVELTY_HINTS.some((w) => hay.includes(w))) score -= 80;
  return score;
}

/**
 * Pick the voice closest to JARVIS: an explicit saved choice, otherwise the best
 * British male English voice, then any male English voice, then any English voice.
 * Returns null when the browser has no English voices loaded.
 */
export function pickJarvisVoice(voices, preferredURI = DEFAULT_VOICE_URI) {
  const list = Array.isArray(voices) ? voices.filter((v) => v && typeof v === 'object' && v.name) : [];
  if (!list.length) return null;
  if (preferredURI && preferredURI !== DEFAULT_VOICE_URI) {
    const chosen = list.find((v) => voiceKey(v) === preferredURI || v.voiceURI === preferredURI);
    if (chosen) return chosen;
  }
  let best = null, bestScore = -Infinity;
  for (const v of list) {
    const score = voiceRank(v);
    if (score > bestScore) { bestScore = score; best = v; }
  }
  if (best && bestScore > 0) return best;
  const english = list.filter(isEnglishVoice).sort((a, b) => displayScore(b) - displayScore(a) || String(a.name).localeCompare(String(b.name)));
  return english[0] || null;
}

function displayScore(voice) {
  const r = voiceRank(voice);
  if (r >= 0) return r;
  const lang = String(voice.lang || '').toLowerCase().replace('_', '-');
  return lang.startsWith('en-gb') ? 28 : 8;
}

/** English voices for the picker, JARVIS-style voices first, then the rest. */
export function englishVoices(voices) {
  const list = Array.isArray(voices) ? voices.filter((v) => v && typeof v === 'object' && v.name && isEnglishVoice(v)) : [];
  const seen = new Set();
  const out = [];
  for (const v of list.sort((a, b) => displayScore(b) - displayScore(a) || String(a.name).localeCompare(String(b.name)))) {
    const key = voiceKey(v);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(v);
  }
  return out;
}

export function findVoiceByKey(voices, key) {
  if (!key || key === DEFAULT_VOICE_URI) return null;
  const list = Array.isArray(voices) ? voices : [];
  return list.find((v) => v && voiceKey(v) === key) || null;
}

export function describeJarvisVoice(voices, preferredURI = DEFAULT_VOICE_URI) {
  const list = Array.isArray(voices) ? voices : [];
  const resolved = pickJarvisVoice(list, preferredURI);
  const auto = !preferredURI || preferredURI === DEFAULT_VOICE_URI;
  const savedMissing = !auto && !findVoiceByKey(list, preferredURI);
  return {
    resolved,
    auto,
    savedMissing,
    label: resolved ? `${resolved.name}${resolved.lang ? ` (${resolved.lang})` : ''}` : 'the default system voice'
  };
}

/** Turn reply text into calm, clean speech (no bullets or markdown). */
export function cleanSpeechText(text) {
  let s = String(text || '').replace(/\r/g, '');
  s = s.replace(/^[ \t]*[•*-][ \t]+/gm, '')
    .replace(/[“”]/g, '')
    .replace(/[‘’]/g, "'")
    .replace(/[—–]/g, ', ')
    .replace(/…/g, '...')
    .replace(/[`*_#|]/g, '')
    .replace(/\n+/g, '. ')
    .replace(/\s+/g, ' ')
    .replace(/\s+([,.!?;:])/g, '$1')
    .replace(/[:;,]\s*([.!?])/g, '$1')
    .replace(/([.!?])(?:\s*[.!?])+/g, '$1')
    .replace(/^[,\s.]+/, '')
    .trim();
  if (s.length > 700) s = `${s.slice(0, 700).replace(/[\s,;:.!?]+\S*$/, '')}…`;
  return s;
}

/** The exact utterance settings for a reply: British male voice, low pitch, user volume. */
export function buildJarvisUtterance(text, volume = DEFAULT_VOLUME) {
  return {
    text: cleanSpeechText(text),
    lang: JARVIS_STYLE.lang,
    rate: JARVIS_STYLE.rate,
    pitch: JARVIS_STYLE.pitch,
    volume: normalizeVolume(volume, DEFAULT_VOLUME) / 100
  };
}

export function parseSpokenNumber(raw) {
  if (raw == null) return null;
  const s = String(raw).trim().toLowerCase().replace(/,/g, ' ').replace(/\b(?:percent|per cent|out of 100|%)\b/g, ' ').replace(/%/g, ' ').trim();
  if (/^-?\d{1,3}$/.test(s)) return Number(s);
  const words = s.split(/\s+/).filter(Boolean);
  if (!words.length) return null;
  let current = 0, matched = false;
  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    if (w === 'and') continue;
    if (w === 'hundred' || w === 'a' && words[i + 1] === 'hundred') {
      if (w === 'a') { i += 1; }
      current = (current || 1) * 100; matched = true;
    } else if (Object.prototype.hasOwnProperty.call(ONES, w)) {
      current += ONES[w]; matched = true;
    } else if (Object.prototype.hasOwnProperty.call(TENS, w)) {
      current += TENS[w]; matched = true;
    } else {
      return null;
    }
  }
  return matched ? current : null;
}

function cleanCommandText(raw) {
  let text = String(raw || '').toLowerCase().replace(/[’]/g, "'").replace(/[–—]/g, ' ');
  text = text.replace(/^\s*(?:(?:hey|hi|hello|ok|okay)\s+)?(?:jarvis|meadow(?:\s+assistant)?)\b[\s,!:.\-]*/i, '');
  let prev;
  for (let i = 0; i < 6; i++) {
    prev = text;
    text = text.replace(/^(?:please|kindly|can you|could you|would you|will you|do you mind|i want you to|i'd like you to|go ahead and)\b[\s,]*/i, '');
    if (text === prev) break;
  }
  text = text.replace(/(?:[\s,]+(?:please|thanks|thank you|for me))+\s*$/i, '')
    .replace(/[.!?]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return text;
}

const VOICE_STYLE_RE = /^(?:(?:sound|speak|talk)\s+(?:like|as|in|with)\s+(?:a\s+|an\s+|the\s+)?(?:jarvis(?:\s+from\s+iron\s*man)?|iron\s*man(?:'s)?\s*jarvis|tony\s*stark'?s?\s*jarvis|british(?:\s+male)?|uk(?:\s+male)?|english(?:\s+male)?)(?:\s+(?:accent|voice))?|sound\s+(?:british|uk|english)|(?:make|change|set)\s+(?:your\s+|the\s+)?(?:voice|sound)\s+(?:(?:to|sound|like)\s+)*(?:jarvis(?:\s+from\s+iron\s*man)?|iron\s+man|british|uk|english)|(?:make|change|set)\s+(?:it|that)\s+(?:(?:sound|like|to)\s+)*(?:jarvis(?:\s+from\s+iron\s*man)?|iron\s+man|british|uk|english)|make\s+your\s+voice\s+(?:sound\s+)?(?:british|english|uk)|(?:use|switch\s+to|give\s+me|choose|get|pick)\s+(?:a\s+|an\s+|the\s+)?(?:(?:british|uk|english)(?:\s+male)?\s+(?:voice|accent)|jarvis(?:\s+voice)?|iron\s+man)|speak\s+(?:british|with\s+a\s+british\s+accent)|british\s+voice)$/;

function prefsFor(base, next) {
  return { ...base, ...next };
}

/**
 * Understand spoken/typed Jarvis voice and volume commands.
 * Returns { action, prefs, reply, changed, silent? } or null when the text is not
 * a voice/volume command (so the normal planner engine can handle it).
 */
export function parseVoiceCommand(raw, prefsInput = {}, voices = []) {
  const text = cleanCommandText(raw);
  if (!text) return null;
  const prefs = normalizePrefs(prefsInput);
  const list = Array.isArray(voices) ? voices : [];
  const volume = prefs.volume;
  const describe = describeJarvisVoice(list, prefs.voiceURI);

  // Questions first, so "what's your volume" is not read as a set command.
  if (/^(?:what(?:'s| is) (?:your )?(?:voice |speaker )?volume(?:\s+(?:at|set to|on))?|what volume are you (?:on|at|set to)|how loud are you|voice volume|volume (?:level|status)|what(?:'s| is) your (?:volume|sound) level)\??$/.test(text)) {
    let reply = `My volume is at ${volume} percent.`;
    if (!prefs.voice) reply += ' Spoken replies are switched off right now.';
    else if (volume === 0) reply += ' That means I am silent until you turn it up.';
    return { action: 'volume-query', prefs, reply, changed: false };
  }
  if (/^(?:(?:what|which) voice(?: are you using| do you use| do you have| is (?:this|that|on|active))?|what(?:'s| is) your voice|what do you sound like|how do you sound|who(?:'s| is) your voice|what voice do you speak (?:with|in))\??$/.test(text)) {
    let reply;
    if (describe.resolved) {
      reply = `I use ${describe.label}${describe.auto ? ', chosen as the closest British male voice on this device' : ''}, with a lower pitch and a measured pace so I sound calm and precise.`;
      if (describe.savedMissing) reply += ' Your saved voice is not available here, so I picked the next best one.';
    } else {
      reply = 'This browser has no named voice loaded, so I use its default voice with my lower pitch and measured pace.';
    }
    reply += volume > 0 ? ` My volume is at ${volume} percent.` : ' My volume is at zero right now.';
    return { action: 'voice-query', prefs, reply, changed: false };
  }

  // Sound like JARVIS / British butler.
  if (VOICE_STYLE_RE.test(text)) {
    const picked = pickJarvisVoice(list, DEFAULT_VOICE_URI);
    const next = prefsFor(prefs, { voice: true, voiceURI: DEFAULT_VOICE_URI, voiceName: picked ? picked.name : '' });
    if (volume === 0) next.volume = DEFAULT_VOLUME;
    const reply = picked
      ? `British, unflappable and at your service. I am using ${picked.name}${picked.lang ? ` (${picked.lang})` : ''}, tuned low and calm.`
      : 'British, unflappable and at your service. This browser has no named English voice loaded, so I use its default voice with my lower pitch and measured pace.';
    return { action: 'voice-style', prefs: next, reply, changed: prefs.voiceURI !== DEFAULT_VOICE_URI || prefs.volume === 0 || !prefs.voice };
  }

  // Reset voice settings.
  if (/^(?:reset|restore|default)\s+(?:your\s+|the\s+)?(?:voice|sound)(?:\s+settings?)?$/.test(text) || /^(?:voice|sound)\s+(?:reset|defaults?)$/.test(text)) {
    const picked = pickJarvisVoice(list, DEFAULT_VOICE_URI);
    const next = prefsFor(prefs, { voice: true, volume: DEFAULT_VOLUME, voiceURI: DEFAULT_VOICE_URI, voiceName: picked ? picked.name : '' });
    return { action: 'voice-reset', prefs: next, reply: `Voice reset. I am back to my default British butler setting at ${DEFAULT_VOLUME} percent.`, changed: prefs.voiceURI !== DEFAULT_VOICE_URI || prefs.volume !== DEFAULT_VOLUME || !prefs.voice };
  }

  // Cycle to another installed English voice.
  if (/^(?:change|switch|cycle|rotate|swap)\s+(?:your\s+|the\s+)?(?:voice|sound)$/.test(text)
    || /^(?:next|another|different|other)\s+(?:voice|sound)$/.test(text)
    || /^(?:change|alter)\s+how\s+you\s+sound$/.test(text)
    || /^cycle\s+(?:voices|your\s+voice)$/.test(text)) {
    const eng = englishVoices(list);
    if (!eng.length) {
      return { action: 'voice-cycle', prefs, reply: 'This browser has no named English voices loaded, so I will keep my built-in British butler setting. You can open the voice list in this chat if more voices arrive later.', changed: false };
    }
    const current = pickJarvisVoice(list, prefs.voiceURI);
    const curKey = voiceKey(current);
    const idx = eng.findIndex((v) => voiceKey(v) === curKey);
    const nextVoice = eng[(idx + 1) % eng.length];
    const next = prefsFor(prefs, { voice: true, voiceURI: voiceKey(nextVoice), voiceName: nextVoice.name });
    if (volume === 0) next.volume = DEFAULT_VOLUME;
    const same = voiceKey(nextVoice) === curKey;
    return {
      action: 'voice-cycle', prefs: next,
      reply: same ? `There is only one English voice available here: ${nextVoice.name}. I keep it tuned low and calm.` : `Voice changed to ${nextVoice.name}${nextVoice.lang ? ` (${nextVoice.lang})` : ''}.`,
      changed: !same
    };
  }

  // Pick a voice by name.
  let vm = text.match(/^(?:set|change|switch|use|choose|pick|select)\s+(?:your\s+|the\s+)?voice\s*(?:to|as|on)?\s+(.+)$/)
    || text.match(/^(?:use|choose|pick|select|switch\s+to)\s+(?:the\s+)?(.+?)\s+(?:voice|accent)$/);
  if (vm) {
    const target = vm[1].trim();
    if (/^(?:british|uk|english|auto|automatic|default|jarvis|iron\s*man)$/.test(target)) {
      const picked = pickJarvisVoice(list, DEFAULT_VOICE_URI);
      const next = prefsFor(prefs, { voice: true, voiceURI: DEFAULT_VOICE_URI, voiceName: picked ? picked.name : '' });
      if (volume === 0) next.volume = DEFAULT_VOLUME;
      return { action: 'voice-style', prefs: next, reply: picked ? `Using my British butler setting: ${picked.name}${picked.lang ? ` (${picked.lang})` : ''}.` : 'Using my built-in British butler setting.', changed: prefs.voiceURI !== DEFAULT_VOICE_URI || prefs.volume === 0 || !prefs.voice };
    }
    const eng = englishVoices(list);
    const q = normWords(target).replace(/\b(?:the|a|an|voice|speak|sound)\b/g, ' ').replace(/\s+/g, ' ').trim();
    const found = eng.find((v) => {
      const name = normWords(v.name);
      return name === q || name.includes(q) || hasPhrase(name, q) || q.split(' ').some((t) => t.length >= 3 && name.split(' ').includes(t));
    });
    if (found) {
      const next = prefsFor(prefs, { voice: true, voiceURI: voiceKey(found), voiceName: found.name });
      if (volume === 0) next.volume = DEFAULT_VOLUME;
      return { action: 'voice-pick', prefs: next, reply: `Voice set to ${found.name}${found.lang ? ` (${found.lang})` : ''}.`, changed: true };
    }
    const names = eng.slice(0, 5).map((v) => v.name);
    return { action: 'voice-pick', prefs, changed: false, reply: names.length ? `I could not find a voice called “${target}”. Available English voices: ${names.join(', ')}${eng.length > 5 ? ', and more' : ''}. You can also say “change your voice” to cycle them.` : 'This browser has no named English voices loaded. Say “use a British voice” to use my built-in butler setting.' };
  }

  // Volume on / off / max / half.
  if (/^(?:volume\s+off|turn\s+(?:the\s+|your\s+)?volume\s+off|silence\s+volume)$/.test(text)) {
    return { action: 'volume-set', prefs: prefsFor(prefs, { volume: 0 }), reply: 'Volume set to zero. I will stay quiet until you turn me up again.', changed: volume !== 0, silent: true };
  }
  if (/^(?:volume\s+on|turn\s+(?:the\s+|your\s+)?volume\s+on)$/.test(text)) {
    const nextVol = volume > 0 ? volume : DEFAULT_VOLUME;
    return { action: 'volume-set', prefs: prefsFor(prefs, { volume: nextVol, voice: true }), reply: nextVol === volume ? `My volume is already on at ${volume} percent.` : `Volume on at ${nextVol} percent.`, changed: !prefs.voice || volume === 0 };
  }
  if (/^(?:max(?:imum)?\s+volume|full\s+volume|volume\s+(?:to\s+)?(?:max|maximum|full)|turn\s+(?:it|the\s+volume)?\s*(?:all\s+the\s+way|way)\s+up|turn\s+(?:the\s+)?volume\s+(?:all\s+the\s+way\s+)?up|max\s+it\s+out|crank\s+it(?:\s+up)?)$/.test(text)) {
    return { action: 'volume-set', prefs: prefsFor(prefs, { volume: MAX_VOLUME, voice: true }), reply: volume === MAX_VOLUME ? 'My volume is already at maximum, 100 percent.' : 'Volume set to maximum, 100 percent.', changed: volume !== MAX_VOLUME || !prefs.voice };
  }
  if (/^(?:half\s+volume|volume\s+(?:to\s+|at\s+)?half)$/.test(text)) {
    return { action: 'volume-set', prefs: prefsFor(prefs, { volume: 50, voice: true }), reply: volume === 50 ? 'My volume is already at half, 50 percent.' : 'Volume set to half, 50 percent.', changed: volume !== 50 || !prefs.voice };
  }

  // Absolute targets like "turn the volume down to 40" / "lower the volume to 40".
  const setTo = text.match(/^(?:turn|set|put|bring|lower|raise)\s+(?:the\s+|your\s+)?volume\s+(?:down|up)?\s*(?:to|=)\s*(.+)$/)
    || text.match(/^volume\s+(?:down|up)\s+to\s+(.+)$/);
  if (setTo) {
    const rawVal = setTo[1].trim();
    const special = /^(?:max|maximum|full)$/.test(rawVal) ? MAX_VOLUME : /^half$/.test(rawVal) ? 50 : null;
    const value = special != null ? special : parseSpokenNumber(rawVal);
    if (value != null) {
      const nextVol = normalizeVolume(value);
      const same = nextVol === volume && (nextVol === 0 || prefs.voice);
      return {
        action: 'volume-set',
        prefs: prefsFor(prefs, { volume: nextVol, voice: nextVol > 0 ? true : prefs.voice }),
        reply: nextVol === 0 ? 'Volume set to zero. I will stay quiet until you turn me up again.' : same ? `My volume is already at ${nextVol} percent.` : `Volume set to ${nextVol} percent.`,
        changed: !same,
        silent: nextVol === 0
      };
    }
    return { action: 'volume-set', prefs, changed: false, reply: 'What volume would you like? Say a number from 0 to 100, for example “set volume to 70”.' };
  }

  // Up / down.
  const up = text.match(/^(?:volume\s+up|turn\s+(?:it\s+|(?:the\s+|your\s+)?(?:volume|voice)\s+)?up|turn\s+up(?:\s+(?:the\s+|your\s+)?(?:volume|voice))?|(?:a\s+bit\s+|a\s+little\s+)?louder|make\s+(?:it|yourself)\s+(?:a\s+bit\s+|a\s+little\s+)?louder|speak\s+(?:up|louder)|increase\s+(?:the\s+|your\s+)?(?:volume|voice)|raise\s+(?:the\s+|your\s+)?(?:volume|voice)|bump\s+(?:the\s+|your\s+)?volume(?:\s+up)?)(?:\s+(?:a\s+bit|a\s+little(?:\s+bit)?|slightly|a\s+touch))?(?:\s+(?:by\s+)?(\d{1,3})\s*(?:%|percent)?)?$/);
  if (up) {
    const step = up[1] ? Math.max(1, Math.round(Number(up[1]))) : 10;
    const nextVol = normalizeVolume(volume + step);
    const same = nextVol === volume && prefs.voice;
    return { action: 'volume-up', prefs: prefsFor(prefs, { volume: nextVol, voice: true }), reply: same ? 'My volume is already at maximum, 100 percent.' : `Volume up to ${nextVol} percent.`, changed: !same };
  }
  const down = text.match(/^(?:volume\s+down|turn\s+(?:it\s+|(?:the\s+|your\s+)?(?:volume|voice)\s+)?down|turn\s+down(?:\s+(?:the\s+|your\s+)?(?:volume|voice))?|quieter|softer|lower\s+(?:it|(?:the\s+|your\s+)?(?:volume|voice))|speak\s+(?:more\s+)?(?:softly|quietly)|decrease\s+(?:the\s+|your\s+)?(?:volume|voice)|reduce\s+(?:the\s+|your\s+)?(?:volume|voice)|bump\s+(?:the\s+|your\s+)?volume(?:\s+down)?|(?:make\s+(?:it|yourself)\s+)?(?:a\s+bit\s+|a\s+little\s+)?(?:quieter|softer))(?:\s+(?:a\s+bit|a\s+little(?:\s+bit)?|slightly|a\s+touch))?(?:\s+(?:by\s+)?(\d{1,3})\s*(?:%|percent)?)?$/);
  if (down) {
    const step = down[1] ? Math.max(1, Math.round(Number(down[1]))) : 10;
    const nextVol = normalizeVolume(volume - step);
    const same = nextVol === volume && prefs.voice;
    return { action: 'volume-down', prefs: prefsFor(prefs, { volume: nextVol, voice: true }), reply: same ? 'My volume is already at zero. Say “volume up” to bring me back.' : `Volume down to ${nextVol} percent.`, changed: !same, silent: nextVol === 0 };
  }

  // Set a numeric volume: "set volume to 70", "volume 70 percent", "volume at 55".
  const setM = text.match(/^(?:set|change|put|turn|make)?\s*(?:your\s+|the\s+|my\s+)?(?:voice\s+|speaker\s+)?volume\s*(?:to|at|=)?\s*(.+)$/);
  if (setM) {
    const value = parseSpokenNumber(setM[1]);
    if (value != null) {
      const nextVol = normalizeVolume(value);
      const same = nextVol === volume && (nextVol === 0 || prefs.voice);
      return {
        action: 'volume-set',
        prefs: prefsFor(prefs, { volume: nextVol, voice: nextVol > 0 ? true : prefs.voice }),
        reply: nextVol === 0 ? 'Volume set to zero. I will stay quiet until you turn me up again.' : same ? `My volume is already at ${nextVol} percent.` : `Volume set to ${nextVol} percent.`,
        changed: !same,
        silent: nextVol === 0
      };
    }
    return { action: 'volume-set', prefs, changed: false, reply: 'What volume would you like? Say a number from 0 to 100, for example “set volume to 70”.' };
  }
  return null;
}
