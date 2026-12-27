// i18n: values
import { Heart, Plus } from 'lucide-react';
import { useState } from 'react';
import { submitScore } from '@/os/achievements';
import { cx, play, shuffle, useAppData } from '@/os/sdk';
import { Button, Segmented, Toolbar } from '@/ui';
import { EVENTS, label, TAGS, type Moment, type Tag } from './events';

interface Game {
  deck: Moment[];
  placed: Moment[];
  lives: number;
  score: number;
  last: { m: Moment; ok: boolean } | null;
}
const NAMES: Record<Tag, string> = {
  science: 'Science',
  culture: 'Culture',
  people: 'People',
  space: 'Space',
};
const newGame = (): Game => {
  const d = shuffle(EVENTS);
  return { deck: d.slice(1), placed: [d[0]], lives: 3, score: 0, last: null };
};
export default function Timeline() {
  const [mode, setMode] = useState<'read' | 'play'>('read');
  const [tags, setTags] = useState<Tag[]>([]);
  const [g, setG] = useState<Game>(newGame);
  const best = useAppData<Record<string, number>>('scores', {})[0].timeline;
  const list = EVENTS.filter((m) => !tags.length || tags.includes(m.tag));
  const card = g.lives > 0 ? g.deck[0] : undefined;
  const put = (i: number) => {
    if (!card) return;
    const before = g.placed[i - 1];
    const after = g.placed[i];
    const ok = (!before || before.year <= card.year) && (!after || card.year <= after.year);
    play(ok ? 'tap' : 'error');
    const score = g.score + (ok ? 1 : 0);
    const lives = g.lives - (ok ? 0 : 1);
    // A wrong card still goes to its real place, so the line stays true.
    setG({
      deck: g.deck.slice(1),
      placed: [...g.placed, card].sort((a, b) => a.year - b.year),
      lives,
      score,
      last: { m: card, ok },
    });
    if (!lives || g.deck.length === 1) submitScore('timeline', score);
  };
  return (
    <div className="flex h-full flex-col">
      <Toolbar>
        <Segmented
          label="Mode"
          value={mode}
          onChange={setMode}
          options={[
            { value: 'read', label: 'Read' },
            { value: 'play', label: 'Put in order' },
          ]}
        />
        <span className="flex-1" />
        {mode === 'read' ? (
          (Object.keys(TAGS) as Tag[]).map((t) => (
            <Button
              key={t}
              tone="ghost"
              pressed={tags.includes(t)}
              icon={<span className="size-3 rounded-full" style={{ background: TAGS[t] }} />}
              onClick={() => setTags(tags.includes(t) ? tags.filter((x) => x !== t) : [...tags, t])}
            >
              {NAMES[t]}
            </Button>
          ))
        ) : (
          <Button onClick={() => setG(newGame())}>New game</Button>
        )}
      </Toolbar>
      {mode === 'read' ? (
        <ol tabIndex={0} aria-label="Events" className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
          {list.map((m) => (
            <li
              key={m.what}
              className="relative grid grid-cols-[6.5rem_1fr] gap-6 pb-5 @xl:grid-cols-[9rem_1fr]"
            >
              <span className="pt-0.5 text-end text-sm font-semibold text-muted tabular-nums">
                {label(m)}
              </span>
              <span
                aria-hidden
                className="absolute top-0 bottom-0 start-[7.25rem] w-px bg-line @xl:start-[9.75rem]"
              />
              <span
                aria-hidden
                className="absolute top-1.5 start-[6.9rem] size-3 rounded-full @xl:start-[9.4rem]"
                style={{ background: TAGS[m.tag] }}
              />
              <span className="ps-2">
                <b className="block text-lg leading-snug">{m.what}</b>
                <span className="text-muted">{m.more}</span>
              </span>
            </li>
          ))}
        </ol>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col">
          <div
            className="grid flex-none justify-items-center gap-2 border-b border-line bg-sunken p-4 text-center"
            aria-live="polite"
          >
            <p className="flex items-center gap-4 text-sm text-muted tabular-nums">
              <span>{g.score} placed</span>
              <span className="flex gap-1" role="img" aria-label={`${g.lives} mistakes left`}>
                {[0, 1, 2].map((i) => (
                  <Heart key={i} size={15} className={i < g.lives ? 'fill-current text-danger' : ''} />
                ))}
              </span>
              {best !== undefined && <span>Best {best}</span>}
            </p>
            {card ? (
              <>
                <p className="text-xl font-bold text-balance">{card.what}</p>
                <p className="text-sm text-muted">
                  {g.last
                    ? `${g.last.ok ? 'Right' : 'No'}, that was ${label(g.last.m)}. Where does this one go?`
                    : 'Choose its place in the line below.'}
                </p>
              </>
            ) : (
              <>
                <p className="text-2xl font-bold">
                  {g.score} {g.score === 1 ? 'event' : 'events'} in order
                </p>
                <Button tone="primary" onClick={() => setG(newGame())}>
                  Play again
                </Button>
              </>
            )}
          </div>
          <ol className="mx-auto w-full max-w-xl flex-1 overflow-y-auto p-4">
            {Array.from({ length: g.placed.length + 1 }, (_, i) => (
              <li key={i}>
                {card && (
                  <button
                    onClick={() => put(i)}
                    aria-label={
                      i === 0
                        ? `Before ${g.placed[0].what}`
                        : i === g.placed.length
                          ? `After ${g.placed[i - 1].what}`
                          : `Between ${g.placed[i - 1].what} and ${g.placed[i].what}`
                    }
                    className="my-1 grid h-9 w-full place-items-center rounded-ui border border-dashed border-line text-muted hover:border-accent hover:bg-tint hover:text-fg"
                  >
                    <Plus size={16} />
                  </button>
                )}
                {g.placed[i] && (
                  <div
                    className={cx(
                      'my-1 flex gap-4 rounded-ui bg-sunken p-3',
                      g.last?.m === g.placed[i] &&
                        (g.last.ok ? 'outline-2 outline-[#2c8157]' : 'outline-2 outline-danger'),
                    )}
                  >
                    <span className="w-24 shrink-0 font-bold tabular-nums">{label(g.placed[i])}</span>
                    <span>{g.placed[i].what}</span>
                  </div>
                )}
              </li>
            ))}
          </ol>
        </div>
      )}
    </div>
  );
}
