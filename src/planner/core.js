// Meadow Planner — core data, helpers, seed content and progression rules.

export const APP_NAME = 'Meadow';
export const STORAGE_KEY = 'meadow_planner_v1';
export const SCHEMA_VERSION = 1;

/* ============================================================
   ICONS
   ============================================================ */
const ICON_PATHS = {
  logo: '<path d="M12 21V9.5"/><path d="M12 13.5c-4.2 0-6.7-2.5-6.7-6.7 4.2 0 6.7 2.5 6.7 6.7Z"/><path d="M12 16c4.2 0 6.7-2.5 6.7-6.7-4.2 0-6.7 2.5-6.7 6.7Z"/>',
  today: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M18.7 5.3l-1.6 1.6M6.9 17.1l-1.6 1.6"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M8 3v4M16 3v4M3 10h18"/>',
  todo: '<rect x="3.5" y="3.5" width="17" height="17" rx="4"/><path d="m8 12.2 2.7 2.7 5.4-5.7"/>',
  target: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r="1" fill="currentColor" stroke="none"/>',
  reset: '<path d="M20.5 12a8.5 8.5 0 1 1-2.5-6"/><path d="M20.5 4v5h-5"/>',
  habits: '<path d="M12 21c0-5 3.5-8 8-8 0 5-3.5 8-8 8Z"/><path d="M12 21c0-5-3.5-8-8-8 0 5 3.5 8 8 8Z"/><path d="M12 21V10"/><path d="M12 10c0-3.5 2-6 5-7 0 3.5-2 6-5 7ZM12 10c0-3.5-2-6-5-7 0 3.5 2 6 5 7Z"/>',
  gym: '<path d="M6.5 7v10M17.5 7v10M3.5 9.5v5M20.5 9.5v5M6.5 12h11"/>',
  study: '<path d="M12 6.5C10.3 5 8 4.5 4 5v13c4-.5 6.3 0 8 1.5 1.7-1.5 4-2 8-1.5V5c-4-.5-6.3 0-8 1.5Z"/><path d="M12 6.5v13"/>',
  journal: '<path d="M4.5 19.5 5.5 15 16 4.5a2.1 2.1 0 0 1 3 3L8.5 18l-4 1.5Z"/><path d="m14 6.5 3.5 3.5"/>',
  books: '<path d="M4.5 5.5A2.5 2.5 0 0 1 7 3h12.5v15.5H7a2.5 2.5 0 0 0 0 5h12.5"/><path d="M4.5 5.5v15.5"/>',
  money: '<path d="M3.5 7.5A2.5 2.5 0 0 1 6 5h12.5A2 2 0 0 1 20.5 7v1.5"/><rect x="3.5" y="7.5" width="17" height="12" rx="3"/><path d="M16 13.5h.01"/><path d="M3.5 10.5h17"/>',
  receipt: '<path d="M6 3.5h12v17l-2.2-1.4-2.2 1.4-2.2-1.3-2.2 1.4L6 20.5v-17Z"/><path d="M9 8h6M9 12h6M9 16h4"/>',
  chart: '<path d="M4 4v16h16"/><path d="M8 16v-5M12.5 16V8M17 16v-8"/>',
  wallet: '<path d="M4.5 7A2.5 2.5 0 0 1 7 4.5h10a2 2 0 0 1 2 2V8"/><rect x="3.5" y="8" width="17" height="11.5" rx="3"/><path d="M15.5 13.75h2"/><circle cx="14.2" cy="13.75" r=".8" fill="currentColor" stroke="none"/>',
  notes: '<path d="M5 4.5h14a1.5 1.5 0 0 1 1.5 1.5v9.5L15 21H5a1.5 1.5 0 0 1-1.5-1.5V6A1.5 1.5 0 0 1 5 4.5Z"/><path d="M15 21v-4.5a1 1 0 0 1 1-1h4.5"/><path d="M8 9.5h7M8 13h4.5"/>',
  settings: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2.2"/><circle cx="9" cy="17" r="2.2"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  upload: '<path d="M12 16V4.5M7.5 8.5 12 4l4.5 4.5"/><path d="M4 15.5v2.5A2.5 2.5 0 0 0 6.5 20.5h11a2.5 2.5 0 0 0 2.5-2.5v-2.5"/>',
  download: '<path d="M12 4.5V16M7.5 11.5 12 16l4.5-4.5"/><path d="M4 15.5v2.5A2.5 2.5 0 0 0 6.5 20.5h11a2.5 2.5 0 0 0 2.5-2.5v-2.5"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
  chevronLeft: '<path d="m14.5 6-6 6 6 6"/>',
  chevronRight: '<path d="m9.5 6 6 6-6 6"/>',
  chevronDown: '<path d="m6 9.5 6 6 6-6"/>',
  arrowRight: '<path d="M5 12h14M13.5 6.5 19 12l-5.5 5.5"/>',
  arrowUpRight: '<path d="M7 17 17 7M8.5 7H17v8.5"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  missed: '<circle cx="12" cy="12" r="8.5"/><path d="m6.2 17.8 11.6-11.6"/>',
  trash: '<path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l.8 12.5h9.4L17.5 7M10 11v5M14 11v5"/>',
  edit: '<path d="M4 20h4l10.5-10.5a2.1 2.1 0 0 0-3-3L5 17v3Z"/><path d="m14 8 3 3"/>',
  pin: '<path d="M9.5 3.5h5l-.8 5.2 3.3 3.3H7l3.3-3.3-.8-5.2Z"/><path d="M12 12v8.5"/>',
  flame: '<path d="M12 21c-3.8 0-6.5-2.6-6.5-6.3 0-2.8 1.7-4.7 3.2-6.4.6 1.2 1.2 1.8 2 2.2.1-3.1 1.6-5.8 4.6-7.5.2 2.7 1.2 4.3 2.4 5.9.9 1.2 1.3 2.8 1.3 4.6C18.9 18.2 16 21 12 21Z"/>',
  droplet: '<path d="M12 3.5c3.5 4 6 7 6 10.5a6 6 0 0 1-12 0c0-3.5 2.5-6.5 6-10.5Z"/>',
  moon: '<path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5Z"/>',
  phoneOff: '<rect x="7" y="2.8" width="10" height="18.4" rx="2.5"/><path d="M11 18.2h2M3.5 3.5l17 17"/>',
  stretch: '<circle cx="12" cy="4.8" r="2"/><path d="M12 7.5v6M12 9.5 6.5 13M12 9.5l5.5 3.5M12 13.5 8.5 20M12 13.5l3.5 6.5"/>',
  walk: '<circle cx="13" cy="4.5" r="2"/><path d="m9.5 21 2-6-2.7-3.6L10 6.5l3.5 1.8 2 3.2 2.8 1.3M11.5 15l3 2 1.2 4"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  play: '<path d="M8 5.5v13l10.5-6.5L8 5.5Z" fill="currentColor" stroke="none"/>',
  pause: '<rect x="7" y="5" width="3.5" height="14" rx="1" fill="currentColor" stroke="none"/><rect x="13.5" y="5" width="3.5" height="14" rx="1" fill="currentColor" stroke="none"/>',
  trophy: '<path d="M7.5 4h9v5.5a4.5 4.5 0 0 1-9 0V4Z"/><path d="M7.5 6h-3a3 2.8 0 0 0 3 4M16.5 6h3a3 2.8 0 0 1-3 4M12 14v3.5M8.5 20.5h7M9.5 17.5h5l.7 3h-6.4l.7-3Z"/>',
  flower: '<circle cx="12" cy="12" r="2.2"/><path d="M12 9.8c-1.8-1.8-1.8-4.3 0-5.8 1.8 1.5 1.8 4 0 5.8ZM14.2 12c1.8-1.8 4.3-1.8 5.8 0-1.5 1.8-4 1.8-5.8 0ZM12 14.2c1.8 1.8 1.8 4.3 0 5.8-1.8-1.5-1.8-4 0-5.8ZM9.8 12c-1.8 1.8-4.3 1.8-5.8 0 1.5-1.8 4-1.8 5.8 0Z"/>',
  leaf: '<path d="M20 4.5C11 4.5 5 8.5 5 15c0 2 .7 3.5 1.5 4.5C9 16 12.5 13.5 16.5 12.5 13 14.5 9.5 17.5 8 20c5.5 1.5 12-2.5 12-15.5Z"/>',
  heart: '<path d="M12 20.5s-7.5-4.4-7.5-10A4.3 4.3 0 0 1 12 7.7a4.3 4.3 0 0 1 7.5 2.8c0 5.6-7.5 10-7.5 10Z"/>',
  star: '<path d="m12 3.5 2.6 5.4 5.9.8-4.3 4.2 1 5.9-5.2-2.8-5.2 2.8 1-5.9L3.5 9.7l5.9-.8L12 3.5Z"/>',
  camera: '<path d="M4 8.5A2.5 2.5 0 0 1 6.5 6H8l1.2-2h5.6L16 6h1.5A2.5 2.5 0 0 1 20 8.5v9A2.5 2.5 0 0 1 17.5 20h-11A2.5 2.5 0 0 1 4 17.5v-9Z"/><circle cx="12" cy="13" r="3.4"/>',
  image: '<rect x="3.5" y="4.5" width="17" height="15" rx="3"/><circle cx="8.5" cy="9.5" r="1.5"/><path d="m4.5 17 4.7-4.7 3.5 3.5 2.6-2.6 4.2 4.2"/>',
  mail: '<rect x="3" y="5.5" width="18" height="13" rx="3"/><path d="m4 7.5 8 6 8-6"/>',
  cap: '<path d="m2.5 9.5 9.5-4.5 9.5 4.5L12 14 2.5 9.5Z"/><path d="M6.5 11.5v4.3c3.5 3 7.5 3 11 0v-4.3M21.5 9.5v5"/>',
  sparkle: '<path d="m12 3 1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3Z"/><path d="m18.5 15 .8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8.8-2.2Z"/>',
  wind: '<path d="M3.5 8.5h10a2.8 2.8 0 1 0-2.8-2.8M3.5 12.5h15a2.8 2.8 0 1 1-2.8 2.8M3.5 16.5h6"/>',
  lock: '<rect x="5" y="10.5" width="14" height="10" rx="3"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/>',
  feather: '<path d="M19.5 4.5c-5 0-9.5 3-11.5 7.5L4.5 20l8-3.5c4.5-2 7-6.5 7-12Z"/><path d="M4.5 20 15 9.5M10 14.5h5"/>',
  bookOpen: '<path d="M12 6.5C10.3 5 8 4.5 4 5v13c4-.5 6.3 0 8 1.5 1.7-1.5 4-2 8-1.5V5c-4-.5-6.3 0-8 1.5Z"/><path d="M12 6.5v13M7 9h2.5M7 12h2.5M14.5 9H17M14.5 12H17"/>',
  cards: '<rect x="7.5" y="5" width="13" height="15" rx="3"/><path d="M16.5 5V4a2 2 0 0 0-2-2h-8a3 3 0 0 0-3 3v11a2 2 0 0 0 2 2"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4.5 20.5c.8-3.8 3.7-6 7.5-6s6.7 2.2 7.5 6"/>',
  info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5M12 7.8h.01"/>',
  file: '<path d="M6 3.5h8l4 4v13H6v-17Z"/><path d="M14 3.5v4h4"/>',
  more: '<circle cx="5" cy="12" r="1.5" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.5" fill="currentColor" stroke="none"/><circle cx="19" cy="12" r="1.5" fill="currentColor" stroke="none"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  palette: '<path d="M12 3.5a8.5 8.5 0 1 0 0 17c1.3 0 2-.8 2-1.8 0-1.3-1-1.8-1-3 0-1.1.9-1.9 2.2-1.9h2.1a3.2 3.2 0 0 0 3.2-3.2c0-4-3.9-7.1-8.5-7.1Z"/><circle cx="7.8" cy="11.5" r="1" fill="currentColor" stroke="none"/><circle cx="10.3" cy="7.8" r="1" fill="currentColor" stroke="none"/><circle cx="14.5" cy="7.6" r="1" fill="currentColor" stroke="none"/>',
  timer: '<circle cx="12" cy="13" r="7.5"/><path d="M12 9.5V13l2.5 1.5M9.5 3h5"/>',
  bed: '<path d="M3.5 18.5v-12M3.5 13h17v5.5M20.5 13v-2.2a2.3 2.3 0 0 0-2.3-2.3h-6.7V13"/><circle cx="7.5" cy="10" r="1.6"/>',
  glass: '<path d="M6 4.5h12l-1.2 14.2a2 2 0 0 1-2 1.8H9.2a2 2 0 0 1-2-1.8L6 4.5Z"/><path d="M6.6 10.5h10.8"/>',
  sunrise: '<path d="M4 18.5h16M7 15a5 5 0 0 1 10 0M12 4v3.5M4.8 8.2l2 2M19.2 8.2l-2 2"/>',
  dumbbell: '<path d="M6.5 7v10M17.5 7v10M3.5 9.5v5M20.5 9.5v5M6.5 12h11"/>',
  restart: '<path d="M4 12a8 8 0 1 0 2.5-5.8"/><path d="M4 4.5v4.5h4.5"/>',
  expand: '<path d="M9 4.5H4.5V9M15 4.5h4.5V9M9 19.5H4.5V15M15 19.5h4.5V15"/>',
  shrink: '<path d="M4.5 9H9V4.5M19.5 9H15V4.5M4.5 15H9v4.5M19.5 15H15v4.5"/>',
  coffee: '<path d="M4.5 8.5h12v5.5a5 5 0 0 1-5 5h-2a5 5 0 0 1-5-5V8.5Z"/><path d="M16.5 10h1.2a2.6 2.6 0 0 1 0 5.2h-1.2M8 3.5v2M12 3.5v2"/>',
  mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M8.5 21h7"/>',
  send: '<path d="M4 12 20 4.5 13.5 20l-2-6-7.5-2Z"/><path d="m11.5 14 3.5-3.5"/>',
  volume: '<path d="M4.5 9.5h3l4-3.5v12l-4-3.5h-3v-5Z"/><path d="M15 9.5a3.5 3.5 0 0 1 0 5M17.5 7a7 7 0 0 1 0 10"/>',
  volumeOff: '<path d="M4.5 9.5h3l4-3.5v12l-4-3.5h-3v-5Z"/><path d="m15.5 9.5 5 5M20.5 9.5l-5 5"/>',
  undo: '<path d="M4 9.5h9a5.5 5.5 0 0 1 0 11H8"/><path d="M7.5 5.5 4 9.5l3.5 4"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/>',
  globe: '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.4 2.4 3.7 5.2 3.7 8.5s-1.3 6.1-3.7 8.5c-2.4-2.4-3.7-5.2-3.7-8.5s1.3-6.1 3.7-8.5Z"/>',
  link: '<path d="M10.2 13.8a4.2 4.2 0 0 0 5.9 0l2.4-2.4a4.2 4.2 0 0 0-5.9-5.9l-1.1 1.1"/><path d="M13.8 10.2a4.2 4.2 0 0 0-5.9 0l-2.4 2.4a4.2 4.2 0 0 0 5.9 5.9l1.1-1.1"/>',
  music: '<path d="M9 18V5.5l10-2v12.5"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="16.5" cy="16" r="2.5"/>',
  headphones: '<path d="M4 14v-2a8 8 0 0 1 16 0v2"/><rect x="3" y="13" width="4.5" height="7" rx="2"/><rect x="16.5" y="13" width="4.5" height="7" rx="2"/>',
  skipBack: '<path d="M19 5.5v13L8.5 12 19 5.5Z" fill="currentColor" stroke="none"/><path d="M5 5.5v13"/>',
  skipForward: '<path d="M5 5.5v13L15.5 12 5 5.5Z" fill="currentColor" stroke="none"/><path d="M19 5.5v13"/>',
  disc: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="2.8"/><circle cx="12" cy="12" r=".7" fill="currentColor" stroke="none"/>',
  speaker: '<rect x="5" y="2.8" width="14" height="18.4" rx="3"/><circle cx="12" cy="14.5" r="3.5"/><circle cx="12" cy="7" r="1.2" fill="currentColor" stroke="none"/>'
};

