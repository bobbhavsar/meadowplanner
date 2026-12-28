// Meadow Planner — natural-language quick capture and workout file importers.
import {
  addDays, dateKey, fmtDate, minutesToTime, pad2, parseDateKey, todayKey, uid, clamp, round
} from './core.js';

/* ============================================================
   QUICK CAPTURE — "type it the way you'd say it"
   ============================================================ */
const WEEKDAY_NAMES = { sunday: 0, monday: 1, tuesday: 2, wednesday: 3, thursday: 4, friday: 5, saturday: 6 };
const MONTH_NAMES = { jan: 0, january: 0, feb: 1, february: 1, mar: 2, march: 2, apr: 3, april: 3, may: 4, jun: 5, june: 5, jul: 6, july: 6, aug: 7, august: 7, sep: 8, sept: 8, september: 8, oct: 9, october: 9, nov: 10, november: 10, dec: 11, december: 11 };

const QUICK_CATEGORIES = {
  study: 'study', school: 'study', class: 'study', homework: 'study', exam: 'study',
  gym: 'gym', workout: 'gym', lift: 'gym', run: 'gym', fitness: 'gym',
  health: 'health', wellness: 'health', selfcare: 'health',
  personal: 'personal', life: 'personal', home: 'personal', fun: 'personal',
  admin: 'admin', errand: 'admin', errands: 'admin', work: 'admin', bill: 'admin'
};

function inferCategory(title) {
  const t = title.toLowerCase();
  if (/\b(study|revise|review|homework|essay|exam|quiz|read|notes?|lecture|class|lab|chem|bio|math|biology|chemistry|physics|problem set|flashcards?|thesis|draft)\b/.test(t)) return 'study';
  if (/\b(gym|workout|work out|lift|leg day|push day|pull day|run|jog|yoga|pilates|stretch|exercise|swim|cycle)\b/.test(t)) return 'gym';
  if (/\b(water|sleep|meal prep|meal|vitamin|doctor|dentist|walk|breathe|meditat|therapy|appointment|grocery|groceries|cook)\b/.test(t)) return 'health';
  if (/\b(email|call|pay|return|renew|book|schedule|submit|form|invoice|appointment|errand)\b/.test(t)) return 'admin';
  return 'personal';
}

