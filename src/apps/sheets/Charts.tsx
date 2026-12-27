import { ImageDown, Pencil, Trash2 } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { canvasBlob, saveAs, toast, toastError } from '@/os/sdk';
import type { ChartData } from '@/lib/chart';
import { drawPage, type Page } from '@/lib/page';
import { cellId, type Result } from '@/lib/sheet';
import { chartData, chartFrom, parseRef, type SheetChart } from '@/lib/sheet-chart';
import { Button, Field } from '@/ui';
import { ChartSheet } from '@/ui/ChartSheet';
import { CHART_COLORS, Mini } from '@/ui/page-editor';

type Get = (id: string) => Result;
type On = (sheet: string | undefined) => Get | undefined;
const INK = '#1c2a31';
const PAD = 14;
const pageOf = (data: ChartData, w: number, h: number): Page => ({
  w,
  h,
  bg: '#ffffff',
  items: [
    {
      id: 'c',
      kind: 'chart',
      x: PAD,
      y: PAD,
      w: w - PAD * 2,
      h: h - PAD * 2,
      angle: 0,
      color: INK,
      chart: data,
    },
  ],
});
/** Charts whose cells moved or whose sheet got another name. Those that lost their cells go away. */
export const followCharts = (list: SheetChart[] | undefined, f: (ref: string) => string) =>
  list?.flatMap((c) => {
    const ok = (ref: string) => (ref && parseRef(ref) ? ref : '');
    const series = c.series
      .map((s) => ({ ...s, name: ok(f(s.name)), values: ok(f(s.values)) }))
      .filter((s) => s.values);
    return series.length ? [{ ...c, names: ok(f(c.names)), series }] : [];
  });

/** The charts that lie on the sheet: to move, to make larger, to change. */
export function Charts({
  list,
  on,
  scale,
  left,
  top,
  picked,
  onPick,
  onChange,
  onEdit,
  onDelete,
}: {
  list: SheetChart[];
  on: On;
  scale: number;
  left: number;
  top: number;
  picked: string | null;
  onPick: (id: string | null) => void;
  onChange: (id: string, p: Partial<SheetChart>) => void;
  onEdit: (id: string) => void;
  onDelete: (id: string) => void;
}) {
  return list.map((c) => (
    <One
      key={c.id}
      chart={c}
      on={on}
      scale={scale}
      left={left}
      top={top}
      picked={picked === c.id}
      onPick={(p) => onPick(p ? c.id : null)}
      onChange={(p) => onChange(c.id, p)}
      onEdit={() => onEdit(c.id)}
      onDelete={() => onDelete(c.id)}
    />
  ));
}
function One({
  chart: c,
  on,
  scale,
  left,
  top,
  picked,
  onPick,
  onChange,
  onEdit,
  onDelete,
}: {
  chart: SheetChart;
  on: On;
  scale: number;
  left: number;
  top: number;
  picked: boolean;
  onPick: (p: boolean) => void;
  onChange: (p: Partial<SheetChart>) => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  /** Its place while it is dragged. */
  const [box, setBox] = useState<Pick<SheetChart, 'x' | 'y' | 'w' | 'h'> | null>(null);
  const drag = useRef<{ x: number; y: number; size: boolean } | null>(null);
  const { x, y, w, h } = box ?? c;
  // A new drawing only when its own numbers change.
  const text = JSON.stringify(chartData(c, on));
  const page = useMemo(() => pageOf(JSON.parse(text) as ChartData, w, h), [text, w, h]);
  const data = page.items[0].chart!;
  const place = (dx: number, dy: number, size: boolean) =>
    size
      ? { x: c.x, y: c.y, w: Math.max(180, c.w + dx), h: Math.max(120, c.h + dy) }
      : { x: Math.max(0, c.x + dx), y: Math.max(0, c.y + dy / scale), w: c.w, h: c.h };
  const save = async () => {
    try {
      const canvas = document.createElement('canvas');
      [canvas.width, canvas.height] = [w * 2, h * 2];
      drawPage(canvas.getContext('2d')!, page, 2, new Map());
      await saveAs(await canvasBlob(canvas), `${data.title || 'Chart'}.png`, 'pictures');
    } catch (e) {
      toastError(e);
    }
  };
  const start = (e: React.PointerEvent<HTMLElement>, size: boolean) => {
    e.stopPropagation();
    if (e.button) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { x: e.clientX, y: e.clientY, size };
    onPick(true);
  };
  const follow = (e: React.PointerEvent) => {
    const d = drag.current;
    if (d) setBox(place(e.clientX - d.x, e.clientY - d.y, d.size));
  };
  const stop = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    drag.current = null;
    // From the event: the last move may not be drawn yet.
    const box = place(e.clientX - d.x, e.clientY - d.y, d.size);
    if (box.x !== c.x || box.y !== c.y || box.w !== c.w || box.h !== c.h) onChange(box);
    setBox(null);
  };
  return (
    <div
      className="absolute z-[5]"
      style={{ left: left + x, top: top + y * scale, width: w, height: h }}
      onPointerDown={(e) => e.stopPropagation()}
      onDoubleClick={(e) => e.stopPropagation()}
      onContextMenu={(e) => (e.preventDefault(), e.stopPropagation())}
      onKeyDown={(e) => e.stopPropagation()}
      onFocus={() => onPick(true)}
      onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && onPick(false)}
    >
      <div
        role="button"
        tabIndex={0}
        aria-label={`Chart: ${data.title || data.series.map((s) => s.name).join(', ')}. Arrows to move, Enter to change.`}
        className={`h-full cursor-move overflow-hidden rounded-[4px] shadow-md outline-offset-1 ${picked ? 'touch-none outline-2 outline-accent' : ''}`}
        onPointerDown={(e) => {
          // With a finger, the first touch may be a scroll of the sheet.
          if (picked || e.pointerType !== 'touch') start(e, false);
          else e.stopPropagation();
        }}
        onClick={(e) => e.currentTarget.focus({ preventScroll: true })}
        onPointerMove={follow}
        onPointerUp={stop}
        onPointerCancel={() => ((drag.current = null), setBox(null))}
        onDoubleClick={onEdit}
        onKeyDown={(e) => {
          const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
          if (step) onChange(place(step[0] * 10, step[1] * 10, e.shiftKey));
          else if (e.key === 'Enter') onEdit();
          else if (e.key === 'Delete' || e.key === 'Backspace') onDelete();
          else return;
          e.preventDefault();
        }}
      >
        <Mini page={page} size={Math.max(w, h) * Math.min(2, devicePixelRatio || 1)} />
      </div>
      {picked && (
        <>
          <div className="absolute end-1.5 top-1.5 flex gap-1 rounded-lg bg-surface p-0.5 shadow-md">
            <Button tone="ghost" aria-label="Change the chart" icon={<Pencil size={15} />} onClick={onEdit} />
            <Button
              tone="ghost"
              aria-label="Save picture"
              icon={<ImageDown size={15} />}
              onClick={() => void save()}
            />
            <Button
              tone="ghost"
              aria-label="Delete the chart"
              icon={<Trash2 size={15} />}
              onClick={onDelete}
            />
          </div>
          <span
            aria-hidden
            data-size
            className="absolute -right-2 -bottom-2 size-5 cursor-nwse-resize touch-none rounded-full border-2 border-white bg-accent shadow"
            onPointerDown={(e) => start(e, true)}
            onPointerMove={follow}
            onPointerUp={stop}
            onPointerCancel={() => ((drag.current = null), setBox(null))}
          />
        </>
      )}
    </div>
  );
}

