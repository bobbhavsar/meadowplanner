/*
 * Meadow Hi-Fi — the music room engine.
 *
 * Spotify uses Authorization Code + PKCE (no client secret) in the browser.
 * The Client ID and tokens stay in localStorage on this device only. They are
 * never written to planner state, sync, exports or backups.
 *
 * Demo helpers and pure normalizers are exported so Node tests can cover them
 * without a browser. This module also plays a silent fictional demo mix so the
 * room works before (or without) a Spotify account.
 */

export const MUSIC_STORAGE_KEYS = Object.freeze({
  config: 'meadow-music-config-v1',
  auth: 'meadow-music-auth-v1',
  pending: 'meadow-music-pending-v1',
  youtube: 'meadow-music-youtube-v1'
});

const TOKEN_URL = 'https://accounts.spotify.com/api/token';
const AUTHORIZE_URL = 'https://accounts.spotify.com/authorize';
const API_BASE = 'https://api.spotify.com/v1';
const SDK_SRC = 'https://sdk.scdn.co/spotify-player.js';
const SDK_NAME = 'Meadow Hi-Fi';
const CONFIG_KEY = MUSIC_STORAGE_KEYS.config;
const AUTH_KEY = MUSIC_STORAGE_KEYS.auth;
const PENDING_KEY = MUSIC_STORAGE_KEYS.pending;
const YOUTUBE_KEY = MUSIC_STORAGE_KEYS.youtube;
const YOUTUBE_API_SRC = 'https://www.youtube.com/iframe_api';
const YOUTUBE_EMBED_HOST = 'https://www.youtube.com';

export const SPOTIFY_SCOPES = Object.freeze([
  'streaming',
  'user-read-private',
  'user-read-email',
  'user-read-playback-state',
  'user-modify-playback-state',
  'user-read-currently-playing',
  'user-read-recently-played',
  'user-top-read',
  'playlist-read-private',
  'playlist-read-collaborative'
]);

/* Fictional demo mix. No audio is streamed; the deck only pretends to spin. */
export const DEMO_TRACKS = Object.freeze([
  { id: 'moss', title: 'Moss on the Window', artist: 'Fern & Field', album: 'Slow Green Hours', durationMs: 222000, c1: '#86a17e', c2: '#2f4739' },
  { id: 'lanterns', title: 'Paper Lanterns', artist: 'June Meridian', album: 'Soft Focus', durationMs: 194000, c1: '#e0b36c', c2: '#7b4c34' },
  { id: 'kettle', title: 'Kettle Steam', artist: 'The Porchlights', album: 'Homebody Radio', durationMs: 241000, c1: '#c9856a', c2: '#5a342d' },
  { id: 'evening', title: 'Evening Walk', artist: 'Linen Sky', album: 'Evening Mile', durationMs: 206000, c1: '#8d9ec2', c2: '#3b4260' },
  { id: 'library', title: 'Library Rain', artist: 'Quiet Archive', album: 'Marginalia', durationMs: 258000, c1: '#a9957d', c2: '#4b3c31' },
  { id: 'porch', title: 'Porchlight Serenade', artist: 'Maple & Moth', album: 'Warm Static', durationMs: 188000, c1: '#d6a25f', c2: '#6f3f2b' }
]);

/* ---------- small pure helpers ---------- */

