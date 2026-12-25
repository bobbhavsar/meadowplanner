// Meadow Hi-Fi — the Music listening room view.
import { esc, icon } from './core.js';
import { pageHead, widgetGate, widgetEmptyHtml } from './views-core.js';
import {
  getMusicSnapshot, musicPositionMs as getMusicPositionMs, formatClock, getDemoMix, musicRedirectUri
} from './music.js';

function hexOr(value, fallback) {
  return /^#[0-9a-f]{3,8}$/i.test(String(value || '')) ? value : fallback;
}

function safeHttps(url) {
  return /^https:\/\//i.test(String(url || '')) ? String(url) : '';
}

function sourceText(pb) {
  if (pb?.source === 'demo') return 'Demo mix · no sound';
  if (pb?.source === 'youtube') return 'YouTube';
  return `Spotify${pb?.deviceName ? ` · ${pb.deviceName}` : ''}`;
}

function youtubeLink(raw) {
  const safe = safeHttps(raw);
  return /^https:\/\/(www\.|m\.|music\.)?youtube\.com\//i.test(safe) ? safe : '';
}

function connectionFlags(snapshot) {
  const library = snapshot.library || {};
  const connecting = !!snapshot.connecting;
  const loadingFirst = !!library.loading && !library.loaded;
  const failedFirst = !!snapshot.connected && !library.loaded && !library.loading && !connecting && !!library.error;
  const waiting = !!snapshot.connected && !failedFirst && (!snapshot.profile || connecting || loadingFirst);
  return { loadingFirst, failedFirst, waiting };
}

function artHtml(item, cls = '') {
  const image = safeHttps(item?.image);
  if (image) {
    return `<img class="music-art ${cls}" src="${esc(image)}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer">`;
  }
  const letter = esc(String(item?.title || 'M').trim().slice(0, 1).toUpperCase() || 'M');
  const kind = item?.kind === 'playlist' ? 'music-art-playlist' : '';
  return `<span class="music-art music-art-fallback ${kind} ${cls}" style="--art-a:${hexOr(item?.c1, '#9b6a3f')};--art-b:${hexOr(item?.c2, '#3f4b3a')}" aria-hidden="true"><span class="music-art-grooves"></span><b>${letter}</b></span>`;
}

function headphonesSvg() {
  return `<svg class="music-headphones-svg" viewBox="0 0 200 172" aria-hidden="true" focusable="false">
    <defs>
      <linearGradient id="mh-band" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f8eedf"/><stop offset=".55" stop-color="#e4cba7"/><stop offset="1" stop-color="#b58e60"/></linearGradient>
      <linearGradient id="mh-cup" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#4d3427"/><stop offset="1" stop-color="#2a1b14"/></linearGradient>
      <radialGradient id="mh-brass" cx=".35" cy=".3" r=".85"><stop offset="0" stop-color="#f3d8a3"/><stop offset=".6" stop-color="#c79c61"/><stop offset="1" stop-color="#886337"/></radialGradient>
    </defs>
    <path d="M42 110V88a58 58 0 0 1 116 0v22" fill="none" stroke="#2b1c15" stroke-width="15" stroke-linecap="round"/>
    <path d="M42 110V88a58 58 0 0 1 116 0v22" fill="none" stroke="url(#mh-band)" stroke-width="9" stroke-linecap="round"/>
    <path d="M47 92a53 53 0 0 1 106 0" fill="none" stroke="#fff8ec" stroke-width="1.5" opacity=".55"/>
    <rect x="32" y="94" width="20" height="9" rx="4.5" fill="url(#mh-brass)"/>
    <rect x="148" y="94" width="20" height="9" rx="4.5" fill="url(#mh-brass)"/>
    <g transform="rotate(-7 44 128)">
      <rect x="20" y="96" width="48" height="66" rx="22" fill="url(#mh-cup)"/>
      <rect x="25" y="101" width="38" height="56" rx="18" fill="#c9856a"/>
      <rect x="25" y="101" width="38" height="56" rx="18" fill="none" stroke="#f6e8d3" stroke-width="2" opacity=".55"/>
      <circle cx="44" cy="129" r="10" fill="url(#mh-brass)"/>
      <circle cx="44" cy="129" r="3.2" fill="#33221a"/>
    </g>
    <g transform="rotate(7 156 128)">
      <rect x="132" y="96" width="48" height="66" rx="22" fill="url(#mh-cup)"/>
      <rect x="137" y="101" width="38" height="56" rx="18" fill="#c9856a"/>
      <rect x="137" y="101" width="38" height="56" rx="18" fill="none" stroke="#f6e8d3" stroke-width="2" opacity=".55"/>
      <circle cx="156" cy="129" r="10" fill="url(#mh-brass)"/>
      <circle cx="156" cy="129" r="3.2" fill="#33221a"/>
    </g>
    <path d="M44 163c-2 5 4 7 9 5" fill="none" stroke="#c59a5f" stroke-width="2.6" stroke-linecap="round"/>
  </svg>`;
}

function lidFrontInner() {
  return `<span class="music-lid-wood" aria-hidden="true"></span>
    <span class="music-grille music-grille-l" aria-hidden="true"><i></i></span>
    <span class="music-grille music-grille-r" aria-hidden="true"><i></i></span>
    <span class="music-plate">
      <span class="music-plate-top"><span class="music-plate-mark">${icon('logo', 'ic-sm')}</span><span class="music-plate-brand">Meadow</span></span>
      <span class="music-plate-sub">Hi-Fi Listening Room</span>
      <span class="music-tuner" aria-hidden="true"><span class="music-tuner-ticks"></span><span class="music-tuner-needle"></span><span class="music-tuner-dot"></span></span>
      <span class="music-plate-knobs" aria-hidden="true"><i></i><i class="big"></i><i></i></span>
      <span class="music-plate-cta">${icon('chevronDown', 'ic-xs')} Lift the lid</span>
    </span>
    <span class="music-lid-badge" aria-hidden="true">33⅓ · stereo</span>
    <span class="music-lid-stitch" aria-hidden="true"></span>`;
}

function lidBackInner() {
  return `<span class="music-lid-back-inner">
      <span class="music-lid-emblem">${icon('logo', 'ic-md')}</span>
      <span class="music-lid-back-word">Meadow Hi-Fi</span>
    </span>`;
}

function equalizerHtml() {
  return `<span class="music-eq" aria-hidden="true">${[0, 1, 2, 3, 4, 5].map((i) => `<i style="--i:${i}"></i>`).join('')}</span>`;
}

