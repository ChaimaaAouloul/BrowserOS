import { dayKey } from '@/os/util';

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

type Token = { t: 'num' | 'str' | 'ref' | 'range' | 'name' | 'op'; v: string };
export function tokenize(src: string): Token[] {
  const out: Token[] = [];
  const re =
    /\s*(?:(\d+\.?\d*(?:e[+-]?\d+)?|\.\d+)|"((?:[^"]|"")*)"|(\$?[A-Z]{1,2}\$?\d+:\$?[A-Z]{1,2}\$?\d+)|(\$?[A-Z]{1,2}\$?\d+)(?![A-Z0-9(])|([A-Z][A-Z0-9.]*)|(<=|>=|<>|[-+*/^&=<>(),;%]))/giy;
  while (re.lastIndex < src.length) {
    if (!src.slice(re.lastIndex).trim()) break;
    const m = re.exec(src);
    if (!m) throw new CellError('#ERROR!');
    const [, num, str, range, ref, name, op] = m;
    if (num !== undefined) out.push({ t: 'num', v: num });
    else if (str !== undefined) out.push({ t: 'str', v: str.replace(/""/g, '"') });
    else if (range) out.push({ t: 'range', v: range.toUpperCase().replace(/\$/g, '') });
    else if (ref) out.push({ t: 'ref', v: ref.toUpperCase().replace(/\$/g, '') });
    else if (name) out.push({ t: 'name', v: name.toUpperCase() });
    else out.push({ t: 'op', v: op === ';' ? ',' : op });
  }
  return out;
}

