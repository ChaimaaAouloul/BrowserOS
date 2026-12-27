import { cleanChart, type ChartData, type ChartKind } from './chart';
import { cellId, parseId, quoteSheet, type Result } from './sheet';

/** A chart on a sheet. It holds the names of cells, so it follows what is in them. */
export interface SheetChart {
  id: string;
  kind: ChartKind;
  title: string;
  stacked: boolean;
  colors: string[];
  /** Cells as in a formula: "=A2:A5", or "=Sales!A2:A5" for another sheet. Empty when there are none. */
  names: string;
  series: { name: string; values: string; as?: 'line' | 'area' }[];
  /** Place in pixels, from the corner of cell A1. */
  x: number;
  y: number;
  w: number;
  h: number;
}
type Get = (id: string) => Result;
type Area = [x0: number, y0: number, x1: number, y1: number];
/** Height of a row in the places of charts. */
export const ROW = 26;
const MAX_POINTS = 500;

const REF = /^=?(?:(?:'((?:[^']|'')+)'|([^'!]+))!)?\$?([A-Z]{1,3})\$?(\d+)(?::\$?([A-Z]{1,3})\$?(\d+))?$/i;
export function parseRef(ref: string): { sheet?: string; area: Area } | null {
  const m = REF.exec(ref.trim());
  if (!m) return null;
  const a = parseId((m[3] + m[4]).toUpperCase());
  const b = m[5] ? parseId((m[5] + m[6]).toUpperCase()) : a;
  if (Math.min(...a, ...b) < 0) return null;
  return {
    sheet: m[1]?.replace(/''/g, "'") ?? m[2],
    area: [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])],
  };
}
const refOf = (x0: number, y0: number, x1 = x0, y1 = y0) =>
  `=${cellId(x0, y0)}${x1 !== x0 || y1 !== y0 ? `:${cellId(x1, y1)}` : ''}`;
/** The same cells as Excel writes them: with the sheet, and pinned. */
export function fullRef(ref: string, own: string): string {
  const r = parseRef(ref);
  if (!r) return '';
  const pin = (x: number, y: number) => cellId(x, y).replace(/^([A-Z]+)/, '$$$1$$');
  const [a, b, c, d] = r.area;
  return `${quoteSheet(r.sheet ?? own)}!${pin(a, b)}${a !== c || b !== d ? `:${pin(c, d)}` : ''}`;
}

/** Finds names, titles and numbers in some cells, down the columns or along the rows. */
export function chartFrom(area: Area, get: Get): Pick<SheetChart, 'names' | 'series'> | null {
  const [x0, y0, x1, y1] = area;
  const [w, h] = [x1 - x0 + 1, y1 - y0 + 1];
  const down = h >= w || w === 1;
  const [lines, length] = down ? [w, h] : [h, w];
  const at = (s: number, i: number) => get(down ? cellId(x0 + s, y0 + i) : cellId(x0 + i, y0 + s)).value;
  const ref = (s: number, i: number, j = i) =>
    down ? refOf(x0 + s, y0 + i, x0 + s, y0 + j) : refOf(x0 + i, y0 + s, x0 + j, y0 + s);
  const has = (s: number, from: number, test: (v: unknown) => boolean) => {
    for (let i = from; i < length; i++) if (test(at(s, i))) return true;
    return false;
  };
  const isNumber = (v: unknown) => typeof v === 'number';
  const isYear = (v: unknown) => v === null || (isNumber(v) && +v! % 1 === 0 && +v! >= 1900 && +v! <= 2100);
  const named = lines > 1 && (has(0, 1, (v) => typeof v === 'string') || !has(0, 1, (v) => !isYear(v)));
  const first = named ? 1 : 0;
  let titled = false;
  for (let s = first; s < lines; s++) if (typeof at(s, 0) === 'string' && has(s, 1, isNumber)) titled = true;
  // Years over the columns are titles too, when what is under them is not only years.
  if (named && !titled && length > 1) {
    const all = (i: number) =>
      Array.from({ length: lines - 1 }, (_, s) => at(s + 1, i)).every((v) => v !== null && isYear(v));
    titled = all(0) && !all(1);
  }
  const from = titled ? 1 : 0;
  const series: SheetChart['series'] = [];
  for (let s = first; s < lines && series.length < 12; s++)
    if (has(s, from, isNumber))
      series.push({ name: titled ? ref(s, 0) : '', values: ref(s, from, length - 1) });
  return series.length ? { names: named ? ref(0, from, length - 1) : '', series } : null;
}

/** The chart with the numbers of this moment. `on` gives the cells of a sheet by its name. */
export function chartData(c: SheetChart, on: (sheet: string | undefined) => Get | undefined): ChartData {
  const list = (ref: string) => {
    const r = parseRef(ref);
    const get = r && on(r.sheet);
    if (!get) return [];
    const [a, b, x, y] = r.area;
    const out: Result['value'][] = [];
    for (let i = b; i <= y; i++)
      for (let j = a; j <= x && out.length < MAX_POINTS; j++) out.push(get(cellId(j, i)).value);
    return out;
  };
  const series = c.series.map((s) => ({
    name: `${list(s.name)[0] ?? ''}`,
    values: list(s.values).map((v) => (typeof v === 'number' ? v : 0)),
    as: s.as,
  }));
  const count = Math.max(0, ...series.map((s) => s.values.length));
  const names = list(c.names);
  return {
    kind: c.kind,
    title: c.title || (series.length === 1 ? series[0].name : ''),
    names: Array.from({ length: count }, (_, i) => (c.names ? `${names[i] ?? ''}` : `${i + 1}`)),
    series,
    stacked: c.stacked,
    colors: c.colors,
  };
}
const REFERENCE = (v: unknown) => (typeof v === 'string' && parseRef(v) ? v : '');
/** Charts from a file, without what is broken. */
export function cleanSheetCharts(raw: unknown): SheetChart[] {
  if (!Array.isArray(raw)) return [];
  return raw.slice(0, 50).flatMap((r: Partial<SheetChart>, n): SheetChart[] => {
    const shape = cleanChart({ ...r, names: [], series: Array.isArray(r?.series) ? r.series : null });
    if (!shape) return [];
    const series = r.series!.flatMap((s) =>
      REFERENCE(s?.values)
        ? [
            {
              name: REFERENCE(s.name),
              values: s.values,
              ...(s.as === 'line' || s.as === 'area' ? { as: s.as } : {}),
            },
          ]
        : [],
    );
    const size = (v: unknown, least: number, other: number) =>
      Number.isFinite(v) ? Math.max(least, v as number) : other;
    return series.length
      ? [
          {
            id: `c${n}`,
            kind: shape.kind,
            title: shape.title,
            stacked: !!shape.stacked,
            colors: shape.colors,
            names: REFERENCE(r.names),
            series,
            x: size(r.x, 0, 40),
            y: size(r.y, 0, 40),
            w: size(r.w, 120, 480),
            h: size(r.h, 90, 288),
          },
        ]
      : [];
  });
}
