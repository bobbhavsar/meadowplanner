// Meadow Planner — Jarvis commands for the remaining planner areas:
// bills, Today's Big 3, task repeat rules, workout fields, book progress, goals, journal and more.
// Pure language handling: works on plain state + api hooks, no DOM.
import {
  uid, clamp, round, todayKey, dateKey, addDays, relativeDay, fmtDate, fmtMoney, fmtNum,
  billDueInfo, billsTotal, EXPENSE_CATEGORIES, GOAL_AREAS, WORKOUT_TYPES, TASK_RECURRENCE
} from './core.js';
import { parseQuickCapture } from './parsers.js';
import { result, cap, cleanPunct, stripQuotes, bestMatch, matchItem, matchItemStrict, matchScore } from './jarvis-utils.js';

function fail(reply) { return result(reply, { understood: true }); }
function edit(reply, extra = {}) { return result(reply, { changed: true, ...extra }); }
function xpNote(res) { return res && res.awarded ? ` +${res.awarded} XP.` : ''; }

function cleanQuery(q, nouns = []) {
  let s = cleanPunct(stripQuotes(q));
  if (!s) return '';
  if (nouns.length) {
    const alt = nouns.join('|');
    s = s.replace(new RegExp(`^(?:the\\s+|my\\s+)?(?:${alt})\\s+`, 'i'), '');
    s = s.replace(new RegExp(`\\s+(?:${alt})$`, 'i'), '');
  }
  return cleanPunct(s);
}

/* ---------- small lookups ---------- */
function findTask(state, q) {
  const clean = cleanQuery(q, ['task', 'to-do', 'todo', 'to do', 'reminder']);
  if (!clean) return null;
  const open = (state.tasks || []).filter((t) => !t.done);
  return bestMatch(open, clean, (t) => t.title, 0.45)?.item
    || bestMatch(state.tasks || [], clean, (t) => t.title, 0.5)?.item || null;
}

function findBill(state, q) {
  const clean = cleanQuery(q, ['bill', 'bills', 'subscription', 'subscriptions']).replace(/\bthis month\b/gi, '').trim();
  if (!clean) return null;
  return matchItemStrict(state.bills || [], clean, (b) => b.name, 0.45)
    || bestMatch(state.bills || [], clean, (b) => b.name, 0.4)?.item || null;
}

function findGoal(state, q) {
  const clean = cleanQuery(q, ['goal', 'goals']);
  if (!clean) return null;
  const direct = bestMatch(state.goals || [], clean, (g) => g.title, 0.5)?.item;
  if (direct) return direct;
  const area = clean.replace(/^my\s+/i, '').trim().toLowerCase();
  const map = {
    gym: 'gym', workout: 'gym', workouts: 'gym', fitness: 'gym',
    study: 'study', studying: 'study', school: 'study',
    reading: 'books', read: 'books', books: 'books', book: 'books',
    money: 'money', saving: 'money', savings: 'money', save: 'money',
    wellness: 'wellness', health: 'wellness', personal: 'personal'
  };
  const cat = map[area] || (GOAL_AREAS[area] ? area : null);
  if (cat) {
    const list = (state.goals || []).filter((g) => g.category === cat);
    if (list.length === 1) return list[0];
    const active = list.filter((g) => !g.completed);
    if (active.length === 1) return active[0];
  }
  return null;
}

function findBook(state, q) {
  const clean = cleanQuery(q, ['book', 'books']);
  if (!clean) return null;
  const reading = (state.books || []).filter((b) => b.status === 'reading');
  return bestMatch(reading, clean, (b) => b.title, 0.5)?.item
    || bestMatch(state.books || [], clean, (b) => b.title, 0.55)?.item || null;
}

function findExpense(state, q) {
  const clean = cleanQuery(q, ['expense', 'expenses']);
  if (!clean) return null;
  return bestMatch(state.expenses || [], clean, (e) => e.title, 0.42)?.item || null;
}

function workoutsByDate(state) {
  return [...(state.workouts || [])].sort((a, b) => String(b.date || '').localeCompare(String(a.date || ''))
    || (Number(b.createdAt) || 0) - (Number(a.createdAt) || 0));
}

function findWorkout(state, q) {
  const clean = cleanQuery(q, ['workout', 'workouts', 'session']);
  if (!clean || /^(?:last|latest|most recent|last one|latest one)$/i.test(clean)) return workoutsByDate(state)[0] || null;
  const list = workoutsByDate(state);
  return matchItemStrict(list, clean, (w) => w.name, 0.5)
    || bestMatch(list, clean, (w) => w.name, 0.45)?.item || null;
}

function findExercise(state, q, preferLatest = false) {
  const clean = cleanQuery(q, ['exercise']);
  if (!clean) return null;
  let best = null;
  for (const w of workoutsByDate(state)) {
    for (const ex of w.exercises || []) {
      if (!String(ex.name || '').trim()) continue;
      const sc = matchScore(clean, ex.name);
      if (sc < 0.6) continue;
      if (preferLatest) return { workout: w, exercise: ex, score: sc };
      if (!best || sc > best.score) best = { workout: w, exercise: ex, score: sc };
    }
  }
  return best;
}

function findCard(state, q) {
  const clean = cleanQuery(q, ['card', 'flashcard']);
  if (!clean) return null;
  const norm = (s) => cleanPunct(String(s || '')).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const key = norm(clean);
  let best = null, prefix = null;
  for (const deck of state.decks || []) {
    for (const card of deck.cards || []) {
      const front = norm(card.front);
      if (front === key) return { deck, card, score: 1 };
      if (!prefix && key.length >= 4 && (front.startsWith(`${key} `) || key.startsWith(`${front} `))) prefix = { deck, card, score: 0.95 };
      const sc = matchScore(clean, card.front);
      if (sc >= 0.55 && (!best || sc > best.score)) best = { deck, card, score: sc };
    }
  }
  return prefix || best;
}

/* ---------- value parsers ---------- */
function dayFromPhrase(phrase) {
  const raw = cleanPunct(String(phrase || '').replace(/^(?:on|for|by|to|due|the)\s+/i, '')).toLowerCase();
  if (!raw) return null;
  if (/^(?:today|tonight)$/.test(raw)) return todayKey();
  if (/^(?:tomorrow|tmrw)$/.test(raw)) return dateKey(addDays(todayKey(), 1));
  if (/^yesterday$/.test(raw)) return dateKey(addDays(todayKey(), -1));
  if (/^day before yesterday$/.test(raw)) return dateKey(addDays(todayKey(), -2));
  const wd = raw.match(/^(last|this|next|coming)?\s*(sunday|monday|tuesday|wednesday|thursday|friday|saturday)$/);
  if (wd) {
    const names = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
    const now = new Date();
    if (wd[1] === 'last') {
      const diff = (now.getDay() - names.indexOf(wd[2]) + 7) % 7;
      const d = new Date(now);
      d.setDate(now.getDate() - (diff || 7));
      return dateKey(d);
    }
    const qp = parseQuickCapture(`${wd[1] || ''} ${wd[2]}`.trim());
    if (qp.due) return qp.due;
  }
  const qp = parseQuickCapture(raw);
  return qp.due || null;
}

