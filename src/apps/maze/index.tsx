// i18n: values
import { Lightbulb, Moon } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { clockText } from '@/lib/recorder';
import { submitScore } from '@/os/achievements';
import { play, useAppData, useKeys, useWindow } from '@/os/sdk';
import { Button } from '@/ui';
import { Stage } from '@/ui/arcade';
import { DPad, Game, KEY_DIR, useBest, useSwipe, type Dir } from '@/ui/game';
import { createMaze, go, route } from './logic';

const LEVELS = ['Small', 'Medium', 'Large'] as const;
type Level = (typeof LEVELS)[number];
const SIZE = { Small: 11, Medium: 19, Large: 29 };
const SIDE: Record<Dir, number> = { up: 1, right: 2, down: 4, left: 8 };
const make = (l: Level) => createMaze(SIZE[l], Math.floor(Math.random() * 2 ** 31));
export default function MazeApp() {
  const [level, setLevel] = useAppData<Level>('maze.level', 'Small');
  const [dark, setDark] = useAppData('maze.dark', false);
  const [m, setM] = useState(() => make(level));
  const [at, setAt] = useState(0);
  const [trail, setTrail] = useState<number[]>([0]);
  const [time, setTime] = useState(0);
  const [help, setHelp] = useState<number[]>([]);
  const [helped, setHelped] = useState(false);
  const win = useWindow();
  const best = useBest(`Maze (${level})`);
  const pos = useRef<[number, number]>([0, 0]);
  const goal = m.n * m.n - 1;
  const done = at === goal;
  useEffect(() => {
    if (!win.active || done || trail.length < 2) return;
    const h = setInterval(() => setTime((t) => t + 1), 1000);
    return () => clearInterval(h);
  }, [win.active, done, trail.length < 2]);
  const reset = (l = level) => {
    setLevel(l);
    setM(make(l));
    setAt(0);
    setTrail([0]);
    setTime(0);
    setHelp([]);
    setHelped(false);
    pos.current = [0, 0];
  };
  const walk = (d: Dir, run = false) => {
    if (done) return;
    let i = at;
    const t = [...trail];
    const s = SIDE[d];
    do {
      const n = go(m, i, s);
      if (n === i) break;
      i = n;
      t.push(i);
      // When running, stop at the first junction.
    } while (run && i !== goal && !(m.open[i] & ~(s | (s < 4 ? s << 2 : s >> 2))));
    if (i === at) return;
    setAt(i);
    setTrail(t);
    setHelp([]);
    if (i === goal) {
      play('win');
      if (!helped) submitScore(`Maze (${level})`, Math.max(1, time), true);
    }
  };
  useKeys((e) => {
    const d = KEY_DIR[e.key];
    if (!d) return;
    e.preventDefault();
    walk(d);
  });
  const swipe = useSwipe((d) => walk(d, true));
  const paint = (c: CanvasRenderingContext2D, dt: number, t: number) => {
    const n = m.n;
    const k = 100 / (n + 0.4);
    const p = pos.current;
    const f = Math.min(1, dt * 18);
    p[0] += ((at % n) - p[0]) * f;
    p[1] += (Math.floor(at / n) - p[1]) * f;
    c.save();
    c.fillStyle = '#efe6d0';
    c.fillRect(0, 0, 100, 100);
    c.scale(k, k);
    c.translate(0.2, 0.2);
    c.fillStyle = '#e9cfa0';
    for (const i of new Set(trail)) c.fillRect((i % n) + 0.1, Math.floor(i / n) + 0.1, 0.8, 0.8);
    c.fillStyle = '#8fc2a0';
    for (const i of help) c.fillRect((i % n) + 0.3, Math.floor(i / n) + 0.3, 0.4, 0.4);
    c.strokeStyle = '#2c5148';
    c.lineWidth = 0.16;
    c.lineCap = 'round';
    c.beginPath();
    m.open.forEach((o, i) => {
      const [x, y] = [i % n, Math.floor(i / n)];
      if (!(o & 1)) (c.moveTo(x, y), c.lineTo(x + 1, y));
      if (!(o & 8)) (c.moveTo(x, y), c.lineTo(x, y + 1));
    });
    c.moveTo(n, 0);
    c.lineTo(n, n);
    c.lineTo(0, n);
    c.stroke();
    c.fillStyle = '#d8432c';
    const wave = Math.sin(t * 4) * 0.05;
    c.fillRect(n - 0.72, n - 0.82, 0.08, 0.68);
    c.beginPath();
    c.moveTo(n - 0.66, n - 0.82);
    c.lineTo(n - 0.18 + wave, n - 0.62);
    c.lineTo(n - 0.66, n - 0.44);
    c.fill();
    c.fillStyle = '#2f7fa8';
    c.beginPath();
    c.arc(p[0] + 0.5, p[1] + 0.5, 0.32, 0, 7);
    c.fill();
    c.fillStyle = '#fff';
    c.beginPath();
    c.arc(p[0] + 0.4, p[1] + 0.45, 0.07, 0, 7);
    c.arc(p[0] + 0.62, p[1] + 0.45, 0.07, 0, 7);
    c.fill();
    if (dark && !done) {
      const g = c.createRadialGradient(p[0] + 0.5, p[1] + 0.5, 1, p[0] + 0.5, p[1] + 0.5, 3.6);
      g.addColorStop(0, 'rgb(20 28 34 / 0)');
      g.addColorStop(1, 'rgb(20 28 34 / 1)');
      c.fillStyle = g;
      c.fillRect(-1, -1, n + 2, n + 2);
    }
    c.restore();
  };
  return (
    <Game
      stats={[
        ['Time', clockText(time)],
        ['Steps', trail.length - 1],
        ['Best', best === undefined ? '–' : clockText(best)],
      ]}
      tools={
        <>
          <Button
            aria-label="Show the next steps"
            icon={<Lightbulb size={16} />}
            disabled={done}
            onClick={() => (setHelp(route(m, at, goal).slice(1, 9)), setHelped(true))}
          />
          <Button
            aria-label="Explore in the dark"
            pressed={dark}
            icon={<Moon size={16} />}
            onClick={() => setDark(!dark)}
          />
        </>
      }
      level={level}
      levels={LEVELS}
      onLevel={reset}
      onNew={() => reset()}
      message={
        done
          ? {
              title: 'You found the way out',
              body: `${clockText(time)}, ${trail.length - 1} steps. The shortest way takes ${route(m, 0, goal).length - 1}.`,
              button: 'Next maze',
            }
          : null
      }
      controls={<DPad onDir={(d) => walk(d, true)} />}
    >
      <Stage
        w={100}
        h={100}
        label={`Maze, row ${Math.floor(at / m.n) + 1}, column ${(at % m.n) + 1} of ${m.n}`}
        paint={paint}
        {...swipe}
      />
    </Game>
  );
}
