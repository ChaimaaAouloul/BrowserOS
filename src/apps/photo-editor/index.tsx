// i18n: values
import {
  Contrast,
  FlipHorizontal2,
  FlipVertical2,
  FolderOpen,
  ImagePlus,
  Redo2,
  RotateCw,
  Save,
  Undo2,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import {
  canvasBlob,
  cx,
  fs,
  loadImage,
  pickOne,
  saveAs,
  splitName,
  toast,
  toastError,
  useCanvasSize,
  useShortcut,
  useUnsaved,
  useWindow,
  type FsNode,
} from '@/os/sdk';
import { Button, Divider, Empty, Segmented, Slider, Spacer, Toolbar } from '@/ui';
import { adjust, FILTERS, PLAIN, shape, turned, ZERO, type Adjust, type Shape } from './engine';

interface Edit {
  a: Adjust;
  s: Shape;
  filter: string;
}
const START: Edit = { a: ZERO, s: PLAIN, filter: 'Original' };
const LABELS: [keyof Adjust, string, number][] = [
  ['light', 'Light', -100],
  ['contrast', 'Contrast', -100],
  ['shadows', 'Shadows', -100],
  ['highlights', 'Highlights', -100],
  ['color', 'Colour', -100],
  ['warmth', 'Warmth', -100],
  ['tint', 'Green to pink', -100],
  ['fade', 'Fade', 0],
  ['sharp', 'Sharpen', 0],
  ['blur', 'Blur', 0],
  ['vignette', 'Dark corners', 0],
  ['grain', 'Grain', 0],
  ['mono', 'Black and white', 0],
];
const RATIOS: [string, number | null][] = [
  ['Free', null],
  ['1:1', 1],
  ['4:3', 4 / 3],
  ['3:4', 3 / 4],
  ['16:9', 16 / 9],
  ['9:16', 9 / 16],
];
type Tab = 'filters' | 'adjust' | 'crop';
export default function PhotoEditor() {
  const win = useWindow();
  const [node, setNode] = useState<FsNode | null>(null);
  const [img, setImg] = useState<HTMLCanvasElement | null>(null);
  const [edit, setEdit] = useState<Edit>(START);
  const [saved, setSaved] = useState<Edit | null>(null);
  const [tab, setTab] = useState<Tab>('filters');
  const [ratio, setRatio] = useState('Free');
  const [compare, setCompare] = useState(false);
  const [busy, setBusy] = useState(false);
  const past = useRef<Edit[]>([]);
  const future = useRef<Edit[]>([]);
  const view = useRef<HTMLCanvasElement>(null);
  const area = useCanvasSize(view);
  const { a, s } = edit;
  const open = async (id: string) => {
    try {
      const n = fs.getNode(id);
      if (!n) return;
      const i = await loadImage(await fs.readBlob(id));
      const [w, h] = [i.naturalWidth || 1200, i.naturalHeight || 900];
      // Browsers refuse very large canvases: stay under 40 megapixels.
      const k = Math.min(1, Math.sqrt(40e6 / (w * h)));
      const c = document.createElement('canvas');
      c.width = Math.round(w * k);
      c.height = Math.round(h * k);
      c.getContext('2d')!.drawImage(i, 0, 0, c.width, c.height);
      if (k < 1) toast('This very large picture was reduced to 40 megapixels');
      past.current = [];
      future.current = [];
      setEdit(START);
      setImg(c);
      setNode(n);
      win.setTitle(n.name);
    } catch (e) {
      toastError(e);
    }
  };
  const openRef = useRef(open);
  openRef.current = open;
  useEffect(() => {
    if (win.params.fileId) void openRef.current(win.params.fileId);
  }, [win.params.fileId]);
  /** `group` merges the many small changes of one slider drag into a single undo step. */
  const group = useRef<string | null>(null);
  const change = (p: Partial<Edit>, key: string | null = null) => {
    if (!key || group.current !== key) past.current = [...past.current.slice(-80), edit];
    group.current = key;
    future.current = [];
    setEdit({ ...edit, ...p });
  };
  const undo = () => {
    const p = past.current.pop();
    if (p) (future.current.push(edit), setEdit(p), (group.current = null));
  };
  const redo = () => {
    const p = future.current.pop();
    if (p) (past.current.push(edit), setEdit(p), (group.current = null));
  };
  useShortcut('z', (e) => (e.shiftKey ? redo() : undo()));
  useShortcut('s', () => void save());
  const cropping = tab === 'crop';
  const [fit, setFit] = useState({ w: 0, h: 0 });
  useEffect(() => {
    if (!img || !area.w) return;
    const h = requestAnimationFrame(() => {
      const c = shape(img, s, Math.min(1500, Math.max(area.w, area.h) * area.dpr), !cropping);
      if (!compare) {
        const g = c.getContext('2d', { willReadFrequently: true })!;
        const d = g.getImageData(0, 0, c.width, c.height);
        adjust(d.data, c.width, c.height, a);
        g.putImageData(d, 0, 0);
      }
      const v = view.current;
      if (!v) return;
      v.width = c.width;
      v.height = c.height;
      v.getContext('2d')!.drawImage(c, 0, 0);
      const k = Math.min((area.w - 24) / c.width, (area.h - 24) / c.height);
      setFit({ w: c.width * k, h: c.height * k });
    });
    return () => cancelAnimationFrame(h);
  }, [img, a, s, area, compare, cropping]);
  const save = async (): Promise<boolean> => {
    if (!img || !node) return true;
    let done = false;
    setBusy(true);
    try {
      await new Promise((r) => setTimeout(r, 30));
      const c = shape(img, s, 1e9, true);
      const g = c.getContext('2d', { willReadFrequently: true })!;
      const d = g.getImageData(0, 0, c.width, c.height);
      adjust(d.data, c.width, c.height, a);
      g.putImageData(d, 0, 0);
      const jpg = node.mime === 'image/jpeg';
      done = !!(await saveAs(
        await canvasBlob(c, jpg ? 'image/jpeg' : 'image/png', 0.93),
        `${splitName(node.name)[0]} edited${jpg ? '.jpg' : '.png'}`,
        'pictures',
      ));
      if (done) setSaved(edit);
    } catch (e) {
      toastError(e);
    }
    setBusy(false);
    return done;
  };
  const leave = useUnsaved(!!img && edit !== START && edit !== saved, node?.name ?? '', save);
  const setRatioTo = (name: string) => {
    setRatio(name);
    const r = RATIOS.find((x) => x[0] === name)![1];
    if (!r || !img) return;
    const [w, h] = turned(img.width, img.height, s);
    const k = r / (w / h);
    const [cw, ch] = k > 1 ? [1, 1 / k] : [k, 1];
    change({ s: { ...s, crop: { x: (1 - cw) / 2, y: (1 - ch) / 2, w: cw, h: ch } } });
  };
  const pick = async () => {
    if (!(await leave())) return;
    const n = await pickOne(['image/']);
    if (n) win.setParams({ fileId: n.id });
  };
  if (!img)
    return (
      <Empty title="Bring out the best in a photo">
        Filters, light, colour, crop and straighten. Your original is never changed.
        <Button tone="primary" icon={<ImagePlus size={16} />} onClick={() => void pick()}>
          Choose a picture
        </Button>
      </Empty>
    );
  return (
    <div className="flex h-full flex-col">
      <Toolbar>
        <Button tone="ghost" aria-label="Open" icon={<FolderOpen size={16} />} onClick={() => void pick()} />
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
        <Button disabled={edit === START} onClick={() => (change(START), setRatio('Free'))}>
          Start over
        </Button>
        <Spacer />
        <Button
          icon={<Contrast size={16} />}
          pressed={compare}
          title="Show the picture before your changes"
          onClick={() => setCompare(!compare)}
        >
          Before
        </Button>
        <Button tone="primary" icon={<Save size={16} />} disabled={busy} onClick={() => void save()}>
          {busy ? 'Saving…' : 'Save a copy'}
        </Button>
      </Toolbar>
      <div className="flex min-h-0 flex-1 flex-col @2xl:flex-row">
        <div className="relative grid min-h-0 min-w-0 flex-1 place-items-center overflow-hidden bg-[#20282c]">
          <canvas
            ref={view}
            role="img"
            aria-label={`${node?.name}, ${edit.filter} filter`}
            style={{ width: fit.w, height: fit.h }}
          />
          {cropping && fit.w > 0 && (
            <CropBox
              fit={fit}
              crop={s.crop}
              ratio={RATIOS.find((r) => r[0] === ratio)![1]}
              onChange={(crop) => change({ s: { ...s, crop } }, 'crop')}
              onEnd={() => (group.current = null)}
            />
          )}
        </div>
        <div className="grid flex-none grid-cols-1 content-start gap-4 overflow-y-auto border-line bg-sunken p-3 @max-2xl:max-h-[44%] @max-2xl:border-t @2xl:w-64 @2xl:border-s">
          <Segmented<Tab>
            label="Tools"
            value={tab}
            onChange={setTab}
            options={[
              { value: 'filters', label: 'Filters' },
              { value: 'adjust', label: 'Adjust' },
              { value: 'crop', label: 'Crop' },
            ]}
          />
          {tab === 'filters' && (
            <div className="grid grid-cols-4 gap-2 @2xl:grid-cols-2">
              {Object.entries(FILTERS).map(([name, f]) => (
                <FilterThumb
                  key={name}
                  img={img}
                  s={s}
                  a={{ ...ZERO, ...f }}
                  name={name}
                  on={edit.filter === name}
                  pick={() => change({ a: { ...ZERO, ...f }, filter: name })}
                />
              ))}
            </div>
          )}
          {tab === 'adjust' && (
            <div className="grid gap-1" onPointerUp={() => (group.current = null)}>
              {LABELS.map(([k, label, min]) => (
                <Slider
                  key={k}
                  label={label}
                  min={min}
                  max={100}
                  value={a[k]}
                  onChange={(v) => change({ a: { ...a, [k]: v } }, k)}
                />
              ))}
            </div>
          )}
          {tab === 'crop' && (
            <>
              <div className="grid grid-cols-3 gap-1.5">
                {RATIOS.map(([n]) => (
                  <Button key={n} pressed={ratio === n} onClick={() => setRatioTo(n)}>
                    {n}
                  </Button>
                ))}
              </div>
              <Slider
                label="Straighten"
                min={-15}
                max={15}
                step={0.5}
                value={s.tilt}
                onChange={(tilt) => change({ s: { ...s, tilt } }, 'tilt')}
                format={(v) => `${v}°`}
              />
              <div className="grid grid-cols-3 gap-1.5">
                <Button
                  aria-label="Turn right"
                  icon={<RotateCw size={16} />}
                  className="w-full!"
                  onClick={() => (
                    setRatio('Free'),
                    change({ s: { ...s, turn: (s.turn + 1) % 4, crop: PLAIN.crop } })
                  )}
                />
                <Button
                  aria-label="Mirror"
                  icon={<FlipHorizontal2 size={16} />}
                  className="w-full!"
                  onClick={() => change({ s: { ...s, flipX: !s.flipX } })}
                />
                <Button
                  aria-label="Flip upside down"
                  icon={<FlipVertical2 size={16} />}
                  className="w-full!"
                  onClick={() => change({ s: { ...s, flipY: !s.flipY } })}
                />
              </div>
              <p className="text-sm text-muted">
                {turned(img.width, img.height, s)
                  .map((v, i) => Math.round(v * (i ? s.crop.h : s.crop.w)))
                  .join(' × ')}{' '}
                pixels
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
function FilterThumb({
  img,
  s,
  a,
  name,
  on,
  pick,
}: {
  img: HTMLCanvasElement;
  s: Shape;
  a: Adjust;
  name: string;
  on: boolean;
  pick: () => void;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const key = JSON.stringify(a);
  useEffect(() => {
    const src = shape(img, s, 160, true);
    const c = ref.current!;
    c.width = src.width;
    c.height = src.height;
    const g = src.getContext('2d', { willReadFrequently: true })!;
    const d = g.getImageData(0, 0, src.width, src.height);
    adjust(d.data, src.width, src.height, JSON.parse(key) as Adjust);
    c.getContext('2d')!.putImageData(d, 0, 0);
  }, [img, s, key]);
  return (
    <button type="button" aria-pressed={on} className="grid gap-1 text-xs" onClick={() => void pick()}>
      <canvas
        ref={ref}
        aria-hidden
        className={cx(
          'aspect-4/3 w-full rounded-ui object-cover',
          on && 'outline-3 outline-offset-1 outline-accent',
        )}
      />
      {name}
    </button>
  );
}
type Rect = Shape['crop'];
function CropBox({
  fit,
  crop,
  ratio,
  onChange,
  onEnd,
}: {
  fit: { w: number; h: number };
  crop: Rect;
  ratio: number | null;
  onChange: (r: Rect) => void;
  onEnd: () => void;
}) {
  const from = useRef<{ x: number; y: number; r: Rect; dx: number; dy: number } | null>(null);
  const start = (e: React.PointerEvent, dx: number, dy: number) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    from.current = { x: e.clientX, y: e.clientY, r: crop, dx, dy };
  };
  const move = (e: React.PointerEvent) => {
    const f = from.current;
    if (!f) return;
    e.stopPropagation();
    const mx = (e.clientX - f.x) / fit.w;
    const my = (e.clientY - f.y) / fit.h;
    if (!f.dx) {
      return onChange({
        ...f.r,
        x: Math.max(0, Math.min(1 - f.r.w, f.r.x + mx)),
        y: Math.max(0, Math.min(1 - f.r.h, f.r.y + my)),
      });
    }
    // The opposite corner stays in place.
    const ax = f.dx > 0 ? f.r.x : f.r.x + f.r.w;
    const ay = f.dy > 0 ? f.r.y : f.r.y + f.r.h;
    const maxW = f.dx > 0 ? 1 - ax : ax;
    const maxH = f.dy > 0 ? 1 - ay : ay;
    let w = Math.max(0.06, Math.min(maxW, f.r.w + mx * f.dx));
    let h = Math.max(0.06, Math.min(maxH, f.r.h + my * f.dy));
    if (ratio) {
      const k = (ratio * fit.h) / fit.w;
      h = w / k;
      if (h > maxH) ((h = maxH), (w = h * k));
    }
    onChange({ x: f.dx > 0 ? ax : ax - w, y: f.dy > 0 ? ay : ay - h, w, h });
  };
  const end = () => ((from.current = null), onEnd());
  return (
    <div className="absolute touch-none overflow-hidden" style={{ width: fit.w, height: fit.h }}>
      <div
        className="absolute cursor-move border-2 border-white"
        style={{
          left: `${crop.x * 100}%`,
          top: `${crop.y * 100}%`,
          width: `${crop.w * 100}%`,
          height: `${crop.h * 100}%`,
          boxShadow: '0 0 0 9999px rgb(0 0 0 / 0.55)',
          backgroundImage:
            'linear-gradient(90deg, transparent 33.2%, rgb(255 255 255 / .45) 33.2% 33.5%, transparent 33.5% 66.5%, rgb(255 255 255 / .45) 66.5% 66.8%, transparent 66.8%), linear-gradient(transparent 33.2%, rgb(255 255 255 / .45) 33.2% 33.5%, transparent 33.5% 66.5%, rgb(255 255 255 / .45) 66.5% 66.8%, transparent 66.8%)',
        }}
        onPointerDown={(e) => start(e, 0, 0)}
        onPointerMove={move}
        onPointerUp={end}
      >
        {(
          [
            [-1, -1, 'top left', '-top-3 -left-3'],
            [1, -1, 'top right', '-top-3 -right-3'],
            [-1, 1, 'bottom left', '-bottom-3 -left-3'],
            [1, 1, 'bottom right', '-right-3 -bottom-3'],
          ] as const
        ).map(([dx, dy, name, cls]) => (
          <button
            key={name}
            type="button"
            aria-label={`Crop, ${name} corner`}
            className={cx(
              'absolute grid size-7 place-items-center',
              cls,
              dx === dy ? 'cursor-nwse-resize' : 'cursor-nesw-resize',
            )}
            onPointerDown={(e) => start(e, dx, dy)}
            onPointerMove={move}
            onPointerUp={end}
            onKeyDown={(e) => {
              const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[
                e.key
              ];
              if (!d) return;
              e.preventDefault();
              from.current = { x: 0, y: 0, r: crop, dx, dy };
              move({
                clientX: d[0] * 8,
                clientY: d[1] * 8,
                stopPropagation() {},
              } as unknown as React.PointerEvent);
              end();
            }}
          >
            <span className="size-3.5 rounded-full border-2 border-[#1c2a31] bg-white" />
          </button>
        ))}
      </div>
    </div>
  );
}
