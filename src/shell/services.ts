import { useEffect } from 'react';
import { tr } from '@/i18n';
import type { CalEvent, Capsule } from '@/lib/data-types';
import { daysTo, type Count } from '@/lib/countdown';
import { startsOn } from '@/lib/calendar';
import { POMO_KEY, POMO_START, pomoFinish, pomoLeft, type PomoState } from '@/lib/pomodoro';
import { moveOldTimer, TIMERS, type Countdown } from '@/lib/timers';
import { onAppDataError, getAppData, setAppData } from '@/os/appdata';
import { isEphemeral } from '@/os/db';
import { launch } from '@/os/registry';
import { chime } from '@/lib/chime';
import { notify } from '@/os/ui-state';
import { dayKey } from '@/os/util';

export interface Alarm {
  id: string;
  time: string;
  label: string;
  days: number[];
  on: boolean;
}
/** An alarm or a timer that rings now. Every open tab shows it, one of them makes the sound. */
export interface Ringing {
  title: string;
  body: string;
  until: number;
}
export interface Snoozed {
  title: string;
  body: string;
  at: number;
}
export const RINGING = 'clock.ringing';
const MINUTE = 60_000;

/**
 * With several tabs open, only one tells the user. Tabs in the background wait a moment, so that
 * the one in front comes first.
 */
async function once(key: string, act: () => void): Promise<void> {
  if (!navigator.locks) return act();
  if (document.hidden) await new Promise((r) => setTimeout(r, 500));
  await navigator.locks.request(`browseros ${key}`, { ifAvailable: true }, (lock) => {
    if (!lock) return;
    act();
    return new Promise((r) => setTimeout(r, 2 * MINUTE));
  });
}
/** Rings for a minute, or until someone stops it in any tab. */
function ring(key: string, title: string, body: string) {
  void once(key, () => {
    const now = getAppData<Ringing | null>(RINGING, null);
    if (now && now.until > Date.now()) {
      // Something rings already: it says both.
      setAppData<Ringing | null>(RINGING, { ...now, body: `${now.body}, ${body}` });
      return systemNotice(title, body);
    }
    const until = Date.now() + MINUTE;
    setAppData<Ringing | null>(RINGING, { title, body, until });
    systemNotice(title, body);
    const go = () => {
      if (getAppData<Ringing | null>(RINGING, null)?.until !== until) return;
      if (Date.now() >= until) {
        setAppData(RINGING, null);
        notify({ title, body, appId: 'clock' });
        return;
      }
      chime();
      setTimeout(go, 3200);
    };
    go();
  });
}
/** Also show a system notification when the user allowed it and the tab is in the background. */
function alertUser(title: string, body: string, appId: string, key: string) {
  void once(key, () => {
    notify({ title, body, appId, action: { label: 'Open', run: () => void launch(appId) } });
    chime();
    systemNotice(title, body);
  });
}
function systemNotice(title: string, body: string) {
  if (document.hidden && 'Notification' in window && Notification.permission === 'granted') {
    try {
      new Notification(title, { body, icon: './icon-192.png' });
    } catch {
      /* Some mobile browsers only allow this from a service worker. */
    }
  }
}

/** The minutes that began since the last look: usually one, more when the tab slept, ten at most. */
export function minutesSince(last: number, now: number): number[] {
  const minute = now - (now % MINUTE);
  const from = last ? Math.max(last + MINUTE, minute - 9 * MINUTE) : minute;
  const out: number[] = [];
  for (let m = from; m <= minute; m += MINUTE) out.push(m);
  return out;
}
export const ringsAt = (a: Alarm, d: Date) =>
  a.on &&
  a.time === `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}` &&
  (!a.days.length || a.days.includes(d.getDay()));

/** When an alarm rings next, or null when it is off. */
export function nextRing(a: Alarm, now: Date): Date | null {
  if (!a.on) return null;
  const [h, m] = a.time.split(':').map(Number);
  for (let i = 0; i < 8; i++) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i, h, m);
    if (d > now && (!a.days.length || a.days.includes(d.getDay()))) return d;
  }
  return null;
}