export function parseQuickCapture(input, now = new Date()) {
  const original = String(input || '').trim();
  let text = ` ${original} `;
  let due = null;
  let time = null;
  let end = null;
  let rangeFound = false;
  let category = null;
  let priority = null;

  // #category tags
  text = text.replace(/#([a-z]+)/gi, (m, tag) => {
    const mapped = QUICK_CATEGORIES[tag.toLowerCase()];
    if (mapped) { category = mapped; return ' '; }
    return m;
  });

  // !priority tags
  text = text.replace(/!(high|hi|urgent|med|medium|low)\b/gi, (m, p) => {
    const k = p.toLowerCase();
    priority = (k === 'high' || k === 'hi' || k === 'urgent') ? 'high' : (k === 'low' ? 'low' : 'medium');
    return ' ';
  });
  text = text.replace(/(?:\s|^)!!!(?=\s|$)/g, () => { priority = 'high'; return ' '; });
  text = text.replace(/(?:\s|^)!!(?=\s|$)/g, () => { priority = priority || 'medium'; return ' '; });

  // Explicit ISO date
  text = text.replace(/\b(\d{4})-(\d{2})-(\d{2})\b/, (m, y, mo, d) => {
    const yy = Number(y), mm = Number(mo), dd = Number(d);
    const dt = new Date(yy, mm - 1, dd, 12);
    if (dt.getFullYear() === yy && dt.getMonth() === mm - 1 && dt.getDate() === dd) { due = dateKey(dt); return ' '; }
    return m;
  });

  // Slash date (MM/DD or MM/DD/YYYY)
  if (!due) {
    text = text.replace(/\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/, (m, mo, d, y) => {
      const mm = Number(mo), dd = Number(d);
      if (mm < 1 || mm > 12 || dd < 1 || dd > 31) return m;
      let yy = y ? Number(y) : now.getFullYear();
      if (yy < 100) yy += 2000;
      const dt = new Date(yy, mm - 1, dd, 12);
      if (dt.getMonth() !== mm - 1 || dt.getDate() !== dd) return m;
      if (!y && addDays(now, -45) > dt) dt.setFullYear(dt.getFullYear() + 1);
      due = dateKey(dt);
      return ' ';
    });
  }

  // Month name + day
  if (!due) {
    const monthPattern = new RegExp(`\\b(${Object.keys(MONTH_NAMES).join('|')})\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:,?\\s*(\\d{4}))?\\b`, 'i');
    text = text.replace(monthPattern, (m, mon, d, y) => {
      const mm = MONTH_NAMES[mon.toLowerCase()];
      const dd = Number(d);
      if (mm === undefined || dd < 1 || dd > 31) return m;
      let year = y ? Number(y) : now.getFullYear();
      const dt = new Date(year, mm, dd, 12);
      if (dt.getMonth() !== mm || dt.getDate() !== dd) return m;
      if (!y && addDays(now, -45) > dt) dt.setFullYear(dt.getFullYear() + 1);
      due = dateKey(dt);
      return ' ';
    });
  }

  // Relative day words / weekdays / in N days
  if (!due) {
    const rel = text.match(/\b(day after tomorrow|tomorrow|tmrw|tomoz|today|tonight|next week|in\s+(\d+)\s+(days?|weeks?))\b/i);
    if (rel) {
      const token = rel[0].toLowerCase();
      if (token === 'today' || token === 'tonight') due = dateKey(now);
      else if (token === 'tomorrow' || token === 'tmrw' || token === 'tomoz') due = dateKey(addDays(now, 1));
      else if (token === 'day after tomorrow') due = dateKey(addDays(now, 2));
      else if (token === 'next week') due = dateKey(addDays(now, 7));
      else if (rel[2]) {
        const n = Number(rel[2]);
        due = dateKey(addDays(now, rel[3].toLowerCase().startsWith('week') ? n * 7 : n));
      }
      text = text.replace(rel[0], ' ');
      if (token === 'tonight' && !time) time = '19:00';
    }
  }

  if (!due) {
    const wk = text.match(/\b(?:(next|this)\s+)?(sunday|monday|tuesday|wednesday|thursday|friday|saturday)\b/i);
    if (wk) {
      const target = WEEKDAY_NAMES[wk[2].toLowerCase()];
      const prefix = (wk[1] || '').toLowerCase();
      const base = parseDateKey(dateKey(now));
      const cur = base.getDay();
      let delta = (target - cur + 7) % 7;
      if (prefix === 'next') delta = delta === 0 ? 7 : delta + 7;
      due = dateKey(addDays(base, delta));
      text = text.replace(wk[0], ' ');
    }
  }

  // Time range: "1pm-2pm", "1-2pm", "12:30-1:30", "13:00-14:30", "from 1pm to 2pm"
  const rangeMatch = text.match(/\b(?:from\s+)?(1\d|2[0-3]|0?[1-9])(?::([0-5]\d))?\s*(am|pm)?\s*(?:-|–|—|to)\s*(1\d|2[0-3]|0?[1-9])(?::([0-5]\d))?\s*(am|pm)?\b/i);
  if (rangeMatch) {
    const aH = Number(rangeMatch[1]), bH = Number(rangeMatch[4]);
    const aM = Number(rangeMatch[2] || 0), bM = Number(rangeMatch[5] || 0);
    const aAp = (rangeMatch[3] || '').toLowerCase(), bAp = (rangeMatch[6] || '').toLowerCase();
    // A bare "1-2" is too vague to be a time range.
    if (aAp || bAp || rangeMatch[2] || rangeMatch[5]) {
      const toM = (h, m, ap) => { let hh = h % 24; if (ap === 'pm' && hh < 12) hh += 12; if (ap === 'am' && hh === 12) hh = 0; return hh * 60 + m; };
      let a = toM(aH, aM, aAp || bAp);
      let b = toM(bH, bM, bAp || aAp);
      if (b <= a && !aAp && bAp === 'pm') a = toM(aH, aM, 'am');
      if (b <= a && !aAp && !bAp && aH <= 12 && bH <= 12) b += 12 * 60;
      time = `${pad2(Math.floor(a / 60))}:${pad2(a % 60)}`;
      if (b > a) end = `${pad2(Math.floor(b / 60))}:${pad2(b % 60)}`;
      rangeFound = true;
      text = text.replace(rangeMatch[0], ' ');
    }
  }

  // One time: 5pm, 5:30 pm, 17:00, at noon
  if (!rangeFound) {
    const timeMatch = text.match(/\b(?:at\s+|@\s*)?(1[0-2]|0?[1-9])(?::([0-5]\d))?\s*(am|pm)\b/i)
      || text.match(/\b(?:at\s+|@\s*)([01]?\d|2[0-3]):([0-5]\d)\b/i)
      || text.match(/\b(?:at\s+|@\s*)(noon|midday|midnight)\b/i);
    if (timeMatch) {
      const whole = timeMatch[0].toLowerCase();
      if (whole.includes('noon') || whole.includes('midday')) time = '12:00';
      else if (whole.includes('midnight')) time = '23:59';
      else {
        let h = Number(timeMatch[1]);
        const m = Number(timeMatch[2] || 0);
        const ampm = (timeMatch[3] || '').toLowerCase();
        if (ampm === 'pm' && h < 12) h += 12;
        if (ampm === 'am' && h === 12) h = 0;
        time = `${pad2(h)}:${pad2(m)}`;
      }
      text = text.replace(timeMatch[0], ' ');
    }
  }

  // Tidy leftover connector words and whitespace.
  let title = text.replace(/\s+/g, ' ').trim();
  title = title.replace(/\b(on|at|by|due|for)\s*$/i, '').trim();
  title = title.replace(/^[\s,;-]+|[\s,;-]+$/g, '');
  title = title.replace(/\s+(on|at|by)$/i, '').trim();
  if (!title) title = original.replace(/#\w+|!\w+/g, '').trim() || original;
  title = title.charAt(0).toUpperCase() + title.slice(1);

  return {
    title,
    due,
    time,
    end,
    category: category || inferCategory(title),
    priority: priority || 'medium'
  };
}

/* ============================================================
   DAY PLAN BLOCK — "Bio HW 1pm-2pm", "Gym 5-6pm", "Chem 45m"
   A title, an optional time range or length, and an optional #tag.
   ============================================================ */
function planClockToMins(h, m, ap) {
  let hh = Number(h) % 24;
  const mm = Number(m || 0);
  if (ap === 'pm' && hh < 12) hh += 12;
  if (ap === 'am' && hh === 12) hh = 0;
  return hh * 60 + mm;
}

