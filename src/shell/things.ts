import { occurrence } from '@/lib/calendar';
import type { CalEvent, Task } from '@/lib/data-types';
import type { Recipe } from '@/lib/recipes';
import { getAppData } from '@/os/appdata';
import { addDays, dayKey, fold, fromDayKey, matches } from '@/os/util';

/** What the search of the desktop finds inside apps. The journal is left out on purpose: it is private. */
export interface Thing {
  app: 'notes' | 'tasks' | 'calendar' | 'recipes';
  id: string;
  title: string;
  /** Around the word found, a day, or nothing. */
  sub: string;
}
interface Note {
  id: string;
  html: string;
  tags: string[];
  updated: number;
}
const SIGNS: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', nbsp: ' ', '#39': "'" };
/** Good enough to search in, and much quicker than building the page of every note at each letter. */
export const plainText = (html: string) =>
  html
    .replace(/<(?:br|\/p|\/div|\/li|\/h\d|\/tr)\b[^>]*>/gi, '\n')
    .replace(/<[^>]*>/g, '')
    .replace(/&(amp|lt|gt|quot|nbsp|#39);/g, (_, x: string) => SIGNS[x]);
/** The line that holds the first word looked for, cut to what fits. */
function around(text: string, query: string): string {
  const word = fold(query).split(/\s+/)[0];
  const line =
    text
      .split('\n')
      .find((l) => fold(l).includes(word))
      ?.trim() ?? '';
  const at = Math.max(0, fold(line).indexOf(word) - 24);
  return (at ? '…' : '') + line.slice(at, at + 90);
}
const day = (key: string) =>
  fromDayKey(key).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'long' });

export function findThings(query: string, limit = 4): Thing[] {
  if (query.trim().length < 2) return [];
  const today = dayKey();
  const notes = getAppData<Note[]>('notes.items', [])
    .map((n) => ({ n, text: plainText(n.html).trim() }))
    .filter(({ n, text }) => matches(`${text} ${n.tags.join(' ')}`, query))
    .sort((a, b) => b.n.updated - a.n.updated)
    .slice(0, limit)
    .map(({ n, text }): Thing => {
      const title = text.split('\n')[0].slice(0, 80);
      const sub = around(text.slice(text.split('\n')[0].length), query);
      return { app: 'notes', id: n.id, title, sub };
    });
  const tasks = getAppData<Task[]>('tasks.items', [])
    .filter((t) => matches(`${t.title} ${t.note}`, query))
    .sort((a, b) => +a.done - +b.done || (a.due ?? '9').localeCompare(b.due ?? '9'))
    .slice(0, limit)
    .map((t): Thing => ({ app: 'tasks', id: t.id, title: t.title, sub: t.due ? day(t.due) : '' }));
  /** The next time in the coming year, or the day it was. */
  const next = (e: CalEvent) => {
    if (e.repeat === 'none') return e.date;
    for (let i = 0; i < 366; i++) {
      const k = dayKey(addDays(new Date(), i));
      if (occurrence(e, k)) return k;
    }
    return e.date;
  };
  const events = getAppData<CalEvent[]>('calendar.events', [])
    .filter((e) => matches(`${e.title} ${e.note}`, query))
    .map((e) => ({ e, at: next(e) }))
    // What comes first, then what is over, the latest before.
    .sort((a, b) =>
      a.at >= today !== b.at >= today
        ? +(b.at >= today) - +(a.at >= today)
        : a.at >= today
          ? a.at.localeCompare(b.at)
          : b.at.localeCompare(a.at),
    )
    .slice(0, limit)
    .map(({ e, at }): Thing => {
      return { app: 'calendar', id: `${e.id} ${at}`, title: e.title, sub: `${day(at)} ${e.start}`.trim() };
    });
  const recipes = (getAppData<Recipe[] | null>('recipes', null) ?? [])
    .filter((r) => matches(r.name, query))
    .slice(0, limit)
    .map((r): Thing => ({ app: 'recipes', id: r.id, title: r.name, sub: '' }));
  return [...notes, ...tasks, ...events, ...recipes];
}
