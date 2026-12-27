// i18n: values
import { Flag } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { submitScore } from '@/os/achievements';
import { cx, play, useAppData, useWindow } from '@/os/sdk';
import { Button } from '@/ui';
import { Game, useBest } from '@/ui/game';
import { count, create, mark, reveal, type Field } from './logic';

const LEVELS = ['Beginner', 'Medium', 'Expert'] as const;
type Level = (typeof LEVELS)[number];
const SIZE: Record<Level, [number, number, number]> = {
  Beginner: [9, 9, 10],
  Medium: [16, 16, 40],
  Expert: [30, 16, 99],
};
const INK = ['', '#2465b0', '#2f7a3d', '#c23a2b', '#553a93', '#8c3b1f', '#1b7f86', '#222222', '#6a6a6a'];
const make = (l: Level, tall: boolean) => {
  const [w, h, m] = SIZE[l];
  return tall && w > h ? create(h, w, m) : create(w, h, m);
};
export default function Minesweeper() {
  const [level, setLevel] = useAppData<Level>('minesweeper.level', 'Beginner');
  const win = useWindow();
  const [f, setF] = useState<Field>(() => make(level, win.mobile));
  const [time, setTime] = useState(0);
  const [flagging, setFlagging] = useState(false);
  const [cur, setCur] = useState(0);
  const [hide, setHide] = useState(false);
  const best = useBest(`Minesweeper (${level})`);
  const held = useRef<{ h: ReturnType<typeof setTimeout>; done: boolean } | null>(null);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (f.state !== 'play' || !win.active) return;
    const h = setInterval(() => setTime((t) => t + 1), 1000);
    return () => clearInterval(h);
  }, [f.state, win.active]);
  const reset = (l = level) => {
    setLevel(l);
    setF(make(l, win.mobile));
    setTime(0);
    setHide(false);
    setCur(0);
  };
  const open = (i: number) => {
    const n = reveal(f, i);
    if (n === f) return;
    setF(n);
    if (n.state === 'lost') play('error');
    else if (n.state === 'won') (play('win'), submitScore(`Minesweeper (${level})`, Math.max(1, time), true));
    else play('tap');
  };
  const act = (i: number) => (flagging && !f.open[i] ? setF(mark(f, i)) : open(i));
  const over = f.state === 'won' || f.state === 'lost';
  const cell = `min(${100 / f.w}cqw, ${100 / f.h}cqh)`;
  const size = `max(22px, min(46px, ${cell}))`;
  return (
    <Game
      stats={[
        ['Mines', f.mines - f.flag.filter(Boolean).length],
        ['Time', time],
        ['Best', best ?? '–'],
      ]}
      tools={
        <Button
          aria-label="Flag mode"
          title="Tap to place flags"
          pressed={flagging}
          icon={<Flag size={16} />}
          onClick={() => setFlagging(!flagging)}
        />
      }
      level={level}
      levels={LEVELS}
      onLevel={reset}
      onNew={() => reset()}
      message={
        over && !hide
          ? f.state === 'won'
            ? { title: 'Field cleared!', body: `In ${time} seconds.` }
            : {
                title: 'Boom',
                body: 'That was a mine.',
                button: 'See the field',
                onClick: () => setHide(true),
              }
          : null
      }
    >
      <div className="grid size-full overflow-auto" tabIndex={-1}>
        <div
          ref={box}
          role="grid"
          aria-label="Minefield"
          className="m-auto w-max rounded-ui border-2 border-line bg-line select-none"
          onKeyDown={(e) => {
            const d = { ArrowUp: -f.w, ArrowDown: f.w, ArrowLeft: -1, ArrowRight: 1 }[e.key];
            if (d) {
              const n = cur + d;
              if (
                n >= 0 &&
                n < f.open.length &&
                (Math.abs(d) > 1 || Math.floor(n / f.w) === Math.floor(cur / f.w))
              ) {
                setCur(n);
                box.current!.querySelectorAll<HTMLElement>('button')[n].focus();
              }
            } else if (e.key === 'f') setF(mark(f, cur));
            else return;
            e.preventDefault();
          }}
        >
          {Array.from({ length: f.h }, (_, y) => (
            <div key={y} role="row" className="flex">
              {Array.from({ length: f.w }, (_, x) => {
                const i = y * f.w + x;
                const n = f.open[i] && !f.mine?.[i] ? count(f, i) : 0;
                const bomb = f.mine?.[i] && (f.open[i] || (f.state === 'lost' && !f.flag[i]));
                const flag = f.flag[i] || (f.state === 'won' && f.mine?.[i]);
                return (
                  <button
                    key={x}
                    type="button"
                    role="gridcell"
                    tabIndex={i === cur ? 0 : -1}
                    aria-label={`Row ${y + 1}, column ${x + 1}, ${bomb ? 'mine' : flag ? 'flag' : f.open[i] ? n || 'empty' : 'closed'}`}
                    className={cx(
                      'grid place-items-center border text-[1em] leading-none font-extrabold -outline-offset-2',
                      f.open[i]
                        ? 'border-line bg-surface'
                        : 'border-line bg-raised shadow-[inset_0_-3px_0_rgb(0_0_0/0.1)] hover:brightness-95',
                      f.open[i] && f.mine?.[i] && 'bg-[#e2735f]',
                    )}
                    style={{
                      width: size,
                      height: size,
                      fontSize: `calc(${size} * 0.56)`,
                      color: INK[n],
                      ...(n ? { background: '#f7f8f5' } : {}),
                    }}
                    onFocus={() => setCur(i)}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      // On touch screens the long press below already did it.
                      if (!held.current) setF(mark(f, i));
                    }}
                    onPointerDown={(e) => {
                      if (e.pointerType === 'mouse') return;
                      const t = {
                        done: false,
                        h: setTimeout(() => {
                          t.done = true;
                          navigator.vibrate?.(20);
                          setF((x0) => mark(x0, i));
                        }, 380),
                      };
                      held.current = t;
                    }}
                    onPointerUp={() => held.current && clearTimeout(held.current.h)}
                    onPointerCancel={() => (
                      held.current && clearTimeout(held.current.h),
                      (held.current = null)
                    )}
                    onClick={() => {
                      const long = held.current?.done;
                      held.current = null;
                      if (!long) act(i);
                    }}
                  >
                    {bomb ? (
                      <svg
                        viewBox="0 0 24 24"
                        className="size-[72%]"
                        fill="#22282b"
                        stroke="#22282b"
                        strokeWidth="2"
                        aria-hidden
                      >
                        <circle cx="12" cy="12" r="5.500" />
                        <path d="M12 3v18M3 12h18M5.600 5.600l12.800 12.800M18.400 5.600L5.600 18.400" />
                      </svg>
                    ) : flag ? (
                      <svg viewBox="0 0 24 24" className="size-[70%]" aria-hidden>
                        <path d="M8 3v18" stroke="var(--fg)" strokeWidth="2.500" />
                        <path d="M8 3l11 5-11 5z" fill="#d8432c" />
                      </svg>
                    ) : (
                      n || null
                    )}
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      </div>
    </Game>
  );
}
