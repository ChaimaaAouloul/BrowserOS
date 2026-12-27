// i18n: values
import { useRef, useState } from 'react';
import { submitScore } from '@/os/achievements';
import { play, useKeys } from '@/os/sdk';
import { Stage, usePhase } from '@/ui/arcade';
import { Game, useBest } from '@/ui/game';

const [W, H, GROUND] = [100, 130, 14];
const X = 28;
const fresh = () => ({
  y: 56,
  v: 0,
  pipes: [] as { x: number; gap: number; done: boolean }[],
  dist: 0,
  score: 0,
  dead: false,
});
export default function Flappy() {
  const g = useRef(fresh());
  const [score, setScore] = useState(0);
  const { phase, setPhase, message } = usePhase();
  const best = useBest('Paper Bird');
  const flap = () => {
    if (phase === 'over') return;
    if (phase !== 'play') setPhase('play');
    g.current.v = -52;
    play('tap');
  };
  const reset = () => ((g.current = fresh()), setScore(0), setPhase('ready'));
  useKeys((e) => {
    if (![' ', 'ArrowUp', 'Enter', 'w'].includes(e.key)) return;
    e.preventDefault();
    if (!e.repeat) phase === 'over' ? reset() : flap();
  });
  const paint = (c: CanvasRenderingContext2D, dt: number, t: number) => {
    const s = g.current;
    if (phase === 'play' || (s.dead && s.y < H - GROUND - 3)) {
      s.v = Math.min(95, s.v + 165 * dt);
      s.y += s.v * dt;
    }
    if (phase === 'play') {
      const speed = 32 + Math.min(16, s.score * 0.5);
      const gap = Math.max(29, 38 - s.score * 0.25);
      s.dist += speed * dt;
      if (!s.pipes.length || s.pipes.at(-1)!.x < W - 50)
        s.pipes.push({ x: W + 8, gap: 26 + Math.random() * (H - GROUND - 52), done: false });
      for (const p of s.pipes) {
        p.x -= speed * dt;
        if (!p.done && p.x + 7 < X) {
          p.done = true;
          setScore(++s.score);
          play('notify');
        }
        if (Math.abs(p.x - X) < 10.5 && Math.abs(s.y - p.gap) > gap / 2 - 3) s.dead = true;
      }
      s.pipes = s.pipes.filter((p) => p.x > -10);
      if (s.y > H - GROUND - 3 || s.y < -8) s.dead = true;
      if (s.dead) {
        submitScore('Paper Bird', s.score);
        play('error');
        setPhase('over');
      }
    } else if (phase === 'ready') s.y = 56 + Math.sin(t * 3) * 2.5;
    c.fillStyle = '#bfe0e2';
    c.fillRect(0, 0, W, H);
    c.fillStyle = '#f7ecc9';
    c.beginPath();
    c.arc(74, 26, 9, 0, 7);
    c.fill();
    const hills = (color: string, base: number, amp: number, k: number, w: number) => {
      c.fillStyle = color;
      c.beginPath();
      c.moveTo(0, H);
      for (let x = 0; x <= W; x += 2)
        c.lineTo(x, base - Math.sin((x + s.dist * k) / w) * amp - Math.sin((x + s.dist * k) / w / 2.7) * amp);
      c.lineTo(W, H);
      c.fill();
    };
    hills('#9fcdc9', 92, 7, 0.12, 15);
    hills('#74b1a5', 106, 5, 0.3, 11);
    const gap = Math.max(29, 38 - s.score * 0.25);
    for (const p of s.pipes) {
      for (const [y, h] of [
        [0, p.gap - gap / 2],
        [p.gap + gap / 2, H],
      ]) {
        c.fillStyle = '#d2703f';
        c.fillRect(p.x - 6, y, 12, h);
        c.fillStyle = '#e28a55';
        c.fillRect(p.x - 6, y, 4, h);
      }
      c.fillStyle = '#a9502b';
      c.fillRect(p.x - 7.5, p.gap - gap / 2 - 4, 15, 4);
      c.fillRect(p.x - 7.5, p.gap + gap / 2, 15, 4);
    }
    c.fillStyle = '#e9d6a7';
    c.fillRect(0, H - GROUND, W, GROUND);
    c.fillStyle = '#7fae5a';
    c.fillRect(0, H - GROUND, W, 3);
    c.fillStyle = '#d9c28c';
    for (let i = -1; i < 9; i++) c.fillRect(i * 14 - (s.dist % 14), H - GROUND + 6, 7, 1.6);
    // A folded paper bird.
    c.save();
    c.translate(X, s.y);
    c.rotate(Math.max(-0.45, Math.min(1.2, s.v / 80)));
    const flapUp = phase === 'over' ? 0 : Math.sin(t * (s.v < 0 ? 26 : 9)) * 3.5;
    const poly = (color: string, ...pts: number[]) => {
      c.fillStyle = color;
      c.beginPath();
      for (let i = 0; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]);
      c.fill();
    };
    poly('#e6dcc6', -8, -3, 0, 2.5, -4, 3.5);
    poly('#fffaf0', -4, 3.5, 4, -3, 7.5, -1.5, 3, 4);
    poly('#f2b33d', 7.5, -1.5, 10.5, -0.3, 6.4, 0.6);
    poly('#d9cdb4', -3.5, 0.8, 3.5, 0, -2.5, -5 - flapUp);
    c.fillStyle = '#22282c';
    c.beginPath();
    c.arc(4.6, -1.2, 0.7, 0, 7);
    c.fill();
    c.restore();
    if (phase === 'play') {
      c.font = '800 13px system-ui';
      c.textAlign = 'center';
      c.fillStyle = '#23474a';
      c.fillText(String(s.score), W / 2, 20);
    }
  };
  return (
    <Game
      stats={[
        ['Score', score],
        ['Best', best ?? 0],
      ]}
      onNew={reset}
      message={message('Tap, click or press Space to flap.', {
        title: `${score} point${score === 1 ? '' : 's'}`,
        body: score > 0 && score === best ? 'That is your best flight.' : undefined,
      })}
    >
      <Stage w={W} h={H} label={`Paper Bird, score ${score}`} paint={paint} onPointerDown={flap} />
    </Game>
  );
}