function transportHtml(zone, pb) {
  const playing = !!pb?.isPlaying;
  return `<div class="music-transport" role="group" aria-label="Playback controls">
    <button type="button" class="music-btn music-btn-ghost" data-action="music-prev" data-music-focus="${zone}-prev" aria-label="Previous song" title="Previous song">${icon('skipBack', 'ic-md')}</button>
    <button type="button" class="music-btn music-btn-main" data-action="music-toggle" data-music-focus="${zone}-toggle" aria-label="${playing ? 'Pause' : 'Play'}" title="${playing ? 'Pause' : 'Play'}">${icon(playing ? 'pause' : 'play', 'ic-md')}</button>
    <button type="button" class="music-btn music-btn-ghost" data-action="music-next" data-music-focus="${zone}-next" aria-label="Next song" title="Next song">${icon('skipForward', 'ic-md')}</button>
  </div>`;
}

function alertHtml(snapshot) {
  if (!snapshot.error) return '';
  return `<div class="music-alert" role="alert">
    <span class="music-alert-ico">${icon('info', 'ic-sm')}</span>
    <p>${esc(snapshot.error)}</p>
    <button type="button" class="icon-btn sm" data-action="music-clear-error" aria-label="Dismiss message">${icon('close', 'ic-sm')}</button>
  </div>`;
}

function platterHtml(track, pb) {
  const image = safeHttps(track?.image);
  const playing = !!(track && pb?.isPlaying);
  const label = image
    ? `<img class="music-label-img" src="${esc(image)}" alt="">`
    : `<span class="music-label-fallback" style="--art-a:${hexOr(track?.c1, '#9b6a3f')};--art-b:${hexOr(track?.c2, '#3f4b3a')}">${icon(track ? 'music' : 'logo', 'ic-sm')}</span>`;
  const aria = track
    ? `${playing ? 'Pause' : 'Play'} ${track.title} by ${track.artist} on the turntable`
    : 'Play or resume on the turntable';
  return `<div class="music-platter-wrap">
    <button type="button" class="music-platter music-platter-btn" data-action="music-toggle" data-music-focus="deck-platter" aria-label="${esc(aria)}" title="${playing ? 'Pause' : 'Play'} on the turntable">
      <span class="music-vinyl ${track ? 'has-track' : 'is-blank'}">
        <span class="music-vinyl-grooves" aria-hidden="true"></span>
        <span class="music-vinyl-sheen" aria-hidden="true"></span>
        <span class="music-vinyl-label" aria-hidden="true">${label}<i class="music-vinyl-hole"></i></span>
      </span>
    </button>
    <span class="music-platter-speed" aria-hidden="true">33⅓</span>
    <span class="music-platter-switch" aria-hidden="true"></span>
    <div class="music-tonearm" aria-hidden="true">
      <span class="music-tonearm-base"></span>
      <span class="music-tonearm-pivot"></span>
      <span class="music-tonearm-rod"><span class="music-tonearm-head"></span></span>
    </div>
  </div>`;
}

function deckNowHtml(snapshot, pb) {
  const track = pb?.track || null;
  if (!track) {
    const f = connectionFlags(snapshot);
    const crateBtn = `<button type="button" class="btn btn-soft btn-sm" data-action="music-focus-crate" data-music-focus="deck-crate">${icon('disc', 'ic-sm')} Open the crate</button>`;
    let eyebrowText = 'The turntable is waiting';
    let title = 'The turntable is waiting';
    let copy = 'Connect Spotify to choose music and steer playback here, or try the silent demo mix.';
    let actions = `<button type="button" class="btn btn-primary btn-sm" data-action="music-open-setup" data-music-focus="deck-connect">${icon('headphones', 'ic-sm')} Connect Spotify</button>
      <button type="button" class="btn btn-soft btn-sm" data-action="music-demo" data-music-focus="deck-demo">${icon('disc', 'ic-sm')} Try the demo mix</button>`;
    if (snapshot.youtube?.active) {
      const yt = snapshot.youtube;
      eyebrowText = 'Tuning in to YouTube';
      if (snapshot.error) {
        title = 'YouTube did not start';
        copy = snapshot.error;
      } else if (yt.ready) {
        title = 'YouTube is ready';
        copy = 'Press play on the turntable or in the YouTube player. It keeps playing while you use other tabs.';
      } else {
        title = 'Opening the YouTube player';
        copy = 'The player is warming up. Press play on the turntable or in the player if it stays quiet.';
      }
      actions = '';
    } else if (snapshot.demo) {
      title = 'The demo deck is quiet';
      copy = 'Pick a song from the demo crate below and the platter starts again.';
      actions = '';
    } else if (snapshot.connected) {
      if (f.failedFirst) {
        eyebrowText = 'Spotify needs a retry';
        title = 'Spotify is out of reach';
        copy = snapshot.library.error || 'Meadow could not load your Spotify account. Check your connection, then try again.';
        actions = `<button type="button" class="btn btn-primary btn-sm" data-action="music-refresh" data-music-focus="deck-retry">${icon('restart', 'ic-sm')} Try again</button>`;
      } else if (f.waiting) {
        eyebrowText = 'Warming up the room';
        title = 'Warming up the room';
        copy = 'Opening your Spotify crate and looking for the Meadow Hi-Fi speaker…';
        actions = '';
      } else if (snapshot.profile?.product === 'free') {
        title = 'Spotify Free is connected';
        copy = 'Browse and search your music here. Premium is needed to control playback, so play in the Spotify app and it will show up on the turntable.';
        actions = crateBtn;
      } else {
        title = 'Nothing playing yet';
        copy = snapshot.sdk?.ready
          ? 'Pick a playlist or song from the crate below. Meadow Hi-Fi will spin it right here.'
          : 'Pick a song from the crate below, or play in the Spotify app on another device and it will show up here.';
        actions = crateBtn;
      }
    }
    return `<div class="music-now-head"><span class="eyebrow music-now-eyebrow"><i class="music-pulse"></i>${eyebrowText}</span></div>
      <h2 class="music-track-title serif music-empty-title">${esc(title)}</h2>
      <p class="music-track-artist music-empty-copy">${esc(copy)}</p>
      <div class="music-empty-actions">${actions}</div>`;
  }
  const pos = getMusicPositionMs();
  const dur = Math.max(0, Number(pb.durationMs) || 0);
  const bounded = dur > 0 ? Math.min(dur, Math.max(0, pos)) : 0;
  const pctVal = dur > 0 ? Math.max(0, Math.min(100, (bounded / dur) * 100)) : 0;
  const vol = Math.max(0, Math.min(100, Math.round(Number(pb.volumePercent ?? 72))));
  const eyebrow = pb.isPlaying ? 'Now spinning' : 'Paused on the platter';
  const source = sourceText(pb);
  const openUrl = (() => {
    const raw = safeHttps(track.url);
    if (pb.source === 'youtube') return youtubeLink(raw);
    return /^https:\/\/open\.spotify\.com\//i.test(raw) ? raw : '';
  })();
  const albumLine = track.album ? `${track.kind === 'episode' ? 'From ' : ''}${track.album}` : '';
  return `<div class="music-now-head">
      <span class="eyebrow music-now-eyebrow"><i class="music-pulse"></i>${eyebrow}</span>
      <span class="music-source-chip">${esc(source)}</span>
    </div>
    <h2 class="music-track-title serif" title="${esc(track.title)}">${esc(track.title)}</h2>
    <p class="music-track-artist">${esc(track.artist)}</p>
    <p class="music-track-album">${albumLine ? esc(albumLine) : '&nbsp;'}</p>
    ${equalizerHtml()}
    ${transportHtml('deck', pb)}
    <div class="music-progress-row">
      <span class="music-time" data-music-current>${formatClock(bounded)}</span>
      <label class="sr-only" for="music-deck-seek">Song position</label>
      <input id="music-deck-seek" type="range" class="music-range music-seek" data-music-seek data-music-focus="deck-seek" min="0" max="${Math.max(1, Math.round(dur))}" step="1000" value="${Math.round(bounded)}" aria-label="Song position" style="--seek:${pctVal}%">
      <span class="music-time" data-music-duration>${formatClock(dur)}</span>
    </div>
    <div class="music-now-foot">
      <label class="music-volume" aria-label="Volume">
        <button type="button" class="music-volume-ico" data-action="music-mute" data-music-focus="deck-mute" aria-label="${vol > 0 ? 'Mute' : 'Unmute'}" title="${vol > 0 ? 'Mute' : 'Unmute'}">${icon(vol > 0 ? 'volume' : 'volumeOff', 'ic-sm')}</button>
        <input type="range" class="music-range music-volume-range" data-music-volume data-music-focus="deck-volume" min="0" max="100" step="1" value="${vol}" style="--vol:${vol}%" aria-label="Volume">
        <span class="music-volume-num">${vol}%</span>
      </label>
      ${openUrl
        ? `<a class="music-open-link" href="${esc(openUrl)}" target="_blank" rel="noopener noreferrer">${pb.source === 'youtube' ? 'Open on YouTube' : 'Open in Spotify'} ${icon('arrowUpRight', 'ic-xs')}</a>`
        : pb.source === 'demo' ? '<span class="music-demo-tag">No sound · just the feel</span>' : ''}
    </div>`;
}

