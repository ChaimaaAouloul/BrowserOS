// i18n: values
import { useEffect, useRef, useState } from 'react';
import { submitScore } from '@/os/achievements';
import { play, useAppData, useCanvasSize, useFrame, useKeys, useWindow } from '@/os/sdk';
import { DPad, Game, KEY_DIR, SQUARE, useBest, useSwipe, type Dir } from '@/ui/game';
import { createSnake, stepSnake, turn, type SnakeState } from './logic';

const SPEED = { Calm: 0.17, Normal: 0.115, Fast: 0.075 } as const;
type Level = keyof typeof SPEED;
const N = 19;

export default function Snake() {
  const [level, setLevel] = useAppData<Level>('snake.level', 'Normal');
  const [phase, setPhase] = useState<'ready' | 'play' | 'pause' | 'over'>('ready');
  const game = useRef<SnakeState>(createSnake(N));
  const [score, setScore] = useState(0);
  const cv = useRef<HTMLCanvasElement>(null);
  const size = useCanvasSize(cv);
  const best = useBest(`Snake (${level})`);
  const acc = useRef(0);
  const win = useWindow();
  useEffect(() => {
    if (!win.active) setPhase((p) => (p === 'play' ? 'pause' : p));
  }, [win.active]);

  const reset = (l: Level = level) => {
    setLevel(l);
    game.current = createSnake(N);
    acc.current = 0;
    setScore(0);
    setPhase('ready');
  };
  const dir = (d: Dir) => {
    if (phase === 'over') return;
    turn(game.current, d);
    if (phase !== 'play') setPhase('play');
  };
  const swipe = useSwipe(dir);
  useKeys((e) => {
    const d = KEY_DIR[e.key];
    if (d) {
      e.preventDefault();
      dir(d);
    } else if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault();
      phase === 'over' ? reset() : setPhase(phase === 'play' ? 'pause' : 'play');
    }
  });

  useFrame((dt, t) => {
    if (phase === 'play') {
      acc.current += dt;
      const s = SPEED[level] * Math.max(0.62, 1 - score * 0.008);
      while (acc.current > s) {
        acc.current -= s;
        const r = stepSnake(game.current);
        if (r === 'eat') {
          setScore(game.current.score);
          play('tap');
        } else if (r === 'dead') {
          submitScore(`Snake (${level})`, game.current.score);
          play('error');
          setPhase('over');
          break;
        }
      }
    }
    const c = cv.current?.getContext('2d');
    if (!c) return;
    const S = Math.min(size.w, size.h);
    c.setTransform(size.dpr, 0, 0, size.dpr, 0, 0);
    const u = S / N;
    for (let y = 0; y < N; y++)
      for (let x = 0; x < N; x++) {
        c.fillStyle = (x + y) % 2 ? '#a9cf7e' : '#b4d788';
        c.fillRect(x * u, y * u, u + 1, u + 1);
      }
    const g = game.current;
    const [fx, fy] = g.food;
    const bob = Math.sin(t * 4) * u * 0.04;
    c.fillStyle = '#d8432c';
    c.beginPath();
    c.arc((fx + 0.5) * u, (fy + 0.56) * u + bob, u * 0.34, 0, 7);
    c.fill();
    c.fillStyle = '#3f6b34';
    c.beginPath();
    c.ellipse((fx + 0.62) * u, (fy + 0.17) * u + bob, u * 0.17, u * 0.08, -0.5, 0, 7);
    c.fill();
    c.lineCap = c.lineJoin = 'round';
    c.strokeStyle = '#1f4a63';
    c.lineWidth = u * 0.76;
    c.beginPath();
    g.body.forEach(([x, y], i) =>
      i ? c.lineTo((x + 0.5) * u, (y + 0.5) * u) : c.moveTo((x + 0.5) * u, (y + 0.5) * u),
    );
    c.stroke();
    c.strokeStyle = '#3d7fa0';
    c.lineWidth = u * 0.3;
    c.setLineDash([u * 0.1, u * 0.9]);
    c.stroke();
    c.setLineDash([]);
    const [hx, hy] = g.body[0];
    const [dx, dy] = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[g.dir];
    for (const s of [-1, 1]) {
      const ex = (hx + 0.5 + dx * 0.12 + dy * 0.19 * s) * u;
      const ey = (hy + 0.5 + dy * 0.12 + dx * 0.19 * s) * u;
      c.fillStyle = '#fff';
      c.beginPath();
      c.arc(ex, ey, u * 0.13, 0, 7);
      c.fill();
      c.fillStyle = '#111';
      c.beginPath();
      c.arc(ex + dx * u * 0.04, ey + dy * u * 0.04, u * 0.065, 0, 7);
      c.fill();
    }
  });

  return (
    <Game
      stats={[
        ['Score', score],
        ['Best', best ?? 0],
      ]}
      level={level}
      levels={['Calm', 'Normal', 'Fast'] as const}
      onLevel={reset}
      onNew={() => reset()}
      message={
        phase === 'ready'
          ? {
              title: 'Ready?',
              body: 'Use the arrow keys, WASD or swipe.',
              button: 'Start',
              onClick: () => setPhase('play'),
            }
          : phase === 'pause'
            ? { title: 'Paused', button: 'Continue', onClick: () => setPhase('play') }
            : phase === 'over'
              ? {
                  title: `You ate ${score} apple${score === 1 ? '' : 's'}`,
                  body: score > 0 && score === best ? 'That is your best score.' : undefined,
                }
              : null
      }
      controls={<DPad onDir={dir} />}
    >
      <div style={SQUARE} className="overflow-hidden rounded-[var(--radius)]">
        <canvas
          ref={cv}
          role="img"
          aria-label={`Snake board, score ${score}`}
          width={Math.min(size.w, size.h) * size.dpr}
          height={Math.min(size.w, size.h) * size.dpr}
          className="size-full"
          {...swipe}
        />
      </div>
    </Game>
  );
}
