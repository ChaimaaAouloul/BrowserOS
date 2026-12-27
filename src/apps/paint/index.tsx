// i18n: list
import { tr } from '@/i18n';
import {
  Brush,
  Circle,
  Download,
  Eraser,
  Eye,
  EyeOff,
  FilePlus,
  FolderOpen,
  Minus,
  MoveUpRight,
  PaintBucket,
  Pencil,
  Pipette,
  Plus,
  Redo2,
  Save,
  Square,
  SprayCan,
  Trash2,
  Type,
  Undo2,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { unlock } from '@/os/achievements';
import {
  askConfirm,
  askText,
  canvasBlob,
  cx,
  loadImage,
  openMenu,
  saveAs,
  setSettingsWallpaper,
  toastError,
  uid,
  useDocument,
  useKeys,
  useShortcut,
  type FsNode,
} from '@/os/sdk';
import { textDir } from '@/os/util';
import { Button, Divider, Loading, Slider, Spacer, Toolbar } from '@/ui';
import { floodFill } from './fill';

type Tool =
  'brush' | 'pencil' | 'spray' | 'eraser' | 'fill' | 'line' | 'arrow' | 'rect' | 'ellipse' | 'text' | 'pick';
interface Layer {
  id: string;
  name: string;
  visible: boolean;
  opacity: number;
  canvas: HTMLCanvasElement;
}
const TOOLS: [Tool, typeof Brush, string, string][] = [
  ['brush', Brush, 'Brush', 'b'],
  ['pencil', Pencil, 'Pencil', 'p'],
  ['spray', SprayCan, 'Spray', 's'],
  ['eraser', Eraser, 'Eraser', 'e'],
  ['fill', PaintBucket, 'Fill', 'f'],
  ['line', Minus, 'Line', 'l'],
  ['arrow', MoveUpRight, 'Arrow', 'a'],
  ['rect', Square, 'Rectangle', 'r'],
  ['ellipse', Circle, 'Ellipse', 'o'],
  ['text', Type, 'Text', 't'],
  ['pick', Pipette, 'Pick a colour', 'i'],
];
const COLORS = [
  '#14262b',
  '#7d8a8e',
  '#ffffff',
  '#b3392f',
  '#e8613c',
  '#f2b33d',
  '#f7e08a',
  '#4c9a6a',
  '#a4c96b',
  '#0f6b6f',
  '#4f9fc4',
  '#2b5fa8',
  '#7c5c9c',
  '#d98a8f',
  '#7a4a32',
  '#e6d3ad',
];
const blank = (w: number, h: number, fill?: string) => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  if (fill) {
    const g = c.getContext('2d')!;
    g.fillStyle = fill;
    g.fillRect(0, 0, w, h);
  }
  return c;
};
const ctx = (c: HTMLCanvasElement) => c.getContext('2d', { willReadFrequently: true })!;

