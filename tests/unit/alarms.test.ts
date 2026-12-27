import { expect, it } from 'vitest';
import { minutesSince, ringsAt } from '@/shell/services';

it('finds the minutes a sleeping tab missed', () => {
  const t = new Date(2026, 11, 28, 7, 30).getTime();
  expect(minutesSince(0, t + 5000)).toEqual([t]);
  expect(minutesSince(t, t + 59_000)).toEqual([]);
  expect(minutesSince(t, t + 180_500)).toEqual([t + 60_000, t + 120_000, t + 180_000]);
  expect(minutesSince(t, t + 3_600_000)).toHaveLength(10);
  const a = { id: 'a', time: '07:30', label: '', days: [], on: true };
  expect(ringsAt(a, new Date(t))).toBe(true);
  expect(ringsAt({ ...a, days: [2] }, new Date(t))).toBe(false);
  expect(ringsAt({ ...a, on: false }, new Date(t))).toBe(false);
});
