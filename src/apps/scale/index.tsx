// i18n: values
import { Minus, Plus } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { clamp, cx, prefersReducedMotion, useCanvasSize, useFrame, useKeys } from '@/os/sdk';
import { Button } from '@/ui';
import { THINGS } from './things';

const LOG = THINGS.map((t) => Math.log10(t.m));
const MIN = LOG[0] - 0.2;
const MAX = LOG[LOG.length - 1] + 0.3;
/** Bigger things sit further out, each on another side, so neighbours do not overlap. */
const SIDE = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
];
const UNITS: [number, string][] = [
  [9.4607e15, 'light-years'],
  [1e3, 'km'],
  [1, 'm'],
  [1e-2, 'cm'],
  [1e-3, 'mm'],
  [1e-6, 'micrometres'],
  [1e-9, 'nanometres'],
  [1e-12, 'picometres'],
  [1e-15, 'femtometres'],
];
export function metres(m: number): string {
  const [u, name] = UNITS.find(([k]) => m >= k * 0.999) ?? UNITS[UNITS.length - 1];
  const v = m / u;
  if (v >= 1e9) return `${Number((v / 1e9).toPrecision(2))} billion ${name}`;
  if (v >= 1e6) return `${Number((v / 1e6).toPrecision(2))} million ${name}`;
  if (v < 1.005 && name === 'light-years') return '1 light-year';
  return `${Number(v.toPrecision(v >= 1000 ? 4 : 2)).toLocaleString('en')} ${name}`;
}
export default function Scale() {
  const box = useRef<HTMLDivElement>(null);
  const probe = useRef<HTMLCanvasElement>(null);
  const { w, h } = useCanvasSize(probe);
  const start = LOG[THINGS.findIndex((t) => t.m === 1.7)];
  const [z, setZ] = useState(start);
  const goal = useRef(start);
  const [moving, setMoving] = useState(false);
  const fingers = useRef(new Map<number, [number, number]>());
  const to = (v: number) => {
    goal.current = clamp(v, MIN, MAX);
    if (prefersReducedMotion()) setZ(goal.current);
    else setMoving(true);
  };
  useFrame((dt) => {
    const d = goal.current - z;
    if (Math.abs(d) < 0.002) {
      setZ(goal.current);
      setMoving(false);
    } else setZ(z + clamp(d * Math.min(1, dt * 6), -dt * 9, dt * 9));
  }, moving);
  const near = LOG.reduce((b, v, i) => (Math.abs(v - z) < Math.abs(LOG[b] - z) ? i : b), 0);
  const hop = (d: number) => {
    const at = LOG.reduce(
      (b, v, i) => (Math.abs(v - goal.current) < Math.abs(LOG[b] - goal.current) ? i : b),
      0,
    );
    to(LOG[clamp(at + d, 0, LOG.length - 1)]);
  };
  useKeys((e) => {
    if ((e.target as HTMLElement).tagName === 'INPUT') return;
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') hop(1);
    if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') hop(-1);
  });
  // The wheel must not scroll anything else, which needs a non-passive listener.
  useEffect(() => {
    const el = box.current!;
    const f = (e: WheelEvent) => {
      e.preventDefault();
      to(goal.current + clamp(e.deltaY, -120, 120) * 0.0025);
    };
    el.addEventListener('wheel', f, { passive: false });
    return () => el.removeEventListener('wheel', f);
  }, []);
  const unit = Math.min(w, h) * 0.5;
  const t = THINGS[near];
  const night = clamp((z - 5) / 3, 0, 1);
  return (
    <div className="flex h-full flex-col">
      <div
        ref={box}
        className="relative min-h-0 flex-1 cursor-ns-resize touch-none overflow-hidden"
        style={{
          background: `color-mix(in oklab, #14202b ${night * 100}%, ${z < -7 ? '#e8edf2' : '#e6f0ea'})`,
        }}
        onPointerDown={(e) => {
          fingers.current.set(e.pointerId, [e.clientX, e.clientY]);
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          const m = fingers.current;
          const old = m.get(e.pointerId);
          if (!old) return;
          const other = [...m].find(([id]) => id !== e.pointerId)?.[1];
          if (other) {
            const d = (q: number[]) => Math.hypot(q[0] - other[0], q[1] - other[1]) || 1;
            to(goal.current - Math.log10(d([e.clientX, e.clientY]) / d(old)));
          } else to(goal.current - (e.clientY - old[1]) * 0.006);
          m.set(e.pointerId, [e.clientX, e.clientY]);
        }}
        onPointerUp={(e) => fingers.current.delete(e.pointerId)}
        onPointerCancel={(e) => fingers.current.delete(e.pointerId)}
      >
        <canvas ref={probe} hidden />
        {THINGS.map((o, i) => {
          const s = 10 ** (LOG[i] - z) * unit;
          if (s < 3 || s > unit * 14) return null;
          const [dx, dy] = SIDE[i % 4];
          // The nearest thing slides to the middle. Bigger ones wait outside, smaller ones stand around it.
          const gap = LOG[i] - z;
          const far =
            gap > 0 ? clamp(gap * 1.6, 0, 1) * 0.86 * s : clamp(-gap * 3, 0, 1) * (0.55 * unit + s / 2);
          return (
            <div
              key={o.name}
              className="pointer-events-none absolute"
              style={{
                width: s,
                height: s,
                left: w / 2 + dx * far - s / 2,
                top: h / 2 + dy * far - s / 2,
                opacity: clamp(1.5 - (s / unit - 1.4) / 3, 0, 1) * clamp((s - 3) / 8, 0, 1),
              }}
            >
              <svg
                viewBox="0 0 100 100"
                className="size-full overflow-visible"
                aria-hidden
                dangerouslySetInnerHTML={{ __html: o.art }}
              />
            </div>
          );
        })}
      </div>
      <div className="flex-none border-t border-line bg-sunken px-4 py-3">
        <div className="flex items-start gap-4">
          <div className="min-h-18 min-w-0 flex-1" aria-live="polite">
            <h2 className="text-xl font-bold">{t.name}</h2>
            <p className="text-sm">
              <b className="tabular-nums">{metres(t.m)}</b> <span className="text-muted">{t.note}</span>
            </p>
          </div>
          <Button
            icon={<Minus size={16} />}
            aria-label="Something smaller"
            title="Something smaller"
            disabled={near === 0}
            onClick={() => hop(-1)}
          />
          <Button
            icon={<Plus size={16} />}
            aria-label="Something bigger"
            title="Something bigger"
            disabled={near === THINGS.length - 1}
            onClick={() => hop(1)}
          />
        </div>
        <input
          type="range"
          className={cx('w-full accent-(--color-accent)')}
          aria-label="Size"
          aria-valuetext={`${t.name}, ${metres(t.m)}`}
          min={MIN}
          max={MAX}
          step={0.01}
          value={z}
          onChange={(e) => {
            goal.current = Number(e.target.value);
            setZ(goal.current);
            setMoving(false);
          }}
        />
      </div>
    </div>
  );
}
