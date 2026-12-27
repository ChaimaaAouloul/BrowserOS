// i18n: list
import { tr } from '@/i18n';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Bold,
  ChartColumn,
  Download,
  FilePlus2,
  FolderOpen,
  PaintBucket,
  Plus,
  Redo2,
  Search,
  Sigma,
  Save,
  Table2,
  Undo2,
} from 'lucide-react';
import { memo, useEffect, useMemo, useRef, useState } from 'react';
import {
  cellId,
  colName,
  display,
  evaluator,
  extent,
  FUNCTION_NAMES,
  moveRefs,
  parseCsv,
  parseId,
  renameRefs,
  shiftFormula,
  toCsv,
  type Cells,
  type CellStyle,
  type Format,
  type Result,
} from '@/lib/sheet';
import { placesOf, replaceAll } from '@/lib/find';
import { Pivot } from './Pivot';
import type { Table } from '@/lib/pivot';
import { FindBar } from '@/ui/FindBar';
import { svgText, svgToPng } from '@/lib/svg';
import { MAX_COLS, MAX_ROWS, readXlsx, sheetName, writeXlsx, type SheetData } from '@/lib/xlsx';
import { mimeOf } from '@/os/mime';
import {
  askConfirm,
  askText,
  clamp,
  cx,
  openMenu,
  saveAs,
  toast,
  toastError,
  useDocument,
  useShortcut,
  type MenuItem,
} from '@/os/sdk';
import { Button, Divider, Sheet, Toolbar } from '@/ui';

interface Book {
  sheets: SheetData[];
  active: number;
}
const blank = (name = tr('Sheet 1')): SheetData => ({ name, cells: {}, styles: {}, widths: {} });
/** Room for more than what is filled in. */
const room = (s: SheetData): [number, number] => {
  const [w, h] = extent(s.cells);
  return [clamp(w + 6, 26, MAX_COLS), clamp(h + 50, 200, MAX_ROWS)];
};
const HEAD_W = 44;
const HEAD_H = 26;
/** Dark text on light fills, light text on dark ones. */
const ink = (fill: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(fill.slice(i, i + 2), 16));
  return 0.299 * r + 0.587 * g + 0.114 * b > 130 ? '#1a1a1a' : '#ffffff';
};
type Pos = [number, number];
const FILLS = ['', '#fbe7a1', '#cfe8c9', '#c9e2f0', '#f3cdc4', '#ddd3ec'];
const FILL_NAMES = ['No fill', 'Yellow', 'Green', 'Blue', 'Red', 'Purple'];

interface RowProps {
  r: number;
  sheet: SheetData;
  cols: number;
  height: number;
  get: (id: string) => Result;
  /** Selected columns in this row, and the active one. */
  from: number;
  to: number;
  at: number;
}
const Row = memo(function Row({ r, sheet, cols, height, get, from, to, at }: RowProps) {
  return (
    <tr style={{ height }}>
      <th
        scope="row"
        data-row={r}
        className={cx(
          'sticky left-0 z-10 border-e border-b border-line bg-sunken text-xs font-normal',
          from >= 0 ? 'font-semibold text-fg' : 'text-muted',
        )}
      >
        {r + 1}
      </th>
      {Array.from({ length: cols }, (_, c) => {
        const id = cellId(c, r);
        const st = sheet.styles[id];
        const res = get(id);
        const num = typeof res.value === 'number';
        return (
          <td
            key={c}
            id={`${id}`}
            data-c={c}
            data-r={r}
            className={cx(
              'overflow-hidden border-e border-b border-line px-1.5 text-ellipsis whitespace-nowrap',
              res.error && 'text-danger',
              st?.bold && 'font-bold',
              c === at && 'outline-2 -outline-offset-2 outline-accent',
            )}
            style={{
              textAlign: st?.align ?? (num ? 'right' : undefined),
              color: st?.fill ? ink(st.fill) : undefined,
              background:
                c >= from && c <= to && from >= 0 && c !== at
                  ? `color-mix(in srgb, var(--accent) 20%, ${st?.fill || 'var(--surface)'})`
                  : st?.fill || undefined,
            }}
          >
            {display(res, st?.format)}
          </td>
        );
      })}
    </tr>
  );
});

