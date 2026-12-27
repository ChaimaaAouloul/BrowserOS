import type { Item } from './page';

/** Charts made of our own shapes, so that they can be moved, coloured, shown and exported like the rest. */
export type ChartKind = 'columns' | 'bars' | 'lines' | 'pie' | 'ring';
export interface ChartData {
  kind: ChartKind;
  title: string;
  names: string[];
  /** `as` draws one series as something else than the rest. */
  series: { name: string; values: number[]; as?: 'line' | 'area' }[];
  stacked?: boolean;
  colors: string[];
}
type Part = Omit<Item, 'id'>;
/** Round steps for an axis: 1, 2 or 5 with zeros. */
export function axis(min: number, max: number): { low: number; high: number; unit: number } {
  const rough = (max - min || 1) / 4;
  const ten = 10 ** Math.floor(Math.log10(rough));
  const unit = [1, 2, 5, 10].map((k) => k * ten).find((k) => k >= rough * 0.999)!;
  return { low: Math.floor(min / unit) * unit, high: Math.ceil(max / unit) * unit || unit, unit };
}
/** Lines of "Spring; 12; 15". A first line without numbers gives the names of the series. */
export function parseData(text: string): Pick<ChartData, 'names' | 'series'> {
  const rows = text
    .split('\n')
    .filter((l) => l.trim())
    .map((l) => {
      const cells = l.split(/[\t;؛]|,(?!\d)/).map((c) => c.trim());
      // "Spring 12" is clear enough.
      const m = cells.length === 1 && /^(.*\S)\s+(-?[\d.,]+)$/.exec(cells[0]);
      return m ? [m[1], m[2]] : cells;
    });
  const value = (c: string | undefined) => {
    const n = Number((c ?? '').replace(/[\s%]/g, '').replace(',', '.'));
    return Number.isFinite(n) ? n : 0;
  };
  const isHead = rows.length > 1 && rows[0].slice(1).every((c) => c && !/\d/.test(c)) && rows[0].length > 1;
  const head = isHead ? rows[0] : null;
  const body = (head ? rows.slice(1) : rows).slice(0, 60);
  const count = Math.min(8, Math.max(0, ...body.map((r) => r.length - 1)));
  return {
    names: body.map((r) => r[0]),
    series: Array.from({ length: count }, (_, n) => ({
      name: head?.[n + 1] ?? '',
      values: body.map((r) => value(r[n + 1])),
    })),
  };
}

