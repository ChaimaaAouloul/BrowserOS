// i18n: list
import { shuffle } from '@/os/sdk';

export const TOPICS = ['Add', 'Subtract', 'Multiply', 'Divide', 'Powers', 'Percent', 'Equations'] as const;
export type Topic = (typeof TOPICS)[number];
export const LEVELS = ['Easy', 'Medium', 'Hard'] as const;
export type Level = (typeof LEVELS)[number];
export interface Task {
  ask: string;
  answer: number;
}
const int = (a: number, b: number) => a + Math.floor(Math.random() * (b - a + 1));

/** Every answer is a whole number, so typing it is quick. */
export function makeTask(topics: readonly Topic[], level: Level): Task {
  const t = shuffle([...(topics.length ? topics : TOPICS)])[0];
  const k = LEVELS.indexOf(level);
  const top = [10, 50, 500][k];
  const f = [10, 12, 25][k];
  switch (t) {
    case 'Add': {
      const [a, b] = [int(1, top), int(1, top)];
      return { ask: `${a} + ${b}`, answer: a + b };
    }
    case 'Subtract': {
      const [a, b] = [int(1, top), int(1, top)];
      return k < 2 ? { ask: `${a + b} − ${a}`, answer: b } : { ask: `${a} − ${b}`, answer: a - b };
    }
    case 'Multiply': {
      const [a, b] = [int(2, f), int(2, k === 2 ? 25 : 10)];
      return { ask: `${a} × ${b}`, answer: a * b };
    }
    case 'Divide': {
      const [a, b] = [int(2, f), int(2, k === 2 ? 25 : 10)];
      return { ask: `${a * b} ÷ ${a}`, answer: b };
    }
    case 'Powers': {
      if (Math.random() < 0.4) {
        const a = int(2, [10, 15, 25][k]);
        return { ask: `√${a * a}`, answer: a };
      }
      const e = k && Math.random() < 0.4 ? 3 : 2;
      const a = int(2, e === 3 ? [5, 6, 10][k] : [10, 15, 25][k]);
      return { ask: `${a}${e === 3 ? '³' : '²'}`, answer: a ** e };
    }
    case 'Percent': {
      const p = shuffle(
        [
          [10, 50],
          [5, 10, 20, 25, 50, 75],
          [5, 12, 15, 35, 45, 60, 85],
        ][k],
      )[0];
      const n = int(1, [10, 20, 40][k]) * (p % 25 === 0 ? 4 : p % 5 === 0 ? 20 : 25);
      return { ask: `${p}% of ${n}`, answer: (p * n) / 100 };
    }
    case 'Equations': {
      const x = int(k ? -9 : 1, 9 + k * 3);
      const a = int(2, 5 + k * 4);
      const b = int(1, 10 + k * 10);
      if (k < 2) return { ask: `${a}x + ${b} = ${a * x + b}, x`, answer: x };
      const c = int(1, a - 1);
      const right = (a - c) * x + b;
      return {
        ask: `${a}x + ${b} = ${c === 1 ? '' : c}x ${right < 0 ? '−' : '+'} ${Math.abs(right)}, x`,
        answer: x,
      };
    }
  }
}
