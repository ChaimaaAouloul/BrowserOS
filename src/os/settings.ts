import { create } from 'zustand';
import { LANGUAGES, type Language } from '@/i18n';
import { THEMES, themeById, themeVars } from './themes';
import { clamp } from './util';

export type Wallpaper =
  | { kind: 'builtin'; id: string }
  | { kind: 'file'; fileId: string }
  | { kind: 'studio'; style: string; colors: string[]; seed: number; detail: number };

export interface WidgetPlacement {
  id: string;
  type: string;
  x: number;
  y: number;
}

export interface Settings {
  /** 'auto' follows the browser. A change needs a reload. */
  lang: 'auto' | Language;
  theme: string;
  accent: string | null;
  wallpaper: Wallpaper;
  bar: 'dock' | 'taskbar';
  barSide: 'bottom' | 'left' | 'right';
  barSize: number;
  barAutoHide: boolean;
  magnify: boolean;
  iconSize: 's' | 'm' | 'l';
  showDesktopIcons: boolean;
  /** 0 = opaque panels, 60 = very see-through. */
  transparency: number;
  winButtons: 'left' | 'right';
  fontScale: number;
  sounds: boolean;
  volume: number;
  motion: 'full' | 'reduced';
  highFocus: boolean;
  pinned: string[];
  desktopApps: string[];
  iconPos: Record<string, [number, number]>;
  widgets: WidgetPlacement[];
  hour12: boolean;
  weekStart: 0 | 1;
  onboarded: boolean;
  restoreSession: boolean;
  userName: string;
}

export const DEFAULTS: Settings = {
  lang: 'auto',
  theme: 'daylight',
  accent: null,
  wallpaper: { kind: 'builtin', id: 'ridgeline' },
  bar: 'dock',
  barSide: 'bottom',
  barSize: 48,
  barAutoHide: false,
  magnify: true,
  iconSize: 'm',
  showDesktopIcons: true,
  transparency: 22,
  winButtons: 'right',
  fontScale: 1,
  sounds: false,
  volume: 0.5,
  motion: 'full',
  highFocus: false,
  pinned: ['files', 'notes', 'calendar', 'tasks', 'paint', 'music', 'solitaire', 'cozy-room', 'settings'],
  desktopApps: ['files', 'documents', 'paint', 'chess', 'solar-system', 'cozy-room', 'trash'],
  iconPos: {},
  widgets: [
    { id: 'w-clock', type: 'clock', x: -32, y: 32 },
    { id: 'w-calendar', type: 'calendar', x: -32, y: 178 },
  ],
  hour12: false,
  weekStart: 1,
  onboarded: false,
  restoreSession: true,
  userName: '',
};

const KEY = 'browseros.settings';
const HEX = /^#[0-9a-f]{6}$/i;
const ID = /^[a-z0-9-]{1,60}$/i;

/** Accept only known keys with sane values. Used for stored settings, imported themes and backups. */
export function sanitizeSettings(raw: unknown): Partial<Settings> {
  if (!raw || typeof raw !== 'object') return {};
  const r = raw as Record<string, unknown>;
  const out: Partial<Settings> = {};
  const pick = <K extends keyof Settings>(
    k: K,
    ok: (v: unknown) => boolean,
    map?: (v: never) => Settings[K],
  ) => {
    if (k in r && ok(r[k])) out[k] = map ? map(r[k] as never) : (r[k] as Settings[K]);
  };
  const oneOf =
    (...o: unknown[]) =>
    (v: unknown) =>
      o.includes(v);
  const bool = (v: unknown) => typeof v === 'boolean';
  const num = (v: unknown) => typeof v === 'number' && Number.isFinite(v);
  const ids = (v: unknown) =>
    Array.isArray(v) && v.length < 300 && v.every((x) => typeof x === 'string' && ID.test(x));
  const pair = (v: unknown) => Array.isArray(v) && v.length === 2 && v.every(num);

  pick('lang', oneOf('auto', ...Object.keys(LANGUAGES)));
  pick('theme', (v) => THEMES.some((t) => t.id === v));
  pick('accent', (v) => v === null || (typeof v === 'string' && HEX.test(v)));
  pick('wallpaper', isWallpaper);
  pick('bar', oneOf('dock', 'taskbar'));
  pick('barSide', oneOf('bottom', 'left', 'right'));
  pick('barSize', num, (v: number) => clamp(v, 32, 72));
  pick('barAutoHide', bool);
  pick('magnify', bool);
  pick('iconSize', oneOf('s', 'm', 'l'));
  pick('showDesktopIcons', bool);
  pick('transparency', num, (v: number) => clamp(v, 0, 60));
  pick('winButtons', oneOf('left', 'right'));
  pick('fontScale', num, (v: number) => clamp(v, 0.85, 1.5));
  pick('sounds', bool);
  pick('volume', num, (v: number) => clamp(v, 0, 1));
  pick('motion', oneOf('full', 'reduced'));
  pick('highFocus', bool);
  pick('pinned', ids);
  pick('desktopApps', ids);
  pick('iconPos', (v) => !!v && typeof v === 'object' && !Array.isArray(v) && Object.values(v).every(pair));
  pick(
    'widgets',
    (v) =>
      Array.isArray(v) &&
      v.length <= 40 &&
      v.every((w) => w && ID.test(String(w.id)) && ID.test(String(w.type)) && num(w.x) && num(w.y)),
    (v: WidgetPlacement[]) => v.map(({ id, type, x, y }) => ({ id, type, x, y })),
  );
  pick('hour12', bool);
  pick('weekStart', oneOf(0, 1));
  pick('onboarded', bool);
  pick('restoreSession', bool);
  pick(
    'userName',
    (v) => typeof v === 'string',
    (v: string) => v.slice(0, 40),
  );
  return out;
}

