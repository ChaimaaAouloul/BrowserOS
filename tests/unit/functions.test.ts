import { describe, expect, it } from 'vitest';
import { evaluator } from '@/lib/sheet';

describe('functions of spreadsheets (the values are those of LibreOffice)', () => {
  const cells: Record<string, string> = {};
  [4, 8, 8, 1.5, -3, 12].forEach((n, i) => {
    cells[`A${i + 1}`] = String(n);
    cells[`B${i + 1}`] = 'xyxyyx'[i];
  });
  [-1000, 300, 400, 500, 100].forEach((n, i) => (cells[`C${i + 1}`] = String(n)));
  const run = (f: string) => {
    const r = evaluator({ ...cells, E1: f })('E1');
    return r.error ?? (typeof r.value === 'number' ? Number(r.value.toFixed(4)) : r.value);
  };
  it.each([
    ['=TEXT(1234.5,"#,##0.00")', '1,234.50'],
    ['=TEXT(0.256,"0.0%")', '25.6%'],
    ['=TEXT(-5,"0.00;(0.00)")', '(5.00)'],
    ['=TEXT(1234567,"0.0,,""M""")', '1.2M'],
    ['=TEXT(DATE(2026,12,27),"dddd d mmmm yyyy")', 'Sunday 27 December 2026'],
    ['=TEXT("2026-03-05 14:07","hh:mm AM/PM")', '02:07 PM'],
    ['=TRUNC(-2.789,1)', -2.7],
    ['=FLOOR(0.7,0.1)', 0.7],
    ['=CEILING(4.1,0.5)', 4.5],
    ['=COMBIN(49,6)', 13983816],
    ['=PERCENTILE.INC(A1:A6,0.3)', 2.75],
    ['=MAXIFS(A1:A6,B1:B6,"x")', 12],
    ['=MINIFS(A1:A6,B1:B6,"y",A1:A6,">3")', 8],
    ['=RATE(48,-200,8000)', 0.0077],
    ['=IRR(C1:C5)', 0.1231],
    ['=ISERROR(1/0)', true],
    ['=ISNA(MATCH(99,A1:A6,0))', true],
    ['=IFNA(MATCH(99,A1:A6,0),"none")', 'none'],
    ['=IFNA(1/0,"none")', '#DIV/0!'],
    ['=SWITCH(9,1,"a","z")', 'z'],
    ['=SWITCH(3,1,1/0,3,"c")', 'c'],
    ['=ROW()+COLUMN()', 6],
    ['=NETWORKDAYS(DATE(2026,12,1),DATE(2026,12,31))', 23],
    ['=WORKDAY(DATE(2026,12,24),5)', '2026-12-31'],
    ['=ISOWEEKNUM(DATE(2027,1,1))', 53],
  ])('%s', (f, v) => expect(run(f)).toBe(v));
});
