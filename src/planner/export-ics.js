// Meadow Planner — calendar export in iCalendar (.ics) format.
// The file can be opened in Apple Calendar, Google Calendar, Outlook and most
// other calendar apps. It is a one-time copy of the events in this planner.
import { addDays, CATEGORY_META, dateKey, minutesToTime, timeToMinutes } from './core.js';

function pad(n, width = 2) { return String(n).padStart(width, '0'); }
function icsDay(key) { return String(key || '').slice(0, 10).replace(/-/g, ''); }
function icsLocal(day, time) { return `${icsDay(day)}T${String(time || '00:00').replace(':', '')}00`; }
function utcStamp(now) {
  const d = now instanceof Date && !Number.isNaN(now.getTime()) ? now : new Date();
  return `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}Z`;
}

/** Accept only real times like "9:00" or "09:00" and return "HH:MM" (or ""). */
function normTime(value) {
  const m = /^(\d{1,2}):([0-5]\d)$/.exec(String(value || '').trim());
  if (!m) return '';
  const hour = Number(m[1]);
  if (hour > 23) return '';
  return `${pad(hour)}:${m[2]}`;
}

/** Turn an item id into a safe, unique-ish UID part. Percent-encoding keeps
 *  ids that differ only in punctuation ("e,d" and "ed") apart. */
function uidPart(id, index) {
  const raw = String(id ?? '').trim();
  if (!raw) return `event-${index + 1}`;
  try { return encodeURIComponent(raw).slice(0, 160) || `event-${index + 1}`; }
  catch { return `event-${index + 1}`; }
}

/** Escape a text value for iCalendar (backslash, new lines, commas, semicolons). */
export function icsEscape(value) {
  return String(value ?? '')
    .replace(/\\/g, '\\\\')
    .replace(/\r\n|\r|\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}

/** Fold one content line at 75 octets (UTF-8), as the iCalendar format asks.
 *  Continuation lines start with one space. Never splits inside a character. */
export function foldIcsLine(line) {
  const text = String(line ?? '');
  if (typeof TextEncoder === 'undefined') return text;
  const enc = new TextEncoder();
  if (enc.encode(text).length <= 75) return text;
  const parts = [];
  let current = '';
  let bytes = 0;
  for (const ch of text) {
    const size = enc.encode(ch).length;
    const max = parts.length === 0 ? 75 : 74; // continuation lines have a leading space
    if (bytes + size > max) { parts.push(current); current = ''; bytes = 0; }
    current += ch;
    bytes += size;
  }
  if (current) parts.push(current);
  return parts.map((part, i) => (i === 0 ? part : ` ${part}`)).join('\r\n');
}

export function calendarFileName(now = new Date()) {
  return `meadow-calendar-${dateKey(now)}.ics`;
}

/** Build an .ics file from the planner's calendar events. Timed events keep
 *  local (floating) times; all-day events use whole dates. */
export function buildCalendarIcs(state, now = new Date()) {
  const events = (state?.events || [])
    .filter((e) => e && e.title && /^\d{4}-\d{2}-\d{2}$/.test(String(e.date || '')))
    .slice()
    .sort((a, b) => `${a.date}T${a.start || '00:00'}`.localeCompare(`${b.date}T${b.start || '00:00'}`) || String(a.title).localeCompare(String(b.title)));
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Meadow Planner//Calendar Export//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'X-WR-CALNAME:Meadow Planner'
  ];
  const stamp = utcStamp(now);
  const usedUids = new Set();
  events.forEach((ev, index) => {
    lines.push('BEGIN:VEVENT');
    const base = uidPart(ev.id, index);
    let uid = base;
    let suffix = 2;
    while (usedUids.has(uid)) { uid = `${base}-${suffix}`; suffix += 1; }
    usedUids.add(uid);
    lines.push(`UID:${uid}@meadowplanner`);
    lines.push(`DTSTAMP:${stamp}`);
    const start = normTime(ev.start);
    if (start) {
      // No end, a bad end, or an end before the start gets a short 30-minute block.
      // An end of 00:00 after a start time means midnight at the end of that day.
      let end = normTime(ev.end);
      let endDay = ev.date;
      if (end === '00:00' && start !== '00:00') {
        endDay = dateKey(addDays(ev.date, 1));
      } else if (!end || timeToMinutes(end) <= timeToMinutes(start)) {
        end = minutesToTime(Math.min(23 * 60 + 59, timeToMinutes(start) + 30));
        if (timeToMinutes(end) <= timeToMinutes(start)) end = '';
      }
      lines.push(`DTSTART:${icsLocal(ev.date, start)}`);
      if (end) lines.push(`DTEND:${icsLocal(endDay, end)}`);
    } else {
      // No start time (or a time we cannot read): send it as an all-day event.
      lines.push(`DTSTART;VALUE=DATE:${icsDay(ev.date)}`);
      lines.push(`DTEND;VALUE=DATE:${icsDay(dateKey(addDays(ev.date, 1)))}`);
    }
    lines.push(`SUMMARY:${icsEscape(ev.title)}`);
    if (ev.location) lines.push(`LOCATION:${icsEscape(ev.location)}`);
    if (ev.notes) lines.push(`DESCRIPTION:${icsEscape(ev.notes)}`);
    const meta = CATEGORY_META[ev.category];
    if (meta?.label) lines.push(`CATEGORIES:${icsEscape(meta.label)}`);
    lines.push('END:VEVENT');
  });
  lines.push('END:VCALENDAR');
  return lines.map(foldIcsLine).join('\r\n') + '\r\n';
}
