// i18n: values
import { tr } from '@/i18n';
import { Coins, Droplets, Plus, Shovel } from 'lucide-react';
import { useEffect, useState } from 'react';
import { unlock } from '@/os/achievements';
import { cx, openMenu, play, toast, useAppData } from '@/os/sdk';
import { Button, Spacer, Toolbar } from '@/ui';
import { bare, growTo, pick, plant, PLANTS, plotPrice, start, water, type Garden, type Kind } from './logic';

const ring = (n: number, r: number, el: (a: number, x: number, y: number) => React.ReactNode, y0 = 0) =>
  Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2;
    return el((a * 180) / Math.PI, 50 + Math.cos(a) * r, y0 + Math.sin(a) * r);
  });
export function Plant({ k, grown }: { k: Kind; grown: number }) {
  if (grown < 0.12)
    return (
      <g fill="#7aa857">
        <path d="M50 84c-1-6-6-9-11-8 1 5 6 8 11 8zM50 84c1-6 6-9 11-8-1 5-6 8-11 8z" />
      </g>
    );
  const s = 0.35 + grown * 0.65;
  const bloom = Math.max(0, (grown - 0.65) / 0.35);
  const top = 84 - 52 * s;
  const P = k.petals;
  const flower = {
    daisy: () => (
      <>
        {ring(11, 11, (a, x, y) => (
          <ellipse
            key={a}
            cx={x}
            cy={y}
            rx="7"
            ry="3.600"
            fill={P}
            stroke="#d8d2bd"
            strokeWidth=".6"
            transform={`rotate(${a} ${x} ${y})`}
          />
        ))}
        <circle cx="50" cy="0" r="6.500" fill={k.heart} />
      </>
    ),
    sunflower: () => (
      <>
        {ring(16, 15, (a, x, y) => (
          <ellipse
            key={a}
            cx={x}
            cy={y}
            rx="8"
            ry="3.800"
            fill={P}
            stroke="#d08f1a"
            strokeWidth=".6"
            transform={`rotate(${a} ${x} ${y})`}
          />
        ))}
        <circle cx="50" cy="0" r="11" fill={k.heart} />
        <circle cx="50" cy="0" r="6" fill="#8a5c36" />
      </>
    ),
    tulip: () => (
      <path
        d="M36-8c0 16 6 22 14 22s14-6 14-22l-8 7-6-11-6 11z"
        fill={P}
        stroke={k.heart}
        strokeWidth="1.500"
        strokeLinejoin="round"
      />
    ),
    rose: () => (
      <>
        <circle cx="50" cy="0" r="14" fill={P} />
        <path
          d="M50-9c8 0 11 8 6 13s-15 3-14-4 9-7 10-2-4 4-5 2"
          fill="none"
          stroke={k.heart}
          strokeWidth="2.600"
          strokeLinecap="round"
        />
      </>
    ),
    bell: () => (
      <>
        {[
          [36, 6],
          [50, -4],
          [64, 8],
        ].map(([x, y]) => (
          <path
            key={x}
            d={`M${x - 6} ${y + 10}c1-4 1-12 6-14 5 2 5 10 6 14l-3-2-3 3-3-3z`}
            fill={P}
            stroke={k.heart}
            strokeWidth="1"
          />
        ))}
      </>
    ),
    lotus: () => (
      <>
        {[-52, 52, -28, 28, 0].map((a) => (
          <path
            key={a}
            d="M50 12c-9-8-8-20 0-28 8 8 9 20 0 28z"
            fill={P}
            stroke={k.heart}
            strokeWidth="1.300"
            transform={`rotate(${a} 50 12)`}
          />
        ))}
        <circle cx="50" cy="8" r="3" fill="#f2cf5b" />
      </>
    ),
    tomato: () => (
      <>
        {[
          [38, 12],
          [61, 17],
          [50, -1],
        ].map(([x, y]) => (
          <g key={x}>
            <circle cx={x} cy={y} r="8" fill={P} />
            <path d={`M${x - 4} ${y - 7}l4 3 4-3-2 4h-4z`} fill={k.heart} />
          </g>
        ))}
      </>
    ),
    cactus: () =>
      ring(7, 5, (a, x, y) => (
        <ellipse key={a} cx={x} cy={y} rx="5" ry="2.800" fill={P} transform={`rotate(${a} ${x} ${y})`} />
      )),
  }[k.shape];
  return (
    <>
      {k.shape === 'cactus' ? (
        <g fill={k.heart}>
          <rect x={50 - 11 * s} y={top} width={22 * s} height={84 - top} rx={11 * s} />
          {grown > 0.4 && (
            <path
              d={`M${50 - 9 * s} 66h-9c-3 0-4-2-4-5v-7`}
              fill="none"
              stroke={k.heart}
              strokeWidth={8 * s}
              strokeLinecap="round"
            />
          )}
          {grown > 0.55 && (
            <path
              d={`M${50 + 9 * s} 58h8c3 0 4-2 4-5v-6`}
              fill="none"
              stroke={k.heart}
              strokeWidth={8 * s}
              strokeLinecap="round"
            />
          )}
        </g>
      ) : (
        <g>
          <path
            d={`M50 86Q${50 + 4 * s} ${(86 + top) / 2} 50 ${top}`}
            fill="none"
            stroke="#5d8f47"
            strokeWidth="3.200"
            strokeLinecap="round"
          />
          <path
            d={`M50 78c-6-10-14-11-19-8 3 8 11 11 19 8zM50 ${70 - 6 * s}c6-9 13-10 18-7-3 7-10 10-18 7z`}
            fill="#6fa352"
          />
        </g>
      )}
      {bloom > 0 ? (
        <g transform={`translate(${50 - 50 * bloom} ${top}) scale(${bloom})`}>{flower()}</g>
      ) : (
        k.shape !== 'cactus' && <ellipse cx="50" cy={top} rx="4" ry="5.500" fill="#7aa857" />
      )}
    </>
  );
}
const left = (m: number) =>
  m < 1
    ? 'under a minute'
    : m < 60
      ? `${Math.ceil(m)} min`
      : tr('{0} h').replace('{0}', String(Math.ceil(m / 60)));
