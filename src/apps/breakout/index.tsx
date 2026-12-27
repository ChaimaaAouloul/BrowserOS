// i18n: values
import { useRef, useState } from 'react';
import { submitScore } from '@/os/achievements';
import { play, useKeys } from '@/os/sdk';
import { Stage, stagePoint, usePhase } from '@/ui/arcade';
import { Game, useBest } from '@/ui/game';

const [W, H] = [120, 140];
const COLS = 10;
const COLORS = ['', '#dc5a48', '#ec8f42', '#f0c04c', '#5aa86a', '#4a93b8', '#8a6bb0'];
/** Digits are colours; 9 needs two hits; a dot is a gap. */
const LEVELS = [
  ['1111111111', '2222222222', '3333333333', '4444444444', '5555555555'],
  ['1.1.1.1.1.', '.2.2.2.2.2', '3.3.3.3.3.', '.4.4.4.4.4', '5.5.5.5.5.', '.6.6.6.6.6'],
  ['....11....', '...1221...', '..123321..', '.12344321.', '1234554321', '9999999999'],
  ['.11....11.', '1111..1111', '1111111111', '.22222222.', '..333333..', '...4444...', '....55....'],
  ['9.9.99.9.9', '5555555555', '4.44..44.4', '3333333333', '9222222229', '1111111111'],
];
interface Brick {
  x: number;
  y: number;
  c: number;
  hp: number;
}
type Kind = 'wide' | 'multi' | 'slow' | 'life';
interface Drop {
  x: number;
  y: number;
  kind: Kind;
}
const GIFT: Record<Kind, [string, string]> = {
  wide: ['#4a93b8', 'W'],
  multi: ['#dc5a48', '3'],
  slow: ['#5aa86a', 'S'],
  life: ['#e0708a', '+'],
};
const [BW, BH] = [(W - 6) / COLS, 5.5];
const wall = (n: number): Brick[] =>
  LEVELS[n % LEVELS.length].flatMap((r, y) =>
    [...r].flatMap((c, x) =>
      c === '.' ? [] : [{ x: 3 + x * BW, y: 14 + y * BH, c: c === '9' ? 0 : +c, hp: c === '9' ? 2 : 1 }],
    ),
  );
