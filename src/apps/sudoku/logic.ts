import { rng, shuffle } from '@/os/sdk';

const PEERS = Array.from({ length: 81 }, (_, i) =>
  Array.from({ length: 81 }, (_, j) => j).filter(
    (j) =>
      j !== i &&
      (Math.floor(i / 9) === Math.floor(j / 9) ||
        i % 9 === j % 9 ||
        (Math.floor(i / 27) === Math.floor(j / 27) && Math.floor((i % 9) / 3) === Math.floor((j % 9) / 3))),
  ),
);
export const peers = (i: number) => PEERS[i];
/** Counts solutions up to `limit`, always filling the most constrained cell. Leaves the first solution in `out`. */
export function solve(g: number[], limit = 2, out?: number[], order = [1, 2, 3, 4, 5, 6, 7, 8, 9]): number {
  const b = [...g];
  let found = 0;
  const step = (): boolean => {
    let best = -1;
    let options: number[] = [];
    for (let i = 0; i < 81; i++) {
      if (b[i]) continue;
      let used = 0;
      for (const p of PEERS[i]) used |= 1 << b[p];
      const o = order.filter((v) => !(used & (1 << v)));
      if (best < 0 || o.length < options.length) ((best = i), (options = o));
      if (!o.length) return false;
      if (o.length === 1) break;
    }
    if (best < 0) {
      if (!found++ && out) b.forEach((v, i) => (out[i] = v));
      return found >= limit;
    }
    for (const v of options) {
      b[best] = v;
      if (step()) return true;
    }
    b[best] = 0;
    return false;
  };
  step();
  return found;
}
export const CLUES = { Easy: 42, Medium: 33, Hard: 27 };
export function generate(clues: number, seed: number): { puzzle: number[]; solution: number[] } {
  const r = rng(seed);
  const solution: number[] = [];
  const first = Array<number>(81).fill(0);
  shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9], r).forEach((v, i) => (first[i] = v));
  solve(first, 1, solution, shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9], r));
  const puzzle = [...solution];
  let left = 81;
  for (const i of shuffle(
    Array.from({ length: 81 }, (_, k) => k),
    r,
  )) {
    if (left <= clues) break;
    if (!puzzle[i]) continue;
    // Remove opposite cells together, as printed puzzles do.
    const pair = [...new Set([i, 80 - i])];
    const was = pair.map((p) => puzzle[p]);
    pair.forEach((p) => (puzzle[p] = 0));
    if (solve(puzzle) === 1) left -= pair.length;
    else pair.forEach((p, k) => (puzzle[p] = was[k]));
  }
  return { puzzle, solution };
}