export default function GardenApp() {
  const [g, setG] = useAppData<Garden>('garden.state', start(Date.now()));
  const [seed, setSeed] = useAppData('garden.seed', 'daisy');
  const [tool, setTool] = useState<'hand' | 'dig'>('hand');
  useEffect(() => {
    const tick = () => setG((x) => growTo(x, Date.now()));
    tick();
    const h = setInterval(tick, 1000);
    return () => clearInterval(h);
  }, [setG]);
  const now = Date.now();
  const price = plotPrice(g.plots.length);
  const tap = (i: number) => {
    const p = g.plots[i];
    const s = growTo(g, now);
    if (tool === 'dig') {
      if (p.kind)
        (setG({ ...s, plots: s.plots.map((x, k) => (k === i ? { ...bare(), wetUntil: x.wetUntil } : x)) }),
          play('trash'));
      return setTool('hand');
    }
    if (!p.kind) {
      if (g.coins < PLANTS[seed].cost) return toast('Not enough coins for this seed');
      setG(plant(s, i, seed));
      play('tap');
    } else if (p.grown >= 1) {
      setG(pick(s, i));
      play('notify');
      unlock('gardener');
    } else {
      setG(water(s, i, now));
      play('open');
    }
  };
  const dry = g.plots.filter((p) => p.kind && p.grown < 1 && p.wetUntil < now).length;
  return (
    <div className="flex h-full flex-col">
      <Toolbar>
        <span
          className="flex items-center gap-1.5 px-1 font-bold tabular-nums"
          aria-label={`${g.coins} coins`}
        >
          <Coins size={17} /> {g.coins}
        </span>
        <Button
          icon={<Droplets size={16} />}
          disabled={!g.plots.some((p) => p.kind && p.grown < 1)}
          onClick={() => (
            setG((x) => g.plots.reduce((y, _, i) => water(y, i, now), growTo(x, now))),
            play('open')
          )}
        >
          Water all{dry ? ` (${dry} dry)` : ''}
        </Button>
        <Button
          aria-label="Dig up a plant"
          pressed={tool === 'dig'}
          icon={<Shovel size={16} />}
          onClick={() => setTool(tool === 'dig' ? 'hand' : 'dig')}
        />
        <Spacer />
        {price !== null && (
          <Button
            icon={<Plus size={16} />}
            disabled={g.coins < price}
            onClick={() => setG({ ...g, coins: g.coins - price, plots: [...g.plots, bare()] })}
          >
            New bed, {price}
          </Button>
        )}
      </Toolbar>
      <div className="min-h-0 flex-1 overflow-y-auto bg-[#a9cf8b] p-4" tabIndex={-1}>
        <div className="mx-auto grid max-w-3xl grid-cols-[repeat(auto-fill,minmax(7.500rem,1fr))] gap-3">
          {g.plots.map((p, i) => {
            const k = p.kind ? PLANTS[p.kind] : null;
            const wet = p.wetUntil > now;
            const ready = k && p.grown >= 1;
            const next = !k
              ? `Plant ${PLANTS[seed].name.toLowerCase()}`
              : ready
                ? `Pick for ${k.sell}`
                : wet
                  ? `${left((1 - p.grown) * k.grow)} left`
                  : 'Needs water';
            const info = !k
              ? 'Empty bed'
              : ready
                ? `${k.name}, ready`
                : wet
                  ? `${k.name}, ${Math.round(p.grown * 100)}%`
                  : `${k.name}, ${Math.round(p.grown * 100)}%, dry`;
            return (
              <button
                key={i}
                type="button"
                aria-label={`Bed ${i + 1}, ${info}. ${next}`}
                className={cx(
                  'group relative grid rounded-2xl bg-[#bcdca0] text-[#26351f] hover:bg-[#c8e4ae]',
                  ready && 'outline-3 outline-[#f2b33d]',
                )}
                onClick={() => tap(i)}
                onContextMenu={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  openMenu(
                    e.clientX,
                    e.clientY,
                    Object.entries(PLANTS).map(([id, q]) => ({
                      label: `Plant ${q.name.toLowerCase()} (${q.cost})`,
                      disabled: !!k || g.coins < q.cost,
                      onClick: () => setG((x) => plant(growTo(x, Date.now()), i, id)),
                    })),
                  );
                }}
              >
                <svg viewBox="0 0 100 100" className="w-full" aria-hidden>
                  <ellipse cx="50" cy="88" rx="36" ry="9" fill={wet ? '#6b4a33' : '#a57c56'} />
                  <ellipse cx="50" cy="86" rx="30" ry="6" fill={wet ? '#5b3d29' : '#b88d64'} />
                  {k && <Plant k={k} grown={p.grown} />}
                </svg>
                <span className="px-2 pb-2 text-xs font-medium">{next}</span>
              </button>
            );
          })}
        </div>
      </div>
      <div
        role="radiogroup"
        aria-label="Seeds"
        className="flex flex-none gap-2 overflow-x-auto border-t border-line bg-sunken p-2"
      >
        {Object.entries(PLANTS).map(([id, k]) => (
          <button
            key={id}
            type="button"
            role="radio"
            aria-checked={seed === id}
            className={cx(
              'grid w-24 shrink-0 justify-items-center rounded-ui border-2 px-1 pb-1.5 text-xs',
              seed === id ? 'border-accent bg-surface' : 'border-transparent',
            )}
            onClick={() => setSeed(id)}
          >
            <svg viewBox="0 6 100 84" className="h-12" aria-hidden>
              <Plant k={k} grown={1} />
            </svg>
            <span className="font-semibold">{k.name}</span>
            <span className="text-muted">
              {k.cost} coins, {left(k.grow)}
            </span>
            {g.picked[id] ? <span className="text-muted">{g.picked[id]} picked</span> : null}
          </button>
        ))}
      </div>
    </div>
  );
}
