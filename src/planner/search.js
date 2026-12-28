// Meadow Planner — search across the whole planner.
// Pure functions: give a state and a query, get grouped results back.
import {
  relativeDay, fmtDate, fmtMoneyShort, timeRange, habitDone, pct, todayKey, billDueInfo,
  CATEGORY_META, TASK_CATEGORIES, EXPENSE_CATEGORIES, WEB_CATEGORIES, webHost, webCategoryOf, sortWebLinks, webSearchText
} from './core.js';

function norm(value) {
  return String(value ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim();
}

const STOPWORDS = new Set([
  'a', 'an', 'the', 'my', 'me', 'i', 'our', 'your', 'we', 'you', 'to', 'for', 'of', 'on', 'in', 'at', 'by', 'with',
  'and', 'or', 'is', 'are', 'was', 'were', 'be', 'been', 'being', 'am', 'do', 'does', 'did', 'what', 'which', 'who',
  'where', 'when', 'how', 'find', 'search', 'show', 'list', 'all', 'from', 'about', 'that', 'this', 'it', 'some', 'any',
  'please', 'can', 'could', 'would', 'should', 'have', 'has', 'had', 'need', 'needs', 'want', 'wants', 'get', 'see',
  'give', 'there', 'here', 'as', 'if', 'so', 'but', 'not', 'no', 'yes', 'will', 'just', 'also', 'very'
]);

/** Light English stemmer so “reading” finds “read”, “workouts” finds “workout” and so on. */
function stem(word) {
  let w = String(word || '');
  if (w.length > 4 && w.endsWith('ies')) return `${w.slice(0, -3)}y`;
  if (w.length > 4 && w.endsWith('ing')) {
    let base = w.slice(0, -3);
    if (/([bcdfgkmnpqrtvwy])\1$/.test(base)) base = base.slice(0, -1);
    return base.length >= 2 ? base : w;
  }
  if (w.length > 4 && w.endsWith('ed')) {
    let base = w.slice(0, -2);
    if (/([bcdfgkmnpqrtvwy])\1$/.test(base)) base = base.slice(0, -1);
    return base.length >= 2 ? base : w;
  }
  if (w.length > 4 && (w.endsWith('sses') || w.endsWith('shes') || w.endsWith('ches') || w.endsWith('xes') || w.endsWith('zes'))) return w.slice(0, -2);
  if (w.length > 3 && w.endsWith('s') && !w.endsWith('ss')) return w.slice(0, -1);
  return w;
}

/** Score one word: start of text beats start of a word, which beats a match inside a word. */
function scoreOf(hay, needle) {
  const i = hay.indexOf(needle);
  if (i < 0) return 0;
  if (i === 0) return 4;
  return /[\s\-–—/·,.:;(\[]/.test(hay.charAt(i - 1)) ? 3 : 1;
}

function scoreToken(hay, token) {
  const direct = scoreOf(hay, token);
  if (direct) return direct;
  const t = stem(token);
  if (t.length < 3) return 0;
  let best = 0;
  for (const word of hay.split(/[^a-z0-9]+/)) {
    if (!word) continue;
    if (word === token) { best = Math.max(best, 4); continue; }
    const ws = stem(word);
    if (ws === t && ws.length >= 3) { best = Math.max(best, 3); continue; }
    if (ws.length >= 4 && t.length >= 4 && (ws.startsWith(t) || t.startsWith(ws)) && Math.abs(ws.length - t.length) <= 2) best = Math.max(best, 2);
  }
  return best;
}

function matchScore(hay, tokens) {
  let total = 0;
  for (const token of tokens) {
    const s = scoreToken(hay, token);
    if (!s) return 0;
    total += s;
  }
  return total;
}

function snippet(text, max = 90) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  return clean.length > max ? `${clean.slice(0, max - 1).trimEnd()}…` : clean;
}

function plural(n, one, many) {
  return `${n} ${n === 1 ? one : many}`;
}

function noteTime(note) {
  const v = note.updatedAt ?? note.createdAt;
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v === 'string') { const t = Date.parse(v); if (Number.isFinite(t)) return t; }
  return 0;
}

function dayValue(key) {
  const t = Date.parse(`${String(key || '').slice(0, 10)}T12:00:00`);
  return Number.isFinite(t) ? t : 0;
}

const BOOK_STATUS = { reading: 'Reading', want: 'Want to read', finished: 'Finished' };

const GROUPS = [
  {
    kind: 'task', label: 'To-dos', icon: 'todo', limit: 6, aliases: ['task', 'tasks', 'todo', 'todos', 'to-do', 'to-dos'],
    items: (state, today) => [...(state.tasks || [])]
      .sort((a, b) => (Number(!!a.done) - Number(!!b.done)) || String(a.due || '9999-99-99').localeCompare(String(b.due || '9999-99-99')) || String(a.time || '99').localeCompare(String(b.time || '99')))
      .map((t) => {
        const cat = TASK_CATEGORIES[t.category];
        return {
          kind: 'task', id: t.id, icon: 'todo', title: t.title || 'Untitled to-do',
          hay: [t.title, t.notes, t.category].join(' '),
          keywords: ['task', 'tasks', 'to-do', 'todos', 'todo', 'due', 'overdue', t.repeat ? 'repeating recurring repeat' : '', cat?.label || ''].join(' '),
          sub: [t.done ? 'Done' : 'Open', t.due ? relativeDay(t.due) : 'Someday', t.time ? timeRange(t.time, t.end || '') : '', t.priority === 'high' ? 'High priority' : ''].filter(Boolean).join(' · ')
        };
      })
  },
  {
    kind: 'event', label: 'Events', icon: 'calendar', limit: 6, aliases: ['event', 'events', 'calendar', 'appointment', 'appointments', 'meeting', 'meetings'],
    items: (state, today) => [...(state.events || [])]
      .sort((a, b) => Math.abs(dayValue(a.date) - dayValue(today)) - Math.abs(dayValue(b.date) - dayValue(today)) || String(a.date).localeCompare(String(b.date)))
      .map((e) => {
        const cat = CATEGORY_META[e.category];
        return {
          kind: 'event', id: e.id, icon: 'calendar', title: e.title || 'Untitled event',
          hay: [e.title, e.location, e.notes].join(' '),
          keywords: ['event', 'events', 'calendar', 'appointment', 'appointments', 'meeting', 'meetings', cat?.label || '', e.category || ''].join(' '),
          sub: [relativeDay(e.date), e.start ? timeRange(e.start, e.end) : 'All day', e.location].filter(Boolean).join(' · ')
        };
      })
  },
  {
    kind: 'note', label: 'Notes', icon: 'notes', limit: 6, aliases: ['note', 'notes', 'memo', 'memos'],
    items: (state) => [...(state.notes || [])]
      .sort((a, b) => (Number(!!b.pinned) - Number(!!a.pinned)) || (noteTime(b) - noteTime(a)))
      .map((n) => ({
        kind: 'note', id: n.id, icon: 'notes', title: n.title || snippet(n.body, 80) || 'Untitled note',
        hay: [n.title, n.body, n.bookTitle].join(' '),
        keywords: 'note notes memo memos',
        sub: [n.bookId ? 'Book note' : 'Note', n.pinned ? 'Pinned' : '', n.title ? snippet(n.body, 70) : ''].filter(Boolean).join(' · ')
      }))
  },
  {
    kind: 'web', label: 'Websites', icon: 'globe', limit: 6, aliases: ['website', 'websites', 'site', 'sites', 'web', 'link', 'links', 'bookmark', 'bookmarks'],
    items: (state) => sortWebLinks(state.webLinks)
      .map((l) => {
        const cat = WEB_CATEGORIES[webCategoryOf(l)];
        return {
          kind: 'web', id: l.id, icon: cat.icon, title: l.name || 'Website',
          hay: webSearchText(l),
          keywords: ['website', 'websites', 'site', 'sites', 'link', 'links', 'bookmark', 'bookmarks', 'web', cat.label].join(' '),
          sub: ['Website', webHost(l.url), cat.label, l.note ? snippet(l.note, 50) : ''].filter(Boolean).join(' · ')
        };
      })
  },
  {
    kind: 'goal', label: 'Goals', icon: 'target', limit: 5, aliases: ['goal', 'goals', 'target', 'targets'],
    items: (state) => (state.goals || []).map((g) => ({
      kind: 'goal', id: g.id, icon: 'target', title: g.title || 'Untitled goal',
      hay: [g.title, g.why, g.category, g.unit].join(' '),
      keywords: 'goal goals target targets aim aims',
      sub: [g.completed ? 'Complete' : `${pct(g.current, g.target)}% there`, g.category].filter(Boolean).join(' · ')
    }))
  },
  {
    kind: 'book', label: 'Books', icon: 'books', limit: 5, aliases: ['book', 'books', 'novel', 'novels'],
    items: (state) => (state.books || []).map((b) => ({
      kind: 'book', id: b.id, icon: 'books', title: b.title || 'Untitled book',
      hay: [b.title, b.author].join(' '),
      keywords: ['book', 'books', 'novel', 'author', 'library', 'shelf', b.status === 'reading' ? 'reading currently reading' : ''].join(' '),
      sub: [BOOK_STATUS[b.status] || 'Book', b.author].filter(Boolean).join(' · ')
    }))
  },
  {
    kind: 'journal', label: 'Journal', icon: 'journal', limit: 5, aliases: ['journal', 'journals', 'entry', 'entries', 'diary'],
    items: (state) => [...(state.journal || [])]
      .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')))
      .map((j) => ({
        kind: 'journal', id: j.id, icon: 'journal', title: snippet(j.text || j.gratitude || j.prompt || 'Journal page', 80),
        hay: [j.text, j.gratitude, j.prompt].join(' '),
        keywords: 'journal journals entry entries diary reflection',
        sub: `Journal · ${fmtDate(j.date, { month: 'short', day: 'numeric', year: 'numeric' })}`
      }))
  },
  {
    kind: 'habit', label: 'Habits', icon: 'habits', limit: 5, aliases: ['habit', 'habits', 'ritual', 'rituals', 'routine', 'routines'],
    items: (state, today) => (state.habits || []).map((h) => ({
      kind: 'habit', id: h.id, icon: h.icon || 'habits', title: h.name || 'Untitled habit',
      hay: h.name || '',
      keywords: 'habit habits ritual rituals routine routines',
      sub: `Habit · ${habitDone(h, today) ? 'Done today' : 'Not yet today'}`
    }))
  },
  {
    kind: 'workout', label: 'Workouts', icon: 'gym', limit: 5, aliases: ['workout', 'workouts', 'exercise', 'exercises', 'gym', 'training'],
    items: (state) => [...(state.workouts || [])]
      .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')) || (Number(b.importedAt) || 0) - (Number(a.importedAt) || 0))
      .map((w) => ({
        kind: 'workout', id: w.id, icon: 'gym', title: w.name || 'Workout',
        hay: [w.name, w.type, w.notes, ...(w.exercises || []).map((ex) => ex.name)].join(' '),
        keywords: 'workout workouts exercise exercises training gym session',
        sub: ['Workout', relativeDay(w.date), w.durationMin ? `${w.durationMin} min` : ''].filter(Boolean).join(' · ')
      }))
  },
  {
    kind: 'deck', label: 'Flashcards', icon: 'cards', limit: 5, aliases: ['flashcard', 'flashcards', 'deck', 'decks', 'card', 'cards'],
    items: (state) => (state.decks || []).map((d) => ({
      kind: 'deck', id: d.id, icon: 'cards', title: d.name || 'Untitled deck',
      hay: [d.name, ...(d.cards || []).flatMap((c) => [c.front, c.back])].join(' '),
      keywords: 'flashcard flashcards deck decks card cards study',
      sub: `Flashcards · ${plural((d.cards || []).length, 'card', 'cards')}`
    }))
  },
  {
    kind: 'expense', label: 'Expenses', icon: 'money', limit: 5, aliases: ['expense', 'expenses', 'spending', 'spend', 'cost', 'costs'],
    items: (state) => {
      const currency = state.profile?.currency || 'USD';
      return [...(state.expenses || [])]
        .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')))
        .map((e) => {
          const meta = EXPENSE_CATEGORIES[e.category] || EXPENSE_CATEGORIES.other;
          return {
            kind: 'expense', id: e.id, icon: 'money', title: e.title || 'Expense',
            hay: [e.title, meta.label, e.notes].join(' '),
            keywords: ['expense', 'expenses', 'spending', 'spend', 'cost', 'costs', 'money', meta.label].join(' '),
            sub: `Expense · ${fmtMoneyShort(e.amount, currency)} · ${meta.label} · ${fmtDate(e.date, { month: 'short', day: 'numeric' })}`
          };
        });
    }
  },
  {
    kind: 'bill', label: 'Bills', icon: 'receipt', limit: 5, aliases: ['bill', 'bills', 'subscription', 'subscriptions', 'monthly'],
    items: (state) => {
      const currency = state.profile?.currency || 'USD';
      return [...(state.bills || [])]
        .map((b) => {
          let paid = false;
          let day = b.dueDay;
          try { const info = billDueInfo(b); paid = !!info.paid; day = info.day ?? day; } catch { /* keep the stored details */ }
          return { b, paid, day };
        })
        .sort((x, y) => Number(x.paid) - Number(y.paid) || (Number(x.day) || 31) - (Number(y.day) || 31))
        .map(({ b, paid, day }) => {
          const meta = EXPENSE_CATEGORIES[b.category] || EXPENSE_CATEGORIES.other;
          return {
            kind: 'bill', id: b.id, icon: 'receipt', title: b.name || 'Bill',
            hay: [b.name, b.notes, b.category, meta.label].join(' '),
            keywords: ['bill', 'bills', 'subscription', 'subscriptions', 'recurring', 'monthly', meta.label].join(' '),
            sub: ['Bill', fmtMoneyShort(b.amount, currency), `due day ${day ?? '—'}`, paid ? 'Paid this month' : 'Unpaid'].join(' · ')
          };
        });
    }
  },
  {
    kind: 'study', label: 'Study sessions', icon: 'timer', limit: 5, aliases: ['study', 'session', 'sessions', 'focus'],
    items: (state) => [...(state.studySessions || [])]
      .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')) || (Number(b.createdAt) || 0) - (Number(a.createdAt) || 0))
      .map((s) => ({
        kind: 'study', id: s.id, icon: 'timer', title: `${s.subject || 'Study'} session`,
        hay: [s.subject, s.mode, 'study session focus studied'].join(' '),
        keywords: 'study studied session sessions focus timer learning revision',
        sub: ['Study', `${Number(s.minutes) || 0} min`, s.mode ? `${s.mode} mode` : '', s.date ? fmtDate(s.date, { month: 'short', day: 'numeric' }) : ''].filter(Boolean).join(' · ')
      }))
  },
  {
    kind: 'setting', label: 'Settings', icon: 'settings', limit: 5, aliases: ['setting', 'settings', 'budget', 'currency', 'theme', 'preferences', 'profile'],
    items: (state) => {
      const p = state.profile || {};
      const currency = p.currency || 'USD';
      const rows = [];
      if (p.name) rows.push({ id: 'name', title: 'Name', value: p.name });
      rows.push({ id: 'budget', title: 'Monthly budget', value: fmtMoneyShort(p.monthlyBudget || 0, currency) });
      rows.push({ id: 'currency', title: 'Currency', value: currency });
      rows.push({ id: 'weight-unit', title: 'Weight unit', value: p.weightUnit || 'kg' });
      if (p.weeklyGymGoal) rows.push({ id: 'weekly-gym-goal', title: 'Weekly gym goal', value: `${p.weeklyGymGoal} workouts a week` });
      if (p.weeklyStudyGoal) rows.push({ id: 'weekly-study-goal', title: 'Weekly study goal', value: `${p.weeklyStudyGoal} minutes a week` });
      if (p.booksGoal) rows.push({ id: 'books-goal', title: 'Reading goal', value: `${p.booksGoal} books a year` });
      if (p.theme) rows.push({ id: 'theme', title: 'Theme', value: p.theme });
      return rows.map((r) => ({
        kind: 'setting', id: r.id, icon: 'settings', title: r.title,
        hay: [r.title, r.value, 'setting settings preference preferences profile option options'].join(' '),
        keywords: 'setting settings preferences profile options',
        sub: `Setting · ${r.value}`
      }));
    }
  }
];

/** Search tasks, events, notes, goals, books, journal pages, habits, workouts,
 *  flashcards, expenses, bills, study sessions, websites and settings.
 *  Every meaningful word in the query must match, and common filler words are ignored. */
export function searchPlanner(state, query) {
  const base = norm(query);
  if (!base) return [];
  // Fold contractions/possessives and spaced or hyphenated “to do” before splitting on punctuation.
  const q = base.replace(/\bto[\s-]?dos?\b/g, 'todo').replace(/['’]s\b/g, '').replace(/['’]/g, ' ');
  const raw = q.split(/[^a-z0-9]+/).filter(Boolean).slice(0, 12);
  const meaningful = raw.filter((t) => !STOPWORDS.has(t));
  const tokens = (meaningful.length ? meaningful : raw).slice(0, 6);
  if (!tokens.length) return [];
  const today = todayKey();
  const out = [];
  let total = 0;
  for (const group of GROUPS) {
    if (total >= 40) break;
    const aliases = group.aliases || [];
    const categoryQuery = aliases.length > 0 && tokens.every((t) => aliases.includes(t));
    const scored = [];
    for (const item of group.items(state || {}, today)) {
      const hay = norm([item.title, item.hay, item.sub, item.keywords].filter(Boolean).join(' '));
      const match = matchScore(hay, tokens);
      if (match > 0) scored.push({ ...item, score: match + (categoryQuery ? 8 : 0) });
    }
    scored.sort((a, b) => b.score - a.score);
    const take = scored.slice(0, Math.min(group.limit || 6, 40 - total));
    if (!take.length) continue;
    out.push({
      kind: group.kind, label: group.label, icon: group.icon, boosted: categoryQuery,
      items: take.map(({ hay, keywords, score, ...rest }) => rest)
    });
    total += take.length;
  }
  return out
    .sort((a, b) => Number(b.boosted) - Number(a.boosted))
    .map(({ boosted, ...group }) => group);
}

/** First result for the query, or null. Used when Enter is pressed in search. */
export function firstSearchResult(state, query) {
  const groups = searchPlanner(state, query);
  const first = groups[0]?.items?.[0];
  return first ? { kind: first.kind, id: first.id } : null;
}
