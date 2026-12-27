export interface Note {
  id: string;
  html: string;
  folder: string;
  tags: string[];
  pinned: boolean;
  updated: number;
}
const SIGNS: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', nbsp: ' ', '#39': "'" };
/** The words of a note. Quicker than building its page, which counts with thousands of notes. */
export const plainText = (html: string) =>
  html
    .replace(/<(?:br|\/p|\/div|\/li|\/h\d|\/tr)\b[^>]*>/gi, '\n')
    .replace(/<[^>]*>/g, '')
    .replace(/&(amp|lt|gt|quot|nbsp|#39);/g, (_, x: string) => SIGNS[x])
    .replace(/\n{3,}/g, '\n\n')
    .trim();
const known = new WeakMap<Note, string>();
/** Kept for as long as the note does not change. */
export function textOf(n: Note): string {
  let t = known.get(n);
  if (t === undefined) known.set(n, (t = plainText(n.html)));
  return t;
}