function cavityHtml(snapshot, pb) {
  return `<div class="music-cavity" id="music-cavity" role="region" aria-label="Turntable inside the cabinet">
    <div class="music-deck">
      ${platterHtml(pb?.track || null, pb)}
      <div class="music-now">${deckNowHtml(snapshot, pb)}</div>
    </div>
    <span class="music-notes" aria-hidden="true"><i>♪</i><i>♫</i><i>♪</i><i>♫</i></span>
    <span class="music-cavity-hint" aria-hidden="true">${icon('headphones', 'ic-xs')} Pull up a chair. Side A is yours.</span>
  </div>`;
}

function nowPeekHtml(pb) {
  const track = pb?.track;
  if (!track) return '';
  const dur = Math.max(0, Number(pb.durationMs) || 0);
  const pos = getMusicPositionMs();
  const pctVal = dur > 0 ? Math.max(0, Math.min(100, (pos / dur) * 100)) : 0;
  const source = sourceText(pb);
  return `<button type="button" class="music-peek" data-action="music-toggle-lid" aria-label="Open the listening room lid to steer ${esc(track.title)}">
    <span class="music-peek-art">${artHtml(track, 'music-peek-img')}</span>
    <span class="music-peek-copy">
      <span class="eyebrow"><i class="music-pulse" aria-hidden="true"></i>${pb.isPlaying ? 'Now spinning' : 'Paused'} · ${esc(source)}</span>
      <strong>${esc(track.title)}</strong>
      <small>${esc(track.artist)}</small>
    </span>
    <span class="music-peek-cta">Open the lid ${icon('arrowRight', 'ic-xs')}</span>
    <span class="music-peek-line" aria-hidden="true"><i data-music-progress style="width:${pctVal}%"></i></span>
  </button>`;
}

function closedStripHtml(snapshot = {}) {
  if (snapshot.connected) {
    const f = connectionFlags(snapshot);
    const who = snapshot.profile?.name ? `Connected as ${snapshot.profile.name}` : f.failedFirst ? 'Spotify needs a retry' : 'Spotify connected';
    const speakerLine = snapshot.sdk?.ready
      ? 'Meadow Hi-Fi speaker ready'
      : snapshot.profile?.product === 'free'
        ? 'Premium needed for in-room playback'
        : snapshot.profile ? 'Lift the lid to open the crate' : 'Speaker starts when Spotify loads';
    return `<div class="music-closed-strip is-connected" aria-label="What is inside">
      <span>${icon('headphones', 'ic-xs')} ${esc(who)}</span>
      <span>${icon('disc', 'ic-xs')} Playlists, top songs & search inside</span>
      <span>${icon('speaker', 'ic-xs')} ${speakerLine}</span>
      <span>${icon('music', 'ic-xs')} ${f.failedFirst ? 'Lift the lid to try again' : snapshot.profile?.product === 'free' ? 'Play from the Spotify app' : 'Lift the lid to pick a song'}</span>
    </div>`;
  }
  return `<div class="music-closed-strip" aria-label="What is inside">
    <span>${icon('play', 'ic-xs')} YouTube links · free, no account</span>
    <span>${icon('disc', 'ic-xs')} Spotify playlists, search & top songs</span>
    <span>${icon('speaker', 'ic-xs')} Built-in Meadow Hi-Fi speaker</span>
    <span>${icon('music', 'ic-xs')} Demo mix needs no account</span>
  </div>`;
}

function youtubeFormHtml(snapshot, ui) {
  const draft = String(ui.musicYouTubeDraft ?? '');
  const busy = !!snapshot.youtube?.active && !!snapshot.youtube?.loading;
  return `<form class="music-youtube-form" data-form="music-youtube" autocomplete="off" novalidate>
    <span class="music-youtube-form-ico" aria-hidden="true">${icon('play', 'ic-sm')}</span>
    <label class="sr-only" for="music-youtube-input">YouTube playlist or video link</label>
    <input id="music-youtube-input" class="music-input" name="youtube" type="text" inputmode="url" spellcheck="false" autocomplete="off" autocapitalize="off" placeholder="Paste a YouTube playlist or video link" value="${esc(draft)}" maxlength="600" data-music-focus="music-youtube-input">
    <button class="btn btn-primary" type="submit" data-music-focus="music-youtube-submit"${busy ? ' disabled' : ''}>${icon('play', 'ic-sm')} ${busy ? 'Opening…' : 'Play YouTube'}</button>
  </form>`;
}

