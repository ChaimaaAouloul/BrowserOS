import { describe, expect, it } from 'vitest';
import { cellId, evaluator, parseCsv, parseId, shiftFormula, toCsv } from '@/lib/sheet';
import { streaks } from '@/apps/habits/logic';
import { parseCards, review } from '@/apps/flashcards/logic';
import { layout, type Topic } from '@/apps/mindmap/logic';
import { bounds, hits, resizeTo, type El } from '@/apps/whiteboard/logic';

const run = (cells: Record<string, string>, id: string) => {
  const r = evaluator(cells)(id);
  return r.error ?? r.value;
};
describe('sheets', () => {
  it('names cells', () => {
    expect(cellId(27, 4)).toBe('AB5');
    expect(parseId('AB5')).toEqual([27, 4]);
  });
  it('computes', () => {
    const c = {
      A1: '2',
      A2: '3',
      A3: '=A1+A2*2',
      B1: 'Tea',
      B2: '12.5%',
      C1: '=SUM(A1:A3)',
      C2: '=A1&" "&B1',
    };
    expect(run(c, 'A3')).toBe(8);
    expect(run(c, 'C1')).toBe(13);
    expect(run(c, 'C2')).toBe('2 Tea');
    expect(run({ ...c, D1: '=-2^2' }, 'D1')).toBe(-4);
    expect(run({ ...c, D1: '=0.1+0.2' }, 'D1')).toBe(0.3);
    expect(run({ ...c, D1: '=IF(A1>1,"big",1/0)' }, 'D1')).toBe('big');
    expect(run({ ...c, D1: '=IF(A1>5,(1/0),"no")' }, 'D1')).toBe('no');
    expect(run({ ...c, D1: '=IFERROR(1/0, 7)' }, 'D1')).toBe(7);
    expect(run({ ...c, D1: '=COUNTIF(A1:A3,">2")' }, 'D1')).toBe(2);
    expect(run({ ...c, D1: '=SUMIF(A1:A3,">=3")' }, 'D1')).toBe(11);
    expect(run({ ...c, D1: '=round(2.345;2)' }, 'D1')).toBe(2.35);
    expect(run({ ...c, D1: '=VLOOKUP(3,A1:B2,2)' }, 'D1')).toBe(0.125);
    expect(run({ ...c, D1: '=average(a1:a2)' }, 'D1')).toBe(2.5);
  });
  it('reports errors, not wrong numbers', () => {
    expect(run({ A1: '=A2', A2: '=A1' }, 'A1')).toBe('#CYCLE!');
    expect(run({ A1: '=1/0' }, 'A1')).toBe('#DIV/0!');
    expect(run({ A1: '=A2+1', A2: 'abc' }, 'A1')).toBe('#VALUE!');
    expect(run({ A1: '=constructor(1)' }, 'A1')).toBe('#NAME?');
    expect(run({ A1: '=1+' }, 'A1')).toBe('#ERROR!');
  });
  it('shifts references', () => {
    expect(shiftFormula('=A1+$B$2+B$3&"A1"', 1, 2)).toBe('=B3+$B$2+C$3&"A1"');
    expect(shiftFormula('=A1', -1, 0)).toBe('=#REF!');
    expect(shiftFormula('A1', 1, 1)).toBe('A1');
  });
  it('reads and writes CSV', () => {
    const rows = [
      ['a', 'b,c'],
      ['say "hi"', 'x\ny'],
    ];
    expect(parseCsv(toCsv(rows))).toEqual(rows);
    expect(parseCsv('a;b\n1;2\n')).toEqual([
      ['a', 'b'],
      ['1', '2'],
    ]);
  });
});
describe('habits', () => {
  const all = [0, 1, 2, 3, 4, 5, 6];
  it('counts streaks', () => {
    const done = {
      '2026-03-01': 1,
      '2026-03-02': 1,
      '2026-03-04': 1,
      '2026-03-05': 1,
      '2026-03-06': 1,
    } as const;
    expect(streaks({ days: all, done }, '2026-03-07')).toEqual({ current: 3, best: 3 });
    expect(streaks({ days: all, done }, '2026-03-08')).toEqual({ current: 0, best: 3 });
    // Tuesday 3 March is not planned, so the run is not broken.
    expect(streaks({ days: [0, 1, 3, 4, 5, 6], done }, '2026-03-06')).toEqual({ current: 5, best: 5 });
  });
});
describe('flashcards', () => {
  it('spaces reviews', () => {
    const c = { id: 'x', front: 'a', back: 'b', due: '', gap: 0, ease: 2.5 };
    const day = new Date(2026, 0, 1);
    const one = review(c, 'good', day);
    expect(one).toMatchObject({ gap: 1, due: '2026-01-02' });
    expect(review(review(one, 'good', day), 'good', day).gap).toBe(8);
    expect(review({ ...c, gap: 20 }, 'again', day)).toMatchObject({ gap: 0, due: '2026-01-01' });
  });
  it('parses lists', () => {
    expect(parseCards('cat; chat\nice cream - glace\nnothing')).toEqual([
      ['cat', 'chat'],
      ['ice cream', 'glace'],
    ]);
  });
});
describe('mind map', () => {
  it('never overlaps topics', () => {
    let n = 0;
    const make = (d: number): Topic => ({
      id: `${n++}`,
      text: 'x',
      kids: d ? [make(d - 1), make(d - 1), make(0)] : [],
    });
    const p = layout(make(4), () => 80);
    for (const a of p)
      for (const b of p)
        if (a !== b) expect(Math.abs(a.x - b.x) >= 80 || Math.abs(a.y - b.y) >= 38).toBe(true);
  });
});
describe('whiteboard', () => {
  const r: El = { id: 'r', kind: 'rect', x: 100, y: 100, w: -40, h: 30, color: '', width: 2 };
  it('handles shapes drawn backwards', () => {
    expect(bounds([r])).toEqual({ x: 60, y: 100, w: 40, h: 30 });
    expect(hits(r, 80, 110, 2)).toBe(true);
    expect(hits(r, 130, 110, 2)).toBe(false);
    expect(resizeTo(r, 10, 10)).toMatchObject({ x: 60, y: 100, w: 50, h: 40 });
  });
});
