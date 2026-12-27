// i18n: values
import { useEffect, useState } from 'react';
import { unlock } from '@/os/achievements';
import { play, useAppData } from '@/os/sdk';
import { Game, SQUARE } from '@/ui/game';
import { choose, winner, type Cell } from './logic';

const LEVELS = ['Easy', 'Medium', 'Hard', '2 players'] as const;
type Level = (typeof LEVELS)[number];
const LUCK = { Easy: 0.65, Medium: 0.22, Hard: 0 };
export default function TicTacToe() {
  const [level, setLevel] = useAppData<Level>('tictactoe.level', 'Medium');
  const [tally, setTally] = useAppData<Record<string, [number, number, number]>>('tictactoe.tally', {});
  const [b, setB] = useState<Cell[]>(() => Array<Cell>(9).fill(0));
  const [first, setFirst] = useState<1 | -1>(1);
  const solo = level !== '2 players';
  const n = b.filter(Boolean).length;
  const turn = ((n % 2 ? -1 : 1) * first) as 1 | -1;
  const w = winner(b);
  const over = !!w || n === 9;
  const t = tally[level] ?? [0, 0, 0];
  const put = (i: number) => {
    if (over || b[i]) return;
    const next = b.map((v, k) => (k === i ? turn : v));
    setB(next);
    play('tap');
    const r = winner(next);
    if (r || next.every(Boolean)) {
      setTally((x) => ({
        ...x,
        [level]: t.map((v, k) => v + +(k === (r ? (turn > 0 ? 0 : 2) : 1))) as [number, number, number],
      }));
      if (r && solo && turn > 0) (play('win'), unlock('champion'));
    }
  };
  useEffect(() => {
    if (!solo || over || turn > 0) return;
    const h = setTimeout(() => put(choose(b, -1, LUCK[level as keyof typeof LUCK])), 420);
    return () => clearTimeout(h);
  });
  const reset = () => {
    setB(Array<Cell>(9).fill(0));
    setFirst((f) => (f > 0 ? -1 : 1));
  };
  return (
    <Game
      stats={[
        [solo ? 'You' : 'X', t[0]],
        ['Draws', t[1]],
        [solo ? 'Computer' : 'O', t[2]],
      ]}
      level={level}
      levels={LEVELS}
      onLevel={(l) => (setLevel(l), setB(Array<Cell>(9).fill(0)), setFirst(1))}
      onNew={reset}
      message={
        over
          ? {
              title: !w
                ? 'Draw'
                : solo
                  ? b[w[0]] > 0
                    ? 'You win!'
                    : 'The computer wins'
                  : `${b[w[0]] > 0 ? 'X' : 'O'} wins`,
            }
          : null
      }
    >
      <div role="group" aria-label="Board" className="grid grid-cols-3 gap-[3%]" style={SQUARE}>
        {b.map((v, i) => (
          <button
            key={i}
            type="button"
            aria-label={`Row ${Math.floor(i / 3) + 1}, column ${(i % 3) + 1}${v ? `, ${v > 0 ? 'X' : 'O'}` : ''}`}
            className="rounded-[14%] bg-surface shadow-[0_0.3em_0_var(--line)] enabled:hover:bg-raised"
            style={{ background: w?.includes(i) ? 'var(--tint)' : undefined }}
            disabled={!!v || over || (solo && turn < 0)}
            onClick={() => put(i)}
          >
            {v !== 0 && (
              <svg
                viewBox="0 0 40 40"
                className="anim-pop size-full"
                fill="none"
                strokeWidth="5.500"
                strokeLinecap="round"
                aria-hidden
              >
                {v > 0 ? (
                  <path d="M12 12l16 16M28 12L12 28" stroke="#d9542f" />
                ) : (
                  <circle cx="20" cy="20" r="9" stroke="#2f7fa8" />
                )}
              </svg>
            )}
          </button>
        ))}
      </div>
    </Game>
  );
}
