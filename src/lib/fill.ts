import { literal, shiftFormula } from './sheet';

const DAY = 864e5;
const at = (s: string) => Date.parse(`${s}T00:00:00Z`);
const day = (t: number) => new Date(t).toISOString().slice(0, 10);
/** The same step between all of them, or null. */
const stepOf = (l: number[]) => {
  const d = l[1] - l[0];
  return l.every((v, i) => !i || Math.abs(v - l[i - 1] - d) < 1e-9 * Math.max(1, Math.abs(d))) ? d : null;
};
const round = (n: number) => `${parseFloat(n.toPrecision(12))}`;

/** Names that go round: days and months, long and short, in one language. */
function rounds(lang: string): string[][] {
  const list = (n: number, o: Intl.DateTimeFormatOptions, date: (i: number) => number) => {
    const f = new Intl.DateTimeFormat(lang, { ...o, timeZone: 'UTC' });
    return Array.from({ length: n }, (_, i) => f.format(date(i)));
  };
  const days = (i: number) => Date.UTC(2024, 0, 1 + i); // A Monday.
  const months = (i: number) => Date.UTC(2024, i, 1);
  return [
    list(7, { weekday: 'long' }, days),
    list(7, { weekday: 'short' }, days),
    list(12, { month: 'long' }, months),
    list(12, { month: 'short' }, months),
  ];
}

/**
 * What comes after the cells of a row or a column: numbers and dates go on with the same step,
 * "Week 1" counts, days and months follow each other, formulas move along and the rest repeats.
 * With `back`, it is what comes before, nearest first. `down` is the direction of the cells.
 */
export function carryOn(source: string[], n: number, down: boolean, back = false, langs = ['en']): string[] {
  const len = source.length;
  const out = (f: (i: number) => string) => Array.from({ length: n }, (_, i) => f(back ? -1 - i : len + i));
  const again = (i: number) => ((i % len) + len) % len;
  const same = () =>
    out((i) => {
      const from = again(i);
      return shiftFormula(source[from], down ? 0 : i - from, down ? i - from : 0);
    });
  if (!len || source.some((s) => !s.trim() || s[0] === '=')) return same();
  /** `first` plus steps of `d`; a single one goes on by `one`, if it should. */
  const line = (l: number[], one: number | null, show: (v: number) => string) => {
    const d = len > 1 ? stepOf(l) : one;
    return d === null ? null : out((i) => show(l[0] + d * i));
  };

  if (source.every((s) => typeof literal(s) === 'number')) {
    const percent = source.every((s) => /%$/.test(s.trim()));
    const l = percent ? source.map((s) => parseFloat(s)) : source.map((s) => literal(s) as number);
    return line(l, null, (v) => round(v) + (percent ? '%' : '')) ?? same();
  }
  if (source.every((s) => /^\d{4}-\d\d-\d\d$/.test(s) && !Number.isNaN(at(s)))) {
    const parts = source.map((s) => s.split('-').map(Number));
    // The first of each month, or the same day: steps of months, not of days.
    const months = parts.map(([y, m]) => y * 12 + m - 1);
    const d = len > 1 && parts.every((p) => p[2] === parts[0][2]) ? stepOf(months) : null;
    if (d)
      return out((i) => {
        const m = months[0] + d * i;
        const last = new Date(Date.UTC(Math.floor(m / 12), (((m % 12) + 12) % 12) + 1, 0)).getUTCDate();
        return day(Date.UTC(Math.floor(m / 12), ((m % 12) + 12) % 12, Math.min(parts[0][2], last)));
      });
    return line(source.map(at), DAY, day) ?? same();
  }
  for (const lang of langs)
    for (const names of rounds(lang)) {
      const low = names.map((x) => x.toLocaleLowerCase(lang));
      const l = source.map((s) => low.indexOf(s.trim().toLocaleLowerCase(lang)));
      if (l.includes(-1)) continue;
      const d = len > 1 ? (l[1] - l[0] + names.length) % names.length : 1;
      if (l.some((v, i) => i && (v - l[i - 1] + names.length) % names.length !== d)) continue;
      const capital = source[0].trim()[0] !== source[0].trim()[0].toLocaleLowerCase(lang);
      return out((i) => {
        const name = names[(((l[0] + d * i) % names.length) + names.length) % names.length];
        return capital ? name[0].toLocaleUpperCase(lang) + name.slice(1) : name;
      });
    }
  const words = source.map((s) => /^(.*?\D)(\d{1,9})$/s.exec(s));
  if (words.every((w) => w && w[1] === words[0]![1])) {
    const zeros = words[0]![2][0] === '0' ? words[0]![2].length : 0;
    const made = line(
      words.map((w) => +w![2]),
      1,
      (v) => words[0]![1] + `${Math.abs(v)}`.padStart(zeros, '0'),
    );
    if (made) return made;
  }
  return same();
}
