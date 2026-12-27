// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { evaluator, type Cells } from '@/lib/sheet';
import {
  chartData,
  chartFrom,
  cleanSheetCharts,
  fullRef,
  parseRef,
  type SheetChart,
} from '@/lib/sheet-chart';
import { readXlsx, writeXlsx, type SheetData } from '@/lib/xlsx';

const cells: Cells = {
  A1: 'Year',
  B1: 'Red',
  C1: 'Blue',
  A2: '2025',
  B2: '3',
  C2: '=B2*2',
  A3: '2026',
  B3: '5',
  C3: '-4',
};
const get = evaluator(cells);
const base = {
  id: 'c0',
  kind: 'columns' as const,
  title: '',
  stacked: false,
  colors: ['#0d6a6e', '#e8973f'],
  x: 300,
  y: 52,
  w: 480,
  h: 280,
};

describe('charts on a sheet', () => {
  it('read the names of cells', () => {
    expect(parseRef("='Bob''s shop'!$A$2:$B$9")).toEqual({ sheet: "Bob's shop", area: [0, 1, 1, 8] });
    expect(parseRef('hello')).toBeNull();
    expect(fullRef('=A2:A5', 'My sheet')).toBe("'My sheet'!$A$2:$A$5");
    expect(fullRef('=B1', 'Data')).toBe('Data!$B$1');
  });
  it('find names, titles and numbers', () => {
    const c = chartFrom([0, 0, 2, 2], get)!;
    expect(c.names).toBe('=A2:A3');
    expect(c.series).toEqual([
      { name: '=B1', values: '=B2:B3' },
      { name: '=C1', values: '=C2:C3' },
    ]);
    expect(chartFrom([1, 1, 1, 2], get)).toEqual({ names: '', series: [{ name: '', values: '=B2:B3' }] });
    expect(chartFrom([0, 0, 2, 0], get)).toBeNull();
    const d = chartData({ ...base, ...c }, () => get);
    expect(d.names).toEqual(['2025', '2026']);
    expect(d.series.map((s) => s.values)).toEqual([
      [3, 5],
      [6, -4],
    ]);
  });
  it('take years over the columns as titles', () => {
    const c = chartFrom(
      [0, 0, 2, 2],
      evaluator({ B1: '2025', C1: '2026', A2: 'Tea', B2: '3', C2: '4', A3: 'Milk', B3: '5', C3: '6' }),
    );
    expect(c).toEqual({
      names: '=A2:A3',
      series: [
        { name: '=B1', values: '=B2:B3' },
        { name: '=C1', values: '=C2:C3' },
      ],
    });
  });
  it('go to Excel and come back', () => {
    const charts: SheetChart[] = [
      { ...base, ...chartFrom([0, 0, 2, 2], get)!, title: 'Boats' },
      {
        ...base,
        id: 'c1',
        kind: 'lines',
        x: 10,
        y: 400,
        names: '',
        series: [{ name: "='Other one'!A1", values: "='Other one'!A2:A3" }],
      },
    ];
    const sheets: SheetData[] = [
      { name: 'Data', cells, styles: {}, widths: { 0: 180 }, charts },
      { name: 'Other one', cells: { A1: 'Green', A2: '1', A3: '2' }, styles: {}, widths: {} },
    ];
    const back = readXlsx(writeXlsx(sheets));
    expect(back.left).toBe(0);
    expect(back.sheets[0].charts).toMatchObject([charts[0], { ...charts[1], colors: ['#0d6a6e'] }]);
    expect(back.sheets[1].charts).toBeUndefined();
  });
  it('refuse broken ones', () => {
    expect(cleanSheetCharts([{ kind: 'columns' }, null, { ...base, series: [{ values: '<b>' }] }])).toEqual(
      [],
    );
    expect(cleanSheetCharts([{ ...base, w: 'x', series: [{ name: '', values: '=A1:A2' }] }])[0].w).toBe(480);
  });
});
