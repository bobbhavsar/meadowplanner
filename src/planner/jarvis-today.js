// Meadow Planner — Jarvis commands for Today widgets and the living hero illustration.
// Pure language handling: works on plain state + api hooks, no DOM.
import { HERO_ART_OPTIONS, HERO_ART_IDS, TODAY_WIDGETS, TODAY_WIDGET_IDS } from './core.js';
import { result } from './jarvis-utils.js';

const TODAY_WIDGET_ALIASES = {
  big3: ['big 3', 'big3', 'big three', 'top 3', 'top three', 'priorities', 'three things', 'three things that matter'],
  score: ['score', 'productivity', 'productivity score', 'daily score', 'momentum', 'momentum score'],
  schedule: ['schedule', 'today schedule', 'todays schedule', 'timeline', 'events', 'calendar', 'day plan', 'dayplan', 'day planner', 'minute by minute', 'today plan', 'plan for today', 'time blocks'],
  rituals: ['rituals', 'ritual', 'habits', 'habit', 'daily rituals', 'wellness', 'habits wellness', 'habits and wellness', 'rituals wellness', 'rituals and wellness'],
  garden: ['garden', 'your garden', 'garden level', 'level', 'trophies'],
  gym: ['gym', 'gym snapshot', 'workout', 'workouts', 'movement', 'exercise', 'exercises'],
  study: ['study', 'study snapshot', 'focus', 'focus snapshot', 'study focus', 'study and focus', 'study sessions'],
  todos: ['todo', 'todos', 'to do', 'to dos', 'to-do', 'to-dos', 'tasks', 'task', 'next steps', 'next small steps', 'small steps', 'open todos'],
  mood: ['mood', 'mood check in', 'mood checkin', 'mood card', 'daily mood', 'check in']
};
const ART_ALIASES = {
  meadow: ['meadow', 'living meadow', 'green meadow', 'grass', 'grassland', 'flowers', 'flower', 'hill', 'hills', 'daylight'],
  aurora: ['aurora', 'aurora sky', 'northern lights', 'northern light', 'lights', 'sky'],
  constellation: ['constellation', 'star map', 'starmap', 'starscape', 'stars', 'star', 'sprout', 'night sky', 'starry sky'],
  orbit: ['orbit', 'daily orbit', 'solar system', 'planets', 'planet', 'sun', 'space', 'solar']
};

