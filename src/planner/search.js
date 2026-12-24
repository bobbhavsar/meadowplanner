// Meadow Planner — search across the whole planner.
// Pure functions: give a state and a query, get grouped results back.
import {
  relativeDay, fmtDate, fmtMoneyShort, timeRange, habitDone, pct, todayKey, EXPENSE_CATEGORIES, WEB_CATEGORIES, webHost, webCategoryOf, sortWebLinks, webSearchText
} from './core.js';

function norm(value) {
  return String(value ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim();
}

/** Score one word: start of text beats start of a word, which beats a match inside a word. */
function scoreOf(hay, needle) {
  const i = hay.indexOf(needle);
  if (i < 0) return 0;
  if (i === 0) return 4;
  return /[\s\-–—/·,.:;(\[]/.test(hay.charAt(i - 1)) ? 3 : 1;
}

function matchScore(hay, tokens) {
  let total = 0;
  for (const token of tokens) {
    const s = scoreOf(hay, token);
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
    kind: 'task', label: 'To-dos', icon: 'todo', limit: 6,
    items: (state, today) => [...(state.tasks || [])]
      .sort((a, b) => (Number(!!a.done) - Number(!!b.done)) || String(a.due || '9999-99-99').localeCompare(String(b.due || '9999-99-99')) || String(a.time || '99').localeCompare(String(b.time || '99')))
      .map((t) => ({
        kind: 'task', id: t.id, icon: 'todo', title: t.title || 'Untitled to-do',
        hay: [t.title, t.notes, t.category].join(' '),
        sub: [t.done ? 'Done' : 'Open', t.due ? relativeDay(t.due) : 'Someday', t.time || '', t.priority === 'high' ? 'High priority' : ''].filter(Boolean).join(' · ')
      }))
  },
  {
    kind: 'event', label: 'Events', icon: 'calendar', limit: 6,
    items: (state, today) => [...(state.events || [])]
      .sort((a, b) => Math.abs(dayValue(a.date) - dayValue(today)) - Math.abs(dayValue(b.date) - dayValue(today)) || String(a.date).localeCompare(String(b.date)))
      .map((e) => ({
        kind: 'event', id: e.id, icon: 'calendar', title: e.title || 'Untitled event',
        hay: [e.title, e.location, e.notes].join(' '),
        sub: [relativeDay(e.date), e.start ? timeRange(e.start, e.end) : 'All day', e.location].filter(Boolean).join(' · ')
      }))
  },
  {
    kind: 'note', label: 'Notes', icon: 'notes', limit: 6,
    items: (state) => [...(state.notes || [])]
      .sort((a, b) => (Number(!!b.pinned) - Number(!!a.pinned)) || (noteTime(b) - noteTime(a)))
      .map((n) => ({
        kind: 'note', id: n.id, icon: 'notes', title: n.title || snippet(n.body, 80) || 'Untitled note',
        hay: [n.title, n.body, n.bookTitle].join(' '),
        sub: [n.bookId ? 'Book note' : 'Note', n.pinned ? 'Pinned' : '', n.title ? snippet(n.body, 70) : ''].filter(Boolean).join(' · ')
      }))
  },
  {
    kind: 'web', label: 'Websites', icon: 'globe', limit: 6,
    items: (state) => sortWebLinks(state.webLinks)
      .map((l) => {
        const cat = WEB_CATEGORIES[webCategoryOf(l)];
        return {
          kind: 'web', id: l.id, icon: cat.icon, title: l.name || 'Website',
          hay: webSearchText(l),
          sub: ['Website', webHost(l.url), cat.label, l.note ? snippet(l.note, 50) : ''].filter(Boolean).join(' · ')
        };
      })
  },
  {
    kind: 'goal', label: 'Goals', icon: 'target', limit: 5,
    items: (state) => (state.goals || []).map((g) => ({
      kind: 'goal', id: g.id, icon: 'target', title: g.title || 'Untitled goal',
      hay: [g.title, g.why].join(' '),
      sub: [g.completed ? 'Complete' : `${pct(g.current, g.target)}% there`, g.category].filter(Boolean).join(' · ')
    }))
  },
  {
    kind: 'book', label: 'Books', icon: 'books', limit: 5,
    items: (state) => (state.books || []).map((b) => ({
      kind: 'book', id: b.id, icon: 'books', title: b.title || 'Untitled book',
      hay: [b.title, b.author].join(' '),
      sub: [BOOK_STATUS[b.status] || 'Book', b.author].filter(Boolean).join(' · ')
    }))
  },
  {
    kind: 'journal', label: 'Journal', icon: 'journal', limit: 5,
    items: (state) => [...(state.journal || [])]
      .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')))
      .map((j) => ({
        kind: 'journal', id: j.id, icon: 'journal', title: snippet(j.text || j.gratitude || j.prompt || 'Journal page', 80),
        hay: [j.text, j.gratitude, j.prompt].join(' '),
        sub: `Journal · ${fmtDate(j.date, { month: 'short', day: 'numeric', year: 'numeric' })}`
      }))
  },
  {
    kind: 'habit', label: 'Habits', icon: 'habits', limit: 5,
    items: (state, today) => (state.habits || []).map((h) => ({
      kind: 'habit', id: h.id, icon: h.icon || 'habits', title: h.name || 'Untitled habit',
      hay: h.name || '',
      sub: `Habit · ${habitDone(h, today) ? 'Done today' : 'Not yet today'}`
    }))
  },
  {
    kind: 'workout', label: 'Workouts', icon: 'gym', limit: 5,
    items: (state) => [...(state.workouts || [])]
      .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')) || (Number(b.importedAt) || 0) - (Number(a.importedAt) || 0))
      .map((w) => ({
        kind: 'workout', id: w.id, icon: 'gym', title: w.name || 'Workout',
        hay: [w.name, w.type, w.notes, ...(w.exercises || []).map((ex) => ex.name)].join(' '),
        sub: ['Workout', relativeDay(w.date), w.durationMin ? `${w.durationMin} min` : ''].filter(Boolean).join(' · ')
      }))
  },
  {
    kind: 'deck', label: 'Flashcards', icon: 'cards', limit: 5,
    items: (state) => (state.decks || []).map((d) => ({
      kind: 'deck', id: d.id, icon: 'cards', title: d.name || 'Untitled deck',
      hay: [d.name, ...(d.cards || []).flatMap((c) => [c.front, c.back])].join(' '),
      sub: `Flashcards · ${plural((d.cards || []).length, 'card', 'cards')}`
    }))
  },
  {
    kind: 'expense', label: 'Expenses', icon: 'money', limit: 5,
    items: (state) => {
      const currency = state.profile?.currency || 'USD';
      return [...(state.expenses || [])]
        .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')))
        .map((e) => {
          const meta = EXPENSE_CATEGORIES[e.category] || EXPENSE_CATEGORIES.other;
          return {
            kind: 'expense', id: e.id, icon: 'money', title: e.title || 'Expense',
            hay: [e.title, meta.label].join(' '),
            sub: `Expense · ${fmtMoneyShort(e.amount, currency)} · ${meta.label} · ${fmtDate(e.date, { month: 'short', day: 'numeric' })}`
          };
        });
    }
  }
];

/** Search to-dos, events, notes, goals, books, journal pages, habits, workouts,
 *  flashcards and expenses. Every word in the query must match. */
export function searchPlanner(state, query) {
  const q = norm(query);
  if (!q) return [];
  const tokens = q.split(' ').filter(Boolean).slice(0, 6);
  const today = todayKey();
  const out = [];
  let total = 0;
  for (const group of GROUPS) {
    if (total >= 40) break;
    const scored = [];
    for (const item of group.items(state || {}, today)) {
      const score = matchScore(norm(item.hay || item.title || ''), tokens);
      if (score > 0) scored.push({ ...item, score });
    }
    scored.sort((a, b) => b.score - a.score);
    const take = scored.slice(0, Math.min(group.limit || 6, 40 - total));
    if (!take.length) continue;
    out.push({
      kind: group.kind, label: group.label, icon: group.icon,
      items: take.map(({ hay, score, ...rest }) => rest)
    });
    total += take.length;
  }
  return out;
}

/** First result for the query, or null. Used when Enter is pressed in search. */
export function firstSearchResult(state, query) {
  const groups = searchPlanner(state, query);
  const first = groups[0]?.items?.[0];
  return first ? { kind: first.kind, id: first.id } : null;
}
