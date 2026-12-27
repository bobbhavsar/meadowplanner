// Meadow Planner — Jarvis extra commands (no DOM): batch postpone, weekly wins,
// due-task counts, top task, weekend countdown and date lookups.
import {
  todayKey, dateKey, addDays, weekKeys, parseDateKey, fmtDate, fmtLongDate, timeLabel
} from './core.js';
import { parseQuickCapture } from './parsers.js';
import { result, cap, cleanPunct } from './jarvis-utils.js';

function fail(reply) { return result(reply, { understood: true }); }
function editResult(reply, extra = {}) { return result(reply, { changed: true, ...extra }); }
function plural(n, word) { return `${n} ${word}${Number(n) === 1 ? '' : 's'}`; }

/* True when a task was completed on the given local day (same rule as jarvis-skills). */
function doneOnDay(t, day) {
  if (!t || !t.done) return false;
  const ct = t.completedAt;
  if (typeof ct === 'number' && Number.isFinite(ct)) return dateKey(new Date(ct)) === day;
  if (typeof ct === 'string') {
    if (ct === day || t.completedOn === day) return true;
    if (ct.includes('T')) { const p = Date.parse(ct); if (Number.isFinite(p)) return dateKey(new Date(p)) === day; }
    return false;
  }
  return !ct && (t.due === day || t.completedOn === day);
}
function openTasks(state) {
  return (state.tasks || []).filter((t) => t && typeof t === 'object' && !t.done);
}
function dueKeysFor(scope, today) {
  if (scope === 'today') return [today];
  if (scope === 'tomorrow') return [dateKey(addDays(today, 1))];
  if (scope === 'this week') return weekKeys();
  if (scope === 'next week') return weekKeys(addDays(today, 7));
  if (scope === 'weekend') {
    const dow = parseDateKey(today).getDay();
    if (dow === 0) return [today];
    const sat = dateKey(addDays(today, (6 - dow + 7) % 7));
    return [sat, dateKey(addDays(sat, 1))];
  }
  return [today];
}
function resolveDayKey(raw) {
  const t = String(raw || '').toLowerCase().replace(/[?.!]/g, '').replace(/^(?:on|for|by|the)\s+/, '').trim();
  if (!t) return null;
  const today = todayKey();
  if (/^(?:today|tonight|right now)$/.test(t)) return today;
  if (/^tomorrow$/.test(t)) return dateKey(addDays(today, 1));
  if (/^yesterday$/.test(t)) return dateKey(addDays(today, -1));
  const inDays = t.match(/^in\s+(\d+)\s+days?$/);
  if (inDays) return dateKey(addDays(today, Number(inDays[1])));
  const ago = t.match(/^(\d+)\s+days?\s+ago$/);
  if (ago) return dateKey(addDays(today, -Number(ago[1])));
  try {
    const parsed = parseQuickCapture(t);
    if (parsed && parsed.due) return parsed.due;
  } catch { /* ignore parse errors */ }
  return null;
}

