/** x, y, width, height as fractions of the page. */
export type Cell = [number, number, number, number];
const T = 1 / 3;
/** Rows of the given lengths, all with the same height unless weights are given. */
const rows = (counts: number[], weights = counts.map(() => 1)): Cell[] => {
  const sum = weights.reduce((a, b) => a + b, 0);
  let y = 0;
  return counts.flatMap((n, r) => {
    const h = weights[r] / sum;
    const out = Array.from({ length: n }, (_, i): Cell => [i / n, y, 1 / n, h]);
    y += h;
    return out;
  });
};
const turn = (l: Cell[]): Cell[] => l.map(([x, y, w, h]) => [y, x, h, w]);
const LAYOUTS: Record<number, Cell[][]> = {
  1: [rows([1])],
  2: [turn(rows([1, 1])), rows([1, 1]), rows([1, 1], [2, 1]), turn(rows([1, 1], [2, 1]))],
  3: [rows([1, 2], [3, 2]), turn(rows([1, 2], [3, 2])), rows([3]), rows([1, 1, 1]), rows([2, 1], [2, 3])],
  4: [
    rows([2, 2]),
    rows([1, 3], [2, 1]),
    turn(rows([1, 3], [2, 1])),
    rows([1, 2, 1]),
    [
      [0, 0, 0.6, 0.6],
      [0.6, 0, 0.4, 0.6],
      [0, 0.6, 0.4, 0.4],
      [0.4, 0.6, 0.6, 0.4],
    ],
  ],
  5: [
    rows([2, 3], [3, 2]),
    turn(rows([2, 3], [3, 2])),
    rows([1, 4], [3, 1]),
    rows([2, 1, 2]),
    [
      [0, 0, 2 * T, T],
      [2 * T, 0, T, 2 * T],
      [0, T, T, 2 * T],
      [T, T, T, T],
      [T, 2 * T, 2 * T, T],
    ],
  ],
  6: [
    rows([3, 3]),
    rows([2, 2, 2]),
    rows([1, 2, 3], [3, 2, 2]),
    [
      [0, 0, 2 * T, 2 * T],
      [2 * T, 0, T, T],
      [2 * T, T, T, T],
      [0, 2 * T, T, T],
      [T, 2 * T, T, T],
      [2 * T, 2 * T, T, T],
    ],
  ],
  7: [rows([2, 3, 2]), turn(rows([2, 3, 2])), rows([3, 1, 3], [2, 3, 2]), rows([1, 3, 3], [3, 2, 2])],
  8: [rows([3, 2, 3]), rows([4, 4]), turn(rows([3, 2, 3])), rows([2, 2, 2, 2]), rows([2, 3, 3], [3, 2, 2])],
  9: [
    rows([3, 3, 3]),
    rows([4, 1, 4], [1, 2, 1]),
    rows([2, 3, 4], [4, 3, 2]),
    turn(rows([2, 3, 4], [4, 3, 2])),
  ],
};
export const layouts = (n: number): Cell[][] => LAYOUTS[n] ?? [];
