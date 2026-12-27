// i18n: values
import { Download, Eraser, Pause, Play, Volume2, VolumeX } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import {
  DRUMS,
  hit,
  INSTRUMENTS,
  noteName,
  render,
  startNote,
  type Drum,
  type Instrument,
} from '@/lib/synth';
import { useTransport } from '@/lib/transport';
import { cx, saveAs, toastError, useAppData, useKeys } from '@/os/sdk';
import { Button, Segmented, Slider, Spacer, Toolbar } from '@/ui';

/** [row, start step, length in steps]. Rows are scale degrees, so nothing sounds wrong. */
type Note = [number, number, number];
interface Track {
  id: 'melody' | 'chords' | 'bass' | 'drums';
  inst: Instrument;
  notes: Note[];
  level: number;
  mute: boolean;
}
interface Song {
  bpm: number;
  bars: number;
  scale: string;
  root: number;
  tracks: Track[];
}
const SCALES: Record<string, number[]> = {
  Major: [0, 2, 4, 5, 7, 9, 11],
  Minor: [0, 2, 3, 5, 7, 8, 10],
  Pentatonic: [0, 2, 4, 7, 9],
  Blues: [0, 3, 5, 6, 7, 10],
};
const NAMES: Record<Track['id'], string> = {
  melody: 'Melody',
  chords: 'Chords',
  bass: 'Bass',
  drums: 'Drums',
};
const TINT: Record<Track['id'], string> = {
  melody: '#e8613c',
  chords: '#4f9fc4',
  bass: '#4c9a6a',
  drums: '#d99a2b',
};
const BASE: Record<Track['id'], number> = { melody: 60, chords: 48, bass: 36, drums: 0 };
const ROWS = 15;
const START: Song = {
  bpm: 100,
  bars: 4,
  scale: 'Major',
  root: 0,
  tracks: [
    {
      id: 'melody',
      inst: 'Piano',
      level: 0.8,
      mute: false,
      notes: [
        [4, 0, 4],
        [5, 4, 2],
        [4, 6, 2],
        [2, 8, 6],
        [1, 16, 4],
        [2, 20, 2],
        [3, 22, 2],
        [4, 24, 6],
        [7, 32, 4],
        [6, 36, 2],
        [5, 38, 2],
        [4, 40, 6],
        [3, 48, 4],
        [2, 52, 2],
        [1, 54, 2],
        [0, 56, 8],
      ],
    },
    {
      id: 'chords',
      inst: 'Strings',
      level: 0.5,
      mute: false,
      notes: [0, 4, 5, 3].flatMap((r, b): Note[] => [
        [r, b * 16, 15],
        [r + 2, b * 16, 15],
        [r + 4, b * 16, 15],
      ]),
    },
    {
      id: 'bass',
      inst: 'Bass',
      level: 0.8,
      mute: false,
      notes: [0, 4, 5, 3].flatMap((r, b): Note[] => [
        [r, b * 16, 6],
        [r, b * 16 + 8, 3],
        [r, b * 16 + 12, 3],
      ]),
    },
    {
      id: 'drums',
      inst: 'Piano',
      level: 0.7,
      mute: false,
      notes: [0, 1, 2, 3].flatMap((b): Note[] => [
        [0, b * 16, 1],
        [0, b * 16 + 8, 1],
        [1, b * 16 + 4, 1],
        [1, b * 16 + 12, 1],
        ...[0, 2, 4, 6, 8, 10, 12, 14].map((s): Note => [2, b * 16 + s, 1]),
      ]),
    },
  ],
};
const pitch = (s: Song, t: Track['id'], row: number) => {
  const sc = SCALES[s.scale];
  return BASE[t] + s.root + Math.floor(row / sc.length) * 12 + sc[row % sc.length];
};
function playStep(s: Song, i: number, at: number, step: number, ctx: BaseAudioContext, to: AudioNode) {
  for (const t of s.tracks) {
    if (t.mute) continue;
    for (const [row, start, len] of t.notes) {
      if (start !== i) continue;
      if (t.id === 'drums') hit(ctx, to, DRUMS[row], at, t.level);
      else
        startNote(
          ctx,
          to,
          t.inst,
          pitch(s, t.id, row),
          at,
          t.level * (t.id === 'chords' ? 0.6 : 1),
        )(at + len * step - 0.02);
    }
  }
}
export default function MusicStudio() {
  const [song, setSong] = useAppData<Song>('music-studio.song', START);
  const [cur, setCur] = useState<Track['id']>('melody');
  const steps = song.bars * 16;
  const dt = 60 / song.bpm / 4;
  const { playing, step, toggle, output } = useTransport(steps, dt, (i, at, ctx, to) =>
    playStep(song, i, at, dt, ctx, to),
  );
  const track = song.tracks.find((t) => t.id === cur)!;
  const rows = cur === 'drums' ? DRUMS.length : ROWS;
  const patch = (id: Track['id'], p: Partial<Track>) =>
    setSong((s) => ({ ...s, tracks: s.tracks.map((t) => (t.id === id ? { ...t, ...p } : t)) }));
  const grid = useRef<SVGSVGElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const [cell, setCell] = useState<[number, number]>([4, 0]);
  const drag = useRef<{
    note: Note;
    mode: 'size' | 'move';
    from: [number, number];
    rest: Note[];
    moved: boolean;
    made: boolean;
  } | null>(null);
  const W = 22;
  const H = cur === 'drums' ? 30 : 20;
  const preview = (row: number) => {
    if (playing) return;
    const { ctx, to } = output();
    if (cur === 'drums') hit(ctx, to, DRUMS[row], ctx.currentTime, 0.8);
    else startNote(ctx, to, track.inst, pitch(song, cur, row), ctx.currentTime, 0.8)(ctx.currentTime + 0.25);
  };
  const at = (e: React.PointerEvent): [number, number] => {
    const r = grid.current!.getBoundingClientRect();
    return [rows - 1 - Math.floor((e.clientY - r.top) / H), Math.floor((e.clientX - r.left) / W)];
  };
  const down = (e: React.PointerEvent<SVGSVGElement>) => {
    if (e.button) return;
    const [row, s] = at(e);
    if (row < 0 || row >= rows || s < 0 || s >= steps) return;
    const x = e.clientX - grid.current!.getBoundingClientRect().left;
    const known = track.notes.find((n) => n[0] === row && s >= n[1] && s < n[1] + n[2]);
    const note: Note = known ?? [row, s, cur === 'drums' ? 1 : 2];
    note[2] = Math.min(note[2], steps - note[1]);
    e.currentTarget.setPointerCapture(e.pointerId);
    const edge = known && cur !== 'drums' && x > (note[1] + note[2]) * W - 8;
    drag.current = {
      note,
      mode: !known || edge ? 'size' : 'move',
      from: [row, s],
      rest: track.notes.filter((n) => n !== known),
      moved: false,
      made: !known,
    };
    setCell([row, s]);
    if (!known) (patch(cur, { notes: [...track.notes, note] }), preview(row));
  };
  const move = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const [row, s] = at(e);
    if (!d.moved && row === d.from[0] && s === d.from[1]) return;
    d.moved = true;
    const [r0, s0, l0] = d.note;
    const n: Note =
      d.mode === 'size'
        ? [r0, s0, cur === 'drums' ? 1 : Math.max(1, Math.min(s - s0 + 1, steps - s0))]
        : [
            Math.max(0, Math.min(rows - 1, r0 + row - d.from[0])),
            Math.max(0, Math.min(steps - l0, s0 + s - d.from[1])),
            l0,
          ];
    patch(cur, { notes: [...d.rest, n] });
  };
  const up = () => {
    const d = drag.current;
    drag.current = null;
    // A plain click on an existing note removes it.
    if (d && !d.made && !d.moved) patch(cur, { notes: d.rest });
  };
  useKeys((e) => {
    if (e.key === ' ' && !(e.target instanceof HTMLButtonElement)) (e.preventDefault(), toggle());
  });
  const gridKey = (e: React.KeyboardEvent) => {
    const [r, s] = cell;
    const go: Record<string, [number, number]> = {
      ArrowUp: [1, 0],
      ArrowDown: [-1, 0],
      ArrowLeft: [0, -1],
      ArrowRight: [0, 1],
    };
    if (go[e.key])
      setCell([
        Math.max(0, Math.min(rows - 1, r + go[e.key][0])),
        Math.max(0, Math.min(steps - 1, s + go[e.key][1])),
      ]);
    else if (e.key === 'Enter') {
      const known = track.notes.find((n) => n[0] === r && s >= n[1] && s < n[1] + n[2]);
      patch(cur, { notes: known ? track.notes.filter((n) => n !== known) : [...track.notes, [r, s, 1]] });
      if (!known) preview(r);
    } else return;
    e.preventDefault();
    e.stopPropagation();
  };
  useEffect(() => {
    // Follow the playhead.
    const b = scroller.current;
    if (!b || step < 0) return;
    const x = step * W;
    if (x < b.scrollLeft || x > b.scrollLeft + b.clientWidth - 90) b.scrollLeft = Math.max(0, x - 20);
  }, [step]);
  const save = () =>
    render(steps * dt + 1.5, (ctx, to) => {
      for (let i = 0; i < steps; i++) playStep(song, i, i * dt + 0.02, dt, ctx, to);
    }).then((b) => saveAs(b, 'My song.wav', 'music'), toastError);
  const label = (r: number) => (cur === 'drums' ? (DRUMS[r] as Drum) : noteName(pitch(song, cur, r)));
  return (
    <div className="flex h-full flex-col">
      <Toolbar>
        <Button tone="primary" icon={playing ? <Pause size={16} /> : <Play size={16} />} onClick={toggle}>
          {playing ? 'Stop' : 'Play'}
        </Button>
        <select
          aria-label="Key"
          className="field shrink-0"
          value={song.root}
          onChange={(e) => setSong((s) => ({ ...s, root: +e.target.value }))}
        >
          {Array.from({ length: 12 }, (_, i) => (
            <option key={i} value={i}>
              {noteName(60 + i).replace(/\d/, '')}
            </option>
          ))}
        </select>
        <select
          aria-label="Scale"
          className="field shrink-0"
          value={song.scale}
          onChange={(e) => setSong((s) => ({ ...s, scale: e.target.value }))}
        >
          {Object.keys(SCALES).map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
        <Segmented
          label="Length"
          value={song.bars}
          onChange={(bars) => setSong((s) => ({ ...s, bars }))}
          options={[2, 4, 8].map((v) => ({ value: v, label: `${v} bars` }))}
        />
        <Slider
          className="w-44 shrink-0"
          label="Tempo"
          value={song.bpm}
          min={50}
          max={180}
          onChange={(bpm) => setSong((s) => ({ ...s, bpm }))}
          format={(v) => `${v} BPM`}
        />
        <Spacer />
        <Button icon={<Download size={16} />} onClick={save}>
          Save audio
        </Button>
      </Toolbar>
      <div className="flex min-h-0 flex-1 flex-col @2xl:flex-row">
        <div className="flex flex-none gap-2 overflow-x-auto border-line bg-sunken p-2 @max-2xl:border-b @2xl:w-56 @2xl:flex-col @2xl:border-e">
          {song.tracks.map((t) => (
            <div
              key={t.id}
              className={cx(
                'grid min-w-44 gap-1.5 rounded-ui border bg-surface p-2',
                t.id === cur ? 'border-accent' : 'border-line',
              )}
            >
              <div className="flex items-center">
                <button
                  type="button"
                  aria-pressed={t.id === cur}
                  className="flex flex-1 items-center gap-2 py-1 text-start font-semibold"
                  onClick={() => setCur(t.id)}
                >
                  <span className="size-3 rounded-full" style={{ background: TINT[t.id] }} />
                  {NAMES[t.id]}
                </button>
                <Button
                  tone="ghost"
                  aria-label={t.mute ? `Unmute ${NAMES[t.id]}` : `Mute ${NAMES[t.id]}`}
                  icon={t.mute ? <VolumeX size={15} /> : <Volume2 size={15} />}
                  onClick={() => patch(t.id, { mute: !t.mute })}
                />
                <Button
                  tone="ghost"
                  aria-label={`Clear ${NAMES[t.id]}`}
                  icon={<Eraser size={15} />}
                  onClick={() => patch(t.id, { notes: [] })}
                />
              </div>
              {t.id !== 'drums' && (
                <select
                  aria-label={`${NAMES[t.id]} instrument`}
                  className="field"
                  value={t.inst}
                  onChange={(e) => patch(t.id, { inst: e.target.value as Instrument })}
                >
                  {INSTRUMENTS.map((i) => (
                    <option key={i} value={i}>
                      {i}
                    </option>
                  ))}
                </select>
              )}
              <input
                type="range"
                aria-label={`${NAMES[t.id]} volume`}
                min={0}
                max={1}
                step={0.05}
                value={t.level}
                className="w-full accent-accent"
                onChange={(e) => patch(t.id, { level: +e.target.value })}
              />
            </div>
          ))}
        </div>
        <div dir="ltr" ref={scroller} className="min-h-0 min-w-0 flex-1 overflow-auto" tabIndex={-1}>
          <div className="flex w-max">
            <div className="sticky left-0 z-10 w-20 border-e border-line bg-sunken text-xs">
              {Array.from({ length: rows }, (_, i) => rows - 1 - i).map((r) => (
                <button
                  key={r}
                  type="button"
                  tabIndex={-1}
                  className="block w-full truncate px-2 text-start hover:bg-raised"
                  style={{ height: H }}
                  onPointerDown={() => preview(r)}
                >
                  {label(r)}
                </button>
              ))}
            </div>
            <svg
              ref={grid}
              width={steps * W}
              height={rows * H}
              role="application"
              tabIndex={0}
              aria-label={`${NAMES[cur]} grid. ${label(cell[0])}, step ${cell[1] + 1}. Arrows to move, Enter to add or remove a note.`}
              className="group block cursor-crosshair touch-pan-x"
              onPointerDown={down}
              onPointerMove={move}
              onPointerUp={up}
              onPointerCancel={up}
              onKeyDown={gridKey}
            >
              {Array.from({ length: rows }, (_, r) => (
                <rect
                  key={r}
                  y={r * H}
                  width={steps * W}
                  height={H}
                  fill={
                    cur !== 'drums' && (rows - 1 - r) % SCALES[song.scale].length === 0
                      ? 'var(--raised)'
                      : r % 2
                        ? 'var(--sunken)'
                        : 'var(--surface)'
                  }
                />
              ))}
              {Array.from({ length: steps }, (_, i) => (
                <line
                  key={i}
                  x1={i * W}
                  x2={i * W}
                  y2={rows * H}
                  stroke="var(--fg)"
                  strokeOpacity={i % 16 === 0 ? 0.45 : i % 4 === 0 ? 0.18 : 0.07}
                />
              ))}
              {track.notes
                .filter((n) => n[1] < steps && n[0] < rows)
                .map((n) => (
                  <rect
                    key={n.join()}
                    x={n[1] * W + 1}
                    y={(rows - 1 - n[0]) * H + 1}
                    width={Math.min(n[2], steps - n[1]) * W - 2}
                    height={H - 2}
                    rx="4"
                    fill={TINT[cur]}
                    stroke={step >= n[1] && step < n[1] + n[2] ? 'var(--fg)' : 'none'}
                    strokeWidth="2"
                  />
                ))}
              <rect
                className="opacity-0 group-focus-visible:opacity-100"
                x={cell[1] * W}
                y={(rows - 1 - cell[0]) * H}
                width={W}
                height={H}
                fill="none"
                stroke="var(--fg)"
                strokeWidth="2"
              />
              {step >= 0 && <rect x={step * W} width="2" height={rows * H} fill="var(--accent)" />}
            </svg>
          </div>
        </div>
      </div>
      <footer className="border-t border-line bg-sunken px-3 py-1 text-xs text-muted">
        Click to add a note and drag to make it longer. Click a note to remove it, drag it to move it.
      </footer>
    </div>
  );
}
