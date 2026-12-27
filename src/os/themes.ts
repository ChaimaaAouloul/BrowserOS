export type Chrome = 'soft' | 'bevel' | 'gloss' | 'line' | 'pixel';

export interface Theme {
  id: string;
  name: string;
  blurb: string;
  dark: boolean;
  chrome: Chrome;
  font: string;
  wallpaper: string;
  bar: 'dock' | 'taskbar';
  /** surface, sunken, raised, fg, muted, line, accent, onAccent */
  colors: [string, string, string, string, string, string, string, string];
  /** Panels: dock, bars, menus. Defaults to the surface colour. */
  panel?: string;
  panelFg?: string;
  /** Active title bar background and text, when it differs from the panel. */
  title?: [string, string];
  radius: number;
  winRadius: number;
  iconRadius: string;
  shadow?: string;
}

const ONEST = "'Onest Variable', system-ui, sans-serif";
const SOFT = '0 1px 2px rgb(0 0 0 / .16), 0 18px 48px -12px rgb(0 0 0 / .42)';

export const THEMES: Theme[] = [
  {
    id: 'daylight',
    name: 'Daylight',
    blurb: 'Clear and calm. The BrowserOS default.',
    dark: false,
    chrome: 'soft',
    font: ONEST,
    wallpaper: 'ridgeline',
    bar: 'dock',
    radius: 7,
    winRadius: 11,
    iconRadius: '24%',
    colors: ['#fbfcfb', '#eff3f2', '#e2e9e7', '#14262b', '#506368', '#d3dcda', '#0d6a6e', '#ffffff'],
  },
  {
    id: 'midnight',
    name: 'Midnight',
    blurb: 'Deep ink for late hours.',
    dark: true,
    chrome: 'soft',
    font: ONEST,
    wallpaper: 'ridgeline-night',
    bar: 'dock',
    radius: 7,
    winRadius: 11,
    iconRadius: '24%',
    colors: ['#15202a', '#0f1820', '#243240', '#e8eef1', '#9db0ba', '#2b3b48', '#7cc4c0', '#08201f'],
  },
  {
    id: 'glass',
    name: 'Modern Glass',
    blurb: 'Light passes through every panel.',
    dark: false,
    chrome: 'soft',
    font: ONEST,
    wallpaper: 'lagoon',
    bar: 'dock',
    radius: 10,
    winRadius: 16,
    iconRadius: '28%',
    colors: ['#f6fafc', '#e8f0f4', '#d8e5eb', '#10232e', '#4a606c', '#cbdae1', '#1766a6', '#ffffff'],
  },
  {
    id: 'minimal',
    name: 'Minimal Light',
    blurb: 'White, one line, nothing else.',
    dark: false,
    chrome: 'line',
    font: ONEST,
    wallpaper: 'paper',
    bar: 'dock',
    radius: 4,
    winRadius: 6,
    iconRadius: '18%',
    colors: ['#ffffff', '#f6f6f5', '#ebebe9', '#1b1b1a', '#62625f', '#dededb', '#1b1b1a', '#ffffff'],
    shadow: '0 12px 32px -16px rgb(0 0 0 / .28)',
  },
  {
    id: 'retro95',
    name: 'Retro 95',
    blurb: 'Grey bevels and a very serious taskbar.',
    dark: false,
    chrome: 'bevel',
    font: "Tahoma, 'MS Sans Serif', Arimo, 'Liberation Sans', sans-serif",
    wallpaper: 'teal',
    bar: 'taskbar',
    radius: 0,
    winRadius: 0,
    iconRadius: '0',
    colors: ['#ffffff', '#c6c6c6', '#c6c6c6', '#000000', '#3d3d3d', '#8a8a8a', '#0a246a', '#ffffff'],
    panel: '#c6c6c6',
    title: ['#0a246a', '#ffffff'],
    shadow: 'none',
  },
  {
    id: 'retro2000',
    name: 'Retro 2000',
    blurb: 'Glossy blue bars over a green hill.',
    dark: false,
    chrome: 'gloss',
    font: "'Trebuchet MS', Tahoma, 'Fira Sans', sans-serif",
    wallpaper: 'meadow',
    bar: 'taskbar',
    radius: 4,
    winRadius: 8,
    iconRadius: '14%',
    colors: ['#ffffff', '#ece9d8', '#dfdac3', '#0f1b33', '#4c5570', '#b9b49c', '#1f56c4', '#ffffff'],
    panel: '#245edb',
    panelFg: '#ffffff',
    title: ['#1c5bd6', '#ffffff'],
  },
  {
    id: 'cyberpunk',
    name: 'Cyberpunk',
    blurb: 'Acid yellow over a rain-soaked city.',
    dark: true,
    chrome: 'line',
    font: "'Chakra Petch', sans-serif",
    wallpaper: 'night-city',
    bar: 'dock',
    radius: 0,
    winRadius: 0,
    iconRadius: '0',
    colors: ['#12131a', '#0b0c11', '#23252f', '#f3f1df', '#a5a69b', '#3a3c30', '#f5e642', '#12131a'],
    title: ['#f5e642', '#12131a'],
  },
  {
    id: 'pixel',
    name: 'Pixel Art',
    blurb: 'Chunky borders, sixteen-colour soul.',
    dark: false,
    chrome: 'pixel',
    font: "'Pixelify Sans Variable', monospace",
    wallpaper: 'pixel-valley',
    bar: 'taskbar',
    radius: 0,
    winRadius: 0,
    iconRadius: '0',
    colors: ['#fff7e4', '#f1e0bd', '#e6cd9b', '#33273b', '#67516a', '#33273b', '#a63a4c', '#fff7e4'],
    title: ['#4b7a56', '#fff7e4'],
    shadow: '6px 6px 0 rgb(51 39 59 / .45)',
  },
  {
    id: 'cozy',
    name: 'Cozy Pastel',
    blurb: 'Soft wool, warm milk, slow music.',
    dark: false,
    chrome: 'soft',
    font: "'Nunito Variable', sans-serif",
    wallpaper: 'window-seat',
    bar: 'dock',
    radius: 12,
    winRadius: 18,
    iconRadius: '34%',
    colors: ['#fffaf6', '#f8ece6', '#f0ddd5', '#4a3438', '#735659', '#ead5cd', '#a84f64', '#ffffff'],
  },
  {
    id: 'neon',
    name: 'Neon',
    blurb: 'Dark room, bright signs.',
    dark: true,
    chrome: 'line',
    font: "'Space Grotesk Variable', sans-serif",
    wallpaper: 'neon-signs',
    bar: 'dock',
    radius: 8,
    winRadius: 10,
    iconRadius: '24%',
    colors: ['#0e0e14', '#08080c', '#1f1f2a', '#f4f6fb', '#a3a7b8', '#33354a', '#39f3b0', '#04150f'],
  },
  {
    id: 'nature',
    name: 'Nature',
    blurb: 'Moss, bark and morning fog.',
    dark: false,
    chrome: 'soft',
    font: ONEST,
    wallpaper: 'forest',
    bar: 'dock',
    radius: 8,
    winRadius: 12,
    iconRadius: '30%',
    colors: ['#fafaf2', '#eef0e0', '#dfe4cb', '#23301f', '#56644d', '#d2d9bd', '#3f6b34', '#ffffff'],
  },
  {
    id: 'space',
    name: 'Space',
    blurb: 'Quiet, very large, full of stars.',
    dark: true,
    chrome: 'soft',
    font: "'Space Grotesk Variable', sans-serif",
    wallpaper: 'orbit',
    bar: 'dock',
    radius: 8,
    winRadius: 12,
    iconRadius: '50%',
    colors: ['#11141c', '#0a0c12', '#222734', '#eceef4', '#a0a7b8', '#2c3240', '#e8a35c', '#1d1206'],
  },
  {
    id: 'mono',
    name: 'Monochrome',
    blurb: 'Ink on paper. Even the icons.',
    dark: false,
    chrome: 'line',
    font: ONEST,
    wallpaper: 'contour',
    bar: 'dock',
    radius: 2,
    winRadius: 3,
    iconRadius: '10%',
    colors: ['#ffffff', '#f2f2f2', '#e3e3e3', '#0a0a0a', '#555555', '#c9c9c9', '#0a0a0a', '#ffffff'],
  },
  {
    id: 'terminal',
    name: 'Terminal Green',
    blurb: 'Phosphor and patience.',
    dark: true,
    chrome: 'line',
    font: "'VT323', monospace",
    wallpaper: 'phosphor',
    bar: 'taskbar',
    radius: 0,
    winRadius: 0,
    iconRadius: '0',
    colors: ['#04120a', '#020a05', '#0c2a18', '#6cf5a0', '#4cc27c', '#1c5a36', '#6cf5a0', '#04120a'],
  },
  {
    id: 'solarized',
    name: 'Solarized',
    blurb: 'Balanced tones for long sessions.',
    dark: false,
    chrome: 'soft',
    font: ONEST,
    wallpaper: 'dunes',
    bar: 'dock',
    radius: 6,
    winRadius: 9,
    iconRadius: '22%',
    colors: ['#fdf6e3', '#eee8d5', '#e3dcc4', '#073642', '#486068', '#d8d0b6', '#19659a', '#ffffff'],
  },
  {
    id: 'contrast',
    name: 'High Contrast',
    blurb: 'Maximum legibility, thick focus rings.',
    dark: true,
    chrome: 'line',
    font: ONEST,
    wallpaper: 'black',
    bar: 'taskbar',
    radius: 4,
    winRadius: 4,
    iconRadius: '16%',
    colors: ['#000000', '#000000', '#1c1c1c', '#ffffff', '#f0f0f0', '#ffffff', '#ffe600', '#000000'],
  },
];

