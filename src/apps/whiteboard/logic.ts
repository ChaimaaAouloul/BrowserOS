export interface El {
  id: string;
  kind: 'pen' | 'rect' | 'ellipse' | 'arrow' | 'note' | 'text';
  x: number;
  y: number;
  /** Signed size; pen strokes use `pts` instead (x,y pairs relative to the origin). */
  w?: number;
  h?: number;
  pts?: number[];
  text?: string;
  color: string;
  width: number;
}
export function bounds(els: El[]): { x: number; y: number; w: number; h: number } {
  let [a, b, c, d] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const e of els) {
    const p = e.pts ?? [0, 0, e.w ?? 0, e.h ?? 0];
    for (let i = 0; i < p.length; i += 2) {
      a = Math.min(a, e.x + p[i]);
      c = Math.max(c, e.x + p[i]);
      b = Math.min(b, e.y + p[i + 1]);
      d = Math.max(d, e.y + p[i + 1]);
    }
  }
  return { x: a, y: b, w: Math.max(1, c - a), h: Math.max(1, d - b) };
}
const segment = (px: number, py: number, ax: number, ay: number, bx: number, by: number) => {
  const l = (bx - ax) ** 2 + (by - ay) ** 2;
  const t = l ? Math.max(0, Math.min(1, ((px - ax) * (bx - ax) + (py - ay) * (by - ay)) / l)) : 0;
  return Math.hypot(px - ax - t * (bx - ax), py - ay - t * (by - ay));
};
export function hits(e: El, x: number, y: number, slack: number): boolean {
  const reach = slack + e.width / 2;
  if (e.kind === 'pen') {
    const p = e.pts!;
    if (p.length < 4) return Math.hypot(x - e.x, y - e.y) < reach;
    for (let i = 2; i < p.length; i += 2)
      if (segment(x - e.x, y - e.y, p[i - 2], p[i - 1], p[i], p[i + 1]) < reach) return true;
    return false;
  }
  if (e.kind === 'arrow') return segment(x, y, e.x, e.y, e.x + e.w!, e.y + e.h!) < reach;
  const b = bounds([e]);
  return x > b.x - reach && x < b.x + b.w + reach && y > b.y - reach && y < b.y + b.h + reach;
}
export const moveBy = (e: El, dx: number, dy: number): El => ({ ...e, x: e.x + dx, y: e.y + dy });
export function resizeTo(e: El, dx: number, dy: number): El {
  if (e.kind === 'arrow') return { ...e, w: e.w! + dx, h: e.h! + dy };
  const b = bounds([e]);
  const min = e.kind === 'note' || e.kind === 'text' ? 34 : 8;
  return { ...e, x: b.x, y: b.y, w: Math.max(min, b.w + dx), h: Math.max(min, b.h + dy) };
}
/** Smooth path through the points. */
export function pathOf(e: El): string {
  const p = e.pts!;
  const [x, y] = [e.x, e.y];
  let d = `M${x + p[0]},${y + p[1]}`;
  if (p.length < 6) return `${d} L${x + p.at(-2)! + 0.01},${y + p.at(-1)!}`;
  for (let i = 2; i < p.length - 2; i += 2)
    d += ` Q${x + p[i]},${y + p[i + 1]} ${x + (p[i] + p[i + 2]) / 2},${y + (p[i + 1] + p[i + 3]) / 2}`;
  return `${d} L${x + p.at(-2)!},${y + p.at(-1)!}`;
}