export function formatClock(ms) {
  const total = Math.max(0, Math.floor((Number(ms) || 0) / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${m}:${String(s).padStart(2, '0')}`;
}

export function friendlySpotifyError(error) {
  if (!error) return 'Spotify could not do that right now. Please try again.';
  const status = Number(error.status) || 0;
  const reason = String(error.spotifyReason || '');
  const code = String(error.code || '');
  const msg = String(error.message || '');
  if (code === 'invalid_grant' || /invalid_grant|refresh token/i.test(msg)) return 'Spotify needs you to reconnect. Your session expired.';
  if (status === 403 && /insufficient client scope|scope|permission/i.test(msg)) return 'Spotify needs you to reconnect to allow this feature. Disconnect, then connect again.';
  if (reason === 'RESTRICTION_VIOLATED' || /restriction violated/i.test(msg)) return 'Spotify would not allow that right now. Try another song or device.';
  if (reason === 'NO_ACTIVE_DEVICE' || /no active device|device not found/i.test(msg) || status === 404) return 'No active Spotify player. Open Spotify on a device, or connect with Premium to use Meadow Hi-Fi.';
  if (reason === 'PREMIUM_REQUIRED' || /premium/i.test(msg) || status === 403) return 'Spotify Premium is needed for playback control inside Meadow. You can still browse and see what plays, open tracks in Spotify, or try the demo mix.';
  if (status === 429) return 'Spotify asked for a short pause. Try again in a moment.';
  if (status === 401) return 'Spotify sign-in expired. Reconnect in the music room.';
  if (/not matching configuration|invalid_redirect|redirect_uri.*(not match|mismatch)/i.test(msg) || (status === 400 && /redirect/i.test(msg))) return 'Spotify did not accept the redirect address. Copy the Redirect URI from step 2 and paste it into your Spotify app settings. It must match exactly, with no extra slash.';
  if (/failed to fetch|networkerror|load failed/i.test(msg) || error.network) return 'Could not reach Spotify. Check your connection and try again.';
  return msg && msg.length < 180 ? msg : 'Spotify could not do that right now. Please try again.';
}

function bytesToBase64Url(bytes) {
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export async function createPkcePair() {
  const webCrypto = globalThis.crypto;
  if (!webCrypto || !webCrypto.getRandomValues || !webCrypto.subtle) {
    throw new Error('Spotify sign-in needs a secure page (https, or 127.0.0.1 on your computer).');
  }
  const bytes = new Uint8Array(64);
  webCrypto.getRandomValues(bytes);
  const verifier = bytesToBase64Url(bytes);
  const digest = await webCrypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
  const challenge = bytesToBase64Url(new Uint8Array(digest));
  return { verifier, challenge };
}

export function randomState() {
  const bytes = new Uint8Array(16);
  globalThis.crypto.getRandomValues(bytes);
  return bytesToBase64Url(bytes);
}

export function musicRedirectUri() {
  if (typeof window === 'undefined' || !window.location) return '';
  return window.location.origin + window.location.pathname;
}

export function spotifyRedirectProblem(value) {
  const raw = String(value || '').trim();
  if (!raw) return 'Spotify needs the Redirect URI from step 2.';
  if (/[\s?]/.test(raw)) return 'The Redirect URI must not have spaces or a question mark.';
  try {
    const url = new URL(raw);
    if (url.username || url.password) return 'The Redirect URI must not include a user name or password.';
    if (url.protocol === 'http:') {
      if (url.hostname !== '127.0.0.1' && url.hostname !== '[::1]') {
        return 'Spotify needs an https Redirect URI. http is allowed only for 127.0.0.1 on your own computer.';
      }
      if (!url.port) return 'Spotify needs a port in a 127.0.0.1 Redirect URI, for example http://127.0.0.1:3000/.';
    } else if (url.protocol !== 'https:') {
      return 'The Redirect URI must start with https://.';
    }
    if (url.hostname === 'localhost') return 'Spotify does not accept localhost. Use https, or 127.0.0.1 on your own computer.';
    if (url.hash) return 'The Redirect URI must not include a # part.';
    return '';
  } catch {
    return 'That is not a valid Redirect URI. Paste the full address from step 2.';
  }
}

export function spotifyRedirectDiff(expected, entered) {
  const a = String(expected || '').trim();
  const b = String(entered || '').trim();
  if (!a || !b) return '';
  if (a === b) return '';
  if (a === b.replace(/\/+$/, '')) return 'The saved address has a slash at the end. Spotify needs it to match exactly. Remove the slash or copy the address again.';
  if (a.replace(/\/+$/, '') === b) return 'The saved address needs the same slash at the end as the address above. Add it or copy the address again.';
  if (a.toLowerCase() === b.toLowerCase()) return 'Spotify treats upper and lower case letters as different. Copy the address again.';
  if (a.replace(/\/$/, '').toLowerCase() === b.replace(/\/$/, '').toLowerCase()) return 'The saved address has a different slash or letter case. Copy the address again.';
  return 'Spotify needs this address to match the Redirect URI in step 2 exactly.';
}

export function buildAuthorizeUrl({ clientId, redirectUri, state, codeChallenge, scopes = SPOTIFY_SCOPES }) {
  const params = new URLSearchParams({
    client_id: clientId,
    response_type: 'code',
    redirect_uri: redirectUri,
    code_challenge_method: 'S256',
    code_challenge: codeChallenge,
    state,
    scope: scopes.join(' ')
  });
  return `${AUTHORIZE_URL}?${params.toString()}`;
}

export function normalizeSpotifyUrl(value, fallback = '') {
  const raw = String(value || fallback || '').trim();
  try {
    const url = new URL(raw);
    if (url.protocol !== 'https:') return '';
    if (!/(^|\.)spotify\.com$/i.test(url.hostname)) return '';
    return url.toString();
  } catch {
    return '';
  }
}

/* ---------- YouTube link parsing (pure, no browser needed) ---------- */

const YOUTUBE_VIDEO_ID = /^[A-Za-z0-9_-]{11}$/;
const YOUTUBE_LIST_ID = /^[A-Za-z0-9_-]{12,80}$/;
const YOUTUBE_HOSTS = ['youtube.com', 'm.youtube.com', 'music.youtube.com', 'youtube-nocookie.com', 'youtu.be'];

export function youtubeThumbnail(videoId) {
  const id = String(videoId || '');
  return YOUTUBE_VIDEO_ID.test(id) ? `https://i.ytimg.com/vi/${id}/hqdefault.jpg` : '';
}

function youtubeVideoResult(id) {
  return {
    ok: true,
    kind: 'video',
    videoId: id,
    listId: '',
    url: `https://www.youtube.com/watch?v=${id}`,
    embedUrl: `https://www.youtube.com/embed/${id}`
  };
}

function youtubePlaylistResult(id) {
  return {
    ok: true,
    kind: 'playlist',
    videoId: '',
    listId: id,
    url: `https://www.youtube.com/playlist?list=${id}`,
    embedUrl: `https://www.youtube.com/embed?listType=playlist&list=${id}`
  };
}

const YOUTUBE_LINK_ERROR = 'That does not look like a YouTube link. Paste a playlist link (youtube.com/playlist?list=...) or a video link.';

export function parseYouTubeInput(raw) {
  const text = String(raw ?? '').trim();
  if (!text) return { ok: false, error: 'Paste a YouTube playlist or video link first.' };
  if (text.length > 600) return { ok: false, error: 'That link is too long to read. Paste just the playlist or video link.' };
  const looksLikeLink = /^https?:\/\//i.test(text) || /^(www\.|m\.|music\.)?youtube\.com\//i.test(text) || /^youtu\.be\//i.test(text);
  if (looksLikeLink) {
    let url;
    try {
      url = new URL(/^https?:\/\//i.test(text) ? text : `https://${text}`);
    } catch {
      return { ok: false, error: YOUTUBE_LINK_ERROR };
    }
    const host = url.hostname.toLowerCase().replace(/^www\./, '');
    if (!YOUTUBE_HOSTS.includes(host)) {
      return { ok: false, error: 'Only YouTube links work here. Paste a youtube.com playlist or video link.' };
    }
    if (host === 'youtu.be') {
      const id = url.pathname.split('/').filter(Boolean)[0] || '';
      if (!YOUTUBE_VIDEO_ID.test(id)) return { ok: false, error: 'That YouTube video link is missing its video ID. Copy the link again.' };
      return youtubeVideoResult(id);
    }
    const list = url.searchParams.get('list') || '';
    if (list) {
      if (!YOUTUBE_LIST_ID.test(list)) return { ok: false, error: 'That playlist ID looks incomplete. Copy the full playlist link and paste it again.' };
      return youtubePlaylistResult(list);
    }
    const v = url.searchParams.get('v') || '';
    if (v) {
      if (!YOUTUBE_VIDEO_ID.test(v)) return { ok: false, error: 'That YouTube video link is missing its video ID. Copy the link again.' };
      return youtubeVideoResult(v);
    }
    const pathId = /^\/(?:embed|shorts|live|v)\/([^/?#]+)/.exec(url.pathname);
    if (pathId && YOUTUBE_VIDEO_ID.test(pathId[1])) return youtubeVideoResult(pathId[1]);
    return { ok: false, error: 'That YouTube link has no video or playlist in it. Copy a playlist or video link and paste it again.' };
  }
  if (YOUTUBE_VIDEO_ID.test(text)) return youtubeVideoResult(text);
  if (YOUTUBE_LIST_ID.test(text) && /^(PL|UU|LL|OL|RD|FL|WL)/.test(text)) return youtubePlaylistResult(text);
  return { ok: false, error: YOUTUBE_LINK_ERROR };
}

/** The most recent YouTube link saved on this device, or ''. */
export function lastYouTubeUrl() {
  const data = readStored(YOUTUBE_KEY);
  const url = typeof data?.url === 'string' ? data.url : '';
  if (!url) return '';
  const parsed = parseYouTubeInput(url);
  return parsed.ok ? parsed.url : '';
}

function pickImage(images, prefer = 1) {
  if (!Array.isArray(images) || !images.length) return '';
  const index = Math.min(Math.max(0, prefer), images.length - 1);
  const url = String(images[index]?.url || images[0]?.url || '');
  return /^https:\/\//i.test(url) ? url : '';
}

const FALLBACK_PALETTES = [
  ['#8ea384', '#34473a'], ['#d9a066', '#6d422e'], ['#c7846f', '#52312f'], ['#8d9dc2', '#393f5d'],
  ['#b4967a', '#4a382f'], ['#c9a66b', '#5a432c'], ['#9a86b3', '#44365a'], ['#7ba1a3', '#2f474b']
];

function fallbackPalette(seed) {
  const text = String(seed || 'meadow');
  let hash = 0;
  for (let i = 0; i < text.length; i += 1) hash = ((hash * 31) + text.charCodeAt(i)) >>> 0;
  return FALLBACK_PALETTES[hash % FALLBACK_PALETTES.length];
}

export function normalizeTrack(input) {
  if (!input || typeof input !== 'object') return null;
  const title = String(input.name || '').trim();
  if (!title) return null;
  const id = String(input.id || '');
  const artists = Array.isArray(input.artists)
    ? input.artists.map((a) => a && a.name).filter(Boolean).join(', ')
    : '';
  const album = input.album || (input.show ? { name: input.show.name || '', images: input.show.images || [] } : null);
  const artist = artists || input.show?.publisher || 'Unknown artist';
  const durationMs = Math.max(0, Number(input.duration_ms) || 0);
  const [c1, c2] = fallbackPalette(`${album?.name || ''}|${title}`);
  return {
    key: `track:${id || encodeURIComponent(title)}`,
    kind: 'track',
    id,
    uri: String(input.uri || (id ? `spotify:track:${id}` : '')),
    title,
    artist,
    subtitle: artist,
    album: String(album?.name || ''),
    durationMs,
    image: pickImage(album?.images),
    url: normalizeSpotifyUrl(input.external_urls?.spotify, id ? `https://open.spotify.com/track/${id}` : ''),
    c1,
    c2
  };
}

export function normalizePlaylist(input) {
  if (!input || typeof input !== 'object') return null;
  const title = String(input.name || '').trim();
  if (!title) return null;
  const id = String(input.id || '');
  const count = Math.max(0, Number(input.items?.total ?? input.tracks?.total ?? 0) || 0);
  const owner = String(input.owner?.display_name || '').trim();
  const meta = [owner ? `By ${owner}` : '', `${count} track${count === 1 ? '' : 's'}`].filter(Boolean).join(' · ');
  const [c1, c2] = fallbackPalette(`${id}|${title}`);
  return {
    key: `playlist:${id || encodeURIComponent(title)}`,
    kind: 'playlist',
    id,
    uri: String(input.uri || (id ? `spotify:playlist:${id}` : '')),
    title,
    subtitle: meta,
    meta,
    owner,
    count,
    image: pickImage(input.images),
    url: normalizeSpotifyUrl(input.external_urls?.spotify, id ? `https://open.spotify.com/playlist/${id}` : ''),
    c1,
    c2
  };
}

export function normalizeDevice(input) {
  if (!input || typeof input !== 'object' || !input.id) return null;
  const volume = Number.isFinite(Number(input.volume_percent)) ? Math.max(0, Math.min(100, Math.round(Number(input.volume_percent)))) : null;
  return {
    id: String(input.id),
    name: String(input.name || 'Spotify device'),
    type: String(input.type || ''),
    active: !!input.is_active,
    restricted: !!input.is_restricted,
    privateSession: !!input.is_private_session,
    volumePercent: volume
  };
}

export function normalizeSearch(payload) {
  const tracks = (Array.isArray(payload?.tracks?.items) ? payload.tracks.items : [])
    .map(normalizeTrack)
    .filter(Boolean)
    .slice(0, 10);
  const playlists = (Array.isArray(payload?.playlists?.items) ? payload.playlists.items : [])
    .map(normalizePlaylist)
    .filter(Boolean)
    .slice(0, 4);
  return { tracks, playlists };
}

export function parsePlaybackPayload(payload, sdkDeviceId = '') {
  if (!payload || typeof payload !== 'object') return null;
  const raw = payload.item || payload.track || null;
  if (!raw || typeof raw !== 'object') return null;
  let track = null;
  if (raw.type === 'episode') {
    const title = String(raw.name || '').trim();
    if (!title) return null;
    const publisher = raw.show?.publisher || 'Podcast';
    track = {
      key: `episode:${raw.id || encodeURIComponent(title)}`,
      kind: 'episode',
      id: String(raw.id || ''),
      uri: String(raw.uri || ''),
      title,
      artist: publisher,
      subtitle: publisher,
      album: String(raw.show?.name || ''),
      durationMs: Math.max(0, Number(raw.duration_ms) || 0),
      image: pickImage(raw.images) || pickImage(raw.show?.images),
      url: normalizeSpotifyUrl(raw.external_urls?.spotify, ''),
      c1: '#8b6f9e',
      c2: '#3d3350'
    };
  } else {
    track = normalizeTrack(raw);
  }
  if (!track) return null;
  const device = payload.device && typeof payload.device === 'object' ? payload.device : {};
  const deviceId = String(device.id || '');
  return {
    isPlaying: !!payload.is_playing,
    progressMs: Math.max(0, Number(payload.progress_ms) || 0),
    receivedAt: Date.now(),
    durationMs: Number(track.durationMs) || 0,
    track,
    deviceName: String(device.name || ''),
    deviceId,
    volumePercent: Number.isFinite(Number(device.volume_percent)) ? Math.max(0, Math.min(100, Math.round(Number(device.volume_percent)))) : null,
    contextUri: String(payload.context?.uri || ''),
    shuffle: !!payload.shuffle_state,
    repeat: payload.repeat_state === 'track' || payload.repeat_state === 'context' ? payload.repeat_state : 'off',
    source: sdkDeviceId && deviceId === sdkDeviceId ? 'sdk' : 'remote'
  };
}

/* ---------- module state ---------- */

const emptyLibrary = () => ({ playlists: [], recent: [], top: [], loaded: false, loading: false, error: '' });
const emptySearch = () => ({ q: '', tracks: [], playlists: [], loading: false, done: false, error: '' });
const emptySdk = () => ({ ready: false, starting: false, deviceId: '', error: '' });

let config = { clientId: '' };
let auth = null;
let initialized = false;
let onChange = () => {};
let demoIndex = 0;
let demoVolume = 72;
let volume = 72;
let lastVolume = 72;
let demoTimer = 0;
let pollTimer = 0;
let sdkScriptPromise = null;
let sdkPlayer = null;
let sdkDeviceId = '';
let libraryInFlight = null;
let refreshInFlight = null;
let searchSeq = 0;
let ytPlayer = null;
let ytPanel = null;
let ytHost = null;
let ytMiniBar = null;
let ytMiniBarSig = '';
let ytMiniDismissed = false;
let ytInlineShown = false;
let ytTickTimer = 0;
let ytApiPromise = null;
let ytOverlayBound = false;
let ytSyncQueued = false;
let ytSession = 0;
let ytWatchdog = 0;
let ytErrorSkips = 0;
let ytErrorTimer = 0;

const snapshot = {
  configured: false,
  connected: false,
  connecting: false,
  demo: false,
  profile: null,
  playback: null,
  library: emptyLibrary(),
  devices: [],
  search: emptySearch(),
  sdk: emptySdk(),
  youtube: emptyYouTube(),
  redirectUriNote: '',
  error: ''
};

function notify() {
  try { onChange(snapshot); } catch (err) { /* the room must not crash on a render error */ }
}

function safeStorage(kind) {
  try {
    if (kind === 'session') return typeof sessionStorage !== 'undefined' ? sessionStorage : null;
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch { return null; }
}

function readStored(key, kind = 'local') {
  const store = safeStorage(kind);
  if (!store) return null;
  try { const raw = store.getItem(key); return raw ? JSON.parse(raw) : null; } catch { return null; }
}

function writeStored(key, value, kind = 'local') {
  const store = safeStorage(kind);
  if (!store) return;
  try {
    if (value === null) store.removeItem(key);
    else store.setItem(key, JSON.stringify(value));
  } catch { /* private mode or full storage: music still works for this page view */ }
}

function readConfig() {
  const data = readStored(CONFIG_KEY);
  return { clientId: typeof data?.clientId === 'string' ? data.clientId : '' };
}

function readAuth() {
  const data = readStored(AUTH_KEY);
  if (!data || typeof data !== 'object') return null;
  const accessToken = typeof data.accessToken === 'string' ? data.accessToken : '';
  const refreshToken = typeof data.refreshToken === 'string' ? data.refreshToken : '';
  if (!accessToken && !refreshToken) return null;
  return {
    accessToken,
    refreshToken,
    expiresAt: Number(data.expiresAt) || 0,
    scope: typeof data.scope === 'string' ? data.scope : ''
  };
}

function saveAuth() { writeStored(AUTH_KEY, auth); }
function removeAuth() { writeStored(AUTH_KEY, null); }
function saveConfig() { writeStored(CONFIG_KEY, config); }
function savePending(value) { writeStored(PENDING_KEY, value, 'session'); }
function readPending() { return readStored(PENDING_KEY, 'session'); }
function clearPending() { writeStored(PENDING_KEY, null, 'session'); }

export function getMusicSnapshot() { return snapshot; }

/* ---------- demo helpers ---------- */

function resetRedirectNote() { snapshot.redirectUriNote = ''; }

void resetRedirectNote;

function stripRedirectFlags(url) {
  ['redirect_uri', 'code', 'state', 'error', 'error_description'].forEach((k) => url.searchParams.delete(k));
  return url.pathname + (url.searchParams.toString() ? `?${url.searchParams.toString()}` : '') + url.hash;
}

function demoPlaylist() {
  return {
    key: 'playlist:demo',
    kind: 'playlist',
    id: 'demo',
    uri: 'demo:playlist',
    title: 'Meadow demo mix',
    subtitle: '6 songs · built in · no sound',
    meta: 'Built in · no sound',
    count: DEMO_TRACKS.length,
    image: '',
    url: '',
    c1: '#9b6a3f',
    c2: '#3f4b3a'
  };
}

function demoItemAt(index) {
  const i = ((index % DEMO_TRACKS.length) + DEMO_TRACKS.length) % DEMO_TRACKS.length;
  const t = DEMO_TRACKS[i];
  return {
    key: `demo:${t.id}`,
    kind: 'track',
    id: t.id,
    uri: `demo:${t.id}`,
    title: t.title,
    artist: t.artist,
    subtitle: t.artist,
    album: t.album,
    durationMs: t.durationMs,
    image: '',
    url: '',
    c1: t.c1,
    c2: t.c2
  };
}

export function getDemoMix() {
  return { playlist: demoPlaylist(), tracks: DEMO_TRACKS.map((_, i) => demoItemAt(i)) };
}

function setDemoPlayback(track, { isPlaying = true, progressMs = 0 } = {}) {
  snapshot.playback = {
    isPlaying,
    progressMs: Math.max(0, progressMs),
    receivedAt: Date.now(),
    durationMs: Number(track.durationMs) || 0,
    track,
    deviceName: 'Demo mix',
    deviceId: 'demo-mix',
    volumePercent: demoVolume,
    contextUri: 'demo:playlist',
    shuffle: false,
    repeat: 'off',
    source: 'demo'
  };
}

function stopDemoTimer() {
  if (demoTimer) { try { clearInterval(demoTimer); } catch { /* ignore */ } demoTimer = 0; }
}

function startDemoTimer() {
  stopDemoTimer();
  if (typeof window === 'undefined') return;
  demoTimer = window.setInterval(() => {
    if (snapshot.demo) tickMusic();
  }, 500);
}

/* Advances the demo mix when the current pretend track reaches its end. */
export function tickMusic() {
  if (!snapshot.demo || !snapshot.playback) return false;
  const pb = snapshot.playback;
  if (!pb.isPlaying) return false;
  const dur = Number(pb.durationMs) || 0;
  if (dur > 0 && musicPositionMs(pb) >= dur) {
    demoIndex = (demoIndex + 1) % DEMO_TRACKS.length;
    setDemoPlayback(demoItemAt(demoIndex), { isPlaying: true, progressMs: 0 });
    notify();
    return true;
  }
  return false;
}

export function musicStartDemo() {
  resetYouTubeInternal();
  teardownSdk();
  stopPolling();
  snapshot.demo = true;
  snapshot.configured = !!config.clientId;
  snapshot.connected = false;
  snapshot.connecting = false;
  snapshot.profile = null;
  snapshot.library = emptyLibrary();
  snapshot.devices = [];
  snapshot.search = emptySearch();
  snapshot.sdk = emptySdk();
  snapshot.error = '';
  resetRedirectNote();
  demoIndex = Math.max(0, Math.min(DEMO_TRACKS.length - 1, demoIndex || 0));
  setDemoPlayback(demoItemAt(demoIndex), { isPlaying: true, progressMs: 0 });
  startDemoTimer();
  notify();
  return true;
}

export function musicExitDemo() {
  stopDemoTimer();
  const wasDemo = snapshot.demo;
  snapshot.demo = false;
  snapshot.playback = null;
  snapshot.library = emptyLibrary();
  snapshot.search = emptySearch();
  snapshot.error = '';
  resetRedirectNote();
  if (!wasDemo) return;
  notify();
}

/* ---------- position + progress DOM ---------- */

export function musicPositionMs(pb = snapshot.playback) {
  if (!pb) return 0;
  const dur = Number(pb.durationMs) || 0;
  let pos = Number(pb.progressMs) || 0;
  if (pb.isPlaying) pos += Math.max(0, Date.now() - (Number(pb.receivedAt) || Date.now()));
  if (dur > 0) pos = Math.min(pos, dur);
  return Math.max(0, pos);
}

export function updateMusicProgressDom() {
  if (typeof document === 'undefined') return;
  const pb = snapshot.playback;
  const pos = pb ? musicPositionMs(pb) : 0;
  const dur = pb ? Math.max(0, Number(pb.durationMs) || 0) : 0;
  const pct = dur > 0 ? Math.max(0, Math.min(100, (pos / dur) * 100)) : 0;
  document.querySelectorAll('[data-music-progress]').forEach((el) => { el.style.width = `${pct}%`; });
  document.querySelectorAll('[data-music-current]').forEach((el) => { el.textContent = formatClock(pos); });
  document.querySelectorAll('[data-music-duration]').forEach((el) => { el.textContent = formatClock(dur); });
  document.querySelectorAll('[data-music-seek]').forEach((el) => {
    if (document.activeElement === el) return;
    el.max = String(Math.max(1, Math.round(dur)));
    el.value = String(Math.max(0, Math.min(Math.round(dur), Math.round(pos))));
    el.style.setProperty('--seek', `${pct}%`);
    el.setAttribute('aria-valuetext', `${formatClock(pos)} of ${formatClock(dur)}`);
  });
}

/* ---------- Spotify auth (Authorization Code + PKCE) ---------- */

async function tokenRequest(body) {
  let res;
  try {
    res = await fetch(TOKEN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams(body)
    });
  } catch {
    const err = new Error('Could not reach Spotify. Check your connection and try again.');
    err.network = true;
    throw err;
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error_description || data.error || `Spotify sign-in failed (${res.status}).`);
    err.code = String(data.error || '');
    err.status = res.status;
    throw err;
  }
  return data;
}

export async function connectSpotify(rawId, rawRedirect) {
  snapshot.error = '';
  snapshot.redirectUriNote = '';
  resetYouTubeInternal();
  if (typeof window === 'undefined') return false;
  if (rawRedirect !== undefined && rawRedirect !== null) {
    const entered = String(rawRedirect).trim();
    if (entered) {
      const problem = spotifyRedirectProblem(entered);
      if (problem) {
        snapshot.error = problem;
        snapshot.redirectUriNote = problem;
        notify();
        return false;
      }
      const expected = musicRedirectUri();
      if (entered !== expected) {
        snapshot.error = spotifyRedirectDiff(expected, entered) || 'Spotify needs this address to match the Redirect URI in step 2 exactly.';
        snapshot.redirectUriNote = snapshot.error;
        notify();
        return false;
      }
    }
  }
  const id = String(rawId ?? '').trim();
  if (!id) {
    snapshot.error = 'Paste your Spotify Client ID first.';
    notify();
    return false;
  }
  if (!/^[A-Za-z0-9]{16,64}$/.test(id)) {
    snapshot.error = 'That does not look like a Spotify Client ID. Copy the 32-character code from your Spotify app settings.';
    notify();
    return false;
  }
  if (!globalThis.crypto?.subtle) {
    snapshot.error = 'Spotify sign-in needs a secure https page (or 127.0.0.1 on your computer).';
    notify();
    return false;
  }
  config = { clientId: id };
  saveConfig();
  snapshot.configured = true;
  try {
    const { verifier, challenge } = await createPkcePair();
    const state = randomState();
    const redirectUri = musicRedirectUri();
    savePending({ state, verifier, redirectUri, clientId: id });
    window.location.assign(buildAuthorizeUrl({ clientId: id, redirectUri, state, codeChallenge: challenge }));
    return true;
  } catch (err) {
    snapshot.error = friendlySpotifyError(err);
    notify();
    return false;
  }
}

export function musicForgetClient() {
  config = { clientId: '' };
  saveConfig();
  snapshot.configured = false;
  snapshot.error = '';
  snapshot.redirectUriNote = '';
  notify();
}

async function ensureAccessToken() {
  if (!auth || (!auth.accessToken && !auth.refreshToken)) {
    const err = new Error('Connect Spotify first.');
    err.code = 'not_connected';
    throw err;
  }
  if (auth.accessToken && auth.expiresAt - Date.now() > 60000) return auth.accessToken;
  if (!auth.refreshToken) {
    const err = new Error('Spotify session expired. Reconnect to keep listening.');
    err.code = 'invalid_grant';
    throw err;
  }
  // Spotify rotates refresh tokens, so concurrent calls must share one request.
  // Otherwise the second caller sends the old token and gets invalid_grant.
  if (refreshInFlight) return refreshInFlight;
  const activeAuth = auth;
  const pending = (async () => {
    const data = await tokenRequest({
      grant_type: 'refresh_token',
      refresh_token: activeAuth.refreshToken,
      client_id: config.clientId
    });
    if (!data.access_token) throw new Error('Spotify did not return a fresh sign-in token.');
    if (!auth || auth !== activeAuth) {
      if (!auth) {
        const err = new Error('Connect Spotify first.');
        err.code = 'not_connected';
        throw err;
      }
      return auth.accessToken;
    }
    auth = {
      ...activeAuth,
      accessToken: data.access_token,
      refreshToken: data.refresh_token || activeAuth.refreshToken,
      expiresAt: Date.now() + (Number(data.expires_in) || 3600) * 1000,
      scope: data.scope || activeAuth.scope || ''
    };
    saveAuth();
    return auth.accessToken;
  })();
  refreshInFlight = pending;
  try {
    return await pending;
  } finally {
    if (refreshInFlight === pending) refreshInFlight = null;
  }
}

async function rawApi(path, { method = 'GET', body, token } = {}) {
  const headers = { Authorization: `Bearer ${token}` };
  const init = { method, headers };
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    init.body = JSON.stringify(body);
  }
  try {
    return await fetch(path.startsWith('http') ? path : API_BASE + path, init);
  } catch {
    const err = new Error('Could not reach Spotify. Check your connection and try again.');
    err.network = true;
    throw err;
  }
}

async function api(path, opts = {}) {
  let token;
  try {
    token = await ensureAccessToken();
  } catch (err) {
    if (err.code === 'invalid_grant') expireSession();
    throw err;
  }
  let res = await rawApi(path, { ...opts, token });
  if (res.status === 401) {
    try {
      // Do not expire a newer token that another parallel call already refreshed.
      if (auth && auth.accessToken === token) auth.expiresAt = 0;
      token = await ensureAccessToken();
    } catch (err) {
      if (err.code === 'invalid_grant') expireSession();
      throw err;
    }
    res = await rawApi(path, { ...opts, token });
    if (res.status === 401) {
      expireSession();
      const err = new Error('Spotify sign-in expired. Reconnect to keep listening.');
      err.status = 401;
      throw err;
    }
  }
  if (res.status === 204) return null;
  const text = await res.text().catch(() => '');
  let data = null;
  if (text) { try { data = JSON.parse(text); } catch { data = null; } }
  if (!res.ok) {
    const err = new Error(data?.error?.message || data?.error_description || (typeof data?.error === 'string' ? data.error : '') || `Spotify request failed (${res.status}).`);
    err.status = res.status;
    err.spotifyReason = String(data?.error?.reason || '');
    throw err;
  }
  return data;
}

/* ---------- SDK, polling, library ---------- */

function teardownPlayerOnly() {
  const p = sdkPlayer;
  sdkPlayer = null;
  sdkDeviceId = '';
  if (p) {
    try { p.disconnect(); } catch { /* already gone */ }
  }
}

function teardownSdk() {
  teardownPlayerOnly();
  snapshot.sdk = emptySdk();
}

function stopPolling() {
  if (pollTimer) { try { clearInterval(pollTimer); } catch { /* ignore */ } pollTimer = 0; }
}

function startPolling() {
  stopPolling();
  if (typeof window === 'undefined') return;
  pollTimer = window.setInterval(() => {
    if (!snapshot.connected || snapshot.demo) return;
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
    refreshPlayback({ silent: true }).catch(() => {});
  }, 15000);
}

function scheduleRefresh(delay = 650) {
  if (typeof window === 'undefined') return;
  window.setTimeout(() => {
    if (snapshot.connected && !snapshot.demo) refreshPlayback({ silent: true }).catch(() => {});
  }, delay);
}

function expireSession() {
  auth = null;
  refreshInFlight = null;
  removeAuth();
  stopPolling();
  stopDemoTimer();
  teardownSdk();
  snapshot.connected = false;
  snapshot.connecting = false;
  snapshot.demo = false;
  snapshot.profile = null;
  snapshot.playback = null;
  snapshot.library = emptyLibrary();
  snapshot.devices = [];
  snapshot.search = emptySearch();
  snapshot.error = 'Spotify session expired. Reconnect to keep listening.';
  notify();
}

function loadSdk() {
  if (window.Spotify && typeof window.Spotify.Player === 'function') return Promise.resolve();
  if (sdkScriptPromise) return sdkScriptPromise;
  sdkScriptPromise = new Promise((resolve, reject) => {
    let settled = false;
    const finish = (fn, value) => { if (settled) return; settled = true; fn(value); };
    const prior = window.onSpotifyWebPlaybackSDKReady;
    window.onSpotifyWebPlaybackSDKReady = () => {
      if (typeof prior === 'function') { try { prior(); } catch { /* ignore */ } }
      finish(resolve);
    };
    const script = document.createElement('script');
    script.src = SDK_SRC;
    script.async = true;
    script.onload = () => { if (window.Spotify?.Player) finish(resolve); };
    script.onerror = () => { sdkScriptPromise = null; finish(reject, new Error('The Spotify player script could not load.')); };
    document.head.appendChild(script);
    window.setTimeout(() => {
      if (!settled) { sdkScriptPromise = null; finish(reject, new Error('The Spotify player script timed out.')); }
    }, 12000);
  });
  return sdkScriptPromise;
}

function setSdkProblem(message) {
  sdkDeviceId = '';
  snapshot.sdk = { ready: false, starting: false, deviceId: '', error: message };
  notify();
}

function applySdkState(state) {
  const cur = state?.track_window?.current_track;
  if (!cur) return;
  const artist = (cur.artists || []).map((a) => a?.name).filter(Boolean).join(', ') || 'Unknown artist';
  const title = String(cur.name || '').trim();
  if (!title) return;
  const [sdkC1, sdkC2] = fallbackPalette(`${cur.album?.name || ''}|${title}`);
  let pbVolume = snapshot.playback?.volumePercent ?? volume;
  try {
    const currentVolume = sdkPlayer?.getVolume?.();
    if (typeof currentVolume === 'number' && !Number.isNaN(currentVolume)) pbVolume = Math.round(currentVolume * 100);
  } catch { /* volume is optional */ }
  snapshot.playback = {
    isPlaying: !state.paused,
    progressMs: Math.max(0, Number(state.position) || 0),
    receivedAt: Date.now(),
    durationMs: Number(state.duration) || Number(cur.duration_ms) || 0,
    track: {
      key: `track:${cur.id || cur.uri || encodeURIComponent(title)}`,
      kind: 'track',
      id: String(cur.id || ''),
      uri: String(cur.uri || ''),
      title,
      artist,
      subtitle: artist,
      album: String(cur.album?.name || ''),
      durationMs: Math.max(0, Number(cur.duration_ms) || Number(state.duration) || 0),
      image: pickImage(cur.album?.images),
      url: cur.id ? `https://open.spotify.com/track/${cur.id}` : '',
      c1: sdkC1,
      c2: sdkC2
    },
    deviceName: SDK_NAME,
    deviceId: sdkDeviceId,
    volumePercent: pbVolume,
    contextUri: String(state.context?.uri || ''),
    shuffle: !!state.shuffle,
    repeat: state.repeat_mode === 2 ? 'track' : state.repeat_mode === 1 ? 'context' : 'off',
    source: 'sdk'
  };
  snapshot.error = '';
  notify();
}

function failSdk(message) {
  teardownPlayerOnly();
  setSdkProblem(message);
}

async function startSdk() {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  if (!snapshot.connected || snapshot.demo || snapshot.sdk.starting || snapshot.sdk.ready || sdkPlayer) return;
  if (snapshot.profile?.product === 'free') {
    snapshot.sdk = { ready: false, starting: false, deviceId: '', error: 'Spotify Premium is needed for the built-in turntable. You can still browse and see what is playing here.' };
    notify();
    return;
  }
  snapshot.sdk = { ready: false, starting: true, deviceId: '', error: '' };
  notify();
  try {
    await ensureAccessToken();
    await loadSdk();
    if (!window.Spotify || typeof window.Spotify.Player !== 'function') throw new Error('The Spotify player is not available in this browser.');
    if (!snapshot.connected || snapshot.demo) { snapshot.sdk = emptySdk(); return; }
    const player = new window.Spotify.Player({
      name: SDK_NAME,
      getOAuthToken: (cb) => {
        ensureAccessToken().then((token) => cb(token)).catch(() => { /* session error surfaces in api calls */ });
      },
      volume: Math.max(0, Math.min(1, volume / 100))
    });
    sdkPlayer = player;
    player.addListener('ready', (payload) => {
      if (sdkPlayer !== player) return;
      sdkDeviceId = String(payload?.device_id || '');
      snapshot.sdk = { ready: true, starting: false, deviceId: sdkDeviceId, error: '' };
      notify();
    });
    player.addListener('not_ready', () => {
      if (sdkPlayer !== player) return;
      sdkDeviceId = '';
      snapshot.sdk = { ready: false, starting: false, deviceId: '', error: '' };
      notify();
    });
    player.addListener('player_state_changed', (state) => {
      if (sdkPlayer !== player || !state) return;
      applySdkState(state);
    });
    player.addListener('initialization_error', () => {
      if (sdkPlayer !== player) return;
      failSdk('The built-in turntable could not start in this browser. Use the Spotify app on another device instead.');
    });
    player.addListener('authentication_error', () => {
      if (sdkPlayer !== player) return;
      failSdk('Spotify sign-in could not start the built-in turntable. Press Refresh to try again, or reconnect.');
    });
    player.addListener('account_error', () => {
      if (sdkPlayer !== player) return;
      failSdk('Spotify Premium is needed for the built-in turntable. You can still browse and see what is playing here, or listen in the Spotify app.');
    });
    player.addListener('playback_error', () => {
      if (sdkPlayer !== player) return;
      snapshot.error = 'Playback hiccup: Spotify could not play that here. Pick another song or device.';
      notify();
    });
    const ok = await player.connect();
    if (!ok) throw new Error('The Spotify player did not connect.');
  } catch (err) {
    if (err?.code === 'invalid_grant') { expireSession(); return; }
    if (sdkPlayer) { try { sdkPlayer.disconnect(); } catch { /* ignore */ } sdkPlayer = null; }
    sdkDeviceId = '';
    snapshot.sdk = { ready: false, starting: false, deviceId: '', error: 'The built-in turntable is not available right now. You can still play from the Spotify app on another device.' };
    notify();
  }
}

function dedupeTracks(list) {
  const seen = new Set();
  return list.filter((t) => {
    if (!t) return false;
    const key = t.id || t.uri || t.title;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

async function refreshPlayback({ silent = false } = {}) {
  if (!snapshot.connected || snapshot.demo) return null;
  let data;
  try {
    data = await api('/me/player');
  } catch (err) {
    if (!silent) { snapshot.error = friendlySpotifyError(err); notify(); }
    return null;
  }
  if (!snapshot.connected || snapshot.demo) return null;
  const prev = snapshot.playback;
  const next = parsePlaybackPayload(data, sdkDeviceId);
  const changed = (!prev) !== (!next) || (!!prev && !!next && (
    prev.isPlaying !== next.isPlaying ||
    prev.track?.key !== next.track?.key ||
    prev.deviceId !== next.deviceId ||
    prev.contextUri !== next.contextUri ||
    prev.durationMs !== next.durationMs ||
    (prev.volumePercent ?? null) !== (next.volumePercent ?? null)
  ));
  snapshot.playback = next;
  if (changed || !silent) notify();
  return next;
}

async function loadLibrary() {
  if (!snapshot.connected || snapshot.demo) return;
  if (libraryInFlight) return libraryInFlight;
  const hadLoaded = !!snapshot.library.loaded;
  snapshot.library = { ...snapshot.library, loading: true, error: '' };
  notify();
  libraryInFlight = (async () => {
    const results = await Promise.allSettled([
      api('/me'),
      api('/me/playlists?limit=12'),
      api('/me/player/recently-played?limit=10'),
      api('/me/player'),
      api('/me/top/tracks?limit=10&time_range=short_term'),
      api('/me/player/devices')
    ]);
    const [meR, plR, rcR, pbR, topR, devR] = results;
    const required = [meR, plR, rcR, pbR];
    const authFailure = results.find((r) => r.status === 'rejected' && (r.reason?.status === 401 || r.reason?.code === 'invalid_grant'));
    if (authFailure) return;
    if (meR.status === 'fulfilled' && meR.value) {
      const me = meR.value;
      snapshot.profile = {
        id: String(me.id || ''),
        name: String(me.display_name || 'Spotify listener'),
        image: pickImage(me.images, 0),
        product: String(me.product || ''),
        url: normalizeSpotifyUrl(me.external_urls?.spotify, '')
      };
    }
    const playlists = plR.status === 'fulfilled'
      ? (Array.isArray(plR.value?.items) ? plR.value.items : []).map(normalizePlaylist).filter(Boolean).slice(0, 8)
      : snapshot.library.playlists;
    const recent = rcR.status === 'fulfilled'
      ? dedupeTracks((Array.isArray(rcR.value?.items) ? rcR.value.items : []).map((it) => normalizeTrack(it?.track)).filter(Boolean)).slice(0, 8)
      : snapshot.library.recent;
    const top = topR.status === 'fulfilled'
      ? dedupeTracks((Array.isArray(topR.value?.items) ? topR.value.items : []).map(normalizeTrack).filter(Boolean)).slice(0, 8)
      : snapshot.library.top;
    const devices = devR.status === 'fulfilled'
      ? (Array.isArray(devR.value?.devices) ? devR.value.devices : []).map(normalizeDevice).filter(Boolean)
      : snapshot.devices;
    if (pbR.status === 'fulfilled') snapshot.playback = parsePlaybackPayload(pbR.value, sdkDeviceId);
    snapshot.devices = devices;
    const failed = required.find((r) => r.status === 'rejected');
    const meOk = meR.status === 'fulfilled' && !!meR.value;
    const loadError = meOk
      ? (failed ? friendlySpotifyError(failed.reason) : '')
      : friendlySpotifyError(meR.reason);
    // A first load that fails must not look like an empty crate. If older data
    // was loaded before, keep showing it with a warning note instead.
    snapshot.library = { playlists, recent, top, loaded: meOk || hadLoaded, loading: false, error: loadError };
    notify();
  })();
  try {
    await libraryInFlight;
  } finally {
    libraryInFlight = null;
  }
}

async function afterAuth() {
  snapshot.connected = true;
  snapshot.demo = false;
  snapshot.error = '';
  snapshot.library = { ...emptyLibrary(), loading: true };
  notify();
  await loadLibrary();
  if (snapshot.connected && snapshot.profile) startSdk();
  startPolling();
}

export async function initMusic(callback) {
  onChange = typeof callback === 'function' ? callback : () => {};
  if (initialized) return { connectedNow: false, handledRedirect: false };
  initialized = true;
  config = readConfig();
  auth = readAuth();
  snapshot.configured = !!config.clientId;
  if (typeof window === 'undefined') {
    notify();
    return { connectedNow: false, handledRedirect: false };
  }
  const url = new URL(window.location.href);
  const code = url.searchParams.get('code');
  const state = url.searchParams.get('state');
  const oauthError = url.searchParams.get('error');
  if (code || state || oauthError) {
    try {
      window.history.replaceState(null, '', stripRedirectFlags(url));
    } catch { /* URL cleanup is cosmetic */ }
    const pending = readPending();
    if (oauthError) {
      const desc = String(url.searchParams.get('error_description') || '');
      const redirectIssue = oauthError === 'invalid_redirect_uri' || /not matching configuration|mismatch.*redirect|redirect_uri/i.test(desc);
      snapshot.error = oauthError === 'access_denied'
        ? 'Spotify sign-in was cancelled.'
        : redirectIssue
          ? 'Spotify did not accept the redirect address. Check the Redirect URI in step 2: it must match exactly, with the same slash at the end. Then press Save in your Spotify app settings.'
          : `Spotify sign-in failed: ${String(oauthError).replace(/_/g, ' ')}.`;
      snapshot.redirectUriNote = redirectIssue && pending && pending.redirectUri ? `Spotify sent you here for ${pending.redirectUri}. Copy this address into your Spotify app settings, press Save, then press Connect Spotify again.` : '';
      notify();
      return { connectedNow: false, handledRedirect: true };
    }
    clearPending();
    if (!code || !state || !pending || state !== pending.state) {
      snapshot.error = 'Spotify sign-in could not be verified. Go back to Music and connect again.';
      notify();
      return { connectedNow: false, handledRedirect: true };
    }
    snapshot.connecting = true;
    notify();
    try {
      const data = await tokenRequest({
        grant_type: 'authorization_code',
        code,
        redirect_uri: pending.redirectUri || musicRedirectUri(),
        client_id: pending.clientId || config.clientId,
        code_verifier: pending.verifier
      });
      if (!data.access_token) throw new Error('Spotify did not return a sign-in token.');
      auth = {
        accessToken: data.access_token,
        refreshToken: data.refresh_token || '',
        expiresAt: Date.now() + (Number(data.expires_in) || 3600) * 1000,
        scope: data.scope || ''
      };
      saveAuth();
      snapshot.connecting = false;
      await afterAuth();
      return { connectedNow: true, handledRedirect: true };
    } catch (err) {
      snapshot.connecting = false;
      if (err.code === 'invalid_grant') { auth = null; removeAuth(); }
      snapshot.error = friendlySpotifyError(err);
      notify();
      return { connectedNow: false, handledRedirect: true };
    }
  }
  if (auth) {
    snapshot.connected = true;
    snapshot.connecting = true;
    notify();
    try {
      await ensureAccessToken();
      await afterAuth();
    } catch (err) {
      snapshot.connecting = false;
      if (err.code === 'invalid_grant' || err.status === 401) expireSession();
      else {
        snapshot.library = { ...emptyLibrary(), loading: false, loaded: false, error: friendlySpotifyError(err) };
        notify();
      }
    }
    snapshot.connecting = false;
    notify();
    return { connectedNow: false, handledRedirect: false };
  }
  notify();
  return { connectedNow: false, handledRedirect: false };
}

/* ---------- YouTube engine (free iframe player, no account) ---------- */

function emptyYouTube() {
  return { active: false, ready: false, loading: false, kind: '', listId: '', videoId: '', index: 0, count: 0, url: '' };
}

function ytPlayerState() {
  if (!ytPlayer) return -1;
  try { return Number(ytPlayer.getPlayerState()); } catch { return -1; }
}

function ytPlaylistIds() {
  if (!ytPlayer) return [];
  try { const ids = ytPlayer.getPlaylist?.(); return Array.isArray(ids) ? ids : []; } catch { return []; }
}

function ytCurrentMs() {
  if (!ytPlayer) return 0;
  try { return Math.round(Math.max(0, Number(ytPlayer.getCurrentTime?.()) || 0) * 1000); } catch { return 0; }
}

function ytVolumePercent() {
  let v = null;
  try { v = ytPlayer?.getVolume?.(); } catch { v = null; }
  return Number.isFinite(Number(v)) ? Math.max(0, Math.min(100, Math.round(Number(v)))) : volume;
}

function youtubeErrorMessage(code) {
  if (code === 2) return 'That YouTube link is not valid. Check the link and paste it again.';
  if (code === 5) return 'The YouTube player could not play this link here. Check your connection and try again.';
  if (code === 100) return 'That YouTube video is not available. It may be private, removed or region-locked.';
  if (code === 101 || code === 150) return 'The owner of that video does not allow it to play on other sites. Try another video or playlist.';
  return 'YouTube could not play that link. Check the link and paste it again.';
}

/** Loads the YouTube IFrame API script once. Resolves with window.YT. */
export function preloadYouTubeApi() {
  if (typeof window === 'undefined' || typeof document === 'undefined') return Promise.resolve(null);
  if (window.YT && typeof window.YT.Player === 'function') return Promise.resolve(window.YT);
  if (ytApiPromise) return ytApiPromise;
  ytApiPromise = new Promise((resolve, reject) => {
    let settled = false;
    const fail = (message) => {
      if (settled) return;
      settled = true;
      ytApiPromise = null;
      try { window.clearTimeout(timer); } catch { /* noop */ }
      // Remove a failed script so a later try can load it again.
      try { document.querySelectorAll('script[data-music-youtube-api]').forEach((el) => el.remove()); } catch { /* noop */ }
      reject(new Error(message));
    };
    const timer = window.setTimeout(() => fail('YouTube player timed out.'), 15000);
    const previous = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = function onYouTubeIframeAPIReady() {
      try { if (typeof previous === 'function') previous(); } catch { /* keep going */ }
      if (settled) return;
      if (window.YT && typeof window.YT.Player === 'function') {
        settled = true;
        try { window.clearTimeout(timer); } catch { /* noop */ }
        resolve(window.YT);
      }
    };
    if (document.querySelector('script[data-music-youtube-api]')) return;
    const script = document.createElement('script');
    script.src = YOUTUBE_API_SRC;
    script.async = true;
    script.dataset.musicYoutubeApi = '1';
    script.addEventListener('error', () => fail('YouTube script failed to load.'));
    document.head.appendChild(script);
  });
  return ytApiPromise;
}

function ensureYouTubePanel() {
  if (typeof document === 'undefined' || !document.body) return null;
  if (ytPanel && document.body.contains(ytPanel)) return ytPanel;
  ytPanel = document.getElementById('music-youtube-panel');
  if (!ytPanel) {
    ytPanel = document.createElement('div');
    ytPanel.id = 'music-youtube-panel';
    ytPanel.className = 'music-youtube-panel';
    ytPanel.setAttribute('role', 'region');
    ytPanel.setAttribute('aria-label', 'YouTube player');
    document.body.appendChild(ytPanel);
  }
  return ytPanel;
}

function mountYouTubeHost() {
  const panel = ensureYouTubePanel();
  if (!panel) return null;
  panel.innerHTML = '';
  const host = document.createElement('div');
  host.id = 'music-youtube-host';
  host.className = 'music-youtube-host';
  panel.appendChild(host);
  ytHost = host;
  return host;
}

function destroyYouTubePlayer() {
  if (ytPlayer) {
    try { ytPlayer.pauseVideo?.(); } catch { /* player may be gone */ }
    try { ytPlayer.destroy?.(); } catch { /* noop */ }
  }
  ytPlayer = null;
}

function stopYouTubeTicker() {
  if (ytTickTimer) { try { clearInterval(ytTickTimer); } catch { /* ignore */ } ytTickTimer = 0; }
}

function youtubeUiSignature() {
  const yt = snapshot.youtube;
  const pb = snapshot.playback;
  return [
    yt.active ? 1 : 0, yt.ready ? 1 : 0, yt.loading ? 1 : 0, yt.index, yt.count,
    snapshot.error || '',
    pb?.source === 'youtube' ? (pb.isPlaying ? 1 : 0) : 0,
    pb?.track?.key || '', pb?.track?.title || '', pb?.track?.artist || '', Number(pb?.durationMs) || 0
  ].join('|');
}

function startYouTubeTicker(sessionToken) {
  stopYouTubeTicker();
  if (typeof window === 'undefined') return;
  ytTickTimer = window.setInterval(() => {
    if (sessionToken !== ytSession || !snapshot.youtube.active || !ytPlayer) { stopYouTubeTicker(); return; }
    syncYouTubeOverlay();
    const pb = snapshot.playback;
    if (!pb || pb.source !== 'youtube') return;
    const dur = Math.round(Math.max(0, Number(ytPlayer.getDuration?.()) || 0) * 1000);
    const cur = ytCurrentMs();
    const state = ytPlayerState();
    const rawIdx = Number(ytPlayer.getPlaylistIndex?.());
    const idx = Number.isFinite(rawIdx) ? Math.max(0, rawIdx) : snapshot.youtube.index;
    const changed = (state === 1 || state === 3) !== pb.isPlaying || (dur > 0 && dur !== pb.durationMs) || idx !== snapshot.youtube.index;
    if (changed) {
      const before = youtubeUiSignature();
      readYouTubeNow();
      if (youtubeUiSignature() !== before) notify();
    } else {
      snapshot.playback = { ...pb, progressMs: cur, receivedAt: Date.now() };
    }
  }, 500);
}

function readYouTubeNow() {
  if (!ytPlayer) return;
  let data = {};
  try { data = ytPlayer.getVideoData?.() || {}; } catch { data = {}; }
  const vid = typeof data.video_id === 'string' ? data.video_id : '';
  const state = ytPlayerState();
  const rawIndex = Number(ytPlayer.getPlaylistIndex?.());
  const index = Number.isFinite(rawIndex) ? Math.max(0, rawIndex) : 0;
  const playlist = ytPlaylistIds();
  const durSec = Math.max(0, Number(ytPlayer.getDuration?.()) || 0);
  const curSec = Math.max(0, Number(ytPlayer.getCurrentTime?.()) || 0);
  const isPlaying = state === 1 || state === 3;
  const yt = snapshot.youtube;
  snapshot.youtube = { ...yt, index, count: playlist.length || yt.count, ready: state !== -1 || yt.ready, loading: false };
  if (!vid && !durSec) {
    if (!isPlaying && snapshot.playback?.source === 'youtube') snapshot.playback = { ...snapshot.playback, isPlaying: false };
    return;
  }
  const [c1, c2] = fallbackPalette(`youtube|${vid || yt.listId || 'playlist'}`);
  const title = (typeof data.title === 'string' && data.title.trim()) || (yt.kind === 'playlist' ? 'YouTube playlist' : 'YouTube video');
  const artist = (typeof data.author === 'string' && data.author.trim()) || 'YouTube';
  const durationMs = Math.round(durSec * 1000);
  const track = {
    key: `youtube:${vid || 'playlist'}`,
    kind: 'track',
    id: vid,
    uri: vid ? `youtube:${vid}` : '',
    title,
    artist,
    subtitle: artist,
    album: '',
    durationMs,
    image: youtubeThumbnail(vid),
    url: vid ? `https://www.youtube.com/watch?v=${vid}` : (yt.url || ''),
    c1,
    c2
  };
  snapshot.playback = {
    isPlaying,
    progressMs: Math.round(curSec * 1000),
    receivedAt: Date.now(),
    durationMs,
    track,
    deviceName: 'YouTube',
    deviceId: 'youtube-embed',
    volumePercent: ytVolumePercent(),
    contextUri: yt.listId ? `youtube:playlist:${yt.listId}` : '',
    shuffle: false,
    repeat: 'off',
    source: 'youtube'
  };
}

function stopYouTubeWatchdog() {
  if (ytWatchdog) { try { clearTimeout(ytWatchdog); } catch { /* ignore */ } ytWatchdog = 0; }
}

function clearYouTubeErrorTimer() {
  if (ytErrorTimer) { try { clearTimeout(ytErrorTimer); } catch { /* ignore */ } ytErrorTimer = 0; }
}

function setYouTubeFabOverlap(overlap) {
  if (typeof document === 'undefined') return;
  document.body.classList.toggle('yt-player-over-fab', !!overlap);
}

/* Room for the in-room player: the whole slot must sit below the top bar and above the mobile nav. */
function youtubeSlotBox() {
  if (typeof window === 'undefined' || typeof document === 'undefined') return null;
  const slot = document.getElementById('music-youtube-slot');
  if (!slot) return null;
  const rect = slot.getBoundingClientRect();
  if (rect.width < 200 || rect.height < 200) return null;
  const vw = window.innerWidth || 0;
  const vh = window.innerHeight || 0;
  let safeTop = 0;
  const topbar = document.querySelector('.topbar');
  if (topbar) {
    const tr = topbar.getBoundingClientRect();
    if (tr.height > 0 && tr.height < vh * 0.3) safeTop = Math.max(0, tr.bottom);
  }
  let safeBottom = vh;
  const nav = document.querySelector('.mobile-nav');
  if (nav) {
    const nr = nav.getBoundingClientRect();
    let shown = false;
    try { shown = window.getComputedStyle(nav).display !== 'none'; } catch { shown = false; }
    if (shown && nr.height > 0) safeBottom = Math.min(safeBottom, nr.top);
  }
  if (rect.left < 0 || rect.right > vw || rect.top < safeTop || rect.bottom > safeBottom) return null;
  return { left: Math.round(rect.left), top: Math.round(rect.top), width: Math.round(rect.width), height: Math.round(rect.height) };
}

const MINI_ICONS = {
  play: '<path d="M8 5.5v13l10.5-6.5L8 5.5Z" fill="currentColor" stroke="none"/>',
  pause: '<rect x="7" y="5" width="3.5" height="14" rx="1" fill="currentColor" stroke="none"/><rect x="13.5" y="5" width="3.5" height="14" rx="1" fill="currentColor" stroke="none"/>',
  prev: '<path d="M19 5.5v13L8.5 12 19 5.5Z" fill="currentColor" stroke="none"/><path d="M5 5.5v13"/>',
  next: '<path d="M5 5.5v13L15.5 12 5 5.5Z" fill="currentColor" stroke="none"/><path d="M19 5.5v13"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
  music: '<path d="M9 18V5.5l10-2v12.5"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="16.5" cy="16" r="2.5"/>'
};

function miniIcon(name) {
  return `<svg class="icon music-mini-bar-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${MINI_ICONS[name] || MINI_ICONS.music}</svg>`;
}

function miniEsc(value) {
  return String(value ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function ensureYouTubeMiniBar() {
  if (typeof document === 'undefined' || !document.body) return null;
  if (ytMiniBar && document.body.contains(ytMiniBar)) return ytMiniBar;
  ytMiniBar = document.getElementById('music-mini-bar');
  if (!ytMiniBar) {
    ytMiniBar = document.createElement('div');
    ytMiniBar.id = 'music-mini-bar';
    ytMiniBar.className = 'music-mini-bar';
    ytMiniBar.setAttribute('role', 'region');
    ytMiniBar.setAttribute('aria-label', 'Music player');
    ytMiniBar.setAttribute('aria-hidden', 'true');
    ytMiniBar.addEventListener('click', onYouTubeMiniBarClick);
    document.body.appendChild(ytMiniBar);
  }
  return ytMiniBar;
}

function onYouTubeMiniBarClick(event) {
  const btn = event.target && event.target.closest ? event.target.closest('[data-mini-action]') : null;
  if (!btn) return;
  const action = btn.getAttribute('data-mini-action');
  if (action === 'toggle') {
    musicToggle();
  } else if (action === 'next') {
    musicSkip(1);
  } else if (action === 'prev') {
    musicSkip(-1);
  } else if (action === 'close') {
    ytMiniDismissed = true;
    updateYouTubeMiniBar();
  }
}

/* Slim bar on other tabs: pause/play, skip in a playlist, and an X that hides the bar while music keeps playing. */
function updateYouTubeMiniBar() {
  if (typeof document === 'undefined' || !document.body) return;
  const yt = snapshot.youtube;
  const ytPb = snapshot.playback && snapshot.playback.source === 'youtube' ? snapshot.playback : null;
  const show = !!(yt.active && yt.ready && ytPlayer && !ytInlineShown && !ytMiniDismissed);
  if (!show && !ytMiniBar) return;
  const bar = ensureYouTubeMiniBar();
  if (!bar) return;
  if (!show) {
    bar.classList.remove('is-visible');
    bar.setAttribute('aria-hidden', 'true');
    ytMiniBarSig = '';
    return;
  }
  const track = ytPb?.track || null;
  const title = track?.title || (yt.kind === 'playlist' ? 'YouTube playlist' : 'YouTube video');
  const artist = track?.artist || 'YouTube';
  const playing = !!ytPb?.isPlaying;
  const songs = yt.kind === 'playlist' && Number(yt.count) > 1;
  const sub = `YouTube${songs ? ` · ${Math.max(0, Number(yt.index) || 0) + 1} of ${yt.count}` : ''}${playing ? '' : ' · paused'}`;
  const sig = [playing ? 1 : 0, songs ? 1 : 0, yt.index, title, artist, sub, track?.image || ''].join('|');
  if (sig !== ytMiniBarSig) {
    ytMiniBarSig = sig;
    const art = track?.image
      ? `<img class="music-mini-bar-art" src="${miniEsc(track.image)}" alt="" loading="lazy">`
      : `<span class="music-mini-bar-art music-mini-bar-art-ico">${miniIcon('music')}</span>`;
    bar.innerHTML = `${art}
      <span class="music-mini-bar-meta">
        <strong class="music-mini-bar-title">${miniEsc(title)}</strong>
        <span class="music-mini-bar-sub">${miniEsc(sub)}</span>
      </span>
      <span class="music-mini-bar-controls">
        ${songs ? `<button type="button" class="music-mini-btn" data-mini-action="prev" aria-label="Previous video" title="Previous video">${miniIcon('prev')}</button>` : ''}
        <button type="button" class="music-mini-btn music-mini-btn-main" data-mini-action="toggle" aria-label="${playing ? 'Pause' : 'Play'}" title="${playing ? 'Pause' : 'Play'}">${miniIcon(playing ? 'pause' : 'play')}</button>
        ${songs ? `<button type="button" class="music-mini-btn" data-mini-action="next" aria-label="Next video" title="Next video">${miniIcon('next')}</button>` : ''}
        <button type="button" class="music-mini-btn music-mini-btn-close" data-mini-action="close" aria-label="Hide the music bar. Music keeps playing." title="Hide the bar (music keeps playing)">${miniIcon('close')}</button>
      </span>`;
  }
  bar.classList.add('is-visible');
  bar.setAttribute('aria-hidden', 'false');
}

/* Sends the video off screen. The iframe stays in the page, so the audio keeps playing. */
function backgroundYouTubePanel(panel) {
  if (!panel) return;
  const leftInline = ytInlineShown;
  ytInlineShown = false;
  panel.classList.add('is-visible', 'is-mini');
  panel.style.left = '';
  panel.style.top = '';
  panel.style.width = '';
  panel.style.height = '';
  panel.setAttribute('aria-hidden', 'true');
  if (leftInline) {
    try {
      const active = document.activeElement;
      if (active && panel.contains(active) && typeof active.blur === 'function') active.blur();
    } catch { /* focus stays where it is */ }
  }
  setYouTubeFabOverlap(false);
}

/**
 * Picks where the single persistent YouTube player shows:
 * - over the slot in the Music room when the whole slot is on screen;
 * - off screen on other tabs, with the lid closed, a dialog open or the room scrolled away,
 *   while a slim bar offers pause, skip and hide.
 * The music never stops on its own. Only Pause or Stop YouTube ends it.
 */
export function syncYouTubeOverlay() {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  if (!ytOverlayBound) {
    ytOverlayBound = true;
    window.addEventListener('resize', () => { if (snapshot.youtube.active) syncYouTubeOverlay(); });
    window.addEventListener('scroll', () => { if (snapshot.youtube.active) syncYouTubeOverlay(); }, { passive: true });
  }
  const clearPanel = (panel) => {
    if (!panel) return;
    panel.classList.remove('is-visible', 'is-mini');
    panel.style.left = '';
    panel.style.top = '';
    panel.style.width = '';
    panel.style.height = '';
    panel.removeAttribute('aria-hidden');
  };
  if (!snapshot.youtube.active) {
    clearPanel(ytPanel);
    ytInlineShown = false;
    setYouTubeFabOverlap(false);
    updateYouTubeMiniBar();
    return;
  }
  const panel = ensureYouTubePanel();
  if (!panel || !ytPlayer) {
    clearPanel(panel);
    ytInlineShown = false;
    setYouTubeFabOverlap(false);
    updateYouTubeMiniBar();
    return;
  }
  let covered = false;
  try {
    covered = document.body.classList.contains('modal-open')
      || !!document.querySelector('.modal-overlay, .sheet-backdrop, .jarvis-layer.is-open');
  } catch { covered = false; }
  const box = covered ? null : youtubeSlotBox();
  if (!box) {
    backgroundYouTubePanel(panel);
    updateYouTubeMiniBar();
    return;
  }
  panel.classList.remove('is-mini');
  panel.classList.add('is-visible');
  panel.removeAttribute('aria-hidden');
  ytInlineShown = true;
  ytMiniDismissed = false;
  const moved = panel.style.left !== `${box.left}px` || panel.style.top !== `${box.top}px` || panel.style.width !== `${box.width}px` || panel.style.height !== `${box.height}px`;
  panel.style.left = `${box.left}px`;
  panel.style.top = `${box.top}px`;
  panel.style.width = `${box.width}px`;
  panel.style.height = `${box.height}px`;
  // Keep the floating Jarvis button out from under the in-room player.
  let overlap = false;
  const fab = document.querySelector('.jarvis-fab');
  if (fab) {
    const fr = fab.getBoundingClientRect();
    overlap = fr.width > 0 && fr.height > 0 && !(fr.right <= box.left || fr.left >= box.left + box.width || fr.bottom <= box.top || fr.top >= box.top + box.height);
  }
  setYouTubeFabOverlap(overlap);
  updateYouTubeMiniBar();
  if (moved && !ytSyncQueued) {
    ytSyncQueued = true;
    window.requestAnimationFrame(() => {
      ytSyncQueued = false;
      if (snapshot.youtube.active) syncYouTubeOverlay();
    });
  }
}

function handleYouTubeReady(sessionToken) {
  if (sessionToken !== ytSession || !ytPlayer) return;
  stopYouTubeWatchdog();
  snapshot.youtube = { ...snapshot.youtube, ready: true, loading: false };
  try {
    ytPlayer.setVolume(volume);
    if (volume > 0) ytPlayer.unMute?.();
  } catch { /* the player keeps its default level */ }
  const count = ytPlaylistIds().length;
  if (count) snapshot.youtube = { ...snapshot.youtube, count };
  ytErrorSkips = 0;
  readYouTubeNow();
  syncYouTubeOverlay();
  if (ytPlayer && !(snapshot.playback?.source === 'youtube' && snapshot.playback.isPlaying)) {
    try { ytPlayer.playVideo(); } catch { /* autoplay may wait for a click on play */ }
  }
  notify();
}

function handleYouTubeState(sessionToken) {
  if (sessionToken !== ytSession || !ytPlayer) return;
  const before = youtubeUiSignature();
  readYouTubeNow();
  // Only real playback (not buffering) clears an error and the auto-skip count.
  if (ytPlayerState() === 1 && snapshot.playback?.source === 'youtube') {
    snapshot.error = '';
    ytErrorSkips = 0;
  }
  syncYouTubeOverlay();
  if (youtubeUiSignature() !== before) notify();
}

function handleYouTubeError(sessionToken, event) {
  if (sessionToken !== ytSession) return;
  const code = Number(event?.data);
  readYouTubeNow();
  snapshot.youtube = { ...snapshot.youtube, loading: false };
  // A playlist can hold videos that block other sites. Move on by itself a few times.
  if (snapshot.youtube.kind === 'playlist' && ytPlaylistIds().length > 1 && ytErrorSkips < 4) {
    ytErrorSkips += 1;
    clearYouTubeErrorTimer();
    snapshot.error = '';
    ytErrorTimer = window.setTimeout(() => {
      ytErrorTimer = 0;
      if (sessionToken !== ytSession || !ytPlayer || !snapshot.youtube.active) return;
      try { ytPlayer.nextVideo(); } catch { /* player may be gone */ }
    }, 400);
    return;
  }
  if (snapshot.youtube.kind === 'playlist' && ytErrorSkips >= 4 && (code === 101 || code === 150)) {
    clearYouTubeErrorTimer();
    snapshot.error = 'Several videos in this playlist do not allow play on other sites. Try a different YouTube playlist.';
  } else {
    snapshot.error = youtubeErrorMessage(code);
  }
  if (snapshot.playback?.source === 'youtube') {
    snapshot.playback = { ...snapshot.playback, isPlaying: false, progressMs: ytCurrentMs(), receivedAt: Date.now() };
  }
  notify();
}

/* Stops YouTube without notifying. Used when another music source takes over. */
function resetYouTubeInternal() {
  ytSession += 1;
  stopYouTubeTicker();
  stopYouTubeWatchdog();
  clearYouTubeErrorTimer();
  ytErrorSkips = 0;
  destroyYouTubePlayer();
  if (ytPanel) {
    ytPanel.classList.remove('is-visible', 'is-mini');
    ytPanel.style.left = '';
    ytPanel.style.top = '';
    ytPanel.style.width = '';
    ytPanel.style.height = '';
    ytPanel.removeAttribute('aria-hidden');
    ytPanel.innerHTML = '';
  }
  ytHost = null;
  ytInlineShown = false;
  ytMiniDismissed = false;
  setYouTubeFabOverlap(false);
  const wasActive = snapshot.youtube.active;
  snapshot.youtube = emptyYouTube();
  if (wasActive && snapshot.playback?.source === 'youtube') snapshot.playback = null;
  updateYouTubeMiniBar();
  return wasActive;
}

export async function musicStartYouTube(rawInput) {
  const parsed = parseYouTubeInput(rawInput);
  snapshot.error = '';
  snapshot.redirectUriNote = '';
  if (!parsed.ok) {
    snapshot.error = parsed.error;
    notify();
    return false;
  }
  if (typeof window === 'undefined' || typeof document === 'undefined') return false;
  const prevPb = snapshot.playback;
  if (snapshot.connected && prevPb?.isPlaying && prevPb.source !== 'youtube' && prevPb.source !== 'sdk' && prevPb.deviceId !== sdkDeviceId) {
    try { api('/me/player/pause', { method: 'PUT' }).catch(() => {}); } catch { /* Spotify can keep playing if it refuses */ }
  }
  resetYouTubeInternal();
  const token = ++ytSession;
  teardownSdk();
  stopPolling();
  stopDemoTimer();
  snapshot.demo = false;
  snapshot.youtube = { ...emptyYouTube(), active: true, loading: true, kind: parsed.kind, listId: parsed.listId, videoId: parsed.videoId, url: parsed.url };
  snapshot.playback = null;
  writeStored(YOUTUBE_KEY, { input: String(rawInput ?? '').trim(), url: parsed.url, kind: parsed.kind, at: Date.now() });
  notify();
  let YT;
  try {
    YT = await preloadYouTubeApi();
  } catch {
    if (token !== ytSession) return false;
    snapshot.youtube = { ...snapshot.youtube, loading: false };
    snapshot.error = 'YouTube could not load. Check your connection and try again.';
    notify();
    return false;
  }
  if (token !== ytSession || !snapshot.youtube.active || !YT) return false;
  destroyYouTubePlayer();
  const host = mountYouTubeHost();
  if (!host) {
    snapshot.youtube = { ...snapshot.youtube, loading: false };
    snapshot.error = 'The YouTube player could not open in this browser.';
    notify();
    return false;
  }
  const playerVars = {
    autoplay: 0,
    controls: 1,
    playsinline: 1,
    rel: 0,
    fs: 1,
    enablejsapi: 1,
    origin: window.location.origin
  };
  if (parsed.kind === 'playlist') {
    playerVars.list = parsed.listId;
    playerVars.listType = 'playlist';
  }
  const options = {
    width: '100%',
    height: '100%',
    host: YOUTUBE_EMBED_HOST,
    playerVars,
    events: {
      onReady: () => handleYouTubeReady(token),
      onStateChange: () => handleYouTubeState(token),
      onError: (event) => handleYouTubeError(token, event)
    }
  };
  if (parsed.kind === 'video') options.videoId = parsed.videoId;
  try {
    ytPlayer = new YT.Player(host, options);
  } catch {
    snapshot.youtube = { ...snapshot.youtube, loading: false };
    snapshot.error = 'The YouTube player could not start. Try again.';
    notify();
    return false;
  }
  stopYouTubeWatchdog();
  ytWatchdog = window.setTimeout(() => {
    ytWatchdog = 0;
    if (token !== ytSession || snapshot.youtube.ready || !snapshot.youtube.active) return;
    snapshot.youtube = { ...snapshot.youtube, loading: false };
    snapshot.error = 'YouTube is taking too long to open. Check your connection, then press play or try again.';
    notify();
  }, 12000);
  startYouTubeTicker(token);
  syncYouTubeOverlay();
  return true;
}

export function musicExitYouTube() {
  resetYouTubeInternal();
  snapshot.error = '';
  snapshot.redirectUriNote = '';
  notify();
}

/** Resumes music without toggling it off. Starts the last YouTube link or the demo mix when nothing is active. */
export async function musicPlay() {
  snapshot.error = '';
  if (snapshot.youtube.active) {
    if (!ytPlayer) {
      const url = snapshot.youtube.url;
      if (!url) return false;
      return musicStartYouTube(url);
    }
    const state = ytPlayerState();
    if (state === 1 || state === 3) return true;
    ytErrorSkips = 0;
    try { ytPlayer.playVideo(); } catch { return false; }
    if (snapshot.playback?.source === 'youtube' && !snapshot.playback.isPlaying) {
      snapshot.playback = { ...snapshot.playback, isPlaying: true, receivedAt: Date.now() };
    }
    notify();
    return true;
  }
  if (snapshot.demo) {
    if (!snapshot.playback) return musicStartDemo();
    if (snapshot.playback.isPlaying) return true;
    await musicToggle();
    return true;
  }
  if (snapshot.connected) {
    if (snapshot.playback?.isPlaying) return true;
    await musicToggle();
    return true;
  }
  const url = lastYouTubeUrl();
  if (url) return musicStartYouTube(url);
  return false;
}

/** Pauses the current music. Returns false when nothing is playing. */
export async function musicPause() {
  if (snapshot.youtube.active) {
    if (!ytPlayer) return false;
    const state = ytPlayerState();
    const playing = state === 1 || state === 3 || !!snapshot.playback?.isPlaying;
    if (!playing) return false;
    try { ytPlayer.pauseVideo(); } catch { return false; }
    if (snapshot.playback?.source === 'youtube') {
      snapshot.playback = { ...snapshot.playback, isPlaying: false, progressMs: ytCurrentMs(), receivedAt: Date.now() };
      notify();
    }
    return true;
  }
  if (snapshot.demo || snapshot.connected) {
    if (!snapshot.playback?.isPlaying) return false;
    await musicToggle();
    return true;
  }
  return false;
}

/** Stops music: ends YouTube or the demo mix, or pauses Spotify. */
export function musicStop() {
  if (snapshot.youtube.active) { musicExitYouTube(); return true; }
  if (snapshot.demo) { musicExitDemo(); return true; }
  if (snapshot.connected && snapshot.playback?.isPlaying) { musicPause().catch(() => {}); return true; }
  return false;
}

/* ---------- public actions ---------- */

export function musicClearError() {
  snapshot.error = '';
  snapshot.redirectUriNote = '';
  notify();
}

export function musicDisconnect() {
  resetYouTubeInternal();
  stopDemoTimer();
  stopPolling();
  teardownSdk();
  auth = null;
  refreshInFlight = null;
  removeAuth();
  snapshot.connected = false;
  snapshot.connecting = false;
  snapshot.demo = false;
  snapshot.profile = null;
  snapshot.playback = null;
  snapshot.library = emptyLibrary();
  snapshot.devices = [];
  snapshot.search = emptySearch();
  snapshot.sdk = emptySdk();
  snapshot.error = '';
  resetRedirectNote();
  notify();
}

export async function musicRefresh() {
  snapshot.error = '';
  if (snapshot.youtube.active) { notify(); return true; }
  if (snapshot.demo) { notify(); return false; }
  if (!snapshot.connected) {
    snapshot.error = 'Connect Spotify first.';
    notify();
    return false;
  }
  await loadLibrary();
  if (!snapshot.connected || snapshot.demo) return false;
  // A failed or stalled speaker retries here; the player is torn down first.
  if (snapshot.profile && snapshot.profile.product !== 'free' && !snapshot.sdk.ready && !snapshot.sdk.starting) {
    if (sdkPlayer) teardownPlayerOnly();
    startSdk();
  }
  return true;
}

export async function musicTransferDevice(deviceId) {
  snapshot.error = '';
  if (!snapshot.connected || snapshot.demo) return false;
  const id = String(deviceId || '');
  if (!id) return false;
  const device = snapshot.devices.find((d) => d.id === id);
  try {
    await api('/me/player', { method: 'PUT', body: { device_ids: [id], play: true } });
    snapshot.devices = snapshot.devices.map((d) => ({ ...d, active: d.id === id }));
    notify();
    scheduleRefresh(800);
    return true;
  } catch (err) {
    snapshot.error = friendlySpotifyError(err);
    notify();
    return false;
  }
}

export async function musicSearch(rawQuery) {
  const q = String(rawQuery ?? '').trim().slice(0, 120);
  if (snapshot.demo) return false;
  if (!snapshot.connected) {
    snapshot.error = 'Connect Spotify to search music.';
    notify();
    return false;
  }
  if (!q) {
    snapshot.search = emptySearch();
    notify();
    return false;
  }
  const seq = ++searchSeq;
  snapshot.search = { q, tracks: [], playlists: [], loading: true, done: false, error: '' };
  notify();
  try {
    // Spotify caps search limit at 10 (2026 rules). Eight per type is plenty here.
    const data = await api(`/search?q=${encodeURIComponent(q)}&type=track,playlist&limit=8`);
    if (seq !== searchSeq || !snapshot.connected) return false;
    const result = normalizeSearch(data);
    snapshot.search = { q, tracks: result.tracks, playlists: result.playlists, loading: false, done: true, error: '' };
    notify();
    return true;
  } catch (err) {
    if (seq === searchSeq && snapshot.connected) {
      snapshot.search = { q, tracks: [], playlists: [], loading: false, done: true, error: friendlySpotifyError(err) };
      notify();
    }
    return false;
  }
}

export function musicClearSearch() {
  searchSeq++;
  snapshot.search = emptySearch();
  notify();
}

function allKnownItems() {
  return [
    ...snapshot.library.playlists,
    ...snapshot.library.recent,
    ...snapshot.search.tracks,
    ...snapshot.search.playlists,
    demoPlaylist(),
    ...DEMO_TRACKS.map((_, i) => demoItemAt(i))
  ];
}

function findMusicItem(key) {
  return allKnownItems().find((item) => item && item.key === key) || null;
}

export async function musicPlayItem(key) {
  snapshot.error = '';
  if (snapshot.youtube.active) resetYouTubeInternal();
  if (snapshot.demo) {
    let index = -1;
    if (key === 'playlist:demo') index = 0;
    else {
      const m = /^demo:(.+)$/.exec(String(key || ''));
      if (m) index = DEMO_TRACKS.findIndex((t) => t.id === m[1]);
    }
    if (index < 0) {
      snapshot.error = 'That song is not in the demo mix.';
      notify();
      return false;
    }
    demoIndex = index;
    setDemoPlayback(demoItemAt(index), { isPlaying: true, progressMs: 0 });
    notify();
    return true;
  }
  if (!snapshot.connected) {
    snapshot.error = 'Connect Spotify or try the demo mix.';
    notify();
    return false;
  }
  const item = findMusicItem(key);
  if (!item) {
    snapshot.error = 'That item is not in the crate anymore. Refresh your Spotify picks and try again.';
    notify();
    return false;
  }
  if (item.kind !== 'track' && item.kind !== 'playlist') {
    snapshot.error = 'Only music can be played here.';
    notify();
    return false;
  }
  const body = item.kind === 'playlist' ? { context_uri: item.uri } : { uris: [item.uri] };
  const useSdk = !!(sdkPlayer && sdkDeviceId);
  let targetDevice = '';
  try {
    if (useSdk) {
      const currentDevice = snapshot.playback?.deviceId || '';
      if (currentDevice !== sdkDeviceId) {
        try {
          await api('/me/player', { method: 'PUT', body: { device_ids: [sdkDeviceId], play: false } });
        } catch { /* the play call below can still succeed on a fresh device */ }
      }
      targetDevice = sdkDeviceId;
    }
    await api(`/me/player/play${targetDevice ? `?device_id=${encodeURIComponent(targetDevice)}` : ''}`, { method: 'PUT', body });
    if (item.kind === 'track') {
      const prev = snapshot.playback;
      snapshot.playback = {
        isPlaying: true,
        progressMs: 0,
        receivedAt: Date.now(),
        durationMs: item.durationMs,
        track: item,
        deviceName: targetDevice ? SDK_NAME : (prev?.deviceName || 'Spotify'),
        deviceId: targetDevice || prev?.deviceId || '',
        volumePercent: prev?.volumePercent ?? (targetDevice ? volume : null),
        contextUri: '',
        source: targetDevice ? 'sdk' : 'remote'
      };
      notify();
    }
    scheduleRefresh(900);
    return true;
  } catch (err) {
    if (err?.status === 404 && useSdk && targetDevice) {
      try {
        await api('/me/player/play', { method: 'PUT', body });
        if (item.kind === 'track') {
          const prev = snapshot.playback;
          snapshot.playback = {
            isPlaying: true, progressMs: 0, receivedAt: Date.now(), durationMs: item.durationMs, track: item,
            deviceName: prev?.deviceName || 'Spotify', deviceId: prev?.deviceId || '',
            volumePercent: prev?.volumePercent ?? null, contextUri: '', source: 'remote'
          };
          notify();
        }
        scheduleRefresh(800);
        return true;
      } catch (secondErr) {
        snapshot.error = friendlySpotifyError(secondErr);
        notify();
        scheduleRefresh(250);
        return false;
      }
    }
    snapshot.error = friendlySpotifyError(err);
    notify();
    scheduleRefresh(250);
    return false;
  }
}

export async function musicToggle() {
  snapshot.error = '';
  if (snapshot.youtube.active) {
    const pb = snapshot.playback;
    if (!ytPlayer) {
      const url = snapshot.youtube.url;
      if (url) musicStartYouTube(url);
      else notify();
      return;
    }
    try {
      const state = ytPlayerState();
      if (state === 1 || state === 3 || pb?.isPlaying) ytPlayer.pauseVideo();
      else { ytErrorSkips = 0; ytPlayer.playVideo(); }
    } catch { /* the player can drop calls during state changes */ }
    if (pb && pb.source === 'youtube') {
      if (pb.isPlaying) snapshot.playback = { ...pb, isPlaying: false, progressMs: ytCurrentMs(), receivedAt: Date.now() };
      else snapshot.playback = { ...pb, isPlaying: true, receivedAt: Date.now() };
    }
    notify();
    return;
  }
  if (snapshot.demo) {
    const pb = snapshot.playback;
    if (!pb) { musicStartDemo(); return; }
    if (pb.isPlaying) {
      const at = musicPositionMs(pb);
      snapshot.playback = { ...pb, isPlaying: false, progressMs: at, receivedAt: Date.now() };
    } else {
      snapshot.playback = { ...pb, isPlaying: true, receivedAt: Date.now() };
    }
    notify();
    return;
  }
  if (!snapshot.connected) {
    snapshot.error = 'Connect Spotify or try the demo mix.';
    notify();
    return;
  }
  const pb = snapshot.playback;
  const sdkActive = !!(sdkPlayer && sdkDeviceId && pb && pb.deviceId === sdkDeviceId);
  try {
    if (pb?.isPlaying) {
      if (sdkActive) await sdkPlayer.pause();
      else await api('/me/player/pause', { method: 'PUT' });
      snapshot.playback = { ...pb, isPlaying: false, progressMs: musicPositionMs(pb), receivedAt: Date.now() };
      notify();
      scheduleRefresh();
    } else if (pb) {
      if (sdkActive) await sdkPlayer.resume();
      else await api('/me/player/play', { method: 'PUT' });
      snapshot.playback = { ...pb, isPlaying: true, receivedAt: Date.now() };
      notify();
      scheduleRefresh();
    } else {
      await api('/me/player/play', { method: 'PUT' });
      await refreshPlayback({ silent: true });
      notify();
    }
  } catch (err) {
    snapshot.error = friendlySpotifyError(err);
    notify();
    scheduleRefresh();
  }
}

function demoSkip(direction) {
  const count = DEMO_TRACKS.length;
  const pos = musicPositionMs();
  if (direction < 0 && pos > 3500) {
    setDemoPlayback(demoItemAt(demoIndex), { isPlaying: true, progressMs: 0 });
    notify();
    return;
  }
  demoIndex = (demoIndex + (direction > 0 ? 1 : count - 1) + count) % count;
  setDemoPlayback(demoItemAt(demoIndex), { isPlaying: true, progressMs: 0 });
  notify();
}

export async function musicSkip(direction = 1) {
  snapshot.error = '';
  const dir = Number(direction) < 0 ? -1 : 1;
  if (snapshot.youtube.active) {
    if (!ytPlayer) { notify(); return; }
    if (ytPlaylistIds().length > 1) {
      ytErrorSkips = 0;
      clearYouTubeErrorTimer();
      try {
        if (dir > 0) ytPlayer.nextVideo();
        else ytPlayer.previousVideo();
      } catch { /* the playlist may still be loading */ }
      return;
    }
    if (snapshot.youtube.kind === 'playlist') {
      snapshot.error = 'YouTube is still loading this playlist. Try again in a moment.';
    } else if (dir < 0 && ytCurrentMs() > 3500) {
      try { ytPlayer.seekTo(0, true); } catch { /* player not ready */ }
      if (snapshot.playback?.source === 'youtube') snapshot.playback = { ...snapshot.playback, progressMs: 0, receivedAt: Date.now() };
    } else {
      snapshot.error = 'This is one YouTube video. Paste a playlist link to skip songs.';
    }
    notify();
    return;
  }
  if (snapshot.demo) { demoSkip(dir); return; }
  if (!snapshot.connected) {
    snapshot.error = 'Connect Spotify or try the demo mix.';
    notify();
    return;
  }
  const pb = snapshot.playback;
  const sdkActive = !!(sdkPlayer && sdkDeviceId && pb && pb.deviceId === sdkDeviceId);
  try {
    if (sdkActive) {
      if (dir > 0) await sdkPlayer.nextTrack();
      else await sdkPlayer.previousTrack();
    } else {
      await api(dir > 0 ? '/me/player/next' : '/me/player/previous', { method: 'POST' });
    }
    if (pb) {
      snapshot.playback = { ...pb, isPlaying: true, progressMs: 0, receivedAt: Date.now() };
      notify();
    }
    // Confirm from Spotify shortly after, even when the SDK is driving, so a
    // missed player_state_changed event cannot leave the old title on screen.
    scheduleRefresh(sdkActive ? 1200 : 750);
  } catch (err) {
    snapshot.error = friendlySpotifyError(err);
    notify();
  }
}

export async function musicSeek(ms) {
  const pb = snapshot.playback;
  if (!pb) return;
  const dur = Math.max(0, Number(pb.durationMs) || 0);
  const raw = Number(ms) || 0;
  const target = Math.max(0, Math.min(dur > 0 ? dur : raw, raw));
  if (snapshot.youtube.active) {
    if (!ytPlayer) return;
    try { ytPlayer.seekTo(target / 1000, true); } catch { /* player not ready */ }
    snapshot.playback = { ...pb, progressMs: target, receivedAt: Date.now() };
    notify();
    return;
  }
  if (snapshot.demo) {
    snapshot.playback = { ...pb, progressMs: target, receivedAt: Date.now() };
    if (target >= dur && pb.isPlaying && dur > 0) tickMusic();
    else notify();
    return;
  }
  if (!snapshot.connected) return;
  const sdkActive = !!(sdkPlayer && sdkDeviceId && pb.deviceId === sdkDeviceId);
  snapshot.playback = { ...pb, progressMs: target, receivedAt: Date.now() };
  notify();
  try {
    if (sdkActive) await sdkPlayer.seek(Math.round(target));
    else {
      await api(`/me/player/seek?position_ms=${Math.round(target)}`, { method: 'PUT' });
      scheduleRefresh(650);
    }
  } catch (err) {
    snapshot.error = friendlySpotifyError(err);
    notify();
    scheduleRefresh(250);
  }
}

export async function musicToggleMute() {
  const pb = snapshot.playback;
  const cur = Math.max(0, Math.min(100, Math.round(Number(pb?.volumePercent ?? volume) || 0)));
  if (cur > 0) {
    lastVolume = cur;
    await musicSetVolume(0);
  } else {
    await musicSetVolume(lastVolume || 72);
  }
}

export async function musicSetVolume(value) {
  const pct = Math.max(0, Math.min(100, Math.round(Number(value) || 0)));
  if (pct > 0) lastVolume = pct;
  volume = pct;
  if (snapshot.youtube.active) {
    if (ytPlayer) {
      try {
        ytPlayer.setVolume(pct);
        ytPlayer.unMute?.();
      } catch { /* player not ready */ }
    }
    if (snapshot.playback) { snapshot.playback = { ...snapshot.playback, volumePercent: pct }; notify(); }
    return;
  }
  if (snapshot.demo) {
    demoVolume = pct;
    if (snapshot.playback) { snapshot.playback = { ...snapshot.playback, volumePercent: pct }; notify(); }
    return;
  }
  if (!snapshot.connected) return;
  const pb = snapshot.playback;
  if (pb) snapshot.playback = { ...pb, volumePercent: pct };
  notify();
  const sdkReady = !!(sdkPlayer && sdkDeviceId);
  if (sdkReady && (!pb || pb.deviceId === sdkDeviceId)) {
    try { await sdkPlayer.setVolume(pct / 100); } catch { /* SDK still holds the old level */ }
    return;
  }
  if (!pb) return;
  try {
    await api(`/me/player/volume?volume_percent=${pct}`, { method: 'PUT' });
    scheduleRefresh(550);
  } catch (err) {
    snapshot.error = friendlySpotifyError(err);
    notify();
    scheduleRefresh(300);
  }
}
