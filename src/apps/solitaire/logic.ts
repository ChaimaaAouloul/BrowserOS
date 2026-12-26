import { rng, shuffle } from '@/os/sdk';

/** Klondike. A card is suit * 13 + rank (0 is the ace); suits 0 and 1 are red. */
export interface State {
  stock: number[];
  waste: number[];
  found: number[][];
  tab: { down: number[]; up: number[] }[];
  draw: 1 | 3;
  moves: number;
}
export type Place = 'waste' | `f${number}` | `t${number}`;
export const rank = (c: number) => c % 13;
export const suit = (c: number) => Math.floor(c / 13);
export const red = (c: number) => c < 26;
export function deal(draw: 1 | 3, seed: number): State {
  const d = shuffle(
    Array.from({ length: 52 }, (_, i) => i),
    rng(seed),
  );
  const tab = Array.from({ length: 7 }, (_, i) => {
    const down = d.splice(0, i);
    return { down, up: d.splice(0, 1) };
  });
  return { stock: d, waste: [], found: [[], [], [], []], tab, draw, moves: 0 };
}
const copy = (s: State): State => ({
  ...s,
  stock: [...s.stock],
  waste: [...s.waste],
  found: s.found.map((f) => [...f]),
  tab: s.tab.map((t) => ({ down: [...t.down], up: [...t.up] })),
  moves: s.moves + 1,
});
export function turnStock(s: State): State | null {
  if (!s.stock.length && !s.waste.length) return null;
  const n = copy(s);
  if (!n.stock.length) {
    n.stock = n.waste.reverse();
    n.waste = [];
  } else n.waste.push(...n.stock.splice(-n.draw).reverse());
  return n;
}
/** The card and everything lying on it. */
export function lifted(s: State, from: Place, card: number): number[] {
  if (from === 'waste') return s.waste.at(-1) === card ? [card] : [];
  const pile = from[0] === 'f' ? s.found[+from[1]] : s.tab[+from[1]].up;
  const i = pile.indexOf(card);
  return i < 0 || (from[0] === 'f' && i < pile.length - 1) ? [] : pile.slice(i);
}
export function fits(s: State, cards: number[], to: Place): boolean {
  if (!cards.length || to === 'waste') return false;
  const c = cards[0];
  if (to[0] === 'f') {
    const f = s.found[+to[1]];
    return cards.length === 1 && (f.length ? suit(f[0]) === suit(c) && f.length === rank(c) : rank(c) === 0);
  }
  const t = s.tab[+to[1]];
  const top = t.up.at(-1);
  return top === undefined ? rank(c) === 12 : red(top) !== red(c) && rank(top) === rank(c) + 1;
}
export function move(s: State, from: Place, card: number, to: Place): State | null {
  const cards = lifted(s, from, card);
  if (from === to || !fits(s, cards, to)) return null;
  const n = copy(s);
  if (from === 'waste') n.waste.pop();
  else if (from[0] === 'f') n.found[+from[1]].pop();
  else {
    const t = n.tab[+from[1]];
    t.up.splice(-cards.length);
    if (!t.up.length && t.down.length) t.up.push(t.down.pop()!);
  }
  (to[0] === 'f' ? n.found[+to[1]] : n.tab[+to[1]].up).push(...cards);
  return n;
}
/** Where a click should send a card: foundations first, then a useful column. */
export function target(s: State, from: Place, card: number): Place | null {
  const cards = lifted(s, from, card);
  for (let i = 0; i < 4; i++) if (from[0] !== 'f' && fits(s, cards, `f${i}`)) return `f${i}`;
  const whole = from[0] === 't' && !s.tab[+from[1]].down.length && s.tab[+from[1]].up[0] === card;
  for (const empty of [false, true])
    for (let i = 0; i < 7; i++) {
      const none = !s.tab[i].up.length;
      if (none !== empty || (none && whole) || from === `t${i}`) continue;
      if (fits(s, cards, `t${i}`)) return `t${i}`;
    }
  return null;
}
export const won = (s: State) => s.found.every((f) => f.length === 13);
/** With every card face up and the stock empty, the rest is only sorting. */
export const solved = (s: State) =>
  !won(s) && !s.stock.length && s.waste.length < 2 && s.tab.every((t) => !t.down.length);
export function autoStep(s: State): State | null {
  const tops: [Place, number][] = [
    ...(s.waste.length ? [['waste', s.waste.at(-1)!] as [Place, number]] : []),
    ...s.tab.flatMap((t, i): [Place, number][] => (t.up.length ? [[`t${i}`, t.up.at(-1)!]] : [])),
  ];
  for (const [p, c] of tops)
    for (let i = 0; i < 4; i++) if (fits(s, [c], `f${i}`)) return move(s, p, c, `f${i}`);
  return null;
}
/** A move worth suggesting, or null when only the stock is left. */
export function hint(s: State): { from: Place; card: number; to: Place } | null {
  const tries: [Place, number][] = [
    ...s.tab.flatMap((t, i): [Place, number][] =>
      t.up.length
        ? [
            [`t${i}`, t.up[0]],
            [`t${i}`, t.up.at(-1)!],
          ]
        : [],
    ),
    ...(s.waste.length ? [['waste', s.waste.at(-1)!] as [Place, number]] : []),
  ];
  for (const [from, card] of tries) {
    const to = target(s, from, card);
    if (!to) continue;
    // Moving part of a column to another equal column changes nothing.
    if (from[0] === 't' && to[0] === 't' && s.tab[+from[1]].up[0] !== card) continue;
    return { from, card, to };
  }
  return null;
}
