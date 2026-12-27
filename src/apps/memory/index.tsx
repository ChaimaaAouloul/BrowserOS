// i18n: values
import { tr } from '@/i18n';
import { useEffect, useMemo, useState } from 'react';
import { submitScore } from '@/os/achievements';
import { appById } from '@/os/registry';
import { cx, play, shuffle, useAppData } from '@/os/sdk';
import { Game, useBest } from '@/ui/game';
import { AppIcon } from '@/ui';

const LEVELS = ['Small', 'Medium', 'Large'] as const;
type Level = (typeof LEVELS)[number];
const SIZE: Record<Level, [number, number]> = { Small: [4, 3], Medium: [6, 4], Large: [8, 5] };
const PICTURES = [
  'files',
  'paint',
  'music',
  'piano',
  'drums',
  'camera',
  'chess',
  'snake',
  'solar-system',
  'cozy-room',
  'calendar',
  'clock',
  'calculator',
  'recipes',
  'garden',
  'aquarium',
  'pet',
  'world',
  'flappy',
  'themes',
  'journal',
  'pomodoro',
  'g2048',
  'collage',
];
const deal = (l: Level) => {
  const n = (SIZE[l][0] * SIZE[l][1]) / 2;
  const p = shuffle(PICTURES).slice(0, n);
  return shuffle([...p, ...p]);
};
export default function Memory() {
  const [level, setLevel] = useAppData<Level>('memory.level', 'Small');
  const [cards, setCards] = useState(() => deal(level));
  const [found, setFound] = useState<Set<string>>(new Set());
  const [up, setUp] = useState<number[]>([]);
  const [tries, setTries] = useState(0);
  const best = useBest(`Memory (${level})`);
  const [w, h] = SIZE[level];
  const done = found.size === cards.length / 2;
  const reset = (l = level) => {
    setLevel(l);
    setCards(deal(l));
    setFound(new Set());
    setUp([]);
    setTries(0);
  };
  useEffect(() => {
    if (up.length < 2) return;
    const t = setTimeout(() => setUp([]), 850);
    return () => clearTimeout(t);
  }, [up]);
  const flip = (i: number) => {
    if (found.has(cards[i]) || (up.length < 2 && up.includes(i))) return;
    // A third click turns the previous pair back at once.
    const now = up.length > 1 ? [i] : [...up, i];
    setUp(now);
    play('tap');
    if (now.length < 2) return;
    setTries(tries + 1);
    if (cards[now[0]] === cards[now[1]]) {
      const f = new Set(found).add(cards[i]);
      setFound(f);
      setUp([]);
      if (f.size === cards.length / 2) (play('win'), submitScore(`Memory (${level})`, tries + 1, true));
    }
  };
  const names = useMemo(
    () => Object.fromEntries(PICTURES.map((p) => [p, appById(p) ? tr(appById(p)!.name) : tr('Camera')])),
    [],
  );
  return (
    <Game
      stats={[
        ['Tries', tries],
        ['Pairs', `${found.size}/${cards.length / 2}`],
        ['Best', best ?? '–'],
      ]}
      level={level}
      levels={LEVELS}
      onLevel={reset}
      onNew={() => reset()}
      message={done ? { title: 'All pairs found', body: `In ${tries} tries.` } : null}
    >
      <div
        role="group"
        aria-label="Cards"
        className={cx(
          'grid gap-[2cqmin]',
          level === 'Large'
            ? 'grid-cols-5 @xl:grid-cols-8'
            : level === 'Medium'
              ? 'grid-cols-4 @xl:grid-cols-6'
              : 'grid-cols-3 @xl:grid-cols-4',
        )}
        style={{ width: `min(100cqw, ${(w / h) * 100}cqh)` }}
      >
        {cards.map((c, i) => {
          const show = up.includes(i) || found.has(c);
          return (
            <button
              key={i}
              type="button"
              aria-label={show ? `Card ${i + 1}, ${names[c]}` : `Card ${i + 1}, face down`}
              className="aspect-square rounded-[14%] transition-transform duration-200 [transform-style:preserve-3d]"
              style={{ transform: show ? 'rotateY(180deg)' : '' }}
              onClick={() => flip(i)}
            >
              <span className="absolute inset-0 rounded-[14%] border-[0.3em] border-[#f4ead7] bg-[repeating-linear-gradient(45deg,#c8623a_0_12%,#b9532d_12%_24%)] [backface-visibility:hidden]" />
              <span
                className={cx(
                  'absolute inset-0 grid [transform:rotateY(180deg)] place-items-center rounded-[14%] bg-surface [backface-visibility:hidden]',
                  found.has(c) && 'opacity-60',
                )}
              >
                {show && <AppIcon id={c} size="72%" />}
              </span>
            </button>
          );
        })}
      </div>
    </Game>
  );
}
