import { dir, tr } from '@/i18n';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, RotateCcw } from 'lucide-react';
import { useRef, type ReactNode } from 'react';
import { cx, useAppData } from '@/os/sdk';
import { Button, Segmented } from '.';

export const useBest = (game: string) => useAppData<Record<string, number>>('scores', {})[0][game];

/** Common game layout: score line, board that fills the window, optional message over the board. */
export function Game<L extends string>({
  stats,
  level,
  levels,
  onLevel,
  onNew,
  children,
  message,
  controls,
  tools,
}: {
  stats: [string, ReactNode][];
  level?: L;
  levels?: readonly L[];
  onLevel?: (l: L) => void;
  onNew: () => void;
  children: ReactNode;
  message?: { title: string; body?: string; button?: string; onClick?: () => void } | null;
  controls?: ReactNode;
  tools?: ReactNode;
}) {
  return (
    <div className="flex h-full flex-col bg-sunken">
      <header className="flex flex-wrap items-center gap-x-4 gap-y-2 px-3 py-2">
        <dl className="flex gap-4">
          {stats.map(([k, v]) => (
            <div key={k}>
              <dt className="text-xs text-muted">{tr(k)}</dt>
              <dd className="min-w-6 text-lg leading-none font-bold tabular-nums">{v}</dd>
            </div>
          ))}
        </dl>
        <span className="flex-1" />
        {tools}
        {levels && level && (
          <Segmented label="Difficulty" value={level} options={levels} onChange={onLevel!} />
        )}
        <Button icon={<RotateCcw size={15} />} onClick={onNew}>
          New game
        </Button>
      </header>
      <div
        className="relative grid min-h-0 flex-1 place-items-center p-3 pt-0"
        dir="ltr"
        style={{ containerType: 'size' }}
      >
        {children}
        {message && (
          <div dir={dir} className="anim-fade absolute inset-0 z-20 grid place-items-center p-4">
            <div
              role="status"
              className="anim-pop grid max-w-xs justify-items-center gap-2 rounded-[calc(var(--radius)*2)] border border-line bg-surface px-7 py-6 text-center shadow-pop"
            >
              <h2 className="text-xl font-bold">{message.title}</h2>
              {message.body && <p className="text-sm text-muted">{message.body}</p>}
              <Button tone="primary" className="mt-2 min-h-10! px-5" onClick={message.onClick ?? onNew}>
                {tr(message.button ?? 'Play again')}
              </Button>
            </div>
          </div>
        )}
      </div>
      {controls && <div className="hidden justify-center p-3 pt-0 pointer-coarse:flex">{controls}</div>}
    </div>
  );
}
/** Largest square that fits the board area. */
export const SQUARE = { width: 'min(100cqw, 100cqh)', height: 'min(100cqw, 100cqh)' } as const;

export type Dir = 'up' | 'down' | 'left' | 'right';
export const KEY_DIR: Record<string, Dir> = {
  ArrowUp: 'up',
  ArrowDown: 'down',
  ArrowLeft: 'left',
  ArrowRight: 'right',
  // French keyboards have Z and Q where others have W and A.
  z: 'up',
  q: 'left',
  Z: 'up',
  Q: 'left',
  w: 'up',
  s: 'down',
  a: 'left',
  d: 'right',
  W: 'up',
  S: 'down',
  A: 'left',
  D: 'right',
};
export function DPad({ onDir }: { onDir: (d: Dir) => void }) {
  const b = (d: Dir, Icon: typeof ArrowUp, cls: string) => (
    <button
      type="button"
      aria-label={tr(d)}
      className={cx(
        'grid size-14 place-items-center rounded-2xl bg-raised active:bg-accent active:text-on-accent',
        cls,
      )}
      onPointerDown={(e) => (e.preventDefault(), onDir(d))}
    >
      <Icon size={24} />
    </button>
  );
  return (
    <div dir="ltr" className="grid grid-cols-3 gap-1 select-none">
      {b('up', ArrowUp, 'col-start-2')}
      {b('left', ArrowLeft, 'col-start-1 row-start-2')}
      {b('down', ArrowDown, 'col-start-2 row-start-2')}
      {b('right', ArrowRight, 'col-start-3 row-start-2')}
    </div>
  );
}
export function useSwipe(onDir: (d: Dir) => void) {
  const from = useRef<[number, number] | null>(null);
  return {
    style: { touchAction: 'none' as const },
    onPointerDown: (e: React.PointerEvent) => {
      from.current = [e.clientX, e.clientY];
    },
    onPointerMove: (e: React.PointerEvent) => {
      if (!from.current) return;
      const dx = e.clientX - from.current[0];
      const dy = e.clientY - from.current[1];
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 26) return;
      from.current = null;
      onDir(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up');
    },
    onPointerUp: () => {
      from.current = null;
    },
  };
}
