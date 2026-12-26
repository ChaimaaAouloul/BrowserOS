import type { Dir } from '@/ui/game';

export interface SnakeState {
  n: number;
  body: [number, number][];
  dir: Dir;
  queue: Dir[];
  food: [number, number];
  score: number;
  random: () => number;
}
const V: Record<Dir, [number, number]> = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };

export function createSnake(n: number, random: () => number = Math.random): SnakeState {
  const m = Math.floor(n / 2);
  const s: SnakeState = {
    n,
    body: [
      [m, m],
      [m - 1, m],
      [m - 2, m],
    ],
    dir: 'right',
    queue: [],
    food: [m + 4, m],
    score: 0,
    random,
  };
  return s;
}
/** Up to two turns are remembered, so quick corners register. Reversing is ignored. */
export function turn(s: SnakeState, d: Dir): void {
  const last = s.queue[s.queue.length - 1] ?? s.dir;
  if (d === last || (V[d][0] === -V[last][0] && V[d][1] === -V[last][1]) || s.queue.length >= 2) return;
  s.queue.push(d);
}
export function stepSnake(s: SnakeState): 'move' | 'eat' | 'dead' {
  s.dir = s.queue.shift() ?? s.dir;
  const [hx, hy] = s.body[0];
  const x = hx + V[s.dir][0];
  const y = hy + V[s.dir][1];
  const eats = x === s.food[0] && y === s.food[1];
  // The tail moves away this turn unless the snake grows, so its cell is free.
  const solid = eats ? s.body : s.body.slice(0, -1);
  if (x < 0 || y < 0 || x >= s.n || y >= s.n || solid.some(([a, b]) => a === x && b === y)) return 'dead';
  s.body.unshift([x, y]);
  if (!eats) {
    s.body.pop();
    return 'move';
  }
  s.score++;
  const free: [number, number][] = [];
  for (let i = 0; i < s.n; i++)
    for (let j = 0; j < s.n; j++) if (!s.body.some(([a, b]) => a === i && b === j)) free.push([i, j]);
  if (free.length) s.food = free[Math.floor(s.random() * free.length)];
  return 'eat';
}