const RE_POSTPONE_TODAY = /^(?:(?:postpone|move|push|shift|reschedule|roll)\s+(?:all\s+)?(?:of\s+)?(?:my\s+|the\s+)?(?:tasks?|to-?dos?|todos?)(?:\s+that\s+(?:are\s+)?due)?\s+(?:due\s+)?today\s+(?:to|until|for|onto)\s+tomorrow|(?:postpone|move|push|shift|roll)\s+(?:all\s+(?:of\s+)?)?(?:today'?s|today)\s+(?:tasks?|to-?dos?|todos?)\s+(?:to|until|onto)\s+tomorrow|(?:move|push|postpone)\s+everything\s+due\s+today\s+to\s+tomorrow)\??$/;

const RE_DONE_SCOPE = /^(?:what\s+(?:have i|did i)\s+(?:finish(?:ed)?|complete(?:d)?|get done|got done|check(?:ed)? off)|how many\s+(?:tasks?|to-?dos?|todos?)\s+(?:have i|did i)\s+(?:finish(?:ed)?|complete(?:d)?|check(?:ed)? off|get done|got done)|which\s+(?:tasks?|to-?dos?|todos?)\s+(?:have i|did i)\s+(?:finish(?:ed)?|complete(?:d)?|check(?:ed)? off))\s+(today|this week|in the last week|in the past week|over the last week)\??$/;

const RE_DUE_COUNT = /^how many\s+(?:of\s+)?(?:my\s+|open\s+|remaining\s+)*(?:tasks?|to-?dos?|todos?)\s+(?:(?:do i have|have i got|are there|are)\s+)?(?:due|for)\s+(today|tomorrow|this week|next week|the weekend|this weekend)\??$/;

const RE_TOP_TASK = /^(?:what(?:'s| is)\s+(?:my\s+)?(?:most important|top priority|top|number one|#1|main)\s+(?:task|to-?do|todo|priority)|what(?:'s| is)\s+(?:the\s+)?most important\s+(?:thing|task|to-?do)\s+(?:i need to do|to do|on my list|today)|what(?:'s| is)\s+the one thing i should do(?:\s+first|\s+today)?|what should i do first|what(?:'s| is)\s+my top priority(?:\s+today)?)\??$/;

const RE_WEEKEND = /^(?:(?:how many days|how long)\s+(?:until|till|til|to|before)\s+(?:the\s+|next\s+|this\s+)?weekend|when(?:'s| is)\s+(?:the\s+|next\s+|this\s+)?weekend)\??$/;

const RE_DATE_LOOKUP = /^(?:what(?:'s| is)\s+(?:the\s+)?date(?:\s+(?:on|for|of))?|what\s+date\s+is(?:\s+it)?(?:\s+(?:on|for))?|what\s+day\s+is(?:\s+it)?(?:\s+(?:on|for))?|what(?:'s| is)\s+the\s+day(?:\s+(?:on|for))?)\s+(.+?)\??$/i;

export function handleMoreCommand(cleaned, lower, state, api) {
  const today = todayKey();
  let m;

  /* ----- postpone every open task due today to tomorrow ----- */
  if (RE_POSTPONE_TODAY.test(lower)) {
    const tomorrow = dateKey(addDays(today, 1));
    const list = openTasks(state).filter((t) => t.due === today);
    if (!list.length) return result('No open tasks are due today, so nothing needs moving.');
    if (!api || typeof api.perform !== 'function') return fail('I cannot change your tasks right now.');
    api.perform((s) => {
      for (const t of s.tasks || []) {
        if (t && !t.done && t.due === today) { t.due = tomorrow; t.updatedAt = Date.now(); }
      }
    });
    const names = list.slice(0, 3).map((t) => `“${t.title}”`).join(', ');
    const more = list.length > 3 ? ` and ${list.length - 3} more` : '';
    return editResult(`Moved ${plural(list.length, 'task')} due today to tomorrow (${fmtDate(tomorrow, { weekday: 'long', month: 'short', day: 'numeric' })}): ${names}${more}.`);
  }

  /* ----- what did I finish today or this week ----- */
  if ((m = lower.match(RE_DONE_SCOPE))) {
    const scope = m[1];
    const week = scope === 'today' ? [today] : weekKeys();
    const label = scope === 'today' ? 'today' : 'this week';
    const list = (state.tasks || []).filter((t) => t && t.done && week.some((day) => doneOnDay(t, day)));
    if (!list.length) return result(`You have not checked off any to-dos ${label} yet.`);
    const lines = list.slice(0, 10).map((t) => `• ${t.title}`);
    const extra = list.length > 10 ? `\n…and ${list.length - 10} more.` : '';
    return result(`You finished ${plural(list.length, 'to-do')} ${label}:\n${lines.join('\n')}${extra}`);
  }

  /* ----- how many tasks are due today, tomorrow, this week or this weekend ----- */
  if ((m = lower.match(RE_DUE_COUNT))) {
    const rawScope = m[1];
    const scope = rawScope === 'this weekend' ? 'weekend' : rawScope === 'the weekend' ? 'weekend' : rawScope;
    const label = scope === 'weekend' ? 'this weekend' : scope;
    const keys = dueKeysFor(scope, today);
    const list = openTasks(state).filter((t) => t.due && keys.includes(t.due))
      .sort((a, b) => String(a.due).localeCompare(String(b.due)) || String(a.time || '99').localeCompare(String(b.time || '99')));
    if (!list.length) {
      const overdue = scope === 'today' ? openTasks(state).filter((t) => t.due && t.due < today).length : 0;
      return result(`No open tasks are due ${label}.${overdue ? ` You have ${plural(overdue, 'overdue task')}.` : ''}`);
    }
    let line = `You have ${plural(list.length, 'open task')} due ${label}`;
    if (scope === 'today') {
      const overdue = openTasks(state).filter((t) => t.due && t.due < today).length;
      if (overdue) line += `, plus ${plural(overdue, 'overdue task')}`;
    }
    const names = list.slice(0, 4).map((t) => `“${t.title}”${t.time ? ` at ${timeLabel(t.time)}` : ''}`).join(', ');
    const more = list.length > 4 ? `, and ${list.length - 4} more` : '';
    return result(`${line}: ${names}${more}.`);
  }

  /* ----- my most important task ----- */
  if (RE_TOP_TASK.test(lower)) {
    const open = openTasks(state);
    if (!open.length) return result('You have no open tasks. Your list is clear — enjoy it.');
    const tomorrow = dateKey(addDays(today, 1));
    const scored = open.map((t) => {
      let score = 0; const reasons = [];
      if (t.top3Date === today) { score += 5; reasons.push("in today's Big 3"); }
      if (t.priority === 'high') { score += 3; reasons.push('high priority'); }
      if (t.due && t.due < today) { score += 5; reasons.push(`overdue since ${fmtDate(t.due)}`); }
      else if (t.due === today) { score += 4; reasons.push(t.time ? `due today at ${timeLabel(t.time)}` : 'due today'); }
      else if (t.due === tomorrow) { score += 2; reasons.push('due tomorrow'); }
      return { t, score, reasons };
    }).sort((a, b) => b.score - a.score
      || String(a.t.due || '9999-99-99').localeCompare(String(b.t.due || '9999-99-99'))
      || String(a.t.time || '99:99').localeCompare(String(b.t.time || '99:99')));
    const top = scored[0];
    const why = top.reasons.length ? ` — ${top.reasons.slice(0, 2).join(', ')}` : ' — no due date or priority set yet';
    return result(`Your top task is “${top.t.title}”${why}. Say “complete task ${top.t.title}” when it is done.`);
  }

  /* ----- weekend countdown ----- */
  if (RE_WEEKEND.test(lower)) {
    const dow = parseDateKey(today).getDay();
    if (dow === 6) return result('It is the weekend now — Saturday today, Sunday tomorrow. Enjoy it.');
    if (dow === 0) return result('It is the weekend now — Sunday is the last day. Make the most of it.');
    const days = 6 - dow;
    const sat = dateKey(addDays(today, days));
    return result(`The weekend starts in ${plural(days, 'day')} — ${fmtDate(sat, { month: 'long', day: 'numeric' })}.`);
  }

  /* ----- date lookups: tomorrow, Friday, next Friday, in 5 days, December 31 ----- */
  if ((m = cleaned.match(RE_DATE_LOOKUP))) {
    const target = cleanPunct(m[1]);
    if (target && !/\b(?:usabo|biology|bio|olympiad)\b/i.test(target)) {
      const key = resolveDayKey(target);
      if (key) {
        const label = `${fmtLongDate(key)}, ${key.slice(0, 4)}`;
        const tomorrow = dateKey(addDays(today, 1));
        const yesterday = dateKey(addDays(today, -1));
        if (key === today) return result(`Today is ${label}.`);
        if (key === tomorrow) return result(`Tomorrow is ${label}.`);
        if (key === yesterday) return result(`Yesterday was ${label}.`);
        const diff = Math.round((parseDateKey(key) - parseDateKey(today)) / 86400000);
        const rel = diff > 0 ? `in ${plural(diff, 'day')}` : `${plural(Math.abs(diff), 'day')} ago`;
        return result(`The date is ${label} (${rel}).`);
      }
    }
  }

  return null;
}
