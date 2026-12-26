import { fromDayKey } from '@/os/util';
import type { CalEvent } from './data-types';

/** Does a possibly repeating event fall on this day? */
export function occursOn(e: Pick<CalEvent, 'date' | 'repeat'>, day: string): boolean {
  if (day < e.date) return false;
  if (day === e.date || e.repeat === 'daily') return true;
  const a = fromDayKey(e.date);
  const b = fromDayKey(day);
  if (e.repeat === 'weekly') return a.getDay() === b.getDay();
  // The 31st falls back to the last day of shorter months; 29 February to the 28th.
  const last = new Date(b.getFullYear(), b.getMonth() + 1, 0).getDate();
  const sameDay = b.getDate() === Math.min(a.getDate(), last);
  if (e.repeat === 'monthly') return sameDay;
  return e.repeat === 'yearly' && sameDay && a.getMonth() === b.getMonth();
}