function youtubeInlineHtml(snapshot, ui) {
  return `<div class="music-youtube-inline">
    <div class="music-youtube-inline-copy">
      <span class="eyebrow">Free · no account</span>
      <strong>Play YouTube ${icon('play', 'ic-xs')}</strong>
    </div>
    ${youtubeFormHtml(snapshot, ui)}
  </div>`;
}

function youtubeCrateHtml(snapshot, ui, pb) {
  const yt = snapshot.youtube || {};
  const track = pb?.source === 'youtube' ? pb.track : null;
  const link = youtubeLink(track?.url) || youtubeLink(yt.url) || 'https://www.youtube.com/';
  const count = Number(yt.count) || 0;
  const playlist = yt.kind === 'playlist';
  const meta = playlist
    ? `Playlist${count ? ` · ${count} video${count === 1 ? '' : 's'}` : ''}`
    : 'Single video';
  let stateCopy = 'Play, pause, skip, seek and set the volume from the turntable above or in the YouTube player. Music keeps playing while you use other tabs.';
  if (snapshot.error) stateCopy = snapshot.error;
  else if (yt.loading) stateCopy = 'Opening the YouTube player. Give it a second, then press play if it stays quiet.';
  else if (track && !pb.isPlaying) stateCopy = 'Paused. Press play on the turntable, in the player, or tell Jarvis “play music”.';
  return `<div class="music-crate-head music-youtube-head">
      <div>
        <span class="eyebrow">${icon('play', 'ic-xs')} YouTube · free, no account</span>
        <h2 class="serif">${playlist ? 'YouTube playlist' : 'YouTube video'}</h2>
        <p>${esc(stateCopy)}</p>
      </div>
      <div class="music-youtube-head-actions">
        <span class="music-youtube-badge">${icon('disc', 'ic-xs')} ${esc(meta)}</span>
        <a class="btn btn-soft btn-sm" href="${esc(link)}" target="_blank" rel="noopener noreferrer">Open on YouTube ${icon('arrowUpRight', 'ic-xs')}</a>
        <button type="button" class="btn btn-soft btn-sm" data-action="music-exit-youtube" data-music-focus="music-exit-youtube">${icon('close', 'ic-xs')} Stop YouTube</button>
      </div>
    </div>
    ${miniPlayerHtml(pb)}
    <div class="music-youtube-slot" id="music-youtube-slot" role="region" aria-label="YouTube player">
      ${!yt.ready ? `<span class="music-youtube-slot-note"><span class="music-loading-disc" aria-hidden="true"></span> Opening the YouTube player…</span>` : ''}
    </div>
    <div class="music-youtube-foot">
      <div class="music-youtube-switch">
        <span class="eyebrow">Play a different link</span>
        ${youtubeFormHtml(snapshot, ui)}
      </div>
      <p class="music-tiny">${icon('info', 'ic-xs')} YouTube is free and may show ads and video. It keeps playing on other tabs and with the lid closed, and other tabs show a slim bar with pause, skip and a close (X) button. The X hides the bar only; press pause or Stop YouTube to end the music, or tell Jarvis “pause music”.</p>
    </div>`;
}

function setupCardHtml(snapshot, ui) {
  const redirect = musicRedirectUri() || 'https://your-meadow-page/';
  const draft = String(ui.musicClientDraft ?? '');
  const redirectCheck = String(ui.musicRedirectCheck ?? '');
  return `<section class="card music-setup" id="music-setup" aria-labelledby="music-setup-title">
    <div class="music-setup-head">
      <span class="music-setup-icon">${icon('headphones', 'ic-md')}</span>
      <div>
        <span class="eyebrow">One-time setup</span>
        <h2 id="music-setup-title" class="serif">Choose how to play</h2>
        <p>Play YouTube free with no account, or connect Spotify with your own free Developer app so your listening stays private. A Spotify Premium account is needed for Spotify sign-in and playback in Meadow. The demo mix works with no account at all.</p>
      </div>
    </div>
    ${alertHtml(snapshot)}
    <div class="music-youtube-card">
      <div class="music-youtube-card-head">
        <span class="music-youtube-card-icon" aria-hidden="true">${icon('play', 'ic-md')}</span>
        <div>
          <span class="eyebrow">Free · no account</span>
          <h3 class="serif">Play YouTube</h3>
          <p>Paste a public YouTube playlist or video link. The YouTube player plays inside the room, and the turntable above can play, skip, seek and set the volume. Music keeps playing while you use other tabs.</p>
        </div>
      </div>
      ${youtubeFormHtml(snapshot, ui)}
      <p class="music-tiny">Make the playlist public or unlisted on YouTube first. Private playlists do not play in other apps. YouTube may show ads and the player shows video. Jarvis can play a link too: say “play https://www.youtube.com/watch?v=…”.</p>
    </div>
    <div class="music-setup-divider"><span>or connect Spotify</span></div>
    <ol class="music-steps">
      <li>
        <span class="music-step-num" aria-hidden="true">1</span>
        <div>
          <strong>Open the Spotify Developer dashboard</strong>
          <p>Go to <a href="https://developer.spotify.com/dashboard" target="_blank" rel="noopener noreferrer">developer.spotify.com/dashboard</a>, log in and choose <em>Create app</em>.</p>
        </div>
      </li>
      <li>
        <span class="music-step-num" aria-hidden="true">2</span>
        <div>
          <strong>Add this page as a Redirect URI</strong>
          <p>In your app settings, choose <em>Edit settings</em> and paste this exact address into <em>Redirect URIs</em>. It must match exactly: same https, same path, same slash at the end. If Spotify shows “redirect_uri: Not matching configuration”, paste this address again, then press <em>Save</em> at the bottom of the settings page. Under “Which API/SDKs are you planning to use?”, tick <em>Web API</em> and <em>Web Playback SDK</em>.</p>
          <div class="music-redirect">
            <code id="music-redirect-uri">${esc(redirect)}</code>
            <button type="button" class="btn btn-soft btn-sm" data-action="music-copy-redirect" data-music-focus="music-copy-redirect">${icon('link', 'ic-xs')} Copy</button>
          </div>
          ${snapshot.redirectUriNote ? `<p class="music-redirect-note" role="status">${icon('info', 'ic-xs')} ${esc(snapshot.redirectUriNote)}</p>` : ''}
          <p class="music-tiny">Spotify rules for 2026: new apps start on the Personal tier. The app owner must have Spotify Premium. You can add up to 5 other listeners in the dashboard. Reconnect about every 6 months when Spotify expires the sign-in. Without Premium, you can still play YouTube above or try the demo mix below.</p>
          <div class="music-demo-callout">
            <span>No Spotify Premium?</span>
            <button type="button" class="btn btn-soft btn-sm" data-action="music-demo" data-music-focus="music-demo-setup">${icon('disc', 'ic-sm')} Try the demo mix</button>
          </div>
        </div>
      </li>
      <li>
        <span class="music-step-num" aria-hidden="true">3</span>
        <div>
          <strong>Copy your Client ID and paste it here</strong>
          <p>You do not need a Client Secret. The Client ID sits under the app name in the dashboard.</p>
          <form class="music-connect-form" data-form="music-connect" autocomplete="off" novalidate>
            <label class="sr-only" for="music-client-id">Spotify Client ID</label>
            <input id="music-client-id" class="music-input" name="clientId" type="text" inputmode="text" spellcheck="false" autocomplete="off" autocapitalize="off" placeholder="Paste your 32-character Client ID" value="${esc(draft)}" aria-describedby="music-client-hint">
            <label class="sr-only" for="music-redirect-check">The Redirect URI saved in your Spotify app settings (optional)</label>
            <input id="music-redirect-check" class="music-input music-redirect-check" name="redirectUri" type="text" inputmode="url" spellcheck="false" autocomplete="off" autocapitalize="off" placeholder="Paste the Redirect URI from your app settings (optional)" value="${esc(redirectCheck)}">
            <button class="btn btn-primary" type="submit" data-music-focus="music-connect-submit">${icon('headphones', 'ic-sm')} Connect Spotify</button>
          </form>
          <p id="music-client-hint" class="music-tiny">${snapshot.configured ? 'A Client ID is saved on this device. Paste it again to restart sign-in.' : 'Saved only in this browser. It never goes into your planner backup or sync.'}</p>
          ${snapshot.configured ? `<button type="button" class="text-btn music-forget" data-action="music-forget-client">Forget saved Client ID</button>` : ''}
          <div class="music-setup-alt">
            <span>Just want to see the room?</span>
            <button type="button" class="btn btn-soft btn-sm" data-action="music-demo" data-music-focus="music-demo-btn">${icon('disc', 'ic-sm')} Try the demo mix</button>
          </div>
        </div>
      </li>
    </ol>
  </section>`;
}

