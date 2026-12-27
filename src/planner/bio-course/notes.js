// Guidebook reader: full lesson notes with section navigation.
import { B, COURSE, esc, loadUnit, unitMeta, lessonInfo, isLessonUnlocked, toast, enterScreen } from './runtime.js';
import { sfx } from './sound.js';
import { ico } from './icons.js';

let active = 0;

export async function openNotes(unitId, lessonId, back) {
  const unit = await loadUnit(unitId);
  const idx = unit.lessons.findIndex((l) => l.id === lessonId);
  const lesson = unit.lessons[idx];
  if (!lesson) { toast('Notes not found.'); return; }
  B.notes = { unitId, lessonId, lesson, unit, back, index: idx, canPractice: isLessonUnlocked(unitId, idx) };
  active = 0;
  B.screen = 'notes';
  renderNotes();
}

function extLink(href, base) {
  try {
    if (/^https?:\/\//i.test(href)) return href;
    if (href.startsWith('//')) return 'https:' + href;
    return new URL(href, base || 'https://bioguide.world/').href;
  } catch (e) { return href; }
}

export function renderNotes() {
  const n = B.notes;
  if (!n) return;
  const { lesson, unit, unitId, index } = n;
  const secs = lesson.notes || [];
  const canPractice = n.canPractice;
  const meta = unitMeta(unitId);
  const enter = enterScreen('notes:' + lesson.id);
  const words = lesson.words ? lesson.words.toLocaleString('en-US') : '';
  const chips = secs.map((s, i) => `<button class="bio-note-chip ${i === active ? 'on' : ''}" data-bio-action="notes-scroll" data-sec="${i}">${esc(s.title)}</button>`).join('');
  const sections = secs.map((s, i) => `<section class="bio-note-sec" id="bio-sec-${i}">${i === 0 ? '' : `<h2>${esc(s.title)}</h2>`}${s.html}</section>`).join('');
  const html = `<div class="bio-overlay bio-notes-overlay ${enter ? 'bio-enter' : ''}" data-bio-screen="notes" data-color="${esc(unit.color || 'green')}">
    <header class="bio-notes-top">
      <button class="bio-icon-btn" data-bio-action="notes-back" aria-label="Go back" title="Back">${ico('back', 17)}</button>
      <div class="bio-notes-toptext"><span class="bio-eyebrow">Guidebook · ${esc(meta ? meta.title : '')}</span><strong>${esc(lesson.title)}</strong></div>
      ${canPractice ? `<button class="bio-btn bio-btn-primary bio-btn-sm" data-bio-action="notes-practice">Practice ${ico('next', 14)}</button>` : `<span class="bio-lock-note">${ico('lock', 13)} Finish earlier lessons to practice</span>`}
      <span class="bio-read-bar" aria-hidden="true"><span></span></span>
    </header>
    <div class="bio-notes-layout">
      <nav class="bio-notes-nav" aria-label="Sections">
        <div class="bio-notes-navlist">${chips}</div>
        <div class="bio-notes-navmeta">
          <span>${esc(lesson.level || '')}</span><span>${words} words</span><span>${secs.length} section${secs.length === 1 ? '' : 's'}</span>
        </div>
      </nav>
      <article class="bio-notes-body">
        <div class="bio-notes-hero">
          <div class="bio-notes-crumb"><span class="bio-unit-chip" data-color="${esc(unit.color || 'green')}">${esc(unit.icon || '📘')} Unit ${meta ? meta.num : ''} · ${esc(unit.title)}</span><span class="bio-pill">${esc(lesson.level || '')}</span></div>
          <h1>${esc(lesson.title)}</h1>
          <p>${esc(lesson.desc || '')}</p>
        </div>
        ${sections}
        <footer class="bio-notes-foot">
          <div class="bio-attr">
            <strong>Source &amp; licence.</strong> These notes are adapted from <a href="${esc(lesson.url || 'https://bioguide.world/')}" target="_blank" rel="noopener">BiOGuide</a> (<a href="https://bioguide.world/" target="_blank" rel="noopener">bioguide.world</a>) under the <a href="${esc(COURSE.attribution.licenseUrl)}" target="_blank" rel="noopener">${esc(COURSE.attribution.license)}</a> licence. Questions and course design are original to Meadow. Free and non-commercial.
          </div>
          <div class="bio-notes-footbtns">
            ${canPractice ? `<button class="bio-btn bio-btn-primary" data-bio-action="notes-practice">${ico('play', 15)} Practice this lesson</button>` : ''}
            <button class="bio-btn bio-btn-soft" data-bio-action="notes-back">Back</button>
          </div>
        </footer>
      </article>
    </div>
  </div>`;
  B.root.innerHTML = html;
  const body = B.root.querySelector('.bio-notes-body');
  if (body) {
    body.querySelectorAll('a[href]').forEach((a) => {
      const href = a.getAttribute('href') || '';
      if (href.startsWith('#')) return;
      a.setAttribute('href', extLink(href, lesson.url));
      a.setAttribute('target', '_blank');
      a.setAttribute('rel', 'noopener');
      a.classList.add('bio-ext-link');
    });
    body.querySelectorAll('img[src]').forEach((img) => {
      const src = img.getAttribute('src') || '';
      if (!/^https?:\/\//i.test(src)) img.setAttribute('src', extLink(src, lesson.url));
      img.setAttribute('loading', 'lazy');
      img.setAttribute('referrerpolicy', 'no-referrer');
      img.setAttribute('decoding', 'async');
    });
  }
  const ov = B.root.querySelector('.bio-overlay');
  if (ov) {
    ov.scrollTop = 0;
    const bar = ov.querySelector('.bio-read-bar > span');
    const chipEls = Array.from(ov.querySelectorAll('.bio-note-chip'));
    const secEls = Array.from(ov.querySelectorAll('.bio-note-sec'));
    let raf = 0;
    ov.addEventListener('scroll', () => {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        const max = ov.scrollHeight - ov.clientHeight;
        const p = max > 0 ? Math.min(1, ov.scrollTop / max) : 0;
        if (bar) bar.style.width = Math.round(p * 100) + '%';
        if (secEls.length) {
          const line = ov.getBoundingClientRect().top + 140;
          let cur = 0;
          for (let i = 0; i < secEls.length; i++) if (secEls[i].getBoundingClientRect().top <= line) cur = i;
          if (cur !== active) {
            active = cur;
            chipEls.forEach((c, i) => c.classList.toggle('on', i === cur));
          }
        }
      });
    }, { passive: true });
  }
}

function scrollToSection(i) {
  const n = B.notes;
  if (!n) return;
  active = i;
  B.root.querySelectorAll('.bio-note-chip').forEach((c) => c.classList.toggle('on', Number(c.dataset.sec) === i));
  const target = B.root.querySelector('#bio-sec-' + i);
  if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
  sfx('tap');
}

export const notesActions = {
  'notes-scroll': (d) => scrollToSection(Number(d.sec) || 0),
  'notes-back': () => {
    const n = B.notes;
    if (!n) { B.go.path(); return; }
    if (typeof n.back === 'function') n.back();
    else B.go.path();
  },
  'notes-practice': () => {
    const n = B.notes;
    if (!n) return;
    if (!n.canPractice) { toast('Finish the earlier lessons in this unit to practice this one.'); return; }
    B.go.intro(n.unitId, n.lessonId);
  },
};
