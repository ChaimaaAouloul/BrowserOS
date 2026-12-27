import { expect, it } from 'vitest';
import { placesOf } from '@/lib/find';
import { matches } from '@/os/util';

it('searches without accents or capitals', () => {
  for (const [text, q] of [
    ['Été à Tétouan', 'ete tet'],
    ['Cœur', 'coeur'],
    ['STRASSE', 'straße'],
    ['أحمد في المدرسة', 'احمد المدرسه'],
    ['كِتَاب', 'كتاب'],
    ['mañana', 'MANANA'],
    ['anything', ''],
  ])
    expect(matches(text, q), text).toBe(true);
  expect(matches('Été', 'eta')).toBe(false);
});
it('keeps every place in the text when reading, and stays exact when replacing', () => {
  expect(placesOf('İ 😀 Où étais-tu, ou bien', 'ou', true)).toEqual([5, 18]);
  expect(placesOf('Où étais-tu, ou bien', 'ou')).toEqual([13]);
});
