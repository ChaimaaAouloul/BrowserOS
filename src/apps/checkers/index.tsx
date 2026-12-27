// i18n: values
import { Undo2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { unlock } from '@/os/achievements';
import { cx, play, useAppData } from '@/os/sdk';
import { Button } from '@/ui';
import { Game, SQUARE } from '@/ui/game';
import { apply, choose, moves, start, type Board } from './logic';

const LEVELS = ['Easy', 'Medium', 'Hard', '2 players'] as const;
type Level = (typeof LEVELS)[number];
const DEPTH = { Easy: [2, 70], Medium: [4, 14], Hard: [8, 0] };
interface State {
  b: Board;
  turn: number;
  level: Level;
  past: { b: Board; turn: number }[];
  last: number[];
}
const fresh = (level: Level): State => ({ b: start(), turn: 1, level, past: [], last: [] });
export default function Checkers() {
  const [s, setS] = useAppData<State>('checkers.game', fresh('Easy'));
  const [sel, setSel] = useState<number[]>([]);
  const solo = s.level !== '2 players';
  const legal = moves(s.b, s.turn);
  const over = !legal.length;
  const mine = !over && (!solo || s.turn > 0);
  const go = (m: (typeof legal)[number]) => {
    play(m.taken.length ? 'close' : 'tap');
    const b = apply(s.b, m);
    setS((x) => ({
      ...x,
      b,
      turn: -x.turn,
      past: [...x.past.slice(-60), { b: x.b, turn: x.turn }],
      last: m.path,
    }));
    setSel([]);
    if (solo && s.turn > 0 && !moves(b, -1).length) (play('win'), unlock('champion'));
  };
  useEffect(() => {
    if (!solo || over || s.turn > 0) return;
    const h = setTimeout(() => {
      const [d, noise] = DEPTH[s.level as keyof typeof DEPTH];
      const m = choose(s.b, -1, d, noise);
      if (m) go(m);
    }, 500);
    return () => clearTimeout(h);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s, solo, over]);
  const open = legal.filter((m) => sel.every((q, i) => m.path[i] === q));
  const click = (i: number) => {
    if (!mine) return;
    if (sel.length) {
      const next = [...sel, i];
      const fit = legal.filter((m) => next.every((q, k) => m.path[k] === q));
      const done = fit.find((m) => m.path.length === next.length);
      if (done) return go(done);
      if (fit.length) return setSel(next);
      // Clicking the final square of a chain is enough when there is only one way there.
      const end = open.filter((m) => m.path.at(-1) === i);
      if (end.length) return go(end[0]);
    }
    setSel(legal.some((m) => m.path[0] === i) ? [i] : []);
  };
  const undo = () => {
    const past = [...s.past];
    let p = past.pop();
    while (solo && p && p.turn < 0) p = past.pop();
    if (p) setS({ ...s, ...p, past, last: [] });
    setSel([]);
  };
  const count = (c: number) => s.b.filter((v) => v * c > 0).length;
  return (
    <Game
      stats={[
        [solo ? 'You' : 'Light', count(1)],
        [solo ? 'Computer' : 'Dark', count(-1)],
      ]}
      tools={
        <Button aria-label="Take back" icon={<Undo2 size={16} />} disabled={!s.past.length} onClick={undo} />
      }
      level={s.level}
      levels={LEVELS}
      onLevel={(l) => (setS(fresh(l)), setSel([]))}
      onNew={() => (setS(fresh(s.level)), setSel([]))}
      message={
        over
          ? {
              title: solo
                ? s.turn < 0
                  ? 'You win!'
                  : 'The computer wins'
                : s.turn < 0
                  ? 'Light wins'
                  : 'Dark wins',
            }
          : null
      }
    >
      <div
        role="group"
        aria-label="Board"
        className="grid grid-cols-8 overflow-hidden rounded-[var(--radius)] border-4 border-[#5a3a28]"
        style={SQUARE}
      >
        {s.b.map((v, i) => {
          const dark = ((i >> 3) + i) % 2 === 1;
          if (!dark) return <div key={i} className="aspect-square bg-[#efdcb8]" />;
          const can = sel.length ? open.some((m) => m.path.slice(sel.length).includes(i)) : false;
          const free = mine && !sel.length && legal.some((m) => m.path[0] === i);
          const [a, b] = v > 0 ? ['#fbefd9', '#d8bf96'] : ['#4b2f2a', '#2c1a18'];
          return (
            <button
              key={i}
              type="button"
              aria-label={`Row ${(i >> 3) + 1}, column ${(i & 7) + 1}${v ? `, ${v > 0 ? 'light' : 'dark'} ${Math.abs(v) === 2 ? 'king' : 'man'}` : ''}${can ? ', possible move' : ''}`}
              className="relative aspect-square -outline-offset-3"
              style={{ background: s.last.includes(i) ? '#c9925a' : '#a9734a' }}
              onClick={() => click(i)}
            >
              {v !== 0 && (
                <span
                  className={cx(
                    'absolute inset-[11%] rounded-full border-[0.18em] transition-transform',
                    sel.includes(i) && 'scale-110',
                  )}
                  style={{
                    background: a,
                    borderColor: b,
                    boxShadow: `0 0.18em 0 ${b}${free || sel[0] === i ? ', 0 0 0 0.2em #f2b33d' : ''}`,
                  }}
                >
                  <span className="absolute inset-[16%] rounded-full border-2" style={{ borderColor: b }} />
                  {Math.abs(v) === 2 && (
                    <svg viewBox="0 0 24 24" className="absolute inset-[24%]" fill="#e0992a" aria-hidden>
                      <path d="M3 7l5 5 4-8 4 8 5-5-2 12H5z" />
                    </svg>
                  )}
                </span>
              )}
              {can && <span className="absolute inset-[36%] rounded-full bg-[#f2d28a]" />}
            </button>
          );
        })}
      </div>
    </Game>
  );
}
