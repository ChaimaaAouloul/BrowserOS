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
  Redo2,
  Save,
  Undo2,
} from 'lucide-react';
import { memo, useEffect, useMemo, useRef, useState } from 'react';
import {
  cellId,
  colName,
  display,
  evaluator,
  FUNCTION_NAMES,
  parseCsv,
  shiftFormula,
  toCsv,
  type Cells,
  type CellStyle,
  type Format,
  type Result,
} from '@/lib/sheet';
import { svgText, svgToPng } from '@/lib/svg';
import { clamp, cx, saveAs, toast, useDocument, useShortcut } from '@/os/sdk';
import { Button, Divider, Sheet, Toolbar } from '@/ui';

const COLS = 26;
const ROWS = 200;
interface Book {
  cells: Cells;
  styles: Record<string, CellStyle>;
  widths: Record<number, number>;
}
const BLANK: Book = { cells: {}, styles: {}, widths: {} };
type Pos = [number, number];
const FILLS = ['', '#fbe7a1', '#cfe8c9', '#c9e2f0', '#f3cdc4', '#ddd3ec'];
const FILL_NAMES = ['No fill', 'Yellow', 'Green', 'Blue', 'Red', 'Purple'];

interface RowProps {
  r: number;
  book: Book;
  get: (id: string) => Result;
  /** Selected columns in this row, and the active one. */
  from: number;
  to: number;
  at: number;
}
const Row = memo(function Row({ r, book, get, from, to, at }: RowProps) {
  return (
    <tr>
      <th
        scope="row"
        className={cx(
          'sticky left-0 z-10 border-e border-b border-line bg-sunken text-xs font-normal',
          from >= 0 ? 'font-semibold text-fg' : 'text-muted',
        )}
      >
        {r + 1}
      </th>
      {Array.from({ length: COLS }, (_, c) => {
        const id = cellId(c, r);
        const st = book.styles[id];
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
              color: st?.fill ? '#1a1a1a' : undefined,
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
  const [book, setBook] = useState<Book>(BLANK);
  const past = useRef<Book[]>([]);
  const future = useRef<Book[]>([]);
  const [at, setAt] = useState<Pos>([0, 0]);
  const [end, setEnd] = useState<Pos>([0, 0]);
  const [draft, setDraft] = useState<string | null>(null);
  const [inCell, setInCell] = useState(false);
  const [chart, setChart] = useState(false);
  const [fillOpen, setFillOpen] = useState(false);
  const grid = useRef<HTMLDivElement>(null);
  const bar = useRef<HTMLInputElement>(null);
  const cellInput = useRef<HTMLInputElement>(null);
  const clip = useRef<{ text: string; at: Pos; cells: string[][] } | null>(null);
  const get = useMemo(() => evaluator(book.cells), [book.cells]);
  const [x0, x1] = [Math.min(at[0], end[0]), Math.max(at[0], end[0])];
  const [y0, y1] = [Math.min(at[1], end[1]), Math.max(at[1], end[1])];
  const id = cellId(...at);

  const doc = useDocument({
    ext: '.bsheet',
    folder: 'documents',
    untitled: 'Spreadsheet',
    load: async (blob, node) => {
      const text = await blob.text();
      let next: Book;
      if (/\.(csv|tsv)$/i.test(node.name)) {
        const cells: Cells = {};
        parseCsv(text)
          .slice(0, ROWS)
          .forEach((row, r) => row.slice(0, COLS).forEach((v, c) => v && (cells[cellId(c, r)] = v)));
        next = { ...BLANK, cells };
      } else {
        const j = JSON.parse(text) as Partial<Book>;
        if (typeof j.cells !== 'object' || !j.cells) throw new Error('This is not a BrowserOS spreadsheet.');
        next = {
          cells: Object.fromEntries(Object.entries(j.cells).filter(([, v]) => typeof v === 'string')),
          styles: j.styles ?? {},
          widths: j.widths ?? {},
        };
      }
      past.current = [];
      future.current = [];
      setBook(next);
      setAt([0, 0]);
      setEnd([0, 0]);
    },
    // A CSV file stays a CSV file.
    serialize: () => (doc.node && /\.csv$/i.test(doc.node.name) ? csv() : JSON.stringify(book)),
  });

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
  const write = (changes: Cells) => {
    const cells = { ...book.cells };
    for (const [k, v] of Object.entries(changes)) {
      if (v) cells[k] = v;
      else delete cells[k];
    }
    commit({ ...book, cells });
  };
  const each = (f: (id: string, c: number, r: number) => void) => {
    for (let r = y0; r <= y1; r++) for (let c = x0; c <= x1; c++) f(cellId(c, r), c, r);
  };
  const style = (p: CellStyle) => {
    const styles = { ...book.styles };
    each((k) => (styles[k] = { ...styles[k], ...p }));
    commit({ ...book, styles });
  };
  const go = (c: number, r: number, extend = false) => {
    const p: Pos = [clamp(c, 0, COLS - 1), clamp(r, 0, ROWS - 1)];
    if (!extend) setAt(p);
    setEnd(p);
    // Keep the cell clear of the sticky headers.
    requestAnimationFrame(() => {
      const box = grid.current;
      const td = box?.querySelector<HTMLElement>(`#${cellId(...p)}`);
      if (!box || !td) return;
      const [l, t] = [td.offsetLeft, td.offsetTop];
      if (l - 44 < box.scrollLeft) box.scrollLeft = l - 44;
      else if (l + td.offsetWidth > box.scrollLeft + box.clientWidth)
        box.scrollLeft = l + td.offsetWidth - box.clientWidth;
      if (t - 26 < box.scrollTop) box.scrollTop = t - 26;
      else if (t + td.offsetHeight > box.scrollTop + box.clientHeight)
        box.scrollTop = t + td.offsetHeight - box.clientHeight;
    });
  };
  const begin = (text: string, cell = true) => (setDraft(text), setInCell(cell));
  const finish = (dc: number, dr: number) => {
    if (draft !== null && draft !== (book.cells[id] ?? '')) write({ [id]: draft });
    setDraft(null);
    setInCell(false);
    if (dc || dr) go(at[0] + dc, at[1] + dr);
    grid.current?.focus();
  };
  useEffect(() => {
    if (inCell) cellInput.current?.focus();
  }, [inCell]);

  const selected = () => {
    const rows: string[][] = [];
    for (let r = y0; r <= y1; r++)
      rows.push(Array.from({ length: x1 - x0 + 1 }, (_, i) => book.cells[cellId(x0 + i, r)] ?? ''));
    return rows;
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
    const rows = own ? own.cells : parseCsv(text, '\t');
    const out: Cells = {};
    rows.forEach((row, r) =>
      row.forEach((v, c) => {
        if (x0 + c >= COLS || y0 + r >= ROWS) return;
        out[cellId(x0 + c, y0 + r)] = own ? shiftFormula(v, x0 - own.at[0], y0 - own.at[1]) : v;
      }),
    );
    write(out);
    setAt([x0, y0]);
    setEnd([clamp(x0 + rows[0].length - 1, 0, COLS - 1), clamp(y0 + rows.length - 1, 0, ROWS - 1)]);
  };
  const clear = () => {
    const out: Cells = {};
    each((k) => (out[k] = ''));
    write(out);
  };
  const fillDown = () => {
    const out: Cells = {};
    each((k, c, r) => r > y0 && (out[k] = shiftFormula(book.cells[cellId(c, y0)] ?? '', 0, r - y0)));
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
      if (mod) go(dc ? (dc > 0 ? COLS - 1 : 0) : c, dr ? (dr > 0 ? ROWS - 1 : 0) : r, e.shiftKey);
      else go(c + dc, r + dr, e.shiftKey);
    } else if (e.key === 'Home') go(0, mod ? 0 : r, e.shiftKey);
    else if (e.key === 'Enter' || e.key === 'F2') begin(book.cells[id] ?? '');
    else if (e.key === 'Delete' || e.key === 'Backspace') clear();
    else if (mod && e.key.toLowerCase() === 'd') fillDown();
    else if (mod && e.key.toLowerCase() === 'a') (setAt([0, 0]), setEnd([COLS - 1, ROWS - 1]));
    else if (!mod && !e.altKey && e.key.length === 1) begin(e.key);
    else return;
    e.preventDefault();
  };
  useShortcut('b', () => style({ bold: !book.styles[id]?.bold }));
  useShortcut('z', (e) => draft === null && (e.shiftKey ? redo() : undo()));
  useShortcut('y', () => draft === null && redo());

  const csv = () => {
    let [mc, mr] = [0, 0];
    for (let r = 0; r < ROWS; r++)
      for (let c = 0; c < COLS; c++) if (book.cells[cellId(c, r)]) [mc, mr] = [Math.max(mc, c), r];
    return toCsv(
      Array.from({ length: mr + 1 }, (_, r) =>
        Array.from({ length: mc + 1 }, (_, c) => display(get(cellId(c, r)))),
      ),
    );
  };

  const cellAt = (e: React.PointerEvent): Pos | null => {
    const td = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('td[data-c]');
    return td && grid.current?.contains(td) ? [+td.dataset.c!, +td.dataset.r!] : null;
  };
  const dragging = useRef(false);
  const down = (e: React.PointerEvent) => {
    const p = cellAt(e);
    if (!p || (e.target as HTMLElement).tagName === 'INPUT') return;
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
  const st = book.styles[id] ?? {};
  const hint = /([A-Z]{2,})$/i.exec(draft?.[0] === '=' ? draft : '')?.[1].toUpperCase();
  const suggestions = hint ? FUNCTION_NAMES.filter((f) => f.startsWith(hint) && f !== hint).slice(0, 6) : [];
  const width = (c: number) => book.widths[c] ?? 96;
  const editing = {
    value: draft ?? book.cells[id] ?? '',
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
            void doc.reset().then((ok) => ok && (setBook(BLANK), (past.current = []), (future.current = [])))
          }
        />
        <Button
          tone="ghost"
          aria-label="Open"
          icon={<FolderOpen size={16} />}
          onClick={() => void doc.openPicker(['.bsheet', '.csv', '.tsv'])}
        />
        <Button tone="ghost" aria-label="Save" icon={<Save size={16} />} onClick={() => void doc.save()} />
        <Button
          tone="ghost"
          aria-label="Export as CSV"
          icon={<Download size={16} />}
          onClick={() => void saveAs(csv(), 'Spreadsheet.csv')}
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
      </Toolbar>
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
          onFocus={() => draft === null && begin(book.cells[id] ?? '', false)}
          onBlur={(e) =>
            draft !== null &&
            !inCell &&
            !grid.current?.contains(e.relatedTarget) &&
            draft === (book.cells[id] ?? '') &&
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
        onCopy={copy}
        onCut={(e) => copy(e, true)}
        onPaste={paste}
        onPointerDown={down}
        onPointerMove={(e) => {
          const p = dragging.current && e.buttons ? cellAt(e) : null;
          if (p && (p[0] !== end[0] || p[1] !== end[1])) setEnd(p);
        }}
        onPointerUp={() => (dragging.current = false)}
        onDoubleClick={() => begin(book.cells[id] ?? '')}
      >
        <table
          className="table-fixed border-separate border-spacing-0"
          style={{ width: 44 + Array.from({ length: COLS }, (_, c) => width(c)).reduce((a, b) => a + b, 0) }}
        >
          <colgroup>
            <col style={{ width: 44 }} />
            {Array.from({ length: COLS }, (_, c) => (
              <col key={c} style={{ width: width(c) }} />
            ))}
          </colgroup>
          <thead>
            <tr>
              <td className="sticky top-0 left-0 z-20 border-e border-b border-line bg-sunken" />
              {Array.from({ length: COLS }, (_, c) => (
                <th
                  key={c}
                  scope="col"
                  className={cx(
                    'sticky top-0 z-10 h-6.5 border-e border-b border-line bg-sunken text-xs',
                    c >= x0 && c <= x1 ? 'font-semibold' : 'font-normal text-muted',
                  )}
                  onPointerDown={(e) => (e.stopPropagation(), setAt([c, 0]), setEnd([c, ROWS - 1]))}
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
                      setBook((b) => ({ ...b, widths: { ...b.widths, [c]: w } }));
                      doc.touch();
                    }}
                  />
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="[&_td]:h-6.5 pointer-coarse:[&_td]:h-9">
            {Array.from({ length: ROWS }, (_, r) => (
              <Row
                key={r}
                r={r}
                book={book}
                get={get}
                from={r >= y0 && r <= y1 ? x0 : -1}
                to={r >= y0 && r <= y1 ? x1 : -1}
                at={r === at[1] ? at[0] : -1}
              />
            ))}
          </tbody>
        </table>
        {inCell && <CellEditor grid={grid} id={id} input={cellInput} bind={editing} />}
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
      {chart && <Chart rows={selected()} x0={x0} y0={y0} get={get} onClose={() => setChart(false)} />}
    </div>
  );
}

function CellEditor({
  grid,
  id,
  input,
  bind,
}: {
  grid: React.RefObject<HTMLDivElement | null>;
  id: string;
  input: React.RefObject<HTMLInputElement | null>;
  bind: React.InputHTMLAttributes<HTMLInputElement>;
}) {
  const td = grid.current?.querySelector<HTMLElement>(`#${id}`);
  if (!td) return null;
  return (
    <input
      ref={input}
      aria-label={`Edit ${id}`}
      autoComplete="off"
      spellCheck={false}
      className="absolute z-10 bg-surface px-1.5 text-fg shadow-pop outline-2 outline-accent"
      style={{
        left: td.offsetLeft,
        top: td.offsetTop,
        height: td.offsetHeight,
        width: Math.max(td.offsetWidth, `${bind.value}`.length * 8 + 24),
      }}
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
