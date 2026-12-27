// i18n: values
import { useRef, useState } from 'react';
import { unlock } from '@/os/achievements';
import { play, useAppData, useKeys } from '@/os/sdk';
import { Stage, stagePoint, usePhase } from '@/ui/arcade';
import { Game } from '@/ui/game';

const [W, H, PH, PW, R] = [160, 100, 20, 3, 2];
const LEVELS = ['Easy', 'Medium', 'Hard', '2 players'] as const;
type Level = (typeof LEVELS)[number];
const SKILL = { Easy: 34, Medium: 54, Hard: 82 };
const GOAL = 7;
const serve = (d: number) => ({
  x: W / 2,
  y: H / 2,
  vx: 62 * d,
  vy: (Math.random() - 0.5) * 50,
  wait: 0.7,
  trail: [] as [number, number][],
});
export default function Pong() {
  const [level, setLevel] = useAppData<Level>('pong.level', 'Easy');
  const { phase, setPhase, toggle, message } = usePhase();
  const [score, setScore] = useState<[number, number]>([0, 0]);
  const ball = useRef(serve(1));
  const pad = useRef([H / 2, H / 2]);
  const aim = useRef(0);
  const keys = useRef(new Set<string>());
  const pointers = useRef(new Map<number, number>());
  const solo = level !== '2 players';
  const reset = (l = level) => {
    setLevel(l);
    setScore([0, 0]);
    ball.current = serve(Math.random() < 0.5 ? 1 : -1);
    pad.current = [H / 2, H / 2];
    setPhase('ready');
  };
  useKeys(
    (e) => {
      const k = e.key.toLowerCase();
      if (k === ' ' || k === 'enter') !e.repeat && (phase === 'over' ? reset() : toggle());
      else if (['arrowup', 'arrowdown', 'w', 'z', 's'].includes(k)) keys.current.add(k);
      else return;
      e.preventDefault();
    },
    (e) => keys.current.delete(e.key.toLowerCase()),
  );
  const point = (side: 0 | 1) => {
    const n: [number, number] = [score[0] + +(side === 0), score[1] + +(side === 1)];
    setScore(n);
    ball.current = serve(side ? -1 : 1);
    if (n[side] < GOAL) return play('notify');
    setPhase('over');
    if (solo && side === 0) (play('win'), unlock('champion'));
    else play(solo ? 'error' : 'win');
  };
  const step = (dt: number) => {
    const b = ball.current;
    const p = pad.current;
    const k = keys.current;
    const slide = (i: number, up: boolean, down: boolean) => (p[i] += (+down - +up) * 95 * dt);
    slide(
      0,
      k.has('w') || k.has('z') || (solo && k.has('arrowup')),
      k.has('s') || (solo && k.has('arrowdown')),
    );
    if (!solo) slide(1, k.has('arrowup'), k.has('arrowdown'));
    else {
      // Waits near the middle, then follows the ball with a small error.
      const want = b.vx > 0 && b.x > W * 0.35 ? b.y + aim.current : H / 2;
      const d = want - p[1];
      p[1] += Math.sign(d) * Math.min(Math.abs(d), SKILL[level as keyof typeof SKILL] * dt);
    }
    for (const i of [0, 1]) p[i] = Math.max(PH / 2, Math.min(H - PH / 2, p[i]));
    if (b.wait > 0) return void (b.wait -= dt);
    b.trail = [...b.trail.slice(-9), [b.x, b.y]];
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    if ((b.y < R && b.vy < 0) || (b.y > H - R && b.vy > 0)) ((b.vy *= -1), play('tap'));
    const i = b.vx < 0 ? 0 : 1;
    const face = i ? W - 6 - PW : 6 + PW;
    if (
      (i ? b.x + R >= face : b.x - R <= face) &&
      (i ? b.x < W - 5 : b.x > 5) &&
      Math.abs(b.y - p[i]) < PH / 2 + R
    ) {
      const s = Math.min(175, Math.hypot(b.vx, b.vy) * 1.06);
      const a = ((b.y - p[i]) / (PH / 2)) * 0.95;
      b.vx = Math.cos(a) * s * (i ? -1 : 1);
      b.vy = Math.sin(a) * s;
      b.x = i ? face - R : face + R;
      aim.current = (Math.random() - 0.5) * (level === 'Hard' ? 13 : 19);
      play('tap');
    }
    if (b.x < -4) point(1);
    else if (b.x > W + 4) point(0);
  };
  return (
    <Game
      stats={[
        [solo ? 'You' : 'Left', score[0]],
        [solo ? 'Computer' : 'Right', score[1]],
      ]}
      level={level}
      levels={LEVELS}
      onLevel={reset}
      onNew={() => reset()}
      message={message(
        solo
          ? `Move with the mouse, a finger, or the arrow keys. First to ${GOAL} wins.`
          : 'Left: W and S. Right: the arrow keys. On a touch screen, one finger each.',
        {
          title: solo
            ? score[0] > score[1]
              ? 'You win!'
              : 'The computer wins'
            : score[0] > score[1]
              ? 'Left wins'
              : 'Right wins',
          body: `${score[0]} to ${score[1]}`,
        },
      )}
    >
      <Stage
        w={W}
        h={H}
        label={`Pong, ${score[0]} to ${score[1]}`}
        onPointerDown={(e) => pointers.current.set(e.pointerId, 1)}
        onPointerMove={(e) => {
          const [x, y] = stagePoint(e, W, H);
          if (solo) pad.current[0] = y;
          else if (e.pointerType !== 'mouse' || e.buttons) pad.current[x < W / 2 ? 0 : 1] = y;
        }}
        paint={(c, dt) => {
          if (phase === 'play') for (let i = 0; i < 2; i++) step(dt / 2);
          c.fillStyle = '#1f3a40';
          c.fillRect(0, 0, W, H);
          c.fillStyle = '#35565c';
          for (let y = 2; y < H; y += 8) c.fillRect(W / 2 - 0.5, y, 1, 4);
          c.font = '700 22px system-ui';
          c.textAlign = 'center';
          c.fillStyle = '#2c4b51';
          c.fillText(String(score[0]), W / 4, 26);
          c.fillText(String(score[1]), (W * 3) / 4, 26);
          ['#f2b33d', '#e8613c'].forEach((col, i) => {
            c.fillStyle = col;
            c.beginPath();
            c.roundRect(i ? W - 6 - PW : 6, pad.current[i] - PH / 2, PW, PH, 1.5);
            c.fill();
          });
          const b = ball.current;
          b.trail.forEach(([x, y], i) => {
            c.fillStyle = `rgb(247 239 220 / ${i * 0.03})`;
            c.beginPath();
            c.arc(x, y, R * (0.4 + i * 0.06), 0, 7);
            c.fill();
          });
          c.fillStyle = '#f7efdc';
          c.beginPath();
          c.arc(b.x, b.y, R, 0, 7);
          c.fill();
        }}
      />
    </Game>
  );
}