export function parsePlanBlock(input, now = new Date()) {
  const original = String(input || '').trim();
  if (!original) return { title: '', start: '', end: '', mins: 30, category: 'personal' };
  let text = ` ${original} `;
  let category = null;

  text = text.replace(/#([a-z]+)/gi, (m, tag) => {
    const mapped = QUICK_CATEGORIES[tag.toLowerCase()];
    if (mapped) { category = mapped; return ' '; }
    return m;
  });

  let startMin = null;
  let endMin = null;
  let duration = 0;

  // Time range: "1pm-2pm", "1-2pm", "1:30pm – 2pm", "13:00-14:30", "from 1pm to 2pm"
  const rangeRe = /\b(?:from\s+)?(1\d|2[0-3]|0?[1-9])(?::([0-5]\d))?\s*(am|pm)?\s*(?:-|–|—|to)\s*(1\d|2[0-3]|0?[1-9])(?::([0-5]\d))?\s*(am|pm)?\b/i;
  text = text.replace(rangeRe, (whole, h1, m1, ap1, h2, m2, ap2) => {
    const aH = Number(h1), bH = Number(h2);
    const aM = Number(m1 || 0), bM = Number(m2 || 0);
    const aAp = ap1 ? ap1.toLowerCase() : '';
    const bAp = ap2 ? ap2.toLowerCase() : '';
    // A bare "1-2" is too vague to be a time range.
    if (!aAp && !bAp && aH <= 12 && bH <= 12 && !m1 && !m2) return whole;
    let a = planClockToMins(aH, aM, aAp || bAp);
    let b = planClockToMins(bH, bM, bAp || aAp);
    // "11-1pm" means 11 AM to 1 PM, not 11 PM.
    if (b <= a && !aAp && bAp === 'pm') a = planClockToMins(aH, aM, 'am');
    // Bare "12:30-1:30" or "9:00-10:00": a smaller end hour means the afternoon.
    if (b <= a && !aAp && !bAp && aH <= 12 && bH <= 12) b += 12 * 60;
    // A range that runs past midnight ("11pm-1am"): keep the start and the rest of today.
    if (b <= a) { startMin = a; endMin = null; duration = 30; return ' '; }
    if (a < 0 || b > 1439) return whole;
    startMin = a;
    endMin = b;
    return ' ';
  });

  // Length: "1.5h", "2h30m", "2 hours", "45m", "30 min". Used as the end when a start is given.
  text = text.replace(/\b(?:for\s+)?(\d+)\s*(?:hours?|hrs?|h)\s*(\d+)\s*(?:minutes?|mins?|m)\b/gi, (m, h, mn) => { duration += Number(h) * 60 + Number(mn); return ' '; });
  text = text.replace(/\b(?:for\s+)?(\d+(?:\.\d+)?)\s*(?:hours?|hrs?|h)\b/gi, (m, v) => { duration += Number(v) * 60; return ' '; });
  text = text.replace(/\b(?:for\s+)?(\d+)\s*(?:minutes?|mins?|m)\b/gi, (m, v) => { duration += Number(v); return ' '; });

  // One time only: "Bio HW at 1pm", "Bio HW 1pm", "Bio HW at 13:00", "Bio HW 13:00".
  if (startMin == null) {
    const t12 = text.match(/\b(?:at\s+|@\s*|from\s+)?(1[0-2]|0?[1-9])(?::([0-5]\d))?\s*(am|pm)\b/i);
    const t24 = t12 ? null
      : (text.match(/\b(?:at\s+|@\s*|from\s+)([01]?\d|2[0-3]):([0-5]\d)\b/i) || text.match(/\b([01]?\d|2[0-3]):([0-5]\d)\b/));
    if (t12) {
      startMin = planClockToMins(t12[1], t12[2], t12[3].toLowerCase());
      text = text.replace(t12[0], ' ');
    } else if (t24) {
      startMin = Number(t24[1]) * 60 + Number(t24[2]);
      text = text.replace(t24[0], ' ');
    }
  }

  let start = '';
  let end = '';
  let mins = 0;
  if (startMin != null) {
    startMin = Math.max(0, Math.min(1439, Math.round(startMin)));
    if (startMin >= 1439) startMin = null;
  }
  if (startMin != null) {
    if (endMin == null) endMin = startMin + (duration > 0 ? Math.round(duration) : 30);
    if (endMin <= startMin) endMin = startMin + 30;
    endMin = Math.min(1439, Math.round(endMin));
    start = minutesToTime(startMin);
    end = minutesToTime(endMin);
    mins = endMin - startMin;
  } else {
    mins = Math.max(5, Math.min(600, Math.round(duration) || 30));
  }

  let title = text.replace(/\s+/g, ' ').trim().replace(/\(\s*\)|\[\s*\]|\{\s*\}/g, ' ');
  for (let i = 0; i < 2; i++) {
    title = title.replace(/\s+/g, ' ').trim();
    title = title.replace(/^[\s,;:–—\-|/·]+|[\s,;:–—\-|/·]+$/g, '');
    title = title.replace(/^(?:from|at|for|on|by|and|to)\s+/i, '').replace(/\s+(?:from|at|for|on|by|and|to)$/i, '').trim();
  }
  if (!title) title = start ? 'Block' : '';
  if (title) title = title.charAt(0).toUpperCase() + title.slice(1);

  return { title, start, end, mins, category: category || inferCategory(title || '') };
}

