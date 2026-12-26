import { Dices } from 'lucide-react';
import { useRef, useState } from 'react';
import { clamp, cx, play, prefersReducedMotion, useAppData } from '@/os/sdk';
import { Button, Segmented, Toolbar } from '@/ui';

const COLORS = ['#e8613c', '#f2b33d', '#4c9a6a', '#4f9fc4', '#7c5c9c', '#d98a8f', '#0f6b6f', '#c79a5b'];
const IDEAS: Record<string, string> = {
  'Dinner tonight': 'Pizza\nCouscous\nSoup\nSushi\nPancakes\nLeftovers',
  'Who begins': 'Me\nYou',
  'Free evening': 'Film\nBoard game\nWalk\nBook\nCall a friend\nEarly night',
};
/** Unbiased whole number below n. */
export function pickIndex(n: number): number {
  const max = Math.floor(2 ** 32 / n) * n;
  const b = new Uint32Array(1);
  do crypto.getRandomValues(b);
  while (b[0] >= max);
  return b[0] % n;
}
const slice = (i: number, n: number) => {
  if (n === 1) return 'M0 -100 A100 100 0 1 1 -0.01 -100 Z';
  const p = (k: number) =>
    [Math.sin((k / n) * 2 * Math.PI) * 100, -Math.cos((k / n) * 2 * Math.PI) * 100]
      .map((x) => x.toFixed(3))
      .join(' ');
  return `M0 0 L${p(i)} A100 100 0 ${n < 2 ? 1 : 0} 1 ${p(i + 1)} Z`;
};
/** Neighbours never share a colour, not even the last and the first. */
const color = (i: number, n: number) =>
  COLORS[i === n - 1 && i % COLORS.length === 0 && i ? 1 : i % COLORS.length];

