// i18n: values
import { Circle, Play, Save, Square } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { INSTRUMENTS, noteName, render, startNote, type Instrument } from '@/lib/synth';
import { useOutput } from '@/lib/transport';
import { cx, saveAs, toastError, useAppData, useKeys, useWindow } from '@/os/sdk';
import { Button, Segmented, Spacer, Switch, Toolbar } from '@/ui';

const WHITE = [0, 2, 4, 5, 7, 9, 11];
// Physical positions, so it works on AZERTY and QWERTY alike.
const CODES = [
  'KeyA',
  'KeyW',
  'KeyS',
  'KeyE',
  'KeyD',
  'KeyF',
  'KeyT',
  'KeyG',
  'KeyY',
  'KeyH',
  'KeyU',
  'KeyJ',
  'KeyK',
  'KeyO',
  'KeyL',
  'KeyP',
  'Semicolon',
];
type Take = { note: number; at: number; len: number; inst: Instrument }[];
const SONGS: Record<string, string> = {
  // note:beats, one voice
  'Ode to Joy':
    '64 64 65 67 67 65 64 62 60 60 62 64 64:1.5 62:.5 62:2 64 64 65 67 67 65 64 62 60 60 62 64 62:1.5 60:.5 60:2',
  'Frère Jacques':
    '60 62 64 60 60 62 64 60 64 65 67:2 64 65 67:2 67:.5 69:.5 67:.5 65:.5 64 60 67:.5 69:.5 67:.5 65:.5 64 60 60 55 60:2 60 55 60:2',
  'Twinkle, Twinkle':
    '60 60 67 67 69 69 67:2 65 65 64 64 62 62 60:2 67 67 65 65 64 64 62:2 67 67 65 65 64 64 62:2 60 60 67 67 69 69 67:2 65 65 64 64 62 62 60:2',
};
export default function Piano() {
  const [inst, setInst] = useAppData<Instrument>('piano.instrument', 'Piano');
  const [names, setNames] = useAppData('piano.names', true);
  const [octave, setOctave] = useState(4);
  const [down, setDown] = useState<Set<number>>(new Set());
  const [take, setTake] = useState<Take>([]);
  const [recording, setRecording] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [lesson, setLesson] = useState<{ name: string; notes: number[]; at: number } | null>(null);
  const output = useOutput();
  const win = useWindow();
  const held = useRef(new Map<number, { stop: () => void; at: number }>());
  const rec = useRef<{ from: number; notes: Take } | null>(null);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const box = useRef<HTMLDivElement>(null);
  const [octaves, setOctaves] = useState(2);
  const base = 12 * (octave + 1);
  useEffect(() => {
    const o = new ResizeObserver(([e]) =>
      setOctaves(Math.max(1, Math.min(4, Math.floor(e.contentRect.width / 270)))),
    );
    o.observe(box.current!);
    return () => o.disconnect();
  }, []);
  const press = (n: number) => {
    if (held.current.has(n)) return;
    const { ctx, to } = output();
    held.current.set(n, { stop: startNote(ctx, to, inst, n), at: performance.now() });
    setDown((d) => new Set(d).add(n));
    setLesson((l) => (l && l.notes[l.at] % 12 === n % 12 ? { ...l, at: l.at + 1 } : l));
  };
  const lift = (n: number) => {
    const h = held.current.get(n);
    if (!h) return;
    h.stop();
    held.current.delete(n);
    setDown((d) => {
      const x = new Set(d);
      x.delete(n);
      return x;
    });
    if (rec.current)
      rec.current.notes.push({
        note: n,
        at: Math.max(0, (h.at - rec.current.from) / 1000),
        len: (performance.now() - h.at) / 1000,
        inst,
      });
  };
  const liftAll = () => [...held.current.keys()].forEach(lift);
  const liftRef = useRef(liftAll);
  liftRef.current = liftAll;
  useEffect(() => {
    if (!win.active) liftRef.current();
  }, [win.active]);
  useEffect(() => {
    const t = timers.current;
    const h = held.current;
    return () => {
      t.forEach(clearTimeout);
      h.forEach((x) => x.stop());
    };
  }, []);
  useKeys(
    (e) => {
      if (e.repeat) return;
      const i = CODES.indexOf(e.code);
      if (i >= 0) (e.preventDefault(), press(base + i));
      else if (e.code === 'KeyZ' || e.code === 'ArrowLeft') setOctave((o) => Math.max(1, o - 1));
      else if (e.code === 'KeyX' || e.code === 'ArrowRight') setOctave((o) => Math.min(6, o + 1));
    },
    (e) => {
      const i = CODES.indexOf(e.code);
      // The octave may have changed while the key was held.
      if (i >= 0) [...held.current.keys()].filter((n) => (n - base - i) % 12 === 0).forEach(lift);
    },
  );
  const stopPlaying = () => {
    timers.current.splice(0).forEach(clearTimeout);
    held.current.forEach((h) => h.stop());
    held.current.clear();
    setDown(new Set());
    setPlaying(false);
  };
  const playBack = () => {
    const { ctx, to } = output();
    setPlaying(true);
    const from = ctx.currentTime + 0.05;
    let end = 0;
    for (const n of take) {
      startNote(ctx, to, n.inst, n.note, from + n.at)(from + n.at + n.len);
      timers.current.push(
        setTimeout(() => setDown((d) => new Set(d).add(n.note)), n.at * 1000),
        setTimeout(
          () =>
            setDown((d) => {
              const x = new Set(d);
              x.delete(n.note);
              return x;
            }),
          (n.at + n.len) * 1000,
        ),
      );
      end = Math.max(end, n.at + n.len);
    }
    timers.current.push(setTimeout(stopPlaying, end * 1000 + 300));
  };
  const record = () => {
    if (recording) {
      liftAll();
      const l = rec.current!.notes.sort((a, b) => a.at - b.at);
      rec.current = null;
      setRecording(false);
      // Start at the first note, not at the silence before it.
      setTake(l.map((n) => ({ ...n, at: n.at - (l[0]?.at ?? 0) })));
    } else {
      rec.current = { from: performance.now(), notes: [] };
      setRecording(true);
    }
  };
  const save = () => {
    const end = Math.max(...take.map((n) => n.at + n.len)) + 1.5;
    render(end, (ctx, to) =>
      take.forEach((n) => startNote(ctx, to, n.inst, n.note, n.at + 0.02)(n.at + 0.02 + n.len)),
    ).then((b) => saveAs(b, 'Piano recording.wav', 'music'), toastError);
  };
  const keys = useMemo(() => {
    const w = Array.from({ length: octaves * 7 + 1 }, (_, i) => base + Math.floor(i / 7) * 12 + WHITE[i % 7]);
    return {
      white: w,
      black: w.slice(0, -1).flatMap((n, i) => ([0, 2, 5, 7, 9].includes(n % 12) ? [{ n: n + 1, i }] : [])),
    };
  }, [base, octaves]);
  const wanted = lesson && lesson.at < lesson.notes.length ? lesson.notes[lesson.at] : null;
  // One finger can slide across keys.
  const slide = useRef(new Map<number, number>());
  const noteAt = (e: React.PointerEvent) => {
    const k = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('[data-note]');
    return k && box.current?.contains(k) ? +k.dataset.note! : null;
  };
  const end = (e: React.PointerEvent) => {
    const n = slide.current.get(e.pointerId);
    slide.current.delete(e.pointerId);
    if (n !== undefined && ![...slide.current.values()].includes(n)) lift(n);
  };
  const key = (n: number, black: boolean, style?: React.CSSProperties) => (
    <button
      key={n}
      type="button"
      tabIndex={-1}
      data-note={n}
      aria-label={noteName(n)}
      style={style}
      className={cx(
        'flex items-end justify-center rounded-b-lg pb-2 text-xs select-none',
        black
          ? 'absolute top-0 z-10 h-[62%] border-2 border-t-0 border-[#0f1416] text-white'
          : 'relative flex-1 border border-t-0 border-[#9ba5a5] text-[#46555b]',
        down.has(n)
          ? 'bg-[#f2a63d] text-[#1c1c1c]!'
          : wanted !== null &&
              n % 12 === wanted % 12 &&
              (n === wanted || !keys.white.concat(keys.black.map((b) => b.n)).includes(wanted))
            ? 'bg-[#8ecfa8] text-[#1c1c1c]!'
            : black
              ? 'bg-[#1c2a31]'
              : 'bg-[#fdfcf7]',
      )}
    >
      {names && (black ? '' : noteName(n))}
    </button>
  );
  return (
    <div className="flex h-full flex-col">
      <Toolbar>
        <select
          aria-label="Instrument"
          className="field shrink-0"
          value={inst}
          onChange={(e) => setInst(e.target.value as Instrument)}
        >
          {INSTRUMENTS.map((i) => (
            <option key={i} value={i}>
              {i}
            </option>
          ))}
        </select>
        <Segmented
          label="Octave"
          value={octave}
          onChange={(o) => (liftAll(), setOctave(o))}
          options={[2, 3, 4, 5]}
        />
        <Spacer />
        <Button
          pressed={recording}
          disabled={playing}
          icon={
            recording ? (
              <Square size={13} fill="currentColor" />
            ) : (
              <Circle size={13} fill="#c5382b" stroke="none" />
            )
          }
          onClick={record}
        >
          {recording ? 'Stop' : 'Record'}
        </Button>
        <Button
          aria-label={playing ? 'Stop playing' : 'Play recording'}
          disabled={!take.length || recording}
          icon={playing ? <Square size={15} /> : <Play size={15} />}
          onClick={playing ? stopPlaying : playBack}
        />
        <Button
          aria-label="Save recording"
          disabled={!take.length || recording}
          icon={<Save size={15} />}
          onClick={save}
        />
      </Toolbar>
      <div ref={box} className="min-h-0 flex-1 bg-[#22313a] px-3 pt-3 pb-3">
        <div
          role="group"
          dir="ltr"
          aria-label="Piano keys"
          className="relative flex h-full max-h-80 touch-none"
          onPointerDown={(e) => {
            const n = noteAt(e);
            if (n === null) return;
            (e.target as Element).releasePointerCapture?.(e.pointerId);
            slide.current.set(e.pointerId, n);
            press(n);
          }}
          onPointerMove={(e) => {
            const from = slide.current.get(e.pointerId);
            if (from === undefined) return;
            const n = noteAt(e);
            if (n === null || n === from) return;
            slide.current.set(e.pointerId, n);
            lift(from);
            press(n);
          }}
          onPointerUp={end}
          onPointerCancel={end}
          onPointerLeave={end}
        >
          {keys.white.map((n) => key(n, false))}
          {keys.black.map(({ n, i }) =>
            key(n, true, {
              width: `${62 / keys.white.length}%`,
              left: `${((i + 0.69) / keys.white.length) * 100}%`,
            }),
          )}
        </div>
      </div>
      <footer className="flex flex-none flex-wrap items-center gap-x-4 gap-y-1 border-t border-line bg-sunken px-3 py-1.5 text-sm">
        <label className="flex items-center gap-2">
          Learn
          <select
            className="field"
            value={lesson?.name ?? ''}
            onChange={(e) =>
              setLesson(
                e.target.value
                  ? {
                      name: e.target.value,
                      notes: SONGS[e.target.value].split(' ').map((x) => parseInt(x)),
                      at: 0,
                    }
                  : null,
              )
            }
          >
            <option value="">Free play</option>
            {Object.keys(SONGS).map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </label>
        {lesson && (
          <span role="status" className="text-muted">
            {wanted === null
              ? 'Well played'
              : `Play ${noteName(wanted)}, ${lesson.at} of ${lesson.notes.length}`}
          </span>
        )}
        {!lesson && (
          <span className="hidden text-muted pointer-fine:inline">
            Keyboard: the A and W rows play, Z and X change octave
          </span>
        )}
        <span className="ms-auto">
          <Switch label="Note names" checked={names} onChange={setNames} />
        </span>
      </footer>
    </div>
  );
}