/* ============================================================
   FLASHCARD BULK IMPORT — "front | back" lines
   ============================================================ */
function cleanCardSide(value) {
  let s = String(value || '').replace(/\s+/g, ' ').trim();
  if (s.length >= 2 && s.startsWith('"') && s.endsWith('"')) s = s.slice(1, -1).replace(/""/g, '"').trim();
  return s;
}

function looksLikeCardHeader(front, back) {
  const f = front.toLowerCase(), b = back.toLowerCase();
  return ['front', 'question', 'term', 'prompt', 'q'].includes(f) && ['back', 'answer', 'definition', 'response', 'a'].includes(b);
}

/** Read pasted flashcard lines. Each card is "front | back" or "front<TAB>back".
 *  Returns { cards, skipped }. A first-line header like "Front | Back" is ignored. */
export function parseCardImport(input, limit = 500) {
  const maxCards = Math.max(1, Math.min(1000, Number(limit) || 500));
  const lines = String(input || '').replace(/\r\n?/g, '\n').split('\n');
  const cards = [];
  let skipped = 0;
  for (const raw of lines) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    let sep = line.indexOf('|');
    if (sep < 0) sep = line.indexOf('\t');
    if (sep < 0) { skipped += 1; continue; }
    const front = cleanCardSide(line.slice(0, sep));
    const back = cleanCardSide(line.slice(sep + 1));
    if (!front || !back) { skipped += 1; continue; }
    if (!cards.length && looksLikeCardHeader(front, back)) continue;
    cards.push({ front: front.slice(0, 300), back: back.slice(0, 600) });
    if (cards.length >= maxCards) break;
  }
  return { cards, skipped };
}

/* ============================================================
   WORKOUT FILE IMPORT
   ============================================================ */
function slugKey(s) {
  return String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '');
}

function findCol(headers, candidates) {
  const normalized = headers.map(slugKey);
  for (const c of candidates) {
    const idx = normalized.indexOf(slugKey(c));
    if (idx >= 0) return idx;
  }
  for (const c of candidates) {
    const key = slugKey(c);
    const idx = normalized.findIndex((h) => h === key || h.startsWith(key) || h.endsWith(key));
    if (idx >= 0) return idx;
  }
  return -1;
}

export function normalizeImportDate(value, now = new Date()) {
  if (value === null || value === undefined || value === '') return todayKey();
  if (value instanceof Date && !Number.isNaN(value.getTime())) return dateKey(value);
  if (typeof value === 'number' && value > 1000000000) {
    const ms = value < 100000000000 ? value * 1000 : value;
    const d = new Date(ms);
    if (!Number.isNaN(d.getTime())) return dateKey(d);
  }
  const raw = String(value).trim();
  if (!raw) return todayKey();
  if (/^(today|now)$/i.test(raw)) return todayKey();
  if (/^yesterday$/i.test(raw)) return dateKey(addDays(now, -1));

  let m = raw.match(/(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
  if (m) {
    const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12);
    if (!Number.isNaN(d.getTime())) return dateKey(d);
  }
  m = raw.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})/);
  if (m) {
    let a = Number(m[1]), b = Number(m[2]);
    let y = Number(m[3]); if (y < 100) y += 2000;
    // 25/12/2026 is clearly day-first; 12/25/2026 is month-first; ambiguous defaults to month-first.
    let month, day;
    if (a > 12 && b <= 12) { day = a; month = b; }
    else { month = a; day = b; }
    const d = new Date(y, month - 1, day, 12);
    if (!Number.isNaN(d.getTime()) && d.getMonth() === month - 1) return dateKey(d);
  }
  const parsed = new Date(raw);
  if (!Number.isNaN(parsed.getTime())) return dateKey(parsed);
  // "20 Dec 2026" style
  const m2 = raw.match(/(\d{1,2})\s+([A-Za-z]{3,9})\s+(\d{4})/);
  if (m2) {
    const mon = MONTH_NAMES[m2[2].toLowerCase().slice(0, 3)] ?? MONTH_NAMES[m2[2].toLowerCase()];
    if (mon !== undefined) return dateKey(new Date(Number(m2[3]), mon, Number(m2[1]), 12));
  }
  return todayKey();
}

function durationMinutesBetween(start, end) {
  if (!start || !end) return 0;
  const a = new Date(start), b = new Date(end);
  if (Number.isNaN(a.getTime()) || Number.isNaN(b.getTime())) return 0;
  const mins = Math.round((b - a) / 60000);
  return mins > 0 && mins < 600 ? mins : 0;
}

function toKg(value, unitHint = 'kg') {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) return 0;
  if (unitHint === 'lb') return round(n * 0.45359237, 2);
  return round(n, 2);
}

function detectWorkoutType(name = '', exercises = [], notes = '') {
  const hay = `${name} ${notes} ${exercises.map((e) => e.name).join(' ')}`.toLowerCase();
  if (/\b(run|jog|cycle|bike|swim|row|cardio|5k|10k|sprint|treadmill|elliptical|hike|walk)\b/.test(hay) && !/bench|squat|deadlift/.test(hay)) return 'Cardio';
  if (/\b(yoga|mobility|stretch|pilates|foam roll|flexibility)\b/.test(hay) && !/bench|squat|deadlift|press/.test(hay)) return 'Mobility';
  return 'Strength';
}