export default function Paint() {
  const [dim, setDim] = useState({ w: 1200, h: 800 });
  const [layers, setLayers] = useState<Layer[]>(() => [
    { id: uid(), name: 'Background', visible: true, opacity: 1, canvas: blank(1200, 800, '#ffffff') },
  ]);
  const [active, setActive] = useState(0);
  const [tool, setTool] = useState<Tool>('brush');
  const [color, setColor] = useState(COLORS[0]);
  const [size, setSize] = useState(8);
  const [solid, setSolid] = useState(false);
  const [panel, setPanel] = useState(false);
  const [, redraw] = useState(0);
  const view = useRef<HTMLCanvasElement>(null);
  const undo = useRef<{ layer: string; data: ImageData }[]>([]);
  const redo = useRef<{ layer: string; data: ImageData }[]>([]);
  const stroke = useRef<{
    x: number;
    y: number;
    sx: number;
    sy: number;
    before: ImageData;
    p: number;
  } | null>(null);
  const layer = layers[Math.min(active, layers.length - 1)];

  const composite = useCallback(() => {
    const c = view.current;
    if (!c) return;
    const g = c.getContext('2d')!;
    g.clearRect(0, 0, c.width, c.height);
    for (const l of layers) {
      if (!l.visible) continue;
      g.globalAlpha = l.opacity;
      g.drawImage(l.canvas, 0, 0);
    }
    g.globalAlpha = 1;
  }, [layers]);
  useEffect(composite);

  const flat = () => {
    const c = blank(dim.w, dim.h);
    const g = ctx(c);
    for (const l of layers) if (l.visible) ((g.globalAlpha = l.opacity), g.drawImage(l.canvas, 0, 0));
    return c;
  };
  const reset = (w: number, h: number, ls: Layer[]) => {
    undo.current = [];
    redo.current = [];
    setDim({ w, h });
    setLayers(ls);
    setActive(ls.length - 1);
  };
  const doc = useDocument({
    ext: '.bpaint',
    folder: 'pictures',
    untitled: 'Untitled painting',
    load: async (b, n: FsNode) => {
      if (!n.name.endsWith('.bpaint')) {
        const img = await loadImage(b);
        const k = Math.min(1, 4000 / Math.max(img.naturalWidth, img.naturalHeight));
        const [w, h] = [
          Math.max(1, Math.round((img.naturalWidth || 800) * k)),
          Math.max(1, Math.round((img.naturalHeight || 600) * k)),
        ];
        const c = blank(w, h);
        ctx(c).drawImage(img, 0, 0, w, h);
        return reset(w, h, [{ id: uid(), name: 'Picture', visible: true, opacity: 1, canvas: c }]);
      }
      const d = JSON.parse(await b.text());
      if (
        d.format !== 'browseros-paint' ||
        !(d.w > 0 && d.w <= 4000 && d.h > 0 && d.h <= 4000) ||
        !Array.isArray(d.layers)
      )
        throw new Error('This painting is damaged or in another format.');
      const ls: Layer[] = [];
      for (const l of d.layers.slice(0, 20)) {
        if (!String(l.src).startsWith('data:image/png;')) continue;
        const c = blank(d.w, d.h);
        ctx(c).drawImage(await loadImage(String(l.src)), 0, 0);
        ls.push({
          id: uid(),
          name: String(l.name).slice(0, 40),
          visible: !!l.visible,
          opacity: Math.max(0, Math.min(1, +l.opacity || 0)),
          canvas: c,
        });
      }
      if (!ls.length) throw new Error('This painting has no layers.');
      reset(d.w, d.h, ls);
    },
    serialize: async () => {
      unlock('artist');
      const n = doc.node?.name ?? '';
      if (/\.(png|jpe?g|webp)$/i.test(n))
        return canvasBlob(
          flat(),
          n.endsWith('png') ? 'image/png' : n.endsWith('webp') ? 'image/webp' : 'image/jpeg',
          0.92,
        );
      return JSON.stringify({
        format: 'browseros-paint',
        version: 1,
        ...dim,
        layers: layers.map((l) => ({
          name: l.name,
          visible: l.visible,
          opacity: l.opacity,
          src: l.canvas.toDataURL('image/png'),
        })),
      });
    },
  });

  const snapshot = () => ctx(layer.canvas).getImageData(0, 0, dim.w, dim.h);
  const remember = (data: ImageData) => {
    undo.current.push({ layer: layer.id, data });
    // Full-canvas snapshots are heavy: keep history within about 200 MB.
    while (undo.current.length > Math.max(5, Math.floor(200e6 / (dim.w * dim.h * 4)))) undo.current.shift();
    redo.current = [];
    doc.touch();
    redraw((n) => n + 1);
  };
  const swap = (from: typeof undo, to: typeof undo) => {
    const s = from.current.pop();
    const l = s && layers.find((x) => x.id === s.layer);
    if (!s || !l) return;
    const g = ctx(l.canvas);
    to.current.push({ layer: l.id, data: g.getImageData(0, 0, dim.w, dim.h) });
    g.putImageData(s.data, 0, 0);
    doc.touch();
    redraw((n) => n + 1);
  };
  useShortcut('z', (e) => (e.shiftKey ? swap(redo, undo) : swap(undo, redo)));
  useShortcut('y', () => swap(redo, undo));
  useKeys((e) => {
    const t = TOOLS.find((x) => x[3] === e.key.toLowerCase());
    if (t) setTool(t[0]);
    else if (e.key === '[') setSize((s) => Math.max(1, s - 2));
    else if (e.key === ']') setSize((s) => Math.min(120, s + 2));
  });

  const at = (e: { clientX: number; clientY: number }) => {
    const r = view.current!.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * dim.w, y: ((e.clientY - r.top) / r.height) * dim.h };
  };
  const setup = (g: CanvasRenderingContext2D) => {
    g.strokeStyle = g.fillStyle = color;
    g.lineWidth = size;
    g.lineCap = g.lineJoin = 'round';
    g.globalCompositeOperation = tool === 'eraser' ? 'destination-out' : 'source-over';
  };
  const dab = (x0: number, y0: number, x: number, y: number, pressure: number) => {
    const g = ctx(layer.canvas);
    g.save();
    setup(g);
    if (tool === 'spray') {
      const n = Math.ceil(size * 1.6);
      for (let i = 0; i < n; i++) {
        const a = Math.random() * 7;
        const r = size * 1.6 * Math.sqrt(Math.random());
        g.fillRect(x + Math.cos(a) * r, y + Math.sin(a) * r, 1.4, 1.4);
      }
    } else {
      g.lineWidth = tool === 'pencil' ? Math.max(1, size / 4) : size * (0.35 + 0.65 * pressure);
      g.beginPath();
      g.moveTo(x0, y0);
      g.lineTo(x + 0.01, y);
      g.stroke();
    }
    g.restore();
  };
  const shape = (x: number, y: number, even: boolean) => {
    const s = stroke.current!;
    const g = ctx(layer.canvas);
    g.putImageData(s.before, 0, 0);
    g.save();
    setup(g);
    let [dx, dy] = [x - s.sx, y - s.sy];
    if (even && (tool === 'rect' || tool === 'ellipse')) {
      const m = Math.max(Math.abs(dx), Math.abs(dy));
      dx = m * Math.sign(dx || 1);
      dy = m * Math.sign(dy || 1);
    } else if (even) {
      const a = (Math.round(Math.atan2(dy, dx) / (Math.PI / 12)) * Math.PI) / 12;
      const l = Math.hypot(dx, dy);
      dx = Math.cos(a) * l;
      dy = Math.sin(a) * l;
    }
    g.beginPath();
    if (tool === 'rect') g.rect(s.sx, s.sy, dx, dy);
    else if (tool === 'ellipse')
      g.ellipse(s.sx + dx / 2, s.sy + dy / 2, Math.abs(dx / 2), Math.abs(dy / 2), 0, 0, 7);
    else {
      g.moveTo(s.sx, s.sy);
      g.lineTo(s.sx + dx, s.sy + dy);
      if (tool === 'arrow') {
        const a = Math.atan2(dy, dx);
        const l = Math.max(12, size * 3);
        for (const k of [-0.5, 0.5]) {
          g.moveTo(s.sx + dx, s.sy + dy);
          g.lineTo(s.sx + dx - Math.cos(a + k) * l, s.sy + dy - Math.sin(a + k) * l);
        }
      }
    }
    solid && (tool === 'rect' || tool === 'ellipse') ? g.fill() : g.stroke();
    g.restore();
  };

  const down = async (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.button !== 0) return;
    const { x, y } = at(e);
    if (tool === 'pick' || e.altKey) {
      const [r, g, b, a] = view
        .current!.getContext('2d')!
        .getImageData(Math.floor(x), Math.floor(y), 1, 1).data;
      if (a) setColor('#' + [r, g, b].map((v) => v.toString(16).padStart(2, '0')).join(''));
      return;
    }
    if (!layer.visible)
      return toastError(new Error(`The layer “${layer.name}” is hidden. Show it to draw on it.`));
    if (tool === 'fill') {
      const img = snapshot();
      const before = new ImageData(new Uint8ClampedArray(img.data), dim.w, dim.h);
      floodFill(img, Math.floor(x), Math.floor(y), color, 36);
      ctx(layer.canvas).putImageData(img, 0, 0);
      return remember(before);
    }
    if (tool === 'text') {
      const text = await askText({ title: 'Add text', ok: 'Add' });
      if (!text) return;
      const before = snapshot();
      const g = ctx(layer.canvas);
      g.save();
      setup(g);
      g.font = `600 ${Math.max(14, size * 5)}px 'Onest Variable', sans-serif`;
      g.textBaseline = 'middle';
      g.textAlign = 'left';
      g.direction = textDir(text);
      g.fillText(text, x, y);
      g.restore();
      return remember(before);
    }
    view.current!.setPointerCapture(e.pointerId);
    stroke.current = { x, y, sx: x, sy: y, before: snapshot(), p: e.pressure || 0.5 };
    if (['brush', 'pencil', 'spray', 'eraser'].includes(tool))
      dab(x, y, x, y, e.pointerType === 'pen' ? e.pressure : 1);
    composite();
  };
  const moveP = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const s = stroke.current;
    if (!s) return;
    const all = e.nativeEvent.getCoalescedEvents?.() ?? [];
    for (const ev of all.length ? all : [e.nativeEvent]) {
      const { x, y } = at(ev);
      if (['brush', 'pencil', 'spray', 'eraser'].includes(tool))
        dab(s.x, s.y, x, y, e.pointerType === 'pen' ? ev.pressure : 1);
      else shape(x, y, e.shiftKey);
      s.x = x;
      s.y = y;
    }
    composite();
  };
  const upP = () => {
    if (!stroke.current) return;
    remember(stroke.current.before);
    stroke.current = null;
  };
  const addLayer = () => {
    setLayers((l) => [
      ...l,
      { id: uid(), name: `Layer ${l.length + 1}`, visible: true, opacity: 1, canvas: blank(dim.w, dim.h) },
    ]);
    setActive(layers.length);
    doc.touch();
  };
  const patch = (i: number, p: Partial<Layer>) => (
    setLayers((l) => l.map((x, k) => (k === i ? { ...x, ...p } : x))),
    doc.touch()
  );
  const shift = (i: number, d: number) => {
    const j = i + d;
    if (j < 0 || j >= layers.length) return;
    const l = [...layers];
    [l[i], l[j]] = [l[j], l[i]];
    setLayers(l);
    setActive(j);
    doc.touch();
  };
  const fresh = async () => {
    if (!(await doc.reset())) return;
    const s = await askText({
      title: 'New painting',
      body: 'Width × height in pixels, up to 4000.',
      value: '1200 x 800',
      ok: 'Create',
    });
    const m = /(\d+)\D+(\d+)/.exec(s ?? '');
    const [w, h] = m ? [+m[1], +m[2]].map((v) => Math.max(16, Math.min(4000, v))) : [1200, 800];
    reset(w, h, [
      { id: uid(), name: 'Background', visible: true, opacity: 1, canvas: blank(w, h, '#ffffff') },
    ]);
  };
  const exportAs = async (type: string, ext: string) => {
    let c = flat();
    if (type === 'image/jpeg') {
      const o = blank(dim.w, dim.h, '#ffffff');
      ctx(o).drawImage(c, 0, 0);
      c = o;
    }
    const n = await saveAs(
      await canvasBlob(c, type, 0.92),
      `${(doc.node?.name ?? 'Painting').replace(/\.\w+$/, '')}.${ext}`,
      'pictures',
    ).catch(toastError);
    if (n) unlock('artist');
    return n || null;
  };
  if (doc.loading) return <Loading what="Opening picture" />;
  return (
    <div className="flex h-full flex-col">
      <Toolbar>
        <Button aria-label="New" icon={<FilePlus size={16} />} onClick={() => void fresh()} />
        <Button
          aria-label="Open"
          icon={<FolderOpen size={16} />}
          onClick={() => void doc.openPicker(['.bpaint', 'image/'])}
        />
        <Button aria-label="Save" icon={<Save size={16} />} onClick={() => void doc.save()} />
        <Button
          icon={<Download size={15} />}
          onClick={(e) => {
            const r = e.currentTarget.getBoundingClientRect();
            openMenu(r.left, r.bottom + 4, [
              { label: 'PNG picture', onClick: () => void exportAs('image/png', 'png') },
              { label: 'JPEG picture', onClick: () => void exportAs('image/jpeg', 'jpg') },
              '-',
              {
                label: 'Use as wallpaper',
                onClick: () => void exportAs('image/png', 'png').then((n) => n && setSettingsWallpaper(n.id)),
              },
            ]);
          }}
        >
          Export
        </Button>
        <Divider />
        <Button
          aria-label="Undo"
          icon={<Undo2 size={16} />}
          disabled={!undo.current.length}
          onClick={() => swap(undo, redo)}
        />
        <Button
          aria-label="Redo"
          icon={<Redo2 size={16} />}
          disabled={!redo.current.length}
          onClick={() => swap(redo, undo)}
        />
        <Spacer />
        {(tool === 'rect' || tool === 'ellipse') && (
          <Button pressed={solid} onClick={() => setSolid(!solid)}>
            Filled
          </Button>
        )}
        <label className="flex shrink-0 items-center gap-2 text-sm">
          Size{' '}
          <input
            type="range"
            min={1}
            max={120}
            value={size}
            onChange={(e) => setSize(+e.target.value)}
            className="w-20 accent-accent @2xl:w-32"
          />
          <output className="w-6 tabular-nums">{size}</output>
        </label>
        <Button pressed={panel} onClick={() => setPanel(!panel)}>
          Layers
        </Button>
      </Toolbar>
      <div className="flex min-h-0 flex-1 flex-col @xl:flex-row">
        <div className="flex flex-none gap-1 overflow-x-auto border-line bg-sunken p-1.5 @xl:w-[5.2rem] @xl:flex-wrap @xl:content-start @xl:border-e">
          {TOOLS.map(([id, Icon, name, key]) => (
            <Button
              key={id}
              aria-label={tr(name)}
              title={`${tr(name)} (${key.toUpperCase()})`}
              pressed={tool === id}
              icon={<Icon size={17} />}
              onClick={() => setTool(id)}
            />
          ))}
        </div>
        <div
          className="grid min-h-0 min-w-0 flex-1 place-items-center overflow-hidden bg-raised p-3"
          style={{ containerType: 'size' }}
        >
          <canvas
            ref={view}
            width={dim.w}
            height={dim.h}
            aria-label="Drawing area"
            className="touch-none shadow-lg"
            style={{
              width: `min(100cqw, ${(100 * dim.w) / dim.h}cqh)`,
              aspectRatio: `${dim.w} / ${dim.h}`,
              cursor: tool === 'pick' ? 'copy' : 'crosshair',
              background: 'repeating-conic-gradient(#d9d9d9 0 25%, #fff 0 50%) 0 0 / 16px 16px',
            }}
            onPointerDown={(e) => void down(e)}
            onPointerMove={moveP}
            onPointerUp={upP}
            onPointerCancel={upP}
          />
        </div>
        {panel && (
          <aside
            className="max-h-48 w-full flex-none overflow-y-auto border-line bg-sunken p-2 @xl:max-h-none @xl:w-52 @xl:border-s"
            aria-label="Layers"
          >
            <div className="mb-2 flex items-center justify-between">
              <h2 className="text-sm font-semibold">Layers</h2>
              <Button aria-label="Add layer" icon={<Plus size={16} />} onClick={addLayer} />
            </div>
            {layers
              .map((l, i) => (
                <div key={l.id} className={cx('mb-1 rounded-ui p-1', i === active && 'bg-tint')}>
                  <div className="flex items-center gap-1">
                    <Button
                      tone="ghost"
                      aria-label={l.visible ? 'Hide' : 'Show'}
                      icon={l.visible ? <Eye size={15} /> : <EyeOff size={15} />}
                      onClick={() => patch(i, { visible: !l.visible })}
                    />
                    <button
                      type="button"
                      className="min-w-0 flex-1 truncate text-start text-sm"
                      onClick={() => setActive(i)}
                      onDoubleClick={() =>
                        void askText({ title: 'Layer name', value: l.name }).then(
                          (n) => n && patch(i, { name: n }),
                        )
                      }
                    >
                      {l.name}
                    </button>
                  </div>
                  {i === active && (
                    <>
                      <Slider
                        label="Opacity"
                        value={Math.round(l.opacity * 100)}
                        min={0}
                        max={100}
                        format={(v) => `${v}%`}
                        onChange={(v) => patch(i, { opacity: v / 100 })}
                        className="px-1"
                      />
                      <div className="flex gap-1">
                        <Button
                          className="flex-1"
                          disabled={i === layers.length - 1}
                          onClick={() => shift(i, 1)}
                        >
                          Up
                        </Button>
                        <Button className="flex-1" disabled={i === 0} onClick={() => shift(i, -1)}>
                          Down
                        </Button>
                        <Button
                          aria-label="Delete layer"
                          disabled={layers.length === 1}
                          icon={<Trash2 size={15} />}
                          onClick={async () => {
                            if (
                              !(await askConfirm({
                                title: `Delete “${l.name}”?`,
                                ok: 'Delete layer',
                                danger: true,
                              }))
                            )
                              return;
                            setLayers((x) => x.filter((_, k) => k !== i));
                            setActive(Math.max(0, i - 1));
                            doc.touch();
                          }}
                        />
                      </div>
                    </>
                  )}
                </div>
              ))
              .reverse()}
          </aside>
        )}
      </div>
      <div className="flex flex-none items-center gap-1.5 overflow-x-auto border-t border-line bg-sunken p-2">
        <label
          className="relative size-9 shrink-0 overflow-hidden rounded-ui border-2 border-fg"
          style={{ background: color }}
          title="Custom colour"
        >
          <input
            type="color"
            aria-label="Custom colour"
            className="absolute inset-0 size-full cursor-pointer opacity-0"
            value={color}
            onChange={(e) => setColor(e.target.value)}
          />
        </label>
        {COLORS.map((c) => (
          <button
            type="button"
            key={c}
            aria-label={`Colour ${c}`}
            aria-pressed={color === c}
            className={cx(
              'size-7 shrink-0 rounded-[calc(var(--radius)*0.7)] border border-line pointer-coarse:size-9',
              color === c && 'outline-2 outline-offset-1 outline-accent',
            )}
            style={{ background: c }}
            onClick={() => setColor(c)}
          />
        ))}
        <Spacer />
        <span className="pe-1 text-xs whitespace-nowrap text-muted">
          {dim.w} × {dim.h}
        </span>
      </div>
    </div>
  );
}
