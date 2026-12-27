// i18n: list
import { tr } from '@/i18n';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowDownToLine,
  ArrowUpToLine,
  Bold,
  Circle,
  Copy,
  Download,
  FolderOpen,
  ImagePlus,
  LayoutTemplate,
  Redo2,
  Save,
  Square,
  Trash2,
  Type,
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
  toastError,
  uid,
  useCanvasSize,
  useDocument,
  useKeys,
  useShortcut,
} from '@/os/sdk';
import { Button, Divider, Field, Sheet, Slider, Spacer, Toolbar } from '@/ui';
import { alignOf, drawPage, FONTS, LINE, wrapText, type Item, type Page } from './draw';
import { SIZES, TEMPLATES } from './templates';

const clone = (p: Page): Page => ({ ...p, items: p.items.map((i) => ({ ...i, id: uid() })) });
const HEX = /^#[0-9a-f]{6}$/i;
function clean(raw: unknown): Page {
  const p = raw as Partial<Page>;
  if (!Array.isArray(p.items) || !(p.w! > 0 && p.w! <= 8000) || !(p.h! > 0 && p.h! <= 8000))
    throw new Error('This is not a BrowserOS poster.');
  return {
    w: p.w!,
    h: p.h!,
    bg: HEX.test(p.bg ?? '') ? p.bg! : '#ffffff',
    items: p.items
      .filter(
        (i) =>
          ['text', 'rect', 'circle', 'image'].includes(i.kind) && [i.x, i.y, i.w, i.h].every(Number.isFinite),
      )
      // Only embedded pictures: an address could reveal that the file was opened.
      .map((i) => ({
        ...i,
        id: uid(),
        angle: Number(i.angle) || 0,
        color: HEX.test(i.color) ? i.color : '#000000',
        src: i.src?.startsWith('data:image/') ? i.src : undefined,
      })),
  };
}
let ruler: CanvasRenderingContext2D | null = null;
/** Text boxes are as tall as their text. */
const fitText = (i: Item): Item => {
  if (i.kind !== 'text') return i;
  ruler ??= document.createElement('canvas').getContext('2d')!;
  return { ...i, h: Math.max(1, wrapText(ruler, i).length) * i.size! * LINE };
};
export default function Poster() {
  const [page, setPage] = useState<Page>(() => clone(TEMPLATES.Concert));
  const [sel, setSel] = useState<string | null>(null);
  const [gallery, setGallery] = useState(false);
  const [images, setImages] = useState<Map<string, HTMLImageElement>>(new Map());
  const [ready, setReady] = useState(false);
  const past = useRef<Page[]>([]);
  const future = useRef<Page[]>([]);
  const canvas = useRef<HTMLCanvasElement>(null);
  const textBox = useRef<HTMLTextAreaElement>(null);
  const area = useCanvasSize(canvas);
  const k = Math.max(0.01, Math.min((area.w - 32) / page.w, (area.h - 32) / page.h));
  const cur = page.items.find((i) => i.id === sel);
  const doc = useDocument({
    ext: '.bposter',
    folder: 'pictures',
    untitled: 'Poster',
    load: async (b) => {
      const p = clean(JSON.parse(await b.text()));
      past.current = [];
      future.current = [];
      setPage(p);
      setSel(null);
    },
    serialize: () => JSON.stringify(page),
  });
  useEffect(() => {
    // Canvas text needs the fonts loaded first.
    void Promise.all(
      Object.values(FONTS).flatMap((f) => [
        document.fonts.load(`400 20px ${f}`),
        document.fonts.load(`700 20px ${f}`),
      ]),
    ).finally(() => {
      setReady(true);
      setPage((p) => ({ ...p, items: p.items.map(fitText) }));
    });
  }, []);
  const srcs = page.items.map((i) => i.src).filter((s): s is string => !!s);
  const key = srcs.map((s) => s.length + s.slice(-24)).join();
  useEffect(() => {
    for (const s of srcs)
      if (!images.has(s))
        void loadImage(s).then((img) => setImages((m) => new Map(m).set(s, img)), toastError);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  useEffect(() => {
    const c = canvas.current!;
    c.width = page.w * k * area.dpr;
    c.height = page.h * k * area.dpr;
    drawPage(c.getContext('2d')!, page, k * area.dpr, images);
  }, [page, k, area.dpr, images, ready]);
  const group = useRef<string | null>(null);
  const change = (p: Page, merge: string | null = null) => {
    if (!merge || group.current !== merge) past.current = [...past.current.slice(-80), page];
    group.current = merge;
    future.current = [];
    setPage(p);
    doc.touch();
  };
  const patch = (p: Partial<Item>, merge: string | null = null) =>
    change(
      { ...page, items: page.items.map((i) => (i.id === sel ? fitText({ ...i, ...p }) : i)) },
      merge && merge + sel,
    );
  const swap = (a: typeof past, b: typeof past) => {
    const p = a.current.pop();
    if (p) (b.current.push(page), setPage(p), (group.current = null), doc.touch());
  };
  const add = (i: Partial<Item> & Pick<Item, 'kind'>) => {
    const it = fitText({
      id: uid(),
      x: page.w * 0.2,
      y: page.h * 0.35,
      w: page.w * 0.6,
      h: page.w * 0.3,
      color: '#c8623a',
      angle: 0,
      ...i,
    });
    change({ ...page, items: [...page.items, it] });
    setSel(it.id);
    if (it.kind === 'text') setTimeout(() => textBox.current?.select());
  };
  const picture = async () => {
    const n = await pickOne(['image/']);
    if (!n) return;
    try {
      const img = await loadImage(await fs.readBlob(n.id));
      const [w, h] = [img.naturalWidth || 800, img.naturalHeight || 600];
      const s = Math.min(1, 1600 / Math.max(w, h));
      const c = document.createElement('canvas');
      c.width = w * s;
      c.height = h * s;
      c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
      const src = n.mime === 'image/png' ? c.toDataURL('image/png') : c.toDataURL('image/jpeg', 0.88);
      add({ kind: 'image', src, h: (page.w * 0.6 * h) / w });
    } catch (e) {
      toastError(e);
    }
  };
  const remove = () => (change({ ...page, items: page.items.filter((i) => i.id !== sel) }), setSel(null));
  const order = (top: boolean) => {
    const rest = page.items.filter((i) => i.id !== sel);
    change({ ...page, items: top ? [...rest, cur!] : [cur!, ...rest] });
  };
  useShortcut('z', (e) => (e.shiftKey ? swap(future, past) : swap(past, future)));
  useShortcut('y', () => swap(future, past));
  const duplicate = () => cur && add({ ...cur, id: uid(), x: cur.x + 30, y: cur.y + 30 });
  useShortcut('d', duplicate);
  useKeys((e) => {
    if (!cur) return;
    const n = e.shiftKey ? 20 : 2;
    const d = { ArrowLeft: [-n, 0], ArrowRight: [n, 0], ArrowUp: [0, -n], ArrowDown: [0, n] }[e.key];
    if (d) patch({ x: cur.x + d[0], y: cur.y + d[1] }, 'key');
    else if (e.key === 'Delete' || e.key === 'Backspace') remove();
    else if (e.key === 'Escape') setSel(null);
    else return;
    e.preventDefault();
  });
  const drag = useRef<{ mode: 'move' | 'size'; x: number; y: number; it: Item } | null>(null);
  const [guides, setGuides] = useState<{ x?: boolean; y?: boolean }>({});
  const at = (e: React.PointerEvent) => {
    const r = canvas.current!.getBoundingClientRect();
    return [(e.clientX - r.left) / k, (e.clientY - r.top) / k];
  };
  const down = (e: React.PointerEvent) => {
    const [x, y] = at(e);
    const hit = [...page.items].reverse().find((i) => {
      const a = (-i.angle * Math.PI) / 180;
      const [dx, dy] = [x - i.x - i.w / 2, y - i.y - i.h / 2];
      return (
        Math.abs(dx * Math.cos(a) - dy * Math.sin(a)) <= i.w / 2 &&
        Math.abs(dx * Math.sin(a) + dy * Math.cos(a)) <= i.h / 2
      );
    });
    setSel(hit?.id ?? null);
    group.current = null;
    if (hit)
      ((drag.current = { mode: 'move', x: e.clientX, y: e.clientY, it: hit }),
        e.currentTarget.setPointerCapture(e.pointerId));
  };
  const move = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const [dx, dy] = [(e.clientX - d.x) / k, (e.clientY - d.y) / k];
    if (d.mode === 'size') {
      const w = Math.max(24, d.it.w + dx);
      if (d.it.kind === 'image') return patch({ w, h: (d.it.h * w) / d.it.w }, 'size');
      return patch(d.it.kind === 'text' ? { w } : { w, h: Math.max(8, d.it.h + dy) }, 'size');
    }
    if (Math.abs(dx) + Math.abs(dy) < 2 / k) return;
    let [x, y] = [d.it.x + dx, d.it.y + dy];
    const snap = 7 / k;
    const gx = Math.abs(x + d.it.w / 2 - page.w / 2) < snap;
    const gy = Math.abs(y + d.it.h / 2 - page.h / 2) < snap;
    if (gx) x = page.w / 2 - d.it.w / 2;
    if (gy) y = page.h / 2 - d.it.h / 2;
    setGuides({ x: gx, y: gy });
    patch({ x, y }, 'move');
  };
  const up = () => ((drag.current = null), (group.current = null), setGuides({}));
  const save = async () => {
    try {
      const s = Math.max(1, 2480 / Math.max(page.w, page.h));
      const c = document.createElement('canvas');
      c.width = page.w * s;
      c.height = page.h * s;
      drawPage(c.getContext('2d')!, page, s, images);
      await saveAs(await canvasBlob(c), 'Poster.png', 'pictures');
    } catch (e) {
      toastError(e);
    }
  };
  const choose = async (p: Page) => {
    if (!(await doc.reset())) return;
    past.current = [];
    future.current = [];
    setPage({ ...clone(p), items: clone(p).items.map(fitText) });
    setSel(null);
    setGallery(false);
  };
  return (
    <div className="flex h-full flex-col">
      <Toolbar>
        <Button icon={<LayoutTemplate size={16} />} onClick={() => setGallery(true)}>
          Templates
        </Button>
        <Button
          tone="ghost"
          aria-label="Open"
          icon={<FolderOpen size={16} />}
          onClick={() => void doc.openPicker(['.bposter'])}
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
          aria-label="Add text"
          icon={<Type size={16} />}
          onClick={() =>
            add({
              kind: 'text',
              text: 'Your text',
              size: Math.round(page.w / 11),
              bold: true,
              color: '#1c2a31',
            })
          }
        />
        <Button
          tone="ghost"
          aria-label="Add rectangle"
          icon={<Square size={16} />}
          onClick={() => add({ kind: 'rect' })}
        />
        <Button
          tone="ghost"
          aria-label="Add circle"
          icon={<Circle size={16} />}
          onClick={() => add({ kind: 'circle', w: page.w * 0.35, h: page.w * 0.35 })}
        />
        <Button
          tone="ghost"
          aria-label="Add picture"
          icon={<ImagePlus size={16} />}
          onClick={() => void picture()}
        />
        <Spacer />
        <Button tone="primary" icon={<Download size={16} />} onClick={() => void save()}>
          Picture
        </Button>
      </Toolbar>
      <div className="flex min-h-0 flex-1 flex-col @2xl:flex-row">
        <div
          className="relative grid min-h-0 min-w-0 flex-1 place-items-center overflow-hidden bg-raised"
          onPointerDown={(e) => e.target === e.currentTarget && setSel(null)}
        >
          <canvas
            ref={canvas}
            role="img"
            aria-label={`Poster with ${page.items.length} items`}
            className="absolute shadow-pop"
            style={{ width: page.w * k, height: page.h * k }}
          />
          <div
            className="relative touch-none"
            style={{ width: page.w * k, height: page.h * k }}
            onPointerDown={down}
            onPointerMove={move}
            onPointerUp={up}
          >
            {guides.x && <span className="absolute inset-y-0 left-1/2 w-px bg-[#e0245e]" />}
            {guides.y && <span className="absolute inset-x-0 top-1/2 h-px bg-[#e0245e]" />}
            {cur && (
              <div
                className="pointer-events-none absolute outline-2 outline-[#2b6fd8]"
                style={{
                  left: cur.x * k,
                  top: cur.y * k,
                  width: cur.w * k,
                  height: cur.h * k,
                  transform: `rotate(${cur.angle}deg)`,
                }}
              >
                <span
                  className="pointer-events-auto absolute -right-3 -bottom-3 grid size-6 cursor-nwse-resize touch-none place-items-center"
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    e.currentTarget.setPointerCapture(e.pointerId);
                    drag.current = { mode: 'size', x: e.clientX, y: e.clientY, it: cur };
                  }}
                  onPointerMove={(e) => (e.stopPropagation(), move(e))}
                  onPointerUp={up}
                >
                  <span className="size-3.5 rounded-full border-2 border-[#2b6fd8] bg-white" />
                </span>
              </div>
            )}
          </div>
        </div>
        <div className="grid flex-none grid-cols-1 content-start gap-3 overflow-y-auto border-line bg-sunken p-3 @max-2xl:max-h-[42%] @max-2xl:border-t @2xl:w-60 @2xl:border-s">
          {cur ? (
            <>
              {cur.kind === 'text' && (
                <>
                  <textarea
                    ref={textBox}
                    aria-label="Text"
                    rows={3}
                    className="field"
                    value={cur.text}
                    onChange={(e) => patch({ text: e.target.value }, 'text')}
                  />
                  <Field label="Font">
                    <select
                      className="field"
                      value={cur.font ?? 'Onest'}
                      onChange={(e) => patch({ font: e.target.value })}
                    >
                      {Object.keys(FONTS).map((f) => (
                        <option key={f} value={f}>
                          {f}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Slider
                    label="Size"
                    min={16}
                    max={Math.round(page.w / 2.5)}
                    value={cur.size!}
                    onChange={(size) => patch({ size }, 'fs')}
                  />
                  <div className="flex gap-1">
                    <Button
                      aria-label="Bold"
                      pressed={!!cur.bold}
                      icon={<Bold size={15} />}
                      onClick={() => patch({ bold: !cur.bold })}
                    />
                    {(
                      [
                        ['left', AlignLeft],
                        ['center', AlignCenter],
                        ['right', AlignRight],
                      ] as const
                    ).map(([a, Icon]) => (
                      <Button
                        key={a}
                        aria-label={`Align ${a}`}
                        pressed={alignOf(cur) === a}
                        icon={<Icon size={15} />}
                        onClick={() => patch({ align: a })}
                      />
                    ))}
                  </div>
                </>
              )}
              {cur.kind !== 'image' && (
                <Field label="Colour">
                  <input
                    type="color"
                    className="field w-full p-1!"
                    value={cur.color}
                    onChange={(e) => patch({ color: e.target.value }, 'color')}
                  />
                </Field>
              )}
              {(cur.kind === 'rect' || cur.kind === 'image') && (
                <Slider
                  label="Round corners"
                  min={0}
                  max={100}
                  value={cur.round ?? 0}
                  onChange={(round) => patch({ round }, 'round')}
                />
              )}
              <Slider
                label="Turn"
                min={-180}
                max={180}
                value={cur.angle}
                onChange={(angle) => patch({ angle }, 'angle')}
                format={(v) => `${v}°`}
              />
              <div className={cx('flex gap-1 border-t border-line pt-3')}>
                <Button
                  aria-label="Bring to front"
                  icon={<ArrowUpToLine size={15} />}
                  onClick={() => order(true)}
                />
                <Button
                  aria-label="Send to back"
                  icon={<ArrowDownToLine size={15} />}
                  onClick={() => order(false)}
                />
                <Button aria-label="Duplicate" icon={<Copy size={15} />} onClick={duplicate} />
                <Button aria-label="Delete" icon={<Trash2 size={15} />} onClick={remove} />
              </div>
            </>
          ) : (
            <>
              <Field label="Background">
                <input
                  type="color"
                  className="field w-full p-1!"
                  value={page.bg}
                  onChange={(e) => change({ ...page, bg: e.target.value }, 'bg')}
                />
              </Field>
              <Field label="Size">
                <select
                  className="field"
                  value={
                    Object.keys(SIZES).find((s) => SIZES[s][0] === page.w && SIZES[s][1] === page.h) ?? ''
                  }
                  onChange={(e) => {
                    const [w, h] = SIZES[e.target.value];
                    // Keep the design in proportion on the new page.
                    const s = Math.min(w / page.w, h / page.h);
                    const [ox, oy] = [(w - page.w * s) / 2, (h - page.h * s) / 2];
                    change({
                      ...page,
                      w,
                      h,
                      items: page.items.map((i) => ({
                        ...i,
                        x: i.x * s + ox,
                        y: i.y * s + oy,
                        w: i.w * s,
                        h: i.h * s,
                        size: i.size && i.size * s,
                      })),
                    });
                  }}
                >
                  {Object.keys(SIZES).map((s) => (
                    <option key={s} value={s}>
                      {tr(s)}
                    </option>
                  ))}
                </select>
              </Field>
              <h2 className="text-sm text-muted">Items</h2>
              <ul className="grid grid-cols-1 gap-0.5">
                {[...page.items].reverse().map((i) => (
                  <li key={i.id} className="min-w-0">
                    <button type="button" className="row min-w-0" onClick={() => setSel(i.id)}>
                      <span
                        className="size-4 shrink-0 rounded border border-line"
                        style={{ background: i.color }}
                      />
                      <span className="truncate">
                        {i.kind === 'text'
                          ? i.text
                          : { rect: 'Rectangle', circle: 'Circle', image: 'Picture' }[i.kind]}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      </div>
      {gallery && (
        <Sheet title="Start from a template" onClose={() => setGallery(false)}>
          <div className="grid grid-cols-3 gap-3">
            {Object.entries(TEMPLATES).map(([name, p]) => (
              <button
                key={name}
                type="button"
                className="grid content-end gap-1 text-sm"
                onClick={() => void choose(p)}
              >
                <Mini page={p} />
                {tr(name)}
              </button>
            ))}
          </div>
        </Sheet>
      )}
    </div>
  );
}
function Mini({ page }: { page: Page }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const s = 240 / Math.max(page.w, page.h);
    const c = ref.current!;
    c.width = page.w * s;
    c.height = page.h * s;
    drawPage(c.getContext('2d')!, page, s, new Map());
  }, [page]);
  return <canvas ref={ref} aria-hidden className="w-full rounded-[4px] border border-line" />;
}