export default function Sheets() {
  const [book, setBook] = useState<Book>(() => ({ sheets: [blank()], active: 0 }));
  const sheet = book.sheets[book.active] ?? book.sheets[0];
  const { cells, styles } = sheet;
  const [cols, rows] = useMemo(() => room(sheet), [sheet]);
  // Fingers need taller rows.
  const [rowH] = useState(() => (matchMedia('(pointer: coarse)').matches ? 36 : 26));
  /** First and last row drawn. A long sheet only draws the part you see. */
  const [view, setView] = useState<Pos>([0, 60]);
  const past = useRef<Book[]>([]);
  const future = useRef<Book[]>([]);
  const [at, setAt] = useState<Pos>([0, 0]);
  const [end, setEnd] = useState<Pos>([0, 0]);
  const [draft, setDraft] = useState<string | null>(null);
  const [inCell, setInCell] = useState(false);
  const [chart, setChart] = useState(false);
  const [pivot, setPivot] = useState<(Table & { titles: number | null }) | null>(null);
  const [fillOpen, setFillOpen] = useState(false);
  const grid = useRef<HTMLDivElement>(null);
  const bar = useRef<HTMLInputElement>(null);
  const cellInput = useRef<HTMLInputElement>(null);
  const clip = useRef<{ text: string; at: Pos; cells: string[][] } | null>(null);
  const get = useMemo(
    () => evaluator(cells, Object.fromEntries(book.sheets.map((s) => [s.name, s.cells]))),
    [cells, book.sheets],
  );
  const [x0, x1] = [Math.min(at[0], end[0]), Math.max(at[0], end[0])];
  const [y0, y1] = [Math.min(at[1], end[1]), Math.max(at[1], end[1])];
  const id = cellId(...at);

  const doc = useDocument({
    ext: '.bsheet',
    folder: 'documents',
    untitled: 'Spreadsheet',
    load: async (blob, node) => {
      let next: Book;
      let copy = false;
      if (/\.(csv|tsv)$/i.test(node.name)) {
        const lines = parseCsv(await blob.text());
        if (lines.length > MAX_ROWS || lines.some((l) => l.length > MAX_COLS))
          throw new Error(`Sheets opens tables of up to ${MAX_ROWS} rows and ${MAX_COLS} columns.`);
        const cells: Cells = {};
        lines.forEach((row, r) => row.forEach((v, c) => v && (cells[cellId(c, r)] = v)));
        next = { sheets: [{ ...blank(), cells }], active: 0 };
      } else if (/\.xlsx$/i.test(node.name)) {
        const x = readXlsx(new Uint8Array(await blob.arrayBuffer()));
        next = { sheets: x.sheets, active: 0 };
        copy = true;
        toast(
          x.cut
            ? `This workbook is very large: only the first ${MAX_ROWS} rows and ${MAX_COLS} columns are here.`
            : x.kept
              ? `Formulas that are not known here: ${x.kept}. Their results are kept.`
              : 'Opened as a copy. The Excel file stays as it is.',
        );
      } else {
        const j = JSON.parse(await blob.text()) as Partial<Book & SheetData>;
        // The first version had a single sheet.
        const list = Array.isArray(j.sheets) ? j.sheets : j.cells ? [{ ...j, name: tr('Sheet 1') }] : [];
        if (!list.length || list.some((s) => typeof s?.cells !== 'object' || !s.cells))
          throw new Error('This is not a BrowserOS spreadsheet.');
        const names: string[] = [];
        next = {
          active: clamp(Math.trunc(Number(j.active) || 0), 0, list.length - 1),
          sheets: list.map((s) => {
            const name = sheetName(String(s.name ?? ''), names);
            names.push(name);
            return {
              name,
              cells: Object.fromEntries(
                Object.entries(s.cells!).filter(
                  ([k, v]) => /^[A-Z]{1,3}\d+$/.test(k) && typeof v === 'string',
                ),
              ),
              styles: s.styles ?? {},
              widths: s.widths ?? {},
            };
          }),
        };
      }
      past.current = [];
      future.current = [];
      setBook(next);
      home();
      return copy ? 'copy' : undefined;
    },
    // A CSV file stays a CSV file.
    serialize: () =>
      doc.node && /\.csv$/i.test(doc.node.name)
        ? csv()
        : JSON.stringify({ format: 'browseros-sheet', version: 2, ...book }),
  });
  const home = () => {
    setAt([0, 0]);
    setEnd([0, 0]);
    setDraft(null);
    setInCell(false);
    setView([0, 60]);
    grid.current?.scrollTo(0, 0);
  };

  const commit = (next: Book) => {
    past.current = [...past.current.slice(-60), book];
    future.current = [];
    setBook(next);
    doc.touch();
  };
  const undo = () => {
    const p = past.current.pop();
    if (p) (future.current.push(book), setBook(p), doc.touch());
  };
  const redo = () => {
    const n = future.current.pop();
    if (n) (past.current.push(book), setBook(n), doc.touch());
  };
  /** The same book with this sheet changed. */
  const change = (p: Partial<SheetData>): Book => ({
    ...book,
    sheets: book.sheets.map((s) => (s === sheet ? { ...s, ...p } : s)),
  });
  const write = (changes: Cells) => {
    const next = { ...cells };
    for (const [k, v] of Object.entries(changes)) {
      if (v) next[k] = v;
      else delete next[k];
    }
    commit(change({ cells: next }));
  };
  const each = (f: (id: string, c: number, r: number) => void) => {
    for (let r = y0; r <= y1; r++) for (let c = x0; c <= x1; c++) f(cellId(c, r), c, r);
  };
  const style = (p: CellStyle) => {
    const next = { ...styles };
    each((k) => (next[k] = { ...next[k], ...p }));
    commit(change({ styles: next }));
  };
  const go = (c: number, r: number, extend = false) => {
    const p: Pos = [clamp(c, 0, cols - 1), clamp(r, 0, rows - 1)];
    if (!extend) setAt(p);
    setEnd(p);
    // Keep the cell clear of the sticky headers.
    const box = grid.current;
    if (!box) return;
    const [l, t] = [left(p[0]), HEAD_H + p[1] * rowH];
    const [x, y] = [box.scrollLeft, box.scrollTop];
    if (l - HEAD_W < x) box.scrollLeft = l - HEAD_W;
    else if (l + width(p[0]) > x + box.clientWidth) box.scrollLeft = l + width(p[0]) - box.clientWidth;
    if (t - HEAD_H < y) box.scrollTop = t - HEAD_H;
    else if (t + rowH > y + box.clientHeight) box.scrollTop = t + rowH - box.clientHeight;
  };
  const width = (c: number) => sheet.widths[c] ?? 96;
  const left = (c: number) => Array.from({ length: c }, (_, i) => width(i)).reduce((a, b) => a + b, HEAD_W);
  const look = () => {
    const box = grid.current;
    if (!box) return;
    // In steps of ten rows, so that scrolling does not draw everything again each time.
    const first = Math.max(0, Math.floor((box.scrollTop - HEAD_H) / rowH / 10) * 10 - 10);
    const last = first + Math.ceil(box.clientHeight / rowH / 10) * 10 + 30;
    if (first !== view[0] || last !== view[1]) setView([first, last]);
  };
  const [find, setFind] = useState<string | null>(null);
  const [visited, setVisited] = useState(false);
  /** Cells with the word in what they show or in what was typed, row by row. */
  const found = useMemo(() => {
    if (!find) return [];
    return Object.keys(cells)
      .filter(
        (k) => placesOf(cells[k], find).length || placesOf(display(get(k), styles[k]?.format), find).length,
      )
      .map((k) => ({ k, p: parseId(k)! }))
      .sort((a, b) => a.p[1] - b.p[1] || a.p[0] - b.p[0]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [find, cells]);
  const hit = visited ? found.findIndex((f) => f.k === id) : -1;
  const step = (d: 1 | -1) => {
    if (!found.length) return;
    const after = (f: (typeof found)[number]) => (f.p[1] - at[1] || f.p[0] - at[0]) * d > 0;
    const order = d > 0 ? found : [...found].reverse();
    const next = (visited ? order.find(after) : order.find((f) => f.k === id || after(f))) ?? order[0];
    setVisited(true);
    go(next.p[0], next.p[1]);
  };
  const replace = (by: string) => {
    if (hit < 0) return step(1);
    // A result of a formula has nothing to replace: only what was typed changes.
    write({ [id]: replaceAll(cells[id], find!, by) });
    step(1);
  };
  const replaceEverywhere = (by: string) => {
    const changes: Cells = {};
    for (const { k } of found) {
      const t = replaceAll(cells[k], find!, by);
      if (t !== cells[k]) changes[k] = t;
    }
    write(changes);
    toast(`${Object.keys(changes).length} cells changed`);
  };
  const toggleFind = () => (setFind(find === null ? '' : null), setVisited(false));
  useShortcut('f', toggleFind);
  const begin = (text: string, cell = true) => (setDraft(text), setInCell(cell));
  const finish = (dc: number, dr: number) => {
    if (draft !== null && draft !== (cells[id] ?? '')) write({ [id]: draft });
    setDraft(null);
    setInCell(false);
    if (dc || dr) go(at[0] + dc, at[1] + dr);
    grid.current?.focus();
  };
  useEffect(() => {
    if (inCell) cellInput.current?.focus();
  }, [inCell]);

  const selected = () => {
    const out: string[][] = [];
    for (let r = y0; r <= y1; r++)
      out.push(Array.from({ length: x1 - x0 + 1 }, (_, i) => cells[cellId(x0 + i, r)] ?? ''));
    return out;
  };
  const copy = (e: React.ClipboardEvent, cut = false) => {
    if (draft !== null) return;
    const text = selected()
      .map((row, r) => row.map((_, c) => display(get(cellId(x0 + c, y0 + r)))).join('\t'))
      .join('\n');
    clip.current = { text, at: [x0, y0], cells: selected() };
    e.clipboardData.setData('text/plain', text);
    e.preventDefault();
    if (cut) clear();
  };
  const paste = (e: React.ClipboardEvent) => {
    if (draft !== null) return;
    e.preventDefault();
    const text = e.clipboardData.getData('text/plain');
    const own = clip.current && clip.current.text === text ? clip.current : null;
    const lines = own ? own.cells : parseCsv(text, '\t');
    if (!lines.length) return;
    const out: Cells = {};
    lines.forEach((row, r) =>
      row.forEach((v, c) => {
        if (x0 + c >= MAX_COLS || y0 + r >= MAX_ROWS) return;
        out[cellId(x0 + c, y0 + r)] = own ? shiftFormula(v, x0 - own.at[0], y0 - own.at[1]) : v;
      }),
    );
    write(out);
    setAt([x0, y0]);
    setEnd([clamp(x0 + lines[0].length - 1, 0, MAX_COLS - 1), clamp(y0 + lines.length - 1, 0, MAX_ROWS - 1)]);
  };
  const clear = () => {
    const out: Cells = {};
    each((k) => (out[k] = ''));
    write(out);
  };
  const fillDown = () => {
    const out: Cells = {};
    each((k, c, r) => r > y0 && (out[k] = shiftFormula(cells[cellId(c, y0)] ?? '', 0, r - y0)));
    write(out);
  };
  const key = (e: React.KeyboardEvent) => {
    if (draft !== null || e.target !== grid.current) return;
    const mod = e.ctrlKey || e.metaKey;
    const [c, r] = end;
    const moves: Record<string, Pos> = {
      ArrowUp: [0, -1],
      ArrowDown: [0, 1],
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
      PageDown: [0, 15],
      PageUp: [0, -15],
    };
    if (moves[e.key]) {
      const [dc, dr] = moves[e.key];
      if (mod) go(dc ? (dc > 0 ? cols - 1 : 0) : c, dr ? (dr > 0 ? rows - 1 : 0) : r, e.shiftKey);
      else go(c + dc, r + dr, e.shiftKey);
    } else if (e.key === 'Home') go(0, mod ? 0 : r, e.shiftKey);
    else if (e.key === 'Enter' || e.key === 'F2') begin(cells[id] ?? '');
    else if (e.key === 'Delete' || e.key === 'Backspace') clear();
    else if (mod && e.key.toLowerCase() === 'd') fillDown();
    else if (mod && e.key.toLowerCase() === 'a') (setAt([0, 0]), setEnd([cols - 1, rows - 1]));
    else if (!mod && !e.altKey && e.key.length === 1) begin(e.key);
    else return;
    e.preventDefault();
  };
  useShortcut('b', () => style({ bold: !styles[id]?.bold }));
  useShortcut('z', (e) => draft === null && (e.shiftKey ? redo() : undo()));
  useShortcut('y', () => draft === null && redo());

  const csv = () => {
    const [mc, mr] = extent(cells).map((n) => Math.max(0, n - 1));
    return toCsv(
      Array.from({ length: mr + 1 }, (_, r) =>
        Array.from({ length: mc + 1 }, (_, c) => display(get(cellId(c, r)))),
      ),
    );
  };

  const name = ((doc.node ?? doc.origin)?.name ?? tr('Spreadsheet')).replace(/\.\w+$/, '');
  const excel = () => {
    try {
      const file = writeXlsx(book.sheets);
      void saveAs(new Blob([file as BlobPart], { type: mimeOf('a.xlsx') }), `${name}.xlsx`);
    } catch (e) {
      toastError(e);
    }
  };
  const under = (e: React.MouseEvent, items: MenuItem[]) => {
    const r = e.currentTarget.getBoundingClientRect();
    openMenu(r.left, r.bottom + 4, items);
  };

  /** Adds (n above 0) or removes rows or columns. Formulas on every sheet follow. */
  const move = (axis: 'row' | 'col', from: number, n: number) => {
    const k = axis === 'col' ? 0 : 1;
    if (n > 0 && extent(cells)[k] + n > [MAX_COLS, MAX_ROWS][k]) return toast('There is no room left here');
    const shift = <T,>(o: Record<string, T>) => {
      const out: Record<string, T> = {};
      for (const [key, v] of Object.entries(o)) {
        const p = parseId(key);
        if (p[k] >= from) {
          if (n < 0 && p[k] < from - n) continue;
          p[k] += n;
        }
        out[cellId(...p)] = v;
      }
      return out;
    };
    const widths =
      axis === 'row'
        ? sheet.widths
        : Object.fromEntries(
            Object.entries(sheet.widths)
              .filter(([c]) => n > 0 || +c < from || +c >= from - n)
              .map(([c, w]) => [+c >= from ? +c + n : +c, w]),
          );
    commit({
      ...book,
      sheets: book.sheets.map((s) => {
        const here = s === sheet;
        const moved = Object.fromEntries(
          Object.entries(here ? shift(s.cells) : s.cells).map(([key, v]) => [
            key,
            moveRefs(v, axis, from, n, sheet.name, here),
          ]),
        );
        return here ? { ...s, cells: moved, styles: shift(s.styles), widths } : { ...s, cells: moved };
      }),
    });
    const start: Pos = axis === 'row' ? [x0, from] : [from, y0];
    setAt(start);
    setEnd(start);
  };
  const rowItems = (): MenuItem[] => {
    const n = y1 - y0 + 1;
    return [
      { label: 'Add a row above', onClick: () => move('row', y0, 1) },
      { label: 'Add a row below', onClick: () => move('row', y1 + 1, 1) },
      { label: n > 1 ? `Delete ${n} rows` : 'Delete the row', onClick: () => move('row', y0, -n) },
    ];
  };
  const colItems = (): MenuItem[] => {
    const n = x1 - x0 + 1;
    return [
      { label: 'Add a column before', onClick: () => move('col', x0, 1) },
      { label: 'Add a column after', onClick: () => move('col', x1 + 1, 1) },
      { label: n > 1 ? `Delete ${n} columns` : 'Delete the column', onClick: () => move('col', x0, -n) },
    ];
  };
  /** The selection, or the whole table around one cell, without its row of titles. */
  const table = () => {
    let [a, b, c, d] = [x0, y0, x1, y1];
    const [w, h] = extent(cells);
    [c, d] = [Math.min(c, w - 1), Math.min(d, h - 1)];
    const filled = (x: number, y: number, x2: number, y2: number) => {
      for (let r = y; r <= y2; r++) for (let i = x; i <= x2; i++) if (cells[cellId(i, r)]) return true;
      return false;
    };
    if (b >= d) {
      [a, b, c, d] = [at[0], at[1], at[0], at[1]];
      for (let grown = true; grown;) {
        grown = false;
        if (a > 0 && filled(a - 1, b, a - 1, d)) (a--, (grown = true));
        if (b > 0 && filled(a, b - 1, c, b - 1)) (b--, (grown = true));
        if (c < w - 1 && filled(c + 1, b, c + 1, d)) (c++, (grown = true));
        if (d < h - 1 && filled(a, d + 1, c, d + 1)) (d++, (grown = true));
      }
    }
    if (b >= d) return null;
    // Titles over numbers or dates stay on top. So does a first row in bold.
    const kind = (v: unknown) =>
      typeof v === 'string' ? (/^\d{4}-\d\d-\d\d/.test(v) ? 'date' : 'text') : typeof v;
    const titled =
      Array.from({ length: c - a + 1 }, (_, i) => a + i).some((x) => {
        const top = get(cellId(x, b)).value;
        const next = get(cellId(x, b + 1)).value;
        return typeof top === 'string' && kind(top) === 'text' && next !== null && kind(next) !== 'text';
      }) ||
      (!!styles[cellId(a, b)]?.bold && !styles[cellId(a, b + 1)]?.bold);
    return { a, c, first: titled ? b + 1 : b, d, titles: titled ? b : null };
  };
  /** Sorts that table by the column of the active cell. */
  const sort = (down: boolean) => {
    const t = table();
    if (!t) return toast('Select a table with at least two rows');
    const { a, c, d, first } = t;
    const value = (r: number) => get(cellId(at[0], r)).value;
    const order = Array.from({ length: d - first + 1 }, (_, i) => first + i);
    const names = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });
    order.sort((p, q) => {
      const [x, y] = [value(p), value(q)];
      if (x === null || y === null) return x === y ? 0 : x === null ? 1 : -1; // Empty cells go last.
      const both = typeof x === 'number' && typeof y === 'number';
      const by = both
        ? x - y
        : typeof x !== typeof y
          ? typeof x === 'number'
            ? -1
            : 1
          : names.compare(`${x}`, `${y}`);
      return down ? -by : by;
    });
    const [next, look] = [{ ...cells }, { ...styles }];
    order.forEach((from, i) => {
      for (let x = a; x <= c; x++) {
        const [src, to] = [cellId(x, from), cellId(x, first + i)];
        if (cells[src]) next[to] = shiftFormula(cells[src], 0, first + i - from);
        else delete next[to];
        if (styles[src]) look[to] = styles[src];
        else delete look[to];
      }
    });
    commit(change({ cells: next, styles: look }));
  };
  const sortItems = (): MenuItem[] => [
    { label: 'Sort A to Z, small to large', onClick: () => sort(false) },
    { label: 'Sort Z to A, large to small', onClick: () => sort(true) },
    { label: 'Summary table', onClick: summarize },
  ];

  /* ---------- Several sheets ---------- */
  const show = (i: number) => {
    if (i === book.active) return;
    if (draft !== null) finish(0, 0);
    setBook((b) => ({ ...b, active: i }));
    home();
  };
  const summarize = () => {
    const t = table();
    if (!t || t.titles === null || t.a === t.c)
      return toast('Click in a table with titles on top and at least two columns');
    setPivot(t);
  };
  const addSheet = (like?: SheetData) => {
    const names = book.sheets.map((s) => s.name);
    const n = like ? sheetName(like.name, names) : sheetName(`${tr('Sheet')} ${names.length + 1}`, names);
    commit({ sheets: [...book.sheets, like ? { ...like, name: n } : blank(n)], active: book.sheets.length });
    home();
  };
  const rename = async (i: number) => {
    const s = book.sheets[i];
    const typed = await askText({ title: 'Rename sheet', value: s.name, ok: 'Rename' });
    if (!typed?.trim() || typed === s.name) return;
    const n = sheetName(
      typed,
      book.sheets.filter((x) => x !== s).map((x) => x.name),
    );
    commit({
      ...book,
      sheets: book.sheets.map((x) => ({
        ...x,
        name: x === s ? n : x.name,
        cells: Object.fromEntries(Object.entries(x.cells).map(([k, v]) => [k, renameRefs(v, s.name, n)])),
      })),
    });
  };
  const removeSheet = async (i: number) => {
    const s = book.sheets[i];
    if (
      Object.keys(s.cells).length &&
      !(await askConfirm({
        title: `Delete the sheet “${s.name}”?`,
        body: 'You can undo this.',
        ok: 'Delete',
        danger: true,
      }))
    )
      return;
    const left = book.sheets.filter((x) => x !== s);
    commit({ sheets: left, active: clamp(book.active - (i < book.active ? 1 : 0), 0, left.length - 1) });
    home();
  };
  const tabItems = (i: number): MenuItem[] => [
    { label: 'Rename', onClick: () => void rename(i) },
    { label: 'Duplicate', onClick: () => addSheet(book.sheets[i]) },
    { label: 'Delete', danger: true, disabled: book.sheets.length < 2, onClick: () => void removeSheet(i) },
  ];

  const cellAt = (e: React.PointerEvent): Pos | null => {
    const td = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('td[data-c]');
    return td && grid.current?.contains(td) ? [+td.dataset.c!, +td.dataset.r!] : null;
  };
  const dragging = useRef(false);
  const down = (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).tagName === 'INPUT') return;
    const side = (e.target as HTMLElement).closest<HTMLElement>('th[data-row]');
    const p: Pos | null = side ? [0, +side.dataset.row!] : cellAt(e);
    if (!p) return;
    // A right click inside the selection keeps it for the menu.
    if (e.button && draft === null && p[1] >= y0 && p[1] <= y1 && (side || (p[0] >= x0 && p[0] <= x1)))
      return;
    if (side) {
      if (draft !== null) finish(0, 0);
      if (!e.shiftKey) setAt(p);
      return setEnd([cols - 1, p[1]]);
    }
    // While typing a formula, clicking a cell inserts its name.
    if (draft?.[0] === '=' && /[-+*/^&=<>(,;:]$/.test(draft)) {
      e.preventDefault();
      return setDraft(draft + cellId(...p));
    }
    if (draft !== null) finish(0, 0);
    if (e.shiftKey) return setEnd(p);
    setAt(p);
    setEnd(p);
    dragging.current = e.pointerType === 'mouse';
  };
  const picked: number[] = [];
  each((k) => {
    const v = get(k).value;
    if (typeof v === 'number') picked.push(v);
  });
  const many = x0 !== x1 || y0 !== y1;
  const sum = picked.reduce((a, b) => a + b, 0);
  const st = styles[id] ?? {};
  const hint = /([A-Z]{2,})$/i.exec(draft?.[0] === '=' ? draft : '')?.[1].toUpperCase();
  const suggestions = hint ? FUNCTION_NAMES.filter((f) => f.startsWith(hint) && f !== hint).slice(0, 6) : [];
  const editing = {
    value: draft ?? cells[id] ?? '',
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => setDraft(e.target.value),
    onKeyDown: (e: React.KeyboardEvent) => {
      if (e.key === 'Enter') finish(0, e.shiftKey ? -1 : 1);
      else if (e.key === 'Tab') {
        if (suggestions.length) setDraft(draft!.slice(0, -hint!.length) + suggestions[0] + '(');
        else finish(e.shiftKey ? -1 : 1, 0);
      } else if (e.key === 'Escape') {
        setDraft(null);
        setInCell(false);
        grid.current?.focus();
      } else return;
      e.preventDefault();
      e.stopPropagation();
    },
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
              .then(
                (ok) =>
                  ok &&
                  (setBook({ sheets: [blank()], active: 0 }),
                  home(),
                  (past.current = []),
                  (future.current = [])),
              )
          }
        />
        <Button
          tone="ghost"
          aria-label="Open"
          icon={<FolderOpen size={16} />}
          onClick={() => void doc.openPicker(['.bsheet', '.xlsx', '.csv', '.tsv'])}
        />
        <Button tone="ghost" aria-label="Save" icon={<Save size={16} />} onClick={() => void doc.save()} />
        <Button
          tone="ghost"
          aria-label="Export"
          aria-haspopup="menu"
          icon={<Download size={16} />}
          onClick={(e) =>
            under(e, [
              { label: 'Excel (.xlsx)', onClick: excel },
              { label: 'This sheet as CSV', onClick: () => void saveAs(csv(), `${name}.csv`) },
            ])
          }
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
        <Button
          tone="ghost"
          aria-label="Find and replace"
          pressed={find !== null}
          icon={<Search size={16} />}
          onClick={toggleFind}
        />
        <Divider />
        <Button
          tone="ghost"
          aria-label="Bold"
          pressed={!!st.bold}
          icon={<Bold size={16} />}
          onClick={() => style({ bold: !st.bold })}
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
            tone="ghost"
            aria-label={`Align ${tr(a)}`}
            pressed={st.align === a}
            icon={<Icon size={16} />}
            onClick={() => style({ align: st.align === a ? undefined : a })}
          />
        ))}
        <Button
          tone="ghost"
          aria-label="Fill colour"
          aria-expanded={fillOpen}
          icon={<PaintBucket size={16} />}
          onClick={() => setFillOpen(!fillOpen)}
        />
        {fillOpen &&
          FILLS.map((f, i) => (
            <button
              key={f}
              type="button"
              aria-label={tr(FILL_NAMES[i])}
              title={tr(FILL_NAMES[i])}
              className="size-6 shrink-0 rounded-full border border-muted pointer-coarse:size-9"
              style={{ background: f || 'linear-gradient(135deg, #fff 46%, #c5382b 46% 54%, #fff 54%)' }}
              onClick={() => (style({ fill: f || undefined }), setFillOpen(false))}
            />
          ))}
        <Button
          tone="ghost"
          aria-label="Rows, columns and sorting"
          aria-haspopup="menu"
          icon={<Table2 size={16} />}
          onClick={(e) => under(e, [...rowItems(), '-', ...colItems(), '-', ...sortItems()])}
        />
        <select
          aria-label="Number format"
          className="field shrink-0"
          value={st.format ?? 'auto'}
          onChange={(e) => style({ format: e.target.value as Format })}
        >
          <option value="auto">Automatic</option>
          <option value="number">1,000.00</option>
          <option value="currency">Currency</option>
          <option value="percent">Percent</option>
        </select>
        <Button
          tone="ghost"
          icon={<ChartColumn size={16} />}
          onClick={() =>
            picked.length > 1 ? setChart(true) : toast('Select at least two numbers to draw a chart')
          }
        >
          Chart
        </Button>
        <Button tone="ghost" icon={<Sigma size={16} />} onClick={summarize}>
          Summary
        </Button>
      </Toolbar>
      {find !== null && (
        <FindBar
          query={find}
          count={found.length}
          at={hit}
          onQuery={(q) => (setFind(q), setVisited(false))}
          onStep={step}
          onReplace={replace}
          onReplaceAll={replaceEverywhere}
          onClose={() => (setFind(null), grid.current?.focus())}
        />
      )}
      <div className="relative flex flex-none items-center gap-2 border-b border-line px-2 py-1.5">
        <span className="w-16 text-center text-sm font-semibold">
          {many ? `${cellId(x0, y0)}:${cellId(x1, y1)}` : id}
        </span>
        <input
          ref={bar}
          aria-label="Formula or value"
          className="field min-w-0 flex-1 font-mono"
          autoComplete="off"
          spellCheck={false}
          onFocus={() => draft === null && begin(cells[id] ?? '', false)}
          onBlur={(e) =>
            draft !== null &&
            !inCell &&
            !grid.current?.contains(e.relatedTarget) &&
            draft === (cells[id] ?? '') &&
            setDraft(null)
          }
          {...editing}
        />
        {suggestions.length > 0 && (
          <ul className="absolute top-full left-20 z-20 rounded-ui border border-line bg-surface p-1 text-sm shadow-pop">
            {suggestions.map((s) => (
              <li key={s}>
                <button
                  type="button"
                  className="row font-mono"
                  onPointerDown={(e) => (
                    e.preventDefault(),
                    setDraft(draft!.slice(0, -hint!.length) + s + '(')
                  )}
                >
                  {tr(s)}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      <div
        ref={grid}
        role="application"
        dir="ltr"
        aria-label={`Grid. Cell ${id}, ${display(get(id)) || 'empty'}. Type to edit, arrows to move.`}
        tabIndex={0}
        className="relative min-h-0 flex-1 overflow-auto text-sm outline-none select-none"
        onKeyDown={key}
        onScroll={look}
        onContextMenu={(e) => {
          if (draft !== null) return;
          e.preventDefault();
          e.stopPropagation();
          openMenu(e.clientX, e.clientY, [...rowItems(), '-', ...colItems(), '-', ...sortItems()]);
        }}
        onCopy={copy}
        onCut={(e) => copy(e, true)}
        onPaste={paste}
        onPointerDown={down}
        onPointerMove={(e) => {
          const p = dragging.current && e.buttons ? cellAt(e) : null;
          if (p && (p[0] !== end[0] || p[1] !== end[1])) setEnd(p);
        }}
        onPointerUp={() => (dragging.current = false)}
        onDoubleClick={() => begin(cells[id] ?? '')}
      >
        <table
          aria-rowcount={rows}
          className="table-fixed border-separate border-spacing-0"
          style={{ width: left(cols) }}
        >
          <colgroup>
            <col style={{ width: HEAD_W }} />
            {Array.from({ length: cols }, (_, c) => (
              <col key={c} style={{ width: width(c) }} />
            ))}
          </colgroup>
          <thead>
            <tr style={{ height: HEAD_H }}>
              <td className="sticky top-0 left-0 z-20 border-e border-b border-line bg-sunken" />
              {Array.from({ length: cols }, (_, c) => (
                <th
                  key={c}
                  scope="col"
                  className={cx(
                    'sticky top-0 z-10 border-e border-b border-line bg-sunken text-xs',
                    c >= x0 && c <= x1 ? 'font-semibold' : 'font-normal text-muted',
                  )}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    if (draft !== null) finish(0, 0);
                    if (e.button && c >= x0 && c <= x1) return;
                    if (!e.shiftKey) setAt([c, 0]);
                    setEnd([c, rows - 1]);
                  }}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    openMenu(e.clientX, e.clientY, [...colItems(), '-', ...sortItems()]);
                  }}
                >
                  {colName(c)}
                  <span
                    aria-hidden
                    className="absolute top-0 -right-1 z-10 h-full w-2 cursor-col-resize touch-none hover:bg-accent"
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      e.currentTarget.setPointerCapture(e.pointerId);
                    }}
                    onPointerMove={(e) => {
                      if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
                      const w = clamp(width(c) + e.movementX, 32, 480);
                      setBook(change({ widths: { ...sheet.widths, [c]: w } }));
                      doc.touch();
                    }}
                  />
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {view[0] > 0 && <tr aria-hidden style={{ height: Math.min(view[0], rows) * rowH }} />}
            {Array.from({ length: Math.max(0, Math.min(rows, view[1]) - view[0]) }, (_, i) => {
              const r = view[0] + i;
              const inside = r >= y0 && r <= y1;
              return (
                <Row
                  key={r}
                  r={r}
                  sheet={sheet}
                  cols={cols}
                  height={rowH}
                  get={get}
                  from={inside ? x0 : -1}
                  to={inside ? x1 : -1}
                  at={r === at[1] ? at[0] : -1}
                />
              );
            })}
            {view[1] < rows && <tr aria-hidden style={{ height: (rows - view[1]) * rowH }} />}
          </tbody>
        </table>
        {inCell && (
          <CellEditor
            box={{ left: left(at[0]), top: HEAD_H + at[1] * rowH, width: width(at[0]), height: rowH }}
            id={id}
            input={cellInput}
            bind={editing}
          />
        )}
      </div>
      <div className="flex flex-none items-center gap-1 overflow-x-auto border-t border-line bg-sunken px-2 py-1">
        <div role="tablist" aria-label="Sheets" className="flex gap-1">
          {book.sheets.map((s, i) => (
            <button
              key={s.name}
              type="button"
              role="tab"
              aria-selected={s === sheet}
              className={cx(
                'max-w-44 truncate rounded-ui px-3 py-1 text-[0.8125rem] pointer-coarse:py-2.5',
                s === sheet ? 'bg-surface font-semibold shadow-sm' : 'text-muted hover:bg-tint',
              )}
              onClick={(e) => (s === sheet ? under(e, tabItems(i)) : show(i))}
              onContextMenu={(e) => {
                e.preventDefault();
                e.stopPropagation();
                openMenu(e.clientX, e.clientY, tabItems(i));
              }}
            >
              {String(s.name)}
            </button>
          ))}
        </div>
        <Button tone="ghost" aria-label="Add a sheet" icon={<Plus size={15} />} onClick={() => addSheet()} />
      </div>
      <footer
        aria-live="polite"
        className="flex flex-none gap-4 border-t border-line bg-sunken px-3 py-1 text-xs text-muted tabular-nums"
      >
        {picked.length > 1 ? (
          <>
            <span>Sum {parseFloat(sum.toFixed(6))}</span>
            <span>Average {parseFloat((sum / picked.length).toFixed(4))}</span>
            <span>Count {picked.length}</span>
          </>
        ) : (
          <span>Try =SUM(A1:A5), =IF(A1&gt;10, "yes", "no") or paste a table</span>
        )}
      </footer>
      {pivot && (
        <Pivot
          table={pivot}
          sheet={sheet.name}
          get={get}
          onClose={() => setPivot(null)}
          onDone={(made) => {
            setPivot(null);
            addSheet({ name: tr('Summary'), widths: { 0: 150 }, ...made });
          }}
        />
      )}
      {chart && <Chart rows={selected()} x0={x0} y0={y0} get={get} onClose={() => setChart(false)} />}
    </div>
  );
}

