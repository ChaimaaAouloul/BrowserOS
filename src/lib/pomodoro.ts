import { dayKey } from '@/os/util';

export type Phase = 'focus' | 'short' | 'long';
export interface PomoState {
  phase: Phase;
  /** Timestamp when running, else null. */
  endsAt: number | null;
  /** Seconds left while paused. */
  left: number;
  minutes: Record<Phase, number>;
  round: number;
  /** Focus minutes per day. */
  log: Record<string, number>;
}
export const POMO_KEY = 'pomodoro.state';
export const POMO_START: PomoState = {
  phase: 'focus',
  endsAt: null,
  left: 25 * 60,
  minutes: { focus: 25, short: 5, long: 15 },
  round: 0,
  log: {},
};
export const pomoLeft = (p: PomoState, now = Date.now()) =>
  p.endsAt ? Math.max(0, Math.ceil((p.endsAt - now) / 1000)) : p.left;
export const pomoToggle = (p: PomoState, now = Date.now()): PomoState =>
  p.endsAt ? { ...p, left: pomoLeft(p, now), endsAt: null } : { ...p, endsAt: now + p.left * 1000 };
const enter = (p: PomoState, phase: Phase): PomoState => ({
  ...p,
  phase,
  endsAt: null,
  left: p.minutes[phase] * 60,
});
/** Move on without counting the session. */
export const pomoSkip = (p: PomoState): PomoState =>
  p.phase === 'focus' ? enter(p, 'short') : enter(p, 'focus');
/** Called when the time is up. */
export function pomoFinish(p: PomoState, now = Date.now()): PomoState {
  if (p.phase !== 'focus') return enter(p, 'focus');
  const round = p.round + 1;
  const day = dayKey(new Date(now));
  return {
    ...enter(p, round % 4 === 0 ? 'long' : 'short'),
    round,
    log: { ...p.log, [day]: (p.log[day] ?? 0) + p.minutes.focus },
  };
}
