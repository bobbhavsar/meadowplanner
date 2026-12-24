// Meadow Planner — read events from a calendar .ics file.
// Pure functions: give it text, get back clean event drafts. Recurring events
// are added once (the first date in the file); later repeats stay in the
// original calendar app. Nothing here touches the DOM or the network.

const CATEGORY_RULES = [
  { category: 'class', test: /\b(class|lecture|seminar|lab|workshop|course|tutorial|orientation)\b/i },
  { category: 'study', test: /\b(study|focus|deep work|exam|quiz|homework|assignment|essay|revision|library|tutoring)\b/i },
  { category: 'gym', test: /\b(gym|workout|run|running|yoga|pilates|training|practice|spin|cycling|swim|fitness)\b/i },
  { category: 'health', test: /\b(doctor|dentist|therapy|therapist|checkup|check-up|clinic|vaccine|appointment|meditation|wellness)\b/i },
  { category: 'admin', test: /\b(meeting|call|deadline|payment|due|renew|interview|standup|stand-up|review|1:1|one-on-one)\b/i }
];

function inferCategory(title) {
  const text = String(title || '');
  for (const rule of CATEGORY_RULES) if (rule.test.test(text)) return rule.category;
  return 'personal';
}

function cleanText(value) {
  return String(value || '').replace(/\\([nN])/g, '\n').replace(/\\,/g, ',').replace(/\\;/g, ';').replace(/\\\\/g, '\\');
}

function oneLine(value) {
  return String(value || '').replace(/\s+/g, ' ').trim();
}

function pad2(n) { return String(n).padStart(2, '0'); }

/** Split an ICS line into its property name, params and value. */
function splitProperty(line) {
  let inQuotes = false;
  let colon = -1;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') inQuotes = !inQuotes;
    else if (ch === ':' && !inQuotes) { colon = i; break; }
  }
  if (colon < 0) return null;
  const left = line.slice(0, colon);
  const value = line.slice(colon + 1);
  const parts = [];
  let cur = '';
  inQuotes = false;
  for (const ch of left) {
    if (ch === '"') { inQuotes = !inQuotes; cur += ch; }
    else if (ch === ';' && !inQuotes) { parts.push(cur); cur = ''; }
    else cur += ch;
  }
  parts.push(cur);
  const name = String(parts.shift() || '').trim().toUpperCase();
  const params = {};
  for (const part of parts) {
    const eq = part.indexOf('=');
    if (eq < 0) continue;
    params[part.slice(0, eq).trim().toUpperCase()] = part.slice(eq + 1).trim().replace(/^"|"$/g, '');
  }
  return { name, params, value };
}

function validYmd(y, mo, d) {
  if (!(y >= 1000 && y <= 9999 && mo >= 1 && mo <= 12 && d >= 1 && d <= 31)) return false;
  const dt = new Date(y, mo - 1, d, 12);
  return dt.getFullYear() === y && dt.getMonth() === mo - 1 && dt.getDate() === d;
}

/** Convert a wall-clock time written in an IANA timezone (TZID) to this
 *  device's timezone. Returns null when Intl does not know the zone, so the
 *  caller can fall back to keeping the written wall-clock time. */
function zonedWallTimeToLocal(y, mo, d, h, mi, sec, tzid) {
  if (typeof Intl === 'undefined' || !Intl.DateTimeFormat) return null;
  try {
    const fmt = new Intl.DateTimeFormat('en-US', {
      timeZone: tzid, year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23'
    });
    const wall = Date.UTC(y, mo - 1, d, h, mi, sec);
    const wallAt = (instant) => {
      const parts = {};
      for (const p of fmt.formatToParts(new Date(instant))) if (p.type !== 'literal') parts[p.type] = Number(p.value);
      return Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour === 24 ? 0 : parts.hour, parts.minute, parts.second);
    };
    let instant = wall - (wallAt(wall) - wall);
    const check = wallAt(instant);
    if (check !== wall) instant -= (check - wall);
    const dt = new Date(instant);
    if (Number.isNaN(dt.getTime())) return null;
    return { date: `${dt.getFullYear()}-${pad2(dt.getMonth() + 1)}-${pad2(dt.getDate())}`, time: `${pad2(dt.getHours())}:${pad2(dt.getMinutes())}`, allDay: false };
  } catch { return null; }
}

