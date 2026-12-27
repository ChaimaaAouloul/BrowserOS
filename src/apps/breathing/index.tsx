// i18n: values
import { useEffect, useRef, useState } from 'react';
import { dayKey, prefersReducedMotion, play, useAppData, useFrame } from '@/os/sdk';
import { Button, Segmented } from '@/ui';

/** Seconds to breathe in, hold, breathe out, hold. */
const PATTERNS: Record<string, [number, number, number, number]> = {
  Calm: [4, 0, 6, 0],
  Box: [4, 4, 4, 4],
  '4-7-8': [4, 7, 8, 0],
  Even: [5, 0, 5, 0],
};
const ABOUT: Record<string, string> = {
  Calm: 'A longer breath out helps the body to slow down.',
  Box: 'Four equal parts. Good for keeping your focus.',
  '4-7-8': 'Slow and deep. Many people use it before sleep.',
  Even: 'Six breaths a minute, as steady as it gets.',
};
const WORDS = ['Breathe in', 'Hold', 'Breathe out', 'Hold'];
/** Phase, seconds left in it, and how full the lungs are (0 to 1) after `t` seconds. */
export function phaseAt(p: readonly number[], t: number): { i: number; left: number; full: number } {
  const total = p.reduce((a, b) => a + b, 0);
  let k = t % total;
  let i = 0;
  while (k >= p[i]) k -= p[i++];
  const f = k / p[i];
  const ease = (1 - Math.cos(f * Math.PI)) / 2;
  return { i, left: Math.ceil(p[i] - k), full: [ease, 1, 1 - ease, 0][i] };
}
export default function Breathing() {
  const [name, setName] = useAppData('breathing.pattern', 'Calm');
  const [minutes, setMinutes] = useAppData('breathing.minutes', 3);
  const [log, setLog] = useAppData<Record<string, number>>('breathing.log', {});
  const [run, setRun] = useState(false);
  const [done, setDone] = useState(false);
  const [t, setT] = useState(0);
  const from = useRef(0);
  const p = PATTERNS[name] ?? PATTERNS.Calm;
  const cycle = p.reduce((a, b) => a + b, 0);
  // Always finish a whole breath.
  const length = Math.ceil((minutes * 60) / cycle) * cycle;
  const still = prefersReducedMotion();
  useFrame(() => setT((performance.now() - from.current) / 1000), run);
  const s = run ? phaseAt(p, Math.min(t, length - 0.01)) : { i: 0, left: 0, full: 0.25 };
  useEffect(() => {
    if (!run || t < length) return;
    setRun(false);
    setDone(true);
    play('win');
    const k = dayKey(new Date());
    setLog({ ...log, [k]: (log[k] ?? 0) + Math.round(length / 60) });
  }, [run, t, length, log, setLog]);
  const week = Object.entries(log)
    .filter(([k]) => Date.now() - new Date(`${k}T12:00`).getTime() < 7 * 86400000)
    .reduce((a, [, m]) => a + m, 0);
  const left = Math.max(0, Math.ceil(length - t));
  return (
    <div className="grid h-full grid-rows-[1fr_auto] overflow-y-auto">
      <div className="grid min-h-64 place-items-center p-6">
        <div className="relative grid aspect-square w-[min(100%,20rem)] place-items-center">
          <div className="absolute inset-0 rounded-full bg-tint" />
          <div
            className="absolute inset-0 rounded-full bg-accent"
            style={{
              transform: `scale(${still ? 0.6 : 0.34 + s.full * 0.6})`,
              opacity: still ? 0.3 + s.full * 0.7 : 1,
            }}
          />
          <div className="relative grid justify-items-center text-center text-on-accent">
            {run ? (
              <span className="text-6xl font-bold tabular-nums" aria-hidden>
                {s.left}
              </span>
            ) : null}
          </div>
        </div>
      </div>
      <div className="grid justify-items-center gap-4 p-6 pt-0 text-center">
        <div className="min-h-16">
          <p className="text-3xl font-bold" aria-live="polite">
            {run ? WORDS[s.i] : done ? 'Well done' : 'Take a moment'}
          </p>
          <p className="mt-1 text-muted tabular-nums">
            {run
              ? `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')} left`
              : week
                ? `${week} ${week === 1 ? 'minute' : 'minutes'} in the last seven days`
                : ABOUT[name]}
          </p>
        </div>
        {!run && (
          <div className="flex flex-wrap justify-center gap-3">
            <Segmented label="Pattern" value={name} options={Object.keys(PATTERNS)} onChange={setName} />
            <Segmented
              label="Length"
              value={minutes}
              options={[1, 3, 5, 10].map((m) => ({ value: m, label: `${m} min` }))}
              onChange={setMinutes}
            />
          </div>
        )}
        <Button
          tone={run ? 'plain' : 'primary'}
          className="min-h-11! px-8"
          onClick={() => {
            from.current = performance.now();
            setT(0);
            setDone(false);
            setRun(!run);
          }}
        >
          {run ? 'Stop' : 'Start'}
        </Button>
        <p className="text-xs text-muted">Stop if you feel dizzy.</p>
      </div>
    </div>
  );
}