type Arg = Value | null | (Value | null)[][];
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
function criterion(c: Arg): (v: Value | null) => boolean {
  const m = /^(<=|>=|<>|=|<|>)?(.*)$/s.exec(toStr(c))!;
  const n = m[2].trim() === '' ? NaN : Number(m[2]);
  return (v) => {
    if (v === null) return m[1] === '<>' && m[2] !== '';
    if (Number.isNaN(n)) {
      const same = toStr(v).toLowerCase() === m[2].toLowerCase();
      return m[1] === '<>' ? !same : same;
    }
    if (typeof v !== 'number') return m[1] === '<>';
    return compare(v, m[1] ?? '=', n);
  };
}
function compare(a: Value | null, op: string, b: Value | null): boolean {
  let [x, y] = [a ?? (typeof b === 'string' ? '' : 0), b ?? (typeof a === 'string' ? '' : 0)];
  if (typeof x === 'string' && typeof y === 'string') [x, y] = [x.toLowerCase(), y.toLowerCase()];
  else if (typeof x !== typeof y) return op === '<>';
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
const FUNCS: Record<string, (a: Arg[]) => Value> = {
  SUM: (a) => nums(a).reduce((x, y) => x + y, 0),
  AVERAGE: (a) => avg(nums(a)),
  MIN: (a) => (nums(a).length ? Math.min(...nums(a)) : 0),
  MAX: (a) => (nums(a).length ? Math.max(...nums(a)) : 0),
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
  COUNTIF: ([r, c]) => flat([r]).filter(criterion(c)).length,
  SUMIF: ([r, c, s = r]) => {
    const test = criterion(c);
    const sums = flat([s]);
    return flat([r]).reduce<number>((t, v, i) => {
      const x = sums[i];
      return test(v) && typeof x === 'number' ? t + x : t;
    }, 0);
  },
  VLOOKUP: ([key, table, col]) => {
    if (!Array.isArray(table)) throw new CellError('#VALUE!');
    const row = table.find((r) => compare(r[0], '=', key as Value));
    if (!row) throw new CellError('#N/A');
    if (!(toNum(col) >= 1 && toNum(col) <= row.length)) throw new CellError('#REF!');
    return row[toNum(col) - 1] ?? 0;
  },
};
export const FUNCTION_NAMES = [...Object.keys(FUNCS), 'IF', 'IFERROR'].sort();

export const literal = (raw: string): Value => {
  const s = raw.trim();
  if (/^(true|false)$/i.test(s)) return s.toLowerCase() === 'true';
  if (/^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(s)) return Number(s);
  if (/^[-+]?(\d+\.?\d*|\.\d+)%$/.test(s)) return parseFloat(s) / 100;
  return raw;
};

export interface Result {
  value: Value | null;
  error?: string;
}
/** Evaluates cells on demand and remembers results. Make a new one after each change. */
export function evaluator(cells: Cells): (id: string) => Result {
  const memo = new Map<string, Result>();
  const busy = new Set<string>();
  const get = (id: string): Result => {
    const known = memo.get(id);
    if (known) return known;
    const raw = cells[id];
    if (raw === undefined || raw === '') return { value: null };
    if (raw[0] !== '=' || raw.length === 1) return { value: literal(raw) };
    if (busy.has(id)) return { value: null, error: '#CYCLE!' };
    busy.add(id);
    let res: Result;
    try {
      const v = run(tokenize(raw.slice(1)));
      if (typeof v === 'number' && !Number.isFinite(v)) throw new CellError('#NUM!');
      res = { value: typeof v === 'number' ? parseFloat(v.toPrecision(14)) : v };
    } catch (e) {
      res = { value: null, error: e instanceof CellError ? e.message : '#ERROR!' };
    }
    busy.delete(id);
    memo.set(id, res);
    return res;
  };
  const read = (id: string): Value | null => {
    const r = get(id);
    if (r.error) throw new CellError(r.error);
    return r.value;
  };
  const run = (tk: Token[]): Value => {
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
        if (eat('+')) a = toNum(a) + toNum(mul());
        else if (eat('-')) a = toNum(a) - toNum(mul());
        else return a;
      }
    };
    const mul = (): Arg => {
      let a = neg();
      for (;;) {
        if (eat('*')) a = toNum(a) * toNum(neg());
        else if (eat('/')) {
          const d = toNum(neg());
          if (d === 0) throw new CellError('#DIV/0!');
          a = toNum(a) / d;
        } else return a;
      }
    };
    const neg = (): Arg => (eat('-') ? -toNum(neg()) : eat('+') ? neg() : pow());
    const pow = (): Arg => {
      let a = atom();
      while (eat('%')) a = toNum(a) / 100;
      return eat('^') ? toNum(a) ** toNum(neg()) : a;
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
      if (k.t === 'ref') return read(k.v);
      if (k.t === 'range') {
        const [a, b] = k.v.split(':').map(parseId);
        const out: (Value | null)[][] = [];
        for (let r = Math.min(a[1], b[1]); r <= Math.max(a[1], b[1]); r++) {
          const row: (Value | null)[] = [];
          for (let c = Math.min(a[0], b[0]); c <= Math.max(a[0], b[0]); c++) row.push(read(cellId(c, r)));
          out.push(row);
        }
        return out;
      }
      if (k.t === 'op' && k.v === '(') {
        const v = cmp();
        need(')');
        return v;
      }
      if (k.t !== 'name') throw new CellError('#ERROR!');
      if (k.v === 'TRUE' || k.v === 'FALSE') return k.v === 'TRUE';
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
      if (k.v === 'IFERROR') {
        const at = i;
        let v: Arg;
        try {
          v = cmp();
          need(',');
          skip();
        } catch {
          i = at;
          skip();
          need(',');
          v = cmp();
        }
        need(')');
        return v;
      }
      if (!Object.hasOwn(FUNCS, k.v)) throw new CellError('#NAME?');
      const args: Arg[] = [];
      if (!is(')'))
        do args.push(cmp());
        while (eat(','));
      need(')');
      return FUNCS[k.v](args);
    };
    let v = cmp();
    if (i < tk.length) throw new CellError('#ERROR!');
    if (Array.isArray(v)) v = v[0][0];
    return v ?? 0;
  };
  return get;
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
    .split(/("(?:[^"]|"")*")/)
    .map((part, i) =>
      i % 2
        ? part
        : part.replace(
            /(\$?)\b([A-Z]{1,2})(\$?)(\d+)\b(?!\()/gi,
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
