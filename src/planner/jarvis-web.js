// Meadow Planner — Jarvis commands for the Web page launcher.
// Pure language handling: works on plain state + api hooks, no DOM.
import { WEB_CATEGORIES, WEB_COLORS, normalizeWebUrl, webHost, defaultWebName, guessWebCategory, uid, webCategoryOf, sortWebLinks } from './core.js';
import { result, cap, cleanPunct, stripQuotes, matchScore } from './jarvis-utils.js';

const CAT_WORDS = {
  school: 'school', class: 'school', classes: 'school', homework: 'school',
  study: 'study', studying: 'study', notes: 'study', revision: 'study', learning: 'study',
  tools: 'tools', tool: 'tools', utility: 'tools', utilities: 'tools',
  fun: 'fun', entertainment: 'fun', games: 'fun', game: 'fun', music: 'fun',
  other: 'other', misc: 'other', miscellaneous: 'other'
};
// One category alternation built from the same tables the page uses, so a new category needs no regex edits here.
const CAT_PATTERN = Object.keys({ ...WEB_CATEGORIES, ...CAT_WORDS })
  .sort((a, b) => b.length - a.length)
  .map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
  .join('|');
const SITE_NOUN = '(?:web\\s?sites?|websites?|sites?|links?|bookmarks?)';
const WEB_PAGE = '(?:web\\s?page|web\\s?sites?|websites?|sites?|bookmarks?|links?)';
// "add a link to my note …" / "add site visit to my calendar" belong to the notes and calendar handlers.
const ADD_RESERVED = /\b(?:to|into|in|on)\s+(?:my\s+|the\s+)?(?:notes?|calendar|journal|goals?|habits?|decks?|books?|workouts?|expenses?|to-?dos?|tasks?|(?:grocery|shopping|reading|to-do|todo) list|list)\b/i;
const PLACEHOLDER_NAME = /^(?:at|as|for|in|on|to|of|the|a|an|my|our|this|that|url|link|website|web|site|page|called|named)$/i;

