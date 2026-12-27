// i18n: list
/** Small Verlet engine: round particles joined by sticks. */
export interface P {
  x: number;
  y: number;
  px: number;
  py: number;
  r: number;
  m: number;
  pin: boolean;
  /** Particles of one body do not collide with each other. */
  g: number;
  c: string;
}
export interface Stick {
  a: number;
  b: number;
  len: number;
  /** Breaks when stretched beyond this ratio; 0 never breaks. */
  tear: number;
  show: boolean;
}
export interface Shape {
  pts: number[];
  c: string;
}
export interface World {
  p: P[];
  s: Stick[];
  shapes: Shape[];
  g: number;
  bounce: number;
  air: number;
  nextGroup: number;
}
export const COLORS = ['#e8613c', '#f2b33d', '#4c9a6a', '#4f9fc4', '#7c5c9c', '#d98a8f'];
export const STEP = 1 / 120;

export const emptyWorld = (): World => ({
  p: [],
  s: [],
  shapes: [],
  g: 1200,
  bounce: 0.45,
  air: 0.001,
  nextGroup: 1,
});

export function add(w: World, x: number, y: number, r: number, o: Partial<P> = {}): number {
  w.p.push({
    x,
    y,
    px: x,
    py: y,
    r,
    m: (r * r) / 100,
    pin: false,
    g: 0,
    c: COLORS[w.p.length % COLORS.length],
    ...o,
  });
  return w.p.length - 1;
}
export function link(w: World, a: number, b: number, tear = 0, show = true): void {
  w.s.push({ a, b, len: Math.hypot(w.p[a].x - w.p[b].x, w.p[a].y - w.p[b].y), tear, show });
}
export function box(w: World, x: number, y: number, size: number, c: string): void {
  const g = w.nextGroup++;
  const n = 3;
  const r = size / n / 2;
  const id: number[] = [];
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) id.push(add(w, x + (i - 1) * 2 * r, y + (j - 1) * 2 * r, r, { g, c }));
  for (let a = 0; a < id.length; a++) for (let b = a + 1; b < id.length; b++) link(w, id[a], id[b], 0, false);
  w.shapes.push({ pts: [0, 2, 8, 6].map((k) => id[k]), c });
}
export function rope(w: World, x: number, y: number, n: number, gap = 16): number[] {
  const g = w.nextGroup++;
  const id: number[] = [];
  for (let i = 0; i < n; i++) {
    id.push(add(w, x, y + i * gap, 4, { g, c: '#c79a5b', pin: i === 0 }));
    if (i) link(w, id[i - 1], id[i]);
  }
  return id;
}
export function cloth(w: World, x: number, y: number, cols: number, rows: number, gap = 18): void {
  const g = w.nextGroup++;
  const at = (i: number, j: number) => base + j * cols + i;
  const base = w.p.length;
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < cols; i++)
      add(w, x + i * gap, y + j * gap, 3, { g, c: '#4f9fc4', pin: j === 0 && i % 4 === 0, m: 0.4 });
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < cols; i++) {
      if (i) link(w, at(i - 1, j), at(i, j), 3.5);
      if (j) link(w, at(i, j - 1), at(i, j), 3.5);
    }
}

