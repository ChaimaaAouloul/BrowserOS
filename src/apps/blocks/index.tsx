// i18n: values
import { ArrowDown, ArrowDownToLine, ArrowLeft, ArrowRight, Repeat, RotateCw } from 'lucide-react';
import { useRef, useState } from 'react';
import { submitScore } from '@/os/achievements';
import { play, useKeys } from '@/os/sdk';
import { Stage, usePhase } from '@/ui/arcade';
import { Game, useBest } from '@/ui/game';
import {
  cells,
  create,
  fallTime,
  ghost,
  H,
  hardDrop,
  hold,
  level,
  lock,
  rotate,
  shift,
  W,
  type Piece,
} from './logic';

const COLORS = ['', '#4db3c8', '#f0bf4c', '#9b72b8', '#6bb25f', '#dc5a48', '#4a7fc1', '#ec8f42'];
const FULL = W + 5.5;
function square(c: CanvasRenderingContext2D, x: number, y: number, color: string, u = 1) {
  c.fillStyle = color;
  c.beginPath();
  c.roundRect(x + 0.04 * u, y + 0.04 * u, 0.92 * u, 0.92 * u, 0.16 * u);
  c.fill();
  c.fillStyle = 'rgb(255 255 255 / .28)';
  c.fillRect(x + 0.16 * u, y + 0.13 * u, 0.68 * u, 0.12 * u);
}
export default function Blocks() {
  const g = useRef(create());
  const [, draw] = useState(0);
  const { phase, setPhase, toggle, message } = usePhase();
  const best = useBest('Falling Blocks');
  const acc = useRef(0);
  const flash = useRef<{ rows: number[]; t: number }>({ rows: [], t: 0 });
  const hold2 = useRef<Record<string, number>>({});
  const reset = () => {
    g.current = create();
    acc.current = 0;
    setPhase('play');
  };
  const landed = (rows: number[]) => {
    acc.current = 0;
    if (rows.length) flash.current = { rows, t: 0.25 };
    play(rows.length ? 'notify' : 'tap');
    if (g.current.over) {
      submitScore('Falling Blocks', g.current.score);
      play('error');
      setPhase('over');
    }
    draw((n) => n + 1);
  };
  const act = (a: 'left' | 'right' | 'down' | 'turn' | 'back' | 'drop' | 'hold') => {
    if (phase !== 'play') return;
    const s = g.current;
    if (a === 'left') shift(s, -1, 0);
    else if (a === 'right') shift(s, 1, 0);
    else if (a === 'down') shift(s, 0, 1) && (s.score++, (acc.current = 0));
    else if (a === 'turn') rotate(s, 1);
    else if (a === 'back') rotate(s, -1);
    else if (a === 'hold') hold(s);
    else return landed(hardDrop(s));
    draw((n) => n + 1);
  };
  useKeys(
    (e) => {
      const k = e.key.toLowerCase();
      const a = (
        {
          arrowleft: 'left',
          a: 'left',
          arrowright: 'right',
          d: 'right',
          arrowdown: 'down',
          s: 'down',
          arrowup: 'turn',
          w: 'turn',
          x: 'turn',
          z: 'back',
          ' ': 'drop',
          c: 'hold',
          shift: 'hold',
        } as const
      )[k];
      if (k === 'p' || k === 'escape') toggle();
      else if (k === 'enter' || (k === ' ' && phase !== 'play')) {
        if (e.repeat) return;
        phase === 'over' ? reset() : setPhase('play');
      } else if (a) {
        // Our own repeat is steadier than the keyboard's.
        if (!e.repeat) (act(a), (hold2.current[a] = -0.16));
      } else return;
      e.preventDefault();
    },
    (e) => {
      const a = {
        arrowleft: 'left',
        a: 'left',
        arrowright: 'right',
        d: 'right',
        arrowdown: 'down',
        s: 'down',
      }[e.key.toLowerCase()];
      if (a) delete hold2.current[a];
    },
  );
  const press = (a: Parameters<typeof act>[0]) => ({
    onPointerDown: (e: React.PointerEvent) => {
      e.preventDefault();
      act(a);
      if (['left', 'right', 'down'].includes(a)) hold2.current[a] = -0.2;
    },
    onPointerUp: () => delete hold2.current[a],
    onPointerLeave: () => delete hold2.current[a],
  });
  const touch = useRef<{ x: number; y: number; t: number; moved: boolean } | null>(null);
  const paint = (c: CanvasRenderingContext2D, dt: number) => {
    const s = g.current;
    if (phase === 'play') {
      for (const a of ['left', 'right', 'down'] as const) {
        if (hold2.current[a] === undefined) continue;
        hold2.current[a] += dt;
        while (hold2.current[a] > 0) {
          hold2.current[a] -= 0.045;
          act(a);
        }
      }
      acc.current += dt;
      const f = fallTime(level(s));
      while (acc.current > f && !s.over) {
        acc.current -= f;
        if (!shift(s, 0, 1)) {
          // A moment to slide the piece into place.
          if (f < 0.45 && acc.current < 0.45 - f) {
            acc.current += f;
            break;
          }
          landed(lock(s));
        }
      }
    }
    c.fillStyle = '#1d282e';
    c.fillRect(0, 0, FULL, H);
    c.fillStyle = '#263339';
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if ((x + y) % 2) c.fillRect(x, y, 1, 1);
    s.grid.forEach((r, y) => r.forEach((v, x) => v && square(c, x, y, COLORS[v])));
    if (phase !== 'over') {
      c.globalAlpha = 0.25;
      for (const [x, y] of cells(ghost(s))) square(c, x, y, COLORS[s.cur.t + 1]);
      c.globalAlpha = 1;
      for (const [x, y] of cells(s.cur)) square(c, x, y, COLORS[s.cur.t + 1]);
    }
    if (flash.current.t > 0) {
      flash.current.t -= dt;
      c.fillStyle = `rgb(255 255 255 / ${Math.max(0, flash.current.t * 3)})`;
      for (const y of flash.current.rows) c.fillRect(0, y, W, 1);
    }
    c.fillStyle = '#131b20';
    c.fillRect(W, 0, FULL - W, H);
    c.fillStyle = '#aebbbd';
    c.font = '600 0.62px system-ui';
    c.fillText('Next', W + 0.7, 1.2);
    c.fillText('Hold', W + 0.7, 14.2);
    const mini = (t: number, y: number) => {
      const p: Piece = { t, r: 0, x: 0, y: 0 };
      const l = cells(p);
      const mx = Math.min(...l.map((q) => q[0]));
      const my = Math.min(...l.map((q) => q[1]));
      for (const [a, b] of l) square(c, W + 0.8 + (a - mx), y + b - my, COLORS[t + 1]);
    };
    s.next.slice(0, 4).forEach((t, i) => mini(t, 1.9 + i * 2.9));
    if (s.hold !== null) {
      c.globalAlpha = s.held ? 0.4 : 1;
      mini(s.hold, 14.9);
      c.globalAlpha = 1;
    }
  };
  const pad =
    'grid h-14 w-14 place-items-center rounded-2xl bg-raised active:bg-accent active:text-on-accent';
  const s = g.current;
  return (
    <Game
      stats={[
        ['Score', s.score],
        ['Lines', s.lines],
        ['Level', level(s)],
        ['Best', Math.max(best ?? 0, s.score)],
      ]}
      onNew={reset}
      message={message(
        'Arrows to move and turn, Space to drop, C to hold. On a touch screen: drag to move, tap to turn, flick down to drop.',
        { title: 'Game over', body: `${s.score} points, ${s.lines} lines.` },
      )}
      controls={
        <div className="flex gap-1.5 select-none">
          <button type="button" aria-label="Left" className={pad} {...press('left')}>
            <ArrowLeft />
          </button>
          <button type="button" aria-label="Right" className={pad} {...press('right')}>
            <ArrowRight />
          </button>
          <button type="button" aria-label="Turn" className={pad} {...press('turn')}>
            <RotateCw />
          </button>
          <button type="button" aria-label="Down" className={pad} {...press('down')}>
            <ArrowDown />
          </button>
          <button type="button" aria-label="Drop" className={pad} {...press('drop')}>
            <ArrowDownToLine />
          </button>
          <button type="button" aria-label="Hold" className={pad} {...press('hold')}>
            <Repeat />
          </button>
        </div>
      }
    >
      <Stage
        w={FULL}
        h={H}
        label={`Falling blocks, ${s.lines} lines, score ${s.score}`}
        paint={paint}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          touch.current = { x: e.clientX, y: e.clientY, t: performance.now(), moved: false };
        }}
        onPointerMove={(e) => {
          const d = touch.current;
          if (!d) return;
          const u = e.currentTarget.clientHeight / H;
          while (Math.abs(e.clientX - d.x) > u) {
            const dir = e.clientX > d.x ? 1 : -1;
            act(dir > 0 ? 'right' : 'left');
            d.x += dir * u;
            d.moved = true;
          }
          if (performance.now() - d.t > 220)
            while (e.clientY - d.y > u) {
              act('down');
              d.y += u;
              d.moved = true;
            }
        }}
        onPointerUp={(e) => {
          const d = touch.current;
          touch.current = null;
          if (!d || d.moved) return;
          if (e.clientY - d.y > 45) act('drop');
          else if (Math.abs(e.clientY - d.y) < 12) act('turn');
        }}
      />
    </Game>
  );
}
