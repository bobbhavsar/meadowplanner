// Meadow Planner — Web page: a calm launcher for study sites and school portals.
// Every link opens in a new tab, because many sites block being shown inside another page.
import { icon, esc, WEB_CATEGORIES, webHost, webMonogram, webCategoryOf, sortWebLinks, webSearchText, sanitizeWebLinks } from './core.js';
import { pageHead, widgetGate, widgetEmptyHtml } from './views-core.js';

function categoryOf(link) {
  return WEB_CATEGORIES[webCategoryOf(link)];
}

function countLabel(shown, total, query) {
  const sites = total === 1 ? 'site' : 'sites';
  return query ? `${shown} of ${total} ${sites}` : `${total} ${sites}`;
}

/** Live filter for the search box: hides cards that do not match and updates the count. */
export function filterWebCardsDom(query) {
  const q = String(query || '').trim().toLowerCase();
  const grid = document.getElementById('web-grid');
  if (!grid) return;
  let shown = 0, total = 0;
  grid.querySelectorAll('[data-web-card]').forEach((card) => {
    total += 1;
    const match = !q || (card.dataset.search || '').includes(q);
    card.hidden = !match;
    if (match) shown += 1;
  });
  const none = document.getElementById('web-no-results');
  if (none) {
    none.hidden = shown > 0;
    const searchBlock = none.querySelector('.web-no-results-search');
    const catBlock = none.querySelector('.web-no-results-cat');
    if (searchBlock) searchBlock.hidden = !q;
    if (catBlock) catBlock.hidden = !!q;
  }
  const count = document.getElementById('web-count');
  if (count) count.textContent = countLabel(shown, total, q);
}

function heroArtHtml() {
  return `<div class="web-hero-art" aria-hidden="true">
    <div class="web-window w1"><span class="ww-dots"><i></i><i></i><i></i></span></div>
    <div class="web-window w2"><span class="ww-dots"><i></i><i></i><i></i></span><span class="ww-ghost"></span><span class="ww-ghost short"></span></div>
    <div class="web-window w3">
      <span class="ww-bar"><span class="ww-dots"><i></i><i></i><i></i></span><span class="ww-url">${icon('lock', 'ic-xs')} schoology.com</span></span>
      <span class="ww-body">
        <span class="ww-tiles"><span class="ww-tile a">S</span><span class="ww-tile b">D</span><span class="ww-tile c">N</span></span>
        <span class="ww-rows"><i></i><i></i><i></i></span>
      </span>
    </div>
  </div>`;
}

// `link` is already cleaned by sanitizeWebLinks, so url is a safe http(s) address and color is a hex value.
function cardHtml(link, hidden) {
  const cat = categoryOf(link);
  const host = webHost(link.url);
  const name = link.name || host || 'Website';
  const key = webCategoryOf(link);
  return `<article class="web-card ${link.pinned ? 'pinned' : ''}" style="--web:${esc(link.color || cat.color)}" data-web-card data-category="${esc(key)}" data-search="${esc(webSearchText(link))}" ${hidden ? 'hidden' : ''}>
    <a class="web-card-main" href="${esc(link.url)}" target="_blank" rel="noopener noreferrer" aria-label="Open ${esc(name)} in a new tab">
      <span class="web-tile" aria-hidden="true">
        <span class="web-tile-mark">${esc(webMonogram(name))}</span>
        <span class="web-tile-badge">${icon(cat.icon, 'ic-xs')}</span>
      </span>
      <span class="web-card-copy">
        <span class="web-card-title"><strong>${esc(name)}</strong>${link.pinned ? `<span class="web-pin-flag">${icon('pin', 'ic-xs')} Pinned</span>` : ''}</span>
        <span class="web-host">${icon('globe', 'ic-xs')} ${esc(host || 'Saved link')}</span>
        ${link.note ? `<span class="web-note">${esc(link.note)}</span>` : `<span class="web-note muted">Opens in a new tab</span>`}
      </span>
    </a>
    <div class="web-card-foot">
      <span class="web-cat">${icon(cat.icon, 'ic-xs')} ${esc(cat.label)}</span>
      <span class="web-card-actions">
        <a class="web-open-pill" href="${esc(link.url)}" target="_blank" rel="noopener noreferrer" aria-label="Open ${esc(name)} in a new tab">Open ${icon('arrowUpRight', 'ic-xs')}</a>
        <button type="button" class="icon-btn xs" data-action="web-edit" data-id="${esc(link.id)}" aria-label="Edit ${esc(name)}" title="Edit website">${icon('edit', 'ic-xs')}</button>
        <button type="button" class="icon-btn xs web-del" data-action="web-delete" data-id="${esc(link.id)}" aria-label="Remove ${esc(name)}" title="Remove website">${icon('trash', 'ic-xs')}</button>
      </span>
    </div>
  </article>`;
}

