// i18n: list
import { tr } from '@/i18n';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowDownToLine,
  ArrowUpToLine,
  Bold,
  ChartColumn,
  Circle,
  Copy,
  ImagePlus,
  List,
  Square,
  Star,
  Trash2,
  Type,
} from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  alignOf,
  drawPage,
  fitText,
  FONTS,
  fontOf,
  indentOf,
  lineOf,
  loadFonts,
  type Item,
  type Page,
} from '@/lib/page';
import { SHAPES } from '@/lib/shapes';
import {
  fs,
  loadImage,
  openMenu,
  pickOne,
  toastError,
  uid,
  useCanvasSize,
  useKeys,
  useShortcut,
} from '@/os/sdk';
import { textDir } from '@/os/util';
import { Button, Field, Slider } from '.';
import { ChartSheet } from './ChartSheet';

/** Undo and redo for a whole document. Changes with the same `merge` name in a row count as one. */
export function useHistory<T>(first: () => T, touch: () => void) {
  const [value, setValue] = useState(first);
  const past = useRef<T[]>([]);
  const future = useRef<T[]>([]);
  const group = useRef<string | null>(null);
  const swap = (a: typeof past, b: typeof past) => {
    const v = a.current.pop();
    if (v === undefined) return;
    b.current.push(value);
    group.current = null;
    setValue(v);
    touch();
  };
  const undo = () => swap(past, future);
  const redo = () => swap(future, past);
  useShortcut('z', (e) => (e.shiftKey ? redo() : undo()));
  useShortcut('y', redo);
  return {
    value,
    /** Changes that nobody made, like measuring the texts again. */
    adjust: setValue,
    change: (v: T, merge: string | null = null) => {
      if (!merge || group.current !== merge) past.current = [...past.current.slice(-80), value];
      group.current = merge;
      future.current = [];
      setValue(v);
      touch();
    },
    reset: (v: T) => {
      past.current = [];
      future.current = [];
      group.current = null;
      setValue(v);
    },
    /** The next change starts a new step. */
    settle: () => void (group.current = null),
    undo,
    redo,
    canUndo: !!past.current.length,
    canRedo: !!future.current.length,
  };
}

/** Loads the pictures of some pages once and keeps them. */
export function useImages(pages: Page[]): Map<string, HTMLImageElement> {
  const [images, setImages] = useState<Map<string, HTMLImageElement>>(new Map());
  const asked = useRef(new Set<string>());
  useEffect(() => {
    for (const p of pages)
      for (const { src } of p.items) {
        if (!src || asked.current.has(src)) continue;
        asked.current.add(src);
        void loadImage(src).then((img) => setImages((m) => new Map(m).set(src, img)), toastError);
      }
  }, [pages]);
  return images;
}

