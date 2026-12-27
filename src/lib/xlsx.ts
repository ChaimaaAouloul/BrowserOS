import { strFromU8, strToU8, unzipSync, zipSync, type Zippable } from 'fflate';
import { cleanFilter, entriesOf, hiddenRows, textAt, type Filter } from './filter';
import { chartXml, readChart } from './chart-xml';
import {
  asText,
  cellId,
  colName,
  evaluator,
  extent,
  literal,
  parseId,
  quoteSheet,
  shiftFormula,
  tokenize,
} from './sheet';
import { chartData, fullRef, parseRef, ROW, type SheetChart } from './sheet-chart';
import type { Cells, CellStyle, Format, Result } from './sheet';

/** Excel workbooks: .xlsx to our sheets and back. */
export interface SheetData {
  name: string;
  cells: Cells;
  styles: Record<string, CellStyle>;
  widths: Record<number, number>;
  charts?: SheetChart[];
  /** Columns and rows that stay in view while the rest scrolls. */
  frozen?: [number, number];
  filter?: Filter;
}
/** From a file that may hold anything. */
export function cleanFrozen(v: unknown): [number, number] | undefined {
  if (!Array.isArray(v)) return undefined;
  const [c, r] = [v[0], v[1]].map((n) => Math.trunc(Number(n)) || 0);
  return c >= 0 && r >= 0 && c <= 20 && r <= 50 && (c || r) ? [c, r] : undefined;
}
/** Columns that were never made wider or narrower. */
const WIDE = 96;
const MAX = 400 * 1024 * 1024;
export const MAX_COLS = 200;
export const MAX_ROWS = 20_000;
const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const NS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const PKG = 'http://schemas.openxmlformats.org/package/2006';
const DAY = 864e5;
const EPOCH = Date.UTC(1899, 11, 30);

const kids = (e: Element | undefined, tag: string) =>
  e ? [...e.children].filter((c) => c.localName === tag) : [];
const kid = (e: Element | undefined, ...path: string[]) =>
  path.reduce<Element | undefined>((x, tag) => kids(x, tag)[0], e);
const attr = (e: Element | undefined, name: string) => {
  for (const a of e?.attributes ?? []) if (a.localName === name) return a.value;
};

/** Is this number format a date? Colours, quoted words and escaped letters do not count. */
export function dateKind(code: string): 'date' | 'time' | 'both' | null {
  const c = code
    .split(';')[0]
    .replace(/"[^"]*"|\\.|_.|\*./g, '')
    .replace(/\[(?!h+\]|m+\]|s+\])[^\]]*\]/gi, '');
  const day = /[yd]/i.test(c) && !/general/i.test(c);
  const time = /[hs]/i.test(c) && !/general/i.test(c);
  return day ? (time ? 'both' : 'date') : time ? 'time' : /^m{3,}$/i.test(c.trim()) ? 'date' : null;
}
const BUILT_IN: Record<number, string> = {
  1: '0',
  2: '0.00',
  3: '#,##0',
  4: '#,##0.00',
  9: '0%',
  10: '0.00%',
  14: 'yyyy-mm-dd',
  15: 'd-mmm-yy',
  16: 'd-mmm',
  17: 'mmm-yy',
  18: 'h:mm',
  19: 'h:mm:ss',
  20: 'h:mm',
  21: 'h:mm:ss',
  22: 'yyyy-mm-dd h:mm',
  45: 'mm:ss',
  46: '[h]:mm:ss',
};
const two = (n: number) => `${n}`.padStart(2, '0');
function serialText(v: number, kind: 'date' | 'time' | 'both', old: boolean): string {
  const t = new Date(EPOCH + Math.round((v + (old ? 1462 : 0)) * 86400) * 1000);
  if (Number.isNaN(t.getTime())) return `${v}`;
  const clock = `${two(t.getUTCHours())}:${two(t.getUTCMinutes())}`;
  if (kind === 'time') return clock;
  const day = t.toISOString().slice(0, 10);
  return kind === 'both' && v % 1 ? `${day} ${clock}` : day;
}
/** Lighter (above 0) or darker, as Excel does with theme colours. */
const tinted = (hex: string, tint: number) =>
  `#${[0, 2, 4]
    .map((i) => parseInt(hex.slice(i, i + 2), 16))
    .map((c) => Math.round(tint < 0 ? c * (1 + tint) : c + (255 - c) * tint))
    .map((c) => Math.min(255, Math.max(0, c)).toString(16).padStart(2, '0'))
    .join('')}`;

