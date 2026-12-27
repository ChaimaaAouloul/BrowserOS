// i18n: values
import { tr } from '@/i18n';
import { Chess, type Square } from 'chess.js';
import { ArrowUpDown, Download, Lightbulb, Undo2 } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { unlock } from '@/os/achievements';
import { cx, play, saveAs, useAppData } from '@/os/sdk';
import { Button } from '@/ui';
import { Game, SQUARE } from '@/ui/game';
import { positionKey } from './engine';

type Color = 'w' | 'b';
type Type = 'p' | 'n' | 'b' | 'r' | 'q' | 'k';
const SHAPES: Record<Type, string> = {
  p: 'M20 9a5 5 0 0 1 3.2 8.900c.2 5.500 4.300 7.500 4.300 13.600h-15c0-6.100 4.100-8.100 4.300-13.600A5 5 0 0 1 20 9z',
  r: 'M11.500 8h4.200v3h2.700V8h3.200v3h2.700V8h4.200v7l-3 2.500v10.500l2.500 3.500h-16l2.500-3.500V17.500L11.500 15z',
  n: 'M12.500 31.500c0-7 6.500-8 6.500-13-2 1.200-3.500 3-6 3-1.900 0-3.200-1.600-2.700-3.300L14.500 10l.5-4.500L18.500 8C26 8.500 30 14 30 21c0 4-1 7-1.500 10.500z',
  b: 'M20 5a2.100 2.100 0 0 1 1.400 3.700C25 11.500 27.200 15 27.200 18.700c0 3-1.700 5-3.300 6.100l1.600 6.700h-11l1.600-6.700c-1.600-1.100-3.300-3.100-3.300-6.100 0-3.700 2.200-7.200 5.800-10A2.100 2.100 0 0 1 20 5z',
  q: 'M8 11.500l5.500 8L14.700 8 20 18l5.300-10 1.200 11.500 5.500-8-3.700 20H11.700z',
  k: 'M18.400 4h3.200v2.800h2.900V10h-2.900v3.300c5-1.400 9.400.7 9.400 5.200 0 4.800-5 7-5.500 13h-11c-.5-6-5.500-8.200-5.500-13 0-4.500 4.400-6.600 9.400-5.200V10h-2.900V6.800h2.900z',
};
const NAMES: Record<Type, string> = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };
const WORTH: Record<Type, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
function Piece({ t, c }: { t: Type; c: Color }) {
  const [fill, line] = c === 'w' ? ['#fbf6ea', '#2b2a28'] : ['#33383c', '#0c0e10'];
  const soft = c === 'w' ? line : '#dcd5c4';
  return (
    <svg viewBox="0 0 40 40" className="pointer-events-none size-full" aria-hidden>
      <g fill={fill} stroke={line} strokeWidth="1.6" strokeLinejoin="round">
        <path d={SHAPES[t]} />
        <rect x="9.500" y="31" width="21" height="4.500" rx="1.500" />
      </g>
      <g fill="none" stroke={soft} strokeWidth="1.400" strokeLinecap="round">
        {t === 'n' && <circle cx="18" cy="12.500" r=".9" fill={soft} />}
        {t === 'b' && <path d="M20 12.500v6M17 15.500h6" />}
        {t === 'r' && <path d="M14.500 17.500h11" />}
        {t === 'q' && <path d="M13.500 27h13" />}
        {t === 'k' && <path d="M14.500 27h11M20 14v6" />}
      </g>
    </svg>
  );
}
const LEVELS = ['Easy', 'Medium', 'Hard', '2 players'] as const;
type Level = (typeof LEVELS)[number];
const THINK = {
  Easy: { depth: 1, ms: 200, noise: 130 },
  Medium: { depth: 3, ms: 500, noise: 32 },
  Hard: { depth: 12, ms: 1500, noise: 5 },
};
const fromPgn = (pgn: string) => {
  const g = new Chess();
  try {
    g.loadPgn(pgn);
  } catch {
    // A damaged saved game starts afresh.
  }
  return g;
};
export default function ChessApp() {
  const [saved, setSaved] = useAppData<{ pgn: string; level: Level; me: Color }>('chess.game', {
    pgn: '',
    level: 'Easy',
    me: 'w',
  });
  const { level, me } = saved;
  const solo = level !== '2 players';
  const [flipped, setFlipped] = useState(me === 'b');
  const g = useMemo(() => fromPgn(saved.pgn), [saved.pgn]);
  const [sel, setSel] = useState<Square | null>(null);
  const [promo, setPromo] = useState<{ from: Square; to: Square } | null>(null);
  const [hint, setHint] = useState<string | null>(null);
  const [thinking, setThinking] = useState(false);
  const [seenEnd, setSeenEnd] = useState('');
  const worker = useRef<Worker | null>(null);
  const job = useRef(0);
  useEffect(() => () => worker.current?.terminate(), []);
  const ask = useCallback((game: Chess, o: (typeof THINK)['Easy']) => {
    worker.current ??= new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
    const w = worker.current;
    const id = ++job.current;
    const past = game.history({ verbose: true }).map((m) => positionKey(m.before));
    return new Promise<string | null>((done) => {
      const on = (e: MessageEvent<{ id: number; move: string | null }>) => {
        if (e.data.id !== id) return;
        w.removeEventListener('message', on);
        if (id === job.current) done(e.data.move);
      };
      w.addEventListener('message', on);
      w.postMessage({ id, fen: game.fen(), o: { ...o, seen: past } });
    });
  }, []);
  const commit = useCallback(
    (move: string | { from: string; to: string; promotion?: string }) => {
      const n = fromPgn(g.pgn());
      const m = n.move(
        typeof move === 'string'
          ? { from: move.slice(0, 2), to: move.slice(2, 4), promotion: move[4] }
          : move,
      );
      play(m.captured ? 'close' : 'tap');
      setSaved((s) => ({ ...s, pgn: n.pgn() }));
      setSel(null);
      setHint(null);
      if (n.isCheckmate() && solo && m.color === me) (play('win'), unlock('champion'));
    },
    [g, me, setSaved, solo],
  );
  const over = g.isGameOver();
  const mine = !over && (!solo || g.turn() === me);
  useEffect(() => {
    if (!solo || over || g.turn() === me) return;
    let live = true;
    setThinking(true);
    const from = Date.now();
    void ask(g, THINK[level]).then((m) => {
      // Instant replies feel abrupt.
      setTimeout(() => live && m && (setThinking(false), commit(m)), Math.max(0, 450 - (Date.now() - from)));
    });
    return () => {
      live = false;
      setThinking(false);
    };
  }, [g, solo, over, me, level, ask, commit]);
  const targets = sel ? g.moves({ square: sel, verbose: true }) : [];
  const go = (from: Square, to: Square) => {
    const m = g.moves({ square: from, verbose: true }).filter((x) => x.to === to);
    if (!m.length) return false;
    if (m[0].promotion) setPromo({ from, to });
    else commit({ from, to });
    return true;
  };
  const newGame = (p: Partial<typeof saved> = {}) => {
    job.current++;
    const next = { ...saved, ...p, pgn: '' };
    setSaved(next);
    setSel(null);
    setHint(null);
    setSeenEnd('');
    setFlipped(next.level !== '2 players' && next.me === 'b');
  };
  const undo = () => {
    job.current++;
    const n = fromPgn(g.pgn());
    n.undo();
    if (solo && n.turn() !== me) n.undo();
    setSaved((s) => ({ ...s, pgn: n.pgn() }));
    setSel(null);
    setHint(null);
  };
  const moves = g.history({ verbose: true });
  const last = moves.at(-1);
  const order = (flipped ? [7, 6, 5, 4, 3, 2, 1, 0] : [0, 1, 2, 3, 4, 5, 6, 7]) as number[];
  const taken = (by: Color) =>
    moves
      .filter((m) => m.color === by && m.captured)
      .map((m) => m.captured as Type)
      .sort((a, b) => WORTH[b] - WORTH[a]);
  const score = (c: Color) => taken(c).reduce((s, t) => s + WORTH[t], 0);
  const board = useRef<HTMLDivElement>(null);
  const drag = useRef<{
    from: Square;
    el: HTMLElement;
    x: number;
    y: number;
    moved: boolean;
    was: boolean;
  } | null>(null);
  const list = useRef<HTMLOListElement>(null);
  useEffect(() => {
    list.current?.scrollTo({ top: list.current.scrollHeight, left: list.current.scrollWidth });
  }, [moves.length]);
  const end = g.isCheckmate()
    ? {
        title: !solo
          ? `${g.turn() === 'w' ? 'Black' : 'White'} wins`
          : g.turn() === me
            ? 'Checkmate'
            : 'You win!',
        body: solo && g.turn() === me ? 'The computer wins this one.' : 'By checkmate.',
      }
    : g.isDraw()
      ? {
          title: 'Draw',
          body: g.isStalemate()
            ? 'No legal move is left.'
            : g.isThreefoldRepetition()
              ? 'The same position came up three times.'
              : g.isInsufficientMaterial()
                ? 'Not enough pieces to checkmate.'
                : 'Fifty moves without progress.',
        }
      : null;
  const side = (c: Color) => (
    <div className="flex h-6 items-center gap-1.5 text-sm">
      <span
        className="size-3 rounded-full border border-muted"
        style={{ background: c === 'w' ? '#fbf6ea' : '#33383c' }}
      />
      <span className="font-medium">
        {solo ? (c === me ? 'You' : `Computer (${level})`) : c === 'w' ? 'White' : 'Black'}
      </span>
      {solo && c !== me && thinking && <span className="text-muted">thinking</span>}
      <span className="flex">
        {taken(c).map((t, i) => (
          <span key={i} className="-ms-1.5 size-5 first:ms-0">
            <Piece t={t} c={c === 'w' ? 'b' : 'w'} />
          </span>
        ))}
      </span>
      {score(c) > score(c === 'w' ? 'b' : 'w') && (
        <span className="text-muted">+{score(c) - score(c === 'w' ? 'b' : 'w')}</span>
      )}
    </div>
  );
  const top: Color = flipped ? 'w' : 'b';
  return (
    <Game
      stats={[[tr('Turn\u0004chess'), tr(over ? 'Over' : g.turn() === 'w' ? 'White' : 'Black')]]}
      level={level}
      levels={LEVELS}
      onLevel={(l) => newGame({ level: l })}
      onNew={() => newGame()}
      message={
        end && seenEnd !== saved.pgn
          ? { ...end, button: 'See the board', onClick: () => setSeenEnd(saved.pgn) }
          : null
      }
    >
      <div className="flex size-full min-h-0 flex-col gap-3 @2xl:flex-row">
        <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-1">
          {side(top)}
          <div className="grid min-h-0 flex-1 place-items-center" style={{ containerType: 'size' }}>
            <div
              ref={board}
              role="grid"
              aria-label="Chess board"
              className="grid touch-none grid-rows-8 overflow-hidden rounded-[var(--radius)] select-none"
              style={SQUARE}
            >
              {order.map((r) => (
                <div key={r} role="row" className="grid grid-cols-8">
                  {order.map((f) => {
                    const sq = `${'abcdefgh'[f]}${8 - r}` as Square;
                    const p = g.get(sq);
                    const dark = (r + f) % 2 === 1;
                    const target = targets.some((m) => m.to === sq);
                    const lit = last && (last.from === sq || last.to === sq);
                    const tip = hint && (hint.slice(0, 2) === sq || hint.slice(2, 4) === sq);
                    const check = p?.type === 'k' && p.color === g.turn() && g.inCheck();
                    return (
                      <div
                        key={sq}
                        role="gridcell"
                        aria-selected={sel === sq}
                        className="relative min-h-0 min-w-0"
                      >
                        <button
                          type="button"
                          data-sq={sq}
                          aria-label={`${sq}${p ? `, ${p.color === 'w' ? 'white' : 'black'} ${tr(NAMES[p.type])}` : ''}${target ? ', possible move' : ''}`}
                          className="absolute inset-0 -outline-offset-3"
                          style={{
                            background: check
                              ? '#d9604c'
                              : tip
                                ? '#8cbf88'
                                : sel === sq
                                  ? '#e9bd55'
                                  : lit
                                    ? dark
                                      ? '#c2a04f'
                                      : '#ecd58e'
                                    : dark
                                      ? '#7a9a92'
                                      : '#e9e6d7',
                          }}
                          onKeyDown={(e) => {
                            const d = { ArrowUp: -8, ArrowDown: 8, ArrowLeft: -1, ArrowRight: 1 }[e.key];
                            if (!d) return;
                            e.preventDefault();
                            const all = [...board.current!.querySelectorAll<HTMLElement>('[data-sq]')];
                            all[all.indexOf(e.currentTarget) + d]?.focus();
                          }}
                          onClick={(e) => {
                            // Pointer clicks are handled on release; this is for the keyboard.
                            if (e.detail || !mine) return;
                            if (sel && go(sel, sq)) return;
                            setSel(p?.color === g.turn() ? sq : null);
                          }}
                          onPointerDown={(e) => {
                            if (e.button || !mine) return;
                            if (p?.color === g.turn()) {
                              const el = e.currentTarget.querySelector<HTMLElement>('[data-piece]')!;
                              drag.current = {
                                from: sq,
                                el,
                                x: e.clientX,
                                y: e.clientY,
                                moved: false,
                                was: sel === sq,
                              };
                              e.currentTarget.setPointerCapture(e.pointerId);
                              setSel(sq);
                            } else if (!sel || !go(sel, sq)) setSel(null);
                          }}
                          onPointerMove={(e) => {
                            const d = drag.current;
                            if (!d) return;
                            const [dx, dy] = [e.clientX - d.x, e.clientY - d.y];
                            if (!d.moved && Math.hypot(dx, dy) < 5) return;
                            d.moved = true;
                            d.el.style.transform = `translate(${dx}px, ${dy}px) scale(1.12)`;
                            d.el.style.zIndex = '30';
                          }}
                          onPointerUp={(e) => {
                            const d = drag.current;
                            drag.current = null;
                            if (!d) return;
                            d.el.style.transform = d.el.style.zIndex = '';
                            const to = document
                              .elementsFromPoint(e.clientX, e.clientY)
                              .find((x) => (x as HTMLElement).dataset.sq) as HTMLElement | undefined;
                            if (d.moved && to) go(d.from, to.dataset.sq as Square);
                            else if (d.was) setSel(null);
                          }}
                          onPointerCancel={() => {
                            if (drag.current) drag.current.el.style.transform = '';
                            drag.current = null;
                          }}
                        >
                          {p && (
                            <span
                              data-piece
                              className={cx(
                                'absolute inset-[4%]',
                                p.color === g.turn() && mine && 'cursor-grab',
                              )}
                            >
                              <Piece t={p.type} c={p.color} />
                            </span>
                          )}
                          {target && (
                            <span
                              className={cx(
                                'pointer-events-none absolute rounded-full',
                                p ? 'inset-[4%] border-[0.35em] border-black/30' : 'inset-[36%] bg-black/30',
                              )}
                            />
                          )}
                        </button>
                        {f === order[0] && (
                          <span
                            aria-hidden
                            className={cx(
                              'pointer-events-none absolute top-0.5 left-1 text-[10px] font-semibold',
                              dark ? 'text-[#22302c]' : 'text-[#46605a]',
                            )}
                          >
                            {8 - r}
                          </span>
                        )}
                        {r === order[7] && (
                          <span
                            aria-hidden
                            className={cx(
                              'pointer-events-none absolute right-1 bottom-0.5 text-[10px] font-semibold',
                              dark ? 'text-[#22302c]' : 'text-[#46605a]',
                            )}
                          >
                            {'abcdefgh'[f]}
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
          {side(top === 'w' ? 'b' : 'w')}
        </div>
        <div className="flex flex-none flex-col gap-2 @2xl:w-44">
          <ol
            ref={list}
            tabIndex={0}
            aria-label="Moves"
            className="panel min-h-0 flex-1 auto-rows-min grid-cols-[2rem_1fr_1fr] gap-y-0.5 overflow-auto p-2 text-sm tabular-nums @max-2xl:flex @max-2xl:h-9 @max-2xl:gap-3 @max-2xl:whitespace-nowrap @2xl:grid"
          >
            {moves.map((m, i) => (
              <li
                key={i}
                className={cx(
                  i % 2 === 0 && 'col-span-2 grid grid-cols-subgrid @max-2xl:flex @max-2xl:gap-1',
                  i === moves.length - 1 && 'font-bold',
                )}
              >
                {i % 2 === 0 && <span className="font-normal text-muted">{i / 2 + 1}</span>}
                {m.san}
              </li>
            ))}
            {!moves.length && <li className="col-span-3 text-muted">White begins</li>}
          </ol>
          <div className="flex flex-wrap gap-1.5">
            <Button
              aria-label="Take back"
              icon={<Undo2 size={16} />}
              disabled={!moves.length || (solo && moves.length < 2 && me === 'b')}
              onClick={undo}
            />
            <Button
              aria-label="Hint"
              icon={<Lightbulb size={16} />}
              disabled={!mine}
              onClick={() => void ask(g, { depth: 8, ms: 900, noise: 0 }).then(setHint)}
            />
            <Button
              aria-label="Turn the board"
              icon={<ArrowUpDown size={16} />}
              onClick={() => setFlipped(!flipped)}
            />
            <Button
              aria-label="Save the game"
              icon={<Download size={16} />}
              disabled={!moves.length}
              onClick={() => void saveAs(g.pgn(), 'Chess game.pgn', 'documents')}
            />
            {solo && (
              <Button className="@2xl:w-full" onClick={() => newGame({ me: me === 'w' ? 'b' : 'w' })}>
                Play {me === 'w' ? 'Black' : 'White'}
              </Button>
            )}
          </div>
        </div>
      </div>
      {promo && (
        <div className="absolute inset-0 z-20 grid place-items-center">
          <div
            role="dialog"
            aria-label="Promote to"
            className="anim-pop flex gap-1 rounded-ui border border-line bg-surface p-2 shadow-pop"
          >
            {(['q', 'r', 'b', 'n'] as const).map((t, i) => (
              <button
                key={t}
                type="button"
                autoFocus={!i}
                aria-label={NAMES[t]}
                className="size-16 rounded-ui bg-raised p-1 hover:bg-tint"
                onClick={() => (setPromo(null), commit({ ...promo, promotion: t }))}
              >
                <Piece t={t} c={g.turn()} />
              </button>
            ))}
          </div>
        </div>
      )}
    </Game>
  );
}
