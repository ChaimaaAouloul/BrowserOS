import { useEffect } from 'react';
import type { CalEvent, Capsule } from '@/lib/data-types';
import { startsOn } from '@/lib/calendar';
import { POMO_KEY, POMO_START, pomoFinish, pomoLeft, type PomoState } from '@/lib/pomodoro';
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
export interface Countdown {
  endsAt: number | null;
  left: number;
  total: number;
  label: string;
}

/** Also show a system notification when the user allowed it and the tab is in the background. */
function alertUser(title: string, body: string, appId: string) {
  notify({ title, body, appId, action: { label: 'Open', run: () => void launch(appId) } });
  chime();
  if (document.hidden && 'Notification' in window && Notification.permission === 'granted') {
    try {
      new Notification(title, { body, icon: './icon-192.png' });
    } catch {
      /* Some mobile browsers only allow this from a service worker. */
    }
  }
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
    let lastMinute = '';
    const tick = () => {
      const now = new Date();
      const p = getAppData<PomoState>(POMO_KEY, POMO_START);
      if (p.endsAt && pomoLeft(p) === 0) {
        const next = pomoFinish(p);
        setAppData(POMO_KEY, next);
        alertUser(
          p.phase === 'focus' ? 'Focus session done' : 'Break is over',
          p.phase === 'focus' ? `Time for a ${next.phase} break.` : 'Ready for the next session?',
          'pomodoro',
        );
      }
      const t = getAppData<Countdown | null>('clock.timer', null);
      if (t?.endsAt && t.endsAt <= Date.now()) {
        setAppData('clock.timer', { ...t, endsAt: null, left: t.total });
        alertUser('Timer finished', t.label || 'Your countdown is done.', 'clock');
      }
      const hm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
      const minute = dayKey(now) + hm;
      if (minute === lastMinute) return;
      lastMinute = minute;
      const alarms = getAppData<Alarm[]>('clock.alarms', []);
      for (const a of alarms)
        if (a.on && a.time === hm && (!a.days.length || a.days.includes(now.getDay()))) {
          alertUser(`Alarm ${a.time}`, a.label || 'Time is up.', 'clock');
          if (!a.days.length)
            setAppData(
              'clock.alarms',
              alarms.map((x) => (x.id === a.id ? { ...x, on: false } : x)),
            );
        }
      const capsules = getAppData<Capsule[]>('capsules', []);
      const due = capsules.filter((c) => c.opens <= dayKey(now) && !c.told);
      if (due.length) {
        setAppData(
          'capsules',
          capsules.map((c) => (due.includes(c) ? { ...c, told: true } : c)),
        );
        for (const c of due) alertUser('A time capsule is ready', c.title, 'time-capsule');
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
        );
      }
      if (sent.size !== before) setAppData('calendar.sent', [...sent].slice(-80));
    };
    tick();
    const h = setInterval(tick, 1000);
    return () => clearInterval(h);
  }, []);
}
