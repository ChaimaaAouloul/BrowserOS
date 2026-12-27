import { describe, expect, it } from 'vitest';
import { carryOn } from '@/lib/fill';
import { cleanFilter, entriesOf, hiddenRows, moveFilter, type Filter } from '@/lib/filter';
import { evaluator } from '@/lib/sheet';

describe('carrying on a row or a column', () => {
  it.each([
    [
      ['1', '2'],
      ['3', '4', '5'],
    ],
    [
      ['10', '7.5'],
      ['5', '2.5', '0'],
    ],
    [
      ['0.1', '0.2'],
      ['0.3', '0.4', '0.5'],
    ],
    [['5'], ['5', '5', '5']],
    [
      ['1', '2', '5'],
      ['1', '2', '5'],
    ],
    [
      ['10%', '20%'],
      ['30%', '40%', '50%'],
    ],
    [['2026-12-30'], ['2026-12-31', '2027-01-01', '2027-01-02']],
    [
      ['2026-01-05', '2026-01-12'],
      ['2026-01-19', '2026-01-26', '2026-02-02'],
    ],
    [
      ['2025-12-31', '2026-01-31'],
      ['2026-02-28', '2026-03-31', '2026-04-30'],
    ],
    [['Week 1'], ['Week 2', 'Week 3', 'Week 4']],
    [
      ['A08', 'A10'],
      ['A12', 'A14', 'A16'],
    ],
    [
      ['A1', 'B2'],
      ['A1', 'B2', 'A1'],
    ],
    [['Saturday'], ['Sunday', 'Monday', 'Tuesday']],
    [['Nov'], ['Dec', 'Jan', 'Feb']],
    [
      ['January', 'April'],
      ['July', 'October', 'January'],
    ],
    [['lundi'], ['mardi', 'mercredi', 'jeudi']],
    [
      ['tea', 'milk'],
      ['tea', 'milk', 'tea'],
    ],
    [['=A1+$B$1'], ['=A2+$B$1', '=A3+$B$1', '=A4+$B$1']],
    [['007'], ['007', '007', '007']],
  ])('%j', (from, to) => expect(carryOn(from, 3, true, false, ['fr', 'en'])).toEqual(to));
  it('goes the other way and sideways', () => {
    expect(carryOn(['5', '6'], 3, true, true)).toEqual(['4', '3', '2']);
    expect(carryOn(['Monday'], 1, true, true)).toEqual(['Sunday']);
    expect(carryOn(['=A1'], 2, false)).toEqual(['=B1', '=C1']);
    expect(carryOn(['a', 'b', 'c'], 4, true, true)).toEqual(['c', 'b', 'a', 'c']);
  });
});

describe('showing only some rows', () => {
  const cells = {
    A1: 'Kind',
    B1: 'Sold',
    A2: 'tea',
    B2: '10',
    A3: 'milk',
    B3: '9',
    A4: 'tea',
    B4: '=1+1',
    B5: '9',
  };
  const get = evaluator(cells);
  const f: Filter = { area: [0, 1, 1, 4], off: { 0: ['tea'] } };
  it('hides, lists and counts', () => {
    expect([...hiddenRows(f, get, {})]).toEqual([1, 3]);
    expect([...hiddenRows({ ...f, off: { 0: ['milk'], 1: ['9', '2'] } }, get, {})]).toEqual([2, 3, 4]);
    expect(entriesOf(get, {}, f.area, 0)).toEqual([
      ['milk', 1],
      ['tea', 2],
      ['', 1],
    ]);
    expect(entriesOf(get, {}, f.area, 1)).toEqual([
      ['2', 1],
      ['9', 2],
      ['10', 1],
    ]);
  });
  it('follows rows and columns that come and go', () => {
    expect(moveFilter(f, 'row', 0, 2)?.area).toEqual([0, 3, 1, 6]);
    expect(moveFilter(f, 'row', 2, 1)?.area).toEqual([0, 1, 1, 5]);
    expect(moveFilter(f, 'row', 2, -1)?.area).toEqual([0, 1, 1, 3]);
    expect(moveFilter(f, 'row', 0, -5)).toBeUndefined();
    expect(moveFilter(f, 'col', 0, 1)).toEqual({ area: [1, 1, 2, 4], off: { 1: ['tea'] } });
    expect(moveFilter(f, 'col', 0, -1)).toBeUndefined();
    expect(moveFilter({ ...f, off: { 1: ['9'] } }, 'col', 0, -1)).toEqual({
      area: [0, 1, 0, 4],
      off: { 0: ['9'] },
    });
  });
  it('takes nothing strange from a file', () => {
    for (const bad of [
      null,
      1,
      {},
      { area: [0, 1, 1], off: {} },
      { area: [0, 5, 1, 2], off: { 0: ['a'] } },
      { area: f.area, off: { 7: ['a'] } },
    ])
      expect(cleanFilter(bad)).toBeUndefined();
  });
});