function playlistSleeveHtml(item, active = false, playing = false) {
  const isCurrent = !!active;
  return `<button type="button" class="music-sleeve${isCurrent ? ' is-current' : ''}" data-action="music-play-item" data-key="${esc(item.key)}" data-music-focus="play:${esc(item.key)}" aria-label="Play playlist ${esc(item.title)}${isCurrent ? (playing ? ' (playing)' : ' (on deck)') : ''}">
    <span class="music-sleeve-art">${artHtml(item, 'music-sleeve-img')}<span class="music-sleeve-play" aria-hidden="true">${icon(isCurrent ? 'volume' : 'play', 'ic-sm')}</span>${isCurrent ? `<span class="music-sleeve-now">${playing ? 'Now playing' : 'On deck'}</span>` : ''}</span>
    <span class="music-sleeve-title">${esc(item.title)}</span>
    <span class="music-sleeve-meta">${esc(item.meta || item.subtitle || 'Playlist')}</span>
  </button>`;
}

function trackRowHtml(item, currentKey, playingNow, rank = null, focusPrefix = '') {
  const isCurrent = !!currentKey && item.key === currentKey;
  const focusKey = focusPrefix ? `play:${focusPrefix}:${item.key}` : `play:${item.key}`;
  return `<button type="button" class="music-track ${isCurrent ? 'is-current' : ''} ${rank != null ? 'has-rank' : ''}" data-action="music-play-item" data-key="${esc(item.key)}" data-music-focus="${esc(focusKey)}" aria-label="Play ${esc(item.title)} by ${esc(item.artist)}${isCurrent && playingNow ? ' (playing)' : ''}">
    ${rank != null ? `<span class="music-track-rank" aria-hidden="true">${String(rank + 1).padStart(2, '0')}</span>` : ''}
    <span class="music-track-art">${artHtml(item, 'music-track-img')}</span>
    <span class="music-track-copy"><strong>${esc(item.title)}</strong><small>${esc(item.artist)}${item.album ? ` · ${esc(item.album)}` : ''}</small></span>
    <span class="music-track-side">
      ${item.durationMs ? `<span class="music-track-time">${formatClock(item.durationMs)}</span>` : ''}
      <span class="music-track-play" aria-hidden="true">${icon(isCurrent && playingNow ? 'volume' : 'play', 'ic-sm')}</span>
    </span>
  </button>`;
}

function miniPlayerHtml(pb) {
  const track = pb?.track;
  if (!track) return '';
  const dur = Math.max(0, Number(pb.durationMs) || 0);
  const pos = getMusicPositionMs();
  const pctVal = dur > 0 ? Math.max(0, Math.min(100, (pos / dur) * 100)) : 0;
  const source = pb.source === 'demo' ? 'Demo mix · no sound' : pb.source === 'youtube' ? 'YouTube' : 'Spotify';
  return `<div class="music-mini" role="region" aria-label="Mini player">
    <span class="music-mini-art">${artHtml(track, 'music-mini-img')}</span>
    <span class="music-mini-copy">
      <span class="eyebrow">${pb.isPlaying ? 'Spinning' : 'Paused'} · ${esc(source)}</span>
      <strong>${esc(track.title)}</strong>
      <small>${esc(track.artist)}</small>
    </span>
    <span class="music-mini-controls">${transportHtml('mini', pb)}</span>
    <span class="music-mini-line" aria-hidden="true"><span data-music-progress style="width:${pctVal}%"></span></span>
  </div>`;
}

function searchFormHtml(snapshot, ui) {
  const q = String(ui.musicQuery ?? snapshot.search.q ?? '');
  const canClear = !!(q || snapshot.search.q || snapshot.search.done || snapshot.search.loading);
  return `<form class="music-search" data-form="music-search" role="search" autocomplete="off">
    <span class="music-search-ico" aria-hidden="true">${icon('search', 'ic-sm')}</span>
    <label class="sr-only" for="music-search-input">Search Spotify for songs or playlists</label>
    <input id="music-search-input" class="music-input" name="q" type="search" placeholder="Search songs, artists or playlists on Spotify" value="${esc(q)}" maxlength="120" autocomplete="off" data-music-focus="music-search-input">
    ${canClear ? `<button type="button" class="music-search-clear" data-action="music-clear-search" data-music-focus="music-search-clear" aria-label="Clear search">${icon('close', 'ic-sm')}</button>` : ''}
    <button class="btn btn-primary btn-sm music-search-go" type="submit" data-music-focus="music-search-submit" aria-label="Search Spotify">${icon('search', 'ic-xs')} <span>Search</span></button>
  </form>`;
}