export function icon(name, cls = '') {
  const path = ICON_PATHS[name] || ICON_PATHS.sparkle;
  return `<svg class="icon ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${path}</svg>`;
}

/* ============================================================
   THEME + META
   ============================================================ */
export const THEMES = [
  { id: 'cream', name: 'Cream', hex: '#f5eee4', accent: '#b6603b', hint: 'Linen & terracotta' },
  { id: 'sage', name: 'Sage', hex: '#e8ecdf', accent: '#5f7658', hint: 'Garden herbs' },
  { id: 'plum', name: 'Plum', hex: '#efe3ea', accent: '#8a5a7c', hint: 'Soft evening' },
  { id: 'mocha', name: 'Mocha', hex: '#e9dccf', accent: '#8a5d42', hint: 'Slow mornings' },
  { id: 'midnight', name: 'Midnight', hex: '#211e29', accent: '#d99b7c', hint: 'Quiet night' }
];

export const ACCENT_PRESETS = ['#b6603b', '#c0883f', '#71875f', '#5f8a86', '#6d82a6', '#936f9e', '#bd6c7c', '#4d4640'];

// Living art for the Today hero. Each scene is drawn in the browser and reacts to pointer and clicks.
export const HERO_ART_OPTIONS = [
  { id: 'meadow', name: 'Living meadow', icon: 'flower', hint: 'A hill that sways with your pointer. Flowers open as your day fills up.', alt: 'An animated sunlit meadow with swaying grass and flowers that open as your day fills up', tip: 'Sway · tap for petals' },
  { id: 'aurora', name: 'Aurora sky', icon: 'sparkle', hint: 'Slow northern lights. Move your pointer to bend them, tap the sky to wish on a star.', alt: 'Animated northern lights over a mountain ridge with twinkling stars', tip: 'Bend · tap for a wish' },
  { id: 'constellation', name: 'Star map', icon: 'star', hint: 'A night sky that links today’s stars as you get things done. Tap a star to light it.', alt: 'A star map that draws a sprout constellation linked to today’s progress', tip: 'Tap a star to light it' },
  { id: 'orbit', name: 'Daily orbit', icon: 'today', hint: 'Your day as a tiny solar system. Focus, habits and movement circle the sun. Tap to spin it.', alt: 'An animated solar system where orbiting planets show today’s focus, movement, habits and more', tip: 'Move to tilt · tap to spin' }
];
export const HERO_ART_IDS = HERO_ART_OPTIONS.map((o) => o.id);

// Widgets shown below the hero on Today. The greeting and hero stay; everything
// else can be hidden and brought back from Today or Settings.
export const TODAY_WIDGETS = [
  { id: 'big3', name: 'Today’s Big 3', icon: 'star', hint: 'Three things that matter most today.' },
  { id: 'score', name: 'Productivity score', icon: 'sparkle', hint: 'Dial, tier, next best move and week strip.' },
  { id: 'schedule', name: 'Day plan', icon: 'clock', hint: 'Your whole day, minute by minute, with smart breaks.' },
  { id: 'rituals', name: 'Daily rituals', icon: 'habits', hint: 'Habits and wellness check-ins to tick off.' },
  { id: 'garden', name: 'Your garden', icon: 'flower', hint: 'Level, XP bar, streak and trophies link.' },
  { id: 'gym', name: 'Gym snapshot', icon: 'gym', hint: 'Workouts this week and a quick log button.' },
  { id: 'study', name: 'Focus snapshot', icon: 'timer', hint: 'Study minutes this week and focus room.' },
  { id: 'todos', name: 'Next small steps', icon: 'todo', hint: 'Open to-dos at a glance.' },
  { id: 'mood', name: 'Mood check-in', icon: 'heart', hint: 'A quick “How are you arriving?” row.' }
];
export const TODAY_WIDGET_IDS = TODAY_WIDGETS.map((w) => w.id);

// Widgets shown on each page. The page header and quick actions stay; every
// listed block can be hidden and brought back from that page or Settings.
export const VIEW_WIDGETS = {
  today: TODAY_WIDGETS,
  insights: [
    { id: 'hero', name: 'Week at a glance', icon: 'sparkle', hint: 'Headline, balance and week summary.' },
    { id: 'stats', name: 'Stat tiles', icon: 'chart', hint: 'The key numbers for your week.' },
    { id: 'heat', name: 'Ritual heatmap', icon: 'habits', hint: 'Twelve weeks of showing up.' },
    { id: 'notes', name: 'What your week is saying', icon: 'sparkle', hint: 'Gentle observations and mood check-ins.' },
    { id: 'trend', name: 'Focus & movement', icon: 'timer', hint: 'Eight-week focus and workout bars.' },
    { id: 'life', name: 'The wider picture', icon: 'wallet', hint: 'Spending and reading progress.' }
  ],
  calendar: [
    { id: 'fortnight', name: 'Fortnight glance', icon: 'calendar', hint: 'Two-week strip above the calendar.' },
    { id: 'month', name: 'Calendar grid', icon: 'calendar', hint: 'Month or week grid with events.' },
    { id: 'day', name: 'Selected day panel', icon: 'journal', hint: 'Details and quick add for the chosen day.' }
  ],
  todos: [
    { id: 'horizon', name: 'Week horizon', icon: 'calendar', hint: 'Open to-dos across the next seven days.' },
    { id: 'list', name: 'To-do list', icon: 'todo', hint: 'Filters and your open, dated and finished to-dos.' },
    { id: 'momentum', name: 'Today’s momentum', icon: 'sparkle', hint: 'Done today, open, overdue and finished counts.' },
    { id: 'focus', name: 'If you do one thing', icon: 'target', hint: 'The next small step worth doing.' },
    { id: 'quote', name: 'Gentle reminder', icon: 'feather', hint: 'A small quote for the list.' }
  ],
  goals: [
    { id: 'summary', name: 'Goal summary', icon: 'target', hint: 'Average progress, season quote and counts.' },
    { id: 'active', name: 'Goals in progress', icon: 'target', hint: 'Your active goal cards.' },
    { id: 'completed', name: 'Completed goals', icon: 'trophy', hint: 'Finished goals on the shelf.' }
  ],
  habits: [
    { id: 'streak', name: 'Soft streaks', icon: 'flame', hint: 'Streak orbit and saved days off.' },
    { id: 'rituals', name: 'Your rituals', icon: 'habits', hint: 'Weekly habit grid.' },
    { id: 'water', name: 'Water', icon: 'droplet', hint: 'Glasses of water today.' },
    { id: 'sleep', name: 'Last night’s sleep', icon: 'moon', hint: 'Rest hours and target slider.' },
    { id: 'breathe', name: '60-second reset', icon: 'wind', hint: 'Breathing pause.' }
  ],
  gym: [
    { id: 'hero', name: 'This week’s movement', icon: 'gym', hint: 'Weekly goal ring and day dots.' },
    { id: 'stats', name: 'Week stats', icon: 'chart', hint: 'Volume, time moved and personal-best count.' },
    { id: 'mosaic', name: 'Movement mosaic', icon: 'flame', hint: 'Twelve weeks of active days.' },
    { id: 'chart', name: 'Training volume', icon: 'chart', hint: 'Eight-week volume bars.' },
    { id: 'prs', name: 'Personal bests', icon: 'trophy', hint: 'Your strength shelf.' },
    { id: 'log', name: 'Workout log', icon: 'dumbbell', hint: 'All logged workouts and import.' }
  ],
  study: [
    { id: 'timer', name: 'Focus room', icon: 'timer', hint: 'Timer, modes, sound and linked task.' },
    { id: 'rhythm', name: 'Study rhythm', icon: 'chart', hint: 'Weekly minutes, goal and recent sessions.' },
    { id: 'decks', name: 'Flashcards', icon: 'cards', hint: 'Your decks and review cards.' }
  ],
  journal: [
    { id: 'sky', name: 'Mood sky', icon: 'heart', hint: 'The changing sky for today’s mood.' },
    { id: 'editor', name: 'Today’s page', icon: 'feather', hint: 'Mood, prompt, energy and gratitude.' },
    { id: 'trend', name: 'Mood lately', icon: 'chart', hint: 'Two gentle weeks of moods.' },
    { id: 'history', name: 'Earlier pages', icon: 'journal', hint: 'Past journal entries.' }
  ],
  books: [
    { id: 'stats', name: 'Reading stats', icon: 'chart', hint: 'Books finished, pages read and reading days.' },
    { id: 'shelf', name: 'Bookshelf', icon: 'books', hint: 'Currently reading, up next and finished.' },
    { id: 'detail', name: 'Book details', icon: 'bookOpen', hint: 'The selected book, progress and log pages.' }
  ],
  music: [
    { id: 'room', name: 'Listening room', icon: 'music', hint: 'The Meadow Hi-Fi cabinet, turntable and record crate.' }
  ],
  money: [
    { id: 'budget', name: 'Left to spend', icon: 'wallet', hint: 'Monthly budget, spending and daily pace.' },
    { id: 'bills', name: 'Bills & subscriptions', icon: 'receipt', hint: 'Monthly bills and paid ticks.' },
    { id: 'forecast', name: 'Spending forecast', icon: 'chart', hint: 'Projected month and comparison.' },
    { id: 'spending', name: 'Spending list', icon: 'money', hint: 'Expenses logged this month.' },
    { id: 'bloom', name: 'Spending bloom', icon: 'flower', hint: 'Category flower and totals.' }
  ],
  notes: [
    { id: 'toolbar', name: 'Note filters', icon: 'search', hint: 'All, reading and pinned filters with counts.' },
    { id: 'board', name: 'Notes board', icon: 'notes', hint: 'Reading notes, other notes and the pinboard.' }
  ],
  web: [
    { id: 'hero', name: 'Web intro', icon: 'globe', hint: 'Page story and site counts.' },
    { id: 'launchpad', name: 'Pinned launchpad', icon: 'pin', hint: 'One-click tiles for pinned sites.' },
    { id: 'library', name: 'Site library', icon: 'link', hint: 'Search, category chips and all saved sites.' }
  ],
  settings: [
    { id: 'profile', name: 'About you', icon: 'user', hint: 'Your name for the greeting.' },
    { id: 'rhythms', name: 'Your rhythms', icon: 'target', hint: 'Weekly goals, budget, currency and units.' },
    { id: 'appearance', name: 'Appearance', icon: 'palette', hint: 'Themes, accent colour and background photo.' },
    { id: 'illustration', name: 'Today illustration', icon: 'image', hint: 'Pick the living art for Today.' },
    { id: 'widgets', name: 'Page widgets', icon: 'settings', hint: 'Choose widgets for every tab.' },
    { id: 'ai', name: 'Jarvis AI', icon: 'sparkle', hint: 'AI service, key and planner summary.' },
    { id: 'install', name: 'Install Meadow', icon: 'download', hint: 'Install the app for offline use.' },
    { id: 'sync', name: 'Sync across devices', icon: 'restart', hint: 'Keep devices on the same planner.' },
    { id: 'data', name: 'Your data & help', icon: 'lock', hint: 'Backups, imports, fresh start and help.' }
  ]
};
export const VIEW_WIDGET_IDS = Object.fromEntries(Object.entries(VIEW_WIDGETS).map(([view, list]) => [view, list.map((w) => w.id)]));

