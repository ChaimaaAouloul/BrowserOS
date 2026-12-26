/** A small chess engine: 0x88 board, alpha-beta search, quiescence. Rank 8 is row 0, as in FEN. */
const LETTERS = '.pnbrqk';
const VALUE = [0, 100, 320, 330, 500, 900, 0];
const KNIGHT = [-33, -31, -18, -14, 14, 18, 31, 33];
const DIAG = [-17, -15, 15, 17];
const LINE = [-16, -1, 1, 16];
const ALL = [...DIAG, ...LINE];
const [EP, CASTLE, DOUBLE] = [1, 2, 4];
/** from | to << 7 | promotion << 14 | flag << 17 */
type Move = number;
export interface Pos {
  b: Int8Array;
  side: number;
  castle: number;
  ep: number;
  k: [number, number];
}
export function parseFen(fen: string): Pos {
  const [rows, side, castle, ep] = fen.split(' ');
  const p: Pos = { b: new Int8Array(128), side: side === 'w' ? 1 : -1, castle: 0, ep: -1, k: [0, 0] };
  rows.split('/').forEach((row, r) => {
    let f = 0;
    for (const c of row) {
      if (c >= '1' && c <= '8') f += +c;
      else {
        const t = LETTERS.indexOf(c.toLowerCase());
        const s = c === c.toLowerCase() ? -1 : 1;
        p.b[r * 16 + f] = t * s;
        if (t === 6) p.k[s > 0 ? 0 : 1] = r * 16 + f;
        f++;
      }
    }
  });
  [...'KQkq'].forEach((c, i) => castle.includes(c) && (p.castle |= 1 << i));
  if (ep && ep !== '-') p.ep = (8 - +ep[1]) * 16 + ep.charCodeAt(0) - 97;
  return p;
}
const name = (s: number) => String.fromCharCode(97 + (s & 7)) + (8 - (s >> 4));
const text = (m: Move) =>
  name(m & 127) + name((m >> 7) & 127) + ((m >> 14) & 7 ? LETTERS[(m >> 14) & 7] : '');