export function chartItems(
  c: ChartData,
  f: { x: number; y: number; w: number; h: number },
  /** Colour of the texts. */
  dark: string,
  font?: string,
): Part[] {
  const items: Part[] = [];
  const { series, names, colors } = c;
  const count = Math.max(0, ...series.map((s) => s.values.length));
  if (!count) return items;
  const size = Math.max(9, Math.min(26, f.h / 20));
  const tone = (n: number) => colors[n % colors.length];
  const label = (text: string | undefined, x: number, y: number, w: number, align: Item['align'], k = 1) =>
    text &&
    items.push({
      kind: 'text',
      x,
      y,
      w: Math.max(8, w),
      h: size * k * 1.12,
      angle: 0,
      color: dark,
      text,
      size: size * k,
      font,
      align,
    });
  const box = (x: number, y: number, w: number, h: number, color: string, path?: string) =>
    items.push({ kind: 'rect', x, y, w, h, angle: 0, color, ...(path ? { path } : {}) });
  let { y, h } = f;
  const { x, w } = f;
  if (c.title) {
    label(c.title, x, y, w, 'center', 1.2);
    y += size * 2;
    h -= size * 2;
  }
  const round = c.kind === 'pie' || c.kind === 'ring';
  const legend = round ? names : series.length > 1 ? series.map((s) => s.name) : [];
  if (legend.some(Boolean)) {
    const each = w / legend.length;
    legend.forEach((t, n) => {
      box(x + n * each, y + h - size * 1.1, size * 0.8, size * 0.8, tone(n));
      label(t, x + n * each + size * 1.2, y + h - size * 1.3, each - size * 1.4, 'left');
    });
    h -= size * 2;
  }
  const spot2 = (a: number, b: number) => `${a.toFixed(1)} ${b.toFixed(1)}`;
  if (round) {
    const values = series[0].values.map((v) => Math.max(0, v));
    const all = values.reduce((a, b) => a + b, 0) || 1;
    const d = Math.min(w, h);
    let from = 0;
    values.forEach((v, n) => {
      const to = from + v / all;
      const steps = Math.max(2, Math.ceil((v / all) * 90));
      const arc = (r: number, back: boolean) =>
        Array.from({ length: steps + 1 }, (_, i) => {
          const a = (from + ((back ? steps - i : i) / steps) * (to - from)) * 2 * Math.PI;
          return spot2(500 + 500 * r * Math.sin(a), 500 - 500 * r * Math.cos(a));
        });
      const points =
        c.kind === 'ring' ? [...arc(1, false), ...arc(0.55, true)] : ['500 500', ...arc(1, false)];
      if (v) box(x + (w - d) / 2, y + (h - d) / 2, d, d, tone(n), `M${points.join('L')}Z`);
      from = to;
    });
    return items;
  }
  const lying = c.kind === 'bars';
  // Numbers above and below zero pile up on their own side.
  const sum = (i: number, sign: number) =>
    series.reduce((a, s) => a + Math.max(0, (s.values[i] ?? 0) * sign), 0) * sign;
  const every = c.stacked
    ? Array.from({ length: count }, (_, i) => [sum(i, 1), sum(i, -1)]).flat()
    : series.flatMap((s) => s.values);
  const { low, high, unit } = axis(Math.min(0, ...every), Math.max(0, ...every));
  const side = lying ? Math.min(w * 0.25, size * 7) : size * 3;
  const [px, py, pw, ph] = [x + side, y + size * 0.6, w - side - size, h - size * 2.2];
  const spot = (v: number) => (v - low) / (high - low);
  for (let v = low; v <= high + unit / 2; v += unit) {
    const t = `${Number(v.toPrecision(6))}`;
    if (lying) {
      box(px + spot(v) * pw, py, 1, ph, '#aab3b7');
      label(t, px + spot(v) * pw - size * 2, py + ph + size * 0.3, size * 4, 'center', 0.9);
    } else {
      box(px, py + ph - spot(v) * ph, pw, 1, '#aab3b7');
      label(t, x, py + ph - spot(v) * ph - size * 0.6, side - size * 0.5, 'right', 0.9);
    }
  }
  const cell = (lying ? ph : pw) / count;
  const skip = Math.ceil((size * 3) / cell);
  names.slice(0, count).forEach((t, i) => {
    if (lying) label(t, x, py + ph - (i + 0.5) * cell - size * 0.55, side - size * 0.6, 'right', 0.9);
    else if (i % skip === 0) label(t, px + i * cell, py + ph + size * 0.3, cell * skip, 'center', 0.9);
  });
  const how = (s: (typeof series)[number]) => s.as ?? (c.kind === 'lines' ? 'line' : 'bar');
  const bars = series.filter((s) => how(s) === 'bar');
  const piled = Array.from({ length: count }, () => [0, 0]);
  series.forEach((s, n) => {
    if (how(s) === 'bar') {
      const thick = (cell * 0.7) / (c.stacked ? 1 : bars.length);
      s.values.forEach((v, i) => {
        const half = v < 0 ? 1 : 0;
        const base = c.stacked ? piled[i][half] : 0;
        piled[i][half] = base + v;
        const [lo, hi] = [spot(Math.min(base, base + v)), spot(Math.max(base, base + v))];
        const at = i * cell + cell * 0.15 + (c.stacked ? 0 : bars.indexOf(s) * thick);
        if (hi === lo) return;
        if (lying) box(px + lo * pw, py + ph - at - thick, (hi - lo) * pw, thick, tone(n));
        else box(px + at, py + ph - hi * ph, thick, (hi - lo) * ph, tone(n));
      });
      return;
    }
    const points = s.values.map((v, i) => [((i + 0.5) / count) * pw, (1 - spot(v)) * ph]);
    const at = ([a, b]: number[]) => spot2((a / pw) * 1000, (b / ph) * 1000);
    if (how(s) === 'area') {
      const zero = (1 - spot(0)) * ph;
      const list = [...points, [points[points.length - 1][0], zero], [points[0][0], zero]];
      return box(px, py, pw, ph, tone(n), `M${list.map(at).join('L')}Z`);
    }
    // One outline around the line: along one side and back on the other, sharp corners cut short.
    const half = Math.max(1.2, size / 10);
    const normals = points.slice(1).map((q, i) => {
      const [dx, dy] = [q[0] - points[i][0], q[1] - points[i][1]];
      const long = Math.hypot(dx, dy) || 1;
      return [-dy / long, dx / long];
    });
    const sides = points.map((q, i) => {
      const [a, b] = [normals[i - 1] ?? normals[i] ?? [0, 1], normals[i] ?? normals[i - 1] ?? [0, 1]];
      const sum = [a[0] + b[0], a[1] + b[1]];
      const long = Math.hypot(...sum) || 1;
      const reach = half / Math.max(0.35, long / 2);
      return [(sum[0] / long) * reach, (sum[1] / long) * reach].map((v, n) => [q[n] - v, q[n] + v]);
    });
    const list = [...sides.map(([a, b]) => [a[0], b[0]]), ...sides.map(([a, b]) => [a[1], b[1]]).reverse()];
    box(px, py, pw, ph, tone(n), `M${list.map(at).join('L')}Z`);
  });
  return items;
}

const KINDS: ChartKind[] = ['columns', 'bars', 'lines', 'pie', 'ring'];
/** Numbers from a file, or null when they are something else. */
export function cleanChart(raw: unknown): ChartData | undefined {
  const c = raw as Partial<ChartData> | undefined;
  if (!c || !KINDS.includes(c.kind!) || !Array.isArray(c.series) || !Array.isArray(c.names)) return;
  const colors = (Array.isArray(c.colors) ? c.colors : []).filter((x) => /^#[0-9a-f]{6}$/i.test(x));
  return {
    kind: c.kind!,
    title: String(c.title ?? ''),
    names: c.names.slice(0, 200).map(String),
    series: c.series.slice(0, 20).map((s) => ({
      name: String(s?.name ?? ''),
      values: (Array.isArray(s?.values) ? s.values : []).slice(0, 200).map((v) => Number(v) || 0),
      ...(s?.as === 'line' || s?.as === 'area' ? { as: s.as } : {}),
    })),
    stacked: !!c.stacked,
    colors: colors.length ? colors : ['#0d6a6e'],
  };
}
/** The numbers as lines to edit, the opposite of parseData. */
export const dataText = (c: Pick<ChartData, 'names' | 'series'>): string =>
  [
    ...(c.series.some((s) => s.name) ? [['', ...c.series.map((s) => s.name || '-')].join('; ')] : []),
    ...Array.from({ length: Math.max(0, ...c.series.map((s) => s.values.length)) }, (_, i) =>
      [c.names[i] ?? '', ...c.series.map((s) => s.values[i] ?? 0)].join('; '),
    ),
  ].join('\n');
