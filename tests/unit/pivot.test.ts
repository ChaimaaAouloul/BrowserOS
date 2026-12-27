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
  it('put the days of a month together', () => {
    const days: Cells = {
      A1: 'Day',
      B1: 'Sold',
      A2: '2026-01-31',
      B2: '1',
      A3: '2026-02-01',
      B3: '2',
      A4: '2026-02-28',
      B4: '4',
      A5: '2025-12-31',
      B5: '8',
    };
    const on = evaluator(days);
    const s = summary(
      on,
      { a: 0, c: 1, first: 1, d: 4 },
      { rows: 0, cols: null, values: 1, way: 'sum', rowsByMonth: true },
      { sheet: 'S', corner: 'Day', total: 'T', value: 'Sold' },
    );
    const g = evaluator(s.cells, { S: days });
    expect(['A2', 'B2', 'A3', 'B3', 'A4', 'B4', 'B5'].map((id) => g(id).value)).toEqual([
      '2025-12-01',
      8,
      '2026-01-01',
      1,
      '2026-02-01',
      6,
      15,
    ]);
  });
  it('give the answers Excel gives', () => {
    const c: Cells = { A1: '2025-03-15', A2: '2026-12-10', A3: '4', B1: 'x' };
    const f = (x: string) => evaluator({ ...c, C1: x })('C1');
    for (const [formula, value] of [
      ['=DATEDIF(A1,A2,"ym")', 8],
      ['=DATEDIF(A1,A2,"md")', 25],
      ['=DATEDIF(A1,A2,"yd")', 270],
      ['=MAX(A1:A2)', '2026-12-10'],
      ['=MAX(A1:A3)', 4],
      ['=0.1+0.2=0.3', true],
      ['=1<"a"', true],
      ['=1="1"', false],
      ['=SEARCH("h?l","ohello")', 2],
      ['=SUBSTITUTE("a-b-c","-","+",2)', 'a-b+c'],
      ['=COUNTIF(B1:B9,"")', 8],
      ['=COUNTBLANK(B1:B9)', 8],
      ['=ROWS(B1:B90)', 90],
    ] as const)
      expect(f(formula).value, formula).toBe(value);
  });
  it('compare dates and use wildcards like Excel', () => {
    const c: Cells = {
      A1: '2026-01-05',
      A2: '2026-03-01',
      A3: 'apple',
      A4: 'a*c',
      B1: '1',
      B2: '2',
      B3: '4',
      B4: '8',
    };
    const f = (x: string) => evaluator({ ...c, C1: x })('C1').value;
    expect(f('=SUMIF(A1:A4,">=2026-02-01",B1:B4)')).toBe(2);
    expect(f('=SUMIF(A1:A4,"<"&A2,B1:B4)')).toBe(1);
    expect(f('=SUMIF(A1:A4,"a*",B1:B4)')).toBe(12);
    expect(f('=SUMIF(A1:A4,"a~*c",B1:B4)')).toBe(8);
    expect(f('=COUNTIF(A1:A4,"<>a*")')).toBe(2);
  });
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
