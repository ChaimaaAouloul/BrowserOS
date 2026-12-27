import { __loc, tr } from '@/i18n';
export const uid = () => crypto.randomUUID().replace(/-/g, '').slice(0, 16);
export const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ');

export function formatBytes(n: number): string {
  if (n < 1000) return `${n}${tr(' B')}`;
  const u = ['KB', 'MB', 'GB', 'TB'].map(tr);
  let i = -1;
  do {
    n /= 1000;
    i++;
  } while (n >= 999.5 && i < u.length - 1);
  return `${(n < 10 ? Number(n.toFixed(1)) : Math.round(n)).toLocaleString(__loc() ?? 'en', { minimumFractionDigits: n < 10 ? 1 : 0 })} ${u[i]}`;
}

/** Local calendar day as YYYY-MM-DD (never UTC, so "today" is the user's today). */
export function dayKey(d: Date = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
export function fromDayKey(k: string): Date {
  const [y, m, d] = k.split('-').map(Number);
  return new Date(y, m - 1, d);
}
export function addDays(d: Date, n: number): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
}

/** Small, fast, seedable PRNG (mulberry32). Not for secrets. */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function shuffle<T>(list: readonly T[], random: () => number = Math.random): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function downloadBlob(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

export const canvasBlob = (c: HTMLCanvasElement, type = 'image/png', quality?: number) =>
  new Promise<Blob>((ok, no) =>
    c.toBlob(
      (b) => (b ? ok(b) : no(new Error('This image is too large for the browser to export'))),
      type,
      quality,
    ),
  );

export async function loadImage(src: Blob | string): Promise<HTMLImageElement> {
  const url = typeof src === 'string' ? src : URL.createObjectURL(src);
  const img = new Image();
  img.src = url;
  try {
    await img.decode();
  } catch {
    throw new Error('This image could not be read. It may be damaged or in an unsupported format.');
  } finally {
    if (typeof src !== 'string') setTimeout(() => URL.revokeObjectURL(url), 10_000);
  }
  return img;
}

export const splitName = (name: string): [string, string] => {
  const i = name.lastIndexOf('.');
  return i > 0 ? [name.slice(0, i), name.slice(i)] : [name, ''];
};

export const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);
export const prefersReducedMotion = () =>
  document.documentElement.dataset.motion === 'reduced' ||
  matchMedia('(prefers-reduced-motion: reduce)').matches;
/** Direction of a text drawn on a canvas, from its first letter. */
export const textDir = (s = ''): 'rtl' | 'ltr' =>
  /[\u0590-\u08ff\ufb1d-\ufefc]/.test(/\p{L}/u.exec(s)?.[0] ?? '') ? 'rtl' : 'ltr';

/** For searching: no capitals, no accents. "ete" finds "Été", and "احمد" finds "أحمد". */
export const fold = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\p{M}\u0640]/gu, '')
    .replace(/œ/g, 'oe')
    .replace(/æ/g, 'ae')
    .replace(/ß/g, 'ss')
    .replace(/ø/g, 'o')
    .replace(/ı/g, 'i')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي');
/** Does the text hold every word of the search? */
export const matches = (text: string, query: string) => {
  const t = fold(text);
  return fold(query)
    .split(/\s+/)
    .every((w) => t.includes(w));
};

/** Digits of Arabic, Persian and Hindi keyboards as 0 to 9, with their decimal signs. */
export const latinDigits = (s: string) =>
  s
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x6f0))
    .replace(/[०-९]/g, (d) => String(d.charCodeAt(0) - 0x966))
    .replace(/٫/g, '.')
    .replace(/٬/g, ',');
/**
 * A number as people write it: "1 234,5", "1,234.5", "1.234,5", "١٢٫٥". NaN when it is none.
 * "1,234" alone can be read in two ways: `comma` says that a comma starts the decimals.
 */
export function readNumber(text: string, comma = false): number {
  let t = latinDigits(text)
    .replace(/[\s'’]/g, '')
    .replace(/^[−–]/, '-');
  if (!t) return NaN;
  const [c, p] = [t.lastIndexOf(','), t.lastIndexOf('.')];
  if (c >= 0 && p >= 0) t = c > p ? t.replace(/\./g, '').replace(',', '.') : t.replace(/,/g, '');
  else if (/^-?\d{1,3}(,\d{3}){2,}$/.test(t) || (!comma && /^-?\d{1,3},\d{3}$/.test(t)))
    t = t.replace(/,/g, '');
  else if (/^-?\d{1,3}(\.\d{3}){2,}$/.test(t)) t = t.replace(/\./g, '');
  else t = t.replace(',', '.');
  return Number(t);
}
/** Does the language of the interface write 1,5 and not 1.5? */
export const commaDecimals = (locale?: string) => (1.5).toLocaleString(locale).includes(',');
