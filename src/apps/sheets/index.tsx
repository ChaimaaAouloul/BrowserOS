// i18n: list
import { lang, tr } from '@/i18n';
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
import { carryOn } from '@/lib/fill';
import { cleanFilter, hiddenRows, moveFilter, type Filter } from '@/lib/filter';
import { placesOf, replaceAll } from '@/lib/find';
import { chartFrom, cleanSheetCharts, ROW, type SheetChart } from '@/lib/sheet-chart';
import { ChartEditor, Charts, followCharts } from './Charts';
import { FilterSheet } from './FilterSheet';
import { Pivot } from './Pivot';
import type { Table } from '@/lib/pivot';
import { FindBar } from '@/ui/FindBar';
import { cleanFrozen, MAX_COLS, MAX_ROWS, readXlsx, sheetName, writeXlsx, type SheetData } from '@/lib/xlsx';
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
  useLive,
  useShortcut,
  type MenuItem,
} from '@/os/sdk';
import { Button, Divider, Toolbar } from '@/ui';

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
  /** The column with the corner to pull, in the last selected row. */
  corner: number;
  /** Columns that stay in view, and where a row that stays has its top. */
  fixed: number;
  top?: number;
  /** The last row that stays, with a line under it. */
  edge?: boolean;
}
const Row = memo(function Row(p: RowProps) {
  const { r, sheet, cols, height, get, from, to, at, corner, fixed, top, edge } = p;
  let x = HEAD_W;
  return (
    <tr style={{ height }}>
      <th
        scope="row"
        data-row={r}
        className={cx(
          'sticky left-0 border-e border-b border-line bg-sunken text-xs font-normal',
          top === undefined ? 'z-10' : 'z-[12]',
          edge && 'border-b-muted',
          from >= 0 ? 'font-semibold text-fg' : 'text-muted',
        )}
        style={{ top }}
      >
        {r + 1}
      </th>
      {Array.from({ length: cols }, (_, c) => {
        const id = cellId(c, r);
        const st = sheet.styles[id];
        const res = get(id);
        const num = typeof res.value === 'number';
        const start = c < fixed ? x : undefined;
        x += sheet.widths[c] ?? 96;
        const stays = top !== undefined || start !== undefined;
        return (
          <td
            key={c}
            id={`${id}`}
            data-c={c}
            data-r={r}
            className={cx(
              'overflow-hidden border-e border-b border-line px-1.5 text-ellipsis whitespace-nowrap',
              stays
                ? cx('sticky', start === undefined ? 'z-[7]' : top === undefined ? 'z-[6]' : 'z-[8]')
                : c === corner && 'relative',
              edge && 'border-b-muted',
              c === fixed - 1 && 'border-e-muted',
              res.error && 'text-danger',
              st?.bold && 'font-bold',
              c === at && 'outline-2 -outline-offset-2 outline-accent',
            )}
            style={{
              top,
              left: start,
              textAlign: st?.align ?? (num ? 'right' : undefined),
              color: st?.fill ? ink(st.fill) : undefined,
              background:
                c >= from && c <= to && from >= 0 && c !== at
                  ? `color-mix(in srgb, var(--accent) 20%, ${st?.fill || 'var(--surface)'})`
                  : st?.fill || (stays ? 'var(--surface)' : undefined),
            }}
          >
            {display(res, st?.format)}
            {c === corner && (
              <span
                data-corner
                aria-hidden
                className="absolute right-0 bottom-0 size-2 cursor-crosshair touch-none bg-accent pointer-coarse:size-4"
              />
            )}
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
  /** The chart that is being made or changed, and the one with a frame around it. */
  const [charting, setCharting] = useState<string | null>(null);
  const [pickedChart, setPicked] = useState<string | null>(null);
  const [pivot, setPivot] = useState<(Table & { titles: number | null }) | null>(null);
  const [filtering, setFiltering] = useState<Filter['area'] | null>(null);
  const [fillOpen, setFillOpen] = useState(false);
  const grid = useRef<HTMLDivElement>(null);
  const bar = useRef<HTMLInputElement>(null);
  const cellInput = useRef<HTMLInputElement>(null);
  const clip = useRef<{ text: string; from: number; rows: number[]; cells: string[][] } | null>(null);
  const get = useMemo(
    () => evaluator(cells, Object.fromEntries(book.sheets.map((s) => [s.name, s.cells]))),
    [cells, book.sheets],
  );
  /** Rows that a filter hides, those that are left, and where each of them stands. */
  const { hidden, shown, indexOf } = useMemo(() => {
    const hidden = hiddenRows(sheet.filter, get, sheet.styles);
    if (!hidden.size) return { hidden, shown: null, indexOf: (r: number) => r };
    const shown: number[] = [];
    const before = new Int32Array(rows + 1);
    for (let r = 0; r < rows; r++) {
      before[r] = shown.length;
      if (!hidden.has(r)) shown.push(r);
    }
    before[rows] = shown.length;
    return { hidden, shown, indexOf: (r: number) => before[Math.min(r, rows)] };
  }, [sheet, get, rows]);
  const rowOf = (i: number) => (shown ? shown[clamp(i, 0, shown.length - 1)] : i);
  const count = shown?.length ?? rows;
  const topOf = (r: number) => HEAD_H + indexOf(r) * rowH;
  /** Columns and rows that stay in view. On a small window they would leave no room for the rest. */
  const [fixedCols, fixedRows] = (() => {
    const [c, r] = sheet.frozen ?? [0, 0];
    const box = grid.current;
    let wide = 0;
    for (let i = 0; i < c; i++) wide += sheet.widths[i] ?? 96;
    return [
      box && wide > (box.clientWidth - HEAD_W) * 0.7 ? 0 : c,
      box && r * rowH > (box.clientHeight - HEAD_H) * 0.7 ? 0 : r,
    ];
  })();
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
              : x.left
                ? `Opened as a copy. Charts of a kind that is not known here: ${x.left}.`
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
              charts: cleanSheetCharts(s.charts),
              frozen: cleanFrozen(s.frozen),
              filter: cleanFilter(s.filter),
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
    // Nothing happens to rows that nobody sees.
    for (let r = y0; r <= y1; r++) if (!hidden.has(r)) for (let c = x0; c <= x1; c++) f(cellId(c, r), c, r);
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
    const [l, t] = [left(p[0]), topOf(p[1])];
    const [x, y] = [box.scrollLeft, box.scrollTop];
    const [edgeX, edgeY] = [left(fixedCols), HEAD_H + fixedRows * rowH];
    if (p[0] < fixedCols) void 0;
    else if (l - edgeX < x) box.scrollLeft = l - edgeX;
    else if (l + width(p[0]) > x + box.clientWidth) box.scrollLeft = l + width(p[0]) - box.clientWidth;
    if (indexOf(p[1]) < fixedRows) return;
    if (t - edgeY < y) box.scrollTop = t - edgeY;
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
    // The field for typing goes along with a cell that stays.
    const along = inCell && (at[0] < fixedCols || indexOf(at[1]) < fixedRows);
    if (along || first !== view[0] || last !== view[1]) setView([first, last]);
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
      .filter((f) => !hidden.has(f.p[1]))
      .sort((a, b) => a.p[1] - b.p[1] || a.p[0] - b.p[0]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [find, cells, hidden]);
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
    if (dc || dr) go(at[0] + dc, dr ? rowOf(indexOf(at[1]) + dr) : at[1]);
    grid.current?.focus();
  };
  useEffect(() => {
    if (inCell) cellInput.current?.focus();
  }, [inCell]);

  const visible = (a: number, b: number) =>
    Array.from({ length: b - a + 1 }, (_, i) => a + i).filter((r) => !hidden.has(r));
  const copy = (e: React.ClipboardEvent, cut = false) => {
    if (draft !== null) return;
    const list = visible(y0, y1);
    const wide = Array.from({ length: x1 - x0 + 1 }, (_, i) => x0 + i);
    const text = list.map((r) => wide.map((c) => display(get(cellId(c, r)))).join('\t')).join('\n');
    const copied = list.map((r) => wide.map((c) => cells[cellId(c, r)] ?? ''));
    clip.current = { text, from: x0, rows: list, cells: copied };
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
        out[cellId(x0 + c, y0 + r)] = own ? shiftFormula(v, x0 - own.from, y0 + r - own.rows[r]) : v;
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
  type Area = [number, number, number, number];
  /** Carries the cells of `from` on into the rest of `to`, which is longer in one direction. */
  const carry = (from: Area, to: Area) => {
    const [a, b, c, d] = from;
    const down = to[1] !== b || to[3] !== d;
    const back = down ? to[1] < b : to[0] < a;
    const n = down ? (back ? b - to[1] : to[3] - d) : back ? a - to[0] : to[2] - c;
    if (n < 1) return;
    const [next, looks] = [{ ...cells }, { ...styles }];
    for (let i = down ? a : b; i <= (down ? c : d); i++) {
      const place = (k: number) => (down ? cellId(i, k) : cellId(k, i));
      const all = (from: number, to: number) =>
        down ? visible(from, to) : Array.from({ length: to - from + 1 }, (_, k) => from + k);
      const [first, last] = down ? [b, d] : [a, c];
      const ids = all(first, last).map(place);
      const aims = (back ? all(first - n, first - 1).reverse() : all(last + 1, last + n)).map(place);
      const made = carryOn(
        ids.map((k) => cells[k] ?? ''),
        aims.length,
        down,
        back,
        [lang, 'en'],
      );
      made.forEach((v, k) => {
        const id = aims[k];
        if (v) next[id] = v;
        else delete next[id];
        const st = styles[ids[back ? ids.length - 1 - (k % ids.length) : k % ids.length]];
        if (st) looks[id] = st;
        else delete looks[id];
      });
    }
    commit(change({ cells: next, styles: looks }));
    setAt([to[0], to[1]]);
    setEnd([to[2], to[3]]);
  };
  /** The part of the selection that has something in it, when the rest below or beside it is empty. */
  const begun = (): Area | null => {
    const rowsWith = Array.from({ length: y1 - y0 + 1 }, (_, i) => y0 + i).filter((r) =>
      Array.from({ length: x1 - x0 + 1 }, (_, i) => cells[cellId(x0 + i, r)]).some(Boolean),
    );
    if (!rowsWith.length) return null;
    const bottom = rowsWith[rowsWith.length - 1];
    if (bottom < y1) return [x0, y0, x1, bottom];
    if (y1 > y0) return null;
    let right = x1;
    while (right > x0 && !cells[cellId(right, y0)]) right--;
    return right < x1 ? [x0, y0, right, y1] : null;
  };
  /** Down to where the column beside it ends. */
  const carryDown = () => {
    const beside = [x0 - 1, x1 + 1].find((c) => c >= 0 && cells[cellId(c, y1 + 1)]);
    if (beside === undefined) return;
    let d = y1;
    while (cells[cellId(beside, d + 1)]) d++;
    carry([x0, y0, x1, y1], [x0, y0, x1, d]);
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
      if (mod) go(dc ? (dc > 0 ? cols - 1 : 0) : c, dr ? rowOf(dr > 0 ? count - 1 : 0) : r, e.shiftKey);
      else go(c + dc, dr ? rowOf(indexOf(r) + dr) : r, e.shiftKey);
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
    if (n < 0 && k && Array.from({ length: -n }, (_, i) => from + i).some((r) => hidden.has(r)))
      return toast('Some of these rows are hidden. Show all rows first.');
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
        const px = k ? ROW : 96;
        const start = k ? from * ROW : left(from) - HEAD_W;
        const charts = followCharts(s.charts, (f) => moveRefs(f, axis, from, n, sheet.name, here))?.map(
          (c) => {
            const v = k ? c.y : c.x;
            const next = here && v >= start ? Math.max(start, v + n * px) : v;
            return { ...c, [k ? 'y' : 'x']: next };
          },
        );
        const stay = here && s.frozen ? ([...s.frozen] as [number, number]) : s.frozen;
        if (here && stay && from < stay[k]) stay[k] = n > 0 ? stay[k] + n : Math.max(from, stay[k] + n);
        return here
          ? {
              ...s,
              cells: moved,
              styles: shift(s.styles),
              widths,
              charts,
              frozen: cleanFrozen(stay),
              filter: moveFilter(s.filter, axis, from, n),
            }
          : { ...s, cells: moved, charts };
      }),
    });
    const start: Pos = axis === 'row' ? [x0, from] : [from, y0];
    setAt(start);
    setEnd(start);
  };
  /** Keeps the first columns or rows in view, up to the last selected one, or lets them go. */
  const freeze = (k: 0 | 1, n: number) => {
    const next: [number, number] = [...(sheet.frozen ?? [0, 0])];
    next[k] = n;
    commit(change({ frozen: cleanFrozen(next) }));
    grid.current?.scrollTo(0, 0);
  };
  const rowItems = (): MenuItem[] => {
    const n = y1 - y0 + 1;
    return [
      { label: 'Add a row above', onClick: () => move('row', y0, 1) },
      { label: 'Add a row below', onClick: () => move('row', y1 + 1, 1) },
      { label: n > 1 ? `Delete ${n} rows` : 'Delete the row', onClick: () => move('row', y0, -n) },
      sheet.frozen?.[1]
        ? { label: 'Let all rows scroll', onClick: () => freeze(1, 0) }
        : {
            label: y1 ? `Keep rows 1 to ${y1 + 1} in view` : 'Keep row 1 in view',
            disabled: y1 > 9,
            onClick: () => freeze(1, y1 + 1),
          },
    ];
  };
  const colItems = (): MenuItem[] => {
    const n = x1 - x0 + 1;
    return [
      { label: 'Add a column before', onClick: () => move('col', x0, 1) },
      { label: 'Add a column after', onClick: () => move('col', x1 + 1, 1) },
      { label: n > 1 ? `Delete ${n} columns` : 'Delete the column', onClick: () => move('col', x0, -n) },
      sheet.frozen?.[0]
        ? { label: 'Let all columns scroll', onClick: () => freeze(0, 0) }
        : {
            label: x1 ? `Keep columns A to ${colName(x1)} in view` : 'Keep column A in view',
            disabled: x1 > 4,
            onClick: () => freeze(0, x1 + 1),
          },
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
    {
      label: 'Continue the series',
      disabled: !begun(),
      onClick: () => carry(begun()!, [x0, y0, x1, y1]),
    },
    { label: 'Sort A to Z, small to large', onClick: () => sort(false) },
    { label: 'Sort Z to A, large to small', onClick: () => sort(true) },
    { label: 'Show only some rows', onClick: filterRows },
    ...(sheet.filter ? [{ label: 'Show all rows', onClick: showAll }] : []),
    { label: 'Summary table', onClick: summarize },
  ];

  /* ---------- Several sheets ---------- */
  const show = (i: number) => {
    if (i === book.active) return;
    if (draft !== null) finish(0, 0);
    setBook((b) => ({ ...b, active: i }));
    home();
  };
  const charts = sheet.charts ?? [];
  const others = useMemo(() => {
    const all = Object.fromEntries(book.sheets.map((s) => [s.name, s.cells]));
    return new Map(book.sheets.map((s) => [s.name.toLowerCase(), evaluator(s.cells, all)]));
  }, [book.sheets]);
  const on = (name: string | undefined) => (name ? others.get(name.toLowerCase()) : get);
  const patchChart = (id: string, p: Partial<SheetChart>) =>
    commit(change({ charts: charts.map((c) => (c.id === id ? { ...c, ...p } : c)) }));
  /** The selection, or the table around a single cell. */
  const chartArea = (): [number, number, number, number] | null => {
    const [w, h] = extent(cells);
    const t = many ? null : table();
    const area: [number, number, number, number] = t
      ? [t.a, t.titles ?? t.first, t.c, t.d]
      : [x0, y0, Math.min(x1, w - 1), Math.min(y1, h - 1)];
    return area[2] >= area[0] && area[3] >= area[1] && chartFrom(area, get) ? area : null;
  };
  const showAll = () => commit(change({ filter: undefined }));
  const filterRows = () => {
    const t = table();
    const f = sheet.filter;
    // The table of the filter, unless another one is meant.
    if (f && at[0] >= f.area[0] && at[0] <= f.area[2] && at[1] >= f.area[1] - 1 && at[1] <= f.area[3])
      setFiltering(
        t && t.d > f.area[3] && t.a === f.area[0] ? [f.area[0], f.area[1], f.area[2], t.d] : f.area,
      );
    else if (t) setFiltering([t.a, t.first, t.c, t.d]);
    else toast('Select a table with at least two rows');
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
        charts: followCharts(x.charts, (f) => renameRefs(f, s.name, n)),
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
  /** While the corner is pulled: the cells that will be filled, with those they come from. */
  const onCorner = useRef(false);
  const [pull, pulling, setPull] = useLive<Area>();
  const pullTo = (e: React.PointerEvent) => {
    const p = cellAt(e);
    if (!p) return;
    // In one direction only: the one that goes further out.
    const [dx, dy] = [Math.max(p[0] - x1, x0 - p[0], 0), Math.max(p[1] - y1, y0 - p[1], 0)];
    if (!dx && !dy) setPull([x0, y0, x1, y1]);
    else if (dy * rowH >= dx * 96) setPull([x0, Math.min(p[1], y0), x1, Math.max(p[1], y1)]);
    else setPull([Math.min(p[0], x0), y0, Math.max(p[0], x1), y1]);
  };
  const down = (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).tagName === 'INPUT') return;
    setPicked(null);
    onCorner.current = (e.target as HTMLElement).matches('[data-corner]') && !e.button;
    if (onCorner.current) {
      grid.current!.setPointerCapture(e.pointerId);
      return setPull([x0, y0, x1, y1]);
    }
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
  /** Rows to draw. A number below zero stands for the empty space before the next row. */
  const from = Math.max(fixedRows, view[0]);
  const drawn = [
    ...Array.from({ length: Math.min(count, fixedRows) }, (_, i) => i),
    ...(from > fixedRows ? [-Math.min(from, count)] : []),
    ...Array.from({ length: Math.max(0, Math.min(count, view[1]) - from) }, (_, i) => from + i),
  ];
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
            chartArea() ? setCharting('new') : toast('Select at least two numbers to draw a chart')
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
          if (pulling.current) return pullTo(e);
          const p = dragging.current && e.buttons ? cellAt(e) : null;
          if (p && (p[0] !== end[0] || p[1] !== end[1])) setEnd(p);
        }}
        onPointerUp={() => {
          dragging.current = false;
          if (pulling.current) carry([x0, y0, x1, y1], pulling.current);
          setPull(null);
        }}
        onPointerCancel={() => setPull(null)}
        onDoubleClick={() => {
          if (onCorner.current) carryDown();
          else begin(cells[id] ?? '');
        }}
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
                    'sticky top-0 border-e border-b border-line bg-sunken text-xs',
                    c < fixedCols ? 'z-[12]' : 'z-10',
                    c === fixedCols - 1 && 'border-e-muted',
                    c >= x0 && c <= x1 ? 'font-semibold' : 'font-normal text-muted',
                  )}
                  style={{ left: c < fixedCols ? left(c) : undefined }}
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
            {drawn.map((i) => {
              if (i < 0) return <tr key="space" aria-hidden style={{ height: (-i - fixedRows) * rowH }} />;
              const r = rowOf(i);
              const inside = r >= y0 && r <= y1;
              return (
                <Row
                  key={r}
                  corner={r === y1 && draft === null ? x1 : -1}
                  fixed={fixedCols}
                  top={i < fixedRows ? HEAD_H + i * rowH : undefined}
                  edge={i === fixedRows - 1}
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
            {view[1] < count && <tr aria-hidden style={{ height: (count - view[1]) * rowH }} />}
          </tbody>
        </table>
        {pull && (
          <div
            aria-hidden
            className="pointer-events-none absolute z-[9] border-2 border-dashed border-accent"
            style={{
              left: left(pull[0]),
              top: topOf(pull[1]),
              width: left(pull[2] + 1) - left(pull[0]),
              height: topOf(pull[3] + 1) - topOf(pull[1]),
            }}
          />
        )}
        <Charts
          list={charts}
          on={on}
          scale={rowH / ROW}
          left={HEAD_W}
          top={HEAD_H}
          picked={pickedChart}
          onPick={setPicked}
          onChange={patchChart}
          onEdit={setCharting}
          onDelete={(id) => {
            commit(change({ charts: charts.filter((c) => c.id !== id) }));
            grid.current?.focus();
          }}
        />
        {inCell && (
          <CellEditor
            box={{
              left: left(at[0]) + (at[0] < fixedCols ? (grid.current?.scrollLeft ?? 0) : 0),
              top: topOf(at[1]) + (indexOf(at[1]) < fixedRows ? (grid.current?.scrollTop ?? 0) : 0),
              width: width(at[0]),
              height: rowH,
            }}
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
        {sheet.filter && (
          <span className="flex gap-2">
            {`${sheet.filter.area[3] - sheet.filter.area[1] + 1 - hidden.size} of ${sheet.filter.area[3] - sheet.filter.area[1] + 1} rows shown`}
            <button type="button" className="text-accent underline" onClick={showAll}>
              Show all rows
            </button>
          </span>
        )}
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
      {filtering && (
        <FilterSheet
          area={filtering}
          filter={
            sheet.filter?.area[0] === filtering[0] && sheet.filter.area[1] === filtering[1]
              ? sheet.filter
              : undefined
          }
          column={clamp(at[0], filtering[0], filtering[2])}
          titles={Array.from({ length: filtering[2] - filtering[0] + 1 }, (_, i) =>
            filtering[1] ? display(get(cellId(filtering[0] + i, filtering[1] - 1))) : '',
          )}
          get={get}
          styles={styles}
          onClose={() => setFiltering(null)}
          onDone={(filter) => {
            commit(change({ filter }));
            setFiltering(null);
            setAt([at[0], Math.max(0, filtering[1] - 1)]);
            setEnd([at[0], Math.max(0, filtering[1] - 1)]);
            grid.current?.scrollTo(0, 0);
          }}
        />
      )}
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
      {charting && (
        <ChartEditor
          chart={charting === 'new' ? undefined : charts.find((c) => c.id === charting)}
          start={charting === 'new' ? chartArea() : null}
          get={get}
          on={on}
          onClose={() => setCharting(null)}
          onDone={(c) => {
            setCharting(null);
            if (charting !== 'new') return patchChart(charting, c);
            const box = grid.current!;
            const id = `c${Date.now().toString(36)}`;
            // Beside the cells it shows when there is room, and always in view.
            const beside = left((chartArea()?.[2] ?? x1) + 1) - HEAD_W + 16;
            const inView = beside + 200 < box.scrollLeft + box.clientWidth - HEAD_W;
            const w = Math.min(480, Math.max(240, box.clientWidth - HEAD_W - 24));
            const x = inView ? beside : box.scrollLeft + 12;
            const y = (box.scrollTop * ROW) / rowH + 12;
            commit(change({ charts: [...charts, { ...c, id, x, y, w, h: Math.round(w * 0.6) }] }));
            setPicked(id);
          }}
        />
      )}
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
