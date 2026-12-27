// i18n: values
import { Dices, Download, Eraser, Pause, Play } from 'lucide-react';
import { useState } from 'react';
import { DRUMS, hit, render, type Drum } from '@/lib/synth';
import { useTransport } from '@/lib/transport';
import { cx, saveAs, toastError, useAppData, useKeys } from '@/os/sdk';
import { Button, Segmented, Slider, Spacer, Toolbar } from '@/ui';

type Grid = Record<string, number[]>;
interface Beat {
  /** Four patterns, A to D. 0 off, 1 normal, 2 accent. */
  patterns: Grid[];
  bpm: number;
  swing: number;
  muted: string[];
}
const parse = (s: string) => [...s].map((c) => (c === 'x' ? 1 : c === 'X' ? 2 : 0));
const grid = (o: Partial<Record<Drum, string>>): Grid =>
  Object.fromEntries(DRUMS.map((d) => [d, parse(o[d] ?? '................')]));
const KITS: Record<string, { bpm: number; swing: number; g: Grid }> = {
  Rock: {
    bpm: 112,
    swing: 0,
    g: grid({ Kick: 'X.......X.x.....', Snare: '....X.......X...', 'Closed hat': 'x.x.x.x.x.x.x.x.' }),
  },
  House: {
    bpm: 124,
    swing: 0,
    g: grid({
      Kick: 'X...X...X...X...',
      Clap: '....X.......X...',
      'Open hat': '..x...x...x...x.',
      'Closed hat': 'x..xx..xx..xx..x',
    }),
  },
  'Hip-hop': {
    bpm: 88,
    swing: 0.35,
    g: grid({ Kick: 'X..x..x...X.....', Snare: '....X.......X..x', 'Closed hat': 'xxx.xxx.xxx.xxxx' }),
  },
  Bossa: {
    bpm: 130,
    swing: 0,
    g: grid({ Kick: 'X..xX..xX..xX..x', Rim: 'x..x..x...x..x..', 'Closed hat': 'xxxxxxxxxxxxxxxx' }),
  },
  'Drum and bass': {
    bpm: 172,
    swing: 0,
    g: grid({
      Kick: 'X.........X.....',
      Snare: '....X.......X...',
      'Closed hat': 'x.x.x.x.x.x.x.xx',
      Rim: '.......x.x......',
    }),
  },
};
const COLORS = ['#e8613c', '#f2a63d', '#4f9fc4', '#4c9a6a', '#d98a8f', '#8a6bb0', '#b98a5a', '#7d8a8e'];
const KEYS = '12345678';
export default function Drums() {
  const [beat, setBeat] = useAppData<Beat>('drums.beat', {
    patterns: [KITS.Rock.g, grid({}), grid({}), grid({})],
    bpm: 112,
    swing: 0,
    muted: [],
  });
  const [at, setAt] = useState(0);
  const [song, setSong] = useAppData<'one' | 'chain'>('drums.song', 'one');
  const used = beat.patterns
    .map((_, i) => i)
    .filter((i) => Object.values(beat.patterns[i]).some((r) => r.some(Boolean)));
  const chain = song === 'chain' && used.length ? used : [at];
  const step = 60 / beat.bpm / 4;
  const late = (i: number) => (i % 2 ? beat.swing * step * 0.6 : 0);
  const {
    playing,
    step: now,
    toggle,
    output,
  } = useTransport(16 * chain.length, step, (i, t, ctx, to) => {
    const p = beat.patterns[chain[Math.floor(i / 16)] ?? at];
    for (const d of DRUMS)
      if (p[d][i % 16] && !beat.muted.includes(d))
        hit(ctx, to, d, t + late(i), p[d][i % 16] === 2 ? 1 : 0.62);
  });
  const shown = beat.patterns[at];
  const live = now >= 0 && chain[Math.floor(now / 16)] === at ? now % 16 : -1;
  const setPattern = (f: (g: Grid) => Grid) =>
    setBeat((b) => ({ ...b, patterns: b.patterns.map((p, i) => (i === at ? f(p) : p)) }));
  const tap = (d: Drum) => {
    const { ctx, to } = output();
    hit(ctx, to, d, ctx.currentTime, 0.9);
  };
  useKeys((e) => {
    const i = KEYS.indexOf(e.key);
    if (i >= 0 && !e.repeat) tap(DRUMS[i]);
    else if (e.key === ' ' && !(e.target instanceof HTMLButtonElement)) (e.preventDefault(), toggle());
  });
  const save = () =>
    render(chain.length * 16 * step * 2 + 0.6, (ctx, to) => {
      for (let k = 0; k < 2 * chain.length; k++)
        for (const d of DRUMS)
          beat.patterns[chain[k % chain.length]][d].forEach(
            (v, i) =>
              v &&
              !beat.muted.includes(d) &&
              hit(ctx, to, d, (k * 16 + i) * step + late(i) + 0.01, v === 2 ? 1 : 0.62),
          );
    }).then((b) => saveAs(b, 'Drum loop.wav', 'music'), toastError);
  const random = () =>
    setPattern(() =>
      Object.fromEntries(
        DRUMS.map((d) => [
          d,
          Array.from({ length: 16 }, (_, i) => {
            const odds =
              d === 'Kick'
                ? i % 8 === 0
                  ? 1
                  : 0.16
                : d === 'Snare'
                  ? i % 8 === 4
                    ? 1
                    : 0.07
                  : d === 'Closed hat'
                    ? i % 2
                      ? 0.25
                      : 0.85
                    : 0.07;
            return Math.random() < odds ? (i % 4 ? 1 : 2) : 0;
          }),
        ]),
      ),
    );
  return (
    <div className="flex h-full flex-col">
      <Toolbar>
        <Button tone="primary" icon={playing ? <Pause size={16} /> : <Play size={16} />} onClick={toggle}>
          {playing ? 'Stop' : 'Play'}
        </Button>
        <Segmented
          label="Pattern"
          value={at}
          onChange={setAt}
          options={[0, 1, 2, 3].map((v) => ({ value: v, label: 'ABCD'[v], title: `Pattern ${'ABCD'[v]}` }))}
        />
        <Segmented<'one' | 'chain'>
          label="Playback"
          value={song}
          onChange={setSong}
          options={[
            { value: 'one', label: 'Loop' },
            { value: 'chain', label: 'Chain' },
          ]}
        />
        <Spacer />
        <select
          aria-label="Ready-made beats"
          className="field shrink-0"
          value=""
          onChange={(e) => {
            const k = KITS[e.target.value];
            if (k) (setPattern(() => k.g), setBeat((b) => ({ ...b, bpm: k.bpm, swing: k.swing })));
          }}
        >
          <option value="">Load a beat</option>
          {Object.keys(KITS).map((k) => (
            <option key={k} value={k}>
              {k}
            </option>
          ))}
        </select>
        <Button tone="ghost" aria-label="Random beat" icon={<Dices size={16} />} onClick={random} />
        <Button
          tone="ghost"
          aria-label="Clear pattern"
          icon={<Eraser size={16} />}
          onClick={() => setPattern(() => grid({}))}
        />
        <Button
          tone="ghost"
          aria-label="Save as audio"
          disabled={!used.length}
          icon={<Download size={16} />}
          onClick={save}
        />
      </Toolbar>
      <div dir="ltr" className="min-h-0 flex-1 overflow-auto p-3" tabIndex={-1}>
        <div className="grid min-w-[620px] gap-1.5">
          {DRUMS.map((d, r) => (
            <div key={d} className="flex items-center gap-1.5">
              <button
                type="button"
                className={cx(
                  'sticky left-0 z-10 flex h-10 w-28 shrink-0 items-center gap-2 rounded-ui bg-raised px-2 text-start text-sm font-medium active:scale-95',
                  beat.muted.includes(d) && 'text-muted line-through',
                )}
                title={`Key ${r + 1}. Right-click to mute.`}
                onPointerDown={() => tap(d)}
                onContextMenu={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setBeat((b) => ({
                    ...b,
                    muted: b.muted.includes(d) ? b.muted.filter((x) => x !== d) : [...b.muted, d],
                  }));
                }}
              >
                <span className="size-2.5 shrink-0 rounded-full" style={{ background: COLORS[r] }} />
                {d}
              </button>
              {shown[d].map((v, i) => (
                <button
                  key={i}
                  type="button"
                  aria-pressed={v > 0}
                  aria-label={`${d}, step ${i + 1}${v === 2 ? ', accent' : ''}`}
                  className={cx(
                    'relative h-10 min-w-0 flex-1 rounded-[6px]',
                    i % 4 === 0 && i > 0 && 'ms-1.5',
                  )}
                  style={{
                    background: v
                      ? v === 2
                        ? COLORS[r]
                        : `color-mix(in srgb, ${COLORS[r]} 58%, var(--surface))`
                      : 'var(--raised)',
                    boxShadow: i === live ? 'inset 0 0 0 2.5px var(--fg)' : undefined,
                  }}
                  onClick={() => {
                    const n = (v + 1) % 3;
                    setPattern((g) => ({ ...g, [d]: g[d].map((x, k) => (k === i ? n : x)) }));
                    if (n && !playing) tap(d);
                  }}
                />
              ))}
            </div>
          ))}
        </div>
      </div>
      <footer className="grid flex-none grid-cols-2 gap-5 border-t border-line bg-sunken px-4 py-2">
        <Slider
          label="Tempo"
          value={beat.bpm}
          min={60}
          max={200}
          onChange={(bpm) => setBeat((b) => ({ ...b, bpm }))}
          format={(v) => `${v} BPM`}
        />
        <Slider
          label="Swing"
          value={Math.round(beat.swing * 100)}
          min={0}
          max={70}
          onChange={(v) => setBeat((b) => ({ ...b, swing: v / 100 }))}
          format={(v) => `${v}%`}
        />
      </footer>
    </div>
  );
}