export const CATEGORY_META = {
  study: { label: 'Study', color: '#6c86a3', icon: 'study' },
  gym: { label: 'Gym', color: '#71875f', icon: 'gym' },
  class: { label: 'Class', color: '#8c76a3', icon: 'cap' },
  personal: { label: 'Personal', color: '#b96f52', icon: 'heart' },
  health: { label: 'Health', color: '#5d9284', icon: 'leaf' },
  admin: { label: 'Admin', color: '#8c8177', icon: 'mail' }
};

export const TASK_CATEGORIES = {
  study: { label: 'Study', color: '#6c86a3', icon: 'study' },
  gym: { label: 'Gym', color: '#71875f', icon: 'gym' },
  health: { label: 'Health', color: '#5d9284', icon: 'leaf' },
  personal: { label: 'Personal', color: '#b96f52', icon: 'heart' },
  admin: { label: 'Admin', color: '#8c8177', icon: 'mail' }
};

export const TASK_RECURRENCE = {
  daily: 'Every day',
  weekdays: 'Every weekday (Mon–Fri)',
  weekly: 'Every week',
  monthly: 'Every month',
  yearly: 'Every year'
};

export const PRIORITY_META = {
  high: { label: 'High', rank: 0 },
  medium: { label: 'Medium', rank: 1 },
  low: { label: 'Low', rank: 2 }
};

export const GOAL_AREAS = {
  study: { label: 'Study', color: '#6c86a3', icon: 'study' },
  gym: { label: 'Gym', color: '#71875f', icon: 'gym' },
  books: { label: 'Reading', color: '#b96f52', icon: 'books' },
  money: { label: 'Money', color: '#c1914c', icon: 'money' },
  wellness: { label: 'Wellness', color: '#5d9284', icon: 'heart' },
  personal: { label: 'Personal', color: '#8c76a3', icon: 'star' }
};

export const EXPENSE_CATEGORIES = {
  groceries: { label: 'Groceries', color: '#71875f', icon: 'leaf' },
  eating: { label: 'Eating out', color: '#c0883f', icon: 'coffee' },
  transport: { label: 'Transport', color: '#6c86a3', icon: 'walk' },
  home: { label: 'Home', color: '#8c76a3', icon: 'bed' },
  wellness: { label: 'Wellness', color: '#5d9284', icon: 'heart' },
  fun: { label: 'Fun', color: '#b96f52', icon: 'sparkle' },
  bills: { label: 'Bills', color: '#8c8177', icon: 'file' },
  other: { label: 'Other', color: '#9a8d82', icon: 'more' }
};

export const BOOK_COLORS = ['#7c8f6d', '#b56f51', '#6f87a0', '#927a9e', '#c0924d', '#5f9288', '#a76f7b', '#5b5952'];
export const NOTE_COLORS = ['#f6ead6', '#e9efe0', '#f3e5e6', '#e6ecf3', '#efe7f2', '#f4efe7'];
export const DECK_COLORS = ['#6c86a3', '#71875f', '#b96f52', '#8c76a3', '#c1914c', '#5d9284'];
export const HABIT_COLORS = ['#71875f', '#c1914c', '#6c86a3', '#8c76a3', '#b96f52', '#5d9284', '#bd6c7c'];

export const WEB_CATEGORIES = {
  school: { label: 'School', color: '#b6603b', icon: 'cap' },
  study: { label: 'Study', color: '#5d8a6b', icon: 'bookOpen' },
  tools: { label: 'Tools', color: '#5f7fa0', icon: 'globe' },
  fun: { label: 'Fun', color: '#b47a3f', icon: 'sparkle' },
  other: { label: 'Other', color: '#8a7a6a', icon: 'link' }
};
export const WEB_COLORS = ['#b6603b', '#5d8a6b', '#5f7fa0', '#8a6fa0', '#c1914c', '#b9646f', '#4f8a86', '#6b7280'];
export const WEB_PRESETS = {
  schoology: { name: 'Schoology', url: 'https://www.schoology.com/', category: 'school', note: 'Classes, assignments and grades', color: '#b6603b', pinned: true }
};

/** Clean a typed address into a safe http(s) link. Returns null for anything else
 *  (javascript:, data:, mailto:, bare words or broken addresses). */