function cleanExerciseName(name) {
  return String(name || '').replace(/\s+/g, ' ').trim().slice(0, 80);
}

function makeSets(count, reps, weight) {
  const c = clamp(Math.round(Number(count) || 1), 1, 30);
  const r = clamp(Math.round(Number(reps) || 0), 0, 999);
  const w = Math.max(0, Number(weight) || 0);
  if (r <= 0 && w <= 0) return [];
  return Array.from({ length: c }, () => ({ reps: r, weight: w }));
}

function finalizeImportedWorkout(raw) {
  const exercises = (raw.exercises || [])
    .map((ex) => {
      const name = cleanExerciseName(ex.name);
      if (!name) return null;
      const sets = (ex.sets || [])
        .map((s) => ({ reps: clamp(Math.round(Number(s.reps) || 0), 0, 999), weight: Math.max(0, round(Number(s.weight) || 0, 2)) }))
        .filter((s) => s.reps > 0 || s.weight > 0)
        .slice(0, 30);
      if (!sets.length && !ex.detail) return null;
      return { name, sets, ...(ex.detail ? { detail: String(ex.detail).slice(0, 80) } : {}) };
    })
    .filter(Boolean)
    .slice(0, 40);
  if (!exercises.length) return null;
  const date = raw.date && /^\d{4}-\d{2}-\d{2}$/.test(raw.date) ? raw.date : normalizeImportDate(raw.date);
  const name = String(raw.name || '').replace(/\s+/g, ' ').trim().slice(0, 80) || 'Imported workout';
  const type = ['Strength', 'Cardio', 'Mobility', 'Sports', 'Other'].includes(raw.type) ? raw.type : detectWorkoutType(name, exercises, raw.notes || '');
  return {
    id: uid('w'),
    name,
    type,
    date,
    durationMin: clamp(Math.round(Number(raw.durationMin) || 0), 0, 600),
    notes: String(raw.notes || '').trim().slice(0, 600),
    exercises,
    source: 'imported',
    importedFrom: raw.importedFrom ? String(raw.importedFrom).slice(0, 120) : '',
    importedAt: Date.now()
  };
}

function parseDelimited(text) {
  const firstLine = text.split(/\r?\n/).find((l) => l.trim()) || '';
  const candidates = [',', '\t', ';'];
  let delimiter = ',';
  let best = -1;
  for (const d of candidates) {
    const count = firstLine.split(d).length;
    if (count > best) { best = count; delimiter = d; }
  }
  const rows = [];
  let row = [], cell = '', inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') { cell += '"'; i++; } else inQuotes = false;
      } else cell += ch;
    } else if (ch === '"') inQuotes = true;
    else if (ch === delimiter) { row.push(cell); cell = ''; }
    else if (ch === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
    else if (ch === '\r') { /* skip */ }
    else cell += ch;
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  return rows.map((r) => r.map((c) => c.trim())).filter((r) => r.some((c) => c !== ''));
}