function Wheel() {
  const [text, setText] = useAppData('wheel.text', IDEAS['Dinner tonight']);
  const [drop, setDrop] = useAppData('wheel.drop', false);
  const [turn, setTurn] = useState(0);
  const [busy, setBusy] = useState(false);
  const [won, setWon] = useState<string | null>(null);
  const goal = useRef('');
  const items = text
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 40);
  const n = items.length;
  const finish = () => {
    if (!busy) return;
    setBusy(false);
    setWon(goal.current);
    play('win');
  };
  const spin = () => {
    if (busy || n < 2) return;
    let list = items;
    if (drop && won) {
      const i = items.indexOf(won);
      if (i >= 0) {
        list = items.filter((_, k) => k !== i);
        setText(list.join('\n'));
      }
    }
    if (list.length < 2) return;
    const i = pickIndex(list.length);
    goal.current = list[i];
    setWon(null);
    // Land inside the slice, away from its edges.
    const at = ((i + 0.15 + (pickIndex(1000) / 1000) * 0.7) / list.length) * 360;
    const base = Math.ceil(turn / 360) * 360;
    if (prefersReducedMotion()) {
      setTurn(base + 360 - at);
      setWon(list[i]);
      return;
    }
    setBusy(true);
    setTurn(base + 360 * 5 + 360 - at);
  };
  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto @2xl:flex-row">
      <div
        className="grid min-h-80 flex-1 grid-rows-[1fr_auto] place-items-center gap-3 p-5"
        style={{ containerType: 'inline-size' }}
      >
        <div className="relative aspect-square w-[min(100%,24rem)]">
          <svg viewBox="-106 -112 212 218" className="size-full" aria-hidden>
            <g
              style={{
                transform: `rotate(${turn}deg)`,
                transition: busy ? 'transform 4.5s cubic-bezier(.12,.75,.12,1)' : 'none',
              }}
              onTransitionEnd={finish}
            >
              {items.map((t, i) => {
                const mid = ((i + 0.5) / n) * 360 - 90;
                return (
                  <g key={i}>
                    <path
                      d={slice(i, n)}
                      fill={color(i, n)}
                      stroke="#fbf6ea"
                      strokeWidth={n > 24 ? 0.6 : 1.5}
                    />
                    <text
                      transform={`rotate(${mid}) translate(92 0)`}
                      textAnchor="end"
                      dominantBaseline="central"
                      fontSize={clamp(150 / n, 4.5, 11)}
                      fontWeight="650"
                      fill={['#f2b33d', '#d98a8f', '#c79a5b'].includes(color(i, n)) ? '#1c2f36' : '#fff'}
                    >
                      {t.length > 14 ? `${t.slice(0, 13)}…` : t}
                    </text>
                  </g>
                );
              })}
              {!n && <circle r="100" fill="var(--color-sunken)" />}
            </g>
            <circle r="15" fill="#fbf6ea" />
            <path
              d="M-8 -111 H8 L0 -92 Z"
              fill="var(--color-fg)"
              stroke="var(--color-surface)"
              strokeWidth="2"
            />
          </svg>
          <button
            onClick={spin}
            disabled={n < 2}
            aria-label={busy ? 'Spinning' : 'Spin the wheel'}
            className="absolute inset-0 rounded-full"
          />
        </div>
        <p role="status" className="min-h-10 text-center text-3xl font-bold wrap-anywhere">
          {won ?? (n < 2 ? 'Write two choices or more' : '')}
        </p>
        <Button tone="primary" className="min-h-11! px-8" disabled={busy || n < 2} onClick={spin}>
          {won ? 'Spin again' : 'Spin'}
        </Button>
      </div>
      <div className="grid flex-none grid-cols-1 content-start gap-3 border-line bg-sunken p-4 @max-2xl:border-t @2xl:w-64 @2xl:border-l">
        <label className="grid gap-1 text-sm">
          <span className="text-muted">Choices, one per line</span>
          <textarea
            className="field"
            rows={9}
            disabled={busy}
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              setWon(null);
            }}
          />
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            className="size-4 accent-(--color-accent)"
            checked={drop}
            onChange={(e) => setDrop(e.target.checked)}
          />
          Take the winner off next time
        </label>
        <div className="flex flex-wrap gap-1.5">
          {Object.entries(IDEAS).map(([k, v]) => (
            <Button key={k} disabled={busy} onClick={() => (setText(v), setWon(null))}>
              {k}
            </Button>
          ))}
        </div>
      </div>
    </div>
  );
}
const PIPS: Record<number, [number, number][]> = {
  1: [[50, 50]],
  2: [
    [28, 28],
    [72, 72],
  ],
  3: [
    [26, 26],
    [50, 50],
    [74, 74],
  ],
  4: [
    [28, 28],
    [72, 28],
    [28, 72],
    [72, 72],
  ],
  5: [
    [26, 26],
    [74, 26],
    [50, 50],
    [26, 74],
    [74, 74],
  ],
  6: [
    [28, 24],
    [72, 24],
    [28, 50],
    [72, 50],
    [28, 76],
    [72, 76],
  ],
};
function Chance({ coin }: { coin: boolean }) {
  const [count, setCount] = useState(2);
  const [dice, setDice] = useState([6, 6]);
  const [face, setFace] = useState<'Heads' | 'Tails'>('Heads');
  const [round, setRound] = useState(0);
  const go = () => {
    play('tap');
    if (coin) setFace(pickIndex(2) ? 'Heads' : 'Tails');
    else setDice(Array.from({ length: count }, () => pickIndex(6) + 1));
    setRound(round + 1);
  };
  return (
    <div className="grid min-h-0 flex-1 place-content-center justify-items-center gap-6 overflow-y-auto p-6">
      <div key={round} className={cx('flex flex-wrap justify-center gap-4', round > 0 && 'anim-pop')}>
        {coin ? (
          <svg viewBox="0 0 100 100" className="size-44" aria-hidden>
            <circle cx="50" cy="50" r="49" fill="#c99a3c" />
            <circle cx="50" cy="50" r="42" fill="#e9bf5e" />
            {face === 'Heads' ? (
              <path
                d="M50 24 a13 13 0 0 1 9 22 c10 4 15 12 16 24 H25 c1-12 6-20 16-24 A13 13 0 0 1 50 24 Z"
                fill="#a87a24"
              />
            ) : (
              <path
                d="M50 24 L57 42 L76 43 L61 55 L66 74 L50 63 L34 74 L39 55 L24 43 L43 42 Z"
                fill="#a87a24"
              />
            )}
          </svg>
        ) : (
          dice.map((d, i) => (
            <svg key={i} viewBox="0 0 100 100" className="size-24" aria-hidden>
              <rect
                x="2"
                y="2"
                width="96"
                height="96"
                rx="18"
                fill="#fbf6ea"
                stroke="#1c2f36"
                strokeWidth="3"
              />
              {PIPS[d].map(([x, y], k) => (
                <circle key={k} cx={x} cy={y} r="9" fill="#1c2f36" />
              ))}
            </svg>
          ))
        )}
      </div>
      <p role="status" className="text-3xl font-bold tabular-nums">
        {coin ? face : dice.reduce((a, b) => a + b, 0)}
      </p>
      <div className="flex items-center gap-3">
        <Button tone="primary" className="min-h-11! px-6" icon={<Dices size={17} />} onClick={go}>
          {coin ? 'Toss' : 'Roll'}
        </Button>
        {!coin && (
          <Segmented
            label="Number of dice"
            value={count}
            options={[1, 2, 3, 4, 5]}
            onChange={(c) => {
              setCount(c);
              setDice(Array(c).fill(6));
            }}
          />
        )}
      </div>
    </div>
  );
}
export default function DecisionWheel() {
  const [tab, setTab] = useState<'wheel' | 'coin' | 'dice'>('wheel');
  return (
    <div className="flex h-full flex-col">
      <Toolbar>
        <Segmented
          label="Decide with"
          value={tab}
          onChange={setTab}
          options={[
            { value: 'wheel', label: 'Wheel' },
            { value: 'coin', label: 'Coin' },
            { value: 'dice', label: 'Dice' },
          ]}
        />
      </Toolbar>
      {tab === 'wheel' ? <Wheel /> : <Chance coin={tab === 'coin'} key={tab} />}
    </div>
  );
}
