// i18n: list
/** All values run from -100 to 100 or 0 to 100; 0 leaves the picture untouched. */
export const ZERO = {
  light: 0,
  contrast: 0,
  shadows: 0,
  highlights: 0,
  color: 0,
  warmth: 0,
  tint: 0,
  fade: 0,
  sharp: 0,
  blur: 0,
  vignette: 0,
  grain: 0,
  mono: 0,
};
export type Adjust = typeof ZERO;
export const FILTERS: Record<string, Partial<Adjust>> = {
  Original: {},
  Clear: { light: 8, contrast: 14, color: 12, shadows: 14, sharp: 18 },
  Golden: { warmth: 34, light: 5, contrast: 6, color: 8, fade: 10 },
  Coast: { warmth: -24, light: 8, color: -6, highlights: -14, fade: 8 },
  Film: { contrast: 10, fade: 30, color: -14, warmth: 10, grain: 24, vignette: 18 },
  Vivid: { color: 42, contrast: 20, sharp: 12 },
  Dusk: { light: -10, warmth: 16, tint: 16, contrast: 14, vignette: 34 },
  Forest: { tint: -18, warmth: 6, color: 6, shadows: -10, fade: 12 },
  Mono: { mono: 100, contrast: 14 },
  Noir: { mono: 100, contrast: 46, light: -6, vignette: 40, grain: 14 },
  Sepia: { mono: 100, warmth: 48, fade: 16, contrast: 6 },
  Soft: { contrast: -16, light: 10, shadows: 22, blur: 4, fade: 12 },
};
const lum = (r: number, g: number, b: number) => 0.299 * r + 0.587 * g + 0.114 * b;
export function adjust(px: Uint8ClampedArray, w: number, h: number, a: Adjust): void {
  if (a.blur > 0) blur(px, w, h, Math.max(1, Math.round((a.blur / 100) * Math.max(w, h) * 0.025)));
  const curve = new Float32Array(256);
  const k = a.contrast >= 0 ? 1 + a.contrast / 70 : 1 + a.contrast / 140;
  for (let i = 0; i < 256; i++) {
    let v = i / 255;
    v = v ** (2 ** (-a.light / 80));
    v += (a.shadows / 260) * (1 - v) ** 3 * v * 6;
    v += (a.highlights / 260) * v ** 3 * (1 - v) * 6;
    v = (v - 0.5) * k + 0.5;
    v = v * (1 - a.fade / 420) + a.fade / 700;
    curve[i] = v * 255;
  }
  const sat = a.color >= 0 ? 1 + a.color / 70 : 1 + a.color / 100;
  const [wr, wb] = [a.warmth * 0.42, -a.warmth * 0.42];
  const tg = -a.tint * 0.3;
  const m = a.mono / 100;
  const vig = a.vignette / 100;
  let seed = 7;
  for (let y = 0, i = 0; y < h; y++) {
    const dy = (y / h - 0.5) * 2;
    for (let x = 0; x < w; x++, i += 4) {
      let r = curve[px[i]];
      let g = curve[px[i + 1]];
      let b = curve[px[i + 2]];
      let l = lum(r, g, b);
      if (m) ((r += (l - r) * m), (g += (l - g) * m), (b += (l - b) * m));
      if (sat !== 1) ((r = l + (r - l) * sat), (g = l + (g - l) * sat), (b = l + (b - l) * sat));
      r += wr;
      b += wb;
      g += tg;
      if (vig) {
        const dx = (x / w - 0.5) * 2;
        const f = 1 - vig * Math.max(0, (dx * dx + dy * dy) * 0.62 - 0.22);
        ((r *= f), (g *= f), (b *= f));
      }
      if (a.grain) {
        seed = (seed * 16807) % 2147483647;
        l = (seed / 2147483647 - 0.5) * a.grain * 0.7;
        ((r += l), (g += l), (b += l));
      }
      px[i] = r;
      px[i + 1] = g;
      px[i + 2] = b;
    }
  }
  if (a.sharp > 0) sharpen(px, w, h, a.sharp / 90);
}
function blur(px: Uint8ClampedArray, w: number, h: number, r: number): void {
  // Three box passes look like a Gaussian and cost the same whatever the radius.
  const tmp = new Float32Array(Math.max(w, h));
  const line = (start: number, step: number, n: number) => {
    for (let c = 0; c < 3; c++) {
      let sum = 0;
      const at = (i: number) => px[start + Math.max(0, Math.min(n - 1, i)) * step + c];
      for (let i = -r; i <= r; i++) sum += at(i);
      for (let i = 0; i < n; i++) {
        tmp[i] = sum / (2 * r + 1);
        sum += at(i + r + 1) - at(i - r);
      }
      for (let i = 0; i < n; i++) px[start + i * step + c] = tmp[i];
    }
  };
  for (let pass = 0; pass < 3; pass++) {
    for (let y = 0; y < h; y++) line(y * w * 4, 4, w);
    for (let x = 0; x < w; x++) line(x * 4, w * 4, h);
  }
}
function sharpen(px: Uint8ClampedArray, w: number, h: number, k: number): void {
  const s = px.slice();
  for (let y = 1; y < h - 1; y++)
    for (let x = 1; x < w - 1; x++) {
      const i = (y * w + x) * 4;
      for (let c = 0; c < 3; c++)
        px[i + c] =
          s[i + c] +
          k * (4 * s[i + c] - s[i + c - 4] - s[i + c + 4] - s[i + c - w * 4] - s[i + c + w * 4]) * 0.5;
    }
}
export interface Shape {
  /** Quarter turns clockwise. */
  turn: number;
  flipX: boolean;
  flipY: boolean;
  /** Degrees, -15 to 15. */
  tilt: number;
  /** Kept area, as fractions of the turned picture. */
  crop: { x: number; y: number; w: number; h: number };
}
export const PLAIN: Shape = {
  turn: 0,
  flipX: false,
  flipY: false,
  tilt: 0,
  crop: { x: 0, y: 0, w: 1, h: 1 },
};
export const turned = (w: number, h: number, s: Shape): [number, number] => (s.turn % 2 ? [h, w] : [w, h]);
/** Draws the turned, straightened (and optionally cropped) picture with its longest side at most `max`. */
export function shape(
  img: CanvasImageSource & { width: number; height: number },
  s: Shape,
  max: number,
  cropped: boolean,
): HTMLCanvasElement {
  const [tw, th] = turned(img.width, img.height, s);
  const c = cropped ? s.crop : PLAIN.crop;
  const [cw, ch] = [tw * c.w, th * c.h];
  const k = Math.min(1, max / Math.max(cw, ch));
  const out = document.createElement('canvas');
  out.width = Math.max(1, Math.round(cw * k));
  out.height = Math.max(1, Math.round(ch * k));
  const g = out.getContext('2d', { willReadFrequently: true })!;
  g.imageSmoothingQuality = 'high';
  g.scale(k, k);
  g.translate(tw / 2 - c.x * tw, th / 2 - c.y * th);
  const a = (s.tilt * Math.PI) / 180;
  // Enlarge just enough that straightening leaves no empty corners.
  const cover = Math.cos(Math.abs(a)) + Math.sin(Math.abs(a)) * Math.max(tw / th, th / tw);
  g.rotate(a);
  g.scale(cover, cover);
  g.scale(s.flipX ? -1 : 1, s.flipY ? -1 : 1);
  g.rotate((s.turn * Math.PI) / 2);
  g.drawImage(img, -img.width / 2, -img.height / 2);
  return out;
}
