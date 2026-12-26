/** English draughts. 64 squares, row 0 at the top. 1/2: light man/king (moves up), -1/-2: dark. */
export type Board = number[];
export interface Move {
  path: number[];
  taken: number[];
}
export const start = (): Board =>
  Array.from({ length: 64 }, (_, i) => {
    const r = i >> 3;
    return (r + i) % 2 === 0 ? 0 : r < 3 ? -1 : r > 4 ? 1 : 0;
  });
const steps = (v: number): [number, number][] => {
  const f: [number, number][] =
    v > 0
      ? [
          [-1, -1],
          [-1, 1],
        ]
      : [
          [1, -1],
          [1, 1],
        ];
  return Math.abs(v) === 2
    ? [
        [-1, -1],
        [-1, 1],
        [1, -1],
        [1, 1],
      ]
    : f;
};
const at = (r: number, c: number) => (r < 0 || c < 0 || r > 7 || c > 7 ? -1 : r * 8 + c);
function jumps(b: Board, from: number, v: number, path: number[], taken: number[], out: Move[]): void {
  let more = false;
  const [r, c] = [from >> 3, from & 7];
  for (const [dr, dc] of steps(v)) {
    const over = at(r + dr, c + dc);
    const to = at(r + 2 * dr, c + 2 * dc);
    if (to < 0 || b[over] * v >= 0 || taken.includes(over) || (b[to] && to !== path[0])) continue;
    more = true;
    // A man that reaches the last row is crowned and stops there.
    if (Math.abs(v) === 1 && to >> 3 === (v > 0 ? 0 : 7))
      out.push({ path: [...path, to], taken: [...taken, over] });
    else jumps(b, to, v, [...path, to], [...taken, over], out);
  }
  if (!more && taken.length) out.push({ path, taken });
}
/** Captures are compulsory. */
export function moves(b: Board, side: number): Move[] {
  const caps: Move[] = [];
  const plain: Move[] = [];
  b.forEach((v, i) => {
    if (v * side <= 0) return;
    jumps(b, i, v, [i], [], caps);
    for (const [dr, dc] of steps(v)) {
      const to = at((i >> 3) + dr, (i & 7) + dc);
      if (to >= 0 && !b[to]) plain.push({ path: [i, to], taken: [] });
    }
  });
  return caps.length ? caps : plain;
}
export function apply(b: Board, m: Move): Board {
  const n = [...b];
  const to = m.path.at(-1)!;
  const v = n[m.path[0]];
  n[m.path[0]] = 0;
  for (const t of m.taken) n[t] = 0;
  n[to] = Math.abs(v) === 1 && to >> 3 === (v > 0 ? 0 : 7) ? v * 2 : v;
  return n;
}
function value(b: Board, side: number): number {
  let s = 0;
  for (let i = 0; i < 64; i++) {
    const v = b[i];
    if (!v) continue;
    const c = v > 0 ? 1 : -1;
    const r = c > 0 ? 7 - (i >> 3) : i >> 3;
    const centre = 3.5 - Math.abs((i & 7) - 3.5);
    s += c * (Math.abs(v) === 2 ? 175 + centre * 3 : 100 + r * 4 + centre + (r === 0 ? 9 : 0));
  }
  return s * side;
}
function search(b: Board, side: number, depth: number, lo: number, hi: number): number {
  const l = moves(b, side);
  if (!l.length) return -10000 - depth;
  if (depth <= 0 && !l[0].taken.length) return value(b, side);
  for (const m of l) {
    const s = -search(apply(b, m), -side, depth - 1, -hi, -lo);
    if (s >= hi) return s;
    if (s > lo) lo = s;
  }
  return lo;
}
export function choose(b: Board, side: number, depth: number, noise = 0): Move | null {
  let best: Move | null = null;
  let top = -Infinity;
  for (const m of moves(b, side)) {
    const s =
      -search(apply(b, m), -side, depth - 1, -Infinity, noise ? Infinity : -top) +
      (Math.random() - 0.5) * (noise + 1);
    if (s > top) ((top = s), (best = m));
  }
  return best;
}
