// i18n: values
import { useState } from 'react';
import { submitScore } from '@/os/achievements';
import { cx, play, shuffle } from '@/os/sdk';
import { Button, Segmented, Toolbar } from '@/ui';
import { BODY, PARTS, type Part } from './parts';

type Layer = Part['layer'];
interface Game {
  order: Part[];
  at: number;
  right: number;
  /** What was clicked, until the player moves on. */
  hit: string | null;
}
export default function Anatomy() {
  const [layer, setLayer] = useState<Layer>('organs');
  const [sel, setSel] = useState<string | null>('heart');
  const [hover, setHover] = useState<string | null>(null);
  const [game, setGame] = useState<Game | null>(null);
  const list = PARTS.filter((p) => p.layer === layer);
  const ask = game && game.at < game.order.length ? game.order[game.at] : null;
  const over = game && !ask;
  const shown = game ? (game.hit ? ask : null) : PARTS.find((p) => p.id === sel);
  const start = () => {
    setGame({ order: shuffle(list), at: 0, right: 0, hit: null });
    setHover(null);
  };
  const pick = (id: string) => {
    if (!game) return setSel(id);
    if (!ask || game.hit) return;
    const ok = id === ask.id;
    play(ok ? 'tap' : 'error');
    setGame({ ...game, hit: id, right: game.right + (ok ? 1 : 0) });
  };
  const next = () => {
    if (!game) return;
    if (game.at + 1 === game.order.length)
      submitScore(`anatomy-${layer}`, Math.round((game.right / game.order.length) * 100));
    setGame({ ...game, at: game.at + 1, hit: null });
  };
  const fill = (p: Part) => {
    if (game) {
      if (game.hit && p.id === ask?.id) return '#3f9a6b';
      if (game.hit === p.id) return '#c8443c';
      return p.color;
    }
    return p.id === sel ? '#0d6a6e' : p.color;
  };
  return (
    <div className="flex h-full flex-col">
      <Toolbar>
        <Segmented
          label="Layer"
          value={layer}
          onChange={(l: Layer) => {
            setLayer(l);
            setGame(null);
            setSel(l === 'organs' ? 'heart' : 'skull');
          }}
          options={[
            { value: 'organs', label: 'Organs' },
            { value: 'bones', label: 'Bones' },
          ]}
        />
        <span className="flex-1" />
        {game ? (
          <Button onClick={() => setGame(null)}>End quiz</Button>
        ) : (
          <Button onClick={start}>Find the {layer}</Button>
        )}
      </Toolbar>
      <div className="flex min-h-0 flex-1 flex-col @2xl:flex-row">
        <div className="relative min-h-0 flex-1 bg-surface p-3">
          <svg
            viewBox="0 0 200 440"
            className="mx-auto block h-full"
            role="group"
            aria-label={`Human body, ${layer}`}
          >
            <path
              d={BODY}
              fill="var(--color-sunken)"
              stroke="var(--color-line)"
              strokeWidth="1.5"
              strokeLinejoin="round"
            />
            {list.map((p) => (
              <g
                key={p.id}
                role="button"
                tabIndex={0}
                aria-label={game ? 'Body part' : p.name}
                aria-pressed={!game && sel === p.id}
                className="cursor-pointer outline-none focus-visible:[&_path]:stroke-accent focus-visible:[&_path]:stroke-2"
                onClick={() => pick(p.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    pick(p.id);
                  }
                }}
                onPointerEnter={() => setHover(p.id)}
                onPointerLeave={() => setHover(null)}
              >
                {p.d.map((d, i) => (
                  <path
                    key={i}
                    d={d}
                    fill={fill(p)}
                    fillRule="evenodd"
                    stroke={hover === p.id ? 'var(--color-fg)' : '#5b4a3a'}
                    strokeOpacity={hover === p.id ? 1 : 0.45}
                    strokeWidth={hover === p.id ? 1.3 : 0.7}
                    strokeLinejoin="round"
                  />
                ))}
              </g>
            ))}
          </svg>
        </div>
        <aside className="flex-none overflow-y-auto border-line bg-sunken p-4 @max-2xl:max-h-[45%] @max-2xl:border-t @2xl:w-72 @2xl:border-s">
          <div aria-live="polite">
            {ask && (
              <>
                <p className="text-sm text-muted tabular-nums">
                  {game!.at + 1} of {game!.order.length}, {game!.right} right
                </p>
                <h2 className="mt-1 text-2xl font-bold">
                  {game!.hit
                    ? game!.hit === ask.id
                      ? 'Right'
                      : 'Not quite'
                    : `Click the ${ask.name.toLowerCase()}`}
                </h2>
              </>
            )}
            {over && (
              <>
                <h2 className="text-2xl font-bold">
                  {game.right} of {game.order.length}
                </h2>
                <p className="mt-1 mb-4 text-muted">
                  {game.right === game.order.length ? 'You found every one.' : 'Try again and beat it.'}
                </p>
                <Button tone="primary" onClick={start}>
                  Play again
                </Button>
              </>
            )}
            {shown && (
              <div className={cx(game && 'mt-3')}>
                <h2 className="text-2xl font-bold">{shown.name}</h2>
                <p className="mt-2 leading-relaxed">{shown.does}</p>
                <p className="mt-2 leading-relaxed text-muted">{shown.fact}</p>
              </div>
            )}
          </div>
          {game?.hit && (
            <Button tone="primary" className="mt-4" autoFocus onClick={next}>
              {game.at + 1 === game.order.length ? 'See the result' : 'Next'}
            </Button>
          )}
          {!game && (
            <div className="mt-4 grid grid-cols-2 gap-1" role="group" aria-label={`All ${layer}`}>
              {list.map((p) => (
                <button
                  key={p.id}
                  aria-pressed={sel === p.id}
                  onClick={() => setSel(p.id)}
                  onPointerEnter={() => setHover(p.id)}
                  onPointerLeave={() => setHover(null)}
                  className={cx(
                    'rounded-ui px-2 py-1.5 text-start text-sm hover:bg-tint',
                    sel === p.id && 'bg-accent text-on-accent hover:bg-accent',
                  )}
                >
                  {p.name}
                </button>
              ))}
            </div>
          )}
          <p className="mt-4 text-xs text-muted">
            Simplified drawing, seen from the front. Not for medical use.
          </p>
        </aside>
      </div>
    </div>
  );
}
