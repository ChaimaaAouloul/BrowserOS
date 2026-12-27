import { describe, expect, it } from 'vitest';
import { axis, chartItems, cleanChart, dataText, parseData, type ChartData } from '@/lib/chart';

const box = { x: 0, y: 0, w: 800, h: 400 };
const make = (p: Partial<ChartData>): ChartData => ({
  kind: 'columns',
  title: '',
  names: ['a', 'b'],
  series: [{ name: '', values: [10, 20] }],
  colors: ['#112233', '#445566'],
  ...p,
});
describe('charts', () => {
  it('reads what people type or paste', () => {
    expect(parseData('Spring; 12\nSummer 1,5\n\nWinter\t-3')).toEqual({
      names: ['Spring', 'Summer', 'Winter'],
      series: [{ name: '', values: [12, 1.5, -3] }],
    });
    const two = parseData('Year\tBoats\tCars\n2025\t3\t4\n2026\t5\t6');
    expect(two.series.map((s) => s.name)).toEqual(['Boats', 'Cars']);
    expect(two.names).toEqual(['2025', '2026']);
    expect(parseData(dataText(two))).toEqual(two);
    expect(parseData('').series).toEqual([]);
  });
  it('uses round steps', () => {
    expect(axis(0, 30)).toEqual({ low: 0, high: 30, unit: 10 });
    expect(axis(-4, 30).low).toBe(-10);
    expect(axis(0, 0).high).toBeGreaterThan(0);
  });
  it('draws columns in proportion, inside the frame', () => {
    const bars = chartItems(make({}), box, '#000000').filter((i) => i.color === '#112233');
    expect(bars).toHaveLength(2);
    expect(bars[1].h / bars[0].h).toBeCloseTo(2);
    for (const kind of ['columns', 'bars', 'lines', 'pie', 'ring'] as const)
      for (const i of chartItems(make({ kind }), box, '#000000')) {
        expect(i.x).toBeGreaterThanOrEqual(-1);
        expect(i.y + i.h).toBeLessThanOrEqual(401);
        expect(JSON.stringify(i)).not.toMatch(/NaN|null/);
      }
  });
  it('piles numbers below zero downwards', () => {
    const series = [5, -2, -3].map((v) => ({ name: '', values: [v] }));
    const c = make({ names: [''], series, stacked: true, colors: ['#000001', '#000002', '#000003'] });
    const [a, b, d] = [1, 2, 3].map((n) =>
      chartItems(c, box, '#ffffff').find((i) => i.color === `#00000${n}`)!,
    );
    expect(b.y).toBeCloseTo(a.y + a.h);
    expect(d.y).toBeCloseTo(b.y + b.h);
  });
  it('refuses broken data', () => {
    expect(cleanChart({ kind: 'magic', names: [], series: [] })).toBeUndefined();
    expect(
      cleanChart({ kind: 'pie', names: [1], series: [{ values: ['x', 2] }], colors: ['red'] }),
    ).toMatchObject({
      names: ['1'],
      series: [{ values: [0, 2] }],
      colors: ['#0d6a6e'],
    });
  });
});