const fresh = () => ({
  bricks: wall(0),
  balls: [{ x: W / 2, y: H - 14, vx: 0, vy: 0 }],
  stuck: true,
  pad: W / 2,
  wide: 0,
  drops: [] as Drop[],
  bits: [] as { x: number; y: number; vx: number; vy: number; t: number; c: string }[],
  level: 0,
  lives: 3,
  score: 0,
});
export default function Breakout() {
  const g = useRef(fresh());
  const [, redraw] = useState(0);
  const { phase, setPhase, toggle, message } = usePhase();
  const keys = useRef(new Set<string>());
  const best = useBest('Brick Breaker');
  const reset = () => ((g.current = fresh()), setPhase('play'));
  const launch = () => {
    const s = g.current;
    if (!s.stuck) return;
    s.stuck = false;
    const v = 72 + s.level * 5;
    s.balls = [{ x: s.pad, y: H - 13, vx: v * 0.4 * (Math.random() < 0.5 ? 1 : -1), vy: -v * 0.9 }];
  };
  useKeys(
    (e) => {
      const k = e.key.toLowerCase();
      if (k === ' ' || k === 'enter' || k === 'arrowup') {
        if (e.repeat) return;
        if (phase === 'over') reset();
        else if (phase === 'play') launch();
        else setPhase('play');
      } else if (k === 'p' || k === 'escape') toggle();
      else if (['arrowleft', 'arrowright', 'a', 'd'].includes(k)) keys.current.add(k);
      else return;
      e.preventDefault();
    },
    (e) => keys.current.delete(e.key.toLowerCase()),
  );
  const step = (dt: number) => {
    const s = g.current;
    const k = keys.current;
    const half = s.wide > 0 ? 14 : 9;
    s.wide -= dt;
    s.pad += (+(k.has('arrowright') || k.has('d')) - +(k.has('arrowleft') || k.has('a'))) * 130 * dt;
    s.pad = Math.max(half + 1, Math.min(W - half - 1, s.pad));
    if (s.stuck) s.balls = [{ x: s.pad, y: H - 12.5, vx: 0, vy: 0 }];
    else
      for (const b of s.balls) {
        for (const ax of ['x', 'y'] as const) {
          b[ax] += (ax === 'x' ? b.vx : b.vy) * dt;
          const i = s.bricks.findIndex(
            (q) => b.x > q.x - 1.8 && b.x < q.x + BW + 1.8 && b.y > q.y - 1.8 && b.y < q.y + BH + 1.8,
          );
          if (i >= 0) {
            const q = s.bricks[i];
            b[ax] -= (ax === 'x' ? b.vx : b.vy) * dt;
            if (ax === 'x') b.vx *= -1;
            else b.vy *= -1;
            if (--q.hp) play('tap');
            else {
              s.bricks.splice(i, 1);
              s.score += 10 * (s.level + 1);
              play('tap');
              for (let n = 0; n < 7; n++)
                s.bits.push({
                  x: q.x + BW / 2,
                  y: q.y + BH / 2,
                  vx: (Math.random() - 0.5) * 50,
                  vy: (Math.random() - 0.7) * 40,
                  t: 0.6,
                  c: COLORS[q.c] || '#9aa5a8',
                });
              if (Math.random() < 0.13)
                s.drops.push({
                  x: q.x + BW / 2,
                  y: q.y,
                  kind: (['wide', 'wide', 'multi', 'multi', 'slow', 'slow', 'life'] as Kind[])[
                    Math.floor(Math.random() * 7)
                  ],
                });
            }
            break;
          }
        }
        if ((b.x < 2 && b.vx < 0) || (b.x > W - 2 && b.vx > 0)) b.vx *= -1;
        if (b.y < 2 && b.vy < 0) b.vy *= -1;
        if (b.vy > 0 && b.y > H - 12.5 && b.y < H - 7 && Math.abs(b.x - s.pad) < half + 2) {
          const v = Math.min(135, Math.hypot(b.vx, b.vy) * 1.012);
          const a = ((b.x - s.pad) / half) * 1.05;
          b.vx = Math.sin(a) * v;
          b.vy = -Math.cos(a) * v;
          play('tap');
        }
      }
    s.balls = s.balls.filter((b) => b.y < H + 4);
    s.drops = s.drops.filter((d) => {
      d.y += 32 * dt;
      if (!(d.y > H - 12 && d.y < H - 5 && Math.abs(d.x - s.pad) < half + 3)) return d.y < H;
      play('notify');
      if (d.kind === 'wide') s.wide = 14;
      else if (d.kind === 'life') s.lives++;
      else if (d.kind === 'slow') s.balls.forEach((b) => ((b.vx *= 0.7), (b.vy *= 0.7)));
      else
        s.balls = s.balls
          .flatMap((b) =>
            [-0.4, 0, 0.4].map((a) => ({
              ...b,
              vx: b.vx * Math.cos(a) - b.vy * Math.sin(a),
              vy: b.vx * Math.sin(a) + b.vy * Math.cos(a),
            })),
          )
          .slice(0, 27);
      return false;
    });
    s.bits = s.bits.filter(
      (p) => ((p.t -= dt), (p.x += p.vx * dt), (p.y += p.vy * dt), (p.vy += 90 * dt), p.t > 0),
    );
    if (!s.bricks.length) {
      s.level++;
      s.score += 100 * s.level;
      s.bricks = wall(s.level);
      s.stuck = true;
      s.drops = [];
      play('win');
    } else if (!s.balls.length) {
      s.lives--;
      s.stuck = true;
      s.drops = [];
      play('error');
      if (!s.lives) {
        submitScore('Brick Breaker', s.score);
        setPhase('over');
      }
    }
  };
  const last = useRef('');
  const s = g.current;
  return (
    <Game
      stats={[
        ['Score', s.score],
        ['Lives', s.lives],
        ['Level', s.level + 1],
        ['Best', Math.max(best ?? 0, s.score)],
      ]}
      onNew={reset}
      message={message(
        'Move with the mouse, a finger or the arrow keys. Click or press Space to launch the ball.',
        { title: 'Game over', body: `${s.score} points on level ${s.level + 1}.` },
      )}
    >
      <Stage
        w={W}
        h={H}
        label={`Brick breaker, ${s.bricks.length} bricks left`}
        onPointerMove={(e) => (g.current.pad = stagePoint(e, W, H)[0])}
        onPointerDown={(e) => e.pointerType === 'mouse' && phase === 'play' && launch()}
        onPointerUp={(e) => e.pointerType !== 'mouse' && phase === 'play' && launch()}
        paint={(c, dt) => {
          const q = g.current;
          if (phase === 'play') for (let i = 0; i < 3; i++) if (q.lives) step(dt / 3);
          const sig = `${q.score}/${q.lives}/${q.level}`;
          if (sig !== last.current) ((last.current = sig), redraw((n) => n + 1));
          c.fillStyle = '#20283a';
          c.fillRect(0, 0, W, H);
          c.fillStyle = '#28324a';
          for (let i = 0; i < 9; i++) c.fillRect(0, i * 18, W, 9);
          for (const b of q.bricks) {
            c.fillStyle = b.c ? COLORS[b.c] : b.hp > 1 ? '#aeb8bb' : '#7c878b';
            c.beginPath();
            c.roundRect(b.x + 0.4, b.y + 0.4, BW - 0.8, BH - 0.8, 1);
            c.fill();
            c.fillStyle = 'rgb(255 255 255 / .22)';
            c.fillRect(b.x + 1.3, b.y + 1.1, BW - 2.6, 0.8);
          }
          for (const p of q.bits) {
            c.globalAlpha = p.t / 0.6;
            c.fillStyle = p.c;
            c.fillRect(p.x, p.y, 1.4, 1.4);
          }
          c.globalAlpha = 1;
          c.textAlign = 'center';
          c.font = '700 4.500px system-ui';
          for (const d of q.drops) {
            c.fillStyle = GIFT[d.kind][0];
            c.beginPath();
            c.roundRect(d.x - 4.5, d.y - 3, 9, 6, 3);
            c.fill();
            c.fillStyle = '#fff';
            c.fillText(GIFT[d.kind][1], d.x, d.y + 1.6);
          }
          const half = q.wide > 0 ? 14 : 9;
          c.fillStyle = '#f7efdc';
          c.beginPath();
          c.roundRect(q.pad - half, H - 10.5, half * 2, 3.5, 1.75);
          c.fill();
          c.fillStyle = '#e8613c';
          c.fillRect(q.pad - half + 3, H - 9.6, half * 2 - 6, 1.7);
          c.fillStyle = '#fff';
          for (const b of q.balls) {
            c.beginPath();
            c.arc(b.x, b.y, 1.9, 0, 7);
            c.fill();
          }
        }}
      />
    </Game>
  );
}
