import { describe, expect, it } from 'vitest';
import { groupsOf, summary, type Way } from '@/lib/pivot';
import { evaluator, type Cells } from '@/lib/sheet';

const rows = [
  ['City', 'Year', 'Kind', 'Sold'],
  ['Rabat', '2025', 'Tea', '10'],
  ['Paris', '2026', 'Tea', '5'],
  ['rabat', '2026', 'Coffee', '7'],
  ['Paris', '2025', 'a*b?', '=2*4'],
  ['', '2025', 'Tea', '100'],
  ['Rabat', '2026', 'Tea', ''],
];
const cells: Cells = {};
rows.forEach((r, y) => r.forEach((v, x) => v && (cells['ABCD'[x] + (y + 1)] = v)));
const get = evaluator(cells);
const t = { a: 0, c: 3, first: 1, d: 6 };
const make = (r: number, c: number | null, way: Way) => {
  const s = summary(
    get,
    t,
    { rows: r, cols: c, values: 3, way },
    { sheet: "Bob's shop", corner: 'x', total: 'Total', value: 'Sold' },
  );
  const g = evaluator(s.cells, { "Bob's shop": cells });
  return (id: string) => g(id).error ?? g(id).value;
};
describe('summary tables', () => {
  it('group without a difference between capitals', () => {
    expect(groupsOf(get, t, 0)).toEqual(['Paris', 'Rabat']);
    expect(groupsOf(get, t, 1)).toEqual(['2025', '2026']);
  });
  it('add up by one column', () => {
    const v = make(0, null, 'sum');
    expect([v('A2'), v('B2'), v('A3'), v('B3'), v('A4'), v('B4')]).toEqual([
      'Paris',
      13,
      'Rabat',
      17,
      'Total',
      30,
    ]);
  });
  it('add up by two columns, numbers among them', () => {
    const v = make(0, 1, 'sum');
    expect(['B2', 'C2', 'D2'].map(v)).toEqual([8, 5, 13]);
    expect(['B4', 'C4', 'D4'].map(v)).toEqual([18, 12, 30]);
  });
  it('count and average', () => {
    expect(['B2', 'B3', 'B4'].map(make(0, null, 'count'))).toEqual([2, 3, 5]);
    expect(['B2', 'B3', 'B4'].map(make(0, null, 'average'))).toEqual([6.5, 8.5, 7.5]);
    expect(make(0, 2, 'average')('C2')).toBe('');
  });
});
