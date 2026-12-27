import { describe, expect, it } from 'vitest';
import { carryOn } from '@/lib/fill';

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