export const CHART_COLORS = [
  '#0d6a6e',
  '#e8973f',
  '#5b8fb0',
  '#c8623a',
  '#7fa65a',
  '#8a74b0',
  '#d9b44a',
  '#6b7a80',
];
type Change = (p: Page, merge?: string | null) => void;
export function usePageEditor(o: {
  page: Page;
  change: Change;
  settle: () => void;
  images: Map<string, HTMLImageElement>;
  /** Size of a new text. */
  textSize: number;
  /** Colours and font for a new chart. */
  chart?: { colors: string[]; ink: string; font?: string; role?: Item['role'] };
  /** Name of the drawing for screen readers. */
  label: string;
}) {
  const { page, change, images } = o;
  const [sel, setSel] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [charting, setCharting] = useState<'new' | 'edit' | null>(null);
  const textBox = useRef<HTMLTextAreaElement>(null);
  const cur = page.items.find((i) => i.id === sel);
  const select = (id: string | null) => (setSel(id), setEditing(false));
  const patch = (p: Partial<Item>, merge: string | null = null) =>
    change(
      { ...page, items: page.items.map((i) => (i.id === sel ? fitText({ ...i, ...p }) : i)) },
      merge && merge + sel,
    );
  const add = (i: Partial<Item> & Pick<Item, 'kind'>) => {
    const wide = page.w > page.h;
    const it = fitText({
      id: uid(),
      x: page.w * (wide ? 0.3 : 0.2),
      y: page.h * 0.35,
      w: page.w * (wide ? 0.4 : 0.6),
      h: page.w * (wide ? 0.2 : 0.3),
      color: '#c8623a',
      angle: 0,
      ...i,
    });
    change({ ...page, items: [...page.items, it] });
    select(it.id);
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
      const k = Math.min((page.w * 0.6) / w, (page.h * 0.6) / h);
      add({ kind: 'image', src, w: w * k, h: h * k, y: page.h * 0.2 });
    } catch (e) {
      toastError(e);
    }
  };
  const remove = () => {
    change({ ...page, items: page.items.filter((i) => i.id !== sel) });
    select(null);
  };
  const order = (top: boolean) => {
    const rest = page.items.filter((i) => i.id !== sel);
    change({ ...page, items: top ? [...rest, cur!] : [cur!, ...rest] });
  };
  const duplicate = () => cur && add({ ...cur, id: uid(), x: cur.x + 30, y: cur.y + 30 });
  useShortcut('d', () => void duplicate());
  useKeys((e) => {
    if (!cur) return;
    const n = e.shiftKey ? 20 : 2;
    const d = { ArrowLeft: [-n, 0], ArrowRight: [n, 0], ArrowUp: [0, -n], ArrowDown: [0, n] }[e.key];
    if (d) patch({ x: cur.x + d[0], y: cur.y + d[1] }, 'key');
    else if (e.key === 'Delete' || e.key === 'Backspace') remove();
    else if (e.key === 'Escape') select(null);
    else if (e.key === 'Enter' && cur.kind === 'text' && e.target === document.body) setEditing(true);
    else return;
    e.preventDefault();
  });
  const looks = o.chart ?? { colors: CHART_COLORS, ink: '#1c2a31' };
  const dialog = charting && (
    <ChartSheet
      chart={charting === 'edit' ? cur?.chart : undefined}
      colors={looks.colors}
      bg={page.bg}
      ink={(charting === 'edit' && cur?.color) || looks.ink}
      font={charting === 'edit' ? cur?.font : looks.font}
      onClose={() => setCharting(null)}
      onDone={(chart) => {
        setCharting(null);
        if (charting === 'edit') return patch({ chart });
        const w = page.w * 0.75;
        const h = Math.min(page.h * 0.6, w * 0.6);
        add({
          kind: 'chart',
          chart,
          color: looks.ink,
          font: looks.font,
          role: looks.role,
          x: (page.w - w) / 2,
          y: page.h * 0.3,
          w,
          h,
        });
      }}
    />
  );
  return {
    page,
    change,
    images,
    /** To put at the end of the window. */
    dialog,
    setCharting,
    label: o.label,
    settle: o.settle,
    textSize: o.textSize,
    sel,
    select,
    cur,
    patch,
    add,
    picture,
    remove,
    order,
    duplicate,
    editing: editing && cur?.kind === 'text',
    setEditing,
    textBox,
  };
}
export type PageEditor = ReturnType<typeof usePageEditor>;

