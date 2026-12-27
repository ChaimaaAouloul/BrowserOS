// i18n: values
import { tr } from '@/i18n';
import { useEffect, useState } from 'react';
import { unlock } from '@/os/achievements';
import { cx, play, useAppData, useKeys } from '@/os/sdk';
import { Game } from '@/ui/game';
import { choose, drop, line, type Board } from './logic';

const LEVELS = ['Easy', 'Medium', 'Hard', '2 players'] as const;
type Level = (typeof LEVELS)[number];
const DEPTH = { Easy: [1, 24], Medium: [4, 4], Hard: [7, 0] };
const empty = (): Board => Array<number>(42).fill(0);
const COLOR = { 1: ['#e8613c', '#b94424'], [-1]: ['#f2c14e', '#c4932a'] } as Record<number, string[]>;
export default function Connect4() {
  const [level, setLevel] = useAppData<Level>('connect4.level', 'Medium');
  const [tally, setTally] = useAppData<Record<string, [number, number]>>('connect4.tally', {});
  const [b, setB] = useState(empty);
  const [first, setFirst] = useState(1);
  const [last, setLast] = useState(-1);
  const [col, setCol] = useState(3);
  const solo = level !== '2 players';
  const n = b.filter(Boolean).length;
  const turn = (n % 2 ? -1 : 1) * first;
  const w = line(b);
  const over = !!w || n === 42;
  const mine = !over && (!solo || turn > 0);
  const t = tally[level] ?? [0, 0];
  const put = (c: number) => {
    const i = drop(b, c);
    if (i < 0 || over) return;
    const next = [...b];
    next[i] = turn;
    setB(next);
    setLast(i);
    play('tap');
    if (line(next)) {
      setTally((x) => ({ ...x, [level]: [t[0] + +(turn > 0), t[1] + +(turn < 0)] }));
      if (solo && turn > 0) (play('win'), unlock('champion'));
    }
  };
  useEffect(() => {
    if (!solo || over || turn > 0) return;
    const [d, noise] = DEPTH[level as keyof typeof DEPTH];
    const h = setTimeout(() => put(choose(b, -1, d, noise)), 480);
    return () => clearTimeout(h);
  });
  const reset = (l = level) => {
    setLevel(l);
    setB(empty());
    setLast(-1);
    setFirst((f) => (l === level ? -f : 1));
  };
  useKeys((e) => {
    if (e.key === 'ArrowLeft') setCol((c) => Math.max(0, c - 1));
    else if (e.key === 'ArrowRight') setCol((c) => Math.min(6, c + 1));
    else if (
      (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowDown') &&
      mine &&
      !(e.target instanceof HTMLButtonElement)
    )
      put(col);
    else return;
    e.preventDefault();
  });
  return (
    <Game
      stats={[
        [solo ? 'You' : 'Red', t[0]],
        [solo ? 'Computer' : 'Yellow', t[1]],
      ]}
      level={level}
      levels={LEVELS}
      onLevel={reset}
      onNew={() => reset()}
      message={
        over
          ? {
              title: !w
                ? 'Draw'
                : solo
                  ? b[w[0]] > 0
                    ? 'You win!'
                    : 'The computer wins'
                  : `${b[w[0]] > 0 ? 'Red' : 'Yellow'} wins`,
            }
          : null
      }
    >
      <div style={{ width: 'min(100cqw, 100cqh)' }}>
        <div className="grid grid-cols-7 px-[2.500%]" aria-hidden>
          {Array.from({ length: 7 }, (_, c) => (
            <div key={c} className="aspect-square p-[12%]">
              <div
                className={cx('size-full rounded-full', !(mine && c === col) && 'opacity-0')}
                style={{ background: COLOR[turn][0] }}
              />
            </div>
          ))}
        </div>
        <div
          role="group"
          aria-label="Board"
          className="grid grid-cols-7 rounded-[4%] bg-[#2b5c86] p-[2.500%]"
        >
          {Array.from({ length: 7 }, (_, c) => (
            <button
              key={c}
              type="button"
              aria-label={`Column ${c + 1}, ${
                [0, 1, 2, 3, 4, 5]
                  .map((r) => b[(5 - r) * 7 + c])
                  .filter(Boolean)
                  .map((v) => tr(v > 0 ? 'red' : 'yellow'))
                  .join(' ') || 'empty'
              }`}
              className="overflow-hidden rounded-lg"
              disabled={!mine || !!b[c]}
              onPointerEnter={() => setCol(c)}
              onFocus={() => setCol(c)}
              onClick={() => put(c)}
            >
              {[0, 1, 2, 3, 4, 5].map((r) => {
                const i = r * 7 + c;
                return (
                  <span key={r} className="block aspect-square p-[9%]">
                    <span className="block size-full overflow-hidden rounded-full bg-[#1c4060]">
                      {b[i] !== 0 && (
                        <span
                          className="block size-full rounded-full border-[0.28em]"
                          style={{
                            background: COLOR[b[i]][0],
                            borderColor: w?.includes(i) ? '#fff' : COLOR[b[i]][1],
                            animation: i === last ? `fall ${0.14 + r * 0.05}s ease-in` : undefined,
                          }}
                        />
                      )}
                    </span>
                  </span>
                );
              })}
            </button>
          ))}
        </div>
      </div>
    </Game>
  );
}
