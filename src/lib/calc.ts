// i18n: list
import { latinDigits } from '@/os/util';

/** Recursive-descent expression evaluator. No eval, no Function. */
export type Angle = 'deg' | 'rad';
const FUNCS: Record<string, (x: number, a: Angle) => number> = {
  sin: (x, a) => zero(Math.sin(toRad(x, a))),
  cos: (x, a) => zero(Math.cos(toRad(x, a))),
  tan: (x, a) => {
    const r = toRad(x, a);
    if (Math.abs(Math.cos(r)) < 1e-15) throw new Error('tan is undefined here');
    return zero(Math.tan(r));
  },
  asin: (x, a) => fromRad(Math.asin(x), a),
  acos: (x, a) => fromRad(Math.acos(x), a),
  atan: (x, a) => fromRad(Math.atan(x), a),
  sinh: Math.sinh,
  cosh: Math.cosh,
  tanh: Math.tanh,
  sqrt: Math.sqrt,
  cbrt: Math.cbrt,
  abs: Math.abs,
  ln: Math.log,
  log: Math.log10,
  exp: Math.exp,
  floor: Math.floor,
  ceil: Math.ceil,
  round: Math.round,
};
/** sin(180) is 0, not the 0.00000000000000012 that pi in binary leaves. */
const zero = (v: number) => (Math.abs(v) < 1e-15 ? 0 : v);
const toRad = (x: number, a: Angle) => (a === 'deg' ? (x * Math.PI) / 180 : x);
const fromRad = (x: number, a: Angle) => (a === 'deg' ? (x * 180) / Math.PI : x);

export function factorial(n: number): number {
  if (n < 0 || !Number.isInteger(n)) throw new Error('Factorial needs a whole number ≥ 0');
  if (n > 170) throw new Error('Too large');
  let r = 1;
  for (let i = 2; i <= n; i++) r *= i;
  return r;
}

export function calculate(src: string, angle: Angle = 'deg', vars: Record<string, number> = {}): number {
  const s = latinDigits(src)
    .replace(/×/g, '*')
    .replace(/[÷:]/g, '/')
    .replace(/[−–]/g, '-')
    .replace(/π/g, 'pi')
    // The number e as the calculator writes it: "2ℯ+3" is not "2e+3", which is 2000.
    .replace(/ℯ/g, '(e)')
    .replace(/√/g, 'sqrt')
    .replace(/(\d),(\d{3})(?!\d)/g, '$1$2')
    .replace(/\s+/g, '');
  let i = 0;
  const fail = (m = 'Check the expression'): never => {
    throw new Error(m);
  };
  const eat = (c: string) => (s[i] === c ? (i++, true) : false);

  const sum = (): number => {
    let v = product();
    for (;;) {
      const sign = eat('+') ? 1 : eat('-') ? -1 : 0;
      if (!sign) return v;
      // 200 + 10% is 220, as on every pocket calculator: the part is taken of what stands before.
      const part = /^(\d+\.?\d*|\.\d+)%(?=[-+)]|$)/.exec(s.slice(i));
      if (part) {
        i += part[0].length;
        v += (sign * v * parseFloat(part[1])) / 100;
      } else v += sign * product();
    }
  };
  const product = (): number => {
    let v = unary();
    for (;;) {
      if (eat('*')) v *= unary();
      else if (eat('/')) {
        const d = unary();
        if (d === 0) fail('Cannot divide by zero');
        v /= d;
      } else if (s[i] === '.')
        fail(); // 1.5.2
      else if (i < s.length && /[a-z(\d]/i.test(s[i]))
        v *= power(); // Implicit: 2pi, 3(4+1)
      else return v;
    }
  };
  const unary = (): number => (eat('-') ? -unary() : eat('+') ? unary() : power());
  const power = (): number => {
    const b = postfix();
    return eat('^') ? b ** unary() : b;
  };
  const postfix = (): number => {
    let v = atom();
    for (;;) {
      if (eat('!')) v = factorial(v);
      else if (eat('%')) v = /[\d(a-z]/i.test(s[i] ?? '') ? mod(v, unary()) : v / 100;
      else return v;
    }
  };
  const mod = (a: number, b: number) => (b === 0 ? fail('Cannot divide by zero') : a % b);
  const atom = (): number => {
    if (eat('(')) {
      const v = sum();
      if (!eat(')') && i < s.length) fail();
      return v;
    }
    const num = /^(\d+\.?\d*|\.\d+)(e[+-]?\d+)?/i.exec(s.slice(i));
    if (num) {
      i += num[0].length;
      return parseFloat(num[0]);
    }
    const word = /^[a-z]+/i.exec(s.slice(i))?.[0];
    if (!word) return fail();
    // Longest known name first, so "sinx" with x defined still works.
    for (let n = word.length; n > 0; n--) {
      const w = word.slice(0, n);
      const l = w.toLowerCase();
      if (Object.hasOwn(vars, w)) return ((i += n), vars[w]);
      if (l === 'pi') return ((i += n), Math.PI);
      if (l === 'e') return ((i += n), Math.E);
      if (Object.hasOwn(FUNCS, l)) {
        i += n;
        const p = eat('^') ? power() : 1;
        const v = FUNCS[l](s[i] === '(' ? atom() : unary(), angle);
        return p === 1 ? v : v ** p;
      }
    }
    return fail(`“${word}” is not known`);
  };

  if (!s) fail('Enter an expression');
  const v = sum();
  if (i < s.length) fail();
  if (Number.isNaN(v)) fail('No real result');
  // Hide binary rounding: 0.1 + 0.2 → 0.3
  return Number.isFinite(v) ? parseFloat(v.toPrecision(14)) : v;
}
