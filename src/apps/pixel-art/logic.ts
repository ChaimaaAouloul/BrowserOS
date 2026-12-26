/** Row by row, one colour per cell, "" for transparent. */
export type Frame = string[];
/** Cells on a straight line between two cells, both included (Bresenham). */
export function line(a: number, b: number, n: number): number[] {
  let [x, y] = [a % n, Math.floor(a / n)];
  const [x1, y1] = [b % n, Math.floor(b / n)];
  const dx = Math.abs(x1 - x);
  const dy = -Math.abs(y1 - y);
  let err = dx + dy;
  const out: number[] = [];
  for (;;) {
    out.push(y * n + x);
    if (x === x1 && y === y1) return out;
    const e = 2 * err;
    if (e >= dy) ((err += dy), (x += x < x1 ? 1 : -1));
    if (e <= dx) ((err += dx), (y += y < y1 ? 1 : -1));
  }
}
export function paint(f: Frame, n: number, cells: number[], color: string, mirror: boolean): Frame {
  const out = [...f];
  for (const i of cells) {
    out[i] = color;
    if (mirror) out[i - (i % n) + n - 1 - (i % n)] = color;
  }
  return out;
}
export function fill(f: Frame, n: number, start: number, color: string): Frame {
  const from = f[start];
  if (from === color) return f;
  const out = [...f];
  const todo = [start];
  while (todo.length) {
    const i = todo.pop()!;
    if (out[i] !== from) continue;
    out[i] = color;
    if (i % n) todo.push(i - 1);
    if (i % n < n - 1) todo.push(i + 1);
    if (i >= n) todo.push(i - n);
    if (i < n * (n - 1)) todo.push(i + n);
  }
  return out;
}
