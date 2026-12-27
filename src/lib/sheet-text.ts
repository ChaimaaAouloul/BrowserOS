/** The TEXT function of spreadsheets: a number or a date written as a pattern says. */
const DATE = /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2})(?::(\d{2}))?)?$/;
const two = (n: number) => String(n).padStart(2, '0');

/** Quoted words and escaped letters are kept as they are; the rest is given to `f`. */
const outside = (pattern: string, re: RegExp, f: (code: string, at: number, all: string[]) => string) => {
  const parts = pattern.match(new RegExp(`"[^"]*"|\\\\.|${re.source}|[\\s\\S]`, 'gi')) ?? [];
  const whole = new RegExp(`^(?:${re.source})$`, 'i');
  return parts
    .map((p, i) =>
      p[0] === '"'
        ? p.slice(1, -1)
        : p[0] === '\\' && p.length > 1
          ? p[1]
          : whole.test(p)
            ? f(p, i, parts)
            : p,
    )
    .join('');
};
function dateText(m: RegExpExecArray, pattern: string): string {
  const [y, mo, d, h, mi, s] = [m[1], m[2], m[3], m[4] ?? 0, m[5] ?? 0, m[6] ?? 0].map(Number);
  const day = new Date(y, mo - 1, d, 12);
  const name = (o: Intl.DateTimeFormatOptions) => day.toLocaleDateString('en', o);
  const noon = /am\/pm|a\/p/i.test(pattern);
  const hour = noon ? h % 12 || 12 : h;
  const code = /yyyy|yy|m{1,5}|d{1,4}|h{1,2}|s{1,2}|am\/pm|a\/p/;
  return outside(pattern, code, (c, i, all) => {
    const k = c.toLowerCase();
    if (k === 'yyyy') return String(y);
    if (k === 'yy') return two(y % 100);
    if (k === 'dddd') return name({ weekday: 'long' });
    if (k === 'ddd') return name({ weekday: 'short' });
    if (k[0] === 'd') return k === 'dd' ? two(d) : String(d);
    if (k[0] === 'h') return k === 'hh' ? two(hour) : String(hour);
    if (k[0] === 's') return k === 'ss' ? two(s) : String(s);
    if (k === 'am/pm') return h < 12 ? 'AM' : 'PM';
    if (k === 'a/p') return h < 12 ? 'A' : 'P';
    // An m next to hours or seconds is minutes.
    const codes = all.map((x) => (/^(?:y+|m+|d+|h+|s+)$/i.test(x) ? x[0].toLowerCase() : ''));
    const before = codes.slice(0, i).filter(Boolean).pop();
    const after = codes.slice(i + 1).find(Boolean);
    if (k.length < 3 && (before === 'h' || after === 's')) return k === 'mm' ? two(mi) : String(mi);
    if (k === 'mmmmm') return name({ month: 'long' })[0];
    if (k === 'mmmm') return name({ month: 'long' });
    if (k === 'mmm') return name({ month: 'short' });
    return k === 'mm' ? two(mo) : String(mo);
  });
}
function numberText(n: number, pattern: string): string {
  const parts = pattern.split(';');
  let p = parts[0];
  if (n < 0 && parts.length > 1) [p, n] = [parts[1], -n];
  else if (n === 0 && parts.length > 2) p = parts[2];
  const m = /[0#?][0#?,]*(?:\.[0#?]*)?,*|\.[0#?]+,*/.exec(
    p.replace(/"[^"]*"|\\./g, (x) => ' '.repeat(x.length)),
  );
  const plain = (t: string) => outside(t, /_\w/, () => '');
  if (!m) return plain(p);
  const thousands = /,+$/.exec(m[0])?.[0].length ?? 0;
  const [whole, digits = ''] = m[0].replace(/,+$/, '').split('.');
  const percent = p.includes('%');
  const v = (Math.abs(n) * (percent ? 100 : 1)) / 1000 ** thousands;
  const least = digits.replace(/#/g, '').length;
  const [a, b = ''] = parseFloat(v.toPrecision(15))
    .toLocaleString('en-US', {
      useGrouping: whole.includes(','),
      minimumIntegerDigits: Math.max(1, Math.min(21, whole.replace(/[^0]/g, '').length)),
      minimumFractionDigits: least,
      maximumFractionDigits: digits.length,
    })
    .split('.');
  const text = `${a === '0' && !whole.includes('0') ? '' : a}${b || digits ? `.${b}` : ''}`;
  const sign = n < 0 && /[1-9]/.test(text) ? '-' : '';
  return sign + plain(p.slice(0, m.index)) + text + plain(p.slice(m.index + m[0].length));
}
export function formatText(v: string | number | boolean | null, pattern: string): string {
  if (typeof v === 'boolean') return v ? 'TRUE' : 'FALSE';
  const m = typeof v === 'string' ? DATE.exec(v) : null;
  if (m) return dateText(m, pattern);
  if (/^general$/i.test(pattern)) return String(v ?? 0);
  const n = v === null || v === '' ? 0 : Number(v);
  return Number.isNaN(n) ? String(v) : numberText(n, pattern);
}
