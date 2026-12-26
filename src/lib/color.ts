export type Rgb = [number, number, number];
export const toRgb = (hex: string): Rgb => {
  const h = hex.replace('#', '');
  const f = h.length === 3 ? [...h].map((c) => c + c).join('') : h;
  const n = parseInt(f.slice(0, 6), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
export const toHex = (c: readonly number[]) =>
  `#${c
    .slice(0, 3)
    .map((v) =>
      Math.max(0, Math.min(255, Math.round(v)))
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`;
export function rgbToHsl([r, g, b]: Rgb): Rgb {
  const [x, y, z] = [r / 255, g / 255, b / 255];
  const max = Math.max(x, y, z);
  const min = Math.min(x, y, z);
  const l = (max + min) / 2;
  const d = max - min;
  if (!d) return [0, 0, l * 100];
  const s = d / (1 - Math.abs(2 * l - 1));
  const h = max === x ? ((y - z) / d + 6) % 6 : max === y ? (z - x) / d + 2 : (x - y) / d + 4;
  return [h * 60, s * 100, l * 100];
}
export function hslToRgb([h, s, l]: Rgb): Rgb {
  const f = (n: number) => {
    const k = (n + (((h % 360) + 360) % 360) / 30) % 12;
    return (
      255 * (l / 100 - (s / 100) * Math.min(l / 100, 1 - l / 100) * Math.max(-1, Math.min(k - 3, 9 - k, 1)))
    );
  };
  return [f(0), f(8), f(4)];
}
export function rgbToCmyk([r, g, b]: Rgb): [number, number, number, number] {
  const k = 1 - Math.max(r, g, b) / 255;
  if (k === 1) return [0, 0, 0, 100];
  const f = (v: number) => Math.round(((1 - v / 255 - k) / (1 - k)) * 100);
  return [f(r), f(g), f(b), Math.round(k * 100)];
}
const lum = (hex: string) => {
  const [r, g, b] = toRgb(hex).map((v) => {
    const c = v / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
/** WCAG contrast ratio, 1 to 21. */
export function contrast(a: string, b: string): number {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}
/** Main colours of an image (RGBA pixels), by splitting the widest group of colours again and again. */
export function palette(px: Uint8ClampedArray, count: number): string[] {
  let boxes: Rgb[][] = [[]];
  for (let i = 0; i < px.length; i += 4) if (px[i + 3] > 200) boxes[0].push([px[i], px[i + 1], px[i + 2]]);
  if (!boxes[0].length) return [];
  /** Widest channel of a group: [range, channel, middle]. */
  const spread = (b: Rgb[]) =>
    [0, 1, 2]
      .map((c) => {
        let [lo, hi] = [255, 0];
        for (const p of b) ((lo = Math.min(lo, p[c])), (hi = Math.max(hi, p[c])));
        return [hi - lo, c, (lo + hi) / 2];
      })
      .sort((a, z) => z[0] - a[0])[0];
  while (boxes.length < count) {
    const i = boxes.map((b, k) => [spread(b)[0] * Math.sqrt(b.length), k]).sort((a, z) => z[0] - a[0])[0][1];
    const [range, c, mid] = spread(boxes[i]);
    if (!range) break;
    boxes = [
      ...boxes.filter((_, k) => k !== i),
      boxes[i].filter((p) => p[c] <= mid),
      boxes[i].filter((p) => p[c] > mid),
    ];
  }
  return boxes
    .filter((b) => b.length)
    .sort((a, z) => z.length - a.length)
    .map((b) => toHex([0, 1, 2].map((c) => b.reduce((s, p) => s + p[c], 0) / b.length)));
}