export function step(
  w: World,
  W: number,
  H: number,
  hold?: { i: number; x: number; y: number } | null,
): void {
  const { p, s } = w;
  const k = 1 - w.air;
  for (const a of p) {
    if (a.pin) {
      a.px = a.x;
      a.py = a.y;
      continue;
    }
    const vx = (a.x - a.px) * k;
    const vy = (a.y - a.py) * k;
    a.px = a.x;
    a.py = a.y;
    a.x += vx;
    a.y += vy + w.g * STEP * STEP;
  }
  for (let it = 0; it < 6; it++) {
    if (hold && p[hold.i]) {
      p[hold.i].x = hold.x;
      p[hold.i].y = hold.y;
    }
    for (let i = s.length - 1; i >= 0; i--) {
      const { a, b, len, tear } = s[i];
      const A = p[a];
      const B = p[b];
      const dx = B.x - A.x;
      const dy = B.y - A.y;
      const d = Math.hypot(dx, dy) || 0.001;
      if (tear && d > len * tear) {
        s.splice(i, 1);
        continue;
      }
      const ia = A.pin ? 0 : 1 / A.m;
      const ib = B.pin ? 0 : 1 / B.m;
      if (!(ia + ib)) continue;
      const f = (d - len) / d / (ia + ib);
      A.x += dx * f * ia;
      A.y += dy * f * ia;
      B.x -= dx * f * ib;
      B.y -= dy * f * ib;
    }
    collide(w);
    for (const a of p) {
      if (a.pin) continue;
      const vx = a.x - a.px;
      const vy = a.y - a.py;
      if (a.x < a.r) {
        a.x = a.r;
        if (vx < 0) a.px = a.x + vx * w.bounce;
      } else if (a.x > W - a.r) {
        a.x = W - a.r;
        if (vx > 0) a.px = a.x + vx * w.bounce;
      }
      if (a.y > H - a.r) {
        a.y = H - a.r;
        if (vy > 0) a.py = a.y + vy * w.bounce;
        // Friction with the floor.
        a.px += (a.x - a.px) * 0.04;
      } else if (a.y < a.r && w.g < 0) {
        a.y = a.r;
        if (vy < 0) a.py = a.y + vy * w.bounce;
      }
    }
  }
}
/** Grid lookup, so hundreds of particles stay cheap. */
function collide(w: World): void {
  const { p } = w;
  let R = 0;
  for (const a of p) if (a.r > R) R = a.r;
  const cell = Math.max(12, R * 2);
  const grid = new Map<number, number[]>();
  for (let i = 0; i < p.length; i++) {
    const a = p[i];
    const cx = Math.floor(a.x / cell);
    const cy = Math.floor(a.y / cell);
    for (let gx = cx - 1; gx <= cx + 1; gx++)
      for (let gy = cy - 1; gy <= cy + 1; gy++)
        for (const j of grid.get(gx * 4096 + gy) ?? []) {
          const b = p[j];
          if (a.g && a.g === b.g) continue;
          const min = a.r + b.r;
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const d2 = dx * dx + dy * dy;
          if (d2 >= min * min) continue;
          const d = Math.sqrt(d2) || 0.01;
          const ia = a.pin ? 0 : 1 / a.m;
          const ib = b.pin ? 0 : 1 / b.m;
          if (!(ia + ib)) continue;
          const f = (min - d) / d / (ia + ib);
          a.x -= dx * f * ia;
          a.y -= dy * f * ia;
          b.x += dx * f * ib;
          b.y += dy * f * ib;
        }
    const key = cx * 4096 + cy;
    const l = grid.get(key);
    if (l) l.push(i);
    else grid.set(key, [i]);
  }
}
/** Removes a particle and all that belongs to the same body. */
export function removeBody(w: World, i: number): void {
  const { g } = w.p[i];
  const gone = new Set(w.p.flatMap((a, k) => (k === i || (g && a.g === g) ? [k] : [])));
  const map = new Map<number, number>();
  let n = 0;
  w.p.forEach((_, k) => gone.has(k) || map.set(k, n++));
  w.p = w.p.filter((_, k) => !gone.has(k));
  w.s = w.s
    .filter((s) => map.has(s.a) && map.has(s.b))
    .map((s) => ({ ...s, a: map.get(s.a)!, b: map.get(s.b)! }));
  w.shapes = w.shapes
    .filter((s) => s.pts.every((k) => map.has(k)))
    .map((s) => ({ ...s, pts: s.pts.map((k) => map.get(k)!) }));
}

export const SCENES: Record<string, (w: World, W: number, H: number) => void> = {
  Tower: (w, W, H) => {
    const n = Math.max(3, Math.min(6, Math.floor(H / 80)));
    for (let r = 0; r < n; r++)
      for (let i = 0; i < n - r; i++)
        box(w, W / 2 + (i - (n - r - 1) / 2) * 50, H - 24 - r * 48, 46, COLORS[(i + r) % 6]);
    const id = rope(w, W * 0.2, 10, Math.max(6, Math.floor(H / 26)));
    const last = w.p[id[id.length - 1]];
    const ball = add(w, last.x, last.y + 34, 28, { c: '#1c2f36', m: 40, g: last.g });
    link(w, id[id.length - 1], ball);
  },
  Curtain: (w, W, H) => {
    const cols = Math.min(33, Math.floor((W * 0.6) / 18));
    cloth(w, W / 2 - (cols * 18) / 2, 30, cols, Math.min(18, Math.floor((H * 0.6) / 18)));
    add(w, 60, H - 40, 26, { c: '#e8613c' });
  },
  Bridge: (w, W, H) => {
    const g = w.nextGroup++;
    const n = Math.floor((W * 0.7) / 26);
    let prev = -1;
    for (let i = 0; i <= n; i++) {
      const id = add(w, W * 0.15 + i * 26, H * 0.55, 11, { g, c: '#a2714a', pin: i === 0 || i === n, m: 2 });
      if (prev >= 0) link(w, prev, id);
      prev = id;
    }
    for (let i = 0; i < 6; i++) add(w, W * 0.3 + i * W * 0.08, H * 0.2 - i * 14, 14 + (i % 3) * 6);
  },
  Cradle: (w, W, H) => {
    const r = Math.min(24, W / 16);
    const L = H * 0.55;
    for (let i = 0; i < 5; i++) {
      const x = W / 2 + (i - 2) * r * 2.02;
      const top = add(w, x, H * 0.12, 3, { pin: true, g: 1000 + i, c: '#55636a' });
      const a = i === 0 ? 0.8 : 0;
      const b = add(w, x - Math.sin(a) * L, H * 0.12 + Math.cos(a) * L, r, { g: 1000 + i, c: '#a8bccb' });
      link(w, top, b);
    }
    w.nextGroup = 2000;
    w.air = 0;
  },
  Balls: (w, W, H) => {
    for (let i = 0; i < 90; i++)
      add(w, W * 0.2 + ((i * 37) % (W * 0.6)), H * 0.5 - (i % 12) * 30, 8 + ((i * 7) % 12));
  },
};