function parseCsvWorkouts(text, fileName, now = new Date()) {
  const rows = parseDelimited(text);
  if (rows.length < 2) throw new Error('This file has no workout rows to read.');
  const headers = rows[0];
  const body = rows.slice(1);

  const dateIdx = findCol(headers, ['start_time', 'date', 'start date', 'workout_date', 'startdate', 'datetime', 'timestamp', 'finished', 'end_time']);
  const endIdx = findCol(headers, ['end_time', 'end date', 'enddate', 'finished']);
  const exerciseIdx = findCol(headers, ['exercise_title', 'exercise title', 'exercise name', 'exercise_name', 'exercise', 'movement']);
  let titleIdx = findCol(headers, ['workout name', 'workout_name', 'workout title', 'workout_title', 'workout', 'title', 'routine name', 'routine_name', 'session name', 'name']);
  // A plain "name" column often means Exercise Name. Do not use that (or a notes column) as the workout title.
  if (titleIdx >= 0 && (titleIdx === exerciseIdx || /note|desc|comment/.test(slugKey(headers[titleIdx])))) titleIdx = -1;
  const repsIdx = findCol(headers, ['reps', 'rep', 'repetitions']);
  const weightKgIdx = findCol(headers, ['weight_kg', 'weight kg', 'weightkg']);
  const weightLbIdx = findCol(headers, ['weight_lbs', 'weight lbs', 'weightlb', 'weight lb']);
  const weightIdx = weightKgIdx >= 0 ? weightKgIdx : weightLbIdx >= 0 ? weightLbIdx : findCol(headers, ['weight', 'load']);
  const weightHint = weightKgIdx >= 0 ? 'kg' : weightLbIdx >= 0 ? 'lb' : 'kg';
  const setsCountIdx = findCol(headers, ['sets', 'set_count', 'set count', 'number of sets']);
  let setOrderIdx = findCol(headers, ['set_index', 'set index', 'set order', 'set_order', 'set number', 'set_no', 'setno', 'set_num', 'setnum']);
  if (setOrderIdx < 0) setOrderIdx = headers.map(slugKey).indexOf('set');
  const durationSecIdx = findCol(headers, ['duration_seconds', 'duration seconds', 'duration (sec)', 'duration (secs)', 'duration_sec', 'duration_secs', 'durationsec', 'seconds', 'secs']);
  let durationMinIdx = findCol(headers, ['duration_min', 'duration_minutes', 'duration minutes', 'duration (min)', 'duration (mins)', 'duration_mins', 'minutes', 'mins']);
  // Only treat a bare "duration" column as minutes when no seconds column exists.
  if (durationMinIdx < 0 && durationSecIdx < 0) durationMinIdx = findCol(headers, ['duration']);
  const notesIdx = findCol(headers, ['description', 'notes', 'note', 'comment', 'comments']);
  const typeIdx = findCol(headers, ['workout_type', 'workout type', 'type', 'activity type']);

  if (exerciseIdx < 0 && repsIdx < 0 && weightIdx < 0) {
    throw new Error('Could not find exercise columns. Use a header row with columns such as Date, Workout Name, Exercise Name, Sets, Reps and Weight.');
  }

  const groups = new Map();

  body.forEach((cols, rowIndex) => {
    const cell = (idx) => (idx >= 0 ? (cols[idx] ?? '').trim() : '');
    const rawDate = cell(dateIdx);
    const rawTitle = cell(titleIdx);
    const exercise = cleanExerciseName(cell(exerciseIdx));
    if (dateIdx < 0 && titleIdx < 0 && !exercise) return;

    const date = normalizeImportDate(rawDate, now);
    const title = rawTitle || (exercise ? '' : 'Imported workout');
    const key = (dateIdx >= 0 ? rawDate || date : date) + '||' + (title || '');
    if (!groups.has(key)) {
      groups.set(key, {
        name: title || 'Imported workout', date, notes: '', exercises: [], exerciseMap: new Map(),
        start: rawDate, end: cell(endIdx), durationMin: 0, type: ''
      });
    }
    const g = groups.get(key);
    if (!g.name || g.name === 'Imported workout') g.name = title || g.name;
    if (!g.notes && cell(notesIdx)) g.notes = cell(notesIdx);
    if (dateIdx >= 0 && cell(endIdx)) { g.start = rawDate; g.end = cell(endIdx); }
    if (!g.type && cell(typeIdx)) g.type = cell(typeIdx);

    if (exercise) {
      const exKey = exercise.toLowerCase();
      if (!g.exerciseMap.has(exKey)) {
        const ex = { name: exercise, sets: [] };
        g.exerciseMap.set(exKey, ex);
        g.exercises.push(ex);
      }
      const ex = g.exerciseMap.get(exKey);
      const reps = Number(cell(repsIdx)) || 0;
      const weightRaw = Number(cell(weightIdx)) || 0;
      const weight = toKg(weightRaw, weightHint);
      const setsCount = setsCountIdx >= 0 ? Number(cell(setsCountIdx)) || 1 : 0;
      const perSet = setOrderIdx >= 0 || !setsCount || setsCount <= 1;

      if (setsCountIdx >= 0 && setsCount > 1 && reps > 0 && setOrderIdx < 0) {
        ex.sets.push(...makeSets(setsCount, reps, weight));
      } else if (perSet && (reps > 0 || weight > 0)) {
        ex.sets.push({ reps, weight });
      } else if (!perSet && reps > 0) {
        ex.sets.push(...makeSets(1, reps, weight));
      }

      const durSec = durationSecIdx >= 0 ? Number(cell(durationSecIdx)) || 0 : 0;
      const durMin = durationSecIdx >= 0 ? durSec / 60 : (durationMinIdx >= 0 ? Number(cell(durationMinIdx)) || 0 : 0);
      if (durMin > 0) g.durationMin = Math.max(g.durationMin || 0, durMin);
    }
  });

  const workouts = [];
  for (const g of groups.values()) {
    const between = durationMinutesBetween(g.start, g.end);
    const durationMin = between || Math.round(g.durationMin || 0);
    // Attach a detail to empty exercises that had duration rows.
    for (const ex of g.exercises) {
      if (!ex.sets.length && !ex.detail) ex.detail = durationMin ? `${durationMin} min effort` : 'Logged effort';
    }
    const w = finalizeImportedWorkout({
      name: g.name || g.exercises[0]?.name || 'Imported workout', date: g.date, durationMin, notes: g.notes,
      type: g.type, exercises: g.exercises, importedFrom: fileName
    });
    if (w) workouts.push(w);
  }
  if (!workouts.length) throw new Error('No workouts with exercises were found in this file.');
  return workouts.slice(0, 100);
}

function normalizeJsonExercise(item) {
  if (typeof item === 'string') return parseExerciseText(item)?.exercise || null;
  if (!item || typeof item !== 'object') return null;
  const name = item.name || item.exercise || item.exercise_title || item.exerciseName || item.title;
  if (!name) return null;
  let sets = [];
  if (Array.isArray(item.sets)) {
    sets = item.sets.map((s) => {
      if (typeof s === 'number') return { reps: s, weight: 0 };
      const weightRaw = s.weight_kg ?? s.weightKg ?? s.weight ?? s.load ?? 0;
      const unit = s.weight_lbs !== undefined ? 'lb' : s.unit === 'lb' || s.unit === 'lbs' ? 'lb' : 'kg';
      return { reps: Number(s.reps ?? s.repetitions ?? 0) || 0, weight: toKg(s.weight_lbs ?? weightRaw, unit) };
    });
  } else {
    const count = Number(item.sets ?? item.setCount ?? item.sets_count ?? 1) || 1;
    const reps = Number(item.reps ?? item.repetitions ?? 0) || 0;
    const unit = item.unit === 'lb' || item.unit === 'lbs' || item.weight_lbs !== undefined ? 'lb' : 'kg';
    const weight = toKg(item.weight_lbs ?? item.weight_kg ?? item.weightKg ?? item.weight ?? item.load ?? 0, unit);
    sets = makeSets(count, reps, weight);
  }
  const detail = item.detail || item.note || '';
  return { name, sets, ...(sets.length ? {} : { detail: detail || 'Logged effort' }) };
}

