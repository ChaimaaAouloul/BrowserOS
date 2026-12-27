// i18n: values
import {
  Copy,
  Download,
  Eraser,
  FilePlus2,
  FolderOpen,
  Layers,
  Pause,
  Pencil,
  Play,
  Plus,
  Redo2,
  Save,
  Trash2,
  Undo2,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { encodeGif } from '@/lib/gif';
import { cx, saveAs, toast, toastError, useDocument, useKeys, useLive, useShortcut } from '@/os/sdk';
import { Button, Divider, Slider, Spacer, Toolbar } from '@/ui';

const W = 960;
const H = 600;
interface Stroke {
  color: string;
  size: number;
  erase?: boolean;
  pts: number[];
}
type Frame = Stroke[];
const COLORS = ['#1c2a31', '#c5382b', '#e8873c', '#f2c14e', '#3f8f6d', '#2f7fb0', '#7c5c9c', '#8a5a3c'];
const NAMES = ['Ink', 'Red', 'Orange', 'Yellow', 'Green', 'Blue', 'Purple', 'Brown'];
/** A bouncing ball, so Play does something the first time. */
const starter = (): Frame[] =>
  Array.from({ length: 12 }, (_, i) => {
    const t = i / 12;
    const y = 470 - Math.abs(Math.sin(t * Math.PI * 2)) * 300;
    const x = 200 + t * 560;
    const squash = y > 430 ? 0.72 : 1;
    const ball = Array.from({ length: 33 }, (_, k) => [
      x + Math.cos((k / 32) * 6.284) * 46,
      y + Math.sin((k / 32) * 6.284) * 46 * squash,
    ]).flat();
    return [
      { color: COLORS[0], size: 5, pts: [80, 522, 880, 522] },
      { color: COLORS[1], size: 9, pts: ball },
    ];
  });
function paint(g: CanvasRenderingContext2D, f: Frame, tint?: string) {
  g.lineCap = g.lineJoin = 'round';
  for (const s of f) {
    g.globalCompositeOperation = s.erase ? 'destination-out' : 'source-over';
    g.strokeStyle = tint ?? s.color;
    g.lineWidth = s.size;
    g.beginPath();
    g.moveTo(s.pts[0], s.pts[1]);
    if (s.pts.length === 2) g.lineTo(s.pts[0] + 0.01, s.pts[1]);
    for (let i = 2; i < s.pts.length - 2; i += 2)
      g.quadraticCurveTo(
        s.pts[i],
        s.pts[i + 1],
        (s.pts[i] + s.pts[i + 2]) / 2,
        (s.pts[i + 1] + s.pts[i + 3]) / 2,
      );
    g.lineTo(s.pts.at(-2)!, s.pts.at(-1)!);
    g.stroke();
  }
  g.globalCompositeOperation = 'source-over';
}
const layer = (f: Frame, tint?: string) => {
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  paint(c.getContext('2d')!, f, tint);
  return c;
};
export default function Animation() {
  const [frames, setFrames] = useState<Frame[]>(starter);
  const [at, setAt] = useState(0);
  const [color, setColor] = useState(COLORS[0]);
  const [size, setSize] = useState(6);
  const [erase, setErase] = useState(false);
  const [onion, setOnion] = useState(true);
  const [fps, setFps] = useState(12);
  const [play, setPlay] = useState(false);
  const [busy, setBusy] = useState(false);
  const [live, now, setLive] = useLive<Stroke>();
  const past = useRef<Frame[][]>([]);
  const future = useRef<Frame[][]>([]);
  const canvas = useRef<HTMLCanvasElement>(null);
  const frame = frames[at] ?? frames[0];
  const doc = useDocument({
    ext: '.bflip',
    folder: 'videos',
    untitled: 'Flipbook',
    load: async (b) => {
      const j = JSON.parse(await b.text()) as { fps?: number; frames?: Frame[] };
      if (!Array.isArray(j.frames) || !j.frames.length) throw new Error('This is not a BrowserOS flipbook.');
      past.current = [];
      future.current = [];
      setFrames(
        j.frames.map((f) =>
          f.filter((s) => Array.isArray(s.pts) && s.pts.length > 1 && s.pts.every(Number.isFinite)),
        ),
      );
      setFps(Math.max(1, Math.min(24, j.fps ?? 12)));
      setAt(0);
    },
    serialize: () => JSON.stringify({ fps, frames }),
  });
  const commit = (f: Frame[]) => {
    past.current = [...past.current.slice(-60), frames];
    future.current = [];
    setFrames(f);
    doc.touch();
  };
  const swap = (from: typeof past, to: typeof past) => {
    const p = from.current.pop();
    if (p) (to.current.push(frames), setFrames(p), setAt((i) => Math.min(i, p.length - 1)), doc.touch());
  };
  useEffect(() => {
    const g = canvas.current!.getContext('2d')!;
    g.fillStyle = '#fdfcf7';
    g.fillRect(0, 0, W, H);
    if (onion && !play) {
      g.globalAlpha = 0.24;
      if (at > 0) g.drawImage(layer(frames[at - 1], '#c5382b'), 0, 0);
      if (at < frames.length - 1) g.drawImage(layer(frames[at + 1], '#2f8558'), 0, 0);
      g.globalAlpha = 1;
    }
    g.drawImage(layer(live ? [...frame, live] : frame), 0, 0);
  }, [frames, frame, at, onion, play, live]);
  useEffect(() => {
    if (!play) return;
    const h = setInterval(() => setAt((i) => (i + 1) % frames.length), 1000 / fps);
    return () => clearInterval(h);
  }, [play, fps, frames.length]);
  useShortcut('z', (e) => (e.shiftKey ? swap(future, past) : swap(past, future)));
  useShortcut('y', () => swap(future, past));
  const insert = (f: Frame) => (
    setPlay(false),
    commit([...frames.slice(0, at + 1), f, ...frames.slice(at + 1)]),
    setAt(at + 1)
  );
  useKeys((e) => {
    if (e.target instanceof HTMLButtonElement && e.key === ' ') return;
    if (e.key === ' ') setPlay((p) => !p);
    else if (e.key === 'ArrowLeft') setAt((i) => Math.max(0, i - 1));
    else if (e.key === 'ArrowRight') setAt((i) => Math.min(frames.length - 1, i + 1));
    else if (e.key === 'n') insert([]);
    else return;
    e.preventDefault();
  });
  const pos = (e: React.PointerEvent) => {
    const r = canvas.current!.getBoundingClientRect();
    return [
      Math.round(((e.clientX - r.left) / r.width) * W * 10) / 10,
      Math.round(((e.clientY - r.top) / r.height) * H * 10) / 10,
    ];
  };
  const gif = async () => {
    setBusy(true);
    try {
      // Let the button update before the heavy work.
      await new Promise((r) => setTimeout(r, 40));
      const [w, h] = [W / 2, H / 2];
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const g = c.getContext('2d', { willReadFrequently: true })!;
      const out = frames.map((f) => {
        g.fillStyle = '#fdfcf7';
        g.fillRect(0, 0, w, h);
        g.drawImage(layer(f), 0, 0, w, h);
        return { data: g.getImageData(0, 0, w, h).data, delay: 1000 / fps };
      });
      await saveAs(new Blob([encodeGif(out, w, h)], { type: 'image/gif' }), 'Flipbook.gif', 'pictures');
    } catch (e) {
      toastError(e);
    }
    setBusy(false);
  };
  return (
    <div className="flex h-full flex-col">
      <Toolbar>
        <Button
          tone="ghost"
          aria-label="New"
          icon={<FilePlus2 size={16} />}
          onClick={() =>
            void doc
              .reset()
              .then((ok) => ok && (setFrames([[]]), setAt(0), setPlay(false), (past.current = [])))
          }
        />
        <Button
          tone="ghost"
          aria-label="Open"
          icon={<FolderOpen size={16} />}
          onClick={() => void doc.openPicker(['.bflip'])}
        />
        <Button tone="ghost" aria-label="Save" icon={<Save size={16} />} onClick={() => void doc.save()} />
        <Divider />
        <Button
          tone="ghost"
          aria-label="Undo"
          disabled={!past.current.length}
          icon={<Undo2 size={16} />}
          onClick={() => swap(past, future)}
        />
        <Button
          tone="ghost"
          aria-label="Redo"
          disabled={!future.current.length}
          icon={<Redo2 size={16} />}
          onClick={() => swap(future, past)}
        />
        <Divider />
        <Button
          tone="ghost"
          aria-label="Pencil"
          pressed={!erase}
          icon={<Pencil size={16} />}
          onClick={() => setErase(false)}
        />
        <Button
          tone="ghost"
          aria-label="Eraser"
          pressed={erase}
          icon={<Eraser size={16} />}
          onClick={() => setErase(true)}
        />
        {COLORS.map((c, i) => (
          <button
            key={c}
            type="button"
            aria-label={NAMES[i]}
            aria-pressed={c === color}
            className="size-5.5 shrink-0 rounded-full aria-pressed:outline-2 aria-pressed:outline-offset-2 aria-pressed:outline-accent pointer-coarse:size-8"
            style={{ background: c }}
            onClick={() => (setColor(c), setErase(false))}
          />
        ))}
        <Slider
          className="ms-2 w-28 shrink-0"
          label="Size"
          value={size}
          min={2}
          max={60}
          onChange={setSize}
        />
        <Button
          tone="ghost"
          aria-label="Show nearby frames"
          pressed={onion}
          icon={<Layers size={16} />}
          onClick={() => setOnion(!onion)}
        />
        <Spacer />
        <Button icon={<Download size={16} />} disabled={busy || frames.length < 2} onClick={() => void gif()}>
          {busy ? 'Making…' : 'GIF'}
        </Button>
      </Toolbar>
      <div className="grid min-h-0 flex-1 place-items-center bg-raised p-3" style={{ containerType: 'size' }}>
        <canvas
          ref={canvas}
          width={W}
          height={H}
          role="img"
          aria-label={`Frame ${at + 1} of ${frames.length}, ${frame.length} strokes`}
          className="touch-none rounded-ui shadow-sm"
          style={{
            width: `min(100cqw, ${(W / H) * 100}cqh)`,
            aspectRatio: `${W} / ${H}`,
            cursor: 'crosshair',
          }}
          onPointerDown={(e) => {
            if (e.button) return;
            if (play) return setPlay(false);
            e.currentTarget.setPointerCapture(e.pointerId);
            setLive({ color, size: erase ? size * 3 : size, pts: pos(e), ...(erase ? { erase } : {}) });
          }}
          onPointerMove={(e) => {
            const s = now.current;
            if (s) setLive({ ...s, pts: [...s.pts, ...pos(e)] });
          }}
          onPointerUp={() => {
            const s = now.current;
            if (s) commit(frames.map((f, i) => (i === at ? [...f, s] : f)));
            setLive(null);
          }}
        />
      </div>
      <div className="flex flex-none items-center gap-2 border-t border-line bg-sunken p-2">
        <Button
          tone="primary"
          aria-label={play ? 'Pause' : 'Play'}
          disabled={frames.length < 2}
          icon={play ? <Pause size={16} /> : <Play size={16} />}
          onClick={() => setPlay(!play)}
        />
        <Slider
          className="w-28 shrink-0"
          label="Speed"
          value={fps}
          min={1}
          max={24}
          onChange={(v) => (setFps(v), doc.touch())}
          format={(v) => `${v} fps`}
        />
        <div className="flex min-w-0 flex-1 gap-1.5 overflow-x-auto p-1">
          {frames.map((f, i) => (
            <Thumb key={i} f={f} i={i} on={i === at} pick={() => (setPlay(false), setAt(i))} />
          ))}
        </div>
        <Button
          aria-label="New frame"
          title="New frame (N)"
          icon={<Plus size={15} />}
          onClick={() => insert([])}
        />
        <Button aria-label="Duplicate frame" icon={<Copy size={15} />} onClick={() => insert(frame)} />
        <Button
          aria-label="Delete frame"
          icon={<Trash2 size={15} />}
          onClick={() => {
            if (frames.length < 2) return frame.length ? commit([[]]) : toast('This is the only frame');
            commit(frames.filter((_, i) => i !== at));
            setAt(Math.max(0, at - 1));
          }}
        />
      </div>
    </div>
  );
}
function Thumb({ f, i, on, pick }: { f: Frame; i: number; on: boolean; pick: () => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const btn = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const g = ref.current!.getContext('2d')!;
    g.clearRect(0, 0, 96, 60);
    g.drawImage(layer(f), 0, 0, 96, 60);
  }, [f]);
  useEffect(() => {
    if (on) btn.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [on]);
  return (
    <button
      ref={btn}
      type="button"
      aria-label={`Frame ${i + 1}`}
      aria-pressed={on}
      className={cx(
        'h-11 shrink-0 overflow-hidden rounded-ui border-2 bg-[#fdfcf7]',
        on ? 'border-accent' : 'border-line',
      )}
      onClick={pick}
    >
      <canvas ref={ref} width={96} height={60} className="h-full" />
    </button>
  );
}