function CellEditor({
  box,
  id,
  input,
  bind,
}: {
  box: { left: number; top: number; width: number; height: number };
  id: string;
  input: React.RefObject<HTMLInputElement | null>;
  bind: React.InputHTMLAttributes<HTMLInputElement>;
}) {
  return (
    <input
      ref={input}
      aria-label={`Edit ${id}`}
      autoComplete="off"
      spellCheck={false}
      className="absolute z-10 bg-surface px-1.5 text-fg shadow-pop outline-2 outline-accent"
      style={{ ...box, width: Math.max(box.width, `${bind.value}`.length * 8 + 24) }}
      {...bind}
    />
  );
}

/** Bar or line chart of the selection. A text column on the left is used for labels. */
function Chart({
  rows,
  x0,
  y0,
  get,
  onClose,
}: {
  rows: string[][];
  x0: number;
  y0: number;
  get: (id: string) => Result;
  onClose: () => void;
}) {
  const [kind, setKind] = useState<'bar' | 'line'>('bar');
  const svg = useRef<SVGSVGElement>(null);
  const val = (c: number, r: number) => get(cellId(x0 + c, y0 + r)).value;
  const vertical = rows.length >= rows[0].length || rows[0].length === 1;
  const n = vertical ? rows.length : rows[0].length;
  const at = (series: number, i: number) => (vertical ? val(series, i) : val(i, series));
  const width = vertical ? rows[0].length : rows.length;
  const labelled =
    width > 1 && Array.from({ length: n }, (_, i) => at(0, i)).some((v) => typeof v === 'string');
  const col = Array.from({ length: width }, (_, s) => s).find(
    (s) =>
      (!labelled || s > 0) &&
      Array.from({ length: n }, (_, i) => at(s, i)).some((v) => typeof v === 'number'),
  )!;
  const data = Array.from({ length: n }, (_, i) => ({
    label: labelled ? `${at(0, i) ?? ''}` : `${i + 1}`,
    v: at(col, i),
  })).filter((d): d is { label: string; v: number } => typeof d.v === 'number');
  const max = Math.max(0, ...data.map((d) => d.v));
  const min = Math.min(0, ...data.map((d) => d.v));
  const [W, H, L, B] = [560, 320, 56, 36];
  const y = (v: number) => 12 + (H - B - 12) * (1 - (v - min) / (max - min || 1));
  const step = (W - L - 8) / data.length;
  const every = Math.ceil(data.length / 10);
  const save = async () => {
    await saveAs(await svgToPng(svgText(svg.current!), W, H), 'Chart.png', 'pictures');
  };
  return (
    <Sheet
      title="Chart"
      onClose={onClose}
      footer={
        <>
          <Button onClick={() => setKind(kind === 'bar' ? 'line' : 'bar')} className="me-auto">
            {kind === 'bar' ? 'Show as line' : 'Show as bars'}
          </Button>
          <Button onClick={() => void save()}>Save picture</Button>
          <Button tone="primary" onClick={onClose}>
            Done
          </Button>
        </>
      }
    >
      <svg
        ref={svg}
        xmlns="http://www.w3.org/2000/svg"
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={`Chart: ${data.map((d) => `${d.label} ${d.v}`).join(', ')}`}
        fontFamily="sans-serif"
        fontSize="12"
        className="w-full"
      >
        <rect width={W} height={H} fill="var(--surface)" />
        {[0, 0.25, 0.5, 0.75, 1].map((t) => {
          const v = min + (max - min) * t;
          return (
            <g key={t}>
              <line x1={L} x2={W - 8} y1={y(v)} y2={y(v)} stroke="var(--line)" />
              <text x={L - 8} y={y(v) + 4} textAnchor="end" fill="var(--muted)">
                {parseFloat(v.toPrecision(3)).toLocaleString()}
              </text>
            </g>
          );
        })}
        {kind === 'line' && (
          <polyline
            fill="none"
            stroke="var(--accent)"
            strokeWidth="2.5"
            strokeLinejoin="round"
            points={data.map((d, i) => `${L + step * (i + 0.5)},${y(d.v)}`).join(' ')}
          />
        )}
        {data.map((d, i) => (
          <g key={i}>
            {kind === 'bar' ? (
              <rect
                x={L + step * i + step * 0.15}
                width={step * 0.7}
                y={Math.min(y(d.v), y(0))}
                height={Math.max(1, Math.abs(y(d.v) - y(0)))}
                rx={Math.min(3, step * 0.2)}
                fill="var(--accent)"
              >
                <title>{`${d.label}: ${d.v}`}</title>
              </rect>
            ) : (
              <circle cx={L + step * (i + 0.5)} cy={y(d.v)} r="4" fill="var(--accent)">
                <title>{`${d.label}: ${d.v}`}</title>
              </circle>
            )}
            {i % every === 0 && (
              <text x={L + step * (i + 0.5)} y={H - 14} textAnchor="middle" fill="var(--fg)">
                {d.label.length > 9 ? `${d.label.slice(0, 8)}…` : d.label}
              </text>
            )}
          </g>
        ))}
      </svg>
    </Sheet>
  );
}
