// i18n: values
import { Pause, Play, RotateCcw, SkipForward } from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  POMO_KEY,
  POMO_START,
  pomoLeft,
  pomoSkip,
  pomoToggle,
  type Phase,
  type PomoState,
} from '@/lib/pomodoro';
import { addDays, audio, clamp, dayKey, toast, useAppData, useKeys, useNow, useWindow } from '@/os/sdk';
import { Button, Field, Segmented, Sheet } from '@/ui';

const NAMES: Record<Phase, string> = { focus: 'Focus', short: 'Short break', long: 'Long break' };
export default function Pomodoro() {
  const [p, setP] = useAppData<PomoState>(POMO_KEY, POMO_START);
  const [goal, setGoal] = useAppData('pomodoro.goal', 4);
  const [edit, setEdit] = useState<(PomoState['minutes'] & { goal: number }) | null>(null);
  const win = useWindow();
  useNow(500);
  const left = pomoLeft(p);
  const total = p.minutes[p.phase] * 60;
  const text = `${String(Math.floor(left / 60)).padStart(2, '0')}:${String(left % 60).padStart(2, '0')}`;
  const { setTitle } = win;
  useEffect(() => setTitle(p.endsAt ? `${text} · ${NAMES[p.phase]}` : 'Pomodoro'), [setTitle, text, p]);
  const toggle = () => {
    audio();
    if (!p.endsAt && 'Notification' in window && Notification.permission === 'default')
      void Notification.requestPermission();
    setP((x) => pomoToggle(x));
  };
  const phase = (f: Phase) => setP((x) => ({ ...x, phase: f, endsAt: null, left: x.minutes[f] * 60 }));
  useKeys((e) => {
    if (e.key === ' ' && !(e.target instanceof HTMLButtonElement)) (e.preventDefault(), toggle());
  });
  const days = Array.from({ length: 7 }, (_, i) => addDays(new Date(), i - 6));
  const top = Math.max(60, ...days.map((d) => p.log[dayKey(d)] ?? 0));
  const today = p.log[dayKey()] ?? 0;
  const R = 104;
  const C = 2 * Math.PI * R;
  return (
    <div className="grid h-full content-center-safe justify-items-center gap-5 overflow-y-auto p-5 @2xl:grid-cols-2">
      <div className="grid justify-items-center gap-4">
        <Segmented
          label="Session"
          value={p.phase}
          onChange={phase}
          options={(['focus', 'short', 'long'] as const).map((v) => ({ value: v, label: NAMES[v] }))}
        />
        <div className="relative grid size-60 place-items-center">
          <svg viewBox="0 0 240 240" className="absolute inset-0 -rotate-90" aria-hidden>
            <circle cx="120" cy="120" r={R} fill="none" stroke="var(--raised)" strokeWidth="12" />
            <circle
              cx="120"
              cy="120"
              r={R}
              fill="none"
              stroke="var(--accent)"
              strokeWidth="12"
              strokeLinecap="round"
              strokeDasharray={C}
              strokeDashoffset={C * (1 - left / total)}
            />
          </svg>
          <p role="timer" className="text-6xl font-light tracking-tight tabular-nums">
            {text}
          </p>
        </div>
        <div className="flex gap-2">
          <Button
            tone="primary"
            className="min-h-11! min-w-32"
            icon={p.endsAt ? <Pause size={18} /> : <Play size={18} />}
            onClick={toggle}
          >
            {p.endsAt ? 'Pause' : left < total ? 'Resume' : 'Start'}
          </Button>
          <Button
            className="min-h-11! w-11!"
            aria-label="Restart this session"
            icon={<RotateCcw size={16} />}
            onClick={() => phase(p.phase)}
          />
          <Button
            className="min-h-11! w-11!"
            aria-label="Skip to the next session"
            icon={<SkipForward size={16} />}
            onClick={() => setP((x) => pomoSkip(x))}
          />
        </div>
      </div>
      <div className="grid w-full max-w-xs gap-4">
        <div>
          <p className="text-3xl font-bold tabular-nums">{today} min</p>
          <p className="text-sm text-muted">
            of focus today, {Math.min(100, Math.round((today / (goal * p.minutes.focus)) * 100))}% of your
            goal
          </p>
        </div>
        <div
          role="img"
          aria-label={`Focus minutes, last seven days: ${days.map((d) => p.log[dayKey(d)] ?? 0).join(', ')}`}
          className="grid h-32 grid-cols-7 items-end gap-2 text-center text-xs text-muted"
        >
          {days.map((d) => {
            const v = p.log[dayKey(d)] ?? 0;
            return (
              <div key={+d} className="grid h-full grid-rows-[1fr_auto] items-end gap-1">
                <div
                  className={v ? 'rounded-t-ui bg-accent' : 'bg-line'}
                  style={{ height: v ? `${(v / top) * 100}%` : 2 }}
                  title={`${v} min`}
                />
                {d.toLocaleDateString(undefined, { weekday: 'narrow' })}
              </div>
            );
          })}
        </div>
        <Button onClick={() => setEdit({ ...p.minutes, goal })}>Lengths and goal</Button>
        <p className="text-sm text-muted">
          The timer keeps running when this window is closed, and rings when the time is up.
        </p>
      </div>
      {edit && (
        <Sheet
          title="Lengths and goal"
          onClose={() => setEdit(null)}
          footer={
            <>
              <Button onClick={() => setEdit(null)}>Cancel</Button>
              <Button
                tone="primary"
                onClick={() => {
                  const m = (v: number, d: number) => clamp(Math.round(v) || d, 1, 180);
                  const minutes = {
                    focus: m(edit.focus, 25),
                    short: m(edit.short, 5),
                    long: m(edit.long, 15),
                  };
                  setP((x) => ({
                    ...x,
                    minutes,
                    ...(x.endsAt ? {} : { left: minutes[x.phase] * 60 }),
                  }));
                  setGoal(clamp(Math.round(edit.goal) || 4, 1, 24));
                  setEdit(null);
                  if (p.endsAt) toast('New lengths start with the next session');
                }}
              >
                Save
              </Button>
            </>
          }
        >
          {(['focus', 'short', 'long', 'goal'] as const).map((k) => (
            <Field key={k} label={k === 'goal' ? 'Focus sessions per day' : `${NAMES[k]}, minutes`}>
              <input
                type="number"
                min={1}
                max={k === 'goal' ? 24 : 180}
                className="field"
                value={edit[k] || ''}
                onChange={(e) => setEdit({ ...edit, [k]: +e.target.value })}
              />
            </Field>
          ))}
        </Sheet>
      )}
    </div>
  );
}