/** Background work that must run even when the matching app is closed. */
export function useServices(): void {
  useEffect(() => {
    onAppDataError(() =>
      notify({
        title: 'Changes could not be saved',
        body: 'Browser storage may be full or blocked. Make a backup from Settings.',
        tone: 'error',
        appId: 'backup',
      }),
    );
    if (isEphemeral())
      notify({
        title: 'Private mode: nothing will be kept',
        body: 'This browser blocks storage, so your work disappears when the tab closes.',
        tone: 'error',
      });
    moveOldTimer();
    let lastMinute = 0;
    const tick = () => {
      const now = new Date();
      const p = getAppData<PomoState>(POMO_KEY, POMO_START);
      if (p.endsAt && pomoLeft(p) === 0) {
        const next = pomoFinish(p);
        setAppData(POMO_KEY, next);
        alertUser(
          p.phase === 'focus' ? 'Focus session done' : 'Break is over',
          p.phase !== 'focus'
            ? 'Ready for the next session?'
            : next.phase === 'long'
              ? 'Time for a long break.'
              : 'Time for a short break.',
          'pomodoro',
          `pomodoro ${p.endsAt}`,
        );
      }
      const timers = getAppData<Countdown[]>(TIMERS, []);
      const over = (t: Countdown) => t.endsAt !== null && t.endsAt <= Date.now();
      if (timers.some(over)) {
        setAppData<Countdown[]>(
          TIMERS,
          timers.map((t) => (over(t) ? { ...t, endsAt: null, left: 0 } : t)),
        );
        for (const t of timers.filter(over))
          ring(`timer ${t.id} ${t.endsAt}`, tr('Timer finished'), t.label || tr('Your countdown is done.'));
      }
      const snoozed = getAppData<Snoozed[]>('clock.snoozed', []);
      const awake = snoozed.filter((x) => x.at <= now.getTime());
      if (awake.length) {
        setAppData(
          'clock.snoozed',
          snoozed.filter((x) => x.at > now.getTime()),
        );
        for (const x of awake)
          if (now.getTime() - x.at < 10 * MINUTE) ring(`snooze ${x.at}`, x.title, x.body);
      }
      const minutes = minutesSince(lastMinute, now.getTime());
      if (!minutes.length) return;
      lastMinute = minutes.at(-1)!;
      const alarms = getAppData<Alarm[]>('clock.alarms', []);
      const rang = new Set<string>();
      for (const a of alarms) {
        const at = minutes.find((m) => ringsAt(a, new Date(m)));
        if (at === undefined) continue;
        ring(`alarm ${a.id} ${at}`, tr('Alarm {0}').replace('{0}', a.time), a.label || tr('Time is up.'));
        if (!a.days.length) rang.add(a.id);
      }
      if (rang.size)
        setAppData(
          'clock.alarms',
          alarms.map((a) => (rang.has(a.id) ? { ...a, on: false } : a)),
        );
      const capsules = getAppData<Capsule[]>('capsules', []);
      const due = capsules.filter((c) => c.opens <= dayKey(now) && !c.told);
      if (due.length) {
        setAppData(
          'capsules',
          capsules.map((c) => (due.includes(c) ? { ...c, told: true } : c)),
        );
        for (const c of due) alertUser('A time capsule is ready', c.title, 'time-capsule', `capsule ${c.id}`);
      }
      // The day of a countdown, from eight in the morning, once.
      if (now.getHours() >= 8) {
        const today = dayKey(now);
        const told = getAppData<Record<string, string>>('countdowns.told', {});
        const arrived = getAppData<Count[]>('countdowns', []).filter(
          (c) => c.date !== (c.made ?? '') && told[c.id] !== today && daysTo(c, today) === 0,
        );
        if (arrived.length) {
          setAppData('countdowns.told', {
            ...told,
            ...Object.fromEntries(arrived.map((c) => [c.id, today])),
          });
          for (const c of arrived) alertUser('Today is the day', c.name, 'countdowns', `countdown ${c.id}`);
        }
      }
      const sent = new Set(getAppData<string[]>('calendar.sent', []));
      const before = sent.size;
      for (const e of getAppData<CalEvent[]>('calendar.events', [])) {
        if (e.remind === null || !e.start) continue;
        const day = dayKey(new Date(now.getTime() + e.remind * 60_000));
        const start = new Date(`${day}T${e.start}`);
        const key = `${e.id}@${day} ${e.start}`;
        // A sleeping tab may miss the minute: up to five minutes late is still useful.
        const late = now.getTime() - (start.getTime() - e.remind * 60_000);
        if (late < 0 || late >= 300_000 || sent.has(key) || !startsOn(e, day)) continue;
        sent.add(key);
        const left = Math.ceil((start.getTime() - now.getTime()) / 60_000);
        alertUser(
          e.title,
          left > 0 ? `Starts at ${e.start}, in ${left} minutes.` : `Starting now, ${e.start}.`,
          'calendar',
          `event ${key}`,
        );
      }
      if (sent.size !== before) setAppData('calendar.sent', [...sent].slice(-80));
    };
    tick();
    const h = setInterval(tick, 1000);
    return () => clearInterval(h);
  }, []);
}
