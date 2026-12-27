// i18n: values
import { tr } from '@/i18n';
import { Lightbulb, Undo2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { clockText } from '@/lib/recorder';
import { submitScore } from '@/os/achievements';
import { cx, play, toast, useAppData, useWindow } from '@/os/sdk';
import { Button } from '@/ui';
import { Game } from '@/ui/game';
import {
  autoStep,
  deal,
  hint,
  lifted,
  move,
  rank,
  red,
  solved,
  suit,
  target,
  turnStock,
  won,
  type Place,
  type State,
} from './logic';

const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
const SUITS = ['hearts', 'diamonds', 'clubs', 'spades'];
const NAMES = ['ace', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'jack', 'queen', 'king'];
const PATHS = [
  'M12 21C5 15.500 2.500 12 2.500 8.300 2.500 5.300 4.700 3.500 7 3.500c2.100 0 3.900 1.200 5 3.200 1.100-2 2.900-3.200 5-3.200 2.300 0 4.500 1.800 4.500 4.800 0 3.700-2.500 7.200-9.500 12.700z',
  'M12 2l7.500 10L12 22 4.500 12z',
  'M12 2.500a4.600 4.600 0 0 1 3.900 7 4.600 4.600 0 1 1-2.600 8l1.400 4H9.300l1.400-4a4.600 4.600 0 1 1-2.600-8 4.600 4.600 0 0 1 3.900-7z',
  'M12 2.500c3 4.500 9 6.500 9 11.300a4.300 4.300 0 0 1-7.600 2.700l1.400 5H9.200l1.400-5A4.300 4.300 0 0 1 3 13.800c0-4.800 6-6.800 9-11.300z',
];
const Suit = ({ s, className }: { s: number; className?: string }) => (
  <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden>
    <path d={PATHS[s]} />
  </svg>
);
function Face({ c }: { c: number }) {
  const r = rank(c);
  return (
    <span
      className="absolute inset-0 overflow-hidden rounded-[8%/6%] border border-[#b9bdb8] bg-[#fdfcf8]"
      style={{ color: red(c) ? '#c5382b' : '#22282c' }}
    >
      <span className="absolute top-[4%] left-[7%] flex items-center gap-[0.12em] text-[calc(var(--cw)*0.27)] leading-none font-bold tracking-tighter">
        {RANKS[r]}
        <Suit s={suit(c)} className="size-[0.72em]" />
      </span>
      {r > 9 ? (
        <span
          className="absolute inset-x-[22%] top-[32%] bottom-[8%] grid place-items-center rounded-[8%] text-[#fdfcf8]"
          style={{ background: red(c) ? '#c5382b' : '#2f4a58' }}
        >
          <svg viewBox="0 0 24 24" className="w-[78%]" fill="currentColor" aria-hidden>
            {r === 12 ? (
              <path d="M4 18L3 7l5 4 4-7 4 7 5-4-1 11zM4 20h16v2H4z" />
            ) : r === 11 ? (
              <path d="M12 3a2 2 0 1 1 0 4 2 2 0 0 1 0-4zM3 9l5 4 4-5 4 5 5-4-3 9H6zM6 20h12v2H6z" />
            ) : (
              <path d="M6 20V9l6-6 6 6v11h-4v-6h-4v6z" />
            )}
          </svg>
        </span>
      ) : (
        <Suit s={suit(c)} className="absolute right-[12%] bottom-[8%] w-[56%]" />
      )}
    </span>
  );
}
interface Saved {
  s: State;
  time: number;
}
export default function Solitaire() {
  const win = useWindow();
  const [g, setG] = useAppData<Saved>('solitaire.game', {
    s: deal(1, Math.floor(Math.random() * 2 ** 31)),
    time: 0,
  });
  const [past, setPast] = useState<State[]>([]);
  const [wins, setWins] = useAppData<Record<string, number>>('solitaire.wins', {});
  const [tip, setTip] = useState<number | null>(null);
  const [drag, setDrag] = useState<{ cards: number[]; from: Place; dx: number; dy: number } | null>(null);
  const start = useRef<{ x: number; y: number; from: Place; card: number; moved: boolean } | null>(null);
  const table = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({ w: 700, h: 500 });
  const { s } = g;
  const over = won(s);
  useEffect(() => {
    const o = new ResizeObserver(([e]) => setBox({ w: e.contentRect.width, h: e.contentRect.height }));
    o.observe(table.current!);
    return () => o.disconnect();
  }, []);
  useEffect(() => {
    if (!win.active || over || !s.moves) return;
    const h = setInterval(() => setG((x) => ({ ...x, time: x.time + 1 })), 1000);
    return () => clearInterval(h);
  }, [win.active, over, !s.moves, setG]);
  const apply = (n: State | null) => {
    if (!n) return false;
    setPast((p) => [...p.slice(-300), s]);
    setG((x) => ({ ...x, s: n }));
    setTip(null);
    play('tap');
    if (won(n)) {
      play('win');
      submitScore(`Solitaire (draw ${n.draw})`, Math.max(1, g.time), true);
      setWins((w) => ({ ...w, [n.draw]: (w[n.draw] ?? 0) + 1 }));
    }
    return true;
  };
  const reset = (draw = s.draw) => {
    setG({ s: deal(draw, Math.floor(Math.random() * 2 ** 31)), time: 0 });
    setPast([]);
    setTip(null);
  };
  const send = (from: Place, card: number) => {
    const to = target(s, from, card);
    if (to) apply(move(s, from, card, to));
  };
  useEffect(() => {
    if (!solved(s)) return;
    const h = setTimeout(() => apply(autoStep(s)), 90);
    return () => clearTimeout(h);
  });
  // Card size from the window: 7 columns, and room for the longest one.
  const gap = Math.max(4, box.w * 0.014);
  const cw = Math.min((box.w - gap * 6) / 7, box.h * 0.17, 130);
  const ch = cw * 1.4;
  const left = (box.w - cw * 7 - gap * 6) / 2;
  const x = (i: number) => left + i * (cw + gap);
  const top = ch + gap * 2.5;
  const room = box.h - top - ch;
  const fan = (i: number) => {
    const t = s.tab[i];
    const d = Math.min(ch * 0.13, room / Math.max(1, t.down.length + (t.up.length - 1) * 2.3));
    return { d, u: Math.min(ch * 0.29, d * 2.3) };
  };
  const cards: { c: number; up: boolean; x: number; y: number; z: number; from: Place }[] = [];
  s.stock.slice(-3).forEach((c, i) => cards.push({ c, up: false, x: x(0) + i, y: i, z: i, from: 'waste' }));
  const shown = s.draw === 3 ? 3 : 1;
  s.waste.slice(-shown - 1).forEach((c, i, l) => {
    const k = Math.max(0, i - (l.length - shown));
    cards.push({ c, up: true, x: x(1) + k * cw * 0.27, y: 0, z: 10 + i, from: 'waste' });
  });
  s.found.forEach((f, i) =>
    f.slice(-2).forEach((c, k) => cards.push({ c, up: true, x: x(3 + i), y: 0, z: 20 + k, from: `f${i}` })),
  );
  s.tab.forEach((t, i) => {
    const { d, u } = fan(i);
    t.down.forEach((c, k) => cards.push({ c, up: false, x: x(i), y: top + k * d, z: k, from: `t${i}` }));
    t.up.forEach((c, k) =>
      cards.push({ c, up: true, x: x(i), y: top + t.down.length * d + k * u, z: 20 + k, from: `t${i}` }),
    );
  });
  // Keep the DOM order stable so cards glide instead of being rebuilt.
  cards.sort((a, b) => a.c - b.c);
  const drop = (px: number, py: number): Place | null => {
    const r = table.current!.getBoundingClientRect();
    const i = Math.round((px - r.left - left - cw / 2) / (cw + gap));
    if (i < 0 || i > 6) return null;
    return py - r.top < top - gap ? (i > 2 ? `f${i - 3}` : null) : `t${i}`;
  };
  const slot = 'absolute rounded-[8%/6%] border-2 border-white/30';
  return (
    <Game
      stats={[
        ['Moves', s.moves],
        ['Time', clockText(g.time)],
        ['Wins', wins[s.draw] ?? 0],
      ]}
      tools={
        <>
          <Button
            aria-label="Hint"
            icon={<Lightbulb size={16} />}
            onClick={() => {
              const h = hint(s);
              if (h) setTip(h.card);
              else
                toast(
                  s.stock.length || s.waste.length
                    ? 'Try the next card from the pile'
                    : 'No useful move left',
                );
            }}
          />
          <Button
            aria-label="Undo"
            icon={<Undo2 size={16} />}
            disabled={!past.length || over}
            onClick={() => (
              setG((q) => ({ ...q, s: { ...past.at(-1)!, moves: s.moves + 1 } })),
              setPast(past.slice(0, -1))
            )}
          />
        </>
      }
      level={s.draw === 1 ? 'Draw 1' : 'Draw 3'}
      levels={['Draw 1', 'Draw 3'] as const}
      onLevel={(l) => reset(l === 'Draw 1' ? 1 : 3)}
      onNew={() => reset()}
      message={over ? { title: 'You win!', body: `${s.moves} moves in ${clockText(g.time)}.` } : null}
    >
      <div className="size-full overflow-hidden rounded-[var(--radius)] bg-[#2f6b52] p-3">
        <div
          ref={table}
          className="relative size-full touch-none select-none"
          style={{ ['--cw' as string]: `${cw}px` }}
        >
          <button
            type="button"
            aria-label={s.stock.length ? `Pile, ${s.stock.length} cards` : 'Turn the pile over'}
            className={cx(slot, 'z-30 grid place-items-center text-white/60')}
            style={{ left: x(0), width: cw, height: ch }}
            onClick={() => apply(turnStock(s))}
          >
            {!s.stock.length && s.waste.length > 0 && <Undo2 size={cw * 0.4} />}
          </button>
          {[0, 1, 2, 3].map((i) => (
            <div
              key={i}
              className={cx(slot, 'grid place-items-center text-2xl font-bold text-white/30')}
              style={{ left: x(3 + i), width: cw, height: ch }}
            >
              A
            </div>
          ))}
          {[0, 1, 2, 3, 4, 5, 6].map((i) => (
            <div key={i} className={slot} style={{ left: x(i), top, width: cw, height: ch }} />
          ))}
          {cards.map((k) => {
            const lift = drag?.cards.includes(k.c);
            const style = {
              width: cw,
              height: ch,
              transform: `translate(${k.x + (lift ? drag!.dx : 0)}px, ${k.y + (lift ? drag!.dy : 0)}px)`,
              zIndex: lift ? 100 + k.z : k.z,
              transition: lift ? 'none' : 'transform .16s ease-out',
            };
            if (!k.up)
              return (
                <span
                  key={k.c}
                  className="absolute rounded-[8%/6%] border-[0.18em] border-[#f4ead7] bg-[repeating-linear-gradient(45deg,#2f5f87_0_9%,#28527a_9%_18%)]"
                  style={style}
                />
              );
            return (
              <button
                key={k.c}
                type="button"
                aria-label={`${tr(NAMES[rank(k.c)])} of ${tr(SUITS[suit(k.c)])}`}
                className={cx('absolute rounded-[8%/6%]', tip === k.c && 'outline-4 outline-[#f2b33d]')}
                style={style}
                onClick={(e) => !e.detail && send(k.from, k.c)}
                onPointerDown={(e) => {
                  if (e.button) return;
                  e.currentTarget.setPointerCapture(e.pointerId);
                  start.current = { x: e.clientX, y: e.clientY, from: k.from, card: k.c, moved: false };
                }}
                onPointerMove={(e) => {
                  const d = start.current;
                  if (!d) return;
                  const [dx, dy] = [e.clientX - d.x, e.clientY - d.y];
                  if (!d.moved && Math.hypot(dx, dy) < 6) return;
                  d.moved = true;
                  setDrag({ cards: lifted(s, d.from, d.card), from: d.from, dx, dy });
                }}
                onPointerUp={(e) => {
                  const d = start.current;
                  start.current = null;
                  setDrag(null);
                  if (!d) return;
                  if (!d.moved) return send(d.from, d.card);
                  // Aim with the middle of the card, not with the pointer.
                  const r = e.currentTarget.getBoundingClientRect();
                  const to = drop(r.left + r.width / 2, r.top + Math.min(r.height / 2, ch * 0.35));
                  if (to) apply(move(s, d.from, d.card, to));
                }}
                onPointerCancel={() => ((start.current = null), setDrag(null))}
              >
                <Face c={k.c} />
              </button>
            );
          })}
        </div>
      </div>
    </Game>
  );
}
