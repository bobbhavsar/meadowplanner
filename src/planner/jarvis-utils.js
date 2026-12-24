// Meadow Planner — text, matching and number helpers shared by Jarvis modules.

export const result = (reply, extra = {}) => ({ reply, changed: false, undoable: true, pending: null, ...extra });

export const cap = (s) => { const t = String(s || '').trim(); return t ? t.charAt(0).toUpperCase() + t.slice(1) : ''; };
export const cleanPunct = (s) => String(s || '').replace(/^[\s,;:\-–—]+|[\s,;:\-–—]+$/g, '').replace(/\s+/g, ' ').trim();

const STOP = new Set(['the', 'a', 'an', 'my', 'to', 'on', 'for', 'of', 'in', 'at', 'and', 'with', 'some', 'this', 'that', 'me', 'i']);
export function tokens(s) {
  return String(s || '').toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter((w) => w && !STOP.has(w));
}
export function matchScore(query, candidate) {
  const q = tokens(query), c = tokens(candidate);
  if (!q.length || !c.length) return 0;
  let hits = 0;
  for (const t of q) {
    if (c.includes(t) || c.some((w) => w.length >= 4 && (w.startsWith(t) || t.startsWith(w)))) hits++;
  }
  const recall = hits / q.length;
  const precision = Math.min(1, hits / c.length);
  let score = recall * (0.55 + 0.45 * precision);
  if (` ${c.join(' ')} `.includes(` ${q.join(' ')} `)) score = Math.max(score, 0.95);
  return score;
}
export function bestMatch(items, query, textFn, min = 0.5) {
  let best = null, bestScore = 0;
  for (const item of items || []) {
    const s = matchScore(query, textFn(item));
    if (s > bestScore) { bestScore = s; best = item; }
  }
  return bestScore >= min ? { item: best, score: bestScore } : null;
}
export function matchItem(items, query, textFn, min = 0.5) {
  const found = bestMatch(items, query, textFn, min);
  return found ? found.item : null;
}
// Safer lookup for deletes and renames: exact title first, and a one-word query never
// matches a longer title (so “Biology” cannot hit “Cell biology”).
export function matchItemStrict(items, query, textFn, min = 0.6) {
  const list = items || [];
  const q = cleanPunct(stripQuotes(query));
  if (!q) return null;
  const exact = list.find((x) => String(textFn(x) || '').trim().toLowerCase() === q.toLowerCase());
  if (exact) return exact;
  const qTok = tokens(q);
  if (qTok.length === 1) return list.find((x) => tokens(textFn(x)).length === 1 && matchScore(q, textFn(x)) >= 0.99) || null;
  const found = bestMatch(list, q, textFn, min);
  return found ? found.item : null;
}
export function stripQuotes(s) {
  return String(s || '').trim().replace(/^["'“”‘’]+|["'“”‘’]+$/g, '').trim();
}

/* ============================================================
   SPOKEN NUMBERS, HOMOPHONES AND DURATIONS
   ============================================================ */
const NUM_SMALL = {
  zero: 0, oh: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9,
  ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17,
  eighteen: 18, nineteen: 19
};
const NUM_TENS = { twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
// Voice recognition often writes these sounds instead of the number word.
const NUM_HOMOPHONES = { won: 1, to: 2, too: 2, for: 4, ate: 8 };
const NUM_UNITS = new Set([
  'glass', 'glasses', 'cup', 'cups', 'hour', 'hours', 'hr', 'hrs', 'minute', 'minutes', 'min', 'mins',
  'page', 'pages', 'dollar', 'dollars', 'buck', 'bucks', 'euro', 'euros', 'pound', 'pounds', 'rupee', 'rupees',
  'day', 'days', 'week', 'weeks', 'time', 'times', 'set', 'sets', 'rep', 'reps', 'book', 'books', 'session', 'sessions',
  'workout', 'workouts', 'star', 'stars'
]);

function bareWord(raw) { return String(raw || '').toLowerCase().replace(/[^a-z]/g, ''); }

function parseNumberWordsAt(words, start) {
  const first = words[start];
  if (Object.prototype.hasOwnProperty.call(NUM_HOMOPHONES, first)) {
    const next = bareWord(words[start + 1]);
    if (!NUM_UNITS.has(next)) return null;
    return { value: NUM_HOMOPHONES[first], end: start + 1 };
  }
  let total = 0, current = 0, any = false, j = start;
  while (j < words.length) {
    const w = words[j];
    if (w === 'and' && any) { j += 1; continue; }
    if (w === 'hundred' && any) { current = (current || 1) * 100; j += 1; continue; }
    if (w === 'thousand' && any) { total += (current || 1) * 1000; current = 0; j += 1; continue; }
    if ((w === 'a' || w === 'an') && j === start && (words[j + 1] === 'hundred' || words[j + 1] === 'thousand')) { current = 1; any = true; j += 1; continue; }
    if (Object.prototype.hasOwnProperty.call(NUM_TENS, w)) { current += NUM_TENS[w]; any = true; j += 1; continue; }
    if (Object.prototype.hasOwnProperty.call(NUM_SMALL, w)) { current += NUM_SMALL[w]; any = true; j += 1; continue; }
    if (j > start && Object.prototype.hasOwnProperty.call(NUM_HOMOPHONES, w) && any) {
      const next = bareWord(words[j + 1]);
      if (NUM_UNITS.has(next)) { current += NUM_HOMOPHONES[w]; j += 1; any = true; continue; }
    }
    break;
  }
  if (!any) return null;
  return { value: total + current, end: j };
}

/** Parse the last run of number words in a short phrase, like "thirty" or "twenty five". */
export function wordsOnlyNumber(phrase) {
  const ws = String(phrase || '').toLowerCase().replace(/[^a-z\s]/g, ' ').split(/\s+/).filter(Boolean);
  if (!ws.length) return null;
  let start = ws.length;
  while (start > 0) {
    const w = ws[start - 1];
    if (w in NUM_SMALL || w in NUM_TENS || w === 'hundred' || w === 'thousand' || (w === 'and' && start < ws.length)) start -= 1;
    else break;
  }
  const run = ws.slice(start);
  if (!run.length) return null;
  const parsed = parseNumberWordsAt(run, 0);
  return parsed && parsed.end === run.length ? parsed.value : null;
}

/** Find the first number in text, as digits or as spoken words ("twelve", "twenty five",
 *  "a couple", "for dollars" heard as "four dollars"). Returns the raw matched text too. */
export function findNumberPhrase(text) {
  const s = String(text || '');
  const digit = s.match(/(?:\$|€|£|₹)?\s*(\d+(?:[.,]\d+)?)/);
  if (digit) return { value: Number(String(digit[1]).replace(',', '.')), matched: digit[0] };
  const rawTokens = s.split(/\s+/).filter(Boolean);
  const words = rawTokens.map((t) => bareWord(t));
  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    if (!w) continue;
    if ((w === 'a' || w === 'an') && words[i + 1]) {
      const next = words[i + 1];
      if (next === 'couple') {
        const span = words[i + 2] === 'of' ? 3 : 2;
        return { value: 2, matched: rawTokens.slice(i, i + span).join(' ') };
      }
      if (next === 'few') return { value: 3, matched: rawTokens.slice(i, i + 2).join(' ') };
      if (next === 'dozen') return { value: 12, matched: rawTokens.slice(i, i + 2).join(' ') };
      continue;
    }
    if (w === 'couple') return { value: 2, matched: rawTokens.slice(i, i + (words[i + 1] === 'of' ? 2 : 1)).join(' ') };
    const parsed = parseNumberWordsAt(words, i);
    if (parsed) return { value: parsed.value, matched: rawTokens.slice(i, parsed.end).join(' ') };
  }
  return null;
}

/** One spoken token as a number ("five" -> 5, "couple" -> 2). Returns null if not a number. */
export function numberFromToken(token) {
  const w = bareWord(token);
  if (!w) return null;
  if (w === 'a' || w === 'an' || w === 'another') return 1;
  if (w === 'couple') return 2;
  if (w === 'few') return 3;
  if (w === 'dozen') return 12;
  if (Object.prototype.hasOwnProperty.call(NUM_HOMOPHONES, w)) return NUM_HOMOPHONES[w];
  if (Object.prototype.hasOwnProperty.call(NUM_SMALL, w)) return NUM_SMALL[w];
  if (Object.prototype.hasOwnProperty.call(NUM_TENS, w)) return NUM_TENS[w];
  return null;
}

export function extractMinutes(text) {
  const s = String(text || '').toLowerCase();
  if (/\bhalf an hour\b|\bhalf hour\b/.test(s)) return 30;
  if (/\ban hour and a half\b|\bone and a half hours?\b/.test(s)) return 90;
  if (/\bquarter of an hour\b|\bquarter hour\b/.test(s)) return 15;
  if (/\ban hour\b|\bone hour\b/.test(s)) return 60;
  const half = s.match(/\b([a-z]+)\s+and\s+a\s+half\s+(hours?|hrs?|minutes?|mins?)\b/);
  if (half) {
    const base = numberFromToken(half[1]) ?? wordsOnlyNumber(half[1]);
    if (base) {
      const hours = /^h/.test(half[2]);
      return Math.round((base + 0.5) * (hours ? 60 : 1));
    }
  }
  const m = s.match(/(\d+(?:\.\d+)?)\s*(hours?|hrs?|h|minutes?|mins?|m)\b/);
  if (m) {
    const n = Number(m[1]);
    if (!Number.isFinite(n) || n <= 0) return null;
    return Math.round(/^h/.test(m[2]) ? n * 60 : n);
  }
  const couple = s.match(/\b(?:a\s+)?couple\s+(?:of\s+)?(hours?|hrs?|minutes?|mins?)\b/);
  if (couple) return /^h/.test(couple[1]) ? 120 : 2;
  const wm = s.match(/([a-z\s-]{1,40}?)\s*(hours?|hrs?|minutes?|mins?)\b/);
  if (wm) {
    const val = wordsOnlyNumber(wm[1]);
    if (val && val > 0) return Math.round(/^h/.test(wm[2]) ? val * 60 : val);
  }
  return null;
}

export function extractNumber(text) {
  const found = findNumberPhrase(text);
  return found ? found.value : null;
}

export function stripDuration(text) {
  const NUM_WORD = '(?:a|an|and|half|zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|won|to|too|for|ate)';
  return String(text || '')
    .replace(/\b(?:for\s+)?(?:about\s+|around\s+)?\d+(?:\.\d+)?\s*(?:hours?|hrs?|h|minutes?|mins?|m)\b/gi, ' ')
    .replace(new RegExp(`\\b(?:for\\s+)?(?:${NUM_WORD}\\s+){1,5}(?:hours?|hrs?|minutes?|mins?)\\b`, 'gi'), ' ')
    .replace(/\b(?:for\s+)?(?:half an hour|half hour|an hour|one hour|quarter of an hour|quarter hour)\b/gi, ' ')
    .replace(/\s+/g, ' ').trim();
}

/* ============================================================
   LOOSER INPUT (politeness, fillers, stutters, speech noise)
   ============================================================ */
const COMMAND_VERBS = 'add|create|log|record|set|change|update|delete|remove|mark|complete|finish|start|stop|schedule|move|rename|tick|uncheck|put|make|note|write|save|remind|plan|show|tell|ask|give|open|go|switch|use|edit|clear|reset|raise|lower|duplicate|search|find|cancel|export|brief|quiz|review|focus';

/** Clean spoken / typed requests without touching the real content:
 *  removes "can you please", "I want you to", "um", "thanks" and stuttered starts. */
export function loosenInput(text) {
  let s = String(text || '').trim();
  if (!s) return '';
  const head = new RegExp(`^(?:i\\s+(?:want|would\\s+like)|i'd\\s+like|i\\s+wanna)\\s+to\\s+(?=(?:${COMMAND_VERBS})\\b)`, 'i');
  let prev;
  let guard = 0;
  do {
    prev = s;
    s = s.replace(/^(?:hey|hi|hello|ok|okay|so|well|um+|uh+|erm+|hmm+)[\s,.!-]+/i, '');
    s = s.replace(/^(?:please|kindly|pls|plz)\s+/i, '');
    s = s.replace(/^(?:(?:can|could|would|will)\s+you(?:\s+please)?(?:\s+kindly)?|do you mind|would you mind)\s+/i, '');
    s = s.replace(/^(?:go ahead and|kindly|i'd love you to|i\s+would\s+love\s+you\s+to|i\s+need\s+you\s+to|i\s+want\s+you\s+to|i'd\s+like\s+you\s+to)\s+/i, '');
    s = s.replace(head, '');
    s = s.replace(/^(?:just|quickly|quick|maybe|actually)\s+/i, '');
    s = s.replace(/^(\w+)(?:\s+\1\b)+/i, '$1');
    s = s.replace(/\b(?:um+|uh+|erm+|hmm+)\b[,.]?\s*/gi, '');
    guard += 1;
  } while (s !== prev && guard < 8);
  guard = 0;
  do {
    prev = s;
    s = s.replace(/[\s,]+(?:please|pls|plz|thanks|thank you|for me|right now|real quick|when you can|if you can)[.!?]*\s*$/i, '');
    s = s.replace(/[\s,;:]+$/, '');
    s = s.replace(/\s+/g, ' ').trim();
    guard += 1;
  } while (s !== prev && guard < 6);
  return s;
}

/** Keep the speaker's words as they are. Earlier versions rewrote words such
 *  as "work out" and "to-do" everywhere, which also changed saved titles and
 *  note text ("note that I need to work out" became "workout"). Command
 *  patterns already accept the common spoken variants, so only whitespace is
 *  tidied here. */
export function canonicalWords(text) {
  return String(text || '').replace(/\s+/g, ' ').trim();
}
