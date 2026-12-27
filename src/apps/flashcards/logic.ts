import { addDays, dayKey } from '@/os/util';

export interface Card {
  id: string;
  front: string;
  back: string;
  /** Next review day. */
  due: string;
  /** Days until the following review. */
  gap: number;
  ease: number;
}
export type Grade = 'again' | 'hard' | 'good' | 'easy';
/** Spaced repetition, a small SM-2 variant. */
export function review(c: Card, g: Grade, today = new Date()): Card {
  let { gap, ease } = c;
  if (g === 'again') ((gap = 0), (ease = Math.max(1.3, ease - 0.2)));
  else if (g === 'hard') ((gap = Math.max(1, Math.round(gap * 1.2))), (ease = Math.max(1.3, ease - 0.15)));
  else if (g === 'good') gap = gap === 0 ? 1 : gap === 1 ? 3 : Math.round(gap * ease);
  else ((gap = gap === 0 ? 3 : Math.round(gap * ease * 1.3)), (ease += 0.15));
  gap = Math.min(gap, 3650);
  return { ...c, gap, ease, due: dayKey(addDays(today, gap)) };
}
/** One card per line: front and back separated by a tab, ";" or " - ". */
export function parseCards(text: string): [string, string][] {
  return text
    .split(/\r?\n/)
    .map((l) => /^(.+?)\t(.+)$/.exec(l.trim()) ?? /^(.+?)(?:;| [-–=] )(.+)$/.exec(l.trim()))
    .filter((m) => !!m)
    .map((m) => [m[1].trim(), m[2].trim()]);
}
/** The same list again, one card per line, ready for "Paste a list" or for a spreadsheet. */
export const listText = (cards: Card[]) =>
  cards.map((c) => [c.front, c.back].map((t) => t.replace(/\s+/g, ' ').trim()).join('\t')).join('\n') + '\n';
