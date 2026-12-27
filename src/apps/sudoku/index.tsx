// i18n: values
import { Eraser, Lightbulb, PencilLine, Undo2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { clockText } from '@/lib/recorder';
import { submitScore } from '@/os/achievements';
import { cx, play, useAppData, useKeys, useWindow } from '@/os/sdk';
import { Button } from '@/ui';
import { Game, SQUARE, useBest } from '@/ui/game';
import { CLUES, generate, peers } from './logic';

type Level = keyof typeof CLUES;
const LEVELS = ['Easy', 'Medium', 'Hard'] as const;
interface State {
  level: Level;
  puzzle: number[];
  solution: number[];
  cells: number[];
  notes: number[];
  time: number;
  hints: number;
  done: boolean;
}
const fresh = (level: Level): State => {
  const g = generate(CLUES[level], Math.floor(Math.random() * 2 ** 31));
  return { level, ...g, cells: g.puzzle, notes: Array<number>(81).fill(0), time: 0, hints: 0, done: false };
};
export default function Sudoku() {
  const [s, setS] = useAppData<State | null>('sudoku.game', null);
  const [cur, setCur] = useState(40);
  const [pencil, setPencil] = useState(false);
  const [past, setPast] = useState<[number[], number[]][]>([]);
  const win = useWindow();
  const best = useBest(`Sudoku (${s?.level ?? 'Easy'})`);
  useEffect(() => {
    if (!s) setS(fresh('Easy'));
  }, [s, setS]);
  useEffect(() => {
    if (!win.active || !s || s.done) return;
    const h = setInterval(() => setS((x) => x && { ...x, time: x.time + 1 }), 1000);
    return () => clearInterval(h);
  }, [win.active, s?.done, !s, setS]);
  const start = (l: Level) => (setS(fresh(l)), setPast([]), setCur(40));
  const put = (v: number, hint = false) => {
    if (!s || s.done || s.puzzle[cur]) return;
    setPast((p) => [...p.slice(-200), [s.cells, s.notes]]);
    if (pencil && v && !hint) {
      if (!s.cells[cur]) setS({ ...s, notes: s.notes.map((n, i) => (i === cur ? n ^ (1 << v) : n)) });
      return;
    }
    const cells = s.cells.map((c, i) => (i === cur ? (c === v && !hint ? 0 : v) : c));
    // A placed digit clears the matching notes around it.
    const notes = s.notes.map((n, i) =>
      i === cur ? 0 : cells[cur] && peers(cur).includes(i) ? n & ~(1 << v) : n,
    );
    const done = cells.every((c, i) => c === s.solution[i]);
    setS({ ...s, cells, notes, done, hints: s.hints + +hint });
    if (done) {
      play('win');
      if (!s.hints && !hint) submitScore(`Sudoku (${s.level})`, s.time, true);
    } else play('tap');
  };
  const undo = () => {
    const p = past.at(-1);
    if (!p || !s || s.done) return;
    setPast(past.slice(0, -1));
    setS({ ...s, cells: p[0], notes: p[1] });
  };
  useKeys((e) => {
    const d = { ArrowUp: -9, ArrowDown: 9, ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (d)
      setCur((c) =>
        Math.abs(d) === 1 && Math.floor((c + d) / 9) !== Math.floor(c / 9)
          ? c
          : c + d < 0 || c + d > 80
            ? c
            : c + d,
      );
    else if (/^[1-9]$/.test(e.key)) put(+e.key);
    else if (['0', 'Backspace', 'Delete'].includes(e.key)) put(0);
    else if (e.key === 'n') setPencil((p) => !p);
    else return;
    e.preventDefault();
  });
  if (!s) return null;
  const v = s.cells[cur];
  const near = new Set(peers(cur));
  const wrong = (i: number) =>
    s.cells[i] > 0 && !s.puzzle[i] && peers(i).some((p) => s.cells[p] === s.cells[i]);
  const left = (d: number) => 9 - s.cells.filter((c) => c === d).length;
  return (
    <Game
      stats={[
        ['Time', clockText(s.time)],
        ['Best', best === undefined ? '–' : clockText(best)],
      ]}
      level={s.level}
      levels={LEVELS}
      onLevel={start}
      onNew={() => start(s.level)}
      message={
        s.done
          ? {
              title: 'Solved!',
              body: `${s.level} in ${clockText(s.time)}${s.hints ? `, with ${s.hints} hint${s.hints > 1 ? 's' : ''}` : ''}.`,
              button: 'Next puzzle',
            }
          : null
      }
    >
      <div className="flex size-full min-h-0 flex-col items-center gap-3 @xl:flex-row">
        <div
          className="grid min-h-0 w-full flex-1 place-items-center @xl:h-full"
          style={{ containerType: 'size' }}
        >
          <div
            role="grid"
            aria-label="Sudoku"
            className="grid grid-rows-9 border-2 border-fg bg-surface"
            style={SQUARE}
          >
            {Array.from({ length: 9 }, (_, r) => (
              <div key={r} role="row" className="grid min-h-0 grid-cols-9">
                {Array.from({ length: 9 }, (_, c) => {
                  const i = r * 9 + c;
                  const n = s.cells[i];
                  return (
                    <button
                      key={c}
                      type="button"
                      role="gridcell"
                      tabIndex={i === cur ? 0 : -1}
                      aria-selected={i === cur}
                      aria-label={`Row ${r + 1}, column ${c + 1}, ${n || 'empty'}${wrong(i) ? ', conflict' : ''}`}
                      className={cx(
                        'relative grid min-h-0 min-w-0 place-items-center border-line text-[5.500cqmin] leading-none tabular-nums outline-none',
                        c < 8 && (c % 3 === 2 ? 'border-e-2 border-e-fg' : 'border-e'),
                        r < 8 && (r % 3 === 2 ? 'border-b-2 border-b-fg' : 'border-b'),
                        s.puzzle[i] ? 'font-bold' : 'font-medium text-accent',
                        i === cur
                          ? 'bg-accent text-on-accent!'
                          : v && n === v
                            ? 'bg-tint'
                            : near.has(i) && 'bg-sunken',
                        wrong(i) && (i === cur ? 'underline' : 'text-danger!'),
                      )}
                      onPointerDown={() => setCur(i)}
                    >
                      {n ||
                        (s.notes[i] > 0 && (
                          <span className="absolute inset-[6%] grid grid-cols-3 text-[2.300cqmin] opacity-80">
                            {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((d) => (
                              <span key={d} className="grid place-items-center">
                                {s.notes[i] & (1 << d) ? d : ''}
                              </span>
                            ))}
                          </span>
                        ))}
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
        </div>
        <div className="grid w-full max-w-md flex-none gap-2 @xl:w-40">
          <div className="grid grid-cols-9 gap-1 @xl:grid-cols-3">
            {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((d) => (
              <button
                key={d}
                type="button"
                aria-label={pencil ? `Note ${d}, ${left(d)} left` : `Write ${d}, ${left(d)} left`}
                disabled={left(d) <= 0}
                className={cx(
                  'h-11 rounded-ui bg-raised text-xl font-semibold hover:bg-tint disabled:opacity-30',
                  pencil && 'text-base text-muted',
                )}
                onClick={() => put(d)}
              >
                {d}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-4 gap-1 @xl:grid-cols-2">
            <Button
              aria-label="Notes"
              title="Notes (N)"
              pressed={pencil}
              className="h-10 w-full!"
              icon={<PencilLine size={17} />}
              onClick={() => setPencil(!pencil)}
            />
            <Button
              aria-label="Erase"
              className="h-10 w-full!"
              icon={<Eraser size={17} />}
              onClick={() => put(0)}
            />
            <Button
              aria-label="Undo"
              disabled={!past.length}
              className="h-10 w-full!"
              icon={<Undo2 size={17} />}
              onClick={undo}
            />
            <Button
              aria-label="Hint for this cell"
              disabled={s.done || !!s.puzzle[cur]}
              className="h-10 w-full!"
              icon={<Lightbulb size={17} />}
              onClick={() => put(s.solution[cur], true)}
            />
          </div>
        </div>
      </div>
    </Game>
  );
}
