import { cellId, display, type CellStyle, type Result } from './sheet';

/** Shows only some rows of a table. `off` holds, for each column, the entries whose rows are hidden. */
export interface Filter {
  /** First column, first row under the titles, last column, last row. */
  area: [number, number, number, number];
  off: Record<number, string[]>;
}
type Get = (id: string) => Result;
type Styles = Record<string, CellStyle>;
export const textAt = (get: Get, styles: Styles, c: number, r: number) =>
  display(get(cellId(c, r)), styles[cellId(c, r)]?.format);

export function hiddenRows(f: Filter | undefined, get: Get, styles: Styles): Set<number> {
  const out = new Set<number>();
  if (!f) return out;
  const tests = Object.entries(f.off).map(([c, l]) => [+c, new Set(l)] as const);
  for (let r = f.area[1]; r <= f.area[3]; r++)
    if (tests.some(([c, l]) => l.has(textAt(get, styles, c, r)))) out.add(r);
  return out;
}

/** The entries of a column with how often each occurs: small to large, then A to Z, empty cells last. */
export function entriesOf(get: Get, styles: Styles, f: Filter['area'], c: number): [string, number][] {
  const seen = new Map<string, { n: number; v: Result['value'] }>();
  for (let r = f[1]; r <= f[3]; r++) {
    const t = textAt(get, styles, c, r);
    const known = seen.get(t);
    if (known) known.n++;
    else seen.set(t, { n: 1, v: get(cellId(c, r)).value });
  }
  const names = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });
  return [...seen]
    .sort(([a, x], [b, y]) =>
      !a || !b
        ? +!a - +!b
        : typeof x.v === 'number' && typeof y.v === 'number'
          ? x.v - y.v
          : +(typeof x.v !== 'number') - +(typeof y.v !== 'number') || names.compare(a, b),
    )
    .map(([t, { n }]) => [t, n]);
}

export function cleanFilter(v: unknown): Filter | undefined {
  const o = v as Partial<Filter> | null | undefined;
  if (!o || !Array.isArray(o.area) || o.area.length !== 4 || !o.off || typeof o.off !== 'object') return;
  const area = o.area.map((n) => Math.trunc(Number(n))) as Filter['area'];
  if (area.some((n) => !(n >= 0 && n < 20_000)) || area[2] < area[0] || area[3] < area[1]) return;
  const off: Filter['off'] = {};
  for (const [c, l] of Object.entries(o.off))
    if (+c >= area[0] && +c <= area[2] && Array.isArray(l) && l.length)
      off[+c] = l.filter((t) => typeof t === 'string');
  return Object.keys(off).length ? { area, off } : undefined;
}

/** After rows or columns were added (n above 0) or removed. */
export function moveFilter(f: Filter | undefined, axis: 'row' | 'col', from: number, n: number) {
  if (!f) return undefined;
  const k = axis === 'col' ? 0 : 1;
  const area = [...f.area] as Filter['area'];
  if (n > 0) {
    if (area[k] >= from) area[k] += n;
    if (area[k + 2] >= from) area[k + 2] += n;
  } else {
    const gone = from - n; // The first one after those that are removed.
    if (area[k] >= from) area[k] = Math.max(from, area[k] + n);
    area[k + 2] = area[k + 2] >= gone ? area[k + 2] + n : Math.min(area[k + 2], from - 1);
  }
  if (axis === 'row') return cleanFilter({ area, off: f.off });
  const off: Filter['off'] = {};
  for (const [c, l] of Object.entries(f.off))
    if (+c < from) off[+c] = l;
    else if (n > 0 || +c >= from - n) off[+c + n] = l;
  return cleanFilter({ area, off });
}
