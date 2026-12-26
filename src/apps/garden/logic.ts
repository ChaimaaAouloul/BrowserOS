export interface Kind {
  name: string;
  /** Minutes of real time to full bloom when watered. */
  grow: number;
  cost: number;
  sell: number;
  petals: string;
  heart: string;
  shape: 'daisy' | 'tulip' | 'sunflower' | 'rose' | 'bell' | 'lotus' | 'cactus' | 'tomato';
}
export const PLANTS: Record<string, Kind> = {
  daisy: { name: 'Daisy', grow: 1, cost: 2, sell: 5, petals: '#fdfaf0', heart: '#f0b93a', shape: 'daisy' },
  tulip: { name: 'Tulip', grow: 4, cost: 5, sell: 13, petals: '#dd5647', heart: '#b63a31', shape: 'tulip' },
  tomato: {
    name: 'Tomato',
    grow: 12,
    cost: 9,
    sell: 28,
    petals: '#d8432c',
    heart: '#4c8a45',
    shape: 'tomato',
  },
  bell: {
    name: 'Bluebell',
    grow: 30,
    cost: 14,
    sell: 50,
    petals: '#5f80c4',
    heart: '#3f5c9c',
    shape: 'bell',
  },
  sunflower: {
    name: 'Sunflower',
    grow: 90,
    cost: 22,
    sell: 95,
    petals: '#f3b52e',
    heart: '#6b4426',
    shape: 'sunflower',
  },
  rose: { name: 'Rose', grow: 240, cost: 40, sell: 200, petals: '#cf4a6c', heart: '#9d2f50', shape: 'rose' },
  cactus: {
    name: 'Cactus',
    grow: 600,
    cost: 60,
    sell: 360,
    petals: '#e67aa0',
    heart: '#4d9164',
    shape: 'cactus',
  },
  lotus: {
    name: 'Moon lily',
    grow: 1200,
    cost: 120,
    sell: 800,
    petals: '#e9e3f7',
    heart: '#a58bd0',
    shape: 'lotus',
  },
};
export interface Plot {
  kind: string | null;
  /** 0 to 1. */
  grown: number;
  /** Time the soil dries out. */
  wetUntil: number;
}
export interface Garden {
  plots: Plot[];
  coins: number;
  seen: number;
  picked: Record<string, number>;
}
export const WET = 6 * 36e5;
export const bare = (): Plot => ({ kind: null, grown: 0, wetUntil: 0 });
export const start = (now: number): Garden => ({
  plots: Array.from({ length: 6 }, bare),
  coins: 12,
  seen: now,
  picked: {},
});
/** Plants grow while the soil is wet, at a quarter of the speed once dry. */
export function growTo(g: Garden, now: number): Garden {
  const from = g.seen;
  if (now <= from) return g;
  return {
    ...g,
    seen: now,
    plots: g.plots.map((p) => {
      if (!p.kind || p.grown >= 1) return p;
      const wet = Math.max(0, Math.min(now, p.wetUntil) - from);
      const time = wet + (now - from - wet) / 4;
      return { ...p, grown: Math.min(1, p.grown + time / (PLANTS[p.kind].grow * 6e4)) };
    }),
  };
}
const set = (g: Garden, i: number, p: Partial<Plot>): Plot[] =>
  g.plots.map((x, k) => (k === i ? { ...x, ...p } : x));
export function plant(g: Garden, i: number, kind: string): Garden {
  const k = PLANTS[kind];
  return g.plots[i].kind || g.coins < k.cost
    ? g
    : { ...g, coins: g.coins - k.cost, plots: set(g, i, { kind, grown: 0 }) };
}
export const water = (g: Garden, i: number, now: number): Garden => ({
  ...g,
  plots: set(g, i, { wetUntil: now + WET }),
});
export function pick(g: Garden, i: number): Garden {
  const p = g.plots[i];
  if (!p.kind || p.grown < 1) return g;
  return {
    ...g,
    coins: g.coins + PLANTS[p.kind].sell,
    plots: set(g, i, { kind: null, grown: 0 }),
    picked: { ...g.picked, [p.kind]: (g.picked[p.kind] ?? 0) + 1 },
  };
}
export const plotPrice = (n: number) => (n >= 16 ? null : 20 * 2 ** (n - 6 > 6 ? 6 : n - 6));
