// Meadow Planner — view router.
import { renderToday } from './views-core.js';
import { renderCalendar, renderTodos, renderGoals } from './views-plan.js';
import { renderHabits, renderGym, renderStudy } from './views-grow.js';
import { renderJournal, renderBooks, renderMoney, renderNotes, renderSettings } from './views-life.js';
import { renderInsights } from './views-insights.js';
import { renderWeb } from './views-web.js';
import { renderMusic } from './views-music.js';

export function renderView(state, ui) {
  switch (ui.view) {
    case 'today': return renderToday(state, ui);
    case 'insights': return renderInsights(state, ui);
    case 'calendar': return renderCalendar(state, ui);
    case 'todos': return renderTodos(state, ui);
    case 'goals': return renderGoals(state, ui);
    case 'habits': return renderHabits(state, ui);
    case 'gym': return renderGym(state, ui);
    case 'study': return renderStudy(state, ui);
    case 'journal': return renderJournal(state, ui);
    case 'books': return renderBooks(state, ui);
    case 'music': return renderMusic(state, ui);
    case 'money': return renderMoney(state, ui);
    case 'notes': return renderNotes(state, ui);
    case 'web': return renderWeb(state, ui);
    case 'settings': return renderSettings(state, ui);
    default: return renderToday(state, ui);
  }
}
