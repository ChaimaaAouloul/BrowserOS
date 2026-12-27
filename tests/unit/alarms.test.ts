import { expect, it } from 'vitest';
import { clockText, leftOf } from '@/lib/timers';
import { minutesSince, nextRing, ringsAt } from '@/shell/services';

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

it('knows when an alarm rings next', () => {
  // A Monday, half past seven.
  const now = new Date(2026, 11, 28, 7, 30);
  const a = { id: 'a', time: '07:30', label: '', days: [] as number[], on: true };
  expect(nextRing(a, now)).toEqual(new Date(2026, 11, 29, 7, 30));
  expect(nextRing({ ...a, time: '07:31' }, now)).toEqual(new Date(2026, 11, 28, 7, 31));
  expect(nextRing({ ...a, days: [1] }, now)).toEqual(new Date(2027, 0, 4, 7, 30));
  expect(nextRing({ ...a, on: false }, now)).toBeNull();
});
it('shows the time a timer has left', () => {
  expect([65, 0, 3600, 3599.2].map(clockText)).toEqual(['01:05', '00:00', '1:00:00', '1:00:00']);
  expect(leftOf({ id: 't', endsAt: 5000, left: 9, total: 9, label: '' }, 2000)).toBe(3);
});