function parseMoney(raw) {
  let s = String(raw || '').replace(/[^0-9.,]/g, '').trim();
  if (!s) return null;
  if (s.includes(',') && s.includes('.')) s = s.replace(/,/g, '');
  else if (s.includes(',')) s = /^\d{1,3}(?:,\d{3})+$/.test(s) ? s.replace(/,/g, '') : s.replace(/,/g, '.');
  const n = Number(s);
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : null;
}

function normRecurrence(phrase) {
  const s = String(phrase || '').toLowerCase().replace(/[.!?]/g, '').trim();
  if (!s) return null;
  if (/^(?:none|never|no|off|not|stop|clear|remove)$/.test(s)) return '';
  if (/\b(?:weekdays?|every\s+week\s*day|every\s+weekday|each\s+weekday|mon(?:day)?\s*(?:to|-|through)\s*fri(?:day)?|monday\s+to\s+friday)\b/.test(s)) return 'weekdays';
  if (/\b(?:every\s*day|daily|each\s*day|every\s+single\s+day)\b/.test(s)) return 'daily';
  if (/\b(?:every\s+week|weekly|once\s+a\s+week|each\s+week)\b/.test(s)) return 'weekly';
  if (/\b(?:every\s+month|monthly|once\s+a\s+month|each\s+month)\b/.test(s)) return 'monthly';
  if (/\b(?:every\s+year|yearly|annually|once\s+a\s+year|each\s+year)\b/.test(s)) return 'yearly';
  return null;
}

const BILL_CATS = {
  groceries: 'groceries', grocery: 'groceries', eating: 'eating', food: 'eating', restaurant: 'eating',
  transport: 'transport', travel: 'transport', home: 'home', household: 'home', utilities: 'home', utility: 'home', rent: 'home',
  wellness: 'wellness', health: 'wellness', fun: 'fun', entertainment: 'fun', subscription: 'bills',
  bills: 'bills', bill: 'bills', other: 'other', misc: 'other'
};
function inferBillCategory(name) {
  const s = String(name || '').toLowerCase();
  if (/\b(gym|fitness|yoga|medicine|pharmacy|doctor|dentist|therapy|vitamins)\b/.test(s)) return 'wellness';
  if (/\b(rent|electric|electricity|water|gas|internet|wifi|utility|utilities)\b/.test(s)) return 'home';
  if (/\b(netflix|spotify|hulu|disney|music|game|streaming|movie|gym membership)\b/.test(s)) return 'fun';
  if (/\b(phone|mobile|insurance|loan|bill|plan|subscription)\b/.test(s)) return 'bills';
  return 'bills';
}

