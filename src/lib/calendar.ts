import { addDays, dayKey, fromDayKey } from '@/os/util';
import type { CalEvent } from './data-types';

type When = Pick<CalEvent, 'date' | 'repeat'> & Partial<CalEvent>;
const DAY = 86_400_000;
/** Days since 1970, the same in every time zone. */
const num = (day: string) => Date.UTC(+day.slice(0, 4), +day.slice(5, 7) - 1, +day.slice(8)) / DAY;
export const shiftDay = (day: string, n: number) => dayKey(addDays(fromDayKey(day), n));
export const daysBetween = (a: string, b: string) => num(b) - num(a);
/** Weeks since a Monday. */
const week = (day: string) => Math.floor((num(day) + 3) / 7);
/** 1 to 4 for the first to the fourth of its weekday in the month, -1 for the last. */
export const nthOf = (day: string) => {
  const n = Math.ceil(+day.slice(8) / 7);
  return n > 4 ? -1 : n;
};

/** Does one start on this day? */
export function startsOn(e: When, day: string): boolean {
  if (day < e.date || (e.until && day > e.until) || e.skip?.includes(day)) return false;
  if (day === e.date) return true;
  const every = Math.max(1, e.every ?? 1);
  const a = fromDayKey(e.date);
  const b = fromDayKey(day);
  if (e.repeat === 'daily') return daysBetween(e.date, day) % every === 0;
  if (e.repeat === 'weekly')
    return (e.weekdays ?? [a.getDay()]).includes(b.getDay()) && (week(day) - week(e.date)) % every === 0;
  // The 31st falls back to the last day of shorter months; 29 February to the 28th.
  const last = new Date(b.getFullYear(), b.getMonth() + 1, 0).getDate();
  const sameDay = b.getDate() === Math.min(a.getDate(), last);
  const months = (b.getFullYear() - a.getFullYear()) * 12 + b.getMonth() - a.getMonth();
  if (e.repeat === 'monthly') {
    if (months % every) return false;
    if (!e.nth) return sameDay;
    if (a.getDay() !== b.getDay()) return false;
    return e.nth < 0 ? b.getDate() > last - 7 : Math.ceil(b.getDate() / 7) === e.nth;
  }
  return e.repeat === 'yearly' && sameDay && months % (12 * every) === 0;
}
/** The first day of the one that covers this day, or null. */
export function occurrence(e: When, day: string): string | null {
  for (let i = 0; i < Math.min(366, e.days ?? 1); i++) {
    const at = i ? shiftDay(day, -i) : day;
    if (at < e.date) return null;
    if (startsOn(e, at)) return at;
  }
  return null;
}
/** Does a possibly repeating event fall on this day? */
export const occursOn = (e: When, day: string) => occurrence(e, day) !== null;

/** What changes: the one of that day, this one and those after it, or all of them. */
export type Scope = 'one' | 'on' | 'all';
const ONCE = {
  repeat: 'none',
  every: undefined,
  weekdays: undefined,
  nth: undefined,
  until: undefined,
  skip: undefined,
} as const;

/** Takes away the one that starts on `at`, those from there on, or all of them. */
export function removeAt(list: CalEvent[], id: string, at: string, scope: Scope): CalEvent[] {
  return list.flatMap((e) => {
    if (e.id !== id) return [e];
    if (e.repeat === 'none' || scope === 'all' || (scope === 'on' && at <= e.date)) return [];
    if (scope === 'one') return [{ ...e, skip: [...(e.skip ?? []), at] }];
    return [{ ...e, until: shiftDay(at, -1) }];
  });
}
/** `next` is the one that started on `at`, as it should be now. */
export function changeAt(
  list: CalEvent[],
  next: CalEvent,
  at: string,
  scope: Scope,
  newId: string,
): CalEvent[] {
  const old = list.find((e) => e.id === next.id);
  if (!old) return list;
  const move = daysBetween(at, next.date);
  const nth = next.nth && nthOf(next.date);
  // "Every Monday and Thursday" stays as it is; with one day a week, the day follows the date.
  const weekdays = next.weekdays?.length === 1 ? [fromDayKey(next.date).getDay()] : next.weekdays;
  const skip = old.skip?.map((d) => shiftDay(d, move));
  if (old.repeat === 'none' || scope === 'all')
    return list.map((e) =>
      e.id === old.id
        ? { ...next, nth, weekdays, skip, date: old.repeat === 'none' ? next.date : shiftDay(old.date, move) }
        : e,
    );
  if (scope === 'one') return [...removeAt(list, old.id, at, 'one'), { ...next, ...ONCE, id: newId }];
  return [
    ...removeAt(list, old.id, at, 'on'),
    { ...next, nth, weekdays, skip: skip?.filter((d) => d > next.date), id: at <= old.date ? old.id : newId },
  ];
}
/** The next one that is not over yet, looking a year ahead. */
export function nextEvent(
  list: CalEvent[],
  today: string,
  time: string,
): { event: CalEvent; day: string } | null {
  for (let i = 0; i < 366; i++) {
    const day = shiftDay(today, i);
    const found = list
      .filter(
        (e) => occursOn(e, day) && (i > 0 || !e.start || (e.days ?? 1) > 1 || (e.end || e.start) >= time),
      )
      .sort((a, b) => a.start.localeCompare(b.start))[0];
    if (found) return { event: found, day };
  }
  return null;
}
