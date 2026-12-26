import { rng } from '@/os/sdk';

/** Each cell stores its open sides: 1 up, 2 right, 4 down, 8 left. */
export interface Maze {
  n: number;
  open: number[];
}
export const STEP: [number, number, number][] = [
  [0, -1, 1],
  [1, 0, 2],
  [0, 1, 4],
  [-1, 0, 8],
];
export const go = (m: Maze, i: number, side: number): number => {
  if (!(m.open[i] & side)) return i;
  const [dx, dy] = STEP.find((s) => s[2] === side)!;
  return i + dx + dy * m.n;
};
/** Depth-first carving, then a few extra openings so there is more than one way round. */
export function createMaze(n: number, seed: number, loops = 0.03): Maze {
  const r = rng(seed);
  const open = Array<number>(n * n).fill(0);
  const back = (s: number) => (s < 4 ? s << 2 : s >> 2);
  const near = (i: number) =>
    STEP.flatMap(([dx, dy, s]) => {
      const [x, y] = [(i % n) + dx, Math.floor(i / n) + dy];
      return x < 0 || y < 0 || x >= n || y >= n ? [] : [[y * n + x, s]];
    });
  const seen = new Set([0]);
  const path = [0];
  while (path.length) {
    const i = path.at(-1)!;
    const l = near(i).filter(([j]) => !seen.has(j));
    if (!l.length) {
      path.pop();
      continue;
    }
    const [j, s] = l[Math.floor(r() * l.length)];
    open[i] |= s;
    open[j] |= back(s);
    seen.add(j);
    path.push(j);
  }
  for (let k = 0; k < n * n * loops; k++) {
    const i = Math.floor(r() * n * n);
    const l = near(i);
    const [j, s] = l[Math.floor(r() * l.length)];
    open[i] |= s;
    open[j] |= back(s);
  }
  return { n, open };
}
/** Shortest way between two cells, both included. */
export function route(m: Maze, from: number, to: number): number[] {
  const came = new Map([[from, -1]]);
  const todo = [from];
  for (const i of todo) {
    if (i === to) break;
    for (const [, , s] of STEP) {
      const j = go(m, i, s);
      if (j !== i && !came.has(j)) (came.set(j, i), todo.push(j));
    }
  }
  const out = [];
  for (let i = to; i !== -1 && i !== undefined; i = came.get(i)!) out.unshift(i);
  return out;
}