function extractSpentDay(text) {
  const raw = String(text || '');
  const m = raw.match(/\b(?:on\s+)?(today|yesterday|(?:last\s+|on\s+)?(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday)|(?:on\s+)?(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+\d{1,2}(?:st|nd|rd|th)?)\b/i);
  if (!m) return { date: null, text: raw };
  const key = dayFromPhrase(m[1]);
  if (!key) return { date: null, text: raw };
  return { date: key, text: cleanPunct(raw.replace(m[0], ' ')) };
}
/** Used by the expense and bill guides in the engine. */
export function extractExpenseDay(text) { return extractSpentDay(text); }

/* ============================================================
   EDITS — every area outside the original command set
   ============================================================ */
export function handleExtrasEdit(cleaned, lower, state, api) {
  let m;
  const today = todayKey();

  /* ---------- Today's Big 3 ---------- */
  const B3 = '(?:big\\s*3|top\\s*3)';
  if (new RegExp(`^(?:clear|reset|empty|remove\\s+all|clear\\s+all|remove\\s+everything\\s+from)\\s+(?:my\\s+|today'?s?\\s+|the\\s+)?(?:today'?s?\\s+)?${B3}(?:\\s+(?:for\\s+)?today)?\\s*$`, 'i').test(cleaned)) {
    const picked = (state.tasks || []).filter((t) => t.top3Date === today);
    if (!picked.length) return result('Your Big 3 is already empty today. Say “add task <title> to my big 3” to pick one.', {});
    api.perform((s) => { for (const t of s.tasks || []) if (t.top3Date === today) { t.top3Date = null; t.updatedAt = Date.now(); } });
    return edit(`Cleared today’s Big 3 (${picked.length} removed). Pick up to three again when you are ready.`);
  }
  if ((m = cleaned.match(new RegExp(`^(?:remove|take|drop|delete|unpick|unstar|clear)\\s+(?:the\\s+|my\\s+)?(?:task\\s+|to-?do\\s+|todo\\s+)?(.+?)\\s+(?:from|off|out\\s+of)\\s+(?:my\\s+|today'?s?\\s+|the\\s+)?(?:today'?s?\\s+)?${B3}\\s*$`, 'i')))) {
    const task = findTask(state, m[1]);
    if (!task) return fail(`I could not find a to-do matching “${cleanQuery(m[1])}”.`);
    if (task.top3Date !== today) return result(`“${task.title}” is not in today’s Big 3.`, {});
    api.perform((s) => { const t = s.tasks.find((x) => x.id === task.id); if (t) { t.top3Date = null; t.updatedAt = Date.now(); } });
    return edit(`Removed “${task.title}” from today’s Big 3.`);
  }
  if ((m = cleaned.match(new RegExp(`^(?:add|put|pick|choose|include|move|star)\\s+(?:the\\s+|my\\s+)?(?:task\\s+|to-?do\\s+|todo\\s+)?(.+?)\\s+(?:to|into|in|for|on|as)\\s+(?:my\\s+|today'?s?\\s+|the\\s+)?(?:today'?s?\\s+)?${B3}(?:\\s+(?:for\\s+)?today)?\\s*$`, 'i')))) {
    const task = findTask(state, m[1]);
    if (!task) return fail(`I could not find a to-do matching “${cleanQuery(m[1])}”.`);
    if (task.top3Date === today) return result(`“${task.title}” is already in today’s Big 3.`, {});
    const picked = (state.tasks || []).filter((t) => t.top3Date === today);
    if (picked.length >= 3) return fail(`Your Big 3 is full today: ${picked.map((t) => t.title).join(', ')}. Remove one first to swap it out.`);
    api.perform((s) => { const t = s.tasks.find((x) => x.id === task.id); if (t) { t.top3Date = today; t.updatedAt = Date.now(); } });
    return edit(`Added “${task.title}” to today’s Big 3.`);
  }

  /* ---------- Bills and subscriptions ---------- */
  if ((m = cleaned.match(/^(?:add|create|new|track|save)\s+(?:a\s+|an\s+|new\s+|monthly\s+)?(?:bill|subscription|recurring\s+bill|monthly\s+bill)\b\s*(?:called|named|for)?\s*[:,\-]?\s*(.+)$/i))) {
    let body = m[1].trim();
    let category = null;
    const cm = body.match(/\b(?:category|in|under)\s+(?:the\s+)?(groceries|grocery|eating|food|restaurant|transport|travel|home|household|utilities?|wellness|health|fun|bills?|subscription|other|misc)\b(?:\s+category)?\b/i);
    if (cm) {
      category = BILL_CATS[cm[1].toLowerCase()] || null;
      body = body.replace(cm[0], ' ');
    }
    let dueDay = null;
    const dm = body.match(/\b(?:due\s+(?:on\s+)?(?:the\s+)?(?:day\s+)?|on\s+(?:the\s+)?|day\s+)(\d{1,2})(?:st|nd|rd|th)?\b/i);
    if (dm) {
      dueDay = clamp(Math.round(Number(dm[1])), 1, 31);
      body = body.replace(dm[0], ' ');
    }
    body = body.replace(/\b(?:every|each|once\s+an?|per|a)\s+(?:month|mo)\b|\bmonthly\b/gi, ' ');
    const MONEY_NUM = '(\\d{1,3}(?:,\\d{3})*(?:\\.\\d{1,2})?|\\d+(?:[.,]\\d{1,2})?)';
    const cur = body.match(new RegExp(`(?:\\$|€|£|₹)\\s*${MONEY_NUM}`));
    const wordCur = body.match(new RegExp(`\\b${MONEY_NUM}\\s*(?:dollars?|bucks?|euros?|pounds?|rupees?|usd|eur|gbp|inr|cad|aud)\\b`, 'i'));
    const any = body.match(new RegExp(`\\b${MONEY_NUM}\\b`));
    const am = cur || wordCur || any;
    const amount = am ? parseMoney(am[1] ?? am[0]) : null;
    if (am) body = body.replace(am[0], ' ');
    const name = cap(cleanPunct(body.replace(/^(?:for|of|called|named)\s+/i, '').replace(/\b(?:for|of|costs?|costing|at)\s*$/i, '').replace(/\s+/g, ' ')));
    if (!name) return fail('What is the bill called? Try “add bill Rent $900 due day 1”.');
    if (!amount) return fail(`How much is “${name}” each month? Try “add bill ${name} $20 due day 5”.`);
    const due = dueDay || 1;
    const existing = (state.bills || []).find((b) => String(b.name || '').trim().toLowerCase() === name.toLowerCase());
    if (existing) return result(`“${existing.name}” is already on your bill list. Say “set amount of bill ${existing.name} to ${amount}” to change it.`, {});
    const cat = category || inferBillCategory(name);
    const now = Date.now();
    const bill = { id: uid('bill'), name: name.slice(0, 60), amount, dueDay: due, category: cat, notes: '', paid: {}, createdAt: now, updatedAt: now };
    api.perform((s) => { if (!Array.isArray(s.bills)) s.bills = []; s.bills.push(bill); });
    const curCode = state.profile?.currency || 'USD';
    return edit(`Added “${bill.name}” — ${fmtMoney(amount, curCode, amount % 1 ? 2 : 0)} a month, due day ${due} (${(EXPENSE_CATEGORIES[cat] || { label: 'Bills' }).label}). Say “mark bill ${bill.name} paid” when it is paid.`);
  }
  {
    let target = null, wantPaid = null;
    if ((m = cleaned.match(/^(?:mark|set|tick|check)\s+(?:the\s+|my\s+)?(?:bill|subscription)\s+(.+?)\s+(?:as\s+|off\s+)?(?:paid|payed)(?:\s+this\s+month)?\s*$/i))) { target = m[1]; wantPaid = true; }
    else if ((m = cleaned.match(/^(?:mark|tick|check)\s+(?:the\s+|my\s+)?(.+?)\s+(?:bill|subscription)\s+(?:as\s+)?(?:paid|payed)(?:\s+this\s+month)?\s*$/i))) { target = m[1]; wantPaid = true; }
    else if ((m = cleaned.match(/^(?:pay|pay\s+off|tick\s+off|mark\s+paid)\s+(?:the\s+|my\s+)?(?:bill|subscription)\s+(.+)$/i))) { target = m[1]; wantPaid = true; }
    else if ((m = cleaned.match(/^(?:mark|set|tick|check)\s+(?:the\s+|my\s+)?(?:bill|subscription)\s+(.+?)\s+(?:as\s+)?(?:not\s+paid|unpaid|un-paid)\b/i))) { target = m[1]; wantPaid = false; }
    else if ((m = cleaned.match(/^(?:unmark|unpay|untick|uncheck)\s+(?:the\s+|my\s+)?(?:bill|subscription)\s+(.+)$/i))) { target = m[1]; wantPaid = false; }
    else if ((m = cleaned.match(/^(?:mark|tick|check)\s+(?:the\s+|my\s+)?(.+?)\s+(?:bill|subscription)\s+(?:as\s+)?(?:not\s+paid|unpaid|un-paid)\b/i))) { target = m[1]; wantPaid = false; }
    if (target !== null) {
      const bill = findBill(state, target);
      if (!bill) return fail(`I could not find a bill matching “${cleanPunct(target)}”. Say “what bills do I have?” to see them.`);
      const month = todayKey().slice(0, 7);
      const isPaid = !!(bill.paid && bill.paid[month]);
      if (isPaid === wantPaid) return result(`“${bill.name}” is already marked ${wantPaid ? 'paid' : 'not paid'} this month.`, {});
      const now = Date.now();
      if (wantPaid) {
        const res = api.perform((s) => {
          const b = (s.bills || []).find((x) => x.id === bill.id);
          if (!b) return;
          if (!b.paid || typeof b.paid !== 'object') b.paid = {};
          b.paid[month] = now;
          if (b.paidOff && typeof b.paidOff === 'object') {
            delete b.paidOff[month];
            if (!Object.keys(b.paidOff).length) delete b.paidOff;
          }
          b.updatedAt = now;
        }, { xp: 5, key: `bill:${bill.id}:${month}` });
        return edit(`“${bill.name}” marked paid for this month.${xpNote(res)}`);
      }
      api.perform((s) => {
        const b = (s.bills || []).find((x) => x.id === bill.id);
        if (!b) return;
        if (b.paid && typeof b.paid === 'object') delete b.paid[month];
        b.paidOff = { ...(b.paidOff && typeof b.paidOff === 'object' ? b.paidOff : {}), [month]: now };
        b.updatedAt = now;
      });
      return edit(`“${bill.name}” marked not paid for this month.`);
    }
  }
  if ((m = cleaned.match(/^(?:set|change|update|move)\s+(?:the\s+)?due\s+day\s+(?:of|for|on)\s+(?:(?:my|the)\s+)?(?:bill|subscription)\s+(.+?)(?:\s+(?:bill|subscription))?\s+to\s+(?:the\s+)?(?:day\s+)?(\d{1,2})(?:st|nd|rd|th)?\s*$/i))
    || (m = cleaned.match(/^(?:set|change|update|move)\s+(?:the\s+)?(?:bill|subscription)\s+(.+?)\s+due\s+day\s+(?:to\s+)?(?:the\s+)?(?:day\s+)?(\d{1,2})(?:st|nd|rd|th)?\s*$/i))) {
    const bill = findBill(state, m[1]);
    if (!bill) return fail(`I could not find a bill matching “${cleanQuery(m[1])}”.`);
    const day = clamp(Math.round(Number(m[2])), 1, 31);
    api.perform((s) => { const b = (s.bills || []).find((x) => x.id === bill.id); if (b) { b.dueDay = day; b.updatedAt = Date.now(); } });
    return edit(`“${bill.name}” is now due on day ${day} each month.`);
  }
  if ((m = cleaned.match(/^(?:set|change|update|edit)\s+(?:the\s+)?amount\s+(?:of|for|on)\s+(?:(?:my|the)\s+)?(?:bill|subscription)\s+(.+?)(?:\s+(?:bill|subscription))?\s+to\s+(.+)$/i))
    || (m = cleaned.match(/^(?:set|change|update)\s+(?:the\s+)?(?:bill|subscription)\s+(.+?)\s+amount\s+to\s+(.+)$/i))) {
    const bill = findBill(state, m[1]);
    if (!bill) return fail(`I could not find a bill matching “${cleanQuery(m[1])}”.`);
    const amount = parseMoney(m[2]);
    if (!amount) return fail('Tell me the new monthly amount, like 40 or 15.99.');
    api.perform((s) => { const b = (s.bills || []).find((x) => x.id === bill.id); if (b) { b.amount = amount; b.updatedAt = Date.now(); } });
    return edit(`“${bill.name}” is now ${fmtMoney(amount, state.profile?.currency || 'USD', amount % 1 ? 2 : 0)} a month.`);
  }
  if ((m = cleaned.match(/^(?:set|change|update|move)\s+(?:the\s+)?category\s+(?:of|for|on)\s+(?:(?:my|the)\s+)?(?:bill|subscription)\s+(.+?)(?:\s+(?:bill|subscription))?\s+to\s+([a-z]+)\s*$/i))
    || (m = cleaned.match(/^(?:set|change|update)\s+(?:the\s+)?(?:bill|subscription)\s+(.+?)\s+category\s+to\s+([a-z]+)\s*$/i))) {
    const bill = findBill(state, m[1]);
    const cat = BILL_CATS[String(m[2] || '').toLowerCase()] || null;
    if (!bill) return fail(`I could not find a bill matching “${cleanQuery(m[1])}”.`);
    if (!cat) return fail('Unknown bill category. Try bills, home, wellness, fun, transport, groceries, eating or other.');
    api.perform((s) => { const b = (s.bills || []).find((x) => x.id === bill.id); if (b) { b.category = cat; b.updatedAt = Date.now(); } });
    return edit(`Changed “${bill.name}” to ${(EXPENSE_CATEGORIES[cat] || { label: cap(cat) }).label}.`);
  }
  if ((m = cleaned.match(/^(?:add|set|change|update|write)\s+(?:a\s+)?note\s+(?:to|on|for)\s+(?:(?:my|the)\s+)?(?:bill|subscription)\s+(.+?)\s*[:=]\s*(.+)$/i))
    || (m = cleaned.match(/^(?:set|change|update)\s+(?:the\s+)?note\s+(?:on|for)\s+(?:(?:my|the)\s+)?(?:bill|subscription)\s+(.+?)\s+to\s+(.+)$/i))) {
    const bill = findBill(state, m[1]);
    if (!bill) return fail(`I could not find a bill matching “${cleanQuery(m[1])}”.`);
    const notes = cleanPunct(m[2]).slice(0, 80);
    api.perform((s) => { const b = (s.bills || []).find((x) => x.id === bill.id); if (b) { b.notes = notes; b.updatedAt = Date.now(); } });
    return edit(`Updated the note on “${bill.name}”.`);
  }
  if ((m = cleaned.match(/^rename\s+(?:the\s+|my\s+)?(?:bill|subscription)\s+(.+?)\s+(?:to|as)\s+(.+)$/i))) {
    const bill = findBill(state, m[1]);
    if (!bill) return fail(`I could not find a bill matching “${cleanQuery(m[1])}”.`);
    const name = cap(cleanPunct(stripQuotes(m[2])).slice(0, 60));
    if (!name) return fail('What should the bill be called?');
    const oldName = bill.name;
    const clash = (state.bills || []).find((b) => b.id !== bill.id && String(b.name || '').trim().toLowerCase() === name.toLowerCase());
    if (clash) return result(`You already have a bill called “${clash.name}”. Pick another name.`, {});
    api.perform((s) => { const b = (s.bills || []).find((x) => x.id === bill.id); if (b) { b.name = name; b.updatedAt = Date.now(); } });
    return edit(`Renamed the bill “${oldName}” to “${name}”.`);
  }
  if ((m = cleaned.match(/^(?:delete|remove|cancel|drop)\s+(?:the\s+|my\s+)?(?:last|latest|most\s+recent)?\s*(?:bill|subscription)(?:\s+(.+?))?$/i))) {
    const q = cleanPunct(stripQuotes(m[1] || ''));
    const list = state.bills || [];
    const bill = (!q || /^(?:last|latest|most recent)$/i.test(q))
      ? [...list].sort((a, b) => (Number(b.createdAt) || 0) - (Number(a.createdAt) || 0))[0] || null
      : findBill(state, q);
    if (!bill) return fail(q ? `I could not find a bill matching “${q}”.` : 'You have no bills saved.');
    api.perform((s) => { s.bills = (s.bills || []).filter((x) => x.id !== bill.id); });
    return edit(`Removed the bill “${bill.name}”.`);
  }

  /* ---------- Task repeat rules ---------- */
  {
    let taskQ = null, value = null;
    if ((m = cleaned.match(/^(?:set|change|update|make)\s+(?:the\s+)?(?:repeat|recurrence|repeat\s+rule)\s+(?:of|for|on)\s+(.+?)\s+to\s+(.+)$/i))) { taskQ = m[1]; value = m[2]; }
    else if ((m = cleaned.match(/^(?:set|change|update|make)\s+(?:the\s+)?(?:task|to-?do|todo)?\s*(.+?)\s+(?:to\s+)?(?:repeat|recur)\s+(.+)$/i))) { taskQ = m[1]; value = m[2]; }
    else if ((m = cleaned.match(/^(?:set|change|update)\s+(?:the\s+)?(?:task|to-?do|todo)\s+(.+?)\s+(?:repeat|recurrence)\s+(?:to\s+)?(.+)$/i))) { taskQ = m[1]; value = m[2]; }
    if (taskQ !== null) {
      const key = normRecurrence(value);
      if (key === null) return fail('I can repeat a task every day, every weekday, every week, every month or every year. Say “make it repeat every week”.');
      const task = findTask(state, taskQ);
      if (!task) return fail(`I could not find a to-do matching “${cleanQuery(taskQ)}”.`);
      if (key === '') {
        if (!task.recurrence) return result(`“${task.title}” does not repeat.`, {});
        api.perform((s) => { const t = s.tasks.find((x) => x.id === task.id); if (t) { t.recurrence = ''; t.updatedAt = Date.now(); } });
        return edit(`“${task.title}” no longer repeats.`);
      }
      if (task.recurrence === key) return result(`“${task.title}” already repeats ${TASK_RECURRENCE[key].toLowerCase()}.`, {});
      api.perform((s) => {
        const t = s.tasks.find((x) => x.id === task.id);
        if (!t) return;
        t.recurrence = key;
        if (!t.due) t.due = today;
        t.updatedAt = Date.now();
      });
      return edit(`“${task.title}” now repeats ${TASK_RECURRENCE[key].toLowerCase()}${task.due ? '' : ' — the first one is due today'}.`);
    }
    if ((m = cleaned.match(/^(?:clear|remove|delete|reset|turn\s+off|stop)\s+(?:the\s+)?(?:repeat|recurrence|repeat\s+rule)\s+(?:of|for|on)\s+(.+)$/i))
      || (m = cleaned.match(/^(?:clear|remove|turn\s+off|stop)\s+(?:the\s+)?(?:task|to-?do|todo)\s+(.+?)\s+(?:from\s+)?(?:repeating|recurrence|repeat)$/i))
      || (m = cleaned.match(/^(?:stop|prevent)\s+(.+?)\s+(?:from\s+)?repeating\s*$/i))) {
      const task = findTask(state, m[1]);
      if (!task) return fail(`I could not find a to-do matching “${cleanQuery(m[1])}”.`);
      if (!task.recurrence) return result(`“${task.title}” does not repeat.`, {});
      api.perform((s) => { const t = s.tasks.find((x) => x.id === task.id); if (t) { t.recurrence = ''; t.updatedAt = Date.now(); } });
      return edit(`“${task.title}” no longer repeats.`);
    }
  }

  /* ---------- Book progress and shelf ---------- */
  {
    let bookQ = null, pageRaw = null;
    if ((m = cleaned.match(/^(?:i(?:'m| am)\s+(?:on|at)|i\s+am\s+on)\s+page\s+(\d+)\s+(?:of|in)\s+(.+?)\s*$/i))) { pageRaw = m[1]; bookQ = m[2]; }
    else if ((m = cleaned.match(/^(?:set|change|update|move|mark)\s+(?:the\s+)?(?:current\s+page|page\s+i(?:'m| am)\s+on|page\s+number)\s+(?:of|for|in)\s+(.+?)\s+to\s+(\d+)\s*$/i))) { bookQ = m[1]; pageRaw = m[2]; }
    else if ((m = cleaned.match(/^(?:set|change|update)\s+(?:the\s+)?(.+?)\s+(?:current\s+page|page\s+number)\s+to\s+(\d+)\s*$/i))) { bookQ = m[1]; pageRaw = m[2]; }
    if (bookQ !== null) {
      const book = findBook(state, bookQ);
      if (!book) return fail(`I could not find a book matching “${cleanQuery(bookQ)}”.${(state.books || []).length ? ` Your books: ${state.books.map((b) => b.title).join(', ')}.` : ''}`);
      const total = Math.max(1, Number(book.totalPages) || 1);
      const page = clamp(Math.round(Number(pageRaw)), 0, total);
      const wasFinished = book.status === 'finished';
      const nowFinished = page >= total;
      api.perform((s) => {
        const b = s.books.find((x) => x.id === book.id);
        if (!b) return;
        b.currentPage = page;
        b.readingPos = null;
        if (nowFinished) {
          b.status = 'finished';
          b.finishedAt = b.finishedAt || today;
          if (!b.startedAt) b.startedAt = today;
        } else {
          if (b.status === 'finished' || b.status === 'want') {
            b.status = 'reading';
            b.startedAt = b.startedAt || today;
          }
          b.finishedAt = null;
        }
      });
      const note = nowFinished && !wasFinished ? ' A whole book, finished. Lovely.' : (page === 0 ? ' Back to the first page.' : '');
      return edit(`“${book.title}” is now on page ${page} of ${total} (${Math.round((page / total) * 100)}%).${note}`);
    }
  }
  if ((m = cleaned.match(/^(?:mark|move|put|set|start)\s+(.+?)\s+(?:as\s+|back\s+to\s+|to\s+)?(?:currently\s+)?reading\s*$/i))
    || (m = cleaned.match(/^(?:reopen|restart|re-?read)\s+(?:the\s+)?book\s+(.+)$/i))) {
    const book = findBook(state, m[1]);
    if (book) {
      if (book.status === 'reading') return result(`“${book.title}” is already marked as reading.`, {});
      const total = Math.max(1, Number(book.totalPages) || 1);
      api.perform((s) => {
        const b = s.books.find((x) => x.id === book.id);
        if (!b) return;
        b.status = 'reading';
        b.startedAt = today;
        b.finishedAt = null;
        b.readingPos = null;
        if ((Number(b.currentPage) || 0) >= total) b.currentPage = 0;
      });
      return edit(`“${book.title}” is back on your nightstand as reading.`);
    }
  }

  /* ---------- Workout type, date, sets and reps ---------- */
  if ((m = cleaned.match(/^(?:set|change|update)\s+(?:the\s+)?(?:(?:last|latest|most\s+recent)\s+)?workout(?:\s+(.+?))?\s+type\s+to\s+(strength|cardio|mobility|sports|other)\s*$/i))) {
    const q = /^(?:last|latest|most\s+recent)$/i.test((m[1] || '').trim()) ? 'last' : (m[1] || '');
    const rawType = m[2];
    const w = findWorkout(state, q);
    if (!w) return fail(`I could not find a workout matching “${cleanQuery(q)}”.`);
    const type = WORKOUT_TYPES.find((t) => t.toLowerCase() === String(rawType).toLowerCase()) || null;
    if (!type) return fail(`Unknown workout type. Try ${WORKOUT_TYPES.join(', ')}.`);
    if (w.type === type) return result(`“${w.name}” is already a ${type} workout.`, {});
    api.perform((s) => { const x = s.workouts.find((y) => y.id === w.id); if (x) { x.type = type; x.updatedAt = Date.now(); } });
    return edit(`Changed “${w.name}” to ${type}.`);
  }
  if ((m = cleaned.match(/^(?:set|change|update)\s+(?:the\s+)?date\s+(?:of|for|on)\s+(?:my\s+|the\s+)?(?:(last|latest|most\s+recent)\s+)?workout(?:\s+(.+?))?\s+to\s+(.+)$/i))
    || (m = cleaned.match(/^(?:set|change|update|move)\s+(?:(?:my|the)\s+)?(?:(last|latest|most\s+recent)\s+)?workout(?:\s+(.+?))?\s+(?:date\s+)?to\s+(.+)$/i))) {
    const q = m[2] || (m[1] ? 'last' : '');
    const dateKeyVal = dayFromPhrase(m[3]);
    const w = findWorkout(state, q);
    if (!w) return fail(`I could not find a workout matching “${cleanQuery(q)}”.`);
    if (!dateKeyVal) return fail(`I could not read “${cap(m[3])}” as a date. Try “yesterday”, “Monday” or “December 22”.`);
    api.perform((s) => { const x = s.workouts.find((y) => y.id === w.id); if (x) { x.date = dateKeyVal; x.updatedAt = Date.now(); } });
    return edit(`Moved “${w.name}” to ${relativeDay(dateKeyVal)} (${fmtDate(dateKeyVal, { month: 'short', day: 'numeric' })}).`);
  }
  if ((m = cleaned.match(/^(?:set|change|update)\s+(?:the\s+)?(sets|reps)\s+(?:of|for|on)\s+(.+?)(?:\s+(?:in|on|for)\s+(?:my\s+|the\s+)?(?:(last|latest|most\s+recent)\s+)?workout)?\s+to\s+(\d+)\s*$/i))
    || (m = cleaned.match(/^(?:set|change|update)\s+(.+?)\s+(sets|reps)(?:\s+(?:in|on|for)\s+(?:my\s+|the\s+)?(?:(last|latest|most\s+recent)\s+)?workout)?\s+to\s+(\d+)\s*$/i))) {
    const swap = /^sets?$/i.test(m[1]) || /^reps?$/i.test(m[1]);
    const field = swap ? m[1].toLowerCase().replace(/s$/, '') : m[2].toLowerCase().replace(/s$/, ''); // 'set' or 'rep'
    const exQ = swap ? m[2] : m[1];
    const preferLatest = !!(swap ? m[3] : m[3]) || /\b(?:last|latest|most\s+recent)\s+workout\b/i.test(cleaned);
    const num = Math.round(Number(swap ? m[4] : m[4]));
    const found = findExercise(state, exQ, preferLatest);
    if (!found) return fail(`I could not find “${cleanQuery(exQ)}” in your recent workouts.`);
    const ex = found.exercise;
    const sets = Array.isArray(ex.sets) ? ex.sets : [];
    if (!sets.length) return fail(`“${ex.name}” has no sets logged in “${found.workout.name}”.`);
    if (field === 'set') {
      if (num < 1 || num > 30) return fail('Choose between 1 and 30 sets.');
      api.perform((s) => {
        const w = s.workouts.find((y) => y.id === found.workout.id);
        const item = w && (w.exercises || []).find((e) => e.name === ex.name);
        if (!item) return;
        const list = Array.isArray(item.sets) ? [...item.sets] : [];
        if (num < list.length) list.length = num;
        else while (list.length < num) list.push({ ...(list[list.length - 1] || { reps: 0, weight: 0 }) });
        item.sets = list;
        w.updatedAt = Date.now();
      });
      return edit(`${ex.name} in “${found.workout.name}” now has ${num} set${num === 1 ? '' : 's'}.`);
    }
    if (num < 1 || num > 999) return fail('Choose between 1 and 999 reps.');
    api.perform((s) => {
      const w = s.workouts.find((y) => y.id === found.workout.id);
      const item = w && (w.exercises || []).find((e) => e.name === ex.name);
      if (!item) return;
      for (const set of item.sets || []) set.reps = num;
      w.updatedAt = Date.now();
    });
    return edit(`${ex.name} in “${found.workout.name}” is now ${num} rep${num === 1 ? '' : 's'} per set.`);
  }

  /* ---------- Goal edits ---------- */
  if ((m = cleaned.match(/^(?:reopen|uncomplete|reactivate)\s+(?:the\s+|my\s+)?goal\s+(.+)$/i))
    || (m = cleaned.match(/^(?:mark|set)\s+(?:the\s+|my\s+)?goal\s+(.+?)\s+(?:as\s+)?(?:not\s+complete|not\s+completed|active|open|unfinished)$/i))) {
    const goal = findGoal(state, m[1]);
    if (!goal) return fail(`I could not find a goal matching “${cleanQuery(m[1])}”.`);
    if (!goal.completed) return result(`“${goal.title}” is already active.`, {});
    const target = Number(goal.target) || 1;
    const next = Math.min(Number(goal.current) || 0, Math.max(0, target > 1 ? target - 1 : 0));
    api.perform((s) => { const g = s.goals.find((x) => x.id === goal.id); if (g) { g.completed = false; g.completedAt = null; g.current = next; g.updatedAt = Date.now(); } });
    return edit(`Reopened “${goal.title}” — now ${fmtNum(next, 1)} of ${fmtNum(target, 1)}${goal.unit ? ` ${goal.unit}` : ''}.`);
  }
  if ((m = cleaned.match(/^(?:set|change|update)\s+(?:the\s+)?progress\s+(?:on|of|for)\s+(?:my\s+|the\s+)?(.+?)(?:\s+goal)?\s+to\s+(\d+(?:\.\d+)?)\s*$/i))) {
    const goal = findGoal(state, m[1]);
    if (!goal) return fail(`I could not find a goal matching “${cleanQuery(m[1])}”.`);
    const target = Number(goal.target) || 1;
    const next = Math.min(target, Math.max(0, round(Number(m[2]), 2)));
    const was = !!goal.completed;
    const done = next >= target;
    let res = null;
    if (done && !was) res = api.perform((s) => { const g = s.goals.find((x) => x.id === goal.id); if (g) { g.current = next; g.completed = true; g.completedAt = Date.now(); g.updatedAt = Date.now(); } }, { active: true, xp: 50, key: `goal-complete:${goal.id}` });
    else api.perform((s) => { const g = s.goals.find((x) => x.id === goal.id); if (g) { g.current = next; g.completed = done; g.completedAt = done ? (g.completedAt || Date.now()) : null; g.updatedAt = Date.now(); } });
    return edit(`“${goal.title}” is now ${fmtNum(next, 1)} of ${fmtNum(target, 1)}${goal.unit ? ` ${goal.unit}` : ''} (${Math.round((next / target) * 100)}%).${done && !was ? ' Goal complete! Well done.' : ''}${xpNote(res)}`);
  }
  if ((m = cleaned.match(/^(?:set|change|update|move)\s+(?:the\s+)?(?:category|area)\s+(?:of|for|on)\s+(?:my\s+|the\s+)?goal\s+(.+?)\s+to\s+([a-z]+)\s*$/i))
    || (m = cleaned.match(/^(?:set|change|update|move)\s+(?:my\s+|the\s+)?goal\s+(.+?)(?:\s+goal)?\s+(?:category|area)\s+to\s+([a-z]+)\s*$/i))) {
    const goal = findGoal(state, m[1]);
    if (!goal) return fail(`I could not find a goal matching “${cleanQuery(m[1])}”.`);
    const map = { gym: 'gym', fitness: 'gym', workout: 'gym', study: 'study', school: 'study', reading: 'books', books: 'books', book: 'books', money: 'money', finance: 'money', savings: 'money', wellness: 'wellness', health: 'wellness', self: 'wellness', personal: 'personal', life: 'personal' };
    const raw = String(m[2] || '').toLowerCase();
    const cat = map[raw] || (GOAL_AREAS[raw] ? raw : null);
    if (!cat) return fail('Unknown goal area. Try study, gym, books, money, wellness or personal.');
    if (goal.category === cat) return result(`“${goal.title}” is already in ${(GOAL_AREAS[cat] || { label: cap(cat) }).label}.`, {});
    api.perform((s) => { const g = s.goals.find((x) => x.id === goal.id); if (g) { g.category = cat; g.updatedAt = Date.now(); } });
    return edit(`Moved “${goal.title}” to ${(GOAL_AREAS[cat] || { label: cap(cat) }).label}.`);
  }
  if ((m = cleaned.match(/^(?:set|change|update)\s+(?:the\s+)?unit\s+(?:of|for|on)\s+(?:my\s+|the\s+)?goal\s+(.+?)\s+to\s+(.+)$/i))) {
    const goal = findGoal(state, m[1]);
    if (!goal) return fail(`I could not find a goal matching “${cleanQuery(m[1])}”.`);
    const unit = cleanPunct(m[2]).slice(0, 24);
    api.perform((s) => { const g = s.goals.find((x) => x.id === goal.id); if (g) { g.unit = unit; g.updatedAt = Date.now(); } });
    return edit(`Changed the unit of “${goal.title}” to ${unit || 'none'}.`);
  }

  /* ---------- Expense date ---------- */
  if ((m = cleaned.match(/^(?:set|change|update|move)\s+(?:the\s+)?date\s+(?:of|for|on)\s+(?:the\s+)?(?:expense\s+)?(.+?)(?:\s+expense)?\s+to\s+(.+)$/i))) {
    const ex = findExpense(state, m[1]);
    if (ex) {
      const key = dayFromPhrase(m[2]);
      if (!key) return fail(`I could not read “${cap(m[2])}” as a date. Try “yesterday” or “Monday”.`);
      api.perform((s) => { const x = s.expenses.find((e) => e.id === ex.id); if (x) { x.date = key; x.updatedAt = Date.now(); } });
      return edit(`Moved “${ex.title}” to ${relativeDay(key)} (${fmtDate(key, { month: 'short', day: 'numeric' })}).`);
    }
  }

  /* ---------- Journal text ---------- */
  if ((m = cleaned.match(/^(?:replace|overwrite|rewrite)\s+(?:today'?s?\s+|my\s+)?(?:journal|journal\s+entry|journal\s+page|diary)\s+with\s*[:,\-]?\s*(.+)$/i))) {
    const text = m[1].trim();
    if (!text) return fail('What would you like today’s journal to say?');
    const existing = (state.journal || []).find((j) => j.date === today);
    const res = api.perform((s) => {
      s.journal = s.journal || [];
      const idx = s.journal.findIndex((j) => j.date === today);
      if (idx >= 0) { s.journal[idx].text = text; s.journal[idx].updatedAt = Date.now(); }
      else s.journal.push({ id: uid('j'), date: today, mood: 3, energy: 3, prompt: '', text, gratitude: '', createdAt: Date.now(), updatedAt: Date.now() });
    }, { active: true, xp: 30, key: `journal:${today}` });
    return edit(`Replaced today’s journal with your new words.${xpNote(res)}`);
  }
  if (/^(?:clear|empty|erase|remove)\s+(?:the\s+)?(?:text|words?|writing)\s+(?:in|from|of)\s+(?:today'?s?\s+|my\s+)?(?:journal|journal\s+entry|journal\s+page)\s*$/i.test(cleaned)
    || /^clear\s+(?:today'?s?\s+|my\s+)?journal\s+(?:text|words?|writing|entry|page)\s*$/i.test(cleaned)) {
    const entry = (state.journal || []).find((j) => j.date === today);
    if (!entry || !String(entry.text || '').trim()) return result('There is no journal text saved for today.', {});
    api.perform((s) => { const j = s.journal.find((x) => x.id === entry.id); if (j) { j.text = ''; j.updatedAt = Date.now(); } });
    return edit('Cleared today’s journal text. Your mood and gratitude stay.');
  }

  /* ---------- Flashcard front ---------- */
  if ((m = cleaned.match(/^(?:set|change|update)\s+(?:the\s+)?front\s+(?:of\s+(?:the\s+)?(?:card|flashcard)\s+)?(.+?)\s+to\s*[:,\-]?\s*(.+)$/i))) {
    const found = findCard(state, m[1]);
    if (!found) return fail(`I could not find a card with “${cleanQuery(m[1], ['card', 'flashcard'])}” on the front.`);
    const front = cleanPunct(m[2]).slice(0, 300);
    if (!front) return fail('What should the front of the card say?');
    api.perform((s) => { const d = s.decks.find((x) => x.id === found.deck.id); const c = d?.cards?.find((y) => y.id === found.card.id); if (c) { c.front = front; c.updatedAt = Date.now(); } if (d) d.updatedAt = Date.now(); });
    return edit(`Updated the front of the card in ${found.deck.name} to “${front}”.`);
  }

  return null;
}

/* ============================================================
   QUERIES — bills and Today's Big 3
   ============================================================ */
export function handleExtrasQuery(cleaned, lower, state, api) {
  let m;
  const today = todayKey();

  /* ---------- Today's Big 3 ---------- */
  if (/^(?:what(?:'s| is) (?:my |today'?s? |in )?(?:today'?s? )?(?:big\s*3|top\s*3)(?: today)?|what\s+is\s+my\s+(?:big\s*3|top\s*3)|show(?: me)?\s+(?:my\s+|today'?s?\s+)?(?:big\s*3|top\s*3)|(?:my|today'?s?)\s+(?:big\s*3|top\s*3)|what\s+are\s+my\s+(?:big\s*3|top\s*3)(?:\s+tasks)?|what(?:'s| is)\s+my\s+top\s*3\s+tasks)\??$/.test(lower)) {
    const picked = (state.tasks || []).filter((t) => t.top3Date === today).slice(0, 3);
    if (!picked.length) return result('Your Big 3 is empty today. Say “add task <title> to my big 3” to pick up to three things that matter most.');
    const lines = picked.map((t, i) => `${i + 1}. ${t.title} — ${t.done ? 'done' : 'open'}${t.time ? ` at ${timeLabelSafe(t.time)}` : ''}`).join('\n');
    return result(`Today’s Big 3:\n${lines}`);
  }

  /* ---------- Bills list ---------- */
  const billListQ = /^(?:(?:what|which|list|show(?: me)?|see)\s+(?:are\s+)?(?:all\s+)?(?:my\s+|the\s+)?(?:monthly\s+)?(?:bills?|subscriptions?)(?:\s+and\s+subscriptions?)?(?:\s+(?:do i have|are due(?:\s+(?:this month|soon))?|are there|cost|do i pay|this month|are on my list))?|(?:my|all my)\s+(?:monthly\s+)?(?:bills?|subscriptions?)(?:\s+(?:list|this month))?|how much\s+(?:are|do|does)\s+(?:my\s+|the\s+)?(?:bills?|subscriptions?)(?:\s+(?:cost|come to|total))?(?:\s+(?:each|a|per)\s+month)?|how much\s+(?:do|am)\s+i\s+(?:pay|paying|spend)(?:\s+(?:on|for|in)\s+(?:bills?|subscriptions?))?(?:\s+(?:each|a|per)\s+month)?|what\s+bills\s+are\s+due(?:\s+(?:this month|soon))?)\??$/;
  if (billListQ.test(lower)) {
    const currency = state.profile?.currency || 'USD';
    const list = [...(state.bills || [])].sort((a, b) => (Number(a.dueDay) || 1) - (Number(b.dueDay) || 1) || String(a.name || '').localeCompare(String(b.name || '')));
    if (!list.length) return result('You have no bills saved yet. Say “add bill Rent $900 due day 1” to add one.');
    const total = billsTotal(list);
    const now = new Date();
    const rows = list.map((b) => {
      const info = billDueInfo(b, now);
      const amt = fmtMoney(Number(b.amount) || 0, currency, Number(b.amount) % 1 ? 2 : 0);
      const status = info.paid ? 'paid this month' : info.diff === 0 ? 'due today' : info.diff === 1 ? 'due tomorrow' : info.diff > 1 ? `due in ${info.diff} days` : `due ${fmtDate(info.dueKey, { month: 'short', day: 'numeric' })}`;
      return `• ${b.name} — ${amt}, day ${info.day} (${status})${b.notes ? ` · ${b.notes}` : ''}`;
    }).join('\n');
    return result(`You have ${list.length} bill${list.length === 1 ? '' : 's'} (${fmtMoney(total, currency, total % 1 ? 2 : 0)} a month):\n${rows}`);
  }

  /* ---------- One bill: paid or due date ---------- */
  let billTarget = null, ask = null;
  if ((m = cleaned.match(/^(?:is|has)\s+(?:the\s+|my\s+)?(?:bill\s+|subscription\s+)?(.+?)(?:\s+(?:bill|subscription))?\s+(?:been\s+)?paid(?:\s+this\s+month|\s+yet)?\??$/i))) { billTarget = m[1]; ask = 'paid'; }
  else if ((m = cleaned.match(/^(?:have|did)\s+i\s+(?:pay|paid)\s+(?:the\s+|my\s+)?(?:bill\s+|subscription\s+)?(.+?)(?:\s+(?:bill|subscription))?(?:\s+this\s+month|\s+yet)?\??$/i))) { billTarget = m[1]; ask = 'paid'; }
  else if ((m = cleaned.match(/^when\s+(?:is|does)\s+(?:the\s+|my\s+)?(?:bill\s+|subscription\s+)?(.+?)(?:\s+(?:bill|subscription))?\s+due\??$/i))) { billTarget = m[1]; ask = 'due'; }
  if (billTarget !== null) {
    const bill = findBill(state, billTarget);
    if (bill) {
      const info = billDueInfo(bill);
      if (ask === 'paid') {
        return result(info.paid ? `Yes — “${bill.name}” is marked paid this month.` : `No — “${bill.name}” is not marked paid yet this month. It is due day ${info.day}.`);
      }
      const when = info.paid ? `It is marked paid this month. It was due day ${info.day}.` : info.diff === 0 ? 'It is due today.' : info.diff === 1 ? 'It is due tomorrow.' : info.diff > 1 ? `It is due in ${info.diff} day${info.diff === 1 ? '' : 's'} (day ${info.day}).` : `It was due on day ${info.day} (${fmtDate(info.dueKey, { month: 'short', day: 'numeric' })}).`;
      return result(`“${bill.name}” is ${fmtMoney(Number(bill.amount) || 0, state.profile?.currency || 'USD', Number(bill.amount) % 1 ? 2 : 0)} a month. ${when}`);
    }
  }
  return null;
}

function timeLabelSafe(time) {
  const m = String(time || '').match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return '';
  let h = Number(m[1]);
  const suffix = h >= 12 ? 'pm' : 'am';
  h = h % 12 || 12;
  return `${h}:${m[2]} ${suffix}`;
}