function webNorm(value) {
  return String(value ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[’']/g, '').replace(/[^a-z0-9]+/g, ' ').replace(/\s+/g, ' ').trim();
}
function linksOf(state) {
  return Array.isArray(state?.webLinks) ? state.webLinks.filter((x) => x && x.id) : [];
}
function categoryFromWord(word) {
  const w = webNorm(word);
  if (!w) return null;
  if (WEB_CATEGORIES[w]) return w;
  return CAT_WORDS[w] || null;
}
function categoryInPhrase(text) {
  const words = String(text || '').toLowerCase().replace(/[^a-z\s]/g, ' ').split(/\s+/).filter(Boolean);
  for (const w of words) {
    const c = categoryFromWord(w);
    if (c) return c;
  }
  return null;
}
function categoryLabel(link) {
  return WEB_CATEGORIES[webCategoryOf(link)].label;
}

function linkMatchScore(link, q) {
  const name = webNorm(link.name);
  const host = webNorm(webHost(link.url));
  const base = host.split(' ')[0] || '';
  const qCompact = q.replace(/\s+/g, '');
  if (!q || !name) return 0;
  if (name === q || host === q || base === q || name.replace(/\s+/g, '') === qCompact) return 1;
  let s = matchScore(q, `${link.name || ''} ${webHost(link.url) || ''}`);
  if (base && (base === qCompact || (qCompact.length >= 4 && base.startsWith(qCompact)))) s = Math.max(s, 0.94);
  if (qCompact.length >= 4 && name.replace(/\s+/g, '').includes(qCompact)) s = Math.max(s, 0.88);
  return s;
}
/** Find a saved site by name or address, e.g. "schoology", "Google Drive", "khan". */
export function findWebLink(state, query, min = 0.62) {
  const q = webNorm(query);
  if (!q) return null;
  let best = null, bestScore = 0;
  for (const link of linksOf(state)) {
    const s = linkMatchScore(link, q);
    if (s > bestScore) { bestScore = s; best = link; }
  }
  return bestScore >= min ? best : null;
}

function stripSiteWords(phrase) {
  let s = String(phrase || '').trim().replace(/\s+/g, ' ');
  // Trailing "on my web page" / "to my web page" / "to the top" is about the page, not the site name.
  s = s.replace(new RegExp(`\\s+(?:to|on|from)\\s+(?:my\\s+|the\\s+)?${WEB_PAGE}$`, 'i'), '')
    .replace(/\s+(?:to|on)\s+(?:the\s+)?top$/i, '').trim();
  const edge = /^(?:the|my|our|a|an|saved|website|web site|site|link|bookmark|page|webpage|web page|for)\b[\s,:-]*/i;
  for (let i = 0; i < 8; i++) {
    const next = s.replace(edge, '').trim();
    if (next === s) break;
    s = next;
  }
  for (let i = 0; i < 5; i++) {
    const next = s.replace(/(?:[\s,:-]+)(?:website|web site|site|link|bookmark|page|for me|in a new tab|in new tab|new tab)$/i, '').trim();
    if (next === s) break;
    s = next;
  }
  return stripQuotes(s).trim();
}

function parseSiteEntry(target) {
  let s = String(target || '').trim().replace(/\s+/g, ' ')
    .replace(new RegExp(`\\s+(?:to|on|in)\\s+(?:my\\s+|the\\s+)?${WEB_PAGE}$`, 'i'), '').trim();
  let category = null;
  const catTail = s.match(/^(.*?)\s+(?:in|under|for|as)\s+(?:the\s+|my\s+)?([a-z]+)(?:\s+category)?$/i);
  if (catTail) {
    const c = categoryFromWord(catTail[2]);
    if (c) { category = c; s = catTail[1].trim(); }
  }
  const catHead = s.match(/^(?:in|under|for)\s+(?:the\s+|my\s+)?([a-z]+)\s+(.+)$/i);
  if (catHead) {
    const c = categoryFromWord(catHead[1]);
    if (c) { category = category || c; s = catHead[2].trim(); }
  }
  let urlPart = '', name = '';
  const urlAsName = s.match(/^(https?:\/\/\S+|(?:www\.)?[a-z0-9-]+(?:\.[a-z0-9-]+)+(?:\/\S*)?)\s+(?:as|named|called)\s+(.+)$/i);
  if (urlAsName) { urlPart = urlAsName[1]; name = urlAsName[2]; }
  if (!urlPart) {
    const atM = s.match(/^(.+?)\s+(?:at|@|url|link)\s+(\S+)$/i);
    if (atM) { name = atM[1]; urlPart = atM[2]; }
  }
  if (!urlPart) {
    const parts = s.split(' ');
    const last = parts[parts.length - 1];
    if (parts.length >= 2 && normalizeWebUrl(last)) { name = parts.slice(0, -1).join(' '); urlPart = last; }
    else if (parts.length === 1) {
      if (normalizeWebUrl(parts[0]) || /[.:/]/.test(parts[0])) urlPart = parts[0];
      else name = parts[0];
    }
    else if (normalizeWebUrl(s)) { urlPart = s; }
    else { name = s; }
  }
  name = stripQuotes(cleanPunct(name)).replace(/^(?:called|named)\s+/i, '').slice(0, 60);
  if (PLACEHOLDER_NAME.test(name.trim())) name = '';
  const rawUrl = stripQuotes(cleanPunct(urlPart));
  if (!rawUrl) return { error: 'missing-url', name };
  const url = normalizeWebUrl(rawUrl);
  if (!url) return { error: 'bad-url', rawUrl, name };
  if (!name) name = defaultWebName(url);
  return { name, url, category };
}

export function webListReply(state, category = null) {
  const links = sortWebLinks(linksOf(state)).filter((l) => !category || webCategoryOf(l) === category);
  const catName = category ? WEB_CATEGORIES[category].label.toLowerCase() : '';
  if (!links.length) {
    if (category) return result(`You have no ${catName} websites saved yet. Say “add website Schoology at schoology.com in ${category}” to save one, or “list my websites” to see every site.`, { undoable: false });
    return result('You have no websites saved yet. Say “add website Schoology at schoology.com” and I will keep it on your Web page.', { undoable: false });
  }
  const noun = category ? `${catName} site${links.length === 1 ? '' : 's'}` : `website${links.length === 1 ? '' : 's'}`;
  const lines = links.slice(0, 12).map((l) => `• ${l.name} — ${webHost(l.url) || l.url} · ${categoryLabel(l)}${l.pinned ? ' · pinned' : ''}`).join('\n');
  const more = links.length > 12 ? `\n…and ${links.length - 12} more.` : '';
  return result(`You have ${links.length} ${noun} on your Web page:\n${lines}${more}\nSay “open ${links[0].name}” to visit one in a new tab, or “add website …” to save another.`);
}

export function handleWebCommand(cleaned, lower, state, api = {}) {
  const links = linksOf(state);
  let m;

  // Pin or unpin a site: "pin website Notion", "pin website Notion to my web page", "pin Notion".
  if ((m = cleaned.match(new RegExp(`^(pin|unpin)\\s+(?:the\\s+|my\\s+)?(?:website|web\\s?site|site|link)\\s+(.+)$`, 'i')))
    || (m = cleaned.match(new RegExp(`^(pin|unpin)\\s+(.+?)\\s+(?:on|to)\\s+(?:my\\s+|the\\s+)?${WEB_PAGE}$`, 'i')))) {
    const want = m[1].toLowerCase() === 'pin';
    const target = stripSiteWords(m[2]);
    const link = findWebLink(state, target);
    if (!link) return result(`I could not find a website called “${cleanPunct(stripQuotes(target || m[2]))}” on your Web page. Say “list my websites” to see them.`, { undoable: false });
    if (!!link.pinned === want) return result(`“${link.name}” is already ${want ? 'pinned to the top' : 'not pinned'}.`, { undoable: false });
    const now = Date.now();
    api.perform((s) => {
      const item = (s.webLinks || []).find((x) => x.id === link.id);
      if (item) { item.pinned = want; item.updatedAt = now; }
    });
    return result(want ? `Pinned ${link.name} to the top of your Web page.` : `Unpinned ${link.name}. It stays on your Web page.`, { changed: true });
  }

  // Edit a site: rename, web address, category and note.
  if ((m = cleaned.match(/^(?:clear|remove|delete)\s+(?:the\s+)?note\s+(?:on|from|for)\s+(?:the\s+|my\s+)?(?:website|web\s?site|site|link|bookmark)\s+(.+?)\s*$/i))) {
    const link = findWebLink(state, stripSiteWords(m[1]));
    if (!link) return result(`I could not find a website called “${cap(cleanPunct(stripQuotes(m[1])))}” on your Web page. Say “list my websites” to see them.`);
    if (!String(link.note || '').trim()) return result(`${link.name} has no note saved.`, {});
    api.perform((s) => { const item = (s.webLinks || []).find((x) => x.id === link.id); if (item) { item.note = ''; item.updatedAt = Date.now(); } });
    return result(`Cleared the note on ${link.name}.`, { changed: true });
  }
  if ((m = cleaned.match(/^(?:rename|retitle)\s+(?:the\s+|my\s+)?(?:website|web\s?site|site|link|bookmark)\s+(.+?)\s+(?:to|as)\s+(.+)$/i))) {
    const link = findWebLink(state, stripSiteWords(m[1]));
    if (!link) return result(`I could not find a website called “${cap(cleanPunct(stripQuotes(m[1])))}” on your Web page. Say “list my websites” to see them.`);
    const name = cap(cleanPunct(stripQuotes(m[2]))).slice(0, 60);
    if (!name) return result('What should the website be called?');
    const oldName = link.name;
    const clash = links.find((l) => l.id !== link.id && String(l.name || '').trim().toLowerCase() === name.toLowerCase());
    if (clash) return result(`You already have a website called “${clash.name}”. Pick another name.`);
    api.perform((s) => { const item = (s.webLinks || []).find((x) => x.id === link.id); if (item) { item.name = name; item.updatedAt = Date.now(); } });
    return result(`Renamed the website “${oldName}” to “${name}”.`, { changed: true });
  }
  if ((m = cleaned.match(/^(?:set|change|update|edit)\s+(?:the\s+)?(?:web\s*address|address|url|web\s*link)\s+(?:of|for|on)\s+(?:the\s+|my\s+)?(?:website|web\s?site|site|link|bookmark)?\s*(.+?)\s+to\s+(.+)$/i))
    || (m = cleaned.match(/^(?:set|change|update|edit)\s+(?:the\s+|my\s+)?(?:website|web\s?site|site|link|bookmark)\s+(.+?)\s+(?:web\s*address|address|url|link)\s+to\s+(.+)$/i))) {
    const link = findWebLink(state, stripSiteWords(m[1]));
    if (!link) return result(`I could not find a website called “${cap(cleanPunct(stripQuotes(m[1])))}” on your Web page. Say “list my websites” to see them.`);
    const rawUrl = cleanPunct(stripQuotes(m[2]));
    const url = normalizeWebUrl(rawUrl);
    if (!url || !/^https?:\/\//i.test(url)) return result(`“${cap(rawUrl)}” does not look like a web address. Try “set website ${link.name} address to example.com”.`);
    const clash = links.find((l) => l.id !== link.id && normalizeWebUrl(l.url) === url);
    if (clash) return result(`That address is already saved as “${clash.name}”.`);
    api.perform((s) => { const item = (s.webLinks || []).find((x) => x.id === link.id); if (item) { item.url = url; item.updatedAt = Date.now(); } });
    return result(`Changed ${link.name} to ${url}.`, { changed: true });
  }
  if ((m = cleaned.match(/^(?:set|change|update|move)\s+(?:the\s+)?category\s+(?:of|for|on)\s+(?:the\s+|my\s+)?(?:website|web\s?site|site|link|bookmark)\s+(.+?)\s+to\s+(.+)$/i))
    || (m = cleaned.match(/^(?:set|change|update|move)\s+(?:the\s+|my\s+)?(?:website|web\s?site|site|link|bookmark)\s+(.+?)\s+category\s+to\s+(.+)$/i))) {
    const link = findWebLink(state, stripSiteWords(m[1]));
    if (!link) return result(`I could not find a website called “${cap(cleanPunct(stripQuotes(m[1])))}” on your Web page. Say “list my websites” to see them.`);
    const cat = categoryFromWord(cleanPunct(stripQuotes(m[2])));
    if (!cat) return result(`I know these website categories: ${Object.entries(WEB_CATEGORIES).map(([k, v]) => `${v.label} (${k})`).join(', ')}.`);
    if (webCategoryOf(link) === cat) return result(`“${link.name}” is already in ${WEB_CATEGORIES[cat].label}.`);
    api.perform((s) => { const item = (s.webLinks || []).find((x) => x.id === link.id); if (item) { item.category = cat; item.updatedAt = Date.now(); } });
    return result(`Moved “${link.name}” to ${WEB_CATEGORIES[cat].label}.`, { changed: true });
  }
  if ((m = cleaned.match(/^(?:add|set|change|update|write)\s+(?:a\s+)?note\s+(?:to|on|for)\s+(?:the\s+|my\s+)?(?:website|web\s?site|site|link|bookmark)\s+(.+?)\s*[:=]\s*(.+)$/i))
    || (m = cleaned.match(/^(?:set|change|update)\s+(?:the\s+)?note\s+(?:on|for)\s+(?:the\s+|my\s+)?(?:website|web\s?site|site|link|bookmark)\s+(.+?)\s+to\s+(.+)$/i))) {
    const link = findWebLink(state, stripSiteWords(m[1]));
    if (!link) return result(`I could not find a website called “${cap(cleanPunct(stripQuotes(m[1])))}” on your Web page. Say “list my websites” to see them.`);
    const note = cleanPunct(m[2]).slice(0, 120);
    api.perform((s) => { const item = (s.webLinks || []).find((x) => x.id === link.id); if (item) { item.note = note; item.updatedAt = Date.now(); } });
    return result(note ? `Saved a note on ${link.name}.` : `Cleared the note on ${link.name}.`, { changed: true });
  }

  // Questions and lists: "what websites do I have?", "list my study sites", "how many sites…".
  const listPatterns = [
    new RegExp(`^(?:what|which)\\s+(?:(?:${CAT_PATTERN})\\s+)?${SITE_NOUN}\\s+(?:do i have|are saved|have i saved|do i have saved|are on my (?:web\\s?)?page)(?:\\s+(?:for|in|under)\\s+[a-z]+\\s+category)?\\??$`),
    new RegExp(`^(?:what|which)\\s+${SITE_NOUN}\\s+(?:are\\s+)?(?:for|in|under)\\s+(?:${CAT_PATTERN})\\??$`),
    new RegExp(`^(?:list|show(?: me)?|see|view)\\s+(?:all\\s+|my\\s+|the\\s+)?(?:saved\\s+)?(?:(?:${CAT_PATTERN})\\s+)?${SITE_NOUN}(?:\\s+(?:on|from)\\s+(?:my\\s+|the\\s+)?(?:web\\s?)?page)?\\??$`),
    new RegExp(`^(?:my|all my|all the)\\s+(?:saved\\s+)?(?:(?:${CAT_PATTERN})\\s+)?${SITE_NOUN}\\??$`),
    /^what(?:'s| is) on my web\s?page\??$/,
    new RegExp(`^(?:how many)\\s+${SITE_NOUN}\\s+(?:do i have|are saved|have i saved)(?:\\s+(?:on|in)\\s+my (?:web\\s?)?page)?\\??$`)
  ];
  if (listPatterns.some((re) => re.test(lower))) {
    const category = categoryInPhrase(lower);
    return webListReply(state, category);
  }

  // Add a site: "add website Schoology at schoology.com", "add site notion.so as Notion", "save Schoology to my web page".
  let addTarget = null;
  if ((m = cleaned.match(/^(?:add|save|put|keep|bookmark|store)\s+(?:a\s+|an\s+|new\s+)?(?:website|web\s?site|site|link|web\s?page|bookmark)\s+(?:called\s+|named\s+)?(.+)$/i))) addTarget = m[1];
  else if ((m = cleaned.match(new RegExp(`^(?:add|save|put|bookmark|store)\\s+(.+?)\\s+(?:to|on|in)\\s+(?:my\\s+|the\\s+)?${WEB_PAGE}$`, 'i')))) addTarget = m[1];
  else if ((m = cleaned.match(/^(?:bookmark|save)\s+(https?:\/\/\S+|(?:www\.)?[a-z0-9-]+(?:\.[a-z0-9-]+)+(?:\/\S*)?)(?:\s+(?:as|named|called)\s+(.+))?$/i))) addTarget = m[2] ? `${m[1]} as ${m[2]}` : m[1];
  if (addTarget != null && !ADD_RESERVED.test(addTarget)) {
    const entry = parseSiteEntry(addTarget);
    if (entry.error === 'missing-url') {
      return result(`Add the web address too, like “add website ${entry.name || 'Schoology'} at example.com”.`, { undoable: false });
    }
    if (entry.error) {
      return result(`“${cleanPunct(entry.rawUrl || '')}” does not look like a web address. Try something like “add website Schoology at schoology.com”.`, { undoable: false });
    }
    const existing = links.find((l) => String(l.name || '').trim().toLowerCase() === entry.name.toLowerCase()
      || normalizeWebUrl(l.url) === entry.url);
    if (existing) {
      return result(`“${existing.name}” is already on your Web page at ${webHost(existing.url)}. Say “open ${existing.name}” to visit it, or “remove website ${existing.name}” first to replace it.`, { undoable: false });
    }
    const category = entry.category || guessWebCategory(entry.name, entry.url);
    const link = {
      id: uid('web'), name: entry.name.slice(0, 60), url: entry.url, category,
      note: '', color: WEB_COLORS[links.length % WEB_COLORS.length], pinned: false,
      createdAt: Date.now(), updatedAt: Date.now()
    };
    if (typeof api.revealWebLink === 'function') api.revealWebLink();
    if (typeof api.perform !== 'function') return result('I can add that site from the Web page. Tap “Add website” there.', { undoable: false });
    api.perform((s) => {
      if (!Array.isArray(s.webLinks)) s.webLinks = [];
      s.webLinks.push(link);
    });
    return result(`Saved ${link.name} to your Web page under ${categoryLabel(link)}. Say “open ${link.name}” to visit it in a new tab.`, { changed: true });
  }

  // Remove a site. Must name a website/site/link/page so ordinary deletes are never stolen.
  let removeTarget = null;
  if ((m = cleaned.match(new RegExp(`^(?:remove|delete|forget|take off|drop)\\s+(?:the\\s+|my\\s+|a\\s+)?(?:website|web\\s?site|site|link|bookmark)\\s+(?:called\\s+|named\\s+)?(.+?)(?:\\s+from\\s+(?:my\\s+|the\\s+)?${WEB_PAGE})?$`, 'i')))) removeTarget = m[1];
  else if ((m = cleaned.match(new RegExp(`^(?:remove|delete)\\s+(.+?)\\s+from\\s+(?:my\\s+|the\\s+)?${WEB_PAGE}$`, 'i')))) removeTarget = m[1];
  if (removeTarget != null) {
    const target = stripSiteWords(removeTarget);
    const link = findWebLink(state, target);
    if (!link) return result(`I could not find a website called “${cleanPunct(stripQuotes(target || removeTarget))}” on your Web page. Say “list my websites” to see them.`, { undoable: false });
    api.perform((s) => { s.webLinks = (s.webLinks || []).filter((x) => x.id !== link.id); });
    return result(`Removed ${link.name} from your Web page.`, { changed: true });
  }

  // Open a site: "open Schoology", "visit khan academy", "open website Google Drive", "open schoology.com".
  if ((m = cleaned.match(/^(?:open|launch|visit|go to|goto|take me to|pull up|load|bring up)\s+(.+)$/i))) {
    const explicit = /\b(?:website|web site|sites?|links?|bookmarks?|web\s?page|browser|url)\b/i.test(m[1]);
    const raw = m[1].trim()
      .replace(new RegExp(`\\s+(?:on|from)\\s+(?:my\\s+|the\\s+)?${WEB_PAGE}$`, 'i'), '')
      .replace(/\s+(?:in\s+a\s+new\s+tab|in\s+new\s+tab|in\s+the\s+browser|for\s+me)$/i, '').trim();
    const target = stripSiteWords(raw);
    if (!target || /^(?:web|web\s?page|internet|browser|web\s?sites?|websites?|sites?)$/i.test(target)) {
      if (explicit || /^(?:open|go to|goto|visit|launch|pull up)\s+(?:the\s+|my\s+)?(?:web|web\s?page|websites?|sites?)(?:\s+page)?$/i.test(cleaned)) {
        return result(webListReply(state, null).reply, { undoable: false });
      }
      return null;
    }
    const link = findWebLink(state, target);
    if (link) {
      let opened = false;
      if (typeof api.openUrl === 'function') { try { opened = !!api.openUrl(link.url); } catch { opened = false; } }
      if (opened) return result(`Opening ${link.name} in a new tab.`, { undoable: false });
      if (typeof api.navigate === 'function') {
        api.navigate('web');
        return result(`Opening your Web page. Tap “${link.name}” to open it in a new tab.`, { undoable: false });
      }
      return result(`Say “open web” and tap “${link.name}” to open it in a new tab.`, { undoable: false });
    }
    const direct = (!/\s/.test(target) ? normalizeWebUrl(stripQuotes(target)) : null) || normalizeWebUrl(stripQuotes(raw));
    if (direct && (explicit || /\.[a-z]{2,}/i.test(target))) {
      const host = webHost(direct) || direct;
      let opened = false;
      if (typeof api.openUrl === 'function') { try { opened = !!api.openUrl(direct); } catch { opened = false; } }
      if (opened) return result(`Opening ${host} in a new tab.`, { undoable: false });
      if (typeof api.navigate === 'function') api.navigate('web');
      return result(`I could not open ${host} from here. Add it with “add website ${cap(host.split('.')[0] || host)} at ${host}” so it is one tap away on your Web page.`, { undoable: false });
    }
    if (explicit) {
      const q = cleanPunct(stripQuotes(target));
      return result(`I could not find a saved website called “${q}”. Say “add website ${q} at example.com” to save it, or “list my websites” to see what you have.`, { undoable: false });
    }
    return null;
  }

  return null;
}
