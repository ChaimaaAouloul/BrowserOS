// i18n: all
export interface Pet {
  name: string;
  kind: 'cat' | 'dog' | 'dragon' | 'bunny';
  color: string;
  born: number;
  seen: number;
  /** 0 to 100, high is good. */
  food: number;
  fun: number;
  clean: number;
  rest: number;
  asleep: boolean;
  love: number;
}
const clamp = (v: number) => Math.max(0, Math.min(100, v));
/** Needs drop slowly, and never to zero on their own: a forgotten pet is grumpy, not dead. */
export function passTime(p: Pet, now: number): Pet {
  const h = Math.max(0, now - p.seen) / 36e5;
  if (h < 1 / 3600) return p;
  const fall = (v: number, perHour: number) => Math.min(v, Math.max(12, v - perHour * h));
  const rest = p.asleep ? clamp(p.rest + 60 * h) : fall(p.rest, 5);
  return {
    ...p,
    seen: now,
    food: fall(p.food, p.asleep ? 4 : 8),
    fun: fall(p.fun, p.asleep ? 2 : 9),
    clean: fall(p.clean, 4),
    rest,
    asleep: p.asleep && rest < 100,
  };
}
export type Act = 'feed' | 'play' | 'wash' | 'pet';
export function care(p: Pet, a: Act): { pet: Pet; say: string } {
  const n = { ...p, asleep: false };
  if (a === 'feed') {
    if (p.food > 92) return { pet: p, say: 'Too full for another bite' };
    n.food = clamp(p.food + 28);
    n.clean = clamp(p.clean - 4);
  } else if (a === 'play') {
    if (p.rest < 18) return { pet: p, say: 'Too tired to play' };
    n.fun = clamp(p.fun + 26);
    n.rest = clamp(p.rest - 8);
    n.food = clamp(p.food - 5);
  } else if (a === 'wash') n.clean = 100;
  else n.fun = clamp(p.fun + 3);
  n.love = p.love + (a === 'pet' ? 1 : 3);
  return { pet: n, say: { feed: 'Yum!', play: 'Again, again!', wash: 'All clean', pet: 'So happy' }[a] };
}
export const mood = (p: Pet) => {
  if (p.asleep) return 'asleep';
  const [low, v] = (
    [
      ['hungry', p.food],
      ['bored', p.fun],
      ['dirty', p.clean],
      ['sleepy', p.rest],
    ] as const
  ).reduce((a, b) => (b[1] < a[1] ? b : a));
  return v < 35 ? low : p.food + p.fun + p.clean + p.rest > 300 ? 'delighted' : 'content';
};
export const stage = (p: Pet) => (p.love < 25 ? 'baby' : p.love < 120 ? 'young' : 'grown up');
