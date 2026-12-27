import { expect, it } from 'vitest';
import { placesOf } from '@/lib/find';
import { matches, readNumber } from '@/os/util';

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
it('reads numbers as people write them', () => {
  for (const [text, n] of [
    ['1 234,5', 1234.5],
    ['1,234.5', 1234.5],
    ['1.234,5', 1234.5],
    ['1,234,567', 1234567],
    ['1.234.567', 1234567],
    ['1,234', 1234],
    ['-1,5', -1.5],
    ['−2.25', -2.25],
    ['١٢٫٥', 12.5],
    ['0.001', 0.001],
    ['1e3', 1000],
  ] as [string, number][])
    expect(readNumber(text), text).toBe(n);
  expect(readNumber('1,234', true)).toBe(1.234);
  for (const t of ['', 'abc', '1,2,3']) expect(readNumber(t), t).toBeNaN();
});
