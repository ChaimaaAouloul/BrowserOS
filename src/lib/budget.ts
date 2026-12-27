export interface Entry {
  id: string;
  date: string;
  /** In cents, always positive. */
  cents: number;
  kind: 'out' | 'in';
  cat: string;
  note: string;
  /** Repeats every month from its date. */
  monthly?: boolean;
  /** The last month ("2026-12") of one that repeats. */
  until?: string;
}
/** "12,50", "1 200" and "1,200.50" all mean what they look like. */
export function toCents(s: string): number {
  let t = s.replace(/[\s'’]/g, '');
  if (/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(t)) t = t.replace(/,/g, '');
  else if (/^\d{1,3}(\.\d{3})+,\d+$/.test(t)) t = t.replace(/\./g, '');
  const n = Number(t.replace(',', '.'));
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) : 0;
}
/** Entries that count in a month ("2026-12"), with monthly ones repeated. */
export function inMonth(list: Entry[], month: string): Entry[] {
  return list
    .filter((e) =>
      e.monthly ? e.date.slice(0, 7) <= month && month <= (e.until ?? '9999') : e.date.startsWith(month),
    )
    .map((e) => {
      const last = new Date(+month.slice(0, 4), +month.slice(5), 0).getDate();
      return { ...e, date: `${month}-${String(Math.min(+e.date.slice(8), last)).padStart(2, '0')}` };
    })
    .sort((a, b) => b.date.localeCompare(a.date));
}
const monthBefore = (month: string) =>
  new Date(Date.UTC(+month.slice(0, 4), +month.slice(5) - 2, 1)).toISOString().slice(0, 7);

/** Ends one that repeats: it is gone from this month on, and earlier months keep it. */
export const stopFrom = (list: Entry[], id: string, month: string): Entry[] =>
  list.flatMap((e) =>
    e.id !== id ? [e] : e.date.slice(0, 7) >= month ? [] : [{ ...e, until: monthBefore(month) }],
  );
/** Changes one that repeats from this month on. The part before keeps what it was. */
export const changeFrom = (list: Entry[], next: Entry, month: string, newId: string): Entry[] => [
  ...stopFrom(list, next.id, month),
  { ...next, id: newId, date: `${month}-${next.date.slice(8)}` },
];
/** What came in and went out in each month. Those that repeat do not count before they happen. */
export function inYear(list: Entry[], year: number, thisMonth: string) {
  const cats = new Map<string, number>();
  const months = Array.from({ length: 12 }, (_, i) => {
    const month = `${year}-${String(i + 1).padStart(2, '0')}`;
    const sum = { month, in: 0, out: 0 };
    for (const e of inMonth(month > thisMonth ? list.filter((x) => !x.monthly) : list, month)) {
      sum[e.kind] += e.cents;
      if (e.kind === 'out') cats.set(e.cat, (cats.get(e.cat) ?? 0) + e.cents);
    }
    return sum;
  });
  return { months, cats: [...cats].sort((a, b) => b[1] - a[1]) };
}
export const inCurrency = (cents: number, currency: string) =>
  new Intl.NumberFormat('en', {
    style: 'currency',
    currency,
    minimumFractionDigits: cents % 100 ? 2 : 0,
  }).format(cents / 100);