const areaText = ([a, b, c, d]: [number, number, number, number]) => `${cellId(a, b)}:${cellId(c, d)}`;
/** Which cells, which kind, which colours. */
export function ChartEditor({
  chart,
  start,
  get,
  on,
  onDone,
  onClose,
}: {
  chart?: SheetChart;
  start: [number, number, number, number] | null;
  get: Get;
  on: On;
  onDone: (c: Omit<SheetChart, 'id' | 'x' | 'y' | 'w' | 'h'>) => void;
  onClose: () => void;
}) {
  const [cells, setCells] = useState(start ? areaText(start) : '');
  const area = parseRef(cells);
  const cellsOf = area && !area.sheet ? chartFrom(area.area, get) : null;
  const from = cellsOf ?? (cells.trim() ? null : chart) ?? null;
  const text = JSON.stringify(
    from
      ? chartData(
          {
            ...(chart ?? {
              id: '',
              kind: 'columns',
              title: '',
              stacked: false,
              colors: [],
              x: 0,
              y: 0,
              w: 1,
              h: 1,
            }),
            ...from,
          },
          on,
        )
      : { names: [], series: [] },
  );
  const numbers = useMemo(() => JSON.parse(text) as ChartData, [text]);
  // The name of a single series is its title until another one is written.
  const now = useMemo<ChartData | undefined>(
    () =>
      chart && {
        ...numbers,
        kind: chart.kind,
        title: chart.title,
        stacked: chart.stacked,
        colors: chart.colors,
      },
    [chart, numbers],
  );
  return (
    <ChartSheet
      chart={now}
      colors={CHART_COLORS}
      bg="#ffffff"
      ink={INK}
      numbers={numbers}
      source={
        <Field label="Cells">
          <input
            className="field font-mono"
            dir="ltr"
            spellCheck={false}
            placeholder={chart ? 'The same cells' : 'A1:C5'}
            value={cells}
            onChange={(e) => setCells(e.target.value.toUpperCase())}
          />
        </Field>
      }
      onClose={onClose}
      onDone={(d) => {
        if (!from) return toast('Select at least two numbers to draw a chart');
        onDone({
          kind: d.kind,
          title: d.title,
          stacked: !!d.stacked,
          colors: d.colors,
          names: from.names,
          series: from.series,
        });
      }}
    />
  );
}