function isWallpaper(v: unknown): boolean {
  if (!v || typeof v !== 'object') return false;
  const w = v as Record<string, unknown>;
  if (w.kind === 'builtin') return typeof w.id === 'string' && ID.test(w.id);
  if (w.kind === 'file') return typeof w.fileId === 'string' && ID.test(w.fileId);
  return (
    w.kind === 'studio' &&
    typeof w.style === 'string' &&
    ID.test(w.style) &&
    Array.isArray(w.colors) &&
    w.colors.length >= 2 &&
    w.colors.length <= 8 &&
    w.colors.every((c) => typeof c === 'string' && HEX.test(c)) &&
    Number.isFinite(w.seed) &&
    Number.isFinite(w.detail)
  );
}

function load(): Settings {
  try {
    return { ...DEFAULTS, ...sanitizeSettings(JSON.parse(localStorage.getItem(KEY) ?? '{}')) };
  } catch {
    return DEFAULTS;
  }
}

export const useSettings = create<Settings>(load);
export const settings = () => useSettings.getState();
export const setSettings = (patch: Partial<Settings>) => useSettings.setState(patch);

/** Switching theme brings its matching wallpaper and bar style, and drops a custom accent. */
export function applyTheme(id: string): void {
  const t = themeById(id);
  setSettings({
    theme: t.id,
    accent: null,
    wallpaper: { kind: 'builtin', id: t.wallpaper },
    bar: t.bar,
    barSide: 'bottom',
    winButtons: 'right',
  });
}

export function paintTheme(s: Settings): void {
  const t = themeById(s.theme);
  const root = document.documentElement;
  for (const [k, v] of Object.entries(themeVars(t, s.accent))) root.style.setProperty(k, v);
  root.style.setProperty('--see-through', `${s.transparency}%`);
  root.style.fontSize = `${16 * s.fontScale}px`;
  root.style.colorScheme = t.dark ? 'dark' : 'light';
  root.dataset.theme = t.id;
  root.dataset.chrome = t.chrome;
  root.dataset.dark = String(t.dark);
  root.dataset.motion = s.motion;
  root.dataset.focus = s.highFocus || t.id === 'contrast' ? 'high' : 'normal';
}

if (typeof document !== 'undefined') {
  paintTheme(settings());
  useSettings.subscribe((s) => {
    paintTheme(s);
    try {
      localStorage.setItem(KEY, JSON.stringify(s));
    } catch {
      /* Storage blocked: settings last until the tab closes. */
    }
  });
  addEventListener('storage', (e) => {
    if (e.key === KEY && e.newValue) useSettings.setState(load());
  });
}

/* Shareable looks: only appearance, never files, names or app data. */
export const LOOK_KEYS = [
  'theme',
  'accent',
  'wallpaper',
  'bar',
  'barSide',
  'barSize',
  'magnify',
  'iconSize',
  'transparency',
  'winButtons',
  'fontScale',
  'widgets',
  'pinned',
] as const satisfies (keyof Settings)[];