export function renderWeb(state, ui) {
  const wg = widgetGate(state.profile, 'web');
  const links = sanitizeWebLinks(state?.webLinks);
  const query = String(ui?.webQuery || '').trim();
  const q = query.toLowerCase();
  const filter = (ui?.webCategory && WEB_CATEGORIES[ui.webCategory]) ? ui.webCategory : 'all';
  const total = links.length;
  const pinned = links.filter((l) => l.pinned).length;
  const counts = {};
  for (const l of links) {
    const key = webCategoryOf(l);
    counts[key] = (counts[key] || 0) + 1;
  }
  const catsUsed = Object.values(counts).filter((n) => n > 0).length;

  const sorted = sortWebLinks(links);
  const pinnedLinks = sorted.filter((l) => l.pinned);
  const inCategory = sorted.filter((l) => filter === 'all' || webCategoryOf(l) === filter);
  const matches = (l) => !q || webSearchText(l).includes(q);
  const cards = inCategory.map((l) => cardHtml(l, !matches(l))).join('');
  const shownCount = inCategory.filter(matches).length;

  const chip = (id, label, ic, count, color) => {
    const active = filter === id;
    return `<button type="button" class="web-chip ${active ? 'active' : ''}" data-action="web-filter" data-category="${esc(id)}" aria-pressed="${active}" style="--chip:${esc(color || 'var(--accent)')}">
      ${icon(ic, 'ic-xs')}<span>${esc(label)}</span><em>${count}</em>
    </button>`;
  };
  const chips = [
    chip('all', 'All sites', 'globe', total, 'var(--accent)'),
    ...Object.entries(WEB_CATEGORIES)
      .filter(([id]) => (counts[id] || 0) > 0 || filter === id)
      .map(([id, meta]) => chip(id, meta.label, meta.icon, counts[id] || 0, meta.color))
  ].join('');

  const filterName = filter === 'all' ? '' : `in ${WEB_CATEGORIES[filter].label}`;
  const countText = countLabel(shownCount, inCategory.length, q);
  const noResultsHtml = `<div class="card web-no-results" id="web-no-results" ${shownCount ? 'hidden' : ''}>
      <div class="empty-state web-no-results-search" ${q && !shownCount ? '' : 'hidden'}>
        <div class="empty-icon">${icon('search')}</div>
        <h3>No sites match that search</h3>
        <p>Try a shorter word, or clear the search to see every site ${esc(filterName || 'on your Web page')}.</p>
        <button type="button" class="btn btn-soft btn-sm" data-action="web-clear-search">${icon('close', 'ic-xs')} Clear search</button>
      </div>
      <div class="empty-state web-no-results-cat" ${!q && !shownCount ? '' : 'hidden'}>
        <div class="empty-icon">${icon('globe')}</div>
        <h3>Nothing here yet</h3>
        <p>No sites in this category so far. Add one, or show every site on your Web page.</p>
        <button type="button" class="btn btn-soft btn-sm" data-action="web-filter" data-category="all">${icon('globe', 'ic-xs')} Show all sites</button>
      </div>
    </div>`;

  const hero = `<section class="web-hero" aria-label="About your Web page">
    <div class="web-hero-copy">
      <span class="eyebrow">${icon('globe', 'ic-xs')} Your study web</span>
      <h2>Every site you need, <em>one calm click away.</em></h2>
      <p>Keep Schoology, your notes, calculators and the rest of your school links in one tidy shelf. Every card opens in a new tab, so Meadow stays right where you left it.</p>
      <div class="web-hero-stats">
        <span class="web-stat">${icon('link', 'ic-xs')} <strong>${total}</strong> site${total === 1 ? '' : 's'}</span>
        <span class="web-stat">${icon('pin', 'ic-xs')} <strong>${pinned}</strong> pinned</span>
        <span class="web-stat">${icon('bookOpen', 'ic-xs')} <strong>${catsUsed}</strong> categor${catsUsed === 1 ? 'y' : 'ies'}</span>
      </div>
      <span class="web-hero-tip">${icon('lock', 'ic-xs')} Some sites, like Schoology, block being shown inside another page. That is why links open in a new tab instead of loading here.</span>
    </div>
    ${heroArtHtml()}
  </section>`;

  const launchpad = total && pinnedLinks.length ? `<section class="card web-launchpad" aria-label="Pinned quick launch">
    <div class="web-launch-head">
      <div><span class="eyebrow">${icon('pin', 'ic-xs')} Pinned launchpad</span><strong>Your everyday sites, one click away</strong></div>
      <span class="web-launch-count">${pinnedLinks.length} pinned</span>
    </div>
    <div class="web-launch-row">
      ${pinnedLinks.map((l) => {
        const cat = categoryOf(l);
        const host = webHost(l.url);
        const name = l.name || host || 'Website';
        return `<a class="launch-tile" href="${esc(l.url)}" target="_blank" rel="noopener noreferrer" style="--web:${esc(l.color || cat.color)}" aria-label="Open ${esc(name)} in a new tab" title="${esc(name)}${host ? ` · ${esc(host)}` : ''}">
          <span class="launch-mark" aria-hidden="true">${esc(webMonogram(name))}<i class="launch-badge">${icon(cat.icon, 'ic-xs')}</i></span>
          <span class="launch-copy"><strong>${esc(name)}</strong><small>${esc(host || 'Saved link')}</small></span>
          <span class="launch-go" aria-hidden="true">${icon('arrowUpRight', 'ic-xs')}</span>
        </a>`;
      }).join('')}
    </div>
  </section>` : '';

  const addBtn = `<button class="btn btn-primary btn-sm" data-action="web-add">${icon('plus', 'ic-sm')} Add website</button>`;

  let body = '';
  if (!total) {
    body = `<section class="card web-empty">
      <div class="web-empty-art" aria-hidden="true">
        <span class="web-float-tile t1">S</span>
        <span class="web-float-tile t2">KA</span>
        <span class="web-float-tile t3">D</span>
        <span class="web-float-line"></span>
      </div>
      <div class="web-empty-copy">
        <span class="eyebrow">${icon('sparkle', 'ic-xs')} A fresh shelf</span>
        <h2 class="serif">Your Web page is ready for its first site.</h2>
        <p>Add your school portal, a notes page or a graphing calculator. Give it a name, pick a colour, and it becomes a card you can open in one click.</p>
        <div class="web-empty-actions">
          <button class="btn btn-primary btn-sm" data-action="web-add">${icon('plus', 'ic-sm')} Add website</button>
          <button class="btn btn-soft btn-sm" data-action="web-add" data-preset="schoology">${icon('cap', 'ic-sm')} Add Schoology</button>
        </div>
        <p class="tiny-note">${icon('info', 'ic-xs')} Sites open in a new tab because many, like Schoology, do not allow being shown inside another page.</p>
      </div>
    </section>`;
  } else {
    body = `<div class="web-toolbar">
        <div class="web-search">
          <span class="web-search-ico" aria-hidden="true">${icon('search', 'ic-sm')}</span>
          <label class="sr-only" for="web-search">Search your websites</label>
          <input id="web-search" type="search" placeholder="Search sites, notes or addresses…" value="${esc(query)}" autocomplete="off" spellcheck="false">
        </div>
        <div class="web-chips" role="group" aria-label="Filter websites by category">${chips}</div>
        <span class="web-count" id="web-count" aria-live="polite">${esc(countText)}</span>
      </div>
      <div class="web-grid" id="web-grid">${cards}</div>
      ${noResultsHtml}`;
  }

  return `<div class="view-wrap web-view">
    ${pageHead('For school, notes and everything online', 'Web', 'A quiet home for the websites you open all the time. Save a link once, then open it in a new tab from a card that matches the rest of Meadow.', addBtn, 'web')}
    ${wg.show('hero') ? hero : ''}
    ${wg.show('launchpad') ? (launchpad || (!wg.show('hero') && !wg.show('library') ? `<section class="card web-launchpad" aria-label="Pinned quick launch"><div class="web-launch-head"><div><span class="eyebrow">${icon('pin', 'ic-xs')} Pinned launchpad</span><strong>No pinned sites yet</strong></div></div><p class="tiny-note">${icon('info', 'ic-xs')} Pin a website in your library and it waits here for one-click opening.</p></section>` : '')) : ''}
    ${wg.show('library') ? body : ''}
    ${wg.allHidden ? widgetEmptyHtml('web') : ''}
  </div>`;
}