function jvNorm(text) {
  return String(text || '').toLowerCase().replace(/[’]/g, "'").replace(/[^a-z0-9]+/g, ' ').replace(/\s+/g, ' ').trim();
}
function jvHasPhrase(text, phrase) {
  const q = jvNorm(text), p = jvNorm(phrase);
  if (!q || !p) return false;
  return q === p || q.startsWith(`${p} `) || q.endsWith(` ${p}`) || q.includes(` ${p} `);
}
function stripDisplayEdges(text) {
  const edge = new Set(['widget', 'widgets', 'card', 'cards', 'section', 'sections', 'tile', 'tiles', 'panel', 'panels', 'today', 'todays', 'page', 'the', 'my', 'a', 'an', 'please', 'from', 'on', 'off', 'to']);
  const words = jvNorm(text).split(' ').filter(Boolean);
  while (words.length && edge.has(words[0])) words.shift();
  while (words.length && edge.has(words[words.length - 1])) words.pop();
  return words.join(' ');
}
function findAllTodayWidgetIds(text) {
  const tokens = jvNorm(text).split(' ').filter(Boolean);
  const found = {};
  for (const [id, aliases] of Object.entries(TODAY_WIDGET_ALIASES)) {
    let best = -1;
    for (const alias of aliases) {
      const at = jvNorm(alias).split(' ').filter(Boolean);
      if (!at.length) continue;
      for (let i = 0; i + at.length <= tokens.length; i++) {
        if (at.every((w, j) => tokens[i + j] === w)) { best = i; break; }
      }
      if (best >= 0) break;
    }
    if (best >= 0) found[id] = best;
  }
  return Object.entries(found).sort((a, b) => a[1] - b[1]).map(([id]) => id);
}
function findTodayWidgetsIn(phrase) {
  let raw = String(phrase || '').toLowerCase().replace(/[’]/g, "'");
  raw = raw
    .replace(/\b(?:from|on|off)\s+(?:the\s+|my\s+)?today(?:'s)?(?:\s+page)?\b/g, ' ')
    .replace(/\bto\s+(?:my\s+|the\s+)?today(?:'s)?(?:\s+page)?\b/g, ' ');
  return findAllTodayWidgetIds(raw);
}
function findArtOptionId(text) {
  let s = String(text || '').toLowerCase().replace(/[’]/g, "'");
  s = s.replace(/[.!?]+$/g, '').replace(/^(?:the|a|an|my)\s+/i, '').replace(/\s+(?:art|artwork|illustration|animation|scene|background)$/i, '').trim();
  const q = stripDisplayEdges(s.replace(/\b(?:today'?s?|hero|background|please|on|for|into|as|to)\b/gi, ' '));
  if (!q) return null;
  for (const [id, aliases] of Object.entries(ART_ALIASES)) {
    if (aliases.some((a) => jvNorm(a) === q)) return id;
  }
  for (const [id, aliases] of Object.entries(ART_ALIASES)) {
    if (aliases.some((a) => jvNorm(a).length >= 4 && jvHasPhrase(q, a))) return id;
  }
  return null;
}
function heroArtOption(id) {
  return HERO_ART_OPTIONS.find((o) => o.id === id) || HERO_ART_OPTIONS[0];
}
function artNames() {
  return HERO_ART_OPTIONS.map((o) => o.name).join(', ');
}
const WIDGET_GUIDE = 'Big 3, score, day plan, rituals, garden, gym, study, to-dos or mood';
const WIDGET_GUIDE_QUERY = 'Try Big 3, score, day plan, rituals, garden, gym, study, to-dos or mood. Say “what widgets are on today?” to see them.';

export function handleTodayDisplayCommand(cleaned, lower, state, api) {
  const hiddenList = Array.isArray(state.profile?.todayHidden) ? state.profile.todayHidden : [];
  const hidden = new Set(TODAY_WIDGET_IDS.filter((id) => hiddenList.includes(id)));
  const shownOpts = TODAY_WIDGETS.filter((w) => !hidden.has(w.id));
  const hiddenOpts = TODAY_WIDGETS.filter((w) => hidden.has(w.id));
  const nameOf = (id) => (TODAY_WIDGETS.find((w) => w.id === id) || {}).name || id;
  const namesOf = (ids) => ids.map(nameOf);
  const joinNames = (names) => (names.length <= 1 ? (names[0] || '') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`);
  // Today keeps the legacy todayHidden list and the per-page map in step, like the picker does.
  const setTodayHidden = (s, ids) => {
    const clean = TODAY_WIDGET_IDS.filter((id) => ids.includes(id));
    s.profile.todayHidden = clean;
    if (!s.profile.widgetHidden || typeof s.profile.widgetHidden !== 'object' || Array.isArray(s.profile.widgetHidden)) s.profile.widgetHidden = {};
    if (clean.length) s.profile.widgetHidden.today = clean;
    else delete s.profile.widgetHidden.today;
    s.profile.updatedAt = Date.now();
  };
  const art = heroArtOption(state.profile?.heroArt);

  // Questions about Today widgets.
  const widgetQuestions = [
    /^(?:what|which)\s+(?:are\s+)?(?:the\s+|my\s+)?(?:today\s+)?widgets?(?:\s+(?:are\s+|do i have\s+|is\s+)?(?:on|showing|shown|visible|enabled|active|disabled|hidden|off))?(?:\s+(?:on|for)\s+(?:my\s+|the\s+)?today(?:\s+page)?)?\??$/,
    /^(?:what|which)\s+(?:today\s+)?widgets?\s+(?:are\s+|do i have\s+)?(?:on|showing|shown|visible|enabled|active|disabled|hidden)\b.*\??$/,
    /^(?:what|which)\s+(?:today\s+)?widgets?\s+do i have(?:\s+(?:on|for)\s+today)?\??$/,
    /^(?:list|show me)\s+(?:the\s+|my\s+|all\s+)?(?:today\s+)?widgets?(?:\s+(?:on|for)\s+today)?\??$/,
    /^(?:today'?s?\s+widgets?|today\s+page\s+widgets?|widgets?\s+(?:on|for)\s+today)\??$/,
    /^what(?:'s| is)\s+(?:hidden|showing|shown)\s+on\s+(?:my\s+|the\s+)?today(?:\s+page)?\??$/
  ];
  if (widgetQuestions.some((re) => re.test(lower))) {
    if (!hidden.size) {
      return result(`All ${TODAY_WIDGETS.length} Today widgets are showing: ${shownOpts.map((w) => w.name).join(', ')}. Say “hide the gym widget” if you want a calmer page.`);
    }
    const shownText = shownOpts.length ? shownOpts.map((w) => w.name).join(', ') : 'none — just the hero and your greeting';
    return result(`Today shows ${shownOpts.length} of ${TODAY_WIDGETS.length} widgets: ${shownText}. Hidden: ${joinNames(hiddenOpts.map((w) => w.name))}. Say “show the mood widget” or “show all widgets” to bring them back.`);
  }

  // Open the widget picker.
  const openWidgets =
    /^(?:customize|edit|change|manage|choose|pick|arrange|open)\s+(?:the\s+|my\s+|what(?:'s)?\s+)?(?:today(?:'s)?\s+(?:page|widgets?|widget\s+picker|widget\s+settings|layout)|widgets?\s+(?:picker|settings|on today|for today)|widgets?)$/.test(lower)
    || /^(?:customize|change|choose|edit)\s+(?:what|which)\s+(?:shows?|widgets?\s+show)\s+(?:on|for)\s+today\??$/.test(lower)
    || /^(?:customize\s+today|today\s+widget\s+settings|widget\s+settings|widget\s+picker|today\s+page\s+widgets?|today\s+layout)$/.test(lower)
    || /^open\s+today\s+(?:widgets?|widget\s+picker|widget\s+settings)$/.test(lower);
  if (openWidgets) {
    if (api.openTodayWidgets) {
      api.openTodayWidgets();
      return result('Opening Today page widgets. Turn a widget on or off; your changes save straight away.', { undoable: false });
    }
    if (api.navigate) {
      api.navigate('settings');
      return result('Opening Settings. Find Page widgets to choose what shows on Today.', { undoable: false });
    }
    return result('Open Today and tap Customize to choose what shows below the hero.');
  }

  // Hide or show every widget.
  const hideAll = [
    /^(?:hide|turn off|switch off|disable)\s+(?:all|every|everything)(?:\s+(?:of\s+)?(?:the\s+|my\s+)?(?:today\s+)?(?:widgets?|cards?|sections?|tiles?|panels?))?(?:\s+(?:on|from|off)\s+(?:my\s+|the\s+)?today(?:\s+page)?)?$/,
    /^(?:remove|delete|clear|drop)\s+(?:all|every|everything)\s+(?:(?:of\s+)?(?:the\s+|my\s+)?(?:today\s+)?(?:widgets?|cards?|sections?|tiles?|panels?)(?:\s+(?:from|off|on)\s+(?:my\s+|the\s+)?today(?:\s+page)?)?|(?:from|off|on)\s+(?:my\s+|the\s+)?today(?:\s+page)?)$/,
    /^(?:clear|reset)\s+(?:my\s+|the\s+)?today(?:'s)?\s+(?:widgets?|page|layout)$/,
    /^(?:hide|clear|remove)\s+(?:all|the)\s+widgets?\s+(?:on|from)\s+today$/
  ];
  if (hideAll.some((re) => re.test(lower))) {
    if (hidden.size === TODAY_WIDGET_IDS.length) return result('Every Today widget is already hidden. The hero and your greeting are the whole page.');
    api.perform((s) => setTodayHidden(s, TODAY_WIDGET_IDS));
    return result('Very well. I have hidden every widget on Today. The hero and your greeting stay. Say “show all widgets” when you want them back.', { changed: true });
  }
  const showAll = [
    /^(?:show|show me|turn on|switch on|enable|restore|bring back|put back|reset)\s+(?:all|every|everything)(?:\s+(?:of\s+)?(?:the\s+|my\s+)?(?:today\s+)?(?:widgets?|cards?|sections?|tiles?|panels?))?(?:\s+(?:on|to|for|from|off)\s+(?:my\s+|the\s+)?today(?:\s+page)?)?$/,
    /^(?:show|show me|restore|reset|bring back|put back)\s+(?:the\s+|my\s+|all\s+)?(?:today\s+)?widgets?(?:\s+(?:on|for|to)\s+today)?$/,
    /^(?:reset|restore)\s+(?:my\s+|the\s+)?today(?:'s)?\s+(?:widgets?|page|layout)$/
  ];
  if (showAll.some((re) => re.test(lower))) {
    if (!hidden.size) return result(`All ${TODAY_WIDGETS.length} Today widgets are already showing.`);
    api.perform((s) => setTodayHidden(s, []));
    return result(`All ${TODAY_WIDGETS.length} Today widgets are showing again.`, { changed: true });
  }

  // Hide one or more widgets.
  const hideM = cleaned.match(/^(hide|turn off|switch off|disable|remove|delete|drop)\s+(.+)$/i);
  if (hideM) {
    const verb = hideM[1].toLowerCase(), target = hideM[2];
    const hasWidgetWord = /\b(?:widget|widgets|card|cards|section|sections|tile|tiles|panel|panels)\b/i.test(target);
    const safeVerb = /^(?:hide|turn off|switch off|disable)$/.test(verb);
    // remove/delete/drop must name a widget/card so they never steal "delete workout from today".
    const ids = findTodayWidgetsIn(target);
    if (safeVerb || (ids.length && hasWidgetWord)) {
      if (ids.length) {
        const toHide = ids.filter((id) => !hidden.has(id));
        if (!toHide.length) {
          const names = namesOf(ids);
          return result(`${joinNames(names)} ${names.length === 1 ? 'is' : 'are'} already hidden from Today.`);
        }
        api.perform((s) => {
          const set = new Set(Array.isArray(s.profile.todayHidden) ? s.profile.todayHidden : []);
          toHide.forEach((id) => set.add(id));
          setTodayHidden(s, [...set]);
        });
        const names = namesOf(toHide);
        return result(names.length === 1 ? `At once. ${names[0]} is hidden from Today.` : `At once. Hidden from Today: ${joinNames(names)}.`, { changed: true });
      }
      if (hasWidgetWord && safeVerb) return result(`I could not match that to a Today widget. ${WIDGET_GUIDE_QUERY}`);
    }
  }

  // Show one or more widgets.
  const showM = cleaned.match(/^(show(?:\s+me)?|turn on|switch on|enable|restore|bring back|put back|display|add)\s+(.+)$/i);
  if (showM) {
    const verb = showM[1].toLowerCase(), target = showM[2];
    const hasWidgetWord = /\b(?:widget|widgets|card|cards|section|sections|tile|tiles|panel|panels)\b/i.test(target);
    const hasTodayContext = /\b(?:to|on|for|from|off)\s+(?:the\s+|my\s+)?today(?:\s+page)?\b/i.test(target) || /\b(?:today'?s?|today)\s+(?:page|widgets?|layout)\b/i.test(target);
    const safeVerb = /^(?:turn on|switch on|enable|restore|bring back|put back)$/.test(verb);
    const ids = findTodayWidgetsIn(target);
    // Bare "show score" / "show mood" restores it only when that widget is hidden.
    const bareRestore = /^(?:show|show me)$/.test(verb) && ids.some((id) => hidden.has(id));
    // add is also used for notes and flashcards; it means a widget only when the target says widget or today.
    const addIsWidget = verb !== 'add' || /\bwidgets?\b/i.test(target) || hasTodayContext;
    if (addIsWidget && (hasWidgetWord || hasTodayContext || safeVerb || bareRestore)) {
      if (ids.length) {
        const toShow = ids.filter((id) => hidden.has(id));
        if (!toShow.length) {
          const names = namesOf(ids);
          return result(`${joinNames(names)} ${names.length === 1 ? 'is' : 'are'} already showing on Today.`);
        }
        api.perform((s) => {
          const set = new Set(Array.isArray(s.profile.todayHidden) ? s.profile.todayHidden : []);
          toShow.forEach((id) => set.delete(id));
          setTodayHidden(s, [...set]);
        });
        const names = namesOf(toShow);
        return result(names.length === 1 ? `Of course. ${names[0]} is back on Today.` : `Of course. Back on Today: ${joinNames(names)}.`, { changed: true });
      }
      if (hasWidgetWord) return result(`I could not match that to a Today widget. ${WIDGET_GUIDE}.`);
    }
  }

  // Hero illustration: questions, next, set by name.
  const artQuestions = [
    /^(?:what|which)\s+(?:is\s+|are\s+)?(?:my\s+|the\s+|today'?s?\s+)?(?:hero\s+|background\s+)?(?:art|artwork|illustration|animation|scene|background)(?:\s+(?:is\s+)?(?:on|showing|shown|active|set|playing|displayed|visible)(?:\s+(?:on|for)?\s*today'?s?(?:\s+page)?)?|\s+(?:on|for)\s+today'?s?(?:\s+page)?|\s+am i using)?\??$/,
    /^what(?:'s| is)\s+(?:(?:on|for)\s+today(?:'s)?|today'?s?|the|my|current)\s+(?:hero\s+|background\s+)?(?:art|artwork|illustration|animation|scene|background)(?:\s+(?:on|for)\s+today)?\??$/,
    /^what(?:'s| is)\s+(?:the\s+)?(?:hero\s+|background\s+)?(?:art|artwork|illustration|animation|scene|background)(?:\s+(?:on|for)\s+today)?\??$/,
    /^(?:today'?s?|current)\s+(?:hero\s+|background\s+)?(?:art|artwork|illustration|animation|scene|background)\??$/,
    /^what(?:'s| is)\s+(?:the\s+|my\s+)?(?:current|today'?s?)\s+(?:hero\s+|background\s+)?(?:art|artwork|illustration|animation|scene|background)(?:\s+(?:am i using|do i have|is (?:on|showing|active|set)|on today|for today))?\??$/,
    /^(?:what|which)\s+(?:is\s+|are\s+)?(?:the\s+|my\s+)?(?:current|today'?s?)\s+(?:hero\s+|background\s+)?(?:art|artwork|illustration|animation|scene|background)(?:\s+(?:am i using|do i have|is (?:on|showing|active|set)|on today|for today))?\??$/,
    /^what(?:'s| is)\s+my\s+today\s+(?:hero\s+|background\s+)?(?:art|artwork|illustration|animation|scene|background)\??$/,
    /^(?:what|which)\s+(?:hero\s+|background\s+)?(?:art|artwork|illustration|animation|scene|background)\s+(?:do i have|am i using)(?:\s+(?:(?:on|for)\s+)?today)?\??$/
  ];
  if (artQuestions.some((re) => re.test(lower))) {
    return result(`Today’s illustration is ${art.name}. ${art.hint} Say “switch the animation” for the next one, or “set today’s art to aurora”.`);
  }
  const cycleArt = () => {
    const idx = HERO_ART_IDS.indexOf(state.profile?.heroArt);
    const nextId = HERO_ART_IDS[(idx + 1 + HERO_ART_IDS.length) % HERO_ART_IDS.length];
    const next = heroArtOption(nextId);
    api.perform((s) => { s.profile.heroArt = nextId; s.profile.updatedAt = Date.now(); });
    return result(`Today’s illustration is now ${next.name}. ${next.tip}`, { changed: true });
  };
  const artCycle = [
    /^(?:switch|change|cycle|next|rotate|swap|flip)\s+(?:to\s+the\s+)?(?:next\s+|another\s+|different\s+)?(?:today'?s?\s+|the\s+today\s+|the\s+|my\s+)?(?:hero\s+|background\s+|today\s+)?(?:art|artwork|illustration|animation|scene|background)(?:\s+(?:please|again|for me|on today|to the next one))?$/,
    /^(?:next|another|different)\s+(?:today\s+|hero\s+|background\s+)?(?:art|artwork|illustration|animation|scene|background)(?:\s+please)?$/,
    /^(?:switch|cycle|change|flip|rotate)\s+(?:the\s+)?(?:art|artwork|illustration|animation|scene|background)\s+to\s+(?:the\s+)?(?:next|another)(?:\s+one)?$/
  ];
  if (artCycle.some((re) => re.test(lower))) return cycleArt();

  const applyArt = (id) => {
    const opt = heroArtOption(id);
    if (state.profile?.heroArt === id) return result(`Today’s illustration is already ${opt.name}. Say “switch the animation” to try another.`);
    api.perform((s) => { s.profile.heroArt = id; s.profile.updatedAt = Date.now(); });
    return result(`As you wish. Today’s illustration is now ${opt.name}. ${opt.tip}`, { changed: true });
  };
  const artSet = cleaned.match(/^(?:set|change|switch|make|put|use|show|display|turn)\s+(?:today'?s?\s+|the\s+today\s+|today\s+|the\s+|my\s+)?(?:hero\s+|background\s+|today\s+)?(?:art|artwork|illustration|animation|scene|background)\s*(?:to|as|into|on)?\s+(.+)$/i)
    || cleaned.match(/^(?:set|change|switch|make|use|put|choose|pick)\s+(?:the\s+|my\s+)?(.+?)\s+(?:as\s+|for\s+|on\s+)?(?:today'?s?\s+|the\s+today\s+|the\s+)?(?:hero\s+|background\s+)?(?:art|artwork|illustration|animation|scene|background)(?:\s+(?:on|for|to)\s+today)?$/i);
  if (artSet) {
    const target = artSet[1].trim();
    if (/^(?:the\s+)?(?:next|another|different)(?:\s+one)?$/i.test(target)) return cycleArt();
    const id = findArtOptionId(target);
    if (!id) return result(`I know four Today illustrations: ${artNames()}. For example, “set today’s art to aurora”.`);
    return applyArt(id);
  }
  const putOnToday = cleaned.match(/^(?:put|set|switch|change|make|use|show)\s+(.+?)\s+(?:on|as|for)\s+(?:my\s+|the\s+)?today(?:'s)?(?:\s+(?:art|illustration|animation|scene|hero))?$/i);
  if (putOnToday) {
    const id = findArtOptionId(putOnToday[1]);
    if (id) return applyArt(id);
  }
  return null;
}