const MORE: [name: string, key: string, wide: number][] = [
  ['Triangle', 'triangle', 1.1],
  ['Diamond', 'diamond', 1],
  ['Hexagon', 'hexagon', 1.15],
  ['Star', 'star5', 1],
  ['Heart', 'heart', 1],
  ['Arrow to the right', 'rightArrow', 1.6],
  ['Arrow to the left', 'leftArrow', 1.6],
  ['Arrow up', 'upArrow', 0.7],
  ['Arrow down', 'downArrow', 0.7],
  ['Speech bubble', 'wedgeRoundRectCallout', 1.5],
];
export function AddButtons({ ed, look }: { ed: PageEditor; look?: Partial<Item> }) {
  return (
    <>
      <Button
        tone="ghost"
        aria-label="Add text"
        icon={<Type size={16} />}
        onClick={() =>
          ed.add({
            kind: 'text',
            text: tr('Your text'),
            size: ed.textSize,
            bold: true,
            color: '#1c2a31',
            ...look,
          })
        }
      />
      <Button
        tone="ghost"
        aria-label="Add rectangle"
        icon={<Square size={16} />}
        onClick={() => ed.add({ kind: 'rect' })}
      />
      <Button
        tone="ghost"
        aria-label="Add circle"
        icon={<Circle size={16} />}
        onClick={() => {
          const d = Math.min(ed.page.w, ed.page.h) * 0.35;
          ed.add({ kind: 'circle', w: d, h: d });
        }}
      />
      <Button
        tone="ghost"
        aria-label="More shapes"
        aria-haspopup="menu"
        icon={<Star size={16} />}
        onClick={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          const d = Math.min(ed.page.w, ed.page.h) * 0.35;
          openMenu(
            r.left,
            r.bottom + 4,
            MORE.map(([name, key, wide]) => ({
              label: tr(name),
              icon: (
                <svg viewBox="0 0 1000 1000" width="14" height="14" fill="currentColor" aria-hidden>
                  <path d={SHAPES[key]} />
                </svg>
              ),
              onClick: () => ed.add({ kind: 'rect', path: SHAPES[key], w: d * wide, h: d }),
            })),
          );
        }}
      />
      <Button
        tone="ghost"
        aria-label="Add picture"
        icon={<ImagePlus size={16} />}
        onClick={() => void ed.picture()}
      />
      <Button
        tone="ghost"
        aria-label="Add a chart"
        icon={<ChartColumn size={16} />}
        onClick={() => ed.setCharting('new')}
      />
    </>
  );
}