/** `kept` counts the formulas we cannot compute: their last result is in the cell instead. */
export function readXlsx(data: Uint8Array): {
  sheets: SheetData[];
  kept: number;
  cut: boolean;
  /** Charts of kinds that we do not draw. */
  left: number;
} {
  let total = 0;
  let zip: Record<string, Uint8Array>;
  const bad = () => new Error('This Excel workbook is damaged or protected by a password.');
  try {
    zip = unzipSync(data, {
      filter: (f) => (total += f.originalSize) < MAX && /\.(xml|rels)$/i.test(f.name),
    });
  } catch {
    throw bad();
  }
  const xml = (path: string) => {
    if (!zip[path]) return undefined;
    const d = new DOMParser().parseFromString(strFromU8(zip[path]), 'application/xml');
    return d.getElementsByTagName('parsererror').length ? undefined : d.documentElement;
  };
  /** The files another file points to, by their name in it. */
  const links = (path: string) => {
    const [, folder, file] = /^(.*\/)?([^/]+)$/.exec(path)!;
    return new Map(
      kids(xml(`${folder ?? ''}_rels/${file}.rels`), 'Relationship').map((r) => {
        const t = attr(r, 'Target') ?? '';
        const full = new URL(t, `http://x/${path}`).pathname.slice(1);
        return [attr(r, 'Id'), decodeURI(full)];
      }),
    );
  };
  const book = xml('xl/workbook.xml');
  if (!book) throw bad();
  const old = /^(1|true)$/.test(attr(kid(book, 'workbookPr'), 'date1904') ?? '');
  const rels = new Map(
    kids(xml('xl/_rels/workbook.xml.rels'), 'Relationship').map((r) => {
      const t = attr(r, 'Target') ?? '';
      return [attr(r, 'Id'), t.startsWith('/') ? t.slice(1) : `xl/${t}`];
    }),
  );
  const target = (type: RegExp) => [...rels.values()].find((t) => type.test(t));

  // The words of a cell can be split in parts with different looks. Phonetic notes are not part of them.
  const words = (e: Element | undefined): string =>
    e
      ? [...e.children]
          .map((c) => (c.localName === 't' ? (c.textContent ?? '') : c.localName === 'r' ? words(c) : ''))
          .join('')
      : '';
  const strings = kids(xml(target(/sharedStrings/i) ?? 'xl/sharedStrings.xml'), 'si').map(words);

  const theme = kid(xml(target(/theme/i) ?? 'xl/theme/theme1.xml'), 'themeElements', 'clrScheme');
  const colors = [...(theme?.children ?? [])].map(
    (c) => attr(c.children[0], 'lastClr') ?? attr(c.children[0], 'val') ?? '',
  );
  // Excel counts light before dark.
  const palette = [1, 0, 3, 2, 4, 5, 6, 7, 8, 9].map((i) => colors[i]);
  const color = (e: Element | undefined) => {
    const rgb = attr(e, 'rgb')?.slice(-6) ?? palette[+(attr(e, 'theme') ?? -1)];
    return rgb && /^[0-9a-f]{6}$/i.test(rgb) ? tinted(rgb, +(attr(e, 'tint') ?? 0)) : undefined;
  };

  /** Colours of charts, which are written in another way than those of cells. */
  const scheme: Record<string, string> = Object.fromEntries(
    [...(theme?.children ?? [])].map((c, i) => [c.localName, colors[i]]),
  );
  const paint = (n: number) => `#${scheme[`accent${(n % 6) + 1}`] ?? '0d6a6e'}`.toLowerCase();
  const fill = (e: Element | undefined): string | undefined => {
    const c = (e?.localName === 'solidFill' ? e : kid(e, 'solidFill'))?.children[0];
    const name = { tx1: 'dk1', bg1: 'lt1', tx2: 'dk2', bg2: 'lt2' }[attr(c, 'val') ?? ''] ?? attr(c, 'val');
    const hex = c?.localName === 'srgbClr' ? name : scheme[name ?? ''];
    if (!hex || !/^[0-9a-f]{6}$/i.test(hex)) return;
    // Lighter: a part of the light, and the rest up to white.
    const mod = +(attr(kid(c, 'lumMod'), 'val') ?? 100_000) / 100_000;
    const off = +(attr(kid(c, 'lumOff'), 'val') ?? 0) / 100_000;
    return tinted(hex, off ? off : mod - 1);
  };
  let left = 0;
  const chartsOf = (path: string, root: Element, sheet: SheetData): SheetChart[] => {
    const drawing = links(path).get(attr(kid(root, 'drawing'), 'id'));
    const d = drawing && xml(drawing);
    if (!d) return [];
    const to = links(drawing);
    const usual = attr(kid(root, 'sheetFormatPr'), 'defaultColWidth');
    /** Columns nobody touched are wider here than in Excel: that must not stretch the chart. */
    const theirs = usual ? Math.round(+usual * 7 + 5) : 64;
    const place = (e: Element | undefined, wide = WIDE): [number, number] => {
      const n = (tag: string) => Number(kid(e, tag)?.textContent) || 0;
      let x = n('colOff') / 9525;
      for (let i = 0; i < n('col'); i++) x += sheet.widths[i] ?? wide;
      return [x, n('row') * ROW + (n('rowOff') / 9525) * (ROW / 20)];
    };
    return [...d.children].flatMap((a): SheetChart[] => {
      const graph = kid(a, 'graphicFrame', 'graphic', 'graphicData', 'chart');
      if (!graph) return [];
      const read = readChart(xml(to.get(attr(graph, 'id')) ?? ''), fill, paint);
      const own = (ref: string) => {
        const r = parseRef(ref);
        if (!r) return '';
        const [p, q, x, y] = r.area;
        const cells = `${cellId(p, q)}${p !== x || q !== y ? `:${cellId(x, y)}` : ''}`;
        return r.sheet && r.sheet.toLowerCase() !== sheet.name.toLowerCase()
          ? `=${quoteSheet(r.sheet)}!${cells}`
          : `=${cells}`;
      };
      const series = read?.refs.series.map((s, n) => ({
        name: own(s.name),
        values: own(s.values),
        as: read.chart.series[n].as,
      }));
      if (!read || !series?.every((s) => s.values)) {
        left++;
        return [];
      }
      const [x, y] = place(kid(a, 'from'));
      const [x1] = place(kid(a, 'from'), theirs);
      const [x2, y2] = place(kid(a, 'to'), theirs);
      const ext = kid(a, 'ext');
      const { kind, title, stacked, colors } = read.chart;
      return [
        {
          id: `c${chartCount++}`,
          kind,
          // One series gives its name to the chart by itself.
          title: series.length === 1 && title === read.chart.series[0].name && series[0].name ? '' : title,
          stacked: !!stacked,
          colors,
          names: own(read.refs.names),
          series,
          x: Math.round(x),
          y: Math.round(y),
          w: Math.round(Math.max(120, ext ? +(attr(ext, 'cx') ?? 0) / 9525 : x2 - x1)),
          h: Math.round(Math.max(90, ext ? +(attr(ext, 'cy') ?? 0) / 9525 : ((y2 - y) * 20) / ROW)),
        },
      ];
    });
  };
  let chartCount = 0;

  const st = xml(target(/styles/i) ?? 'xl/styles.xml');
  const codes = new Map(
    kids(kid(st, 'numFmts'), 'numFmt').map((n) => [+attr(n, 'numFmtId')!, attr(n, 'formatCode') ?? '']),
  );
  const bold = kids(kid(st, 'fonts'), 'font').map((f) => {
    const b = kid(f, 'b');
    return !!b && !/^(0|false)$/.test(attr(b, 'val') ?? '1');
  });
  const fills = kids(kid(st, 'fills'), 'fill').map((f) => {
    const p = kid(f, 'patternFill');
    return attr(p, 'patternType') === 'solid' ? color(kid(p, 'fgColor')) : undefined;
  });
  const looks = kids(kid(st, 'cellXfs'), 'xf').map((x) => {
    const n = +(attr(x, 'numFmtId') ?? 0);
    const code = codes.get(n) ?? BUILT_IN[n] ?? '';
    const date = dateKind(code);
    const align = attr(kid(x, 'alignment'), 'horizontal');
    const format: Format | undefined = date
      ? undefined
      : /%/.test(code)
        ? 'percent'
        : (n >= 5 && n <= 8) ||
            n === 42 ||
            n === 44 ||
            /\[\$[^\]-]|"?[$€£¥₹]|"[A-Z]{3}"/.test(code.replace(/\[\$-[^\]]*\]/g, ''))
          ? 'currency'
          : /#,##0\.0/.test(code)
            ? 'number'
            : undefined;
    const fill = fills[+(attr(x, 'fillId') ?? 0)];
    const style: CellStyle = {
      ...(bold[+(attr(x, 'fontId') ?? 0)] && { bold: true }),
      ...((align === 'left' || align === 'center' || align === 'right') && { align }),
      ...(fill && fill !== '#ffffff' && { fill }),
      ...(format && { format }),
    };
    return { date, style: Object.keys(style).length ? style : undefined };
  });

  const results: Record<string, string>[] = [];
  let cut = false;
  const filters: { out: SheetData; unseen: Set<number>; columns: number[]; area: Filter['area'] }[] = [];
  const sheets = kids(kid(book, 'sheets'), 'sheet').flatMap((s): SheetData[] => {
    const path = rels.get(attr(s, 'id')) ?? '';
    const root = xml(path);
    if (root?.localName !== 'worksheet') return []; // A chart on a page of its own.
    const out: SheetData = { name: attr(s, 'name') ?? 'Sheet', cells: {}, styles: {}, widths: {} };
    const result: Record<string, string> = {};
    const unseen = new Set<number>();
    const shared = new Map<string, { at: [number, number]; f: string }>();
    for (const c of kids(kid(root, 'cols'), 'col')) {
      const w = Math.round(+(attr(c, 'width') ?? 0) * 7 + 5);
      const to = Math.min(+attr(c, 'max')!, +attr(c, 'min')! + 60, MAX_COLS);
      if (w > 5)
        for (let i = +attr(c, 'min')!; i <= to; i++) out.widths[i - 1] = Math.min(480, Math.max(32, w));
    }
    let row = 0;
    for (const r of kids(kid(root, 'sheetData'), 'row')) {
      row = +(attr(r, 'r') ?? row + 1);
      if (/^(1|true)$/.test(attr(r, 'hidden') ?? '')) unseen.add(row - 1);
      let col = 0;
      for (const c of kids(r, 'c')) {
        const ref = attr(c, 'r');
        if (ref) col = parseId(ref)[0] + 1;
        else col++;
        const at: [number, number] = [col - 1, row - 1];
        if (col > MAX_COLS || row > MAX_ROWS) {
          cut ||= c.children.length > 0;
          continue;
        }
        const id = cellId(...at);
        const look = looks[+(attr(c, 's') ?? 0)];
        if (look?.style) out.styles[id] = look.style;
        const type = attr(c, 't');
        const v = kid(c, 'v')?.textContent ?? '';
        let text = '';
        if (type === 's') text = asText(strings[+v] ?? '');
        else if (type === 'inlineStr') text = asText(words(kid(c, 'is')));
        else if (type === 'str') text = asText(v);
        else if (type === 'b') text = v === '1' ? 'TRUE' : 'FALSE';
        else if (type === 'e') text = asText(v);
        else if (type === 'd') text = v.slice(0, 10);
        else if (v !== '') text = look?.date ? serialText(+v, look.date, old) : `${+v}`;
        if (text === "'") text = '';
        const fe = kid(c, 'f');
        if (fe) {
          const si = attr(fe, 't') === 'shared' ? attr(fe, 'si') : undefined;
          let f = fe.textContent ? `=${fe.textContent}` : '';
          if (si !== undefined) {
            if (f) shared.set(si, { at, f });
            else {
              const from = shared.get(si);
              if (from) f = shiftFormula(from.f, at[0] - from.at[0], at[1] - from.at[1]);
            }
          }
          if (f) {
            result[id] = text;
            text = f.replace(/_xlfn\.(_xlws\.)?/gi, '');
          }
        }
        if (text) out.cells[id] = text;
      }
    }
    results.push(result);
    const pane = kid(kid(kid(root, 'sheetViews'), 'sheetView'), 'pane');
    if (pane && /^frozen/.test(attr(pane, 'state') ?? ''))
      out.frozen = cleanFrozen([attr(pane, 'xSplit') ?? 0, attr(pane, 'ySplit') ?? 0]);
    const auto = kid(root, 'autoFilter');
    const area = /^\$?([A-Z]+)\$?(\d+):\$?([A-Z]+)\$?(\d+)$/.exec(attr(auto, 'ref') ?? '');
    if (area && unseen.size) {
      const [a, b] = [parseId(area[1] + area[2]), parseId(area[3] + area[4])];
      const columns = kids(auto, 'filterColumn').map((c) => a[0] + +(attr(c, 'colId') ?? 0));
      filters.push({ out, unseen, columns, area: [a[0], a[1] + 1, b[0], Math.min(b[1], MAX_ROWS - 1)] });
    }
    const charts = chartsOf(path, root, out);
    if (charts.length) out.charts = charts;
    return [out];
  });
  if (!sheets.length) throw bad();

  // A formula we do not understand, or compute differently, shows the result Excel had found.
  const list = sheets.flatMap((s, i) =>
    Object.entries(results[i]).map(([id, was]) => ({ s, id, was, key: `${s.name.toLowerCase()} ${id}` })),
  );
  const moving = list.some(({ s, id }) => /\b(TODAY|NOW|RAND|RANDBETWEEN)\(/i.test(s.cells[id]));
  let kept = 0;
  for (let open = list; open.length;) {
    const all = Object.fromEntries(sheets.map((s) => [s.name, s.cells]));
    const gets = new Map(sheets.map((s) => [s, evaluator(s.cells, all)]));
    open = open.filter(({ s, id, was }) => {
      const now = gets.get(s)!(id);
      if (now.error) return was.replace(/^'/, '') !== now.error;
      const then = literal(was);
      if (typeof now.value !== 'number' || was === '') return false;
      if (typeof then !== 'number') return true;
      return !moving && Math.abs(now.value - then) > 1e-7 * Math.max(1, Math.abs(then));
    });
    // Start with those that do not fail because of another one.
    const wrong = new Set(open.map((x) => x.key));
    const first = open.filter(({ s, id }) => {
      try {
        return !tokenize(s.cells[id].slice(1)).some((k) => {
          if (k.t !== 'ref' && k.t !== 'range') return false;
          const on = (k.sheet ?? s.name).toLowerCase();
          if (k.t === 'ref') return wrong.has(`${on} ${k.v}`);
          const [a, b] = k.v.split(':').map((x) => parseId(/\d/.test(x) ? x : `${x}1`));
          return open.some(({ s: o, id: other }) => {
            const [c, r] = parseId(other);
            return (
              o.name.toLowerCase() === on &&
              c >= a[0] &&
              c <= b[0] &&
              (!/\d/.test(k.v) || (r >= a[1] && r <= b[1]))
            );
          });
        });
      } catch {
        return true;
      }
    });
    for (const { s, id, was } of first.length ? first : open) {
      s.cells = { ...s.cells, [id]: was };
      if (!was) delete s.cells[id];
      kept++;
    }
    const done = new Set((first.length ? first : open).map((x) => x.key));
    open = open.filter((x) => !done.has(x.key));
  }
  // Whatever the rule of a filter is, it hides the entries that are on hidden rows only.
  const now = Object.fromEntries(sheets.map((s) => [s.name, s.cells]));
  for (const { out, unseen, columns, area } of filters) {
    const get = evaluator(out.cells, now);
    const off: Filter['off'] = {};
    for (const c of columns) {
      const [gone, there] = [new Set<string>(), new Set<string>()];
      for (let r = area[1]; r <= area[3]; r++)
        (unseen.has(r) ? gone : there).add(textAt(get, out.styles, c, r));
      off[c] = [...gone].filter((t) => !there.has(t));
    }
    out.filter = cleanFilter({ area, off });
  }
  return { sheets, kept, cut, left };
}

/* ---------- Writing ---------- */

const esc = (s: string) =>
  s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    // XML has no way to write these.
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '');
/** Functions that came after 2007 carry a prefix in the file. */
const NEW =
  /\b(CONCAT|TEXTJOIN|IFS|IFNA|XLOOKUP|DAYS|SWITCH|MAXIFS|MINIFS|XOR|ISOWEEKNUM|STDEV\.[SP]|VAR\.[SP]|PERCENTILE\.INC|QUARTILE\.INC|MODE\.SNGL|RANK\.EQ)\(/gi;
const ISO = /^(\d{4})-(\d{2})-(\d{2})(?: (\d{2}):(\d{2}))?$/;
const toSerial = (s: string) => {
  const m = ISO.exec(s);
  if (!m || +m[1] < 1901) return null;
  const t = Date.UTC(+m[1], +m[2] - 1, +m[3], +(m[4] ?? 0), +(m[5] ?? 0));
  return new Date(t).toISOString().slice(0, 10) === s.slice(0, 10)
    ? { v: (t - EPOCH) / DAY, time: !!m[4] }
    : null;
};
/** Excel refuses some characters and more than 31 of them. */
export function sheetName(name: string, taken: string[]): string {
  const base =
    name
      .replace(/[[\]:*?/\\]/g, ' ')
      .replace(/^'+|'+$/g, '')
      .trim()
      .slice(0, 31) || 'Sheet';
  const used = new Set(taken.map((t) => t.toLowerCase()));
  let out = base;
  for (let i = 2; used.has(out.toLowerCase()); i++) out = `${base.slice(0, 31 - `${i}`.length - 1)} ${i}`;
  return out;
}

/** Excel lists the entries that are shown. Without a row of titles it knows no filter, only hidden rows. */
const filterXml = (s: SheetData, get: (id: string) => Result) => {
  const f = s.filter;
  if (!f || !f.area[1]) return '';
  const [a, b, c, d] = f.area;
  const columns = Object.entries(f.off)
    .sort((x, y) => +x[0] - +y[0])
    .map(([col, off]) => {
      const on = entriesOf(get, s.styles, f.area, +col).filter(([t]) => !off.includes(t));
      const some = on.map(([t]) => t && `<filter val="${esc(t)}"/>`).join('');
      return `<filterColumn colId="${+col - a}"><filters${on.some(([t]) => !t) ? ' blank="1"' : ''}>${some}</filters></filterColumn>`;
    });
  return `<autoFilter ref="${cellId(a, b - 1)}:${cellId(c, d)}">${columns.join('')}</autoFilter>`;
};
const frozenXml = (f: SheetData['frozen']) => {
  if (!f) return '';
  const [c, r] = f;
  const pane = c && r ? 'bottomRight' : r ? 'bottomLeft' : 'topRight';
  return `<sheetViews><sheetView workbookViewId="0"><pane${c ? ` xSplit="${c}"` : ''}${r ? ` ySplit="${r}"` : ''} topLeftCell="${cellId(c, r)}" activePane="${pane}" state="frozen"/><selection pane="${pane}"/></sheetView></sheetViews>`;
};
export function writeXlsx(sheets: SheetData[], currency = 'EUR'): Uint8Array {
  const all = Object.fromEntries(sheets.map((s) => [s.name, s.cells]));
  const fills = [
    '<fill><patternFill patternType="none"/></fill>',
    '<fill><patternFill patternType="gray125"/></fill>',
  ];
  const xfs = ['<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>'];
  const known = new Map<string, number>([[JSON.stringify([0, false, '', undefined]), 0]]);
  const FMT = { auto: 0, number: 4, percent: 10, currency: 164, date: 165, time: 166 };
  const look = (st: CellStyle | undefined, date?: 'date' | 'time') => {
    const n = date ? FMT[date] : FMT[st?.format ?? 'auto'];
    const key = JSON.stringify([n, !!st?.bold, st?.fill ?? '', st?.align]);
    let i = known.get(key);
    if (i !== undefined) return i;
    let fill = 0;
    if (st?.fill && /^#[0-9a-f]{6}$/i.test(st.fill)) {
      const f = `<fill><patternFill patternType="solid"><fgColor rgb="FF${st.fill.slice(1).toUpperCase()}"/><bgColor indexed="64"/></patternFill></fill>`;
      fill = fills.indexOf(f);
      if (fill < 0) fill = fills.push(f) - 1;
    }
    i =
      xfs.push(
        `<xf numFmtId="${n}" fontId="${st?.bold ? 1 : 0}" fillId="${fill}" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1"${st?.align ? ` applyAlignment="1"><alignment horizontal="${st.align}"/></xf>` : '/>'}`,
      ) - 1;
    known.set(key, i);
    return i;
  };
  const files: Zippable = {};
  const drawings: number[] = [];
  let charts = 0;
  const link = (path: string, list: string[], type: string) =>
    (files[path] = strToU8(
      `${HEAD}<Relationships xmlns="${PKG}/relationships">${list.map((t, i) => `<Relationship Id="r${i + 1}" Type="${REL}/${type}" Target="${t}"/>`).join('')}</Relationships>`,
    ));
  const gets = new Map(sheets.map((s) => [s.name.toLowerCase(), evaluator(s.cells, all)]));
  const draw = (s: SheetData, n: number) => {
    drawings.push(n);
    const first = charts;
    const frames = s.charts!.map((c, i) => {
      charts++;
      const data = chartData(c, (name) => gets.get((name ?? s.name).toLowerCase()));
      files[`xl/charts/chart${charts}.xml`] = strToU8(
        HEAD +
          chartXml(data, '#1c2a31', undefined, c.h, {
            names: fullRef(c.names, s.name),
            series: c.series.map((x) => ({
              name: fullRef(x.name, s.name),
              values: fullRef(x.values, s.name),
            })),
          }),
      );
      let [col, x] = [0, c.x];
      while (x >= (s.widths[col] ?? WIDE) && col < MAX_COLS) x -= s.widths[col++] ?? WIDE;
      const row = Math.floor(c.y / ROW);
      const px = (v: number) => Math.round(v * 9525);
      return `<xdr:oneCellAnchor><xdr:from><xdr:col>${col}</xdr:col><xdr:colOff>${px(x)}</xdr:colOff><xdr:row>${row}</xdr:row><xdr:rowOff>${px(((c.y - row * ROW) * 20) / ROW)}</xdr:rowOff></xdr:from><xdr:ext cx="${px(c.w)}" cy="${px(c.h)}"/><xdr:graphicFrame macro=""><xdr:nvGraphicFramePr><xdr:cNvPr id="${i + 2}" name="Chart ${i + 1}"/><xdr:cNvGraphicFramePr/></xdr:nvGraphicFramePr><xdr:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/></xdr:xfrm><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/chart"><c:chart xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" r:id="r${i + 1}"/></a:graphicData></a:graphic></xdr:graphicFrame><xdr:clientData/></xdr:oneCellAnchor>`;
    });
    files[`xl/drawings/drawing${n}.xml`] = strToU8(
      `${HEAD}<xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="${REL}">${frames.join('')}</xdr:wsDr>`,
    );
    link(`xl/worksheets/_rels/sheet${n}.xml.rels`, [`../drawings/drawing${n}.xml`], 'drawing');
    link(
      `xl/drawings/_rels/drawing${n}.xml.rels`,
      frames.map((_, i) => `../charts/chart${first + i + 1}.xml`),
      'chart',
    );
  };
  sheets.forEach((s, n) => {
    const get = evaluator(s.cells, all);
    const ids = new Set([...Object.keys(s.cells), ...Object.keys(s.styles)]);
    const rows = new Map<number, [number, string][]>();
    for (const id of ids) {
      const [c, r] = parseId(id);
      const raw = s.cells[id] ?? '';
      const st = s.styles[id];
      const res = get(id);
      let formula = raw[0] === '=' && raw.length > 1 ? raw.slice(1) : '';
      if (formula)
        try {
          tokenize(formula);
        } catch {
          formula = '';
        }
      const serial = typeof res.value === 'string' ? toSerial(res.value) : null;
      const style = look(st, serial ? (serial.time ? 'time' : 'date') : undefined);
      const at = `<c r="${id}"${style ? ` s="${style}"` : ''}`;
      const f = formula && `<f>${esc(formula.replace(/;/g, ',').replace(NEW, '_xlfn.$1('))}</f>`;
      let xml: string;
      if (raw === '') xml = `${at}/>`;
      else if (raw[0] === '=' && !formula)
        xml = `${at} t="inlineStr"><is><t xml:space="preserve">${esc(raw)}</t></is></c>`;
      else if (res.error)
        xml = /^#(DIV\/0!|N\/A|NAME\?|NUM!|REF!|VALUE!)$/.test(res.error)
          ? `${at} t="e">${f}<v>${res.error}</v></c>`
          : `${at}>${f}</c>`;
      else if (serial) xml = `${at}>${f}<v>${serial.v}</v></c>`;
      else if (typeof res.value === 'number') xml = `${at}>${f}<v>${res.value}</v></c>`;
      else if (typeof res.value === 'boolean') xml = `${at} t="b">${f}<v>${res.value ? 1 : 0}</v></c>`;
      else if (f) xml = `${at} t="str">${f}<v>${esc(res.value ?? '')}</v></c>`;
      else xml = `${at} t="inlineStr"><is><t xml:space="preserve">${esc(res.value ?? '')}</t></is></c>`;
      if (!rows.has(r)) rows.set(r, []);
      rows.get(r)!.push([c, xml]);
    }
    const out = hiddenRows(s.filter, get, s.styles);
    for (const r of out) if (!rows.has(r)) rows.set(r, []);
    const [w, h] = extent(s.cells);
    const cols = Object.entries(s.widths)
      .map(([c, px]) => [+c + 1, (px - 5) / 7])
      .sort((a, b) => a[0] - b[0])
      .map(([c, x]) => `<col min="${c}" max="${c}" width="${x.toFixed(2)}" customWidth="1"/>`)
      .join('');
    files[`xl/worksheets/sheet${n + 1}.xml`] = strToU8(
      `${HEAD}<worksheet xmlns="${NS}"><dimension ref="A1:${cellId(Math.max(0, w - 1), Math.max(0, h - 1))}"/>${frozenXml(s.frozen)}<sheetFormatPr defaultColWidth="13" defaultRowHeight="15"/>${cols && `<cols>${cols}</cols>`}<sheetData>${[
        ...rows,
      ]
        .sort((a, b) => a[0] - b[0])
        .map(
          ([r, cs]) =>
            `<row r="${r + 1}"${out.has(r) ? ' hidden="1"' : ''}>${cs
              .sort((a, b) => a[0] - b[0])
              .map((x) => x[1])
              .join('')}</row>`,
        )
        .join(
          '',
        )}</sheetData>${filterXml(s, get)}${s.charts?.length ? `<drawing xmlns:r="${REL}" r:id="r1"/>` : ''}</worksheet>`,
    );
    if (s.charts?.length) draw(s, n + 1);
  });
  const sign =
    new Intl.NumberFormat('en', { style: 'currency', currency, currencyDisplay: 'narrowSymbol' })
      .formatToParts(1)
      .find((p) => p.type === 'currency')?.value ?? currency;
  files['xl/styles.xml'] = strToU8(
    `${HEAD}<styleSheet xmlns="${NS}"><numFmts count="3"><numFmt numFmtId="164" formatCode="${esc(`#,##0.00\\ "${sign}"`)}"/><numFmt numFmtId="165" formatCode="yyyy\\-mm\\-dd"/><numFmt numFmtId="166" formatCode="yyyy\\-mm\\-dd\\ hh:mm"/></numFmts><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="${fills.length}">${fills.join('')}</fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="${xfs.length}">${xfs.join('')}</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`,
  );
  // Excel and LibreOffice find a filter by this hidden name.
  const names = sheets
    .map((s, i) => {
      if (!s.filter?.area[1]) return '';
      const [a, b, c, d] = s.filter.area;
      return `<definedName name="_xlnm._FilterDatabase" localSheetId="${i}" hidden="1">${esc(quoteSheet(s.name))}!$${colName(a)}$${b}:$${colName(c)}$${d + 1}</definedName>`;
    })
    .join('');
  files['xl/workbook.xml'] = strToU8(
    `${HEAD}<workbook xmlns="${NS}" xmlns:r="${REL}"><sheets>${sheets.map((s, i) => `<sheet name="${esc(s.name)}" sheetId="${i + 1}" r:id="r${i + 1}"/>`).join('')}</sheets>${names && `<definedNames>${names}</definedNames>`}<calcPr calcId="0" fullCalcOnLoad="1"/></workbook>`,
  );
  files['xl/_rels/workbook.xml.rels'] = strToU8(
    `${HEAD}<Relationships xmlns="${PKG}/relationships">${sheets.map((_, i) => `<Relationship Id="r${i + 1}" Type="${REL}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rs" Type="${REL}/styles" Target="styles.xml"/></Relationships>`,
  );
  files['_rels/.rels'] = strToU8(
    `${HEAD}<Relationships xmlns="${PKG}/relationships"><Relationship Id="r1" Type="${REL}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
  );
  const part = 'application/vnd.openxmlformats-officedocument.spreadsheetml';
  files['[Content_Types].xml'] = strToU8(
    `${HEAD}<Types xmlns="${PKG}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${part}.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="${part}.styles+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="${part}.worksheet+xml"/>`).join('')}${drawings.map((n) => `<Override PartName="/xl/drawings/drawing${n}.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/>`).join('')}${Array.from({ length: charts }, (_, n) => `<Override PartName="/xl/charts/chart${n + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.drawingml.chart+xml"/>`).join('')}</Types>`,
  );
  return zipSync(files, { level: 6 });
}
