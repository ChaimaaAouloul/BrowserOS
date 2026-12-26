/** Falling blocks: seven pieces dealt from a shuffled bag, wall kicks, line clears. */
export const W = 10;
export const H = 20;
const SHAPES = [
  '....####........',
  '.##..##.',
  '.#.###...',
  '.####....',
  '##..##...',
  '#..###...',
  '..####...',
].map((s, i) => {
  const n = i === 0 ? 4 : i === 1 ? 4 : 3;
  return [...s].flatMap((c, k): [number, number][] => (c === '#' ? [[k % n, Math.floor(k / n)]] : []));
});
const SIZE = [4, 4, 3, 3, 3, 3, 3];
export interface Piece {
  t: number;
  r: number;
  x: number;
  y: number;
}
export interface Game {
  /** 0 empty, otherwise piece + 1. */
  grid: number[][];
  cur: Piece;
  next: number[];
  hold: number | null;
  held: boolean;
  score: number;
  lines: number;
  over: boolean;
}
export function cells(p: Piece): [number, number][] {
  const n = SIZE[p.t];
  return SHAPES[p.t].map(([x, y]) => {
    // The square does not turn.
    if (p.t !== 1) for (let i = 0; i < p.r; i++) [x, y] = [n - 1 - y, x];
    return [p.x + x, p.y + y];
  });
}
const free = (g: Game, p: Piece) =>
  cells(p).every(([x, y]) => x >= 0 && x < W && y < H && (y < 0 || !g.grid[y][x]));
const bag = (random: () => number) => {
  const b = [0, 1, 2, 3, 4, 5, 6];
  for (let i = 6; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [b[i], b[j]] = [b[j], b[i]];
  }
  return b;
};
const spawn = (t: number): Piece => ({ t, r: 0, x: 3, y: t === 0 ? -1 : 0 });
export function create(random = Math.random): Game {
  const [t, ...next] = bag(random);
  return {
    grid: Array.from({ length: H }, () => Array<number>(W).fill(0)),
    cur: spawn(t),
    next: [...next, ...bag(random)],
    hold: null,
    held: false,
    score: 0,
    lines: 0,
    over: false,
  };
}
export const level = (g: Game) => Math.floor(g.lines / 10) + 1;
export function shift(g: Game, dx: number, dy: number): boolean {
  const p = { ...g.cur, x: g.cur.x + dx, y: g.cur.y + dy };
  if (g.over || !free(g, p)) return false;
  g.cur = p;
  return true;
}
export function rotate(g: Game, d: 1 | -1): boolean {
  for (const [kx, ky] of [
    [0, 0],
    [-1, 0],
    [1, 0],
    [0, -1],
    [-2, 0],
    [2, 0],
    [-1, -1],
    [1, -1],
  ]) {
    const p = { ...g.cur, r: (g.cur.r + d + 4) % 4, x: g.cur.x + kx, y: g.cur.y + ky };
    if (!g.over && free(g, p)) {
      g.cur = p;
      return true;
    }
  }
  return false;
}
function bring(g: Game, random: () => number): void {
  g.cur = spawn(g.next.shift()!);
  if (g.next.length < 7) g.next.push(...bag(random));
  if (!free(g, g.cur)) g.over = true;
}
/** Fixes the piece in place. Returns the rows that were completed. */
export function lock(g: Game, random = Math.random): number[] {
  for (const [x, y] of cells(g.cur)) {
    if (y < 0) g.over = true;
    else g.grid[y][x] = g.cur.t + 1;
  }
  const full = g.grid.flatMap((r, i) => (r.every(Boolean) ? [i] : []));
  if (full.length) {
    g.score += [0, 100, 300, 500, 800][full.length] * level(g);
    g.lines += full.length;
    g.grid = [...full.map(() => Array<number>(W).fill(0)), ...g.grid.filter((_, i) => !full.includes(i))];
  }
  g.held = false;
  if (!g.over) bring(g, random);
  return full;
}
export function ghost(g: Game): Piece {
  let p = g.cur;
  while (free(g, { ...p, y: p.y + 1 })) p = { ...p, y: p.y + 1 };
  return p;
}
export function hardDrop(g: Game, random = Math.random): number[] {
  const p = ghost(g);
  g.score += 2 * (p.y - g.cur.y);
  g.cur = p;
  return lock(g, random);
}
export function hold(g: Game, random = Math.random): void {
  if (g.held || g.over) return;
  const was = g.hold;
  g.hold = g.cur.t;
  if (was === null) bring(g, random);
  else g.cur = spawn(was);
  g.held = true;
}
export const fallTime = (l: number) => Math.max(0.05, 0.8 * 0.84 ** (l - 1));
