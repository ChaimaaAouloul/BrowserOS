// i18n: values
import { Undo2 } from 'lucide-react';
import { useState } from 'react';
import { submitScore, unlock } from '@/os/achievements';
import { cx, play, useAppData, useKeys } from '@/os/sdk';
import { Button } from '@/ui';
import { Game, KEY_DIR, SQUARE, useBest, useSwipe, type Dir } from '@/ui/game';
import { addTile, canMove, newGame, slide, type G } from './logic';

const COLORS: Record<number, [string, string]> = {
  2: ['#fbf6ea', '#1c2f36'],
  4: ['#f1e3bf', '#1c2f36'],
  8: ['#f7c96b', '#1c2f36'],
  16: ['#f2a63d', '#1c2f36'],
  32: ['#ee8440', '#1c2f36'],
  64: ['#dc5a35', '#fff'],
  128: ['#7fb597', '#1c2f36'],
  256: ['#4c9a6a', '#fff'],
  512: ['#28786f', '#fff'],
  1024: ['#2a6386', '#fff'],
  2048: ['#5a4588', '#fff'],
};
export default function Game2048() {
  const [g, setG] = useAppData<G>('g2048.game', newGame());
  const [undo, setUndo] = useState<G | null>(null);
  const [goOn, setGoOn] = useAppData('g2048.continue', false);
  const best = useBest('2048') ?? 0;
  const over = !canMove(g);
  const move = (d: Dir) => {
    const s = slide(g, d);
    if (s === g) return;
    const n = addTile(s);
    setUndo(g);
    setG(n);
    if (n.score > g.score) play('tap');
    submitScore('2048', n.score);
    if (n.won && !g.won) {
      play('win');
      unlock('champion');
    }
  };
  const swipe = useSwipe(move);
  const reset = () => (setG(newGame()), setUndo(null), setGoOn(false));
  useKeys((e) => {
    const d = KEY_DIR[e.key];
    if (d) {
      e.preventDefault();
      move(d);
    }
  });
  return (
    <Game
      stats={[
        ['Score', g.score],
        ['Best', Math.max(best, g.score)],
      ]}
      onNew={reset}
      tools={
        <Button
          aria-label="Undo"
          icon={<Undo2 size={16} />}
          disabled={!undo}
          onClick={() => (setG(undo!), setUndo(null))}
        />
      }
      message={
        over
          ? { title: 'No moves left', body: `Final score: ${g.score}` }
          : g.won && !goOn
            ? {
                title: 'You made 2048',
                body: 'Keep going for a higher score?',
                button: 'Keep going',
                onClick: () => setGoOn(true),
              }
            : null
      }
    >
      <div
        role="img"
        aria-label={`2048 board, score ${g.score}`}
        className="relative rounded-[calc(var(--radius)*1.4)] bg-[#1c2f36] p-[1.2cqmin] outline-none"
        {...swipe}
        style={{ ...SQUARE, touchAction: 'none' }}
      >
        <div className="relative size-full">
          {Array.from({ length: 16 }, (_, i) => (
            <span
              key={i}
              className="absolute size-1/4 p-[1.2cqmin]"
              style={{ left: `${(i % 4) * 25}%`, top: `${Math.floor(i / 4) * 25}%` }}
            >
              <span className="block size-full rounded-[var(--radius)] bg-white/10" />
            </span>
          ))}
          {g.tiles.map((t) => {
            const [bg, fg] = COLORS[t.v] ?? ['#241a3d', '#fff'];
            return (
              <span
                key={t.id}
                className="absolute size-1/4 p-[1.2cqmin] transition-[left,top] duration-100 ease-out"
                style={{ left: `${t.x * 25}%`, top: `${t.y * 25}%`, zIndex: t.merged ? 2 : 1 }}
              >
                <span
                  className={cx(
                    'grid size-full place-items-center rounded-[var(--radius)] font-extrabold tabular-nums',
                    (t.isNew || t.merged) && 'anim-pop',
                  )}
                  style={{
                    background: bg,
                    color: fg,
                    fontSize: `${t.v < 100 ? 10 : t.v < 1000 ? 8.4 : 6.6}cqmin`,
                  }}
                >
                  {t.v}
                </span>
              </span>
            );
          })}
        </div>
      </div>
    </Game>
  );
}
