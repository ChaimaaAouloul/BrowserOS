import { dayKey } from '@/os/util';
import { formatText } from './sheet-text';

/** Spreadsheet engine: cell text in, computed values out. No eval. */
export type Value = number | string | boolean;
export type Format = 'auto' | 'number' | 'currency' | 'percent';
export interface CellStyle {
  bold?: boolean;
  align?: 'left' | 'center' | 'right';
  fill?: string;
  format?: Format;
}
export type Cells = Record<string, string>;
export class CellError extends Error {}

export const colName = (c: number): string =>
  c < 26 ? String.fromCharCode(65 + c) : colName(Math.floor(c / 26) - 1) + String.fromCharCode(65 + (c % 26));
export const cellId = (c: number, r: number) => colName(c) + (r + 1);
export function parseId(id: string): [number, number] {
  const m = /^\$?([A-Z]+)\$?(\d+)$/.exec(id.toUpperCase());
  if (!m) throw new CellError('#REF!');
  return [[...m[1]].reduce((a, ch) => a * 26 + ch.charCodeAt(0) - 64, 0) - 1, +m[2] - 1];
}

type Token = { t: 'num' | 'str' | 'ref' | 'range' | 'name' | 'op'; v: string; sheet?: string };
const SHEET = String.raw`(?:'((?:[^']|'')+)'|([\p{L}_][\p{L}\d_.]*))!`;
const REF = String.raw`\$?[A-Z]{1,3}\$?\d+`;
/** A formula writes the name of another sheet in quotes when it holds spaces or looks like a cell. */
export const quoteSheet = (n: string) =>
  /^[\p{L}_][\p{L}\d_]*$/u.test(n) && !/^[A-Z]{1,3}\d+$/i.test(n) ? n : `'${n.replace(/'/g, "''")}'`;
export function tokenize(src: string): Token[] {
  const out: Token[] = [];
  const re = new RegExp(
    String.raw`\s*(?:(\d+\.?\d*(?:e[+-]?\d+)?|\.\d+)|"((?:[^"]|"")*)"|(?:${SHEET})?(?:(${REF}:${REF}|\$?[A-Z]{1,3}:\$?[A-Z]{1,3}(?![A-Z0-9(]))|(${REF})(?![A-Z0-9(]))|([A-Z_][A-Z0-9_.]*)|(<=|>=|<>|[-+*/^&=<>(),;%]))`,
    'giyu',
  );
  while (re.lastIndex < src.length) {
    if (!src.slice(re.lastIndex).trim()) break;
    const m = re.exec(src);
    if (!m) throw new CellError('#ERROR!');
    const [, num, str, quoted, plain, range, ref, name, op] = m;
    const sheet = quoted?.replace(/''/g, "'") ?? plain;
    if (num !== undefined) out.push({ t: 'num', v: num });
    else if (str !== undefined) out.push({ t: 'str', v: str.replace(/""/g, '"') });
    else if (range) out.push({ t: 'range', v: range.toUpperCase().replace(/\$/g, ''), sheet });
    else if (ref) out.push({ t: 'ref', v: ref.toUpperCase().replace(/\$/g, ''), sheet });
    else if (name) out.push({ t: 'name', v: name.toUpperCase().replace(/^_XLFN\.(_XLWS\.)?/, '') });
    else out.push({ t: 'op', v: op === ';' ? ',' : op });
  }
  return out;
}

type Arg = Value | null | (Value | null)[][];
/** Rows of a range below the last filled one are not read, only counted. */
const below = new WeakMap<object, number>();
const unread = (r: Arg) => (Array.isArray(r) ? (below.get(r) ?? 0) * r[0].length : 0);
const flat = (a: Arg[]): (Value | null)[] => a.flatMap((x) => (Array.isArray(x) ? x.flat() : [x]));
const nums = (a: Arg[]): number[] =>
  a.flatMap((x) =>
    Array.isArray(x)
      ? x.flat().filter((v): v is number => typeof v === 'number')
      : x === null
        ? []
        : [toNum(x)],
  );
function toNum(v: Arg): number {
  if (Array.isArray(v)) throw new CellError('#VALUE!');
  if (v === null || v === '') return 0;
  if (typeof v === 'string') {
    const n = Number(v);
    if (Number.isNaN(n)) throw new CellError('#VALUE!');
    return n;
  }
  return Number(v);
}
const toStr = (v: Arg): string =>
  Array.isArray(v)
    ? toStr(v[0][0])
    : v === null
      ? ''
      : typeof v === 'boolean'
        ? v
          ? 'TRUE'
          : 'FALSE'
        : `${v}`;
const truthy = (v: Arg) => (typeof v === 'string' ? v.toUpperCase() === 'TRUE' : toNum(v) !== 0);
const avg = (l: number[]) => {
  if (!l.length) throw new CellError('#DIV/0!');
  return l.reduce((a, b) => a + b, 0) / l.length;
};
/** In a text, * stands for anything and ? for one character. After ~ they are themselves. */
const pattern = (key: string) =>
  new RegExp(
    `^${key.replace(/~[*?~]|[\s\S]/g, (c) =>
      c.length > 1 ? `\\${c[1]}` : c === '*' ? '.*' : c === '?' ? '.' : c.replace(/[.+^${}()|[\]\\]/, '\\$&'),
    )}$`,
    'is',
  );
