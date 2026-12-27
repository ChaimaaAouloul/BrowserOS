import { fromDayKey } from '@/os/util';

export interface Count {
  id: string;
  name: string;
  date: string;
  color: string;
  yearly: boolean;
  /** The day it was written: an event of that same day needs no announcement. */
  made?: string;
}
/** Days from `today` to the event; yearly ones look at the next time, others may be negative. */
export function daysTo(c: Pick<Count, 'date' | 'yearly'>, today: string): number {
  const t = fromDayKey(today);
  let d = fromDayKey(c.date);
  if (c.yearly) {
    const on = (y: number) => {
      const x = new Date(y, d.getMonth(), d.getDate());
      // 29 February falls on the 28th in other years.
      return x.getMonth() === d.getMonth() ? x : new Date(y, d.getMonth() + 1, 0);
    };
    const n = on(t.getFullYear());
    d = n < t ? on(t.getFullYear() + 1) : n;
  }
  return Math.round((d.getTime() - t.getTime()) / 86400000);
}