export function exportLook(name: string, s: Settings = settings()): string {
  const look: Record<string, unknown> = {};
  for (const k of LOOK_KEYS) look[k] = s[k];
  // A photo from the user's files is personal: share the theme's own wallpaper instead.
  if (s.wallpaper.kind === 'file') look.wallpaper = { kind: 'builtin', id: themeById(s.theme).wallpaper };
  return JSON.stringify({ format: 'browseros-look', version: 1, name: name.slice(0, 60), look }, null, 2);
}
export function parseLook(text: string): { name: string; look: Partial<Settings> } {
  let raw: { format?: unknown; version?: unknown; name?: unknown; look?: unknown };
  try {
    raw = JSON.parse(text);
  } catch {
    throw new Error('This is not a BrowserOS theme file.');
  }
  if (raw?.format !== 'browseros-look' || raw.version !== 1)
    throw new Error('This is not a BrowserOS theme file.');
  const clean = sanitizeSettings(raw.look);
  const look = Object.fromEntries(
    LOOK_KEYS.filter((k) => k in clean).map((k) => [k, clean[k]]),
  ) as Partial<Settings>;
  if (look.wallpaper?.kind === 'file') delete look.wallpaper;
  if (!look.theme) throw new Error('This theme file is missing its theme.');
  return { name: typeof raw.name === 'string' ? raw.name.slice(0, 60) : 'Imported theme', look };
}
export const lookToHash = (json: string) =>
  '#look=' +
  btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(JSON.parse(json)))))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
export function lookFromHash(hash: string): { name: string; look: Partial<Settings> } | null {
  const m = /^#look=([\w-]{1,20000})$/.exec(hash);
  if (!m) return null;
  try {
    const bin = atob(m[1].replace(/-/g, '+').replace(/_/g, '/'));
    return parseLook(new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0))));
  } catch {
    return null;
  }
}

export interface Preset {
  id: string;
  name: string;
  blurb: string;
  look: Partial<Settings>;
}
const w = (type: string, x: number, y: number): WidgetPlacement => ({ id: `w-${type}`, type, x, y });
export const PRESETS: Preset[] = [
  {
    id: 'everyday',
    name: 'Everyday',
    blurb: 'A mountain view that follows your day',
    look: { theme: 'daylight', pinned: DEFAULTS.pinned, widgets: DEFAULTS.widgets },
  },
  {
    id: 'cozy',
    name: 'Cozy study',
    blurb: 'Rain on the window, one task at a time',
    look: {
      theme: 'cozy',
      pinned: [
        'notes',
        'journal',
        'pomodoro',
        'ambient',
        'cozy-room',
        'ebook',
        'flashcards',
        'tasks',
        'files',
      ],
      widgets: [w('clock', -32, 32), w('pomodoro', -32, 178), w('sounds', -32, 330)],
    },
  },
  {
    id: 'retro',
    name: 'Retro computing',
    blurb: 'It is 1995 and you have a new PC',
    look: {
      theme: 'retro95',
      pinned: ['files', 'paint', 'minesweeper', 'solitaire', 'documents', 'calculator'],
      widgets: [],
    },
  },
  {
    id: 'gamer',
    name: 'Gamer',
    blurb: 'Every game one click away',
    look: {
      theme: 'cyberpunk',
      pinned: [
        'chess',
        'blocks',
        'snake',
        'g2048',
        'breakout',
        'sudoku',
        'pong',
        'pet',
        'app-store',
        'settings',
      ],
      widgets: [w('clock', -32, 32), w('scores', -32, 178)],
    },
  },
  {
    id: 'artist',
    name: 'Artist',
    blurb: 'Paint, pixels, posters and sound',
    look: {
      theme: 'nature',
      pinned: [
        'paint',
        'pixel-art',
        'photo-editor',
        'poster',
        'collage',
        'wallpaper-studio',
        'piano',
        'drums',
        'gallery',
        'files',
      ],
      widgets: [w('clock', -32, 32), w('photo', -32, 178)],
    },
  },
  {
    id: 'minimal',
    name: 'Minimal',
    blurb: 'White space and the essentials',
    look: {
      theme: 'minimal',
      pinned: ['files', 'notes', 'calendar', 'tasks', 'calculator', 'settings'],
      widgets: [w('clock', -32, 32)],
    },
  },
];
export function applyPreset(id: string): void {
  const p = PRESETS.find((x) => x.id === id);
  if (!p) return;
  applyTheme(p.look.theme!);
  setSettings(p.look);
}