function skeletonSleeves(count = 4) {
  return `<div class="music-skeleton-sleeves" aria-hidden="true">${Array.from({ length: count }).map(() => '<span class="music-skeleton-sleeve"><i></i><b></b><u></u></span>').join('')}</div>`;
}

function skeletonRows(count = 3) {
  return `<div class="music-skeleton-rows" aria-hidden="true">${Array.from({ length: count }).map(() => '<span class="music-skeleton-row"><i></i><b></b></span>').join('')}</div>`;
}

function searchResultsHtml(snapshot, currentKey, playingNow, contextUri = '') {
  const s = snapshot.search;
  if (!s.q) return '';
  if (s.loading) {
    return `<section class="music-search-results" aria-label="Search results" aria-busy="true">
      <div class="music-shelf-head"><h3>Searching for “${esc(s.q)}”…</h3><span>Spotify</span></div>
      ${skeletonSleeves(3)}${skeletonRows(3)}
      <p class="sr-only" role="status">Searching Spotify for ${esc(s.q)}</p>
    </section>`;
  }
  if (s.error) {
    return `<div class="music-search-state is-error" role="status">${icon('info', 'ic-sm')} ${esc(s.error)}</div>`;
  }
  if (!s.tracks.length && !s.playlists.length) {
    return `<div class="music-search-state" role="status">No matches for “${esc(s.q)}”. Try a simpler word or an artist name.</div>`;
  }
  const countText = `${s.tracks.length} song${s.tracks.length === 1 ? '' : 's'}${s.playlists.length ? ` · ${s.playlists.length} playlist${s.playlists.length === 1 ? '' : 's'}` : ''}`;
  return `<section class="music-search-results" aria-label="Search results">
    <div class="music-shelf-head"><h3>Results for “${esc(s.q)}”</h3><span>${countText}</span></div>
    ${s.playlists.length ? `<div class="music-sleeves music-sleeves-results">${s.playlists.map((p) => playlistSleeveHtml(p, !!contextUri && p.uri === contextUri, playingNow)).join('')}</div>` : ''}
    ${s.tracks.length ? `<div class="music-track-list">${s.tracks.map((t) => trackRowHtml(t, currentKey, playingNow)).join('')}</div>` : ''}
  </section>`;
}

function accountHtml(snapshot) {
  const profile = snapshot.profile;
  const f = connectionFlags(snapshot);
  const name = profile?.name || (f.failedFirst ? 'Spotify account' : 'Loading Spotify…');
  const image = safeHttps(profile?.image);
  const badge = profile?.product === 'premium'
    ? 'Premium · full control'
    : profile?.product === 'free'
      ? 'Free · view only'
      : f.failedFirst ? 'Could not load your library' : 'Spotify connected';
  const refreshLabel = f.failedFirst ? 'Try loading Spotify again' : 'Refresh Spotify picks and playback';
  return `<div class="music-account">
    ${image ? `<img class="music-account-ava" src="${esc(image)}" alt="" referrerpolicy="no-referrer">` : `<span class="music-account-ava music-account-ava-fallback" aria-hidden="true">${icon('headphones', 'ic-sm')}</span>`}
    <span class="music-account-copy">
      <span class="eyebrow">${profile ? 'Listening as' : 'Spotify account'}</span>
      <strong title="${esc(name)}">${esc(name)}</strong>
      <small class="${profile?.product === 'premium' ? 'is-premium' : ''}"><i aria-hidden="true"></i>${esc(badge)}</small>
    </span>
    <span class="music-account-actions">
      <button type="button" class="music-account-btn ${snapshot.library.loading ? 'is-spinning' : ''}" data-action="music-refresh" data-music-focus="music-refresh" aria-label="${esc(refreshLabel)}" title="${esc(refreshLabel)}">${icon('restart', 'ic-sm')}</button>
      <button type="button" class="music-account-btn music-disconnect" data-action="music-disconnect" data-music-focus="music-disconnect" aria-label="Disconnect Spotify from Meadow" title="Disconnect Spotify">${icon('close', 'ic-xs')}<span>Disconnect</span></button>
    </span>
  </div>`;
}

function deviceStripHtml(snapshot, pb) {
  if (!snapshot.connected || snapshot.demo) return '';
  if (snapshot.profile?.product === 'free') return '';
  const map = new Map();
  for (const d of snapshot.devices || []) {
    if (d && d.id) map.set(d.id, { id: d.id, name: d.name || 'Spotify device', active: !!d.active, sdk: false });
  }
  if (pb?.deviceId) {
    const existing = map.get(pb.deviceId);
    map.set(pb.deviceId, { id: pb.deviceId, name: existing?.name || pb.deviceName || 'Current player', active: true, sdk: existing?.sdk || !!(snapshot.sdk?.ready && snapshot.sdk.deviceId === pb.deviceId) });
  }
  if (snapshot.sdk?.ready && snapshot.sdk.deviceId) {
    const existing = map.get(snapshot.sdk.deviceId);
    map.set(snapshot.sdk.deviceId, { id: snapshot.sdk.deviceId, name: existing?.name || 'Meadow Hi-Fi', active: pb?.deviceId === snapshot.sdk.deviceId, sdk: true });
  }
  const list = [...map.values()];
  if (!list.length) return '';
  return `<div class="music-devices" role="group" aria-label="Play on">
    <span class="music-devices-label">${icon('speaker', 'ic-xs')} Play on</span>
    <div class="music-device-chips">
      ${list.map((d) => {
        const active = pb?.deviceId ? d.id === pb.deviceId : d.active;
        return `<button type="button" class="music-device-chip ${active ? 'is-active' : ''}" data-action="music-device" data-device-id="${esc(d.id)}" data-music-focus="device:${esc(d.id)}" aria-pressed="${active}" title="Move playback to ${esc(d.name)}">
          ${d.sdk || /^meadow hi-fi$/i.test(d.name) ? icon('speaker', 'ic-xs') : icon('disc', 'ic-xs')}
          <span>${esc(d.name)}</span>${active ? '<i>On</i>' : ''}
        </button>`;
      }).join('')}
    </div>
  </div>`;
}

