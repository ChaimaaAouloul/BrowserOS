// i18n: values
import {
  Copy,
  Download,
  FilePlus2,
  FlipHorizontal2,
  FolderOpen,
  Grid3x3,
  Layers,
  PaintBucket,
  Pause,
  Pencil,
  Pipette,
  Play,
  Plus,
  Redo2,
  Save,
  Eraser,
  Slash,
  Trash2,
  Undo2,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { encodeGif } from '@/lib/gif';
import { canvasBlob, cx, saveAs, useDocument, useKeys, useLive, useShortcut } from '@/os/sdk';
import { Button, Divider, Field, Segmented, Sheet, Slider, Spacer, Toolbar } from '@/ui';
import { fill, line, paint, type Frame } from './logic';

type Tool = 'pencil' | 'eraser' | 'fill' | 'line' | 'pick';
const TOOLS: [Tool, string, typeof Pencil, string][] = [
  ['pencil', 'Pencil', Pencil, 'b'],
  ['eraser', 'Eraser', Eraser, 'e'],
  ['fill', 'Fill', PaintBucket, 'g'],
  ['line', 'Line', Slash, 'l'],
  ['pick', 'Pick a colour', Pipette, 'i'],
];
const PALETTE = [
  '#1a1c2c',
  '#5d275d',
  '#b13e53',
  '#ef7d57',
  '#ffcd75',
  '#a7f070',
  '#38b764',
  '#257179',
  '#29366f',
  '#3b5dc9',
  '#41a6f6',
  '#73eff7',
  '#f4f4f4',
  '#94b0c2',
  '#566c86',
  '#333c57',
];
interface Art {
  size: number;
  frames: Frame[];
}
const empty = (n: number): Frame => Array.from({ length: n * n }, () => '');
function draw(c: HTMLCanvasElement, f: Frame, n: number, k: number) {
  c.width = c.height = n * k;
  const g = c.getContext('2d')!;
  f.forEach((v, i) => {
    if (!v) return;
    g.fillStyle = v;
    g.fillRect((i % n) * k, Math.floor(i / n) * k, k, k);
  });
}
export default function PixelArt() {
  const [art, setArt] = useState<Art>({ size: 16, frames: [empty(16)] });
  const [at, setAt] = useState(0);
  const [tool, setTool] = useState<Tool>('pencil');
  const [color, setColor] = useState(PALETTE[2]);
  const [mirror, setMirror] = useState(false);
  const [grid, setGrid] = useState(true);
  const [onion, setOnion] = useState(true);
  const [fps, setFps] = useState(8);
  const [play, setPlay] = useState(false);
  const [asking, setAsking] = useState<'new' | 'export' | null>(null);
  const [scale, setScale] = useState(16);
  const past = useRef<Art[]>([]);
  const future = useRef<Art[]>([]);
  const board = useRef<HTMLCanvasElement>(null);
  const [preview, drawing, setPreview] = useLive<{ from: number; to: number }>();
  const [cursor, setCursor] = useState<number | null>(null);
  const stroke = useRef<{ last: number; before: Art } | null>(null);
  const n = art.size;
  const frame = art.frames[at] ?? art.frames[0];
  const doc = useDocument({
    ext: '.bpix',
    folder: 'pictures',
    untitled: 'Pixel art',
    load: async (b) => {
      const j = JSON.parse(await b.text()) as Art;
      if (![8, 16, 24, 32, 48, 64].includes(j.size) || !Array.isArray(j.frames) || !j.frames.length)
        throw new Error('This is not a BrowserOS pixel picture.');
      const ok = (v: unknown) => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v : '');
      past.current = [];
      future.current = [];
      setArt({
        size: j.size,
        frames: j.frames.map((f) => Array.from({ length: j.size ** 2 }, (_, i) => ok(f[i]))),
      });
      setAt(0);
    },
    serialize: () => JSON.stringify(art),
  });
  const remember = (a: Art) => {
    past.current = [...past.current.slice(-80), a];
    future.current = [];
    doc.touch();
  };
  const commit = (a: Art) => (remember(art), setArt(a));
  const setFrame = (f: Frame) =>
    setArt((a) => ({ ...a, frames: a.frames.map((x, i) => (i === at ? f : x)) }));
  const undo = () => {
    const p = past.current.pop();
    if (p) (future.current.push(art), setArt(p), setAt((i) => Math.min(i, p.frames.length - 1)), doc.touch());
  };
  const redo = () => {
    const p = future.current.pop();
    if (p) (past.current.push(art), setArt(p), setAt((i) => Math.min(i, p.frames.length - 1)), doc.touch());
  };
  const cell = (e: React.PointerEvent) => {
    const r = board.current!.getBoundingClientRect();
    const x = Math.floor(((e.clientX - r.left) / r.width) * n);
    const y = Math.floor(((e.clientY - r.top) / r.height) * n);
    return x < 0 || y < 0 || x >= n || y >= n ? null : y * n + x;
  };
  const ink = tool === 'eraser' ? '' : color;
  const act = (i: number) => {
    if (tool === 'pick') return void (frame[i] && setColor(frame[i]));
    if (tool === 'fill')
      return commit({ ...art, frames: art.frames.map((f, k) => (k === at ? fill(f, n, i, color) : f)) });
    remember(art);
    setFrame(paint(frame, n, [i], ink, mirror));
  };
  useEffect(() => {
    const c = board.current!;
    const k = Math.max(4, Math.floor(768 / n));
    let f = frame;
    if (preview) f = paint(frame, n, line(preview.from, preview.to, n), color, mirror);
    draw(c, f, n, k);
    const g = c.getContext('2d')!;
    const prev = !play && onion && at > 0 && art.frames[at - 1];
    if (prev) {
      g.globalAlpha = 0.28;
      prev.forEach((v, i) => {
        if (v && !f[i]) ((g.fillStyle = v), g.fillRect((i % n) * k, Math.floor(i / n) * k, k, k));
      });
      g.globalAlpha = 1;
    }
    if (grid && !play) {
      g.strokeStyle = 'rgb(110 120 130 / 0.35)';
      g.beginPath();
      for (let i = 1; i < n; i++)
        (g.moveTo(i * k, 0), g.lineTo(i * k, n * k), g.moveTo(0, i * k), g.lineTo(n * k, i * k));
      g.stroke();
    }
    if (cursor !== null) {
      g.strokeStyle = '#ff2d78';
      g.lineWidth = 3;
      g.strokeRect((cursor % n) * k + 1, Math.floor(cursor / n) * k + 1, k - 2, k - 2);
    }
  }, [frame, n, grid, onion, at, art.frames, play, preview, color, mirror, cursor]);
  useEffect(() => {
    if (!play) return;
    const h = setInterval(() => setAt((i) => (i + 1) % art.frames.length), 1000 / fps);
    return () => clearInterval(h);
  }, [play, fps, art.frames.length]);
  useShortcut('z', (e) => (e.shiftKey ? redo() : undo()));
  useShortcut('y', redo);
  useKeys((e) => {
    const t = TOOLS.find((x) => x[3] === e.key.toLowerCase());
    if (t) setTool(t[0]);
  });
  const file = async (kind: 'png' | 'gif' | 'sheet') => {
    const f = art.frames;
    if (kind === 'gif') {
      const frames = f.map((x) => {
        const c = document.createElement('canvas');
        draw(c, x, n, scale);
        return { data: c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data, delay: 1000 / fps };
      });
      await saveAs(
        new Blob([encodeGif(frames, n * scale, n * scale, true)], { type: 'image/gif' }),
        'Pixel art.gif',
        'pictures',
      );
    } else {
      const c = document.createElement('canvas');
      if (kind === 'png') draw(c, frame, n, scale);
      else {
        c.width = n * scale * f.length;
        c.height = n * scale;
        const g = c.getContext('2d')!;
        f.forEach((x, i) => {
          const one = document.createElement('canvas');
          draw(one, x, n, scale);
          g.drawImage(one, i * n * scale, 0);
        });
      }
      await saveAs(await canvasBlob(c), kind === 'png' ? 'Pixel art.png' : 'Sprite sheet.png', 'pictures');
    }
    setAsking(null);
  };
  const used = [...new Set(art.frames.flat())].filter((c) => c && !PALETTE.includes(c)).slice(0, 16);
  return (
    <div className="flex h-full flex-col">
      <Toolbar>
        <Button
          tone="ghost"
          aria-label="New"
          icon={<FilePlus2 size={16} />}
          onClick={() => setAsking('new')}
        />
        <Button
          tone="ghost"
          aria-label="Open"
          icon={<FolderOpen size={16} />}
          onClick={() => void doc.openPicker(['.bpix'])}
        />
        <Button tone="ghost" aria-label="Save" icon={<Save size={16} />} onClick={() => void doc.save()} />
        <Button
          tone="ghost"
          aria-label="Export"
          icon={<Download size={16} />}
          onClick={() => setAsking('export')}
        />
        <Divider />
        <Button
          tone="ghost"
          aria-label="Undo"
          disabled={!past.current.length}
          icon={<Undo2 size={16} />}
          onClick={undo}
        />
        <Button
          tone="ghost"
          aria-label="Redo"
          disabled={!future.current.length}
          icon={<Redo2 size={16} />}
          onClick={redo}
        />
        <Divider />
        {TOOLS.map(([t, name, Icon, k]) => (
          <Button
            key={t}
            tone="ghost"
            aria-label={name}
            title={`${name} (${k.toUpperCase()})`}
            pressed={tool === t}
            icon={<Icon size={16} />}
            onClick={() => setTool(t)}
          />
        ))}
        <Divider />
        <Button
          tone="ghost"
          aria-label="Mirror drawing"
          pressed={mirror}
          icon={<FlipHorizontal2 size={16} />}
          onClick={() => setMirror(!mirror)}
        />
        <Button
          tone="ghost"
          aria-label="Grid"
          pressed={grid}
          icon={<Grid3x3 size={16} />}
          onClick={() => setGrid(!grid)}
        />
        <Button
          tone="ghost"
          aria-label="Show previous frame"
          pressed={onion}
          icon={<Layers size={16} />}
          onClick={() => setOnion(!onion)}
        />
        <Spacer />
        <span className="text-sm whitespace-nowrap text-muted">
          {n} × {n}
        </span>
      </Toolbar>
      <div className="flex min-h-0 flex-1 flex-col @xl:flex-row">
        <div
          className="grid min-h-0 min-w-0 flex-1 place-items-center bg-raised p-3"
          style={{ containerType: 'size' }}
        >
          <canvas
            ref={board}
            role="application"
            tabIndex={0}
            aria-label={`Pixel canvas, ${n} by ${n}. ${cursor !== null ? `Row ${Math.floor(cursor / n) + 1}, column ${(cursor % n) + 1}` : 'Arrows to move, Enter to draw'}`}
            className="touch-none shadow-sm outline-offset-4 [image-rendering:pixelated]"
            style={{
              width: 'min(100cqw, 100cqh)',
              height: 'min(100cqw, 100cqh)',
              cursor: 'crosshair',
              background: `repeating-conic-gradient(#e9edec 0 25%, #fff 0 50%) 0 0 / ${200 / n}% ${200 / n}%`,
            }}
            onBlur={() => setCursor(null)}
            onKeyDown={(e) => {
              const d = { ArrowUp: -n, ArrowDown: n, ArrowLeft: -1, ArrowRight: 1 }[e.key];
              if (d !== undefined) {
                const c = cursor ?? Math.floor((n * n + n) / 2) - d;
                const to = c + d;
                if (to >= 0 && to < n * n && (Math.abs(d) > 1 || Math.floor(to / n) === Math.floor(c / n)))
                  setCursor(to);
              } else if (e.key === 'Enter' && cursor !== null) act(cursor);
              else return;
              e.preventDefault();
            }}
            onPointerDown={(e) => {
              if (e.button) return;
              const i = cell(e);
              if (i === null) return;
              setPlay(false);
              setCursor(null);
              e.currentTarget.setPointerCapture(e.pointerId);
              if (tool === 'line') return setPreview({ from: i, to: i });
              if (tool === 'pencil' || tool === 'eraser') stroke.current = { last: i, before: art };
              act(i);
            }}
            onPointerMove={(e) => {
              const i = cell(e);
              if (i === null) return;
              if (drawing.current) return setPreview({ ...drawing.current, to: i });
              const s = stroke.current;
              if (!s || i === s.last) return;
              const path = line(s.last, i, n);
              s.last = i;
              setArt((a) => ({
                ...a,
                frames: a.frames.map((f, k) => (k === at ? paint(f, n, path, ink, mirror) : f)),
              }));
            }}
            onPointerUp={() => {
              stroke.current = null;
              const preview = drawing.current;
              if (preview)
                (remember(art), setFrame(paint(frame, n, line(preview.from, preview.to, n), color, mirror)));
              setPreview(null);
            }}
          />
        </div>
        <div className="flex-none border-line bg-sunken p-3 @max-xl:border-t @xl:w-44 @xl:border-s">
          <div className="grid grid-cols-8 gap-1.5 @xl:grid-cols-4">
            {[...PALETTE, ...used].map((c) => (
              <button
                key={c}
                type="button"
                aria-label={`Colour ${c}`}
                aria-pressed={c === color}
                className="aspect-square rounded-[5px] border border-black/20 aria-pressed:outline-3 aria-pressed:outline-offset-1 aria-pressed:outline-accent"
                style={{ background: c }}
                onClick={() => (setColor(c), (tool === 'eraser' || tool === 'pick') && setTool('pencil'))}
              />
            ))}
          </div>
          <label className="mt-3 flex items-center justify-between gap-2 text-sm">
            Any colour
            <input
              type="color"
              className="field w-14 p-1!"
              value={color}
              onChange={(e) => setColor(e.target.value)}
            />
          </label>
        </div>
      </div>
      <div className="flex flex-none items-center gap-2 overflow-x-auto border-t border-line bg-sunken p-2">
        <Button
          aria-label={play ? 'Pause animation' : 'Play animation'}
          disabled={art.frames.length < 2}
          icon={play ? <Pause size={15} /> : <Play size={15} />}
          onClick={() => setPlay(!play)}
        />
        <Slider
          className="w-28 shrink-0"
          label="Speed"
          value={fps}
          min={1}
          max={24}
          onChange={setFps}
          format={(v) => `${v} fps`}
        />
        {art.frames.map((f, i) => (
          <Thumb key={i} f={f} n={n} i={i} on={i === at} pick={() => (setPlay(false), setAt(i))} />
        ))}
        <Button
          aria-label="New frame"
          icon={<Plus size={15} />}
          onClick={() => (
            commit({
              ...art,
              frames: [...art.frames.slice(0, at + 1), empty(n), ...art.frames.slice(at + 1)],
            }),
            setAt(at + 1)
          )}
        />
        <Button
          aria-label="Duplicate frame"
          icon={<Copy size={15} />}
          onClick={() => (
            commit({ ...art, frames: [...art.frames.slice(0, at + 1), frame, ...art.frames.slice(at + 1)] }),
            setAt(at + 1)
          )}
        />
        <Button
          aria-label="Delete frame"
          disabled={art.frames.length < 2}
          icon={<Trash2 size={15} />}
          onClick={() => (
            commit({ ...art, frames: art.frames.filter((_, i) => i !== at) }),
            setAt(Math.max(0, at - 1))
          )}
        />
      </div>
      {asking === 'new' && (
        <Sheet title="New picture" onClose={() => setAsking(null)}>
          <div className="grid grid-cols-3 gap-2">
            {[8, 16, 24, 32, 48, 64].map((s) => (
              <Button
                key={s}
                className="h-14"
                onClick={() =>
                  void doc.reset().then((ok) => {
                    if (!ok) return;
                    past.current = [];
                    future.current = [];
                    setArt({ size: s, frames: [empty(s)] });
                    setAt(0);
                    setAsking(null);
                  })
                }
              >
                {s} × {s}
              </Button>
            ))}
          </div>
        </Sheet>
      )}
      {asking === 'export' && (
        <Sheet title="Export" onClose={() => setAsking(null)}>
          <Field label="Size of one pixel">
            <Segmented
              label="Scale"
              value={scale}
              onChange={setScale}
              options={[1, 4, 8, 16, 24].map((v) => ({ value: v, label: `×${v}` }))}
            />
          </Field>
          <p className="text-sm text-muted">
            {n * scale} × {n * scale} pixels
          </p>
          <Button onClick={() => void file('png')}>This frame as PNG</Button>
          <Button disabled={art.frames.length < 2} onClick={() => void file('gif')}>
            Animation as GIF
          </Button>
          <Button disabled={art.frames.length < 2} onClick={() => void file('sheet')}>
            All frames in one PNG
          </Button>
        </Sheet>
      )}
    </div>
  );
}
function Thumb({ f, n, i, on, pick }: { f: Frame; n: number; i: number; on: boolean; pick: () => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => draw(ref.current!, f, n, 1), [f, n]);
  return (
    <button
      type="button"
      aria-label={`Frame ${i + 1}`}
      aria-pressed={on}
      className={cx('size-12 shrink-0 rounded-ui border-2 bg-white', on ? 'border-accent' : 'border-line')}
      onClick={pick}
    >
      <canvas ref={ref} className="size-full [image-rendering:pixelated]" />
    </button>
  );
}
