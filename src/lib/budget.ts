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
    .filter((e) => (e.monthly ? e.date.slice(0, 7) <= month : e.date.startsWith(month)))
    .map((e) => {
      const last = new Date(+month.slice(0, 4), +month.slice(5), 0).getDate();
      return { ...e, date: `${month}-${String(Math.min(+e.date.slice(8), last)).padStart(2, '0')}` };
    })
    .sort((a, b) => b.date.localeCompare(a.date));
}
export const inCurrency = (cents: number, currency: string) =>
  new Intl.NumberFormat('en', {
    style: 'currency',
    currency,
    minimumFractionDigits: cents % 100 ? 2 : 0,
  }).format(cents / 100);