/** The page itself: select, move, resize, and double-click a text to write in it. */
export function Stage({ ed }: { ed: PageEditor }) {
  const { page, cur, images, editing } = ed;
  const canvas = useRef<HTMLCanvasElement>(null);
  const area = useCanvasSize(canvas);
  const k = Math.max(0.01, Math.min((area.w - 32) / page.w, (area.h - 32) / page.h));
  const [fonts, setFonts] = useState(false);
  const [guides, setGuides] = useState<{ x?: boolean; y?: boolean }>({});
  const drag = useRef<{ mode: 'move' | 'size'; x: number; y: number; it: Item } | null>(null);
  useEffect(() => void loadFonts().finally(() => setFonts(true)), []);
  useEffect(() => {
    const c = canvas.current!;
    c.width = page.w * k * area.dpr;
    c.height = page.h * k * area.dpr;
    drawPage(c.getContext('2d')!, page, k * area.dpr, images, editing ? cur!.id : null);
  }, [page, k, area.dpr, images, fonts, editing, cur]);
  const down = (e: React.PointerEvent) => {
    const r = canvas.current!.getBoundingClientRect();
    const [x, y] = [(e.clientX - r.left) / k, (e.clientY - r.top) / k];
    const hit = [...page.items].reverse().find((i) => {
      const a = (-i.angle * Math.PI) / 180;
      const [dx, dy] = [x - i.x - i.w / 2, y - i.y - i.h / 2];
      return (
        Math.abs(dx * Math.cos(a) - dy * Math.sin(a)) <= i.w / 2 &&
        Math.abs(dx * Math.sin(a) + dy * Math.cos(a)) <= i.h / 2
      );
    });
    ed.select(hit?.id ?? null);
    ed.settle();
    if (hit) {
      drag.current = { mode: 'move', x: e.clientX, y: e.clientY, it: hit };
      e.currentTarget.setPointerCapture(e.pointerId);
    }
  };
  const move = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const [dx, dy] = [(e.clientX - d.x) / k, (e.clientY - d.y) / k];
    if (d.mode === 'size') {
      const w = Math.max(24, d.it.w + dx);
      if (d.it.kind === 'image') return ed.patch({ w, h: (d.it.h * w) / d.it.w }, 'size');
      return ed.patch(d.it.kind === 'text' ? { w } : { w, h: Math.max(4, d.it.h + dy) }, 'size');
    }
    if (Math.abs(dx) + Math.abs(dy) < 2 / k) return;
    let [x, y] = [d.it.x + dx, d.it.y + dy];
    const snap = 7 / k;
    const gx = Math.abs(x + d.it.w / 2 - page.w / 2) < snap;
    const gy = Math.abs(y + d.it.h / 2 - page.h / 2) < snap;
    if (gx) x = page.w / 2 - d.it.w / 2;
    if (gy) y = page.h / 2 - d.it.h / 2;
    setGuides({ x: gx, y: gy });
    ed.patch({ x, y }, 'move');
  };
  const up = () => ((drag.current = null), ed.settle(), setGuides({}));
  return (
    <div
      className="relative grid min-h-0 min-w-0 flex-1 place-items-center overflow-hidden bg-raised"
      onPointerDown={(e) => e.target === e.currentTarget && ed.select(null)}
    >
      <canvas
        ref={canvas}
        role="img"
        aria-label={ed.label}
        className="absolute shadow-pop"
        style={{ width: page.w * k, height: page.h * k }}
      />
      <div
        dir="ltr"
        data-stage
        className="relative touch-none"
        style={{ width: page.w * k, height: page.h * k }}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onDoubleClick={() =>
          cur?.kind === 'text' ? ed.setEditing(true) : cur?.kind === 'chart' && ed.setCharting('edit')
        }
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
            {editing ? (
              <textarea
                autoFocus
                aria-label="Text on the page"
                dir={textDir(cur.text)}
                className="pointer-events-auto absolute inset-0 size-full touch-auto resize-none overflow-hidden bg-transparent outline-none"
                style={{
                  font: fontOf({ ...cur, size: cur.size! * k }),
                  lineHeight: lineOf(cur),
                  color: cur.color,
                  textAlign: alignOf(cur),
                  paddingInlineStart: indentOf(cur) * k,
                }}
                value={cur.text}
                onFocus={(e) => e.target.select()}
                onChange={(e) => ed.patch({ text: e.target.value }, 'text')}
                onBlur={() => (ed.setEditing(false), ed.settle())}
                onKeyDown={(e) => {
                  if (e.key !== 'Escape') return;
                  e.stopPropagation();
                  ed.setEditing(false);
                }}
                onPointerDown={(e) => e.stopPropagation()}
                onDoubleClick={(e) => e.stopPropagation()}
              />
            ) : (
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
            )}
          </div>
        )}
      </div>
    </div>
  );
}

