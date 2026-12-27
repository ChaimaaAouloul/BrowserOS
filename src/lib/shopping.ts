import { uid } from '@/os/sdk';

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