function parseDateValue(value, params = {}) {
  const raw = String(value || '').trim();
  const dateOnly = /^(\d{4})(\d{2})(\d{2})$/.exec(raw);
  if (dateOnly) {
    const y = Number(dateOnly[1]), mo = Number(dateOnly[2]), d = Number(dateOnly[3]);
    if (!validYmd(y, mo, d)) return null;
    return { date: `${dateOnly[1]}-${dateOnly[2]}-${dateOnly[3]}`, time: '', allDay: true };
  }
  const m = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})?(Z)?$/i.exec(raw);
  if (!m) return null;
  const y = Number(m[1]), mo = Number(m[2]), d = Number(m[3]);
  const h = Number(m[4]), mi = Number(m[5]);
  if (!validYmd(y, mo, d) || h > 23 || mi > 59) return null;
  if (m[7]) {
    // UTC time: show it in the timezone of this device.
    const dt = new Date(Date.UTC(y, mo - 1, d, h, mi, Number(m[6]) || 0));
    if (Number.isNaN(dt.getTime())) return null;
    return { date: `${dt.getFullYear()}-${pad2(dt.getMonth() + 1)}-${pad2(dt.getDate())}`, time: `${pad2(dt.getHours())}:${pad2(dt.getMinutes())}`, allDay: false };
  }
  // TZID time: convert from that timezone to this device's timezone when Intl knows the zone.
  const tzid = params.TZID ? String(params.TZID).trim() : '';
  if (tzid) {
    const zoned = zonedWallTimeToLocal(y, mo, d, h, mi, Number(m[6]) || 0, tzid);
    if (zoned) return zoned;
  }
  // Floating time, or an unknown TZID: keep the written wall-clock time.
  return { date: `${m[1]}-${m[2]}-${m[3]}`, time: `${pad2(h)}:${pad2(mi)}`, allDay: false };
}

function toMinutes(time) {
  const m = /^(\d{2}):(\d{2})$/.exec(String(time || ''));
  if (!m) return null;
  return Number(m[1]) * 60 + Number(m[2]);
}

function fromMinutes(mins) {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, mins));
  return `${pad2(Math.floor(clamped / 60))}:${pad2(clamped % 60)}`;
}

function unfoldLines(text) {
  const out = [];
  for (const raw of String(text || '').replace(/^\uFEFF/, '').split(/\r\n|\r|\n/)) {
    if (/^[ \t]/.test(raw) && out.length) out[out.length - 1] += raw.slice(1);
    else out.push(raw);
  }
  return out;
}

function finalizeEvent(props) {
  const summary = oneLine(cleanText((props.SUMMARY || [])[0]?.value || ''));
  if (!summary) return { skip: true };
  const startProp = (props.DTSTART || [])[0];
  if (!startProp) return { skip: true };
  const start = parseDateValue(startProp.value, startProp.params);
  if (!start) return { skip: true };
  const endProp = (props.DTEND || [])[0];
  const end = endProp ? parseDateValue(endProp.value, endProp.params) : null;
  let endTime = '';
  if (!start.allDay) {
    const startMin = toMinutes(start.time);
    let endMin = end && !end.allDay && end.date === start.date ? toMinutes(end.time) : null;
    if (endMin == null || endMin <= startMin) endMin = Math.min(23 * 60 + 59, startMin + 60);
    endTime = fromMinutes(endMin);
  }
  const location = oneLine(cleanText((props.LOCATION || [])[0]?.value || '')).slice(0, 80);
  let notes = String(cleanText((props.DESCRIPTION || [])[0]?.value || '')).trim();
  const recurring = !!(props.RRULE && props.RRULE.length);
  if (recurring) {
    const line = 'Recurring event — added once; later repeats are not imported.';
    notes = notes ? `${notes}\n${line}` : line;
  }
  return {
    skip: false,
    recurring,
    event: {
      title: summary.slice(0, 100),
      date: start.date,
      start: start.time,
      end: endTime,
      category: inferCategory(summary),
      location,
      notes: notes.slice(0, 500)
    }
  };
}

/** Parse an .ics file. Returns { events, skipped, recurring, total }. */
export function parseIcsEvents(text, opts = {}) {
  const limit = Math.max(1, Math.min(500, Number(opts.limit) || 250));
  const lines = unfoldLines(text);
  const rawEvents = [];
  let inEvent = false;
  let skipAlarm = false;
  let props = {};

  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    const upper = line.toUpperCase();
    if (!inEvent) {
      if (upper === 'BEGIN:VEVENT') { inEvent = true; skipAlarm = false; props = {}; }
      continue;
    }
    if (upper === 'BEGIN:VALARM') { skipAlarm = true; continue; }
    if (upper === 'END:VALARM') { skipAlarm = false; continue; }
    if (upper === 'END:VEVENT') {
      rawEvents.push(props);
      inEvent = false;
      skipAlarm = false;
      props = {};
      continue;
    }
    if (skipAlarm) continue;
    if (upper.startsWith('BEGIN:')) continue;
    const prop = splitProperty(raw);
    if (!prop) continue;
    if (!props[prop.name]) props[prop.name] = [];
    if (props[prop.name].length < 4) props[prop.name].push({ value: prop.value, params: prop.params });
  }
  if (inEvent && Object.keys(props).length) rawEvents.push(props);

  let total = 0;
  let skipped = 0;
  let recurring = 0;
  const seen = new Set();
  const events = [];
  for (const rawProps of rawEvents) {
    total += 1;
    const res = finalizeEvent(rawProps);
    if (res.skip) { skipped += 1; continue; }
    const ev = res.event;
    const key = `${ev.date}|${ev.start}|${ev.title.toLowerCase()}`;
    if (seen.has(key)) { skipped += 1; continue; }
    if (events.length >= limit) { skipped += 1; continue; }
    seen.add(key);
    events.push(ev);
    if (res.recurring) recurring += 1;
  }
  return { events, skipped, recurring, total };
}