function parseJsonWorkouts(text, fileName, now = new Date()) {
  let parsed;
  try { parsed = JSON.parse(text); } catch { throw new Error('This JSON file could not be read. Check that it is valid JSON.'); }
  let list = null;
  if (Array.isArray(parsed)) list = parsed;
  else if (parsed && typeof parsed === 'object') {
    if (Array.isArray(parsed.workouts)) list = parsed.workouts;
    else if (Array.isArray(parsed.data)) list = parsed.data;
    else if (parsed.state && Array.isArray(parsed.state.workouts)) list = parsed.state.workouts;
    else if (parsed.name || parsed.title) list = [parsed];
  }
  if (!Array.isArray(list)) throw new Error('No workouts list was found in this JSON file. Try an array of workouts or { "workouts": [...] }.');
  const workouts = [];
  for (const item of list.slice(0, 200)) {
    if (!item || typeof item !== 'object') continue;
    const rawExercises = item.exercises || item.exercise_list || item.lifts || [];
    const exercises = (Array.isArray(rawExercises) ? rawExercises : []).map(normalizeJsonExercise).filter(Boolean);
    if (!exercises.length) continue;
    const date = normalizeImportDate(item.date || item.start_time || item.startTime || item.workout_date || item.created_at, now);
    let durationMin = Number(item.durationMin ?? item.duration_minutes ?? item.duration_min ?? item.minutes ?? 0) || 0;
    if (!durationMin && item.duration_seconds) durationMin = Number(item.duration_seconds) / 60;
    if (!durationMin && item.duration && typeof item.duration === 'string') {
      const h = item.duration.match(/(\d+)\s*h/i), m = item.duration.match(/(\d+)\s*m/i);
      durationMin = (h ? Number(h[1]) * 60 : 0) + (m ? Number(m[1]) : 0);
    }
    const w = finalizeImportedWorkout({
      name: item.name || item.title || item.workout_name, date, durationMin,
      notes: item.notes || item.description || '', type: item.type,
      exercises, importedFrom: fileName
    });
    if (w) workouts.push(w);
  }
  if (!workouts.length) throw new Error('No workouts with exercises were found in this JSON file.');
  return workouts.slice(0, 100);
}

export function parseExerciseText(line) {
  const cleaned = String(line || '').replace(/^[\s•\-*]+/, '').trim();
  if (!cleaned) return null;
  // Bench Press 3x8 @ 60kg  |  Squat: 4 x 6 80 kg  |  Push-Up 3x12
  const m = cleaned.match(/^(.+?)[\s:–—-]+(\d{1,2})\s*[x×]\s*(\d{1,3})(?:\s*[-–]\s*\d{1,3})?(?:\s*(?:@|at)?\s*(\d+(?:\.\d+)?)\s*(kg|kgs|lbs?|lb)?)?\s*$/i);
  if (m) {
    const name = m[1].trim().replace(/[\s:–—-]+$/, '');
    const unit = (m[5] || 'kg').toLowerCase().startsWith('lb') ? 'lb' : 'kg';
    const weight = toKg(Number(m[4]) || 0, unit);
    return { kind: 'exercise', exercise: { name: cleanExerciseName(name), sets: makeSets(Number(m[2]), Number(m[3]), weight) } };
  }
  // Cardio: "Easy run 30 min" or "Cycling 12 km"
  const c = cleaned.match(/^(.+?)[\s:–—-]+(\d+(?:\.\d+)?)\s*(min|mins|minutes|km|mi|miles?)\s*$/i);
  if (c) {
    const unit = c[3].toLowerCase();
    const isTime = unit.startsWith('min');
    return {
      kind: 'exercise',
      exercise: {
        name: cleanExerciseName(c[1]),
        sets: [],
        detail: isTime ? `${Number(c[2])} min` : `${Number(c[2])} ${c[3]}`,
        durationMin: isTime ? Number(c[2]) : 0
      }
    };
  }
  return null;
}