/** Settings of the selected item, or of the page when nothing is selected. */
export function Panel({ ed, children }: { ed: PageEditor; children: ReactNode }) {
  const { cur, patch, page } = ed;
  return (
    <div className="grid flex-none grid-cols-1 content-start gap-3 overflow-y-auto border-line bg-sunken p-3 @max-2xl:max-h-[42%] @max-2xl:border-t @2xl:w-60 @2xl:border-s">
      {cur ? (
        <>
          {cur.kind === 'text' && (
            <>
              <textarea
                ref={ed.textBox}
                aria-label="Text"
                rows={3}
                dir={textDir(cur.text)}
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
                      {tr(f)}
                    </option>
                  ))}
                </select>
              </Field>
              <Slider
                label="Size"
                min={Math.min(12, cur.size!)}
                max={Math.max(cur.size!, Math.round(Math.min(page.w, page.h) / 2.5))}
                value={Math.round(cur.size!)}
                onChange={(size) => patch({ size }, 'fs')}
              />
              <div className="flex gap-1">
                <Button
                  aria-label="Bold"
                  pressed={!!cur.bold}
                  icon={<Bold size={15} />}
                  onClick={() => patch({ bold: !cur.bold })}
                />
                <Button
                  aria-label="Bulleted list"
                  pressed={!!cur.list}
                  icon={<List size={15} />}
                  onClick={() => patch({ list: !cur.list })}
                />
                {(
                  [
                    ['left', 'Align left', AlignLeft],
                    ['center', 'Centre', AlignCenter],
                    ['right', 'Align right', AlignRight],
                  ] as const
                ).map(([a, name, Icon]) => (
                  <Button
                    key={a}
                    aria-label={tr(name)}
                    pressed={alignOf(cur) === a}
                    icon={<Icon size={15} />}
                    onClick={() => patch({ align: a })}
                  />
                ))}
              </div>
            </>
          )}
          {cur.kind === 'chart' && (
            <Button icon={<ChartColumn size={15} />} onClick={() => ed.setCharting('edit')}>
              Change the chart
            </Button>
          )}
          {cur.kind !== 'image' && (
            <Field label="Colour">
              <input
                type="color"
                className="field w-full p-1!"
                value={cur.color}
                onChange={(e) => patch({ color: e.target.value, role: undefined }, 'color')}
              />
            </Field>
          )}
          {((cur.kind === 'rect' && !cur.path) || cur.kind === 'image') && (
            <Slider
              label="Round corners"
              min={0}
              max={100}
              value={cur.round ?? 0}
              onChange={(round) => patch({ round }, 'round')}
            />
          )}
          <Slider
            label="Angle"
            min={-180}
            max={180}
            value={Math.round(cur.angle)}
            onChange={(angle) => patch({ angle }, 'angle')}
            format={(v) => `${v}°`}
          />
          <div className="flex gap-1 border-t border-line pt-3">
            <Button
              aria-label="Bring to front"
              icon={<ArrowUpToLine size={15} />}
              onClick={() => ed.order(true)}
            />
            <Button
              aria-label="Send to back"
              icon={<ArrowDownToLine size={15} />}
              onClick={() => ed.order(false)}
            />
            <Button aria-label="Duplicate" icon={<Copy size={15} />} onClick={() => void ed.duplicate()} />
            <Button aria-label="Delete" icon={<Trash2 size={15} />} onClick={ed.remove} />
          </div>
        </>
      ) : (
        children
      )}
    </div>
  );
}

/** What is on the page, from front to back. */
export function Items({ ed }: { ed: PageEditor }) {
  return (
    <>
      <h2 className="text-sm text-muted">Items</h2>
      <ul className="grid grid-cols-1 gap-0.5">
        {[...ed.page.items].reverse().map((i) => (
          <li key={i.id} className="min-w-0">
            <button type="button" className="row min-w-0" onClick={() => ed.select(i.id)}>
              <span className="size-4 shrink-0 rounded border border-line" style={{ background: i.color }} />
              <span className="truncate">
                {i.kind === 'text'
                  ? i.text
                  : i.kind === 'rect'
                    ? i.path
                      ? 'Shape'
                      : 'Rectangle'
                    : i.kind === 'circle'
                      ? 'Circle'
                      : i.kind === 'chart'
                        ? i.chart?.title || tr('Chart')
                        : 'Picture'}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}

const NONE = new Map<string, HTMLImageElement>();
/** A small picture of a page. */
export function Mini({
  page,
  images = NONE,
  size = 240,
}: {
  page: Page;
  images?: Map<string, HTMLImageElement>;
  size?: number;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [fonts, setFonts] = useState(false);
  useEffect(() => void loadFonts().finally(() => setFonts(true)), []);
  useEffect(() => {
    const s = size / Math.max(page.w, page.h);
    const c = ref.current!;
    c.width = page.w * s;
    c.height = page.h * s;
    drawPage(c.getContext('2d')!, page, s, images);
  }, [page, images, size, fonts]);
  return <canvas ref={ref} aria-hidden className="block w-full rounded-[4px] border border-line" />;
}
