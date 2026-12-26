import { addDays, dayKey, fromDayKey } from '@/os/util';

export interface Habit {
  id: string;
  name: string;
  color: string;
  /** Weekdays it is planned for, 0 = Sunday. */
  days: number[];
  done: Record<string, 1>;
  created: number;
}
/** Streaks count planned days only; today not done yet does not break the current one. */
export function streaks(h: Pick<Habit, 'days' | 'done'>, today: string): { current: number; best: number } {
  const keys = Object.keys(h.done).sort();
  if (!keys.length) return { current: 0, best: 0 };
  let run = 0;
  let best = 0;
  for (let d = fromDayKey(keys[0]); dayKey(d) <= today; d = addDays(d, 1)) {
    const k = dayKey(d);
    if (h.done[k]) best = Math.max(best, ++run);
    else if (h.days.includes(d.getDay()) && k !== today) run = 0;
  }
  return { current: run, best };
}
