// i18n: values
import { useCallback, useEffect, useRef, useState } from 'react';
import { useCanvasSize, useFrame, useWindow } from '@/os/sdk';

export type Phase = 'ready' | 'play' | 'pause' | 'over';
/** Ready, playing, paused or over. Leaving the window pauses the game. */
export function usePhase() {
  const [phase, setPhase] = useState<Phase>('ready');
  const win = useWindow();
  useEffect(() => {
    if (!win.active || !win.visible) setPhase((p) => (p === 'play' ? 'pause' : p));
  }, [win.active, win.visible]);
  const toggle = useCallback(() => setPhase((p) => (p === 'play' ? 'pause' : p === 'over' ? p : 'play')), []);
  const message = (help: string, over: { title: string; body?: string }) =>
    phase === 'ready'
      ? { title: 'Ready?', body: help, button: 'Start', onClick: () => setPhase('play') }
      : phase === 'pause'
        ? { title: 'Paused', button: 'Continue', onClick: () => setPhase('play') }
        : phase === 'over'
          ? over
          : null;
  return { phase, setPhase, toggle, message };
}
/** A canvas with its own fixed units: `paint` draws on a w by h page, whatever the window size. */
export function Stage({
  w,
  h,
  label,
  paint,
  ...rest
}: {
  w: number;
  h: number;
  label: string;
  paint: (c: CanvasRenderingContext2D, dt: number, t: number) => void;
} & Omit<React.CanvasHTMLAttributes<HTMLCanvasElement>, 'width' | 'height'>) {
  const ref = useRef<HTMLCanvasElement>(null);
  const size = useCanvasSize(ref);
  useFrame((dt, t) => {
    const c = ref.current?.getContext('2d');
    if (!c || !size.w) return;
    const k = c.canvas.width / w;
    c.setTransform(k, 0, 0, k, 0, 0);
    paint(c, dt, t);
  });
  return (
    <div
      className="overflow-hidden rounded-[var(--radius)]"
      style={{ width: `min(100cqw, ${(w / h) * 100}cqh)`, aspectRatio: `${w} / ${h}` }}
    >
      <canvas
        ref={ref}
        role="img"
        aria-label={label}
        width={Math.max(1, Math.round(size.w * size.dpr))}
        height={Math.max(1, Math.round(size.h * size.dpr))}
        className="size-full touch-none"
        {...rest}
      />
    </div>
  );
}
/** Pointer position in the stage's own units. */
export const stagePoint = (e: React.PointerEvent, w: number, h: number): [number, number] => {
  const r = e.currentTarget.getBoundingClientRect();
  return [((e.clientX - r.left) / r.width) * w, ((e.clientY - r.top) / r.height) * h];
};
