import { cellId, colName, quoteSheet, type Cells, type CellStyle, type Result } from './sheet';

/** Totals of a table by the words of one or two of its columns, written as formulas so that they follow the table. */
export type Way = 'sum' | 'count' | 'average';
export interface Table {
  /** First and last column, first row under the titles, last row. */
  a: number;
  c: number;
  first: number;
  d: number;
}
export interface Ask {
  rows: number;
  cols: number | null;
  values: number;
  way: Way;
  /** One group for each month instead of each day. */
  rowsByMonth?: boolean;
  colsByMonth?: boolean;
}
export const MAX_GROUPS = 40;

const isDay = (v: unknown) => typeof v === 'string' && /^\d{4}-\d\d-\d\d/.test(v);
/** Does this column hold dates? */
export function hasDates(get: (id: string) => Result, t: Table, col: number): boolean {
  let days = 0;
  for (let r = t.first; r <= t.d; r++) if (isDay(get(cellId(col, r)).value)) days++;
  return days * 2 > t.d - t.first;
}
/** The different entries of a column, without a difference between capitals and small letters. */
export function groupsOf(get: (id: string) => Result, t: Table, col: number, byMonth = false): string[] {
  const seen = new Map<string, { text: string; value: string | number | boolean }>();
  for (let r = t.first; r <= t.d; r++) {
    const { value } = get(cellId(col, r));
    if (value === null || value === '') continue;
    if (byMonth && !isDay(value)) continue;
    // A month goes by its first day, which Excel and our formulas understand.
    const text = byMonth ? `${`${value}`.slice(0, 7)}-01` : `${value}`;
    const key = text.toLowerCase();
    if (!seen.has(key)) seen.set(key, { text, value: byMonth ? text : value });
  }
  const names = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });
  return [...seen.values()]
    .sort((x, y) =>
      typeof x.value === 'number' && typeof y.value === 'number'
        ? x.value - y.value
        : names.compare(x.text, y.text),
    )
    .map((g) => g.text);
}

export function summary(
  get: (id: string) => Result,
  t: Table,
  ask: Ask,
  words: { sheet: string; corner: string; total: string; value: string },
): { cells: Cells; styles: Record<string, CellStyle> } {
  const cells: Cells = {};
  const styles: Record<string, CellStyle> = {};
  const range = (col: number) =>
    `${quoteSheet(words.sheet)}!$${colName(col)}$${t.first + 1}:$${colName(col)}$${t.d + 1}`;
  const down = groupsOf(get, t, ask.rows, ask.rowsByMonth);
  const across = ask.cols === null ? [] : groupsOf(get, t, ask.cols, ask.colsByMonth).slice(0, MAX_GROUPS);
  /** The condition for a column: its word is in `cell`, or it is filled when there is no cell. */
  const test = (col: number, cell: string | null, byMonth?: boolean) =>
    byMonth
      ? cell
        ? `${range(col)},">="&${cell},${range(col)},"<"&EDATE(${cell},1)`
        : `${range(col)},">=1900-01-01"`
      : `${range(col)},${cell ? `"="&${cell}` : '"<>"'}`;
  const formula = (row: string | null, col: string | null) => {
    const tests = `${test(ask.rows, row, ask.rowsByMonth)}${ask.cols === null ? '' : `,${test(ask.cols, col, ask.colsByMonth)}`}`;
    if (ask.way === 'count') return `=COUNTIFS(${tests})`;
    if (ask.way === 'sum') return `=SUMIFS(${range(ask.values)},${tests})`;
    // Nothing to average is an empty cell, not an error.
    return `=IFERROR(AVERAGEIFS(${range(ask.values)},${tests}),"")`;
  };
  const last = across.length + 1;
  const put = (c: number, r: number, text: string, bold = false) => {
    cells[cellId(c, r)] = text;
    const format = ask.way === 'average' && c > 0 && r > 0 ? ({ format: 'number' } as const) : {};
    if (bold || 'format' in format) styles[cellId(c, r)] = { ...(bold ? { bold } : {}), ...format };
  };
  put(0, 0, words.corner, true);
  across.forEach((g, i) => put(i + 1, 0, g, true));
  put(last, 0, across.length ? words.total : words.value, true);
  [...down, null].forEach((g, i) => {
    const r = i + 1;
    put(0, r, g ?? words.total, true);
    const row = g === null ? null : `$A${r + 1}`;
    across.forEach((_, n) => put(n + 1, r, formula(row, `${colName(n + 1)}$1`), g === null));
    put(last, r, formula(row, null), g === null || across.length > 0);
  });
  return { cells, styles };
}