function criterion(c: Arg): (v: Value | null) => boolean {
  const m = /^(<=|>=|<>|=|<|>)?(.*)$/s.exec(toStr(c))!;
  const n = m[2].trim() === '' ? NaN : Number(m[2]);
  const like = /[*?]/.test(m[2]) ? pattern(m[2]) : null;
  return (v) => {
    if (v === null) return /[<>]=?$/.test(m[1] ?? '') ? m[1] === '<>' && m[2] !== '' : m[2] === '';
    if (Number.isNaN(n)) {
      // Larger and smaller make sense between two dates, and between two words.
      if (/^[<>]=?$/.test(m[1] ?? ''))
        return typeof v === 'string' && isDate(v) === isDate(m[2]) && compare(v, m[1], m[2]);
      const same = like ? like.test(toStr(v)) : toStr(v).toLowerCase() === m[2].toLowerCase();
      return m[1] === '<>' ? !same : same;
    }
    if (typeof v !== 'number') return m[1] === '<>';
    return compare(v, m[1] ?? '=', n);
  };
}
/** Without the tiny rest of a calculation in binary: 0.1+0.2 is 0.3. */
const clean = (v: number) => parseFloat(v.toPrecision(14));
function compare(a: Value | null, op: string, b: Value | null): boolean {
  let [x, y] = [a ?? (typeof b === 'string' ? '' : 0), b ?? (typeof a === 'string' ? '' : 0)];
  if (typeof x === 'string' && typeof y === 'string') [x, y] = [x.toLowerCase(), y.toLowerCase()];
  else if (typeof x === 'number' && typeof y === 'number') [x, y] = [x, y].map(clean);
  // As in Excel: numbers come before words, and words before true and false.
  else if (typeof x !== typeof y)
    [x, y] = [x, y].map((v) => ['number', 'string', 'boolean'].indexOf(typeof v));
  if (typeof a !== typeof b && a !== null && b !== null && /^(=|<>)$/.test(op)) return op === '<>';
  return op === '='
    ? x === y
    : op === '<>'
      ? x !== y
      : op === '<'
        ? x < y
        : op === '>'
          ? x > y
          : op === '<='
            ? x <= y
            : x >= y;
}
/* Dates are text, "2026-12-27", so they read the same everywhere. */
const DATE = /^(\d{4})-(\d{2})-(\d{2})(?:[ T]\d{2}:\d{2}(?::\d{2})?)?$/;
const isDate = (v: unknown): v is string => typeof v === 'string' && DATE.test(v);
const DAY = 864e5;
const days = (v: Arg): number => {
  const m = DATE.exec(toStr(v));
  if (!m) throw new CellError('#VALUE!');
  return Date.UTC(+m[1], +m[2] - 1, +m[3]) / DAY;
};
const iso = (d: number) => {
  const t = new Date(d * DAY);
  if (Number.isNaN(t.getTime())) throw new CellError('#NUM!');
  return t.toISOString().slice(0, 10);
};
/** The smallest and the largest number, or the first and the last date. */
const ends = (a: Arg[]): [Value, Value] => {
  const dates = flat(a).filter(isDate).sort();
  if (dates.length && !flat(a).some((v) => typeof v === 'number')) return [dates[0], dates[dates.length - 1]];
  let [low, high] = [Infinity, -Infinity];
  for (const n of nums(a)) [low, high] = [Math.min(low, n), Math.max(high, n)];
  return low > high ? [0, 0] : [low, high];
};
const ymd = (v: Arg) => iso(days(v)).split('-').map(Number);
/** Adds months and stays inside the month: January 31 plus one is the last of February. */
const addMonths = (v: Arg, n: number, end = false) => {
  const [y, m, d] = ymd(v);
  const last = new Date(Date.UTC(y, m + n, 0)).getUTCDate();
  return iso(Date.UTC(y, m - 1 + n, end ? last : Math.min(d, last)) / DAY);
};
const grid = (v: Arg): (Value | null)[][] => (Array.isArray(v) ? v : [[v]]);
const pick = <T>(v: T | undefined, code = '#REF!'): T => {
  if (v === undefined) throw new CellError(code);
  return v;
};
/** Position in a list: exact, or the last one not above for sorted lists. */
const position = (key: Arg, list: (Value | null)[], mode: number) => {
  if (mode === 0) return list.findIndex(wild(key));
  let at = -1;
  list.forEach((v, i) => v !== null && compare(v, mode > 0 ? '<=' : '>=', key as Value) && (at = i));
  return at;
};
/** Equal, where * and ? in a text stand for anything and for one character. */
const wild = (key: Arg): ((v: Value | null) => boolean) => {
  if (typeof key !== 'string' || !/[*?]/.test(key)) return (v) => v !== null && compare(v, '=', key as Value);
  const re = pattern(key);
  return (v) => typeof v === 'string' && re.test(v);
};
/** Rows that pass every pair of range and condition. */
const passing = (pairs: Arg[]) => {
  const tests = Array.from({ length: Math.floor(pairs.length / 2) }, (_, i) => ({
    cells: flat([pairs[i * 2]]),
    ok: criterion(pairs[i * 2 + 1]),
  }));
  return (i: number) => tests.every((t) => t.ok(t.cells[i] ?? null));
};
const roundTo = (x: number, d: number, how: (n: number) => number) => {
  const f = 10 ** d;
  return (Math.sign(x) * how(parseFloat((Math.abs(x) * f).toPrecision(14)))) / f;
};
const need = (ok: boolean, code = '#NUM!') => {
  if (!ok) throw new CellError(code);
};
const variance = (a: Arg[], all: boolean) => {
  const l = nums(a);
  need(l.length > (all ? 0 : 1), '#DIV/0!');
  const m = avg(l);
  return l.reduce((s, x) => s + (x - m) ** 2, 0) / (l.length - (all ? 0 : 1));
};
const percentile = (r: Arg, p: number) => {
  const l = nums([r]).sort((x, y) => x - y);
  need(l.length > 0 && p >= 0 && p <= 1);
  const at = (l.length - 1) * p;
  const low = Math.floor(at);
  return l[low] + (l[Math.min(low + 1, l.length - 1)] - l[low]) * (at - low);
};
const factorial = (n: number) => {
  need(n >= 0 && n <= 170);
  let f = 1;
  for (let i = 2; i <= n; i++) f *= i;
  return f;
};
const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);
/** Hour, minute and second of "2026-12-27 14:30" or "14:30". */
const clock = (v: Arg) => {
  const m = /(?:^|[ T])(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(toStr(v));
  if (m) return [m[1], m[2], m[3] ?? 0].map(Number);
  need(isDate(v), '#VALUE!');
  return [0, 0, 0];
};
/** Monday to Friday, without the free days of a list. */
const workday = (free?: Arg) => {
  const off = new Set(free === undefined ? [] : flat([free]).filter(isDate).map(days));
  return (d: number) => (d + 3) % 7 < 5 && !off.has(d);
};
/** What a loan or savings plan is worth after `n` payments. */
const future = (r: number, n: number, pay: number, pv: number, start: boolean) =>
  r ? -(pv * (1 + r) ** n + (pay * (start ? 1 + r : 1) * ((1 + r) ** n - 1)) / r) : -(pv + pay * n);
/** Where f crosses zero, for interest rates. */
const solve = (f: (r: number) => number) => {
  const steps = [-0.99, -0.9, -0.5, -0.2, -0.05, 1e-9, 0.005, 0.01, 0.05, 0.1, 0.2, 0.5, 1, 2, 5, 10];
  for (let i = 1; i < steps.length; i++) {
    let [a, b] = [steps[i - 1], steps[i]];
    if (f(a) * f(b) > 0) continue;
    for (let k = 0; k < 100; k++) {
      const m = (a + b) / 2;
      if (f(a) * f(m) <= 0) b = m;
      else a = m;
    }
    return Math.abs(a) < 1e-8 ? 0 : (a + b) / 2;
  }
  throw new CellError('#NUM!');
};
const FUNCS: Record<string, (a: Arg[]) => Value | null> = {
  SUM: (a) => nums(a).reduce((x, y) => x + y, 0),
  AVERAGE: (a) => avg(nums(a)),
  MIN: (a) => ends(a)[0],
  MAX: (a) => ends(a)[1],
  COUNT: (a) => flat(a).filter((v) => typeof v === 'number').length,
  COUNTA: (a) => flat(a).filter((v) => v !== null && v !== '').length,
  PRODUCT: (a) => nums(a).reduce((x, y) => x * y, 1),
  MEDIAN: (a) => {
    const l = nums(a).sort((x, y) => x - y);
    return l.length % 2 ? l[(l.length - 1) / 2] : avg(l.slice(l.length / 2 - 1, l.length / 2 + 1));
  },
  STDEV: (a) => {
    const l = nums(a);
    if (l.length < 2) throw new CellError('#DIV/0!');
    const m = avg(l);
    return Math.sqrt(l.reduce((s, x) => s + (x - m) ** 2, 0) / (l.length - 1));
  },
  ROUND: ([x, d = 0]) => {
    const f = 10 ** toNum(d);
    const n = toNum(x);
    return (Math.sign(n) * Math.round(Math.abs(n) * f + 1e-9)) / f;
  },
  INT: ([x]) => Math.floor(toNum(x)),
  ABS: ([x]) => Math.abs(toNum(x)),
  SQRT: ([x]) => {
    if (toNum(x) < 0) throw new CellError('#NUM!');
    return Math.sqrt(toNum(x));
  },
  POWER: ([x, y]) => toNum(x) ** toNum(y),
  MOD: ([x, y]) => {
    if (!toNum(y)) throw new CellError('#DIV/0!');
    return toNum(x) - toNum(y) * Math.floor(toNum(x) / toNum(y));
  },
  PI: () => Math.PI,
  AND: (a) => flat(a).every(truthy),
  OR: (a) => flat(a).some(truthy),
  NOT: ([x]) => !truthy(x),
  CONCAT: (a) => flat(a).map(toStr).join(''),
  LEN: ([x]) => toStr(x).length,
  UPPER: ([x]) => toStr(x).toUpperCase(),
  LOWER: ([x]) => toStr(x).toLowerCase(),
  TRIM: ([x]) => toStr(x).trim().replace(/ +/g, ' '),
  LEFT: ([x, n = 1]) => toStr(x).slice(0, toNum(n)),
  RIGHT: ([x, n = 1]) => (toNum(n) ? toStr(x).slice(-toNum(n)) : ''),
  TODAY: () => dayKey(),
  NOW: () => `${dayKey()} ${new Date().toTimeString().slice(0, 5)}`,
  COUNTIF: ([r, c]) => flat([r]).filter(criterion(c)).length + (criterion(c)(null) ? unread(r) : 0),
  SUMIF: ([r, c, s = r]) => {
    const test = criterion(c);
    const sums = flat([s]);
    return flat([r]).reduce<number>((t, v, i) => {
      const x = sums[i];
      return test(v) && typeof x === 'number' ? t + x : t;
    }, 0);
  },
  COUNTIFS: (a) => {
    const ok = passing(a);
    return flat([a[0]]).filter((_, i) => ok(i)).length;
  },
  SUMIFS: ([s, ...a]) => {
    const ok = passing(a);
    return flat([s]).reduce<number>((t, v, i) => (typeof v === 'number' && ok(i) ? t + v : t), 0);
  },
  AVERAGEIF: ([r, c, s = r]) => {
    const ok = passing([r, c]);
    return avg(flat([s]).filter((v, i): v is number => typeof v === 'number' && ok(i)));
  },
  AVERAGEIFS: ([s, ...a]) => {
    const ok = passing(a);
    return avg(flat([s]).filter((v, i): v is number => typeof v === 'number' && ok(i)));
  },
  COUNTBLANK: (a) =>
    flat(a).filter((v) => v === null || v === '').length + a.reduce<number>((t, r) => t + unread(r), 0),
  SUMPRODUCT: (a) => {
    const lists = a.map((x) => flat([x]));
    return lists[0].reduce<number>(
      (t, _, i) => t + lists.reduce((p, l) => p * (typeof l[i] === 'number' ? (l[i] as number) : 0), 1),
      0,
    );
  },
  LARGE: ([r, k]) => pick(nums([r]).sort((x, y) => y - x)[toNum(k) - 1], '#NUM!'),
  SMALL: ([r, k]) => pick(nums([r]).sort((x, y) => x - y)[toNum(k) - 1], '#NUM!'),
  RANK: ([x, r, up = 0]) => {
    const at = nums([r])
      .sort((a, b) => (truthy(up) ? a - b : b - a))
      .indexOf(toNum(x));
    if (at < 0) throw new CellError('#N/A');
    return at + 1;
  },
  ROUNDUP: ([x, d = 0]) => roundTo(toNum(x), toNum(d), Math.ceil),
  ROUNDDOWN: ([x, d = 0]) => roundTo(toNum(x), toNum(d), Math.floor),
  EXP: ([x]) => Math.exp(toNum(x)),
  LN: ([x]) => Math.log(toNum(x)),
  LOG: ([x, b = 10]) => Math.log(toNum(x)) / Math.log(toNum(b)),
  RAND: () => Math.random(),
  RANDBETWEEN: ([a, b]) => Math.floor(toNum(a) + Math.random() * (toNum(b) - toNum(a) + 1)),
  PMT: ([rate, n, pv, fv = 0, start = 0]) => {
    const [r, k, p, f] = [rate, n, pv, fv].map(toNum);
    if (!r) return -(p + f) / k;
    const g = (1 + r) ** k;
    return (-r * (p * g + f)) / ((g - 1) * (truthy(start) ? 1 + r : 1));
  },
  MID: ([x, from, n]) => {
    if (toNum(from) < 1 || toNum(n) < 0) throw new CellError('#VALUE!');
    return toStr(x).slice(toNum(from) - 1, toNum(from) - 1 + toNum(n));
  },
  FIND: ([t, x, from = 1]) => {
    const at = toStr(x).indexOf(toStr(t), toNum(from) - 1);
    if (at < 0) throw new CellError('#VALUE!');
    return at + 1;
  },
  SEARCH: ([t, x, from = 1]) => {
    const start = toNum(from) - 1;
    const at = toStr(x)
      .slice(start)
      .search(new RegExp(pattern(toStr(t)).source.slice(1, -1), 'is'));
    if (at < 0) throw new CellError('#VALUE!');
    return start + at + 1;
  },
  SUBSTITUTE: ([x, a, b, nth]) => {
    if (!toStr(a)) return toStr(x);
    const parts = toStr(x).split(toStr(a));
    if (nth === undefined) return parts.join(toStr(b));
    const n = toNum(nth);
    if (n < 1) throw new CellError('#VALUE!');
    return n < parts.length
      ? parts.slice(0, n).join(toStr(a)) + toStr(b) + parts.slice(n).join(toStr(a))
      : toStr(x);
  },
  PROPER: ([x]) =>
    toStr(x)
      .toLowerCase()
      .replace(/(^|[^\p{L}])(\p{L})/gu, (_, a: string, b: string) => a + b.toUpperCase()),
  REPT: ([x, n]) => toStr(x).repeat(Math.min(1000, Math.max(0, toNum(n)))),
  VALUE: ([x]) => toNum(typeof x === 'string' ? literal(x.trim()) : x),
  CONCATENATE: (a) => flat(a).map(toStr).join(''),
  TEXTJOIN: ([sep, skip, ...a]) =>
    flat(a)
      .map(toStr)
      .filter((t) => t || !truthy(skip))
      .join(toStr(sep)),
  ISBLANK: ([x]) => x === null || x === undefined,
  ISNUMBER: ([x]) => typeof x === 'number',
  ISTEXT: ([x]) => typeof x === 'string',
  DATE: ([y, m, d]) => iso(Date.UTC(toNum(y), toNum(m) - 1, toNum(d)) / DAY),
  YEAR: ([d]) => ymd(d)[0],
  MONTH: ([d]) => ymd(d)[1],
  DAY: ([d]) => ymd(d)[2],
  WEEKDAY: ([d, kind = 1]) => {
    const day = (days(d) + 4) % 7; // January 1, 1970 was a Thursday.
    return toNum(kind) === 1 ? day + 1 : ((day + 6) % 7) + (toNum(kind) === 3 ? 0 : 1);
  },
  DAYS: ([end, start]) => days(end) - days(start),
  DATEDIF: ([start, end, unit = 'D']) => {
    if (days(end) < days(start)) throw new CellError('#NUM!');
    const [a, b] = [ymd(start), ymd(end)];
    const months = (b[0] - a[0]) * 12 + b[1] - a[1] - (b[2] < a[2] ? 1 : 0);
    const u = toStr(unit).toUpperCase();
    if (u === 'YM') return months % 12;
    if (u === 'MD') return days(end) - days(addMonths(start, months));
    if (u === 'YD') return days(end) - days(addMonths(start, Math.floor(months / 12) * 12));
    return u === 'Y' ? Math.floor(months / 12) : u === 'M' ? months : days(end) - days(start);
  },
  EDATE: ([d, n]) => addMonths(d, toNum(n)),
  EOMONTH: ([d, n]) => addMonths(d, toNum(n), true),
  ROWS: ([r]) => grid(r).length + unread(r) / grid(r)[0].length,
  COLUMNS: ([r]) => grid(r)[0].length,
  INDEX: ([r, row, col]) => {
    const g = grid(r);
    // In a single row, the one number is a column.
    const [y, x] = col === undefined && g.length === 1 ? [1, toNum(row)] : [toNum(row), toNum(col ?? 1)];
    return pick(g[y - 1]?.[x - 1]);
  },
  MATCH: ([key, r, mode = 1]) => {
    const at = position(key, flat([r]), toNum(mode));
    if (at < 0) throw new CellError('#N/A');
    return at + 1;
  },
  XLOOKUP: ([key, keys, results, missing]) => {
    const at = position(key, flat([keys]), 0);
    if (at >= 0) return pick(flat([results])[at]);
    if (missing === undefined) throw new CellError('#N/A');
    return toStr(missing);
  },
  HLOOKUP: ([key, table, row, near = true]) => {
    const g = grid(table);
    const at = position(key, g[0], truthy(near) ? 1 : 0);
    if (at < 0) throw new CellError('#N/A');
    return pick(g[toNum(row) - 1]?.[at]);
  },
  VLOOKUP: ([key, table, col, near = true]) => {
    if (!Array.isArray(table)) throw new CellError('#VALUE!');
    const first = table.map((r) => r[0]);
    let at = position(key, first, 0);
    if (at < 0 && truthy(near)) at = position(key, first, 1);
    if (at < 0) throw new CellError('#N/A');
    const row = table[at];
    if (!(toNum(col) >= 1 && toNum(col) <= row.length)) throw new CellError('#REF!');
    return row[toNum(col) - 1] ?? 0;
  },
};
const angle = (f: (x: number) => number) => (a: Arg[]) => f(toNum(a[0]));
const nearest =
  (how: (n: number) => number) =>
  ([x, step = 1]: Arg[]) => {
    const s = Math.abs(toNum(step));
    return s ? how(clean(toNum(x) / s)) * s : 0;
  };
const best = (how: (...n: number[]) => number) => (a: Arg[]) => {
  const ok = passing(a.slice(1));
  const l = flat([a[0]]).filter((v, i): v is number => typeof v === 'number' && ok(i));
  return l.length ? l.reduce((x, y) => how(x, y)) : 0;
};
Object.assign(FUNCS, {
  TEXT: ([v, f]) => formatText(v as Value, toStr(f)),
  TRUNC: ([x, d = 0]) => roundTo(toNum(x), toNum(d), Math.floor),
  CEILING: nearest(Math.ceil),
  FLOOR: nearest(Math.floor),
  MROUND: nearest((n) => Math.sign(n) * Math.round(Math.abs(n))),
  SIGN: angle(Math.sign),
  EVEN: ([x]) => Math.sign(toNum(x)) * Math.ceil(Math.abs(toNum(x)) / 2) * 2,
  ODD: ([x]) => (toNum(x) < 0 ? -1 : 1) * (Math.max(0, Math.ceil((Math.abs(toNum(x)) - 1) / 2)) * 2 + 1),
  ISEVEN: ([x]) => Math.trunc(toNum(x)) % 2 === 0,
  ISODD: ([x]) => Math.trunc(toNum(x)) % 2 !== 0,
  ISLOGICAL: ([x]) => typeof x === 'boolean',
  XOR: (a) => flat(a).filter((v) => v !== null && truthy(v)).length % 2 === 1,
  FACT: ([x]) => factorial(Math.floor(toNum(x))),
  COMBIN: ([n, k]) => {
    const [a, b] = [Math.floor(toNum(n)), Math.floor(toNum(k))];
    need(b >= 0 && a >= b);
    let c = 1;
    for (let i = 1; i <= Math.min(b, a - b); i++) c = (c * (a - i + 1)) / i;
    return Math.round(c);
  },
  GCD: (a) => nums(a).reduce((x, y) => gcd(x, Math.floor(y)), 0),
  LCM: (a) => nums(a).reduce((x, y) => (x && y ? Math.abs(x * y) / gcd(x, y) : 0), 1),
  SUMSQ: (a) => nums(a).reduce((s, x) => s + x * x, 0),
  SIN: angle(Math.sin),
  COS: angle(Math.cos),
  TAN: angle(Math.tan),
  ASIN: angle(Math.asin),
  ACOS: angle(Math.acos),
  ATAN: angle(Math.atan),
  ATAN2: ([x, y]) => {
    need(!!toNum(x) || !!toNum(y), '#DIV/0!');
    return Math.atan2(toNum(y), toNum(x));
  },
  RADIANS: ([x]) => (toNum(x) * Math.PI) / 180,
  DEGREES: ([x]) => (toNum(x) * 180) / Math.PI,
  LOG10: angle(Math.log10),
  VAR: (a) => variance(a, false),
  VARP: (a) => variance(a, true),
  STDEVP: (a) => Math.sqrt(variance(a, true)),
  MODE: (a) => {
    const count = new Map<number, number>();
    for (const n of nums(a)) count.set(n, (count.get(n) ?? 0) + 1);
    const top = [...count].reduce((x, y) => (y[1] > x[1] ? y : x), [0, 1]);
    need(top[1] > 1, '#N/A');
    return top[0];
  },
  PERCENTILE: ([r, p]) => percentile(r, toNum(p)),
  QUARTILE: ([r, q]) => percentile(r, Math.floor(toNum(q)) / 4),
  MAXIFS: best(Math.max),
  MINIFS: best(Math.min),
  CHOOSE: ([n, ...a]) => {
    const v = pick(a[Math.floor(toNum(n)) - 1], '#VALUE!');
    return Array.isArray(v) ? v[0][0] : v;
  },
  EXACT: ([a, b]) => toStr(a) === toStr(b),
  REPLACE: ([x, from, n, t]) => {
    need(toNum(from) >= 1 && toNum(n) >= 0, '#VALUE!');
    const at = toNum(from) - 1;
    return toStr(x).slice(0, at) + toStr(t) + toStr(x).slice(at + toNum(n));
  },
  CHAR: ([n]) => {
    need(toNum(n) >= 1 && toNum(n) <= 0x10ffff, '#VALUE!');
    return String.fromCodePoint(Math.floor(toNum(n)));
  },
  CODE: ([x]) => pick(toStr(x).codePointAt(0), '#VALUE!'),
  HOUR: ([d]) => clock(d)[0],
  MINUTE: ([d]) => clock(d)[1],
  SECOND: ([d]) => clock(d)[2],
  DATEVALUE: ([d]) => iso(days(d)),
  WEEKNUM: ([d, kind = 1]) => {
    const [first, start] = [days(`${ymd(d)[0]}-01-01`), toNum(kind) === 2 ? 3 : 4];
    return Math.floor((days(d) - first + ((first + start) % 7)) / 7) + 1;
  },
  ISOWEEKNUM: ([d]) => {
    // The week belongs to the year of its Thursday.
    const thursday = days(d) - ((days(d) + 3) % 7) + 3;
    return Math.floor((thursday - days(`${iso(thursday).slice(0, 4)}-01-01`)) / 7) + 1;
  },
  NETWORKDAYS: ([a, b, free]) => {
    const [from, to, on] = [days(a), days(b), workday(free)];
    let n = 0;
    for (let d = Math.min(from, to); d <= Math.max(from, to); d++) if (on(d)) n++;
    return from > to ? -n : n;
  },
  WORKDAY: ([a, n, free]) => {
    const on = workday(free);
    let [d, left] = [days(a), Math.trunc(toNum(n))];
    need(Math.abs(left) < 1e5);
    const way = Math.sign(left);
    while (left) if (on((d += way))) left -= way;
    return iso(d);
  },
  FV: ([r, n, pay, pv = 0, start = 0]) => future(toNum(r), toNum(n), toNum(pay), toNum(pv), truthy(start)),
  PV: ([rate, n, pay, fv = 0, start = 0]) => {
    const [r, k] = [toNum(rate), toNum(n)];
    return (future(r, k, toNum(pay), 0, truthy(start)) - toNum(fv)) / (1 + r) ** k;
  },
  NPER: ([rate, pay, pv, fv = 0, start = 0]) => {
    const [r, a, p, f] = [rate, pay, pv, fv].map(toNum);
    if (!r) return -(p + f) / a;
    const c = (a * (truthy(start) ? 1 + r : 1)) / r;
    return Math.log((c - f) / (p + c)) / Math.log(1 + r);
  },
  RATE: ([n, pay, pv, fv = 0, start = 0]) =>
    solve((r) => future(r, toNum(n), toNum(pay), toNum(pv), truthy(start)) - toNum(fv)),
  NPV: ([rate, ...a]) => nums(a).reduce((s, x, i) => s + x / (1 + toNum(rate)) ** (i + 1), 0),
  IRR: ([r]) => {
    const l = nums([r]);
    need(l.some((x) => x > 0) && l.some((x) => x < 0));
    return solve((k) => l.reduce((s, x, i) => s + x / (1 + k) ** i, 0));
  },
} satisfies Record<string, (a: Arg[]) => Value | null>);
/** The newer names Excel gives to the same functions. */
const SAME: Record<string, string> = {
  'STDEV.S': 'STDEV',
  'STDEV.P': 'STDEVP',
  'VAR.S': 'VAR',
  'VAR.P': 'VARP',
  'PERCENTILE.INC': 'PERCENTILE',
  'QUARTILE.INC': 'QUARTILE',
  'MODE.SNGL': 'MODE',
  'RANK.EQ': 'RANK',
};
export const FUNCTION_NAMES = [
  ...Object.keys(FUNCS),
  ...['IF', 'IFERROR', 'IFNA', 'IFS', 'SWITCH', 'ISERROR', 'ISERR', 'ISNA', 'ROW', 'COLUMN'],
].sort();

export const literal = (raw: string): Value => {
  if (raw[0] === "'") return raw.slice(1); // Text on purpose, as in other spreadsheets.
  const s = raw.trim();
  // Phone numbers and codes start with a zero. As a number they would lose it.
  if (/^0\d+$/.test(s)) return raw;
  if (/^(true|false)$/i.test(s)) return s.toLowerCase() === 'true';
  if (/^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(s)) return Number(s);
  if (/^[-+]?(\d+\.?\d*|\.\d+)%$/.test(s)) return parseFloat(s) / 100;
  return raw;
};

/** The text to put in a cell so that it reads back as exactly this text. */
export const asText = (s: string) =>
  s[0] === '=' || s[0] === "'" || typeof literal(s) !== 'string' ? `'${s}` : s;

export interface Result {
  value: Value | null;
  error?: string;
}
/** The size of what is filled in: columns and rows. */
export function extent(cells: Cells): [number, number] {
  let [w, h] = [0, 0];
  for (const id in cells) {
    const [c, r] = parseId(id);
    if (c >= w) w = c + 1;
    if (r >= h) h = r + 1;
  }
  return [w, h];
}
/**
 * Evaluates cells on demand and remembers results. Make a new one after each change.
 * `others` holds the other sheets by name, for formulas such as =Costs!B2.
 */
export function evaluator(cells: Cells, others: Record<string, Cells> = {}): (id: string) => Result {
  const byName = new Map(Object.entries(others).map(([n, c]) => [n.toLowerCase(), c]));
  const memos = new Map<Cells, Map<string, Result>>();
  const sizes = new Map<Cells, [number, number]>();
  const busy = new Set<string>();
  const sizeOf = (c: Cells) => {
    if (!sizes.has(c)) sizes.set(c, extent(c));
    return sizes.get(c)!;
  };
  const get = (id: string, own = cells): Result => {
    let memo = memos.get(own);
    if (!memo) memos.set(own, (memo = new Map()));
    const known = memo.get(id);
    if (known) return known;
    const raw = own[id];
    if (raw === undefined || raw === '') return { value: null };
    if (raw[0] !== '=' || raw.length === 1) return { value: literal(raw) };
    const key = `${[...memos.keys()].indexOf(own)} ${id}`;
    if (busy.has(key)) return { value: null, error: '#CYCLE!' };
    busy.add(key);
    let res: Result;
    try {
      const v = run(tokenize(raw.slice(1)), own, id);
      if (typeof v === 'number' && !Number.isFinite(v)) throw new CellError('#NUM!');
      res = { value: typeof v === 'number' ? clean(v) : v };
    } catch (e) {
      res = { value: null, error: e instanceof CellError ? e.message : '#ERROR!' };
    }
    busy.delete(key);
    memo.set(id, res);
    return res;
  };
  const run = (tk: Token[], own: Cells, id: string): Value => {
    const on = (k: Token) => {
      if (!k.sheet) return own;
      const c = byName.get(k.sheet.toLowerCase());
      if (!c) throw new CellError('#REF!');
      return c;
    };
    const read = (id: string, from: Cells): Value | null => {
      const r = get(id, from);
      if (r.error) throw new CellError(r.error);
      return r.value;
    };
    let i = 0;
    const is = (v: string) => tk[i]?.t === 'op' && tk[i].v === v;
    const eat = (v: string) => is(v) && !!++i;
    const need = (v: string) => {
      if (!eat(v)) throw new CellError('#ERROR!');
    };
    const cmp = (): Arg => {
      let a = cat();
      while (tk[i]?.t === 'op' && /^(=|<>|<|>|<=|>=)$/.test(tk[i].v)) {
        const op = tk[i++].v;
        a = compare(a as Value, op, cat() as Value);
      }
      return a;
    };
    const cat = (): Arg => {
      let a = add();
      while (eat('&')) a = toStr(a) + toStr(add());
      return a;
    };
    const add = (): Arg => {
      let a = mul();
      for (;;) {
        if (eat('+')) {
          const b = mul();
          if (isDate(a)) a = iso(days(a) + toNum(b));
          else a = isDate(b) ? iso(days(b) + toNum(a)) : toNum(a) + toNum(b);
        } else if (eat('-')) {
          const b = mul();
          if (isDate(a)) a = isDate(b) ? days(a) - days(b) : iso(days(a) - toNum(b));
          else a = toNum(a) - toNum(b);
        } else return a;
      }
    };
    const mul = (): Arg => {
      let a = pow();
      for (;;) {
        if (eat('*')) a = toNum(a) * toNum(pow());
        else if (eat('/')) {
          const d = toNum(pow());
          if (d === 0) throw new CellError('#DIV/0!');
          a = toNum(a) / d;
        } else return a;
      }
    };
    // As in Excel, the sign goes first and powers run from left to right: -2^2 is 4 and 2^3^2 is 64.
    const pow = (): Arg => {
      let a = sign();
      while (eat('^')) a = toNum(a) ** toNum(sign());
      return a;
    };
    const sign = (): Arg => {
      if (eat('-')) return -toNum(sign());
      if (eat('+')) return sign();
      let a = atom();
      while (eat('%')) a = toNum(a) / 100;
      return a;
    };
    /** Skip one argument without evaluating it (for IF and IFERROR). */
    const skip = () => {
      for (let depth = 0; i < tk.length; i++) {
        if (is('(')) depth++;
        else if (is(')')) {
          if (!depth) return;
          depth--;
        } else if (is(',') && !depth) return;
      }
    };
    const atom = (): Arg => {
      const k = tk[i++];
      if (!k) throw new CellError('#ERROR!');
      if (k.t === 'num') return Number(k.v);
      if (k.t === 'str') return k.v;
      if (k.t === 'ref') return read(k.v, on(k));
      if (k.t === 'range') {
        const from = on(k);
        const whole = !/\d/.test(k.v); // B:B
        const [a, b] = k.v.split(':').map((x) => parseId(whole ? `${x}1` : x));
        // Nothing is filled in below the last used row.
        const bottom = Math.max(a[1], b[1], whole ? sizeOf(from)[1] - 1 : 0);
        const last = Math.max(Math.min(a[1], b[1]), Math.min(bottom, sizeOf(from)[1] - 1));
        const out: (Value | null)[][] = [];
        for (let r = Math.min(a[1], b[1]); r <= last; r++) {
          const row: (Value | null)[] = [];
          for (let c = Math.min(a[0], b[0]); c <= Math.max(a[0], b[0]); c++)
            row.push(read(cellId(c, r), from));
          out.push(row);
        }
        below.set(out, bottom - last);
        return out;
      }
      if (k.t === 'op' && k.v === '(') {
        const v = cmp();
        need(')');
        return v;
      }
      if (k.t !== 'name') throw new CellError('#ERROR!');
      if (k.v === 'TRUE' || k.v === 'FALSE') {
        if (eat('(')) need(')');
        return k.v === 'TRUE';
      }
      need('(');
      if (k.v === 'IF') {
        const yes = truthy(cmp());
        need(',');
        let v: Arg = false;
        if (yes) v = cmp();
        else skip();
        if (eat(',')) {
          if (yes) skip();
          else v = cmp();
        }
        need(')');
        return v;
      }
      if (k.v === 'IFS') {
        let v: Arg | undefined;
        do {
          if (v !== undefined) skip();
          else {
            const yes = truthy(cmp());
            need(',');
            if (yes) v = cmp();
            else skip();
          }
        } while (eat(','));
        need(')');
        if (v === undefined) throw new CellError('#N/A');
        return v;
      }
      if (k.v === 'IFERROR' || k.v === 'IFNA') {
        const at = i;
        let v: Arg;
        try {
          v = cmp();
          need(',');
          skip();
        } catch (e) {
          if (k.v === 'IFNA' && !(e instanceof CellError && e.message === '#N/A')) throw e;
          i = at;
          skip();
          need(',');
          v = cmp();
        }
        need(')');
        return v;
      }
      if (k.v === 'ISERROR' || k.v === 'ISERR' || k.v === 'ISNA') {
        const at = i;
        let code = '';
        try {
          cmp();
        } catch (e) {
          code = e instanceof CellError ? e.message : '#ERROR!';
          i = at;
          skip();
        }
        need(')');
        return k.v === 'ISERROR' ? !!code : k.v === 'ISNA' ? code === '#N/A' : !!code && code !== '#N/A';
      }
      if (k.v === 'SWITCH') {
        const key = cmp();
        let v: Arg | undefined;
        while (eat(',')) {
          if (v !== undefined) {
            skip();
            continue;
          }
          const w = cmp();
          // The last one without a pair is for everything else.
          if (!eat(',')) v = w;
          else if (compare(key as Value, '=', w as Value)) v = cmp();
          else skip();
        }
        need(')');
        if (v === undefined) throw new CellError('#N/A');
        return v;
      }
      if (k.v === 'ROW' || k.v === 'COLUMN') {
        const of = tk[i]?.t === 'ref' || tk[i]?.t === 'range' ? tk[i++].v.split(':')[0] : id;
        need(')');
        return parseId(/\d/.test(of) ? of : `${of}1`)[k.v === 'ROW' ? 1 : 0] + 1;
      }
      const known = SAME[k.v] ?? k.v;
      if (!Object.hasOwn(FUNCS, known)) throw new CellError('#NAME?');
      const args: Arg[] = [];
      if (!is(')'))
        do args.push(cmp());
        while (eat(','));
      need(')');
      return FUNCS[known](args);
    };
    let v = cmp();
    if (i < tk.length) throw new CellError('#ERROR!');
    if (Array.isArray(v)) v = v[0][0];
    return v ?? 0;
  };
  return (id) => get(id);
}

export function display(r: Result, format: Format = 'auto', currency = 'EUR'): string {
  if (r.error) return r.error;
  const v = r.value;
  if (v === null) return '';
  if (typeof v !== 'number') return toStr(v);
  if (format === 'percent')
    return v.toLocaleString(undefined, { style: 'percent', maximumFractionDigits: 2 });
  if (format === 'currency') return v.toLocaleString(undefined, { style: 'currency', currency });
  if (format === 'number')
    return v.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return Math.abs(v) >= 1e15 || (v !== 0 && Math.abs(v) < 1e-6)
    ? v.toExponential(4)
    : `${parseFloat(v.toFixed(8))}`;
}

/** Moves relative references when a formula is copied elsewhere; `$` pins a row or column. */
export function shiftFormula(raw: string, dc: number, dr: number): string {
  if (raw[0] !== '=') return raw;
  return raw
    .split(/("(?:[^"]|"")*"|'(?:[^']|'')+'!)/)
    .map((part, i) =>
      i % 2
        ? part
        : part.replace(
            /(\$?)\b([A-Z]{1,3})(\$?)(\d+)\b(?![(!])/gi,
            (_, pc: string, c: string, pr: string, r: string) => {
              const [x, y] = parseId(c + r);
              const nx = pc ? x : x + dc;
              const ny = pr ? y : y + dr;
              return nx < 0 || ny < 0 ? '#REF!' : pc + colName(nx) + pr + (ny + 1);
            },
          ),
    )
    .join('');
}

/**
 * Follows rows or columns that are added (n above 0) or removed (below 0) at `at`.
 * `here` tells whether the formula is on the changed sheet, whose name is `sheet`.
 */
export function moveRefs(
  raw: string,
  axis: 'row' | 'col',
  at: number,
  n: number,
  sheet: string,
  here: boolean,
): string {
  if (raw[0] !== '=') return raw;
  const re = new RegExp(
    String.raw`"(?:[^"]|"")*"|(?:${SHEET})?(?<![\p{L}\d_.$])(\$?)([A-Z]{1,3})(\$?)(\d+)(?::(\$?)([A-Z]{1,3})(\$?)(\d+))?(?![\p{L}\d_(!.])`,
    'giu',
  );
  const move = (x: number) => (x < at ? x : n > 0 ? x + n : x >= at - n ? x + n : -1);
  return raw.replace(re, (m: string, ...g: (string | undefined)[]) => {
    const [q, p, c1, col1, r1, row1, c2, col2, r2, row2] = g;
    if (!col1) return m;
    const name = q?.replace(/''/g, "'") ?? p;
    if (name ? name.toLowerCase() !== sheet.toLowerCase() : !here) return m;
    const prefix = m.slice(0, m.indexOf('!') + 1);
    const a = parseId(col1 + row1);
    const b = col2 ? parseId(col2 + row2) : a;
    const k = axis === 'col' ? 0 : 1;
    let [x, y] = [move(a[k]), move(b[k])];
    if (col2) {
      // A range that loses one end keeps the rest.
      if (x < 0 && y < 0) return `${prefix}#REF!`;
      if (x < 0) x = at;
      if (y < 0) y = at - 1;
    } else if (x < 0) return `${prefix}#REF!`;
    [a[k], b[k]] = [x, col2 ? y : x];
    const one = (d: string | undefined, e: string | undefined, v: [number, number]) =>
      `${d}${colName(v[0])}${e}${v[1] + 1}`;
    return prefix + one(c1, r1, a) + (col2 ? `:${one(c2, r2, b)}` : '');
  });
}
/** Follows a sheet that gets another name. */
export const renameRefs = (raw: string, from: string, to: string) =>
  raw[0] !== '='
    ? raw
    : raw.replace(
        new RegExp(String.raw`"(?:[^"]|"")*"|(?<![\p{L}\d_.])${SHEET}`, 'giu'),
        (m: string, q?: string, p?: string) =>
          (q?.replace(/''/g, "'") ?? p)?.toLowerCase() === from.toLowerCase() ? `${quoteSheet(to)}!` : m,
      );

export function parseCsv(text: string, sep?: string): string[][] {
  const first = text.slice(0, text.indexOf('\n') + 1 || undefined);
  const s = sep ?? [',', ';', '\t'].sort((a, b) => first.split(b).length - first.split(a).length)[0];
  const rows: string[][] = [[]];
  let cur = '';
  let quoted = false;
  const t = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (quoted) {
      if (c === '"' && t[i + 1] === '"') ((cur += '"'), i++);
      else if (c === '"') quoted = false;
      else cur += c;
    } else if (c === '"' && !cur) quoted = true;
    else if (c === s) (rows.at(-1)!.push(cur), (cur = ''));
    else if (c === '\n') (rows.at(-1)!.push(cur), (cur = ''), rows.push([]));
    else cur += c;
  }
  rows.at(-1)!.push(cur);
  if (rows.at(-1)!.length === 1 && rows.at(-1)![0] === '') rows.pop();
  return rows;
}
export const toCsv = (rows: string[][], sep = ',') =>
  rows
    .map((r) =>
      r.map((c) => (c.includes(sep) || /["\n\r]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c)).join(sep),
    )
    .join('\r\n');