export const themeById = (id: string): Theme => THEMES.find((t) => t.id === id) ?? THEMES[0];

export const ACCENTS = [
  '#0d6a6e',
  '#1d5fae',
  '#5a4bb0',
  '#9c3d7a',
  '#b3392f',
  '#b0540f',
  '#7a6200',
  '#3f6b34',
  '#3b4a54',
];

const channel = (v: number) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
export function luminance(hex: string): number {
  const n = parseInt(hex.slice(1), 16);
  return (
    0.2126 * channel(((n >> 16) & 255) / 255) +
    0.7152 * channel(((n >> 8) & 255) / 255) +
    0.0722 * channel((n & 255) / 255)
  );
}
export const contrast = (a: string, b: string) => {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};
export const readableOn = (bg: string) =>
  contrast(bg, '#ffffff') >= contrast(bg, '#101418') ? '#ffffff' : '#101418';

/** CSS custom properties for a theme. */
export function themeVars(t: Theme, accent: string | null): Record<string, string> {
  const [surface, sunken, raised, fg, muted, line, ownAccent, onAccent] = t.colors;
  const panel = t.panel ?? surface;
  return {
    '--surface': surface,
    '--sunken': sunken,
    '--raised': raised,
    '--fg': fg,
    '--muted': muted,
    '--line': line,
    '--accent': accent ?? ownAccent,
    '--on-accent': accent ? readableOn(accent) : onAccent,
    '--panel-solid': panel,
    '--panel-fg': t.panelFg ?? fg,
    '--title-bg': accent && t.title ? accent : (t.title?.[0] ?? 'transparent'),
    '--title-fg': accent && t.title ? readableOn(accent) : (t.title?.[1] ?? fg),
    '--radius': `${t.radius}px`,
    '--win-radius': `${t.winRadius}px`,
    '--icon-radius': t.iconRadius,
    '--win-shadow': t.shadow ?? SOFT,
    '--font-ui': t.font.replace(', ', ", 'Vazirmatn Variable', "),
  };
}
