export interface Field {
  w: number;
  h: number;
  mines: number;
  /** Set on the first opened cell, so it is never a mine. */
  mine: boolean[] | null;
  open: boolean[];
  flag: boolean[];
  state: 'ready' | 'play' | 'won' | 'lost';
}
export const create = (w: number, h: number, mines: number): Field => ({
  w,
  h,
  mines,
  mine: null,
  open: Array<boolean>(w * h).fill(false),
  flag: Array<boolean>(w * h).fill(false),
  state: 'ready',
});
export function around(f: Field, i: number): number[] {
  const [x, y] = [i % f.w, Math.floor(i / f.w)];
  const out: number[] = [];
  for (let dy = -1; dy <= 1; dy++)
    for (let dx = -1; dx <= 1; dx++)
      if ((dx || dy) && x + dx >= 0 && x + dx < f.w && y + dy >= 0 && y + dy < f.h)
        out.push((y + dy) * f.w + x + dx);
  return out;
}
export const count = (f: Field, i: number) => around(f, i).filter((n) => f.mine?.[n]).length;
function place(f: Field, safe: number, random: () => number): boolean[] {
  const no = new Set([safe, ...around(f, safe)]);
  const cells = f.open.map((_, i) => i).filter((i) => !no.has(i));
  const mine = Array<boolean>(f.w * f.h).fill(false);
  for (let k = 0; k < f.mines && cells.length; k++)
    mine[cells.splice(Math.floor(random() * cells.length), 1)[0]] = true;
  return mine;
}
export function reveal(f0: Field, i: number, random = Math.random): Field {
  if (f0.state === 'won' || f0.state === 'lost' || f0.flag[i]) return f0;
  const f = {
    ...f0,
    open: [...f0.open],
    state: 'play' as Field['state'],
    mine: f0.mine ?? place(f0, i, random),
  };
  // Opening a satisfied number opens its neighbours.
  const todo = f.open[i]
    ? around(f, i).filter((n) => f.flag[n]).length === count(f, i)
      ? around(f, i)
      : []
    : [i];
  while (todo.length) {
    const c = todo.pop()!;
    if (f.open[c] || f.flag[c]) continue;
    f.open[c] = true;
    if (f.mine[c]) f.state = 'lost';
    else if (!count(f, c)) todo.push(...around(f, c));
  }
  if (f.state !== 'lost' && f.open.every((o, k) => o || f.mine[k])) f.state = 'won';
  return f;
}
export const mark = (f: Field, i: number): Field =>
  f.open[i] || f.state === 'won' || f.state === 'lost'
    ? f
    : { ...f, flag: f.flag.map((v, k) => (k === i ? !v : v)) };
