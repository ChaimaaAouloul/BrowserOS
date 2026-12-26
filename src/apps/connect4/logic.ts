/** 7 columns by 6 rows, index = row * 7 + column, row 0 on top. */
export type Board = number[];
const LINES: number[][] = [];
for (let r = 0; r < 6; r++)
  for (let c = 0; c < 7; c++)
    for (const [dr, dc] of [
      [0, 1],
      [1, 0],
      [1, 1],
      [1, -1],
    ])
      if (r + 3 * dr < 6 && c + 3 * dc < 7 && c + 3 * dc >= 0)
        LINES.push([0, 1, 2, 3].map((k) => (r + k * dr) * 7 + c + k * dc));
const THROUGH = Array.from({ length: 42 }, (_, i) => LINES.filter((l) => l.includes(i)));
export const drop = (b: Board, c: number) => {
  for (let r = 5; r >= 0; r--) if (!b[r * 7 + c]) return r * 7 + c;
  return -1;
};
export const wins = (b: Board, i: number) => THROUGH[i].find((l) => l.every((k) => b[k] === b[i])) ?? null;
export const line = (b: Board) => LINES.find((l) => b[l[0]] && l.every((k) => b[k] === b[l[0]])) ?? null;
function value(b: Board, me: number): number {
  let s = 0;
  for (const l of LINES) {
    let [a, o] = [0, 0];
    for (const i of l) b[i] === me ? a++ : b[i] && o++;
    if (a && !o) s += a === 3 ? 30 : a === 2 ? 6 : 1;
    else if (o && !a) s -= o === 3 ? 32 : o === 2 ? 6 : 1;
  }
  return s;
}
const ORDER = [3, 2, 4, 1, 5, 0, 6];
function search(b: Board, me: number, depth: number, lo: number, hi: number): number {
  if (!depth) return value(b, me);
  let moved = false;
  for (const c of ORDER) {
    const i = drop(b, c);
    if (i < 0) continue;
    moved = true;
    b[i] = me;
    const s = wins(b, i) ? 100000 + depth : -search(b, -me, depth - 1, -hi, -lo);
    b[i] = 0;
    if (s >= hi) return s;
    if (s > lo) lo = s;
  }
  return moved ? lo : 0;
}
export function choose(board: Board, me: number, depth: number, noise = 0): number {
  const b = [...board];
  let best = -1;
  let top = -Infinity;
  for (const c of ORDER) {
    const i = drop(b, c);
    if (i < 0) continue;
    b[i] = me;
    const s =
      (wins(b, i) ? 1e6 : -search(b, -me, depth - 1, -Infinity, Infinity)) + Math.random() * (noise + 0.5);
    b[i] = 0;
    if (s > top) ((top = s), (best = c));
  }
  return best;
}