function sdkNoteHtml(snapshot) {
  if (!snapshot.connected || snapshot.demo) return '';
  const f = connectionFlags(snapshot);
  if (snapshot.profile?.product === 'free') return `<p class="music-sdk-note is-warn" role="status">${icon('info', 'ic-xs')} <span><strong>Spotify Free is view only here.</strong> Browse and search, then play in the Spotify app to see it on the turntable.</span></p>`;
  if (!snapshot.profile) {
    if (f.failedFirst) return `<p class="music-sdk-note is-warn" role="status">${icon('info', 'ic-xs')} The Meadow Hi-Fi speaker starts after your Spotify account loads.</p>`;
    if (snapshot.sdk.starting) return `<p class="music-sdk-note" role="status"><span class="music-sdk-dot is-wait" aria-hidden="true"></span> Warming up the Meadow Hi-Fi speaker…</p>`;
    return '';
  }
  if (snapshot.sdk.starting) return `<p class="music-sdk-note" role="status"><span class="music-sdk-dot is-wait" aria-hidden="true"></span> Warming up the Meadow Hi-Fi speaker…</p>`;
  if (snapshot.sdk.error) return `<p class="music-sdk-note is-warn" role="status">${icon('info', 'ic-xs')} ${esc(snapshot.sdk.error)}</p>`;
  if (snapshot.sdk.ready) return `<p class="music-sdk-note is-ready" role="status">${icon('speaker', 'ic-xs')} <span><strong>Meadow Hi-Fi speaker is ready.</strong> Pick a record and it plays right here.</span></p>`;
  return `<p class="music-sdk-note" role="status"><span class="music-sdk-dot is-wait" aria-hidden="true"></span> Looking for the built-in speaker. You can still play from the Spotify app on another device.</p>`;
}

function connectedCrateHtml(snapshot, ui, pb) {
  const currentKey = pb?.track?.key || '';
  const playingNow = !!pb?.isPlaying;
  const playlists = snapshot.library.playlists || [];
  const recent = snapshot.library.recent || [];
  const top = snapshot.library.top || [];
  const f = connectionFlags(snapshot);
  const loadingFirst = f.loadingFirst;
  const failedFirst = f.failedFirst;
  const freeAccount = snapshot.profile?.product === 'free';
  const searching = !!snapshot.search.q;
  const emptyLibrary = !loadingFirst && !failedFirst && !searching && !playlists.length && !recent.length && !top.length;

  let shelvesHtml = '';
  if (loadingFirst) {
    shelvesHtml = `<div class="music-skeleton-wrap" aria-busy="true">
      ${skeletonSleeves(4)}${skeletonRows(4)}
      <p class="sr-only" role="status">Dusting off your records. Loading your Spotify library.</p>
    </div>`;
  } else if (searching) {
    shelvesHtml = searchResultsHtml(snapshot, currentKey, playingNow, pb?.contextUri || '');
  } else if (failedFirst) {
    shelvesHtml = `<div class="music-empty-crate is-error" role="alert">
      <span class="music-empty-crate-ico" aria-hidden="true">${icon('info', 'ic-lg')}</span>
      <div><h3 class="serif">We could not load your Spotify crate</h3><p>${esc(snapshot.library.error)} You are still connected. Press Try again.</p></div>
      <button type="button" class="btn btn-primary btn-sm" data-action="music-refresh" data-music-focus="crate-retry">${icon('restart', 'ic-sm')} Try again</button>
    </div>`;
  } else if (emptyLibrary) {
    shelvesHtml = `<div class="music-empty-crate">
      <span class="music-empty-crate-ico" aria-hidden="true">${icon('disc', 'ic-lg')}</span>
      <div><h3 class="serif">Your crate is ready — just a little empty</h3><p>${freeAccount ? 'Spotify did not send any playlists, top songs or recent plays yet. Search for a song above and open it in Spotify.' : 'Spotify is connected, but no playlists, top songs or recent plays came back yet. Search for a song above and start listening.'}</p></div>
      <button type="button" class="btn btn-soft btn-sm" data-action="music-focus-search" data-music-focus="empty-focus-search">${icon('search', 'ic-sm')} Find a first song</button>
    </div>`;
  } else {
    const shelves = [];
    if (playlists.length) {
      shelves.push(`<section class="music-shelf" aria-label="Your playlists">
        <div class="music-shelf-head"><h3>Your playlists</h3><span>${playlists.length} in the crate</span></div>
        <div class="music-sleeves">${playlists.map((p) => playlistSleeveHtml(p, !!pb?.contextUri && p.uri === pb.contextUri, playingNow)).join('')}</div>
      </section>`);
    }
    const lists = [];
    if (recent.length) {
      lists.push(`<section class="music-list-card" aria-label="Recently played">
        <div class="music-shelf-head"><h3>Recently played</h3><span>Back on the platter</span></div>
        <div class="music-track-list">${recent.map((t) => trackRowHtml(t, currentKey, playingNow, null, 'recent')).join('')}</div>
      </section>`);
    }
    if (top.length) {
      lists.push(`<section class="music-list-card" aria-label="Your top songs on Spotify">
        <div class="music-shelf-head"><h3>Your top songs</h3><span>On repeat lately</span></div>
        <div class="music-track-list">${top.map((t, i) => trackRowHtml(t, currentKey, playingNow, i, 'top')).join('')}</div>
      </section>`);
    }
    if (lists.length) shelves.push(`<div class="music-library-grid">${lists.join('')}</div>`);
    if (!shelves.length) shelves.push('<p class="music-empty-row">Nothing in the crate yet. Search for a song above to get started.</p>');
    shelvesHtml = shelves.join('');
  }

  const opening = loadingFirst || f.waiting;
  const hubTitle = failedFirst ? 'Your crate is out of reach' : freeAccount ? 'Your Spotify crate' : opening ? 'Opening your crate' : 'Pick something to play';
  const hubCopy = failedFirst
    ? 'Spotify did not answer yet. Press Try again to load your playlists and songs.'
    : freeAccount
      ? 'Browse your playlists, top songs, recent plays and Spotify search. Play in the Spotify app and it will show up on the turntable.'
      : opening
        ? 'Dusting off your playlists, top songs and recent plays.'
        : 'Your playlists, top songs, recent plays and Spotify search. Tap a sleeve or a song to start it.';
  return `<div class="music-hub-head">
      <div class="music-hub-title">
        <span class="eyebrow">${icon('disc', 'ic-xs')} Record crate</span>
        <h2 class="serif">${hubTitle}</h2>
        <p>${hubCopy}</p>
      </div>
      ${accountHtml(snapshot)}
    </div>
    ${miniPlayerHtml(pb)}
    ${deviceStripHtml(snapshot, pb)}
    ${sdkNoteHtml(snapshot)}
    ${searchFormHtml(snapshot, ui)}
    ${shelvesHtml}
    ${snapshot.library.error && !failedFirst ? `<p class="music-crate-note is-warn">${icon('info', 'ic-xs')} ${esc(snapshot.library.error)}</p>` : ''}
    ${youtubeInlineHtml(snapshot, ui)}`;
}

