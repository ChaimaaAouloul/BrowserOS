import { uid } from '@/os/sdk';
import { parseAmount, scale } from './recipes';

export interface Buy {
  id: string;
  text: string;
  done: boolean;
}
export interface List {
  id: string;
  name: string;
  items: Buy[];
}
export const firstList = (): List[] => [{ id: 'main', name: 'Groceries', items: [] }];
/** "Milk, bread" is two things, "1,5 l of milk" is one. The Arabic comma counts too. */
export const split = (text: string) => text.split(/\n|[,،](?!\d)/);
/** Adds lines to a list, skipping what is already waiting there. */
export function addTo(lists: List[], id: string, lines: string[]): List[] {
  const all = lists.length ? lists : firstList();
  const target = all.some((l) => l.id === id) ? id : all[0].id;
  return all.map((l) => {
    if (l.id !== target) return l;
    const open = new Set(l.items.filter((i) => !i.done).map((i) => i.text.toLowerCase()));
    const fresh = lines
      .map((t) => t.trim())
      .filter((t) => t && !open.has(t.toLowerCase()) && open.add(t.toLowerCase()));
    return { ...l, items: [...l.items, ...fresh.map((text) => ({ id: uid(), text, done: false }))] };
  });
}
/** Adds what recipes need. "1 onion" for two dishes, or on top of one that waits, makes "2 onion". */
export function addAmounts(lists: List[], id: string, lines: string[]): List[] {
  const all = lists.length ? lists : firstList();
  const target = all.find((l) => l.id === id) ?? all[0];
  let items = [...target.items];
  const plain: string[] = [];
  for (const line of lines) {
    const [n, rest] = parseAmount(line);
    const i =
      n === null
        ? -1
        : items.findIndex((x) => {
            const [m, r] = parseAmount(x.text);
            return !x.done && m !== null && r.toLowerCase() === rest.toLowerCase();
          });
    if (n === null) plain.push(line);
    else if (i < 0) items = [...items, { id: uid(), text: line.trim(), done: false }];
    else {
      const sum = parseAmount(items[i].text)[0]! + n;
      items[i] = { ...items[i], text: scale(`1 ${rest}`, sum) };
    }
  }
  return addTo(
    all.map((l) => (l === target ? { ...l, items } : l)),
    target.id,
    plain,
  );
}
/** How often each thing was bought. The most usual 60 are kept. */
export type Usual = Record<string, number>;
export function remember(usual: Usual, items: Buy[]): Usual {
  const next = new Map(Object.entries(usual));
  for (const { text } of items) {
    const known = [...next.keys()].find((k) => k.toLowerCase() === text.toLowerCase()) ?? text;
    next.set(known, (next.get(known) ?? 0) + 1);
  }
  return Object.fromEntries([...next].sort((a, b) => b[1] - a[1]).slice(0, 60));
}
/** What is bought often and not on the list yet. */
export const suggest = (usual: Usual, items: Buy[]): string[] => {
  const there = new Set(items.map((i) => i.text.toLowerCase()));
  return Object.keys(remember(usual, [])).filter((t) => !there.has(t.toLowerCase()));
};