function attacked(p: Pos, s: number, by: number): boolean {
  const { b } = p;
  for (const d of [15, 17]) if (!((s + d * by) & 0x88) && b[s + d * by] === by) return true;
  for (const d of KNIGHT) if (!((s + d) & 0x88) && b[s + d] === 2 * by) return true;
  for (let i = 0; i < 8; i++) {
    const d = ALL[i];
    const slider = i < 4 ? 3 : 4;
    for (let t = s + d, n = 0; !(t & 0x88); t += d, n++) {
      const v = b[t] * by;
      if (!b[t]) continue;
      if (v === slider || v === 5 || (v === 6 && n === 0)) return true;
      break;
    }
  }
  return false;
}
function generate(p: Pos, loud: boolean): Move[] {
  const { b, side } = p;
  const out: Move[] = [];
  const pawn = (f: number, t: number, flag = 0) => {
    const row = t >> 4;
    if (row === 0 || row === 7) for (const q of [5, 2, 4, 3]) out.push(f | (t << 7) | (q << 14));
    else out.push(f | (t << 7) | (flag << 17));
  };
  for (let f = 0; f < 120; f++) {
    if (f & 0x88) {
      f += 7;
      continue;
    }
    const t = b[f] * side;
    if (t <= 0) continue;
    if (t === 1) {
      const up = f - 16 * side;
      const last = up >> 4 === 0 || up >> 4 === 7;
      if (!b[up] && (!loud || last)) {
        pawn(f, up);
        const up2 = up - 16 * side;
        if (!loud && f >> 4 === (side > 0 ? 6 : 1) && !b[up2]) out.push(f | (up2 << 7) | (DOUBLE << 17));
      }
      for (const d of [-1, 1]) {
        const c = up + d;
        if (c & 0x88) continue;
        if (b[c] * side < 0) pawn(f, c);
        else if (c === p.ep) pawn(f, c, EP);
      }
    } else if (t === 2 || t === 6) {
      for (const d of t === 2 ? KNIGHT : ALL) {
        const c = f + d;
        if (!(c & 0x88) && (b[c] * side < 0 || (!loud && !b[c]))) out.push(f | (c << 7));
      }
      if (t === 6 && !loud) {
        const bits = side > 0 ? p.castle : p.castle >> 2;
        if (bits && !attacked(p, f, -side)) {
          if (bits & 1 && !b[f + 1] && !b[f + 2] && !attacked(p, f + 1, -side))
            out.push(f | ((f + 2) << 7) | (CASTLE << 17));
          if (bits & 2 && !b[f - 1] && !b[f - 2] && !b[f - 3] && !attacked(p, f - 1, -side))
            out.push(f | ((f - 2) << 7) | (CASTLE << 17));
        }
      }
    } else
      for (const d of t === 3 ? DIAG : t === 4 ? LINE : ALL)
        for (let c = f + d; !(c & 0x88); c += d) {
          if (!b[c]) {
            if (!loud) out.push(f | (c << 7));
          } else {
            if (b[c] * side < 0) out.push(f | (c << 7));
            break;
          }
        }
  }
  return out;
}
const RIGHTS: Record<number, number> = { 0: 8, 4: 12, 7: 4, 112: 2, 116: 3, 119: 1 };
interface Undo {
  took: number;
  castle: number;
  ep: number;
}
/** Plays the move. Returns null, with the position unchanged, if it leaves the king in check. */
function make(p: Pos, m: Move): Undo | null {
  const { b, side } = p;
  const [f, t, promo, flag] = [m & 127, (m >> 7) & 127, (m >> 14) & 7, m >> 17];
  const u = { took: b[t], castle: p.castle, ep: p.ep };
  const piece = b[f];
  b[f] = 0;
  b[t] = promo ? promo * side : piece;
  if (flag === EP) b[t + 16 * side] = 0;
  if (flag === CASTLE) {
    const [from, to] = t > f ? [f + 3, f + 1] : [f - 4, f - 1];
    b[to] = b[from];
    b[from] = 0;
  }
  if (piece * side === 6) p.k[side > 0 ? 0 : 1] = t;
  p.castle &= ~((RIGHTS[f] ?? 0) | (RIGHTS[t] ?? 0));
  p.ep = flag === DOUBLE ? f - 16 * side : -1;
  p.side = -side;
  if (attacked(p, p.k[side > 0 ? 0 : 1], -side)) {
    unmake(p, m, u);
    return null;
  }
  return u;
}
function unmake(p: Pos, m: Move, u: Undo): void {
  const { b } = p;
  const side = -p.side;
  const [f, t, promo, flag] = [m & 127, (m >> 7) & 127, (m >> 14) & 7, m >> 17];
  b[f] = promo ? side : b[t];
  b[t] = u.took;
  if (flag === EP) b[t + 16 * side] = -side;
  if (flag === CASTLE) {
    const [from, to] = t > f ? [f + 3, f + 1] : [f - 4, f - 1];
    b[from] = b[to];
    b[to] = 0;
  }
  if (b[f] * side === 6) p.k[side > 0 ? 0 : 1] = f;
  p.castle = u.castle;
  p.ep = u.ep;
  p.side = side;
}
/** Number of leaf positions, to check the rules against published counts. */
export function perft(p: Pos, depth: number): number {
  if (!depth) return 1;
  let n = 0;
  for (const m of generate(p, false)) {
    const u = make(p, m);
    if (u) ((n += perft(p, depth - 1)), unmake(p, m, u));
  }
  return n;
}
/** Square bonuses for White, [middle game, end game]; Black reads them mirrored. */
const SQUARES = Array.from({ length: 7 }, (_, t) =>
  Array.from({ length: 128 }, (_, s): [number, number] => {
    const [r, f] = [s >> 4, s & 7];
    const away = Math.max(Math.abs(f - 3.5), Math.abs(r - 3.5));
    const adv = 6 - r;
    if (t === 1) {
      const centre = f === 3 || f === 4;
      return [adv * adv * 1.4 + (centre ? adv * 9 - 14 : f > 4 && adv ? -7 : 0), adv * adv * 3.2];
    }
    if (t === 2) return [30 - 18 * away, 20 - 12 * away];
    if (t === 3) return [16 - 7 * away - (r === 7 ? 9 : 0), 10 - 5 * away];
    if (t === 4) return [(r === 1 ? 18 : 0) + (r === 7 && (f === 3 || f === 4) ? 7 : 0), r === 1 ? 12 : 0];
    if (t === 5) return [3 - 2 * away - (r < 6 ? 4 : 0), 14 - 7 * away];
    if (t === 6)
      return [
        r === 7 ? (f === 6 || f === 2 ? 28 : f === 0 || f === 7 ? 16 : f === 1 ? 20 : -6) : -28 * (7 - r),
        34 - 17 * away,
      ];
    return [0, 0];
  }),
);
function evaluate(p: Pos): number {
  let mid = 0;
  let end = 0;
  let phase = 0;
  let bishops = 0;
  for (let s = 0; s < 120; s++) {
    if (s & 0x88) {
      s += 7;
      continue;
    }
    const v = p.b[s];
    if (!v) continue;
    const t = v > 0 ? v : -v;
    const c = v > 0 ? 1 : -1;
    const q = SQUARES[t][c > 0 ? s : s ^ 0x70];
    mid += c * (VALUE[t] + q[0]);
    end += c * (VALUE[t] + q[1]);
    if (t === 3) bishops += c > 0 ? 1 : 16;
    phase += t === 5 ? 4 : t === 4 ? 2 : t === 2 || t === 3 ? 1 : 0;
  }
  const pair = ((bishops & 15) > 1 ? 30 : 0) - (bishops >> 4 > 1 ? 30 : 0);
  const k = Math.min(1, phase / 24);
  return (mid * k + end * (1 - k) + pair) * p.side;
}
const OUT = Symbol('time');
const MATE = 30000;
/** `noise` in centipawns makes weaker levels vary and err. `seen` holds earlier positions of the game. */
export function bestMove(
  fen: string,
  o: { depth: number; ms: number; noise?: number; seen?: string[] },
): string | null {
  const p = parseFen(fen);
  const stop = Date.now() + o.ms;
  let nodes = 0;
  const history = new Int32Array(128 * 128);
  const order = (m: Move, first: Move) => {
    if (m === first) return 1e9;
    const took = Math.abs(p.b[(m >> 7) & 127]);
    return took ? 1e7 + took * 100 - Math.abs(p.b[m & 127]) : (m >> 14) & 7 ? 1e7 : history[m & 16383];
  };
  const sort = (l: Move[], first = 0) => {
    const s = new Map(l.map((m) => [m, order(m, first)]));
    return l.sort((a, b) => s.get(b)! - s.get(a)!);
  };
  const quiet = (a: number, b: number): number => {
    if (!(++nodes & 1023) && Date.now() > stop) throw OUT;
    const v = evaluate(p);
    if (v >= b) return v;
    if (v > a) a = v;
    for (const m of sort(generate(p, true))) {
      if (v + VALUE[Math.abs(p.b[(m >> 7) & 127])] + 900 * +!!((m >> 14) & 7) + 220 < a) continue;
      const u = make(p, m);
      if (!u) continue;
      const s = -quiet(-b, -a);
      unmake(p, m, u);
      if (s >= b) return s;
      if (s > a) a = s;
    }
    return a;
  };
  const search = (depth: number, a: number, b: number, ply: number): number => {
    const check = attacked(p, p.k[p.side > 0 ? 0 : 1], -p.side);
    if (check && ply < 12) depth++;
    if (depth <= 0) return quiet(a, b);
    if (!(++nodes & 1023) && Date.now() > stop) throw OUT;
    let legal = false;
    for (const m of sort(generate(p, false))) {
      const u = make(p, m);
      if (!u) continue;
      const s =
        legal && -search(depth - 1, -a - 1, -a, ply + 1) <= a ? a : -search(depth - 1, -b, -a, ply + 1);
      legal = true;
      unmake(p, m, u);
      if (s > a) {
        a = s;
        if (s >= b) {
          if (!u.took) history[m & 16383] += depth * depth;
          return s;
        }
      }
    }
    return legal ? a : check ? ply - MATE : 0;
  };
  const root = generate(p, false).filter((m) => {
    const u = make(p, m);
    if (u) unmake(p, m, u);
    return u;
  });
  if (!root.length) return null;
  const seen = new Set(o.seen);
  const bias = new Map(root.map((m) => [m, (Math.random() - 0.5) * 2 * (o.noise ?? 6)]));
  let best = root[0];
  // A copy per depth: running out of time in the middle must leave the last full result.
  for (let d = 1; d <= o.depth; d++) {
    const saved = {
      b: p.b.slice(),
      side: p.side,
      castle: p.castle,
      ep: p.ep,
      k: [...p.k] as [number, number],
    };
    let top = -Infinity;
    let pick = best;
    try {
      for (const m of sort([...root], best)) {
        const u = make(p, m)!;
        const again = seen.has(keyOf(p));
        const s = (again ? 0 : -search(d - 1, -Infinity, (bias.get(m)! ?? 0) - top, 1)) + bias.get(m)!;
        unmake(p, m, u);
        if (s > top) ((top = s), (pick = m));
      }
      best = pick;
    } catch (e) {
      if (e !== OUT) throw e;
      // The first move searched is the previous best, so a better one found so far is trustworthy.
      if (top > -Infinity) best = pick;
      Object.assign(p, saved);
      break;
    }
    if (Math.abs(top) > MATE - 200) break;
  }
  return text(best);
}
const keyOf = (p: Pos) => `${p.b.filter((_, i) => !(i & 0x88)).join('')}${p.side}`;
export const positionKey = (fen: string) => keyOf(parseFen(fen));