function parseTextWorkouts(text, fileName, now = new Date()) {
  const lines = text.split(/\r?\n/);
  const sections = [];
  let current = { name: '', date: null, notes: [], exercises: [], durationMin: 0 };

  const pushCurrent = () => {
    if (current.exercises.length || current.name) sections.push(current);
    current = { name: '', date: null, notes: [], exercises: [], durationMin: 0 };
  };

  const readHeaderMeta = (line) => {
    let rest = line.replace(/^[#>*\-\s]+/, '').replace(/:$/, '').trim();
    let date = null, durationMin = 0;
    const iso = rest.match(/\b(\d{4}-\d{2}-\d{2})\b/);
    if (iso) { date = iso[1]; rest = rest.replace(iso[0], ''); }
    else {
      const slash = rest.match(/\b(\d{1,2}\/\d{1,2}(?:\/\d{2,4})?)\b/);
      if (slash) { date = normalizeImportDate(slash[1], now); rest = rest.replace(slash[0], ''); }
      else {
        const word = rest.match(/\b(today|yesterday)\b/i);
        if (word) { date = normalizeImportDate(word[1], now); rest = rest.replace(word[0], ' '); }
      }
    }
    const dur = rest.match(/\b(\d{1,3})\s*(?:min|mins|minutes)\b/i);
    if (dur) { durationMin = Number(dur[1]); rest = rest.replace(dur[0], ' '); }
    rest = rest.replace(/\s*[-–—|,]\s*$/g, '').replace(/^[-–—|,]\s*/g, '').replace(/\s+/g, ' ').trim();
    return { name: rest, date, durationMin };
  };

  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    if (/^note[s]?\s*:/i.test(line)) { current.notes.push(line.replace(/^note[s]?\s*:/i, '').trim()); continue; }
    if (/^date\s*:/i.test(line)) { current.date = normalizeImportDate(line.replace(/^date\s*:/i, '').trim(), now); continue; }
    if (/^duration\s*:/i.test(line)) {
      const d = line.match(/(\d{1,3})/); if (d) current.durationMin = Number(d[1]); continue;
    }
    if (/^workout\s*:/i.test(line)) {
      if (current.exercises.length) pushCurrent();
      const meta = readHeaderMeta(line.replace(/^workout\s*:/i, '').trim());
      current.name = meta.name || 'Uploaded workout'; current.date = meta.date || current.date; current.durationMin = meta.durationMin || current.durationMin;
      continue;
    }
    const parsed = parseExerciseText(line);
    if (parsed?.exercise) {
      current.exercises.push(parsed.exercise);
      if (parsed.exercise.durationMin) current.durationMin = Math.max(current.durationMin, parsed.exercise.durationMin);
      continue;
    }
    // A heading, hashtag line or anything that isn't an exercise starts a new workout section.
    if (!current.exercises.length) {
      const meta = readHeaderMeta(line);
      current.name = meta.name || current.name; current.date = meta.date || current.date; current.durationMin = meta.durationMin || current.durationMin;
    } else {
      pushCurrent();
      const meta = readHeaderMeta(line);
      current.name = meta.name || 'Uploaded workout'; current.date = meta.date; current.durationMin = meta.durationMin;
    }
  }
  pushCurrent();

  const workouts = [];
  for (const sec of sections) {
    if (!sec.exercises.length) continue;
    const w = finalizeImportedWorkout({
      name: sec.name || 'Uploaded workout', date: sec.date || todayKey(), durationMin: sec.durationMin,
      notes: sec.notes.join(' '), exercises: sec.exercises, importedFrom: fileName
    });
    if (w) workouts.push(w);
  }
  if (!workouts.length) throw new Error('No exercises were found. Try lines like “Bench Press 3x8 60kg” or upload a CSV export.');
  return workouts.slice(0, 100);
}

// Main entry: returns { workouts, format } or throws a friendly Error.
export function parseWorkoutFile(fileName, text) {
  const name = String(fileName || 'workout');
  const ext = (name.split('.').pop() || '').toLowerCase();
  const body = String(text || '').replace(/^\uFEFF/, '');
  if (!body.trim()) throw new Error('This file is empty.');
  if (body.length > 2_000_000) throw new Error('This file is larger than 2 MB. Please import a smaller file.');
  const trimmed = body.trim();
  let workouts, format;
  if (ext === 'json' || (trimmed.startsWith('[') || trimmed.startsWith('{'))) {
    if (ext === 'csv' || ext === 'tsv') { workouts = parseCsvWorkouts(body, name); format = 'CSV'; }
    else { workouts = parseJsonWorkouts(trimmed, name); format = 'JSON'; }
  } else if (ext === 'csv' || ext === 'tsv') {
    workouts = parseCsvWorkouts(body, name); format = 'CSV';
  } else if (ext === 'txt' || ext === 'md' || ext === 'text' || ext === 'log') {
    workouts = parseTextWorkouts(body, name); format = 'text';
  } else {
    // Unknown extension: guess from content so pasted exports still work.
    const looksCsv = trimmed.split(/\r?\n/)[0].split(',').length >= 3;
    workouts = looksCsv ? parseCsvWorkouts(body, name) : parseTextWorkouts(body, name);
    format = looksCsv ? 'CSV' : 'text';
  }
  if (!workouts.length) throw new Error('No workouts could be read from this file.');
  return { workouts, format };
}

export function sampleWorkoutCsv() {
  const add = (n) => dateKey(addDays(new Date(), n));
  return [
    'Date,Workout Name,Exercise Name,Set Order,Weight,Reps,Notes',
    `${add(-1)},Upper Body,Bench Press,1,50,6,`,
    `${add(-1)},Upper Body,Bench Press,2,50,6,`,
    `${add(-1)},Upper Body,Bench Press,3,50,6,`,
    `${add(-1)},Upper Body,Barbell Row,1,45,8,`,
    `${add(-1)},Upper Body,Barbell Row,2,45,8,`,
    `${add(-2)},Evening Run,Easy run,1,,0,30 min easy`,
    `${add(-4)},Lower Body,Back Squat,1,75,6,`,
    `${add(-4)},Lower Body,Back Squat,2,75,6,`,
    `${add(-4)},Lower Body,Romanian Deadlift,1,60,10,`
  ].join('\n');
}
