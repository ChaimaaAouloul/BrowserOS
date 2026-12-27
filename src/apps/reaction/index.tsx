// i18n: values
import { useEffect, useRef, useState } from 'react';
import { submitScore } from '@/os/achievements';
import { play, useAppData, useKeys } from '@/os/sdk';
import { Button } from '@/ui';
import { useBest } from '@/ui/game';

const ROUNDS = 5;
export default function Reaction() {
  const [s, setS] = useState<'idle' | 'wait' | 'go' | 'early' | 'shown' | 'done'>('idle');
  const [times, setTimes] = useState<number[]>([]);
  const [log, setLog] = useAppData<number[]>('reaction.log', []);
  const best = useBest('Reaction Time');
  const from = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const arm = () => {
    setS('wait');
    timer.current = setTimeout(
      () => {
        setS('go');
        // Count from the frame that shows the colour.
        requestAnimationFrame(() => (from.current = performance.now()));
        from.current = performance.now();
      },
      1200 + Math.random() * 2800,
    );
  };
  const avg = (l: number[]) => Math.round(l.reduce((a, b) => a + b, 0) / l.length);
  const hit = () => {
    if (s === 'wait') {
      clearTimeout(timer.current);
      setS('early');
      play('error');
    } else if (s === 'go') {
      const l = [...times, Math.max(1, Math.round(performance.now() - from.current))];
      setTimes(l);
      play('tap');
      if (l.length < ROUNDS) return setS('shown');
      setS('done');
      submitScore('Reaction Time', avg(l), true);
      setLog((x) => [...x, avg(l)].slice(-30));
      play('win');
    } else {
      if (s === 'done') setTimes([]);
      arm();
    }
  };
  useKeys((e) => {
    if (e.key !== ' ' && e.key !== 'Enter') return;
    e.preventDefault();
    if (!e.repeat) hit();
  });
  const [bg, title, sub] = {
    idle: [
      '#2f5f87',
      'Reaction test',
      'When the screen turns green, click, tap or press Space as fast as you can.',
    ],
    wait: ['#b8402f', 'Wait for green', ''],
    go: ['#3b8f57', 'Now!', ''],
    early: ['#b97a1c', 'Too early', 'Click to try this round again.'],
    shown: ['#2f5f87', `${times.at(-1)} ms`, `Round ${times.length} of ${ROUNDS}. Click for the next one.`],
    done: [
      '#2f5f87',
      `${times.length ? avg(times) : 0} ms`,
      'Your average over five rounds. Click to start again.',
    ],
  }[s];
  const top = Math.max(400, ...log);
  return (
    <div className="flex h-full flex-col">
      <button
        type="button"
        className="grid min-h-0 flex-1 touch-manipulation place-content-center gap-2 p-6 text-center text-white -outline-offset-8 select-none"
        style={{ background: bg }}
        onPointerDown={(e) => (e.preventDefault(), hit())}
      >
        <span className="text-5xl font-bold tabular-nums" role="status">
          {title}
        </span>
        <span className="max-w-sm text-balance">{sub}</span>
      </button>
      <div className="flex h-28 flex-none items-end gap-4 border-t border-line bg-sunken p-3">
        <dl className="w-24 flex-none">
          <dt className="text-xs text-muted">Best average</dt>
          <dd className="text-lg font-bold">{best ? `${best} ms` : '–'}</dd>
        </dl>
        <div
          className="flex h-full min-w-0 flex-1 items-end gap-1"
          role="img"
          aria-label={`Last ${log.length} averages: ${log.join(', ')} milliseconds`}
        >
          {log.map((v, i) => (
            <div
              key={i}
              title={`${v} ms`}
              className="max-w-6 flex-1 rounded-t bg-accent"
              style={{ height: `${(v / top) * 100}%` }}
            />
          ))}
          {!log.length && <p className="self-center text-sm text-muted">Your results appear here.</p>}
        </div>
        {log.length > 0 && (
          <Button tone="ghost" onClick={() => setLog([])}>
            Clear
          </Button>
        )}
      </div>
    </div>
  );
}
