import { useEffect, useState } from 'react';
import { readBlob } from './fs';
import type { Wallpaper } from './settings';
import { canvasBlob, clamp, rng } from './util';

/* Every wallpaper is drawn in code at the screen's own resolution: no image downloads, always sharp. */
type Ctx = CanvasRenderingContext2D;
type RGB = [number, number, number];
export const hex = (c: string): RGB => {
  const n = parseInt(c.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
export const mix = (a: string, b: string, t: number): string => {
  const [x, y] = [hex(a), hex(b)];
  return (
    '#' +
    x
      .map((v, i) =>
        Math.round(v + (y[i] - v) * clamp(t, 0, 1))
          .toString(16)
          .padStart(2, '0'),
      )
      .join('')
  );
};
export const alpha = (c: string, a: number) => `rgb(${hex(c).join(' ')} / ${a})`;

export function noise1(seed: number): (x: number) => number {
  const r = rng(seed);
  const v = Array.from({ length: 512 }, () => r());
  return (x) => {
    const i = Math.floor(x);
    const f = x - i;
    const u = f * f * (3 - 2 * f);
    const at = (k: number) => v[((k % 512) + 512) % 512];
    return at(i) + (at(i + 1) - at(i)) * u;
  };
}
export function noise2(seed: number): (x: number, y: number) => number {
  const r = rng(seed);
  const p = Array.from({ length: 65536 }, () => r());
  const at = (x: number, y: number) => p[((y & 255) << 8) | (x & 255)];
  return (x, y) => {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const u = (x - xi) ** 2 * (3 - 2 * (x - xi));
    const v = (y - yi) ** 2 * (3 - 2 * (y - yi));
    const a = at(xi, yi) + (at(xi + 1, yi) - at(xi, yi)) * u;
    const b = at(xi, yi + 1) + (at(xi + 1, yi + 1) - at(xi, yi + 1)) * u;
    return a + (b - a) * v;
  };
}
const fbm = (n: (x: number) => number, x: number, oct = 5) => {
  let s = 0;
  let a = 0.5;
  for (let i = 0; i < oct; i++) {
    s += a * n(x * 2 ** i + i * 37.7);
    a /= 2;
  }
  return s;
};
function vgrad(c: Ctx, y0: number, y1: number, stops: string[]) {
  const g = c.createLinearGradient(0, y0, 0, y1);
  stops.forEach((s, i) => g.addColorStop(i / (stops.length - 1), s));
  return g;
}
function fill(c: Ctx, w: number, h: number, style: string | CanvasGradient) {
  c.fillStyle = style;
  c.fillRect(0, 0, w, h);
}
function ridge(c: Ctx, w: number, h: number, y: (x: number) => number, style: string | CanvasGradient) {
  c.beginPath();
  c.moveTo(0, h);
  for (let x = 0; x <= w + 2; x += 2) c.lineTo(x, y(x));
  c.lineTo(w + 2, h);
  c.fillStyle = style;
  c.fill();
}
/** Gentle film grain: hides gradient banding on large screens. */
function grain(c: Ctx, w: number, h: number, amount = 5) {
  const img = c.getImageData(0, 0, w, h);
  const d = img.data;
  let s = 1234567;
  for (let i = 0; i < d.length; i += 4) {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    const n = ((s >>> 0) / 4294967296 - 0.5) * amount;
    d[i] += n;
    d[i + 1] += n;
    d[i + 2] += n;
  }
  c.putImageData(img, 0, 0);
}
function stars(c: Ctx, w: number, h: number, count: number, seed: number, maxY = 1) {
  const r = rng(seed);
  const u = Math.max(w, h) / 1600;
  for (let i = 0; i < count; i++) {
    const m = r() ** 6;
    c.fillStyle = `rgb(${225 + r() * 30} ${225 + r() * 20} ${215 + r() * 40} / ${0.25 + r() * 0.7})`;
    c.beginPath();
    c.arc(r() * w, r() * h * maxY, (0.45 + m * 1.7) * u, 0, 7);
    c.fill();
  }
}
function pine(c: Ctx, x: number, y: number, s: number) {
  c.beginPath();
  c.moveTo(x, y - s);
  for (let i = 1; i <= 4; i++) {
    c.lineTo(x + s * 0.075 * i, y - s + s * 0.25 * i);
    c.lineTo(x + s * 0.035 * i, y - s + s * 0.25 * i - s * 0.03);
  }
  c.lineTo(x, y + s * 0.1);
  for (let i = 4; i >= 1; i--) {
    c.lineTo(x - s * 0.035 * i, y - s + s * 0.25 * i - s * 0.03);
    c.lineTo(x - s * 0.075 * i, y - s + s * 0.25 * i);
  }
  c.fill();
}

/* The signature wallpaper: one valley whose light follows the hour of the day. */
interface Light {
  sky: string[];
  far: string;
  near: string;
  sun: string;
  star: number;
}
const HOURS: [number, Light][] = [
  [0, { sky: ['#0a1524', '#12283a', '#1f4150'], far: '#24485a', near: '#071219', sun: '#e9eee6', star: 1 }],
  [5, { sky: ['#14263c', '#31516a', '#a98b86'], far: '#5a7383', near: '#0a1a21', sun: '#f3e6d0', star: 0.5 }],
  [7, { sky: ['#5f94a8', '#b4cdc6', '#f8d3a6'], far: '#9cb8b5', near: '#11333a', sun: '#fff1cf', star: 0 }],
  [11, { sky: ['#4f9dbb', '#9ccdd6', '#e8f1e4'], far: '#9cc4c9', near: '#12444a', sun: '#fffbe8', star: 0 }],
  [16, { sky: ['#4a90ad', '#a5cdce', '#f6e7c4'], far: '#98bcbc', near: '#103c42', sun: '#fff6da', star: 0 }],
  [
    18.5,
    { sky: ['#33536f', '#b77f76', '#f7b374'], far: '#a1807d', near: '#0f262e', sun: '#ffdf9f', star: 0.05 },
  ],
  [
    20.5,
    { sky: ['#162a42', '#3c5670', '#a97a72'], far: '#4e6476', near: '#0a1920', sun: '#f5e3c6', star: 0.6 },
  ],
  [24, { sky: ['#0a1524', '#12283a', '#1f4150'], far: '#24485a', near: '#071219', sun: '#e9eee6', star: 1 }],
];
export function lightAt(hour: number): Light {
  const i = Math.max(
    1,
    HOURS.findIndex(([h]) => h > hour),
  );
  const [h0, a] = HOURS[i - 1];
  const [h1, b] = HOURS[i];
  const t = (hour - h0) / (h1 - h0);
  return {
    sky: a.sky.map((s, k) => mix(s, b.sky[k], t)),
    far: mix(a.far, b.far, t),
    near: mix(a.near, b.near, t),
    sun: mix(a.sun, b.sun, t),
    star: a.star + (b.star - a.star) * t,
  };
}
function valley(c: Ctx, w: number, h: number, hour: number) {
  const L = lightAt(hour);
  const u = Math.max(w / 1600, h / 1000);
  fill(c, w, h, vgrad(c, 0, h * 0.72, L.sky));
  if (L.star > 0.03) {
    c.globalAlpha = L.star;
    stars(c, w, h, 420, 11, 0.55);
    c.globalAlpha = 1;
  }
  const day = hour > 5.5 && hour < 19.5;
  const p = day ? (hour - 5.5) / 14 : ((hour + 4.5) % 24) / 10;
  const sx = w * (0.16 + 0.62 * p);
  const sy = h * (0.56 - 0.4 * Math.sin(Math.PI * p));
  const halo = c.createRadialGradient(sx, sy, 0, sx, sy, 420 * u);
  halo.addColorStop(0, alpha(L.sun, day ? 0.55 : 0.18));
  halo.addColorStop(1, alpha(L.sun, 0));
  fill(c, w, h, halo);
  c.fillStyle = L.sun;
  c.beginPath();
  c.arc(sx, sy, (day ? 34 : 24) * u, 0, 7);
  c.fill();

  const layers = 6;
  const lakeY = h * 0.735;
  for (let i = 0; i < layers - 1; i++) {
    const t = i / (layers - 1);
    const n = noise1(40 + i * 7);
    const base = h * (0.5 + t * 0.22);
    const amp = h * (0.36 - t * 0.17);
    const freq = (0.0021 + t * 0.0016) / u;
    const top = mix(L.far, L.near, t ** 1.25);
    const y = (x: number) => base - amp * (Math.abs(fbm(n, x * freq + i * 9, 6) - 0.5) * -1.6 + 0.42);
    ridge(
      c,
      w,
      h,
      y,
      vgrad(c, base - amp * 0.5, base + h * 0.16, [top, mix(top, L.sky[2], 0.42 * (1 - t * 0.6))]),
    );
    if (i === 1 || i === 2) {
      // Lit snow on the higher slopes, broken up by noise.
      const r = rng(90 + i);
      c.save();
      c.fillStyle = alpha(mix(L.sun, '#ffffff', 0.4), day ? 0.34 : 0.13);
      for (let x = 0; x < w; x += 3 * u) {
        const yy = y(x);
        if (yy < base - amp * 0.3) {
          const len = (base - amp * 0.3 - yy) * (0.25 + r() * 0.6);
          c.beginPath();
          c.moveTo(x, yy + 1);
          c.lineTo(x + 5 * u, yy + 2 * u);
          c.lineTo(x + (2 + len * 0.35), yy + len);
          c.fill();
        }
      }
      c.restore();
    }
  }
  // Lake: a compressed, darkened mirror of what is above it.
  const lh = h * 0.16;
  const src = c.canvas;
  c.save();
  c.beginPath();
  c.rect(0, lakeY, w, lh);
  c.clip();
  c.translate(0, lakeY * 2);
  c.scale(1, -1);
  c.drawImage(src, 0, lakeY - lh * 2, w, lh * 2, 0, lakeY - lh, w, lh);
  c.restore();
  c.fillStyle = vgrad(c, lakeY, lakeY + lh, [alpha(L.sky[2], 0.3), alpha(L.near, 0.45)]);
  c.fillRect(0, lakeY, w, lh);
  const rr = rng(5);
  for (let i = 0; i < 90; i++) {
    const yy = lakeY + rr() ** 1.6 * lh;
    const ww = (20 + rr() * 150) * u;
    c.fillStyle = alpha(L.sun, 0.03 + rr() * 0.1);
    c.fillRect(rr() * w - ww / 2, yy, ww, Math.max(1, u * 1.1));
  }
  for (let i = 0; i < 24; i++) {
    const yy = lakeY + (i / 24) * lh;
    const ww = (16 + rr() * 70) * u;
    c.fillStyle = alpha(L.sun, (day ? 0.32 : 0.16) * (1 - i / 26));
    c.fillRect(sx - ww / 2 + (rr() - 0.5) * 26 * u, yy, ww, 1.6 * u);
  }
  // Near shore with pines.
  const n = noise1(77);
  const shore = (x: number) =>
    h * 0.9 - fbm(n, (x * 0.0024) / u, 4) * h * 0.13 + Math.abs(x / w - 0.52) * -h * 0.1;
  ridge(c, w, h, shore, vgrad(c, h * 0.76, h, [mix(L.near, L.far, 0.12), L.near]));
  const r = rng(21);
  c.fillStyle = mix(L.near, L.far, 0.05);
  for (let i = 0; i < 150; i++) {
    const x = r() * w;
    const side = Math.abs(x / w - 0.52) * 2;
    if (r() > side ** 1.4 + 0.06) continue;
    pine(c, x, shore(x) + 6 * u, (34 + r() * 74 * (0.4 + side)) * u);
  }
  grain(c, w, h);
}

function ridges(palette: {
  sky: string[];
  far: string;
  near: string;
  seed: number;
  n: number;
  round?: boolean;
  trees?: boolean;
  fog?: string;
  sun?: [number, number, number, string];
}) {
  return (c: Ctx, w: number, h: number) => {
    const u = Math.max(w / 1600, h / 1000);
    fill(c, w, h, vgrad(c, 0, h * 0.8, palette.sky));
    if (palette.sun) {
      const [x, y, r, col] = palette.sun;
      c.fillStyle = col;
      c.beginPath();
      c.arc(x * w, y * h, r * u, 0, 7);
      c.fill();
    }
    for (let i = 0; i < palette.n; i++) {
      const t = i / (palette.n - 1);
      const n = noise1(palette.seed + i * 13);
      const base = h * (0.42 + t * 0.5);
      const f = (palette.round ? 0.0011 : 0.0024) / u;
      const y = (x: number) =>
        base - (fbm(n, x * f + i * 5, palette.round ? 2 : 5) - 0.35) * h * (palette.round ? 0.42 : 0.3);
      const col = mix(palette.far, palette.near, t);
      if (palette.trees) {
        c.fillStyle = col;
        const r = rng(palette.seed * 3 + i);
        const s = (26 + t * 210) * u;
        for (let x = -s; x < w + s; x += s * (0.12 + r() * 0.2))
          pine(c, x, y(x) + s * 0.25, s * (0.7 + r() * 0.6));
      }
      ridge(
        c,
        w,
        h,
        y,
        vgrad(c, base - h * 0.1, base + h * 0.24, [
          col,
          mix(col, palette.fog ?? palette.sky[palette.sky.length - 1], 0.5 * (1 - t)),
        ]),
      );
    }
    grain(c, w, h);
  };
}

function lagoon(c: Ctx, w: number, h: number) {
  const n = noise2(9);
  const s = 4;
  const small = document.createElement('canvas');
  small.width = Math.ceil(w / s);
  small.height = Math.ceil(h / s);
  const sc = small.getContext('2d')!;
  const img = sc.createImageData(small.width, small.height);
  const ramp = ['#0b3f5c', '#14688a', '#2f98ad', '#7cc7c4', '#cfe8dc', '#f3ead2'];
  const R = ramp.map(hex);
  const k = 5 / Math.max(small.width, small.height);
  for (let y = 0; y < small.height; y++)
    for (let x = 0; x < small.width; x++) {
      const X = x * k;
      const Y = y * k;
      const q = n(X + 3, Y + 1) * 1.6;
      let v =
        n(X + q, Y + n(X + 9, Y + 5) * 1.6) * 0.62 +
        n(X * 2.3 + q, Y * 2.3) * 0.24 +
        n(X * 5, Y * 5 + q) * 0.1;
      v = clamp((v + (y / small.height - 0.5) * 0.55 - 0.16) * 1.35, 0, 0.999) * (R.length - 1);
      const i = Math.floor(v);
      const f = v - i;
      const o = (y * small.width + x) * 4;
      for (let ch = 0; ch < 3; ch++) img.data[o + ch] = R[i][ch] + (R[i + 1][ch] - R[i][ch]) * f;
      img.data[o + 3] = 255;
    }
  sc.putImageData(img, 0, 0);
  c.imageSmoothingQuality = 'high';
  c.drawImage(small, 0, 0, w, h);
  grain(c, w, h, 7);
}

function contour(bg: string, ink: string, seed = 4) {
  return (c: Ctx, w: number, h: number) => {
    fill(c, w, h, bg);
    const n = noise2(seed);
    const step = Math.max(4, Math.round(Math.max(w, h) / 320));
    const k = 6 / Math.max(w, h);
    const cols = Math.ceil(w / step) + 1;
    const rows = Math.ceil(h / step) + 1;
    const f = Array.from({ length: rows }, (_, y) =>
      Array.from(
        { length: cols },
        (_, x) =>
          n(x * step * k, y * step * k) * 0.75 + n(x * step * k * 2.1 + 40, y * step * k * 2.1) * 0.25,
      ),
    );
    c.strokeStyle = ink;
    const u = Math.max(w, h) / 1600;
    for (let L = 1; L < 22; L++) {
      const v = L / 22;
      c.lineWidth = (L % 5 === 0 ? 1.5 : 0.7) * u;
      c.globalAlpha = L % 5 === 0 ? 0.5 : 0.28;
      c.beginPath();
      for (let y = 0; y < rows - 1; y++)
        for (let x = 0; x < cols - 1; x++) {
          const [a, b, d, e] = [f[y][x], f[y][x + 1], f[y + 1][x + 1], f[y + 1][x]];
          const pts: [number, number][] = [];
          if (a > v !== b > v) pts.push([x + (v - a) / (b - a), y]);
          if (b > v !== d > v) pts.push([x + 1, y + (v - b) / (d - b)]);
          if (e > v !== d > v) pts.push([x + (v - e) / (d - e), y + 1]);
          if (a > v !== e > v) pts.push([x, y + (v - a) / (e - a)]);
          for (let i = 0; i + 1 < pts.length; i += 2) {
            c.moveTo(pts[i][0] * step, pts[i][1] * step);
            c.lineTo(pts[i + 1][0] * step, pts[i + 1][1] * step);
          }
        }
      c.stroke();
    }
    c.globalAlpha = 1;
  };
}

function orbit(c: Ctx, w: number, h: number) {
  fill(c, w, h, vgrad(c, 0, h, ['#07090f', '#0c111c', '#151a26']));
  const n = noise2(31);
  const s = 6;
  c.save();
  for (let y = 0; y < h; y += s)
    for (let x = 0; x < w; x += s) {
      const X = (x / w) * 5;
      const Y = (y / w) * 5;
      const band = Math.exp(-(((x * 0.42 + y - h * 0.72) / (h * 0.3)) ** 2));
      const v = clamp(n(X, Y) * 0.6 + n(X * 2.7, Y * 2.7) * 0.4 - 0.28, 0, 1) * band;
      if (v > 0.02) {
        c.fillStyle = alpha(mix('#5d6f96', '#c78e6a', n(X + 20, Y)), v * 0.36);
        c.fillRect(x, y, s, s);
      }
    }
  c.restore();
  stars(c, w, h, 1100, 8);
  const R = Math.max(w, h) * 0.42;
  const px = w * 0.84;
  const py = h * 1.02;
  c.save();
  c.beginPath();
  c.arc(px, py, R, 0, 7);
  c.clip();
  fill(c, w, h, '#b9693f');
  const b = noise1(3);
  c.translate(px, py);
  c.rotate(-0.32);
  for (let y = -R; y < R; y += 1.5) {
    const t = fbm(b, (y / R) * 6 + 10, 5);
    c.fillStyle = mix('#7a3f2c', '#f0c493', (t - 0.25) * 2);
    c.fillRect(-R, y, R * 2, 2);
  }
  c.rotate(0.32);
  const sh = c.createRadialGradient(-R * 0.55, -R * 0.62, R * 0.2, -R * 0.1, -R * 0.1, R * 1.35);
  sh.addColorStop(0, 'rgb(5 7 12 / 0)');
  sh.addColorStop(0.55, 'rgb(5 7 12 / .35)');
  sh.addColorStop(1, 'rgb(5 7 12 / .96)');
  c.fillStyle = sh;
  c.fillRect(-R, -R, R * 2, R * 2);
  c.restore();
  c.save();
  c.translate(px, py);
  c.rotate(-0.32);
  for (let i = 0; i < 46; i++) {
    const rr = R * (1.28 + i * 0.0125);
    c.strokeStyle = alpha('#e8c9a0', 0.04 + 0.3 * b(i * 0.7) * (i === 24 || i === 25 ? 0.1 : 1));
    c.lineWidth = R * 0.011;
    c.beginPath();
    c.ellipse(0, 0, rr, rr * 0.2, 0, 0, Math.PI);
    c.stroke();
  }
  c.restore();
  const m = Math.max(w, h) * 0.017;
  const g = c.createRadialGradient(w * 0.33 - m * 0.5, h * 0.3 - m * 0.5, 0, w * 0.33, h * 0.3, m);
  g.addColorStop(0, '#e6e2d8');
  g.addColorStop(1, '#4c4d55');
  c.fillStyle = g;
  c.beginPath();
  c.arc(w * 0.33, h * 0.3, m, 0, 7);
  c.fill();
  grain(c, w, h, 6);
}

function city(c: Ctx, w: number, h: number) {
  fill(c, w, h, vgrad(c, 0, h, ['#0d0f18', '#1b2230', '#4a4a3c', '#b5a038']));
  const r = rng(17);
  const u = Math.max(w / 1600, h / 1000);
  for (let L = 0; L < 4; L++) {
    const t = L / 3;
    const col = mix('#3a3e40', '#08090d', t);
    let x = -20;
    while (x < w) {
      const bw = (40 + r() * 90) * u * (0.7 + t * 0.7);
      const bh = h * (0.28 + r() * 0.42 - t * 0.12);
      const y = h - bh;
      c.fillStyle = col;
      c.fillRect(x, y, bw + 1, bh);
      if (r() > 0.55) c.fillRect(x + bw * 0.45, y - 40 * u * r() - 10, 2.5 * u, 60 * u);
      if (r() > 0.6) c.fillRect(x + bw * 0.15, y - 12 * u, bw * 0.4, 14 * u);
      const g = 9 * u * (0.8 + t * 0.5);
      for (let yy = y + g; yy < h; yy += g * 1.5)
        for (let xx = x + g * 0.7; xx < x + bw - g; xx += g * 1.25)
          if (r() < 0.16) {
            c.fillStyle = alpha(
              r() < 0.72 ? '#f5e642' : r() < 0.6 ? '#7fd6d0' : '#f27a5e',
              0.18 + r() * 0.6 * (0.4 + t),
            );
            c.fillRect(xx, yy, g * 0.62, g * 0.7);
          }
      if (L > 1 && r() < 0.3) {
        c.fillStyle = ['#f5e642', '#e5533c', '#5cc8c0'][Math.floor(r() * 3)];
        const sw = 9 * u;
        const sh = (50 + r() * 80) * u;
        c.fillRect(x + bw - sw - 3, y + 30 * u, sw, sh);
        c.fillStyle = '#0b0c11';
        for (let k = 8 * u; k < sh - 6 * u; k += 13 * u)
          c.fillRect(x + bw - sw - 3 + sw * 0.25, y + 30 * u + k, sw * 0.5, 6 * u);
      }
      x += bw + r() * 6 * u;
    }
  }
  c.strokeStyle = 'rgb(220 230 225 / .12)';
  c.lineWidth = u;
  c.beginPath();
  for (let i = 0; i < 480; i++) {
    const x = r() * w * 1.1;
    const y = r() * h;
    const l = (14 + r() * 34) * u;
    c.moveTo(x, y);
    c.lineTo(x - l * 0.2, y + l);
  }
  c.stroke();
  grain(c, w, h, 8);
}

function neonSigns(c: Ctx, w: number, h: number) {
  fill(c, w, h, '#0b0c12');
  const u = Math.max(w / 1600, h / 1000);
  const r = rng(6);
  // Brick wall
  const bh = 26 * u;
  const bw = 78 * u;
  for (let y = 0, row = 0; y < h; y += bh, row++)
    for (let x = row % 2 ? -bw / 2 : 0; x < w; x += bw) {
      c.fillStyle = mix('#13141c', '#1d1f2b', r());
      c.fillRect(x + 1.5 * u, y + 1.5 * u, bw - 3 * u, bh - 3 * u);
    }
  const glowAt = (x: number, y: number, R: number, col: string, a: number) => {
    const g = c.createRadialGradient(x, y, 0, x, y, R);
    g.addColorStop(0, alpha(col, a));
    g.addColorStop(1, alpha(col, 0));
    fill(c, w, h, g);
  };
  glowAt(w * 0.3, h * 0.42, 620 * u, '#39f3b0', 0.2);
  glowAt(w * 0.68, h * 0.4, 600 * u, '#ff8a3c', 0.17);
  const tube = (col: string, path: () => void) => {
    c.lineCap = c.lineJoin = 'round';
    for (const [lw, a] of [
      [26, 0.07],
      [16, 0.12],
      [8, 1],
    ] as const) {
      c.strokeStyle = alpha(col, a);
      c.lineWidth = lw * u;
      c.beginPath();
      path();
      c.stroke();
    }
    c.strokeStyle = 'rgb(255 255 255 / .78)';
    c.lineWidth = 2.6 * u;
    c.beginPath();
    path();
    c.stroke();
  };
  const cx0 = w * 0.3;
  const cy0 = h * 0.42;
  tube('#39f3b0', () => {
    // Coffee cup
    c.moveTo(cx0 - 90 * u, cy0 - 30 * u);
    c.lineTo(cx0 - 72 * u, cy0 + 82 * u);
    c.quadraticCurveTo(cx0 - 66 * u, cy0 + 104 * u, cx0 - 40 * u, cy0 + 104 * u);
    c.lineTo(cx0 + 30 * u, cy0 + 104 * u);
    c.quadraticCurveTo(cx0 + 56 * u, cy0 + 104 * u, cx0 + 62 * u, cy0 + 82 * u);
    c.lineTo(cx0 + 80 * u, cy0 - 30 * u);
    c.closePath();
    c.moveTo(cx0 + 76 * u, cy0);
    c.bezierCurveTo(cx0 + 150 * u, cy0 - 14 * u, cx0 + 140 * u, cy0 + 76 * u, cx0 + 66 * u, cy0 + 66 * u);
  });
  tube('#f4f6fb', () => {
    for (const d of [-46, -4, 38]) {
      c.moveTo(cx0 + d * u, cy0 - 62 * u);
      c.bezierCurveTo(
        cx0 + (d - 26) * u,
        cy0 - 96 * u,
        cx0 + (d + 26) * u,
        cy0 - 112 * u,
        cx0 + d * u,
        cy0 - 150 * u,
      );
    }
  });
  const sx = w * 0.68;
  const sy = h * 0.4;
  tube('#ff8a3c', () => {
    c.arc(sx, sy, 128 * u, 0, 7);
  });
  tube('#ffd23c', () => {
    // Bolt
    c.moveTo(sx + 18 * u, sy - 88 * u);
    c.lineTo(sx - 48 * u, sy + 12 * u);
    c.lineTo(sx - 4 * u, sy + 12 * u);
    c.lineTo(sx - 20 * u, sy + 88 * u);
    c.lineTo(sx + 50 * u, sy - 20 * u);
    c.lineTo(sx + 4 * u, sy - 20 * u);
    c.closePath();
  });
  fill(c, w, h, vgrad(c, h * 0.55, h, ['rgb(8 8 12 / 0)', 'rgb(8 8 12 / .8)']));
  grain(c, w, h, 8);
}

function pixelValley(c: Ctx, w: number, h: number) {
  const px = Math.max(3, Math.round(Math.max(w, h) / 320));
  const W = Math.ceil(w / px);
  const H = Math.ceil(h / px);
  const s = document.createElement('canvas');
  s.width = W;
  s.height = H;
  const g = s.getContext('2d')!;
  const bands = ['#6fb7c8', '#8cc9c9', '#aed9c7', '#d3e6bf', '#f2ecb8'];
  bands.forEach((b, i) => {
    g.fillStyle = b;
    const y = Math.floor((i * H * 0.62) / bands.length);
    g.fillRect(0, y, W, H);
    g.fillStyle = bands[i - 1] ?? b;
    for (let x = 0; x < W; x += 2) g.fillRect(x, y, 1, 1);
    for (let x = 1; x < W; x += 4) g.fillRect(x, y + 1, 1, 1);
  });
  const r = rng(12);
  const cloud = (x: number, y: number, k: number) => {
    g.fillStyle = '#fff7e4';
    g.fillRect(x, y, 18 * k, 3);
    g.fillRect(x + 3 * k, y - 3, 11 * k, 3);
    g.fillRect(x + 6 * k, y - 5, 5 * k, 2);
    g.fillStyle = '#c9dfd2';
    g.fillRect(x + 1, y + 3, 18 * k - 2, 1);
  };
  for (let i = 0; i < 7; i++)
    cloud(Math.floor(r() * W), Math.floor(H * (0.08 + r() * 0.24)), 1 + Math.floor(r() * 2));
  g.fillStyle = '#f6c453';
  for (let y = -8; y <= 8; y++)
    g.fillRect(
      Math.floor(W * 0.74) - Math.floor(Math.sqrt(66 - Math.min(66, y * y))),
      Math.floor(H * 0.24) + y,
      2 * Math.floor(Math.sqrt(66 - Math.min(66, y * y))),
      1,
    );
  const hill = (seed: number, base: number, amp: number, f: number, cols: string[]) => {
    const n = noise1(seed);
    const top: number[] = [];
    for (let x = 0; x < W; x++) {
      const y = Math.floor(H * base - fbm(n, x * f, 3) * H * amp);
      top.push(y);
      g.fillStyle = cols[0];
      g.fillRect(x, y, 1, H);
      g.fillStyle = cols[1];
      g.fillRect(x, y, 1, 2);
      for (let k = 0; k < 6; k++) if (r() < 0.35) g.fillRect(x, y + 3 + Math.floor(r() * H * 0.2), 1, 1);
    }
    return top;
  };
  hill(3, 0.72, 0.34, 0.02, ['#5b8f8c', '#79aa9c']);
  hill(8, 0.8, 0.3, 0.014, ['#4b7a56', '#76a65a']);
  const t = hill(15, 0.94, 0.24, 0.011, ['#3a5e46', '#8fbf5c']);
  for (let i = 0; i < 26; i++) {
    const x = Math.floor(r() * W);
    const y = t[x] + 1;
    g.fillStyle = '#5a3a34';
    g.fillRect(x, y - 5, 2, 6);
    g.fillStyle = '#2d4a3a';
    g.fillRect(x - 4, y - 13, 10, 8);
    g.fillRect(x - 2, y - 16, 6, 3);
    g.fillStyle = '#4b7a56';
    g.fillRect(x - 3, y - 13, 4, 3);
  }
  const hx = Math.floor(W * 0.24);
  const hy = Math.min(...t.slice(hx, hx + 22)) + 3;
  g.fillStyle = '#f1e0bd';
  g.fillRect(hx, hy - 11, 20, 14);
  g.fillStyle = '#a63a4c';
  for (let i = 0; i < 8; i++) g.fillRect(hx - 2 + i, hy - 12 - i, 24 - i * 2, 1);
  g.fillStyle = '#5a3a34';
  g.fillRect(hx + 8, hy - 5, 4, 8);
  g.fillStyle = '#f6c453';
  g.fillRect(hx + 3, hy - 8, 3, 3);
  g.fillRect(hx + 14, hy - 8, 3, 3);
  for (let i = 0; i < 90; i++) {
    const x = Math.floor(r() * W);
    g.fillStyle = ['#f6c453', '#fff7e4', '#d9626b'][i % 3];
    g.fillRect(x, t[x] + 4 + Math.floor(r() * H * 0.12), 1, 1);
  }
  c.imageSmoothingEnabled = false;
  c.drawImage(s, 0, 0, W * px, H * px);
  c.imageSmoothingEnabled = true;
}

function windowSeat(c: Ctx, w: number, h: number) {
  fill(c, w, h, vgrad(c, 0, h, ['#e9c9bd', '#dfb5aa']));
  const u = Math.max(w / 1600, h / 1000);
  const ww = 860 * u;
  const wh = 560 * u;
  const x0 = (w - ww) / 2;
  const y0 = h * 0.42 - wh / 2;
  c.save();
  c.beginPath();
  c.rect(x0, y0, ww, wh);
  c.clip();
  c.fillStyle = vgrad(c, y0, y0 + wh, ['#8ea8b8', '#b9c3c4', '#ddd0c4']);
  c.fillRect(x0, y0, ww, wh);
  const r = rng(14);
  for (let L = 0; L < 3; L++) {
    const n = noise1(60 + L);
    c.fillStyle = ['#9db0b2', '#7f9a93', '#5f7f74'][L];
    c.beginPath();
    c.moveTo(x0, y0 + wh);
    for (let x = 0; x <= ww; x += 4)
      c.lineTo(x0 + x, y0 + wh * (0.62 + L * 0.13) - fbm(n, (x / ww) * (3 + L), 3) * wh * 0.28);
    c.lineTo(x0 + ww, y0 + wh);
    c.fill();
  }
  for (let i = 0; i < 260; i++) {
    const x = x0 + r() * ww;
    const y = y0 + r() * wh;
    const s = (1.2 + r() ** 3 * 5) * u;
    c.fillStyle = `rgb(255 255 255 / ${0.15 + r() * 0.3})`;
    c.beginPath();
    c.ellipse(x, y, s * 0.8, s, 0, 0, 7);
    c.fill();
    if (r() < 0.16) c.fillRect(x - 0.6 * u, y - 60 * r() * u, 1.2 * u, 60 * u * r());
  }
  c.restore();
  c.strokeStyle = '#fff7f0';
  c.lineWidth = 24 * u;
  c.strokeRect(x0, y0, ww, wh);
  c.lineWidth = 13 * u;
  c.beginPath();
  c.moveTo(w / 2, y0);
  c.lineTo(w / 2, y0 + wh);
  c.moveTo(x0, y0 + wh * 0.42);
  c.lineTo(x0 + ww, y0 + wh * 0.42);
  c.stroke();
  const sy = y0 + wh + 12 * u;
  c.fillStyle = 'rgb(120 70 66 / .16)';
  c.fillRect(x0 - 50 * u, sy + 30 * u, ww + 100 * u, 26 * u);
  c.fillStyle = '#fff7f0';
  c.fillRect(x0 - 56 * u, sy, ww + 112 * u, 34 * u);
  // Curtains
  for (const side of [-1, 1]) {
    c.save();
    c.translate(w / 2 + side * (ww / 2 + 46 * u), y0 - 56 * u);
    for (let i = 0; i < 7; i++) {
      c.fillStyle = i % 2 ? '#c98d8b' : '#d59d98';
      c.beginPath();
      c.moveTo(side * (i * 26 - 96) * u, 0);
      c.quadraticCurveTo(side * (i * 26 - 60) * u, wh * 0.6, side * (i * 22 - 20) * u, wh + 190 * u);
      c.lineTo(side * (i * 22 + 12) * u, wh + 190 * u);
      c.quadraticCurveTo(side * (i * 26 - 26) * u, wh * 0.6, side * (i * 26 - 66) * u, 0);
      c.fill();
    }
    c.restore();
  }
  c.fillStyle = '#8c5a55';
  c.fillRect(x0 - 170 * u, y0 - 64 * u, ww + 340 * u, 10 * u);
  // Plant, books and mug on the sill
  const pot = (x: number) => {
    c.fillStyle = '#5f7f5c';
    for (let i = 0; i < 9; i++) {
      c.save();
      c.translate(x, sy - 60 * u);
      c.rotate((i - 4) * 0.27);
      c.beginPath();
      c.ellipse(0, -52 * u, 12 * u, 52 * u, 0, 0, 7);
      c.fillStyle = i % 2 ? '#6f9168' : '#557552';
      c.fill();
      c.restore();
    }
    c.fillStyle = '#b86a50';
    c.beginPath();
    c.moveTo(x - 42 * u, sy - 64 * u);
    c.lineTo(x + 42 * u, sy - 64 * u);
    c.lineTo(x + 31 * u, sy);
    c.lineTo(x - 31 * u, sy);
    c.fill();
  };
  pot(x0 + 120 * u);
  [
    ['#7d8fa6', 190, 26],
    ['#e3b04b', 164, 22],
    ['#a84f64', 176, 28],
  ].reduce((y, [col, bw, bh]) => {
    c.fillStyle = col as string;
    c.fillRect(x0 + ww - 300 * u, y - (bh as number) * u, (bw as number) * u, (bh as number) * u);
    c.fillStyle = 'rgb(255 255 255 / .5)';
    c.fillRect(x0 + ww - 280 * u, y - (bh as number) * u, 5 * u, (bh as number) * u);
    return y - (bh as number) * u;
  }, sy);
  const mx = x0 + ww - 84 * u;
  c.strokeStyle = '#fffaf6';
  c.lineWidth = 9 * u;
  c.beginPath();
  c.arc(mx + 34 * u, sy - 32 * u, 17 * u, -1.5, 1.6);
  c.stroke();
  c.fillStyle = '#fffaf6';
  c.beginPath();
  c.roundRect(mx - 32 * u, sy - 64 * u, 64 * u, 64 * u, [4 * u, 4 * u, 18 * u, 18 * u]);
  c.fill();
  grain(c, w, h, 5);
}

function meadow(c: Ctx, w: number, h: number) {
  fill(c, w, h, vgrad(c, 0, h * 0.7, ['#3f86d8', '#7db4ea', '#d8ecf6']));
  const n = noise2(88);
  const s = Math.max(3, Math.round(w / 420));
  for (let y = 0; y < h * 0.6; y += s)
    for (let x = 0; x < w; x += s) {
      const X = (x / w) * 7;
      const Y = (y / w) * 15;
      const v = n(X, Y) * 0.55 + n(X * 2.1, Y * 2.1) * 0.28 + n(X * 4.6, Y * 4.6) * 0.17;
      if (v > 0.52) {
        c.fillStyle = `rgb(255 255 255 / ${clamp((v - 0.52) * 5, 0, 0.95)})`;
        c.fillRect(x, y, s, s);
      }
    }
  const back = (x: number) => h * (0.66 + 0.05 * Math.sin((x / w) * 5 + 2));
  ridge(c, w, h, back, vgrad(c, h * 0.6, h * 0.85, ['#8fbc55', '#5f9a35']));
  const front = (x: number) => h * (0.6 + 0.3 * (x / w - 0.62) ** 2 * 2.2);
  ridge(c, w, h, front, vgrad(c, h * 0.58, h, ['#a5cc4e', '#5f9f2c', '#356d1c']));
  const r = rng(2);
  for (let i = 0; i < 9000; i++) {
    const x = r() * w;
    const t = r();
    const y = front(x) + 3 + t * t * h * 0.45;
    if (y > h) continue;
    c.strokeStyle = alpha(r() < 0.5 ? '#c8e070' : '#2e6218', 0.25);
    c.lineWidth = 1;
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(x + (r() - 0.5) * 4, y - 3 - t * 12);
    c.stroke();
  }
  grain(c, w, h, 5);
}

function phosphor(c: Ctx, w: number, h: number) {
  fill(c, w, h, '#020a05');
  const u = Math.max(w / 1600, h / 1000);
  const cx = w / 2;
  const cy = h * 0.47;
  const R = Math.min(w, h) * 0.34;
  c.strokeStyle = alpha('#6cf5a0', 0.42);
  c.lineWidth = 1.2 * u;
  // Wireframe globe
  for (let i = -5; i <= 5; i++) {
    const a = (i / 6) * (Math.PI / 2);
    c.beginPath();
    c.ellipse(cx, cy + Math.sin(a) * R * 0.94, Math.cos(a) * R, Math.cos(a) * R * 0.3, 0, 0, 7);
    c.stroke();
  }
  for (let i = 0; i < 6; i++) {
    c.beginPath();
    c.ellipse(cx, cy, Math.abs(Math.sin((i / 6) * Math.PI + 0.25)) * R, R, 0, 0, 7);
    c.stroke();
  }
  c.font = `${15 * u}px monospace`;
  c.fillStyle = alpha('#6cf5a0', 0.2);
  const r = rng(77);
  for (let y = 40 * u; y < h; y += 22 * u)
    for (const x of [30 * u, w - 190 * u]) {
      let s = '';
      for (let i = 0; i < 4; i++)
        s +=
          Math.floor(r() * 65536)
            .toString(16)
            .padStart(4, '0')
            .toUpperCase() + ' ';
      c.fillText(s, x, y);
    }
  c.fillStyle = 'rgb(0 0 0 / .3)';
  for (let y = 0; y < h; y += 4) c.fillRect(0, y, w, 1.5);
}

function paper(c: Ctx, w: number, h: number) {
  fill(c, w, h, '#ecebe7');
  const u = Math.max(w / 1600, h / 1000);
  const shape = (col: string, f: () => void, blur = 34) => {
    c.save();
    c.shadowColor = 'rgb(60 55 45 / .2)';
    c.shadowBlur = blur * u;
    c.shadowOffsetY = 10 * u;
    c.fillStyle = col;
    c.beginPath();
    f();
    c.fill();
    c.restore();
  };
  shape('#f7f6f3', () => c.arc(w * 0.74, h * 0.36, 330 * u, 0, 7));
  shape('#e2e0da', () => {
    c.moveTo(-50, h * 0.66);
    c.bezierCurveTo(w * 0.24, h * 0.44, w * 0.46, h * 0.98, w + 60, h * 0.7);
    c.lineTo(w + 60, h + 60);
    c.lineTo(-60, h + 60);
  });
  shape('#f3f2ee', () => {
    c.moveTo(-50, h * 0.86);
    c.bezierCurveTo(w * 0.36, h * 0.66, w * 0.6, h * 1.06, w + 60, h * 0.84);
    c.lineTo(w + 60, h + 60);
    c.lineTo(-60, h + 60);
  });
  shape('#1b1b1a', () => c.arc(w * 0.24, h * 0.3, 42 * u, 0, 7), 18);
  grain(c, w, h, 6);
}

function koi(c: Ctx, w: number, h: number) {
  fill(c, w, h, vgrad(c, 0, h, ['#12494d', '#0c3338']));
  const u = Math.max(w / 1600, h / 1000);
  const r = rng(26);
  const n = noise2(12);
  for (let i = 0; i < 2600; i++) {
    const x = r() * w;
    const y = r() * h;
    c.strokeStyle = `rgb(180 220 210 / ${0.03 + n(x / 300, y / 300) * 0.05})`;
    c.lineWidth = u;
    c.beginPath();
    c.arc(x, y, (10 + r() * 30) * u, 2.5, 3.6);
    c.stroke();
  }
  const fish = (x: number, y: number, a: number, s: number, body: string, spot: string) => {
    for (const shadow of [true, false]) {
      c.save();
      c.translate(x + (shadow ? 14 * u : 0), y + (shadow ? 26 * u : 0));
      c.rotate(a);
      c.scale(s * u, s * u);
      c.fillStyle = shadow ? 'rgb(0 20 22 / .3)' : body;
      c.beginPath();
      c.moveTo(92, 0);
      c.bezierCurveTo(70, -30, 10, -30, -58, -6);
      c.bezierCurveTo(-88, -30, -122, -36, -132, -28);
      c.bezierCurveTo(-118, -10, -112, 4, -128, 26);
      c.bezierCurveTo(-104, 24, -78, 10, -58, 5);
      c.bezierCurveTo(10, 28, 70, 28, 92, 0);
      c.fill();
      for (const k of [-1, 1]) {
        c.beginPath();
        c.moveTo(40, 20 * k);
        c.quadraticCurveTo(20, 52 * k, -2, 54 * k);
        c.quadraticCurveTo(4, 32 * k, 14, 20 * k);
        c.fill();
      }
      if (!shadow) {
        c.fillStyle = spot;
        for (const [px, py, pr] of [
          [56, -4, 17],
          [6, 5, 20],
          [-38, -2, 10],
        ]) {
          c.beginPath();
          c.ellipse(px, py, pr * 1.2, pr * 0.8, 0.3, 0, 7);
          c.fill();
        }
        c.fillStyle = '#14262b';
        for (const k of [-1, 1]) {
          c.beginPath();
          c.arc(76, 9 * k, 2.6, 0, 7);
          c.fill();
        }
      }
      c.restore();
    }
  };
  fish(w * 0.3, h * 0.36, 0.5, 1.5, '#f6f1e6', '#e0532f');
  fish(w * 0.56, h * 0.6, -2.5, 1.7, '#e9722f', '#f6f1e6');
  fish(w * 0.76, h * 0.3, 2.3, 1.2, '#f6f1e6', '#1f2f33');
  fish(w * 0.17, h * 0.76, -0.4, 1.1, '#f0b43c', '#f7d98a');
  const pad = (x: number, y: number, R: number, a: number) => {
    c.save();
    c.translate(x, y);
    c.rotate(a);
    c.fillStyle = 'rgb(0 20 22 / .28)';
    c.beginPath();
    c.arc(8 * u, 14 * u, R, 0.25, 6.05);
    c.lineTo(8 * u, 14 * u);
    c.fill();
    c.fillStyle = mix('#4d8b5a', '#7fae62', r());
    c.beginPath();
    c.arc(0, 0, R, 0.25, 6.05);
    c.lineTo(0, 0);
    c.fill();
    c.strokeStyle = 'rgb(230 245 210 / .25)';
    c.lineWidth = 1.5 * u;
    for (let i = 1; i < 12; i++) {
      c.beginPath();
      c.moveTo(0, 0);
      c.lineTo(Math.cos(0.25 + i * 0.48) * R * 0.88, Math.sin(0.25 + i * 0.48) * R * 0.88);
      c.stroke();
    }
    c.restore();
  };
  for (const [x, y, R, a] of [
    [0.05, 0.12, 120, 1],
    [0.13, 0.27, 70, 3],
    [0.93, 0.86, 150, 4],
    [0.82, 0.95, 90, 0.4],
    [0.97, 0.62, 74, 2],
    [0.45, 0.04, 80, 5],
  ])
    pad(x * w, y * h, R * u, a);
  grain(c, w, h, 5);
}

function shapes(c: Ctx, w: number, h: number) {
  const pal = ['#f3e9d6', '#1f3b4d', '#e4572e', '#f0a93b', '#6fa69b', '#d8c7a5'];
  fill(c, w, h, pal[0]);
  const r = rng(51);
  const s = Math.ceil(Math.max(w, h) / 9);
  for (let y = 0; y < h; y += s)
    for (let x = 0; x < w; x += s) {
      const k = Math.floor(r() * 7);
      const a = pal[Math.floor(r() * pal.length)];
      let b = pal[Math.floor(r() * pal.length)];
      if (a === b) b = pal[(pal.indexOf(a) + 1) % pal.length];
      c.fillStyle = a;
      c.fillRect(x, y, s + 1, s + 1);
      c.save();
      c.beginPath();
      c.rect(x, y, s, s);
      c.clip();
      c.translate(x + s / 2, y + s / 2);
      c.rotate((Math.floor(r() * 4) * Math.PI) / 2);
      c.fillStyle = b;
      c.beginPath();
      if (k === 0) c.arc(-s / 2, -s / 2, s, 0, 7);
      else if (k === 1) c.arc(0, 0, s * 0.36, 0, 7);
      else if (k === 2) {
        c.moveTo(-s / 2, -s / 2);
        c.lineTo(s / 2, s / 2);
        c.lineTo(-s / 2, s / 2);
      } else if (k === 3) c.arc(0, -s / 2, s / 2, 0, Math.PI);
      else if (k === 4) for (let i = 0; i < 3; i++) c.rect(-s / 2, -s / 2 + (i * s) / 3, s, s / 6);
      else if (k === 5) {
        c.arc(-s / 2, 0, s / 2, -1.571, 1.571);
        c.arc(s / 2, 0, s / 2, 1.571, 4.713);
      } else c.rect(-s / 2, -s / 2, s / 2, s);
      c.fill();
      c.restore();
    }
}

const flat = (col: string) => (c: Ctx, w: number, h: number) => fill(c, w, h, col);

export interface WallpaperDef {
  id: string;
  name: string;
  live?: boolean;
  draw: (c: Ctx, w: number, h: number, hour: number) => void;
}
export const WALLPAPERS: WallpaperDef[] = [
  { id: 'ridgeline', name: 'Ridgeline (follows the day)', live: true, draw: valley },
  { id: 'ridgeline-dawn', name: 'Ridgeline, dawn', draw: (c, w, h) => valley(c, w, h, 7) },
  { id: 'ridgeline-dusk', name: 'Ridgeline, dusk', draw: (c, w, h) => valley(c, w, h, 18.6) },
  { id: 'ridgeline-night', name: 'Ridgeline, night', draw: (c, w, h) => valley(c, w, h, 0.5) },
  { id: 'lagoon', name: 'Lagoon', draw: lagoon },
  { id: 'koi', name: 'Koi pond', draw: koi },
  {
    id: 'forest',
    name: 'Morning forest',
    draw: ridges({
      sky: ['#c9d6b8', '#e6ead0', '#f3f0d8'],
      far: '#b7c8a4',
      near: '#1f3a22',
      seed: 23,
      n: 6,
      trees: true,
      fog: '#e6ead0',
    }),
  },
  {
    id: 'dunes',
    name: 'Dunes',
    draw: ridges({
      sky: ['#7fb0b0', '#e9dcb4', '#f6d9a0'],
      far: '#e8c48a',
      near: '#9c5a2e',
      seed: 71,
      n: 5,
      round: true,
      sun: [0.7, 0.24, 46, '#fff4d8'],
    }),
  },
  { id: 'orbit', name: 'Orbit', draw: orbit },
  { id: 'window-seat', name: 'Window seat', draw: windowSeat },
  { id: 'meadow', name: 'Meadow', draw: meadow },
  { id: 'pixel-valley', name: 'Pixel valley', draw: pixelValley },
  { id: 'night-city', name: 'Night city', draw: city },
  { id: 'neon-signs', name: 'Neon signs', draw: neonSigns },
  { id: 'shapes', name: 'Cut shapes', draw: shapes },
  { id: 'paper', name: 'Paper', draw: paper },
  { id: 'contour', name: 'Contour lines', draw: contour('#f1f1ef', '#111111') },
  { id: 'contour-night', name: 'Contour, night', draw: contour('#132229', '#a9d1c8', 9) },
  { id: 'phosphor', name: 'Phosphor', draw: phosphor },
  { id: 'teal', name: 'Classic teal', draw: flat('#1a7d7d') },
  { id: 'slate', name: 'Slate', draw: flat('#33424b') },
  { id: 'black', name: 'Black', draw: flat('#000000') },
];

/* ---------- Wallpaper Studio: parametric patterns ---------- */
export const STUDIO_STYLES = [
  { id: 'waves', name: 'Waves' },
  { id: 'hills', name: 'Hills' },
  { id: 'marble', name: 'Marble' },
  { id: 'tiles', name: 'Tiles' },
  { id: 'bubbles', name: 'Bubbles' },
  { id: 'lines', name: 'Flow lines' },
  { id: 'facets', name: 'Facets' },
  { id: 'sunset', name: 'Sun stripes' },
] as const;
export function drawStudio(
  c: Ctx,
  w: number,
  h: number,
  p: { style: string; colors: string[]; seed: number; detail: number },
) {
  const { colors: C, detail } = p;
  const r = rng(p.seed);
  const u = Math.max(w / 1600, h / 1000);
  const ramp = (t: number) => {
    const v = clamp(t, 0, 0.9999) * (C.length - 1);
    return mix(C[Math.floor(v)], C[Math.floor(v) + 1], v % 1);
  };
  const d = clamp(detail, 0, 1);
  if (p.style === 'waves' || p.style === 'hills') {
    fill(c, w, h, C[0]);
    const n = Math.round(4 + d * 14);
    for (let i = 1; i <= n; i++) {
      const no = noise1(p.seed * 31 + i);
      const ph = r() * 7;
      const y = (x: number) =>
        (i / (n + 1)) * h * 1.02 +
        (p.style === 'waves'
          ? Math.sin(x / (170 * u) + ph) * 26 * u + Math.sin(x / (390 * u) + ph * 2) * 34 * u
          : -(fbm(no, x / (420 * u), 4) - 0.45) * 260 * u);
      ridge(c, w, h, y, ramp(i / n));
    }
  } else if (p.style === 'marble') {
    const n = noise2(p.seed);
    const s = 4;
    const sm = document.createElement('canvas');
    sm.width = Math.ceil(w / s);
    sm.height = Math.ceil(h / s);
    const g = sm.getContext('2d')!;
    const im = g.createImageData(sm.width, sm.height);
    const lut = Array.from({ length: 256 }, (_, i) => hex(ramp(i / 255)));
    const k = (2 + d * 7) / Math.max(sm.width, sm.height);
    for (let y = 0; y < sm.height; y++)
      for (let x = 0; x < sm.width; x++) {
        const q = n(x * k, y * k) * 3;
        const v = n(x * k + q, y * k + n(x * k + 50, y * k) * 3);
        const col = lut[Math.floor(clamp((Math.sin(v * 9 + q) + 1) / 2, 0, 0.999) * 256)];
        im.data.set([...col, 255], (y * sm.width + x) * 4);
      }
    g.putImageData(im, 0, 0);
    c.imageSmoothingQuality = 'high';
    c.drawImage(sm, 0, 0, w, h);
  } else if (p.style === 'tiles') {
    const s = Math.max(w, h) / Math.round(5 + d * 20);
    for (let y = 0; y < h; y += s)
      for (let x = 0; x < w; x += s) {
        c.fillStyle = C[Math.floor(r() * C.length)];
        c.fillRect(x, y, s + 1, s + 1);
        c.fillStyle = C[Math.floor(r() * C.length)];
        c.beginPath();
        const q = Math.floor(r() * 4);
        c.moveTo(x + (q === 1 || q === 2 ? s : 0), y + (q > 1 ? s : 0));
        c.arc(
          x + (q === 1 || q === 2 ? s : 0),
          y + (q > 1 ? s : 0),
          s,
          (q * Math.PI) / 2,
          ((q + 1) * Math.PI) / 2,
        );
        c.fill();
      }
  } else if (p.style === 'bubbles') {
    fill(c, w, h, C[0]);
    for (let i = 0; i < 14 + d * 160; i++) {
      c.globalAlpha = 0.35 + r() * 0.6;
      c.fillStyle = C[1 + Math.floor(r() * (C.length - 1))];
      c.beginPath();
      c.arc(r() * w, r() * h, (12 + r() ** 2.4 * (330 - d * 230)) * u, 0, 7);
      c.fill();
    }
    c.globalAlpha = 1;
  } else if (p.style === 'lines') {
    fill(c, w, h, C[0]);
    const n = noise2(p.seed);
    c.lineWidth = (3.4 - d * 2.2) * u;
    c.lineCap = 'round';
    for (let i = 0; i < 500 + d * 2600; i++) {
      let x = r() * w;
      let y = r() * h;
      c.strokeStyle = C[1 + Math.floor(r() * (C.length - 1))];
      c.beginPath();
      c.moveTo(x, y);
      for (let k = 0; k < 46; k++) {
        const a = n(x / (330 * u), y / (330 * u)) * 11;
        x += Math.cos(a) * 6 * u;
        y += Math.sin(a) * 6 * u;
        c.lineTo(x, y);
      }
      c.stroke();
    }
  } else if (p.style === 'facets') {
    const s = Math.max(w, h) / Math.round(5 + d * 18);
    const cols = Math.ceil(w / s) + 2;
    const rows = Math.ceil(h / s) + 2;
    const pt = Array.from({ length: rows + 1 }, (_, y) =>
      Array.from({ length: cols + 1 }, (_, x) => [
        (x - 0.5 + (r() - 0.5) * 0.7) * s,
        (y - 0.5 + (r() - 0.5) * 0.7) * s,
      ]),
    );
    for (let y = 0; y < rows; y++)
      for (let x = 0; x < cols; x++)
        for (const t of [
          [pt[y][x], pt[y][x + 1], pt[y + 1][x]],
          [pt[y][x + 1], pt[y + 1][x + 1], pt[y + 1][x]],
        ]) {
          c.fillStyle = c.strokeStyle = ramp((y / rows) * 0.75 + r() * 0.25);
          c.beginPath();
          t.forEach(([a, b], i) => (i ? c.lineTo(a, b) : c.moveTo(a, b)));
          c.closePath();
          c.fill();
          c.stroke();
        }
  } else {
    fill(c, w, h, C[0]);
    const n = Math.round(4 + d * 16);
    const R = Math.min(w, h) * 0.36;
    c.save();
    c.beginPath();
    c.arc(w / 2, h * 0.46, R, 0, 7);
    c.clip();
    for (let i = 0; i < n; i++) {
      c.fillStyle = ramp(0.25 + (i / n) * 0.75);
      const y = h * 0.46 - R + (i / n) * R * 2;
      c.fillRect(0, y, w, (R * 2) / n - (i / n) * 9 * u);
    }
    c.restore();
  }
}

export async function renderWallpaper(p: Wallpaper, w: number, h: number, hour = nowHour()): Promise<Blob> {
  if (p.kind === 'file') return readBlob(p.fileId);
  const cv = document.createElement('canvas');
  cv.width = Math.max(1, Math.round(w));
  cv.height = Math.max(1, Math.round(h));
  const c = cv.getContext('2d', { willReadFrequently: true })!;
  if (p.kind === 'studio') drawStudio(c, cv.width, cv.height, p);
  else (WALLPAPERS.find((x) => x.id === p.id) ?? WALLPAPERS[0]).draw(c, cv.width, cv.height, hour);
  return canvasBlob(cv, 'image/webp', 0.95);
}
export const nowHour = () => {
  const d = new Date();
  return d.getHours() + d.getMinutes() / 60;
};

const thumbs = new Map<string, Promise<string>>();
/** Small preview URL, drawn once per wallpaper. */
export function useThumb(p: Wallpaper, w = 320, h = 200): string | null {
  const key = JSON.stringify([p, w, h]);
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let on = true;
    if (!thumbs.has(key))
      thumbs.set(
        key,
        renderWallpaper(JSON.parse(key)[0], w, h, 9).then((b) => URL.createObjectURL(b)),
      );
    thumbs.get(key)!.then(
      (u) => on && setUrl(u),
      () => on && setUrl(null),
    );
    return () => {
      on = false;
    };
  }, [key, w, h]);
  return url;
}
