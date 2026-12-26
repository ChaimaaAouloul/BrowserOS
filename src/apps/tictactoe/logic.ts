export type Cell = 0 | 1 | -1;
const LINES = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
];
export const winner = (b: Cell[]) =>
  LINES.find(([x, y, z]) => b[x] && b[x] === b[y] && b[x] === b[z]) ?? null;
/** 1 if `me` can force a win, 0 for a draw, -1 for a loss; earlier results weigh more. */
function score(b: Cell[], turn: Cell, me: Cell, depth: number): number {
  const w = winner(b);
  if (w) return b[w[0]] === me ? 10 - depth : depth - 10;
  const free = b.flatMap((v, i) => (v ? [] : [i]));
  if (!free.length) return 0;
  const l = free.map((i) => {
    const n = [...b];
    n[i] = turn;
    return score(n, -turn as Cell, me, depth + 1);
  });
  return turn === me ? Math.max(...l) : Math.min(...l);
}
export function choose(b: Cell[], me: Cell, luck: number): number {
  const free = b.flatMap((v, i) => (v ? [] : [i]));
  if (Math.random() < luck || free.length === 9) return free[Math.floor(Math.random() * free.length)];
  const s = free.map((i) => {
    const n = [...b];
    n[i] = me;
    return score(n, -me as Cell, me, 1);
  });
  const best = free.filter((_, i) => s[i] === Math.max(...s));
  return best[Math.floor(Math.random() * best.length)];
}
