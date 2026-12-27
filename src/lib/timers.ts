import { getAppData, setAppData, useAppData } from '@/os/appdata';
import { uid } from '@/os/util';

export interface Countdown {
  id: string;
  /** When it rings, or null while it waits. */
  endsAt: number | null;
  /** Seconds left when it stopped. */
  left: number;
  total: number;
  label: string;
}
export const TIMERS = 'clock.timers';
const NONE: Countdown[] = [];

export const useTimers = () => useAppData<Countdown[]>(TIMERS, NONE);
export const leftOf = (t: Countdown, now = Date.now()) =>
  t.endsAt ? Math.max(0, (t.endsAt - now) / 1000) : t.left;
export const newTimer = (total: number, label = ''): Countdown => ({
  id: uid(),
  total,
  left: total,
  endsAt: Date.now() + total * 1000,
  label,
});
/** 65 becomes "01:05". */
export function clockText(seconds: number): string {
  const c = Math.ceil(seconds);
  const two = (n: number) => String(Math.floor(n)).padStart(2, '0');
  return `${c >= 3600 ? `${Math.floor(c / 3600)}:` : ''}${two((c / 60) % 60)}:${two(c % 60)}`;
}
/** The Clock had a single timer before: it becomes the first one. */
export function moveOldTimer(): void {
  const old = getAppData<Omit<Countdown, 'id'> | null>('clock.timer', null);
  if (!old) return;
  setAppData<Countdown[]>(TIMERS, [...getAppData<Countdown[]>(TIMERS, []), { ...old, id: uid() }]);
  setAppData('clock.timer', null);
}