function demoCrateHtml(snapshot, ui, pb) {
  const mix = getDemoMix();
  const currentKey = pb?.track?.key || '';
  return `<div class="music-crate-head">
      <div>
        <span class="eyebrow">${icon('disc', 'ic-xs')} Record crate</span>
        <h2 class="serif">Demo mix</h2>
        <p>Six made-up songs for the turntable. There is no audio and nothing to sign into — just the feel of the room.</p>
      </div>
      <span class="music-demo-badge">${icon('disc', 'ic-xs')} Demo · no sound</span>
    </div>
    ${miniPlayerHtml(pb)}
    <div class="music-demo-pick">
      ${playlistSleeveHtml(mix.playlist, pb?.contextUri === mix.playlist.uri, !!pb?.isPlaying)}
      <div class="music-track-list">${mix.tracks.map((t) => trackRowHtml(t, currentKey, !!pb?.isPlaying)).join('')}</div>
    </div>
    ${youtubeInlineHtml(snapshot, ui)}
    <div class="music-demo-foot">
      <p>${icon('info', 'ic-xs')} This mix is silent and pretend. Play YouTube for real music, or connect Spotify for your own playlists, search and playback.</p>
      <button type="button" class="btn btn-primary btn-sm" data-action="music-demo-connect" data-music-focus="music-demo-connect">${icon('headphones', 'ic-sm')} Connect Spotify</button>
    </div>`;
}

function crateHtml(snapshot, ui, pb) {
  if (snapshot.youtube?.active) return youtubeCrateHtml(snapshot, ui, pb);
  if (snapshot.demo) return demoCrateHtml(snapshot, ui, pb);
  if (snapshot.connected) return connectedCrateHtml(snapshot, ui, pb);
  return setupCardHtml(snapshot, ui);
}

export function renderMusic(state, ui = {}) {
  const wg = widgetGate(state.profile, 'music');
  const snapshot = getMusicSnapshot();
  const isOpen = !!ui.musicOpen;
  const pb = snapshot.playback;
  const hasTrack = !!pb?.track;
  const isPlaying = !!(pb?.isPlaying && hasTrack);

  const f = connectionFlags(snapshot);
  const ytActive = !!snapshot.youtube?.active;
  const ytLoading = ytActive && !!snapshot.youtube?.loading;
  const statusKey = ytActive ? (ytLoading ? 'connecting' : 'youtube') : f.failedFirst ? 'error' : snapshot.connected ? (f.waiting ? 'connecting' : 'connected') : snapshot.demo ? 'demo' : snapshot.connecting ? 'connecting' : 'idle';
  const statusText = ytActive
    ? (ytLoading ? 'YouTube · opening…' : 'YouTube · free')
    : f.failedFirst
      ? 'Spotify needs a retry'
      : snapshot.connected
        ? (f.waiting ? 'Loading Spotify…' : (snapshot.profile?.product === 'free' ? 'Spotify connected · Free' : 'Spotify connected'))
        : snapshot.demo
          ? 'Demo mix · no sound'
          : snapshot.connecting
            ? 'Connecting…'
            : snapshot.configured
              ? 'Spotify ready to connect'
              : 'Not connected';
  const headActions = ytActive
    ? `<span class="music-status-pill is-${statusKey}"><i aria-hidden="true"></i>${esc(statusText)}</span><button class="btn btn-soft btn-sm" data-action="music-exit-youtube" data-music-focus="music-exit-youtube-top">${icon('close', 'ic-sm')} Stop YouTube</button>`
    : `<span class="music-status-pill is-${statusKey}"><i aria-hidden="true"></i>${esc(statusText)}</span>${snapshot.connected
      ? `<button class="btn btn-soft btn-sm" data-action="music-refresh" data-music-focus="music-refresh-top">${icon('restart', 'ic-sm')} Refresh</button>`
      : snapshot.demo
        ? `<button class="btn btn-primary btn-sm" data-action="music-exit-demo" data-music-focus="music-exit-demo-top">${icon('headphones', 'ic-sm')} Connect Spotify</button>`
        : `<button class="btn btn-primary btn-sm" data-action="music-open-setup" data-music-focus="music-open-setup-top">${icon('headphones', 'ic-sm')} ${snapshot.configured ? 'Connect Spotify' : 'Set up Spotify'}</button>`}`;

  const alertInRoom = !!snapshot.error && (isOpen ? (snapshot.connected || snapshot.demo || ytActive) : true);

  let lidHtml = '';
  if (isOpen) {
    lidHtml = `<div class="music-lid is-flipped" aria-hidden="true">
      <span class="music-lid-face music-lid-front">${lidFrontInner()}</span>
      <span class="music-lid-face music-lid-back">${lidBackInner()}</span>
    </div>`;
  } else {
    lidHtml = `<button type="button" class="music-lid music-lid-button" data-action="music-toggle-lid" data-music-focus="lid-toggle" aria-expanded="false" aria-controls="music-cavity" aria-label="Open the listening room lid">
      <span class="music-lid-face music-lid-front">${lidFrontInner()}</span>
    </button>`;
  }

  const underHtml = isOpen
    ? `<div class="music-under">
        <button type="button" class="music-close" data-action="music-toggle-lid" data-music-focus="lid-toggle" aria-label="Close the listening room lid">${icon('chevronDown', 'ic-xs')} Close the lid</button>
        <span class="music-under-hint">${icon('headphones', 'ic-xs')} Arrow keys skip songs · Space plays or pauses · tap the record too</span>
      </div>`
    : (hasTrack ? nowPeekHtml(pb) : closedStripHtml(snapshot));

  return `<div class="view-wrap music-view">
    ${pageHead('Press play, let the room fill', 'Music', 'Your own listening room. Lift the wooden lid, play YouTube or Spotify, and skip through songs with a tap.', headActions, 'music')}
    ${wg.show('room') ? `<section class="music-room ${isOpen ? 'is-open' : ''} ${isPlaying ? 'is-playing' : ''} ${snapshot.demo ? 'is-demo' : ''} ${ytActive ? 'is-youtube' : ''} ${snapshot.connected ? 'is-connected' : ''} ${snapshot.sdk?.ready ? 'has-speaker' : ''}" aria-label="Meadow Hi-Fi listening room">
      ${alertInRoom ? alertHtml(snapshot) : ''}
      <div class="music-stage">
        <div class="music-cabinet">
          <span class="music-headphones" aria-hidden="true">${headphonesSvg()}</span>
          ${isOpen ? cavityHtml(snapshot, pb) : ''}
          ${lidHtml}
        </div>
        ${underHtml}
      </div>
      ${isOpen ? `<div class="music-crate-wrap" id="music-crate">${crateHtml(snapshot, ui, pb)}</div>` : ''}
    </section>` : ''}
    ${wg.allHidden ? widgetEmptyHtml('music') : ''}
  </div>`;
}