export function normalizeWebUrl(raw) {
  let s = String(raw ?? '').trim();
  if (!s || s.length > 600) return null;
  if (/\s/.test(s)) return null;
  if (s.startsWith('//')) s = `https:${s}`;
  else if (!/^[a-z][a-z0-9+.-]*:/i.test(s) || /^[^/:]+:\d+(?:[/?#]|$)/.test(s)) s = `https://${s}`;
  // Check the typed host before URL() rewrites shorthand IPs such as "2.5" or "127.1".
  const rawAuth = s.replace(/^[a-z][a-z0-9+.-]*:\/\//i, '').split(/[/?#]/)[0];
  const rawHost = rawAuth.startsWith('[') ? rawAuth.replace(/^\[[^\]]*\].*$/, '') : rawAuth.replace(/:\d+$/, '');
  const rawLabels = rawHost.replace(/\.$/, '').split('.');
  if (rawLabels.every((part) => /^(?:\d+|0x[0-9a-f]+)$/i.test(part))) {
    const strictIpv4 = rawLabels.length === 4 && rawLabels.every((part) => /^\d{1,3}$/.test(part) && Number(part) <= 255);
    if (!strictIpv4) return null;
  }
  let u;
  try { u = new URL(s); } catch { return null; }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
  if (u.username || u.password) return null;
  const host = u.hostname.toLowerCase();
  const bare = host.replace(/\.$/, '');
  const label = '[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?';
  const named = new RegExp(`^(?:${label}\\.)+(?:[a-z]{2,24}|xn--[a-z0-9-]{2,}[a-z0-9])$`).test(bare);
  const ipv4 = /^(?:\d{1,3}\.){3}\d{1,3}$/.test(bare);
  const ipv6 = /^\[[0-9a-f:]+\]$/i.test(host);
  if (!(bare === 'localhost' || named || ipv4 || ipv6)) return null;
  return u.href;
}

/** The tidy host shown on a card, e.g. "schoology.com". */
export function webHost(url) {
  try { return new URL(String(url)).hostname.replace(/^www\./i, ''); } catch { return ''; }
}

/** A short name made from the address, for when no name was typed. */
export function defaultWebName(url) {
  const host = webHost(url);
  const base = host.split('.')[0] || host;
  if (!base) return 'Website';
  return base.replace(/[-_]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()).slice(0, 60);
}

/** One or two initials for the coloured tile on each site card. */
export function webMonogram(name) {
  const words = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (!words.length) return '?';
  const first = words[0].charAt(0);
  const second = words.length > 1 ? words[1].charAt(0) : words[0].charAt(1);
  return `${first}${second || ''}`.toUpperCase();
}

/** Pick a category from a site name or address. Used when adding by voice or shortcut. */
export function guessWebCategory(name = '', url = '') {
  const hay = `${name} ${url}`.toLowerCase();
  if (/\b(schoology|powerschool|canvas|blackboard|classroom|grades?|assignments?|homework|school|studentvue|infinite campus)\b/.test(hay)) return 'school';
  if (/\b(khan|notion|quizlet|anki|quiz|study|notes?|drive|docs|essay|tutor|course|lecture|library|wolfram|chegg|coursera|edx)\b/.test(hay)) return 'study';
  if (/\b(desmos|calculator|graph|translate|maps?|calendar|tool|convert|canva|figma|excel|sheets)\b/.test(hay)) return 'tools';
  if (/\b(youtube|netflix|spotify|music|games?|instagram|tiktok|twitch|reddit|fun|pinterest)\b/.test(hay)) return 'fun';
  return 'other';
}

/** Category key of a saved link, with "other" as the safe fallback. */
export function webCategoryOf(link) {
  return WEB_CATEGORIES[link?.category] ? link.category : 'other';
}

/** Pinned sites first, then by name. Shared by the Web page, search and Jarvis. */
export function sortWebLinks(list) {
  return [...(Array.isArray(list) ? list : [])].sort((a, b) => (Number(!!b?.pinned) - Number(!!a?.pinned)) || String(a?.name || '').localeCompare(String(b?.name || '')));
}

/** Everything a site card and the search box match against. */
export function webSearchText(link) {
  const cat = WEB_CATEGORIES[webCategoryOf(link)];
  return `${link?.name || ''} ${webHost(link?.url || '')} ${link?.url || ''} ${cat.label} ${link?.note || ''}`.toLowerCase();
}

/** Clean one saved link. Returns null if it has no id or no safe http(s) address.
 *  Runs on load/import (ensureShape) and again at render, so a bad row from
 *  sync can never become an unsafe href or style value. */
export function sanitizeWebLink(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const id = String(raw.id || '').slice(0, 80);
  const url = normalizeWebUrl(raw.url);
  if (!id || !url) return null;
  const out = {
    id,
    name: String(raw.name || '').trim().slice(0, 60) || defaultWebName(url),
    url,
    category: webCategoryOf(raw),
    note: String(raw.note || '').trim().slice(0, 120),
    color: /^#[0-9a-f]{6}$/i.test(String(raw.color || '')) ? String(raw.color) : WEB_COLORS[0],
    pinned: !!raw.pinned
  };
  if (raw.createdAt != null) out.createdAt = raw.createdAt;
  if (raw.updatedAt != null) out.updatedAt = raw.updatedAt;
  return out;
}
export function sanitizeWebLinks(list) {
  return Array.isArray(list) ? list.map(sanitizeWebLink).filter(Boolean) : [];
}
export const HABIT_ICONS = [
  { id: 'stretch', label: 'Stretch' }, { id: 'phoneOff', label: 'No phone' }, { id: 'study', label: 'Read' },
  { id: 'moon', label: 'Sleep' }, { id: 'walk', label: 'Walk' }, { id: 'droplet', label: 'Water' },
  { id: 'sunrise', label: 'Morning' }, { id: 'wind', label: 'Breathe' }, { id: 'heart', label: 'Wellness' },
  { id: 'gym', label: 'Move' }, { id: 'journal', label: 'Write' }, { id: 'leaf', label: 'Outside' }
];

export const WORKOUT_TYPES = ['Strength', 'Cardio', 'Mobility', 'Sports', 'Other'];
export const WORKOUT_DATALIST = ['Back Squat', 'Front Squat', 'Deadlift', 'Romanian Deadlift', 'Bench Press', 'Incline Dumbbell Press', 'Overhead Press', 'Barbell Row', 'Lat Pulldown', 'Seated Cable Row', 'Pull-Up', 'Walking Lunge', 'Leg Press', 'Leg Curl', 'Hip Thrust', 'Lateral Raise', 'Dumbbell Curl', 'Tricep Pushdown', 'Face Pull', 'Standing Calf Raise', 'Plank', 'Push-Up', 'Easy run', 'Intervals', 'Cycling', 'Swimming', 'Yoga flow', 'Hip mobility'];
export const STUDY_SUBJECTS = ['Biology', 'Chemistry', 'Math', 'Literature', 'Languages', 'History', 'Other'];

/* ============================================================
   DATE + FORMAT HELPERS
   ============================================================ */
export function pad2(n) { return String(n).padStart(2, '0'); }

export function dateKey(date = new Date()) {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

export function parseDateKey(key) {
  if (key instanceof Date) return new Date(key.getFullYear(), key.getMonth(), key.getDate(), 12);
  const [y, m, d] = String(key || '').slice(0, 10).split('-').map(Number);
  if (!y || !m || !d) return new Date();
  return new Date(y, m - 1, d, 12);
}

export function addDays(dateOrKey, days) {
  const d = parseDateKey(dateOrKey instanceof Date ? dateKey(dateOrKey) : dateOrKey);
  d.setDate(d.getDate() + days);
  return d;
}

export function todayKey() { return dateKey(new Date()); }

/** Next due date for a repeating to-do. Skips past dates so the next one is not already overdue. */
export function nextRecurringDue(dueKey, recurrence) {
  if (!TASK_RECURRENCE[recurrence]) return null;
  const base = parseDateKey(dueKey && /^\d{4}-\d{2}-\d{2}$/.test(dueKey) ? dueKey : todayKey());
  const advance = (d) => {
    const n = parseDateKey(dateKey(d));
    if (recurrence === 'daily') { n.setDate(n.getDate() + 1); return n; }
    if (recurrence === 'weekdays') { do { n.setDate(n.getDate() + 1); } while (n.getDay() === 0 || n.getDay() === 6); return n; }
    if (recurrence === 'weekly') { n.setDate(n.getDate() + 7); return n; }
    if (recurrence === 'monthly') {
      const day = d.getDate();
      n.setDate(1); n.setMonth(n.getMonth() + 1);
      const last = new Date(n.getFullYear(), n.getMonth() + 1, 0).getDate();
      n.setDate(Math.min(day, last));
      return n;
    }
    if (recurrence === 'yearly') {
      const month = d.getMonth(); const day = d.getDate();
      n.setDate(1); n.setMonth(month); n.setFullYear(n.getFullYear() + 1);
      const last = new Date(n.getFullYear(), month + 1, 0).getDate();
      n.setDate(Math.min(day, last));
      return n;
    }
    return null;
  };
  let next = advance(base);
  if (!next) return null;
  const floor = todayKey();
  let guard = 0;
  while (dateKey(next) < floor && guard++ < 1000) {
    next = advance(parseDateKey(dateKey(next)));
    if (!next) return null;
  }
  return dateKey(next);
}

/** To-dos set aside as missed that were due (or picked for the Big 3) on one day. */
export function missedOnDay(state, day) {
  return (state?.missedTasks || []).filter((t) => t && (t.due === day || t.top3Date === day));
}

export function startOfWeek(date = new Date()) {
  const d = parseDateKey(dateKey(date));
  const day = d.getDay(); // 0 Sun .. 6 Sat
  const diff = day === 0 ? -6 : 1 - day; // Monday start
  d.setDate(d.getDate() + diff);
  return d;
}

export function endOfWeek(date = new Date()) {
  return addDays(startOfWeek(date), 6);
}

export function weekKeys(date = new Date()) {
  const start = startOfWeek(date);
  return Array.from({ length: 7 }, (_, i) => dateKey(addDays(start, i)));
}

export function monthKey(date = new Date()) { return dateKey(date).slice(0, 7); }

export function daysInMonth(year, monthIndex) { return new Date(year, monthIndex + 1, 0).getDate(); }

export function diffDays(aKey, bKey) {
  const a = parseDateKey(aKey); const b = parseDateKey(bKey);
  return Math.round((a - b) / 86400000);
}

export function fmtDate(key, opts = { month: 'long', day: 'numeric' }) {
  try { return new Intl.DateTimeFormat('en-US', opts).format(parseDateKey(key)); } catch { return String(key); }
}

export function fmtLongDate(key) {
  return fmtDate(key, { weekday: 'long', month: 'long', day: 'numeric' });
}

export function fmtMonthYear(year, monthIndex) {
  return new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric' }).format(new Date(year, monthIndex, 1, 12));
}

export function relativeDay(key) {
  if (!key) return 'Someday';
  const today = todayKey();
  const d = diffDays(key, today);
  if (d === 0) return 'Today';
  if (d === 1) return 'Tomorrow';
  if (d === -1) return 'Yesterday';
  if (d > 1 && d < 7) return fmtDate(key, { weekday: 'long' });
  return fmtDate(key, { month: 'short', day: 'numeric' });
}

export function timeLabel(time) {
  if (!time) return '';
  const [h, m] = String(time).split(':').map(Number);
  if (Number.isNaN(h)) return String(time);
  const suffix = h >= 12 ? 'PM' : 'AM';
  const hh = h % 12 || 12;
  return `${hh}${m ? ':' + pad2(m) : ''} ${suffix}`;
}

export function timeRange(start, end) {
  if (!start) return 'All day';
  return end ? `${timeLabel(start)} – ${timeLabel(end)}` : timeLabel(start);
}

export function timeToMinutes(time) {
  const [h, m] = String(time || '0:0').split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

export function minutesToTime(mins) {
  const m = Math.max(0, Math.min(23 * 60 + 59, Math.round(mins)));
  return `${pad2(Math.floor(m / 60))}:${pad2(m % 60)}`;
}

export function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
}

export function uid(prefix = 'id') {
  try {
    if (globalThis.crypto?.randomUUID) return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
  } catch { /* fall through */ }
  return `${prefix}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

export function clamp(n, min, max) { return Math.max(min, Math.min(max, n)); }

export function round(n, places = 1) { const p = 10 ** places; return Math.round((Number(n) || 0) * p) / p; }

export function fmtNum(n, digits = 0) {
  return new Intl.NumberFormat('en-US', { maximumFractionDigits: digits, minimumFractionDigits: 0 }).format(Number(n) || 0);
}

export function fmtFileSize(bytes) {
  const n = Math.max(0, Number(bytes) || 0);
  if (n >= 1024 ** 3) return `${(n / (1024 ** 3)).toFixed(2)} GB`;
  if (n >= 1024 ** 2) return `${(n / (1024 ** 2)).toFixed(n >= 100 * 1024 * 1024 ? 0 : 1)} MB`;
  if (n >= 1024) return `${Math.round(n / 1024)} KB`;
  return `${Math.round(n)} B`;
}

export function currencySymbol(currency = 'USD') {
  try {
    return new Intl.NumberFormat('en-US', { style: 'currency', currency, currencyDisplay: 'narrowSymbol' }).format(0).replace(/0(\.00)?/, '').trim() || '$';
  } catch { return '$'; }
}

export function fmtMoney(amount, currency = 'USD', digits = 2) {
  try {
    return new Intl.NumberFormat('en-US', { style: 'currency', currency, minimumFractionDigits: digits, maximumFractionDigits: digits }).format(Number(amount) || 0);
  } catch { return `$${(Number(amount) || 0).toFixed(digits)}`; }
}

export function fmtMoneyShort(amount, currency = 'USD') {
  const n = Number(amount) || 0;
  const digits = Math.abs(n % 1) > 0.001 ? 2 : 0;
  return fmtMoney(n, currency, digits);
}

export function kgToDisplay(kg, unit = 'kg') { return unit === 'lb' ? (Number(kg) || 0) * 2.2046226218 : (Number(kg) || 0); }
export function displayToKg(value, unit = 'kg') { return unit === 'lb' ? (Number(value) || 0) / 2.2046226218 : (Number(value) || 0); }
export function weightText(kg, unit = 'kg', digits = 1) {
  const v = kgToDisplay(kg, unit);
  return `${fmtNum(round(v, digits), 1)} ${unit}`;
}
export function shortWeight(kg, unit = 'kg') {
  const v = kgToDisplay(kg, unit);
  return `${fmtNum(round(v, 1), 1)}`;
}

export function greeting(date = new Date()) {
  const h = date.getHours();
  if (h < 5) return 'Still up';
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  if (h < 21) return 'Good evening';
  return 'Winding down';
}

export function isLightColor(hex) {
  const h = String(hex || '').replace('#', '');
  if (h.length !== 6) return false;
  const r = parseInt(h.slice(0, 2), 16), g = parseInt(h.slice(2, 4), 16), b = parseInt(h.slice(4, 6), 16);
  return (0.299 * r + 0.587 * g + 0.114 * b) > 165;
}

export function pct(part, whole) {
  if (!whole) return 0;
  return clamp(Math.round((part / whole) * 100), 0, 100);
}

/* ============================================================
   PROGRESSION
   ============================================================ */
export const LEVELS = [
  { name: 'Seedling', min: 0, icon: 'leaf', blurb: 'Every garden starts small.' },
  { name: 'Sprout', min: 150, icon: 'leaf', blurb: 'You are finding your rhythm.' },
  { name: 'Sapling', min: 400, icon: 'flower', blurb: 'Roots are taking hold.' },
  { name: 'Wildflower', min: 750, icon: 'flower', blurb: 'Growing in your own direction.' },
  { name: 'Evergreen', min: 1100, icon: 'flower', blurb: 'Steady, season after season.' },
  { name: 'Blossom', min: 1600, icon: 'flower', blurb: 'Something lovely is opening.' },
  { name: 'Meadow Keeper', min: 2300, icon: 'sunrise', blurb: 'You tend your days with care.' },
  { name: 'Golden Grove', min: 3200, icon: 'sunrise', blurb: 'A whole grove of good habits.' },
  { name: 'Perennial', min: 4400, icon: 'star', blurb: 'You come back, again and again.' },
  { name: 'Sage', min: 6000, icon: 'sparkle', blurb: 'Quiet wisdom, lived daily.' }
];

export function getLevelInfo(xp) {
  const safeXp = Math.max(0, Math.floor(Number(xp) || 0));
  let idx = 0;
  for (let i = 0; i < LEVELS.length; i++) if (safeXp >= LEVELS[i].min) idx = i;
  const current = LEVELS[idx];
  const next = LEVELS[idx + 1] || null;
  const span = next ? next.min - current.min : 1;
  const into = safeXp - current.min;
  return {
    index: idx, number: idx + 1, name: current.name, icon: current.icon, blurb: current.blurb,
    min: current.min, xp: safeXp, next, into, span,
    toNext: next ? Math.max(0, next.min - safeXp) : 0,
    progress: next ? clamp(Math.round((into / span) * 100), 0, 100) : 100
  };
}

/* ============================================================
   TROPHIES
   ============================================================ */
function maxWeekWorkouts(state) {
  const counts = {};
  for (const w of state.workouts || []) {
    const ws = dateKey(startOfWeek(parseDateKey(w.date)));
    counts[ws] = (counts[ws] || 0) + 1;
  }
  return Math.max(0, ...Object.values(counts));
}

export const TROPHIES = [
  { id: 'first-step', title: 'First light', desc: 'Check off your first to-do.', icon: 'check', group: 'Daily life', test: (s) => (s.tasks || []).some((t) => t.done) },
  { id: 'list-maker', title: 'List maker', desc: 'Capture eight to-dos.', icon: 'todo', group: 'Daily life', test: (s) => (s.tasks || []).length >= 8 },
  { id: 'ritual-keeper', title: 'Ritual keeper', desc: 'Show up seven days in a row.', icon: 'flame', group: 'Daily life', test: (s) => computeStreak(s) >= 7 },
  { id: 'well-watered', title: 'Well watered', desc: 'Drink eight glasses in one day.', icon: 'droplet', group: 'Wellness', test: (s) => Object.values(s.wellness?.water || {}).some((v) => Number(v) >= 8) },
  { id: 'reset', title: 'Sunday reset', desc: 'Finish a weekly reset.', icon: 'reset', group: 'Daily life', test: (s) => (s.resets || []).length >= 1 },
  { id: 'strong-start', title: 'Strong start', desc: 'Log your first workout.', icon: 'gym', group: 'Movement', test: (s) => (s.workouts || []).length >= 1 },
  { id: 'gym-regular', title: 'Gym regular', desc: 'Log twelve workouts.', icon: 'dumbbell', group: 'Movement', test: (s) => (s.workouts || []).length >= 12 },
  { id: 'week-warrior', title: 'Week warrior', desc: 'Move four times in one week.', icon: 'sunrise', group: 'Movement', test: (s) => maxWeekWorkouts(s) >= 4 },
  { id: 'page-turner', title: 'Page turner', desc: 'Log reading on five days.', icon: 'bookOpen', group: 'Mind', test: (s) => Object.keys(s.booksPagesLog || {}).length >= 5 },
  { id: 'bookworm', title: 'Bookworm', desc: 'Finish a book.', icon: 'books', group: 'Mind', test: (s) => (s.books || []).some((b) => b.status === 'finished') },
  { id: 'deep-work', title: 'Deep work', desc: 'Finish five study sessions.', icon: 'timer', group: 'Mind', test: (s) => (s.studySessions || []).length >= 5 },
  { id: 'dear-diary', title: 'Dear diary', desc: 'Write five journal pages.', icon: 'feather', group: 'Reflection', test: (s) => (s.journal || []).length >= 5 },
  { id: 'goal-getter', title: 'Goal getter', desc: 'Complete a goal.', icon: 'target', group: 'Reflection', test: (s) => (s.goals || []).some((g) => g.completed) },
  { id: 'mindful-spender', title: 'Mindful spender', desc: 'Log five expenses.', icon: 'money', group: 'Reflection', test: (s) => (s.expenses || []).length >= 5 },
  { id: 'plant-parent', title: 'Plant parent', desc: 'Reach level 5, Evergreen.', icon: 'flower', group: 'Growth', test: (s) => getLevelInfo(s.xp).index >= 4 },
  { id: 'blossom', title: 'Blossom', desc: 'Reach level 6, Blossom.', icon: 'sparkle', group: 'Growth', test: (s) => getLevelInfo(s.xp).index >= 5 },
  { id: 'full-bloom', title: 'Full bloom', desc: 'Reach level 8, Golden Grove.', icon: 'sunrise', group: 'Growth', test: (s) => getLevelInfo(s.xp).index >= 7 }
];

export function unlockedTrophies(state) {
  return TROPHIES.filter((t) => { try { return t.test(state); } catch { return false; } }).map((t) => t.id);
}

/* ============================================================
   STREAK + XP HELPERS
   ============================================================ */
export function computeStreak(state) {
  const active = new Set(state.activeDays || []);
  const covered = new Set(state.coveredDates || []);
  let d = parseDateKey(todayKey());
  let streak = 0;
  if (!active.has(dateKey(d)) && !covered.has(dateKey(d))) d = addDays(d, -1);
  let guard = 0;
  while (guard++ < 3650) {
    const k = dateKey(d);
    if (active.has(k) || covered.has(k)) { streak++; d = addDays(d, -1); } else break;
  }
  return streak;
}

// Each missed day after the last active day is covered by a saved day off if one is available.
export function reconcileStreak(state) {
  const today = todayKey();
  const active = new Set(state.activeDays || []);
  const covered = new Set(state.coveredDates || []);
  const past = [...active].filter((k) => k < today).sort();
  if (past.length) {
    const last = past[past.length - 1];
    let d = addDays(last, 1);
    let guard = 0;
    while (dateKey(d) < today && guard++ < 400) {
      const k = dateKey(d);
      if (!active.has(k) && !covered.has(k) && (state.freeDays || 0) > 0) {
        covered.add(k); state.freeDays -= 1;
      }
      d = addDays(d, 1);
    }
  }
  state.coveredDates = [...covered].sort();
  return state;
}

// Marks today as an active day. Returns { tokenEarned } when a new day off is saved.
export function touchActiveDay(state) {
  const today = todayKey();
  if (!Array.isArray(state.activeDays)) state.activeDays = [];
  if (state.activeDays.includes(today)) return { tokenEarned: false, isNew: false };
  state.activeDays.push(today);
  state.activeDays = [...new Set(state.activeDays)].sort();
  state.activeDayCount = Math.max(0, Number(state.activeDayCount) || 0) + 1;
  let tokenEarned = false;
  if (state.activeDayCount % 7 === 0) {
    state.freeDays = Math.min(5, (Number(state.freeDays) || 0) + 1);
    tokenEarned = true;
  }
  return { tokenEarned, isNew: true };
}

/* ============================================================
   DOMAIN CALCULATIONS
   ============================================================ */
export function habitDone(habit, key = todayKey()) {
  return !!(habit.completions && habit.completions[key]);
}

export function habitStreak(habit) {
  const done = habit.completions || {};
  let d = parseDateKey(todayKey());
  let streak = 0;
  if (!done[dateKey(d)]) d = addDays(d, -1);
  let guard = 0;
  while (guard++ < 1500) {
    const k = dateKey(d);
    if (done[k]) { streak++; d = addDays(d, -1); } else break;
  }
  return streak;
}

export function habitWeekCount(habit, keys = weekKeys()) {
  return keys.filter((k) => habitDone(habit, k)).length;
}

export function workoutVolume(workout) {
  let total = 0;
  for (const ex of workout.exercises || []) {
    for (const s of ex.sets || []) {
      total += (Number(s.reps) || 0) * (Number(s.weight) || 0);
    }
  }
  return total;
}

export function workoutSetCount(workout) {
  return (workout.exercises || []).reduce((n, ex) => n + (ex.sets?.length || 0), 0);
}

export function formatExercise(ex, unit = 'kg') {
  const sets = (ex.sets || []).filter((s) => (Number(s.reps) || 0) > 0 || (Number(s.weight) || 0) > 0);
  if (!sets.length) return ex.detail || '';
  const first = sets[0];
  const uniform = sets.every((s) => Number(s.reps) === Number(first.reps) && Number(s.weight) === Number(first.weight));
  if (uniform) {
    const reps = Number(first.reps) || 0;
    const weight = Number(first.weight) || 0;
    if (weight > 0 && reps > 0) return `${sets.length} × ${reps} @ ${shortWeight(weight, unit)} ${unit}`;
    if (reps > 0) return `${sets.length} × ${reps}`;
    return `${sets.length} sets`;
  }
  return sets.map((s) => (Number(s.weight) > 0 ? `${s.reps}×${shortWeight(s.weight, unit)}` : `${s.reps}`)).join(' · ');
}

export function personalRecords(workouts) {
  const map = new Map();
  for (const w of workouts || []) {
    for (const ex of w.exercises || []) {
      const name = String(ex.name || '').trim();
      if (!name) continue;
      for (const s of ex.sets || []) {
        const wt = Number(s.weight) || 0;
        const reps = Number(s.reps) || 0;
        if (wt <= 0) continue;
        const prev = map.get(name.toLowerCase());
        if (!prev || wt > prev.weight) {
          map.set(name.toLowerCase(), { name, weight: wt, reps, date: w.date });
        }
      }
    }
  }
  return [...map.values()].sort((a, b) => b.weight - a.weight);
}

export function weekWorkouts(workouts, date = new Date()) {
  const keys = new Set(weekKeys(date));
  return (workouts || []).filter((w) => w && keys.has(w.date));
}

export function studyMinutesOn(sessions, key) {
  return (sessions || []).filter((s) => s && s.date === key).reduce((n, s) => n + (Number(s.minutes) || 0), 0);
}

export function weekStudyMinutes(sessions, date = new Date()) {
  const keys = new Set(weekKeys(date));
  return (sessions || []).filter((s) => s && keys.has(s.date)).reduce((n, s) => n + (Number(s.minutes) || 0), 0);
}

export function monthExpenses(expenses, key) {
  return (expenses || []).filter((e) => String(e.date || '').startsWith(key));
}

/** Monthly total of all bills on the list. */
export function billsTotal(bills) {
  return (bills || []).reduce((n, b) => n + Math.max(0, Number(b?.amount) || 0), 0);
}

/** Where a monthly bill stands this month: paid, or how many days until its due day. */
export function billDueInfo(bill, now = new Date()) {
  const year = now.getFullYear(), monthIndex = now.getMonth();
  const dim = daysInMonth(year, monthIndex);
  const day = clamp(Math.round(Number(bill?.dueDay) || 1), 1, dim);
  const cur = monthKey(now);
  const paid = !!(bill?.paid && typeof bill.paid === 'object' && bill.paid[cur]);
  return { paid, day, diff: day - now.getDate(), dueKey: dateKey(new Date(year, monthIndex, day, 12)), month: cur };
}

/** Spending forecast for a month: pace so far, projected month-end total,
 *  the same point last month, and budget comparison. */
export function monthSpendingForecast(expenses, month = monthKey(new Date()), budget = 0, now = new Date()) {
  const [y, m] = String(month || '').split('-').map(Number);
  const year = y || now.getFullYear();
  const monthIndex = (m || now.getMonth() + 1) - 1;
  const dim = daysInMonth(year, monthIndex);
  const key = `${year}-${pad2(monthIndex + 1)}`;
  const currentKey = monthKey(now);
  const isCurrent = key === currentKey;
  const totalOf = (list) => round(list.reduce((n, e) => n + (Number(e.amount) || 0), 0), 2);
  const list = monthExpenses(expenses, key);
  const spent = totalOf(list);
  const daysElapsed = isCurrent ? Math.min(dim, Math.max(1, now.getDate())) : dim;
  const avgPerDay = round(spent / daysElapsed, 2);
  const projected = isCurrent ? round(spent + avgPerDay * (dim - daysElapsed), 2) : spent;
  const budgetNum = Math.max(0, Number(budget) || 0);
  const prevDate = new Date(year, monthIndex - 1, 1, 12);
  const prevKey = `${prevDate.getFullYear()}-${pad2(prevDate.getMonth() + 1)}`;
  const prevList = monthExpenses(expenses, prevKey);
  const prevFull = totalOf(prevList);
  const prevDim = daysInMonth(prevDate.getFullYear(), prevDate.getMonth());
  const samePointDay = Math.min(daysElapsed, prevDim);
  const prevSamePoint = totalOf(prevList.filter((e) => Number(String(e.date || '').slice(8, 10)) <= samePointDay));
  const prevDelta = round(spent - prevSamePoint, 2);
  return {
    month: key, isCurrent, spent, projected, avgPerDay, daysElapsed, daysInMonth: dim,
    daysLeft: Math.max(0, dim - daysElapsed), budget: budgetNum, remaining: round(budgetNum - spent, 2),
    projectedDelta: round(projected - budgetNum, 2), overBudget: budgetNum > 0 && projected > budgetNum,
    prevKey, prevFull, prevSamePoint, prevDelta,
    prevPct: prevSamePoint > 0 ? Math.round((prevDelta / prevSamePoint) * 100) : null,
    monthEnd: dateKey(new Date(year, monthIndex, dim, 12))
  };
}

export function daysUntil(key) {
  if (!key) return null;
  return diffDays(key, todayKey());
}

export function buildWeekBarData(sessions, date = new Date()) {
  const keys = weekKeys(date);
  const labels = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
  const vals = keys.map((k) => studyMinutesOn(sessions, k));
  const max = Math.max(30, ...vals);
  return keys.map((k, i) => ({ key: k, label: labels[i], value: vals[i], height: Math.max(4, Math.round((vals[i] / max) * 100)), today: k === todayKey() }));
}

export function lastNWeeksWorkouts(workouts, n = 8, date = new Date()) {
  const out = [];
  const baseStart = startOfWeek(date);
  for (let i = n - 1; i >= 0; i--) {
    const ws = addDays(baseStart, -7 * i);
    const keys = new Set(weekKeys(ws));
    const list = (workouts || []).filter((w) => keys.has(w.date));
    out.push({
      start: dateKey(ws),
      label: i === 0 ? 'This wk' : fmtDate(dateKey(ws), { month: 'short', day: 'numeric' }),
      sessions: list.length,
      volume: list.reduce((sum, w) => sum + workoutVolume(w), 0)
    });
  }
  return out;
}

export function dueFlashcards(deck, now = Date.now()) {
  return (deck.cards || []).filter((c) => !c.due || c.due <= now);
}

/* ============================================================
   SEED + BLANK STATE
   ============================================================ */
function setOfCompletedPastWeek(today, skipIdx = []) {
  const keys = weekKeys(today);
  const todayStr = todayKey();
  const out = {};
  keys.forEach((k, i) => {
    if (k >= todayStr) return;
    if (!skipIdx.includes(i)) out[k] = true;
  });
  if (todayStr === keys[keys.length - 1] && !skipIdx.includes(6)) out[todayStr] = true;
  return out;
}

export function defaultProfile() {
  return {
    name: '', theme: 'cream', accent: '', background: '', heroArt: 'meadow', todayHidden: [], widgetHidden: {},
    currency: 'USD', weightUnit: 'kg',
    weeklyGymGoal: 4, weeklyStudyGoal: 300, monthlyBudget: 1200, booksGoal: 12,
    welcomeDismissed: false
  };
}

export function createBlankState(profileOverrides = {}) {
  return {
    version: SCHEMA_VERSION,
    createdAt: Date.now(),
    profile: { ...defaultProfile(), ...profileOverrides },
    xp: 0,
    xpLog: {},
    activeDays: [],
    activeDayCount: 0,
    freeDays: 0,
    coveredDates: [],
    tasks: [], missedTasks: [], events: [], habits: [], workouts: [], studySessions: [], decks: [], goals: [],
    journal: [], books: [], booksPagesLog: {}, expenses: [], bills: [], notes: [], resets: [], webLinks: [],
    tombstones: {},
    wellness: { water: {}, sleep: {}, breathing: {} },
    focusTimer: { mode: 'focus', durations: { focus: 25, deep: 50, break: 5, custom: 30 }, running: false, endsAt: null, remainingSec: 25 * 60, subject: 'Biology', sessionStart: null, timerId: null, countUp: false, elapsedSec: 0, taskId: null },
    bioCourse: null,
    lastBackupAt: null
  };
}

export function createSeedState() {
  const now = new Date();
  const today = todayKey();
  const add = (n) => dateKey(addDays(now, n));
  const ws = startOfWeek(now);
  const wsKey = dateKey(ws);
  const priorWs = addDays(ws, -7);
  const prior = (offset) => dateKey(addDays(priorWs, offset));
  const twoWeeks = addDays(ws, -14);
  const twoW = (offset) => dateKey(addDays(twoWeeks, offset));
  const pwk = weekKeys(now);
  const todayIdx = pwk.indexOf(today);
  const inWeek = (i) => i <= todayIdx;
  const monthDate = (daysAgo) => {
    const d = new Date(now.getFullYear(), now.getMonth(), Math.max(1, now.getDate() - daysAgo), 12);
    return dateKey(d);
  };

  const blank = createBlankState();
  const xpLog = {};

  const habits = [
    {
      id: 'h-stretch', name: 'Morning stretch', icon: 'stretch', color: '#71875f', targetPerWeek: 7,
      createdAt: add(-30),
      completions: { ...setOfCompletedPastWeek(now, []), [today]: true }
    },
    {
      id: 'h-phone', name: 'No phone first hour', icon: 'phoneOff', color: '#c1914c', targetPerWeek: 7,
      createdAt: add(-30),
      completions: { ...setOfCompletedPastWeek(now, [Math.max(0, todayIdx - 2)]), [today]: true }
    },
    {
      id: 'h-read', name: 'Read before bed', icon: 'bookOpen', color: '#b96f52', targetPerWeek: 7,
      createdAt: add(-30),
      completions: { ...setOfCompletedPastWeek(now, [Math.max(0, todayIdx - 3), Math.max(0, todayIdx - 1)]) }
    },
    {
      id: 'h-lights', name: 'Lights out by 11', icon: 'moon', color: '#8c76a3', targetPerWeek: 6,
      createdAt: add(-30),
      completions: { ...setOfCompletedPastWeek(now, [Math.max(0, todayIdx - 2)]) }
    },
    {
      id: 'h-walk', name: '10-minute walk', icon: 'walk', color: '#5d9284', targetPerWeek: 5,
      createdAt: add(-30),
      completions: { ...setOfCompletedPastWeek(now, [Math.max(0, todayIdx - 1), Math.max(0, todayIdx - 4)]) }
    }
  ];
  xpLog[`habit:h-stretch:${today}`] = 10;
  xpLog[`habit:h-phone:${today}`] = 10;
  for (const h of habits) for (const k of Object.keys(h.completions || {})) xpLog[`habit:${h.id}:${k}`] = xpLog[`habit:${h.id}:${k}`] || 10;

  const tasks = [
    { id: 't-review', title: 'Review cell signaling notes', due: today, time: '16:00', end: '16:45', category: 'study', priority: 'high', notes: 'Focus on G-protein coupled receptors and second messengers.', done: false, createdAt: add(-1), top3Date: today },
    { id: 't-legs', title: 'Leg day — lower body strength', due: today, time: '', category: 'gym', priority: 'medium', notes: 'Back squat, Romanian deadlift, walking lunges.', done: false, createdAt: add(-1), top3Date: today },
    { id: 't-email', title: 'Email professor about lab shift', due: today, time: '11:00', category: 'admin', priority: 'medium', notes: '', done: true, createdAt: add(-1), completedAt: Date.now() - 3600000 },
    { id: 't-read', title: 'Read 20 pages of The Overstory', due: today, time: '', category: 'personal', priority: 'low', notes: '', done: false, createdAt: add(-1), top3Date: today },
    { id: 't-ochem', title: 'Organic chemistry problem set', due: add(1), time: '15:00', end: '16:00', category: 'study', priority: 'high', notes: 'Questions 1–6. Show every mechanism step.', done: false, createdAt: add(-1) },
    { id: 't-call', title: 'Call Grandma', due: add(1), time: '19:00', end: '19:30', category: 'personal', priority: 'medium', notes: '', done: false, createdAt: add(-1) },
    { id: 't-meal', title: 'Meal prep for the week', due: add(2), time: '', category: 'health', priority: 'medium', notes: 'Lentil soup, roasted veg, overnight oats.', done: false, createdAt: add(-2) },
    { id: 't-library', title: 'Return library books', due: add(4), time: '', category: 'admin', priority: 'low', notes: '', done: false, createdAt: add(-2) }
  ];
  xpLog['task:t-email'] = 15;

  const events = [
    { id: 'e-lec', title: 'Molecular biology lecture', date: today, start: '09:00', end: '10:15', category: 'class', notes: 'Bring the printed lecture notes.', location: 'Whitman 204' },
    { id: 'e-lunch', title: 'Lunch with Sam', date: today, start: '12:30', end: '13:15', category: 'personal', notes: '', location: 'The Commons' },
    { id: 'e-legs', title: 'Leg day', date: today, start: '17:30', end: '18:30', category: 'gym', notes: 'Lower body strength', location: 'Campus gym' },
    { id: 'e-wind', title: 'Evening wind-down', date: today, start: '20:00', end: '20:30', category: 'personal', notes: 'Journal, stretch, phone away.', location: '' },
    { id: 'e-lib1', title: 'Library study block', date: add(-1), start: '15:00', end: '16:30', category: 'study', notes: 'Cell bio chapters 4–5', location: 'Main library' },
    { id: 'e-run', title: 'Morning run club', date: add(-2), start: '08:00', end: '08:45', category: 'gym', notes: '', location: 'Riverside loop' },
    { id: 'e-coffee1', title: 'Coffee with Jordan', date: add(-5), start: '16:00', end: '16:45', category: 'personal', notes: '', location: 'Little Fig Café' },
    { id: 'e-ochem', title: 'Organic chemistry lab', date: add(1), start: '10:00', end: '11:00', category: 'class', notes: 'Lab notebook and goggles.', location: 'Science Hall 3' },
    { id: 'e-upper', title: 'Upper body strength', date: add(1), start: '18:00', end: '19:00', category: 'gym', notes: '', location: 'Campus gym' },
    { id: 'e-review', title: 'Cell bio review session', date: add(2), start: '14:00', end: '15:30', category: 'study', notes: 'Go over problem set 3 together.', location: 'Room 214' },
    { id: 'e-dinner', title: 'Dinner with roommates', date: add(2), start: '19:30', end: '20:30', category: 'personal', notes: 'Priya is cooking.', location: 'Home' },
    { id: 'e-pilates', title: 'Pilates class', date: add(3), start: '09:00', end: '09:45', category: 'health', notes: '', location: 'Studio 2' },
    { id: 'e-coffee2', title: 'Coffee with Maya', date: add(4), start: '16:00', end: '17:00', category: 'personal', notes: '', location: 'Little Fig Café' },
    { id: 'e-deep', title: 'Deep work: essay draft', date: add(6), start: '10:00', end: '12:00', category: 'study', notes: 'Phone in the other room.', location: 'Main library' },
    { id: 'e-full', title: 'Full body strength', date: add(8), start: '07:30', end: '08:30', category: 'gym', notes: '', location: 'Campus gym' },
    { id: 'e-yoga', title: 'Yoga flow', date: add(8), start: '18:00', end: '19:00', category: 'health', notes: 'Slow evening class.', location: 'Studio 2' },
    { id: 'e-dentist', title: 'Dentist appointment', date: add(11), start: '11:00', end: '12:00', category: 'health', notes: 'Bring insurance card.', location: 'Oak Dental' }
  ];

  const wt = (name, setCount, reps, weight) => ({ name, sets: Array.from({ length: setCount }, () => ({ reps, weight })) });
  const workouts = [
    {
      id: 'w-lower', name: 'Lower body strength', type: 'Strength', date: wsKey, durationMin: 52,
      notes: 'Felt steady today. Added a little weight to squats.', source: 'sample',
      exercises: [wt('Back Squat', 4, 6, 77.5), wt('Romanian Deadlift', 3, 10, 60), wt('Walking Lunge', 3, 12, 16), wt('Standing Calf Raise', 3, 15, 40)]
    },
    {
      id: 'w-upper', name: 'Upper body strength', type: 'Strength', date: prior(1), durationMin: 48,
      notes: 'Clean session before class.', source: 'sample',
      exercises: [wt('Bench Press', 4, 6, 50), wt('Barbell Row', 3, 8, 45), wt('Overhead Press', 3, 8, 30), wt('Dumbbell Curl', 3, 12, 12)]
    },
    {
      id: 'w-pull', name: 'Pull day', type: 'Strength', date: prior(3), durationMin: 55,
      notes: 'Deadlift felt strong. Left a rep in the tank.', source: 'sample',
      exercises: [wt('Deadlift', 3, 5, 90), wt('Lat Pulldown', 3, 10, 45), wt('Seated Cable Row', 3, 10, 40), wt('Face Pull', 3, 15, 20)]
    },
    { id: 'w-yoga', name: 'Yoga flow', type: 'Mobility', date: prior(5), durationMin: 35, notes: 'Hips and shoulders. Much needed.', source: 'sample', exercises: [{ name: 'Sun salutations & hip openers', sets: [], detail: 'Slow flow' }] },
    {
      id: 'w-push', name: 'Push day', type: 'Strength', date: twoW(2), durationMin: 46,
      notes: '', source: 'sample',
      exercises: [wt('Bench Press', 3, 5, 55), wt('Incline Dumbbell Press', 3, 10, 18), wt('Lateral Raise', 3, 15, 8), wt('Tricep Pushdown', 3, 12, 25)]
    }
  ];
  // A mid-week run, when the current week has room for it.
  if (inWeek(2)) {
    workouts.splice(1, 0, {
      id: 'w-run', name: 'Easy 5k run', type: 'Cardio', date: pwk[2], durationMin: 32,
      notes: 'Easy pace along the river. Cool morning air.', source: 'sample',
      exercises: [{ name: 'Easy 5k run', sets: [], detail: '5.1 km · easy pace' }]
    });
  }
  for (const w of workouts) xpLog[`workout:${w.id}`] = 60;

  // Four focus sessions: 2–3 this week, plus one or two from last week.
  const sessionCandidates = [
    { date: today, minutes: 25, subject: 'Biology' },
    inWeek(1) ? { date: pwk[1], minutes: 50, subject: 'Chemistry' } : null,
    { date: prior(3), minutes: 50, subject: 'Math' },
    { date: prior(6), minutes: 25, subject: 'Biology' }
  ].filter(Boolean);
  // Avoid duplicates when today is Tuesday (candidate 2 would also be yesterday? No: today vs Monday are distinct).
  const studySessions = sessionCandidates.slice(0, 4).map((s, i) => ({
    id: `s-seed-${i}`, date: s.date, minutes: s.minutes, subject: s.subject, mode: 'focus', completedAt: Date.now() - (i + 1) * 3600000
  }));

  const decks = [
    {
      id: 'd-cell', name: 'Cell biology', color: '#6c86a3', createdAt: add(-10),
      cards: [
        { id: 'c1', front: 'What does the sodium–potassium pump move, and in what ratio?', back: '3 Na⁺ out of the cell for every 2 K⁺ in, using one ATP.', box: 1, due: Date.now() - 1000, reps: 2, lapses: 0 },
        { id: 'c2', front: 'Which organelle is the main site of ATP production?', back: 'The mitochondrion, through oxidative phosphorylation.', box: 1, due: Date.now() - 1000, reps: 1, lapses: 0 },
        { id: 'c3', front: 'What is the role of the Golgi apparatus?', back: 'It modifies, sorts and packages proteins and lipids for transport.', box: 0, due: 0, reps: 0, lapses: 0 },
        { id: 'c4', front: 'Describe the fluid mosaic model.', back: 'A phospholipid bilayer with embedded proteins, cholesterol and carbohydrates that move laterally.', box: 0, due: 0, reps: 0, lapses: 0 },
        { id: 'c5', front: 'What happens during the S phase of the cell cycle?', back: 'DNA is replicated so each chromosome has two sister chromatids.', box: 0, due: 0, reps: 0, lapses: 0 },
        { id: 'c6', front: 'What is apoptosis?', back: 'Programmed cell death — an orderly process that removes damaged or unneeded cells.', box: 0, due: 0, reps: 0, lapses: 0 }
      ]
    },
    {
      id: 'd-spanish', name: 'Spanish travel phrases', color: '#b96f52', createdAt: add(-4),
      cards: [
        { id: 's1', front: '¿Dónde está la estación de tren?', back: 'Where is the train station?', box: 0, due: 0, reps: 0, lapses: 0 },
        { id: 's2', front: 'Una mesa para dos, por favor.', back: 'A table for two, please.', box: 0, due: 0, reps: 0, lapses: 0 },
        { id: 's3', front: '¿Cuánto cuesta esto?', back: 'How much does this cost?', box: 0, due: 0, reps: 0, lapses: 0 },
        { id: 's4', front: 'Me gustaría un café con leche.', back: 'I would like a coffee with milk.', box: 0, due: 0, reps: 0, lapses: 0 }
      ]
    }
  ];

  const goals = [
    { id: 'g-gym', title: 'Move my body 100 times', why: 'For energy, strength and a clearer head.', category: 'gym', current: 34, target: 100, unit: 'workouts', deadline: add(160), createdAt: add(-60), completed: false },
    { id: 'g-study', title: 'Study 120 hours this semester', why: 'Consistent blocks beat last-minute cramming.', category: 'study', current: 46, target: 120, unit: 'hours', deadline: add(60), createdAt: add(-45), completed: false },
    { id: 'g-books', title: 'Read 12 books this year', why: 'A little fiction and a little wisdom each month.', category: 'books', current: 7, target: 12, unit: 'books', deadline: `${now.getFullYear()}-12-31`, createdAt: add(-90), completed: false },
    { id: 'g-save', title: 'Save for a spring trip', why: 'Slowly, without skipping the small joys.', category: 'money', current: 820, target: 1500, unit: 'dollars', deadline: add(110), createdAt: add(-70), completed: false }
  ];

  const journal = [
    { id: 'j-1', date: add(-1), mood: 4, energy: 4, prompt: 'What made today feel lighter?', text: 'Walked home the long way and caught the last of the sun. I felt calmer after finishing my notes instead of saving them for the night.', gratitude: 'Sunset on the river path', createdAt: Date.now() - 86400000 },
    { id: 'j-2', date: add(-2), mood: 3, energy: 2, prompt: 'What made today feel lighter?', text: 'A slow start. I did not get as much done as I hoped, but I still showed up for the small things. Tomorrow is a fresh page.', gratitude: 'Coffee with oat milk', createdAt: Date.now() - 2 * 86400000 },
    { id: 'j-3', date: add(-3), mood: 5, energy: 4, prompt: 'What made today feel lighter?', text: 'Studied with friends at the library and everything finally clicked. We celebrated with dumplings afterward.', gratitude: 'Laughing until my cheeks hurt', createdAt: Date.now() - 3 * 86400000 }
  ];

  const booksPagesLog = { [add(-1)]: 24, [add(-2)]: 18, [add(-4)]: 30, [add(-5)]: 16 };
  const books = [
    { id: 'b-overstory', title: 'The Overstory', author: 'Richard Powers', totalPages: 502, currentPage: 184, status: 'reading', color: '#71875f', startedAt: add(-20), finishedAt: null },
    { id: 'b-braiding', title: 'Braiding Sweetgrass', author: 'Robin Wall Kimmerer', totalPages: 408, currentPage: 42, status: 'reading', color: '#5d9284', startedAt: add(-6), finishedAt: null },
    { id: 'b-atomic', title: 'Atomic Habits', author: 'James Clear', totalPages: 320, currentPage: 320, status: 'finished', color: '#b96f52', startedAt: add(-80), finishedAt: add(-35) },
    { id: 'b-piranesi', title: 'Piranesi', author: 'Susanna Clarke', totalPages: 272, currentPage: 0, status: 'want', color: '#6c86a3', startedAt: null, finishedAt: null }
  ];

  const expenses = [
    { id: 'x-1', title: 'Trader Joe’s run', amount: 64.2, category: 'groceries', date: monthDate(0) },
    { id: 'x-2', title: 'Flat white & croissant', amount: 9.5, category: 'eating', date: monthDate(1) },
    { id: 'x-3', title: 'Metro card top-up', amount: 24, category: 'transport', date: monthDate(2) },
    { id: 'x-4', title: 'Yoga class', amount: 18, category: 'wellness', date: monthDate(3) },
    { id: 'x-5', title: 'Bookshop browse', amount: 32.4, category: 'fun', date: monthDate(5) },
    { id: 'x-6', title: 'Phone bill', amount: 38, category: 'bills', date: monthDate(6) },
    { id: 'x-7', title: 'Farmers market', amount: 27.8, category: 'groceries', date: monthDate(8) },
    { id: 'x-8', title: 'Dinner with friends', amount: 31.5, category: 'eating', date: monthDate(10) },
    { id: 'x-9', title: 'New pillowcases', amount: 28, category: 'home', date: monthDate(12) }
  ];

  const dim = daysInMonth(now.getFullYear(), now.getMonth());
  const bills = [
    { id: 'bill-phone', name: 'Phone plan', amount: 38, dueDay: Math.min(dim, now.getDate() + 2), category: 'bills', notes: 'Auto-pays from checking', paid: {}, createdAt: add(-30), updatedAt: add(-30) },
    { id: 'bill-music', name: 'Music subscription', amount: 11.99, dueDay: Math.min(dim, now.getDate() + 6), category: 'fun', notes: '', paid: {}, createdAt: add(-30), updatedAt: add(-30) },
    { id: 'bill-gym', name: 'Gym membership', amount: 32, dueDay: Math.max(1, now.getDate() - 4), category: 'wellness', notes: '', paid: { [monthKey(now)]: Date.now() - 86400000 }, createdAt: add(-30), updatedAt: add(-30) }
  ];

  const notes = [
    { id: 'n-1', title: 'Small joys to remember', body: '• The first sip of coffee before anyone else is awake\n• Finding a song that fits the walk home\n• Fresh sheets after a long week\n• When the library is quiet enough to hear the clock', color: '#f6ead6', pinned: true, createdAt: add(-6), updatedAt: add(-2) },
    { id: 'n-2', title: 'Gift ideas', body: 'Mom — gardening gloves + a nice trowel\nSam — that ceramic mug from the market\nPriya — silk hair scarf, maybe sage green\nJordan — a good notebook for the trip', color: '#e9efe0', pinned: false, createdAt: add(-4), updatedAt: add(-4) },
    { id: 'n-3', title: 'Essay thoughts', body: 'Thesis: small, repeated acts of care change how a place feels.\n\nMaybe start with the window box? Tie back to the reading on attention.', color: '#e6ecf3', pinned: false, createdAt: add(-1), updatedAt: add(-1) },
    { id: 'n-reading-1', title: 'The Overstory · p. 184', body: 'The roots chapter: trees share sugar and warnings through the mycorrhizal network.\n\nIdea for my essay — care spreads sideways, not only upward.', color: '#e9efe0', pinned: false, bookId: 'b-overstory', bookTitle: 'The Overstory', bookPage: 184, createdAt: add(-3), updatedAt: add(-3) },
    { id: 'n-reading-2', title: 'Braiding Sweetgrass · p. 42', body: 'The gift economy: a gift keeps moving. Something to remember when I feel behind — what I give away comes back in another form.', color: '#e6ecf3', pinned: false, bookId: 'b-braiding', bookTitle: 'Braiding Sweetgrass', bookPage: 42, createdAt: add(-2), updatedAt: add(-2) }
  ];

  const webLinks = [
    { id: 'web-schoology', name: 'Schoology', url: 'https://www.schoology.com/', category: 'school', note: 'Classes, assignments and grades', color: '#b6603b', pinned: true, createdAt: add(-12), updatedAt: add(-12) },
    { id: 'web-drive', name: 'Google Drive', url: 'https://drive.google.com/', category: 'study', note: 'Study notes and shared docs', color: '#5f7fa0', pinned: true, createdAt: add(-12), updatedAt: add(-12) },
    { id: 'web-notion', name: 'Notion', url: 'https://www.notion.so/', category: 'study', note: 'Class notes and revision plans', color: '#6b6b73', pinned: false, createdAt: add(-10), updatedAt: add(-10) },
    { id: 'web-khan', name: 'Khan Academy', url: 'https://www.khanacademy.org/', category: 'study', note: 'Practice questions and explanations', color: '#5d8a6b', pinned: false, createdAt: add(-8), updatedAt: add(-8) },
    { id: 'web-desmos', name: 'Desmos', url: 'https://www.desmos.com/calculator', category: 'tools', note: 'Graphing calculator', color: '#4f8a86', pinned: false, createdAt: add(-6), updatedAt: add(-6) }
  ];

  const activeDays = [-1, -2, -3, -4, -5, -6, -9, -10, -11, -12, -13, -14, -15].map(add);

  const state = {
    ...blank,
    xp: 1320,
    xpLog,
    activeDays,
    activeDayCount: activeDays.length,
    freeDays: 1,
    coveredDates: [],
    tasks, events, habits, workouts, studySessions, decks, goals, journal, books, booksPagesLog, expenses, bills, notes, webLinks,
    wellness: { water: { [today]: 3 }, sleep: { [today]: 7.5 }, breathing: {} }
  };
  return reconcileStreak(state);
}

/* ============================================================
   LOAD / SAVE / NORMALIZE
   ============================================================ */
function ensureShape(state) {
  const blank = createBlankState();
  if (!state || typeof state !== 'object') return null;
  const merged = { ...blank, ...state };
  merged.profile = { ...defaultProfile(), ...(state.profile || {}) };
  for (const key of ['xpLog']) if (!merged[key] || typeof merged[key] !== 'object' || Array.isArray(merged[key])) merged[key] = {};
  for (const key of ['tasks', 'missedTasks', 'events', 'habits', 'workouts', 'studySessions', 'decks', 'goals', 'journal', 'books', 'expenses', 'bills', 'notes', 'resets', 'webLinks', 'activeDays', 'coveredDates']) {
    if (!Array.isArray(merged[key])) merged[key] = [];
  }
  const planTimeOk = (t) => /^([01]\d|2[0-3]):[0-5]\d$/.test(String(t || ''));
  // To-dos may carry an optional end time; drop it when it is not a real range after the start.
  merged.tasks = merged.tasks.map((t) => {
    if (!t || typeof t !== 'object' || t.end === undefined) return t;
    const ok = planTimeOk(t.time) && planTimeOk(t.end) && timeToMinutes(t.end) > timeToMinutes(t.time);
    return ok ? t : { ...t, end: '' };
  });
  // Day plan blocks from the old planner become to-dos, so to-dos are the blocks everywhere.
  // The three sample blocks from the first release are skipped: the sample to-dos already cover them.
  const oldBlocks = Array.isArray(state.planBlocks) ? state.planBlocks : [];
  const sampleBlockIds = new Set(['p-bio', 'p-chem', 'p-read']);
  for (const b of oldBlocks) {
    if (!b || typeof b !== 'object') continue;
    const id = typeof b.id === 'string' ? b.id.slice(0, 80) : '';
    if (!id || sampleBlockIds.has(id) || !/^\d{4}-\d{2}-\d{2}$/.test(String(b.date || ''))) continue;
    const taskId = `t-pb-${id}`.slice(0, 100);
    if (merged.tasks.some((t) => t && t.id === taskId)) continue;
    let start = planTimeOk(b.start) ? String(b.start) : '';
    let end = start && planTimeOk(b.end) ? String(b.end) : '';
    if (start && timeToMinutes(start) >= 23 * 60 + 59) { start = ''; end = ''; }
    const rawMins = clamp(Math.round(Number(b.mins) || 0) || 30, 5, 600);
    if (start && !end) end = minutesToTime(Math.min(23 * 60 + 59, timeToMinutes(start) + rawMins));
    if (start && end && timeToMinutes(end) <= timeToMinutes(start)) end = minutesToTime(Math.min(23 * 60 + 59, timeToMinutes(start) + rawMins));
    const createdAt = Number.isFinite(Number(b.createdAt)) ? Number(b.createdAt) : Date.now();
    merged.tasks.push({
      id: taskId, title: String(b.title || 'Block').slice(0, 120), due: String(b.date), time: start, end,
      mins: start ? clamp(timeToMinutes(end) - timeToMinutes(start), 5, 600) : rawMins,
      category: TASK_CATEGORIES[b.category] ? b.category : 'personal',
      priority: 'medium', notes: '', done: false, createdAt, updatedAt: createdAt
    });
  }
  delete merged.planBlocks;
  merged.webLinks = sanitizeWebLinks(merged.webLinks);
  if (!merged.booksPagesLog || typeof merged.booksPagesLog !== 'object' || Array.isArray(merged.booksPagesLog)) merged.booksPagesLog = {};
  if (!merged.tombstones || typeof merged.tombstones !== 'object' || Array.isArray(merged.tombstones)) merged.tombstones = {};
  merged.wellness = { water: {}, sleep: {}, breathing: {}, ...(state.wellness || {}) };
  for (const key of ['water', 'sleep', 'breathing']) {
    if (!merged.wellness[key] || typeof merged.wellness[key] !== 'object' || Array.isArray(merged.wellness[key])) merged.wellness[key] = {};
  }
  if (merged.wellness.updated !== undefined && (!merged.wellness.updated || typeof merged.wellness.updated !== 'object' || Array.isArray(merged.wellness.updated))) delete merged.wellness.updated;
  merged.focusTimer = { ...blank.focusTimer, ...(state.focusTimer || {}) };
  merged.focusTimer.durations = { ...blank.focusTimer.durations, ...(state.focusTimer?.durations || {}) };
  if (merged.bioCourse !== null && (typeof merged.bioCourse !== 'object' || Array.isArray(merged.bioCourse))) merged.bioCourse = null;
  merged.xp = Math.max(0, Math.floor(Number(merged.xp) || 0));
  merged.freeDays = Math.max(0, Math.min(5, Math.floor(Number(merged.freeDays) || 0)));
  merged.activeDayCount = Math.max(merged.activeDays.length, Math.floor(Number(merged.activeDayCount) || 0));
  if (!THEMES.some((t) => t.id === merged.profile.theme)) merged.profile.theme = 'cream';
  if (!HERO_ART_IDS.includes(merged.profile.heroArt)) merged.profile.heroArt = 'meadow';
  const rawMap = merged.profile.widgetHidden && typeof merged.profile.widgetHidden === 'object' && !Array.isArray(merged.profile.widgetHidden) ? merged.profile.widgetHidden : {};
  const cleanMap = {};
  for (const view of Object.keys(VIEW_WIDGET_IDS)) {
    const ids = VIEW_WIDGET_IDS[view];
    let picked = Array.isArray(rawMap[view]) ? rawMap[view] : [];
    if (view === 'today') {
      // todayHidden is the older key; it wins when present so old backups and
      // voice commands stay in step with the per-page map.
      const rawStateProfile = state && typeof state === 'object' && state.profile && typeof state.profile === 'object' ? state.profile : {};
      if (Object.prototype.hasOwnProperty.call(rawStateProfile, 'todayHidden')) picked = Array.isArray(rawStateProfile.todayHidden) ? rawStateProfile.todayHidden : [];
    }
    const cleaned = ids.filter((id) => picked.includes(id));
    if (cleaned.length) cleanMap[view] = cleaned;
  }
  merged.profile.widgetHidden = cleanMap;
  merged.profile.todayHidden = cleanMap.today || [];
  merged.profile.name = typeof merged.profile.name === 'string' ? merged.profile.name.slice(0, 30) : '';
  if (!['USD', 'EUR', 'GBP', 'INR', 'CAD', 'AUD'].includes(merged.profile.currency)) merged.profile.currency = 'USD';
  merged.profile.weightUnit = merged.profile.weightUnit === 'lb' ? 'lb' : 'kg';
  merged.profile.accent = typeof merged.profile.accent === 'string' && /^#[0-9a-f]{6}$/i.test(merged.profile.accent) ? merged.profile.accent : '';
  merged.profile.background = typeof merged.profile.background === 'string' ? merged.profile.background : '';
  merged.profile.monthlyBudget = Math.max(0, Number(merged.profile.monthlyBudget) || 0);
  merged.profile.weeklyGymGoal = clamp(Math.floor(Number(merged.profile.weeklyGymGoal) || 4), 1, 14);
  merged.profile.weeklyStudyGoal = clamp(Math.floor(Number(merged.profile.weeklyStudyGoal) || 300), 30, 3000);
  merged.profile.booksGoal = clamp(Math.floor(Number(merged.profile.booksGoal) || 12), 1, 365);
  merged.version = SCHEMA_VERSION;
  return merged;
}

/* ============================================================
   DELETION MARKS (for sync)
   Deleting an item adds a mark in state.tombstones. Sync uses the
   marks to remove the item on other devices instead of bringing it back.
   ============================================================ */
export const SYNC_ARRAYS = ['tasks', 'missedTasks', 'events', 'habits', 'workouts', 'studySessions', 'decks', 'goals', 'journal', 'books', 'expenses', 'bills', 'notes', 'resets', 'webLinks'];

export function snapshotIds(state) {
  const ids = {};
  for (const key of SYNC_ARRAYS) {
    for (const item of state?.[key] || []) {
      if (item && item.id) ids[`${key}:${item.id}`] = 1;
    }
  }
  return ids;
}

/** Copy each sync item as text, so a change can be spotted after a mutator runs. */
export function snapshotItems(state) {
  const items = { __profile: JSON.stringify(state?.profile || {}) };
  for (const key of SYNC_ARRAYS) {
    for (const item of state?.[key] || []) {
      if (item && item.id) items[`${key}:${item.id}`] = JSON.stringify(item);
    }
  }
  return items;
}

/** Compare items before and after a change.
 *  - A removed id gets a deletion mark.
 *  - A changed item gets updatedAt = now, so the newer edit wins in sync.
 *    If the mutator already set updatedAt, that time is kept (an untick
 *    sets it to the mark time on purpose). */
export function recordDeletions(before, state) {
  if (!before || !state) return;
  if (!state.tombstones || typeof state.tombstones !== 'object' || Array.isArray(state.tombstones)) state.tombstones = {};
  const now = Date.now();
  const live = snapshotIds(state);
  for (const key of Object.keys(before)) {
    if (key === '__profile') continue;
    if (!live[key]) state.tombstones[key] = now;
  }
  for (const collection of SYNC_ARRAYS) {
    for (const item of state[collection] || []) {
      if (!item || !item.id) continue;
      const key = `${collection}:${item.id}`;
      if (!(key in before)) continue;
      if (JSON.stringify(item) === before[key]) continue;
      let old = {};
      try { old = JSON.parse(before[key]); } catch { /* treat as changed */ }
      if (item.updatedAt !== old.updatedAt && item.updatedAt != null) continue;
      if (Number(item.updatedAt) > now) continue;
      item.updatedAt = now;
    }
  }
  if (before.__profile && JSON.stringify(state.profile || {}) !== before.__profile) {
    if (!state.profile) state.profile = {};
    if (!(Number(state.profile.updatedAt) > now)) state.profile.updatedAt = now;
  }
}

/** Make a restored state (backup import, sample restore, fresh start or Jarvis
 *  undo) safe for sync. Items that come back get a fresh edit time so an old
 *  deletion mark cannot remove them again; items that leave get a deletion
 *  mark so other devices remove them too. */
export function reconcileRestoredState(current, next, now = Date.now()) {
  if (!current || !next) return next;
  const out = JSON.parse(JSON.stringify(next));
  if (!out.tombstones || typeof out.tombstones !== 'object' || Array.isArray(out.tombstones)) out.tombstones = {};
  const curIds = snapshotIds(current);
  const nextIds = snapshotIds(out);
  const curMarks = current.tombstones && typeof current.tombstones === 'object' ? current.tombstones : {};
  // Keep deletion marks from both copies so nothing old comes back.
  for (const [key, ts] of Object.entries(curMarks)) {
    out.tombstones[key] = Math.max(Number(out.tombstones[key]) || 0, Number(ts) || 0);
  }
  // Anything that left the planner is marked as deleted.
  for (const key of Object.keys(curIds)) {
    if (!nextIds[key]) out.tombstones[key] = Math.max(Number(out.tombstones[key]) || 0, now);
  }
  // Anything that came back is a newer edit, so it outranks an old deletion mark.
  for (const collection of SYNC_ARRAYS) {
    for (const item of out[collection] || []) {
      if (!item || !item.id) continue;
      const key = `${collection}:${item.id}`;
      if (curIds[key]) continue;
      const oldMark = Number(out.tombstones[key]) || 0;
      item.updatedAt = Math.max(now, oldMark + 1);
      delete out.tombstones[key];
    }
  }
  // If the restore brings different profile details back (for example after
  // Jarvis undo), stamp them as a new edit so sync keeps them. If the details
  // are the same (Start fresh keeps them), keep the newer edit time so an
  // older cloud copy cannot put old settings back.
  const curProfile = { ...(current.profile || {}) };
  const nextProfile = { ...(out.profile || {}) };
  const curStamp = Number(curProfile.updatedAt) || 0;
  const nextStamp = Number(nextProfile.updatedAt) || 0;
  delete curProfile.updatedAt;
  delete nextProfile.updatedAt;
  if (JSON.stringify(curProfile) !== JSON.stringify(nextProfile)) {
    out.profile = { ...(out.profile || {}), updatedAt: now };
  } else if (curStamp && out.profile && nextStamp < curStamp) {
    out.profile = { ...out.profile, updatedAt: curStamp };
  }
  return out;
}

export function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      const shaped = ensureShape(parsed);
      if (shaped) return reconcileStreak(shaped);
    }
  } catch (err) {
    console.warn('Meadow: could not read saved planner, starting with a sample week.', err);
  }
  return createSeedState();
}

export function saveState(state) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch (err) {
    console.warn('Meadow: could not save planner.', err);
    return false;
  }
}

export function importStateFromBackup(parsed) {
  const candidate = parsed?.app === 'meadow' && parsed?.state ? parsed.state : parsed;
  if (!candidate || typeof candidate !== 'object') return null;
  if (!Array.isArray(candidate.tasks) && !Array.isArray(candidate.habits) && !Array.isArray(candidate.workouts)) return null;
  const shaped = ensureShape(candidate);
  return shaped ? reconcileStreak(shaped) : null;
}
