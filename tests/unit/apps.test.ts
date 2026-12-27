import { describe, expect, it } from 'vitest';
import {
  asText,
  cellId,
  evaluator,
  moveRefs,
  parseCsv,
  parseId,
  renameRefs,
  shiftFormula,
  toCsv,
} from '@/lib/sheet';
import { streaks } from '@/apps/habits/logic';
import { listText, parseCards, review } from '@/apps/flashcards/logic';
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
    expect(run({ ...c, D1: '=-2^2' }, 'D1')).toBe(4);
    expect(run({ ...c, D1: '=5-2^2' }, 'D1')).toBe(1);
    expect(run({ ...c, D1: '=2^3^2' }, 'D1')).toBe(64);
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
  it('reads other sheets and whole columns', () => {
    const others = { Costs: { B1: '4', B2: '6' }, 'My sheet': { A1: '=Costs!B1*2' } };
    const get = (f: string) => {
      const r = evaluator({ A1: '1', X1: f }, others)('X1');
      return r.error ?? r.value;
    };
    expect(get('=Costs!B1+A1')).toBe(5);
    expect(get("='My sheet'!A1")).toBe(8);
    expect(get('=SUM(costs!B:B)')).toBe(10);
    expect(get('=SUM(Costs!B1:B500)')).toBe(10);
    expect(get('=Nope!A1')).toBe('#REF!');
  });
  it('knows dates', () => {
    const c = { A1: '2026-01-31', A2: '2026-03-01' };
    const f = (x: string) => run({ ...c, B1: x }, 'B1');
    expect(f('=A2-A1')).toBe(29);
    expect(f('=A1+1')).toBe('2026-02-01');
    expect(f('=EDATE(A1,1)')).toBe('2026-02-28');
    expect(f('=EOMONTH(A1,1)')).toBe('2026-02-28');
    expect(f('=DATEDIF(A1,A2,"M")')).toBe(1);
    expect(f('=YEAR(A1)*100+MONTH(A2)')).toBe(202603);
    expect(f('=WEEKDAY("2026-12-27")')).toBe(1);
    expect(f('=DATE(2026,2,30)')).toBe('2026-03-02');
    expect(f('=A1<A2')).toBe(true);
  });
  it('looks things up and counts with conditions', () => {
    const c = { A1: 'Tea', A2: 'Milk', A3: 'Tea', B1: '2', B2: '3', B3: '5', C1: '1', C2: '1', C3: '2' };
    const f = (x: string) => run({ ...c, D1: x }, 'D1');
    expect(f('=INDEX(B1:B3,MATCH("Milk",A1:A3,0))')).toBe(3);
    expect(f('=XLOOKUP("Mi*",A1:A3,B1:B3)')).toBe(3);
    expect(f('=XLOOKUP("Jam",A1:A3,B1:B3,"none")')).toBe('none');
    expect(f('=SUMIFS(B1:B3,A1:A3,"Tea",C1:C3,">1")')).toBe(5);
    expect(f('=COUNTIFS(A1:A3,"Tea",B1:B3,"<3")')).toBe(1);
    expect(f('=AVERAGEIF(A1:A3,"Tea",B1:B3)')).toBe(3.5);
    expect(f('=IFS(B1>5,"a",B2=3,"b",TRUE,"c")')).toBe('b');
    expect(f('=_xlfn.TEXTJOIN("-",TRUE,A1:A3)')).toBe('Tea-Milk-Tea');
    expect(f('=ROUNDUP(2.1,0)+ROUNDDOWN(-2.9,0)')).toBe(1);
    expect(f('=ROUND(PMT(0.01,12,1000),2)')).toBe(-88.85);
    expect(f('=LARGE(B1:B3,2)')).toBe(3);
    expect(f('=PROPER("l\'été à paris")')).toBe("L'Été À Paris");
  });
  it('keeps codes and phone numbers as they were typed', () => {
    expect(run({ A1: '0612345678' }, 'A1')).toBe('0612345678');
    expect(run({ A1: '0.5' }, 'A1')).toBe(0.5);
    expect(run({ A1: "'=1+1" }, 'A1')).toBe('=1+1');
    for (const s of ['12', '=x', "'a", 'plain', 'true', '007']) expect(run({ A1: asText(s) }, 'A1')).toBe(s);
  });
  it('follows added and removed rows and columns', () => {
    const f = (x: string, axis: 'row' | 'col', at: number, n: number, here = true) =>
      moveRefs(x, axis, at, n, 'Costs', here);
    expect(f('=A1+$A$5&"A5"', 'row', 2, 1)).toBe('=A1+$A$6&"A5"');
    expect(f('=SUM(A1:A5)', 'row', 4, -1)).toBe('=SUM(A1:A4)');
    expect(f('=SUM(A1:A5)', 'row', 0, -1)).toBe('=SUM(A1:A4)');
    expect(f('=A3*2', 'row', 2, -1)).toBe('=#REF!*2');
    expect(f('=B1+C1', 'col', 1, 2)).toBe('=D1+E1');
    expect(f('=A5+Costs!A5', 'row', 0, 1, false)).toBe('=A5+Costs!A6');
    expect(f('=LOG10(A5)', 'row', 0, 1)).toBe('=LOG10(A6)');
    expect(renameRefs('=Costs!A1&"Costs!"', 'costs', 'Q1 costs')).toBe('=\'Q1 costs\'!A1&"Costs!"');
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
    const cards = [{ id: '1', front: 'a - b\nc', back: 'd; e', due: '', gap: 0, ease: 2.5 }];
    expect(parseCards(listText(cards))).toEqual([['a - b c', 'd; e']]);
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
