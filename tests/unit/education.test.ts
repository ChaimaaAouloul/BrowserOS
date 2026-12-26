import { describe, expect, it } from 'vitest';
import ELEMENTS from '@/data/elements.json';
import { place } from '@/apps/periodic-table';
import { USES } from '@/apps/periodic-table/uses';
import { cell } from '@/apps/life-weeks';
import { LEVELS, makeTask, TOPICS } from '@/apps/math/tasks';
import { niceStep } from '@/apps/math';
import { box, emptyWorld, add, removeBody, SCENES, step } from '@/apps/physics/engine';
import { BANK } from '@/apps/quiz/bank';
import { metres } from '@/apps/scale';
import { THINGS } from '@/apps/scale/things';
import { EVENTS } from '@/apps/timeline/events';
import { mirror } from '@/apps/anatomy/parts';
import { calculate } from '@/lib/calc';

describe('periodic table', () => {
  it('has 118 elements, each with a use and its own place', () => {
    expect(ELEMENTS.map((e) => e.n)).toEqual(Array.from({ length: 118 }, (_, i) => i + 1));
    expect(USES).toHaveLength(118);
    expect(new Set(ELEMENTS.map((e) => place(e.n).join())).size).toBe(118);
  });
  it('puts families in their columns', () => {
    const col = (g: string) => new Set(ELEMENTS.filter((e) => e.group === g).map((e) => place(e.n)[0]));
    expect(col('Noble gas')).toEqual(new Set([18]));
    expect(col('Halogen')).toEqual(new Set([17]));
    expect(col('Alkali metal')).toEqual(new Set([1]));
    expect(place(79)).toEqual([11, 6]);
  });
});
describe('math practice', () => {
  it('gives whole answers that are right', () => {
    for (const l of LEVELS)
      for (const t of TOPICS)
        for (let i = 0; i < 200; i++) {
          const q = makeTask([t], l);
          expect(Number.isInteger(q.answer), `${q.ask} = ${q.answer}`).toBe(true);
          if (['Add', 'Subtract', 'Multiply', 'Divide'].includes(t)) expect(calculate(q.ask)).toBe(q.answer);
          if (t === 'Percent') {
            const [p, n] = q.ask.split('% of ').map(Number);
            expect((p * n) / 100).toBe(q.answer);
          }
          if (t === 'Equations') {
            const [a, b] = q.ask
              .replace(', x', '')
              .split(' = ')
              .map((s) => calculate(s.replace(/(^|[^\d])x/g, '$11x').replace(/(\d)x/g, `$1*(${q.answer})`)));
            expect(a, q.ask).toBe(b);
          }
        }
  });
  it('picks readable grid steps', () => {
    expect([0.07, 0.9, 3, 42].map((x) => Number(niceStep(x).toPrecision(3)))).toEqual([0.05, 1, 2, 50]);
  });
});
describe('physics', () => {
  it('drops a ball onto the floor and keeps it there', () => {
    const w = emptyWorld();
    add(w, 100, 50, 10);
    for (let i = 0; i < 1200; i++) step(w, 200, 300);
    expect(w.p[0].y).toBeCloseTo(290, 0);
  });
  it('keeps every scene inside the walls without NaN', () => {
    for (const s of Object.values(SCENES)) {
      const w = emptyWorld();
      s(w, 800, 500);
      for (let i = 0; i < 600; i++) step(w, 800, 500);
      for (const p of w.p) {
        expect(p.x).toBeGreaterThan(-60);
        expect(p.x).toBeLessThan(860);
        expect(p.y).toBeLessThan(520);
      }
    }
  });
  it('removes a whole body and keeps the other links valid', () => {
    const w = emptyWorld();
    box(w, 100, 100, 40, 'red');
    box(w, 300, 100, 40, 'blue');
    removeBody(w, 2);
    expect(w.p).toHaveLength(9);
    expect(w.shapes).toEqual([{ pts: [0, 2, 8, 6], c: 'blue' }]);
    expect(w.s.every((s) => w.p[s.a] && w.p[s.b])).toBe(true);
  });
});
describe('facts', () => {
  it('quiz questions have four different answers', () => {
    for (const q of Object.values(BANK).flat()) {
      expect(new Set([q.answer, ...q.wrong]).size, q.ask).toBe(4);
      expect(q.note, q.ask).toBeTruthy();
    }
  });
  it('timeline and scale are in order', () => {
    for (let i = 1; i < EVENTS.length; i++) expect(EVENTS[i].year).toBeGreaterThanOrEqual(EVENTS[i - 1].year);
    const sizes = THINGS.map((t) => t.m);
    expect(sizes).toEqual([...sizes].sort((a, b) => a - b));
  });
  it('writes sizes in a fitting unit', () => {
    expect(metres(1.7)).toBe('1.7 m');
    expect(metres(8849)).toBe('8.8 km');
    expect(metres(9.46e15)).toBe('1 light-year');
    expect(metres(8.8e26)).toBe('93 billion light-years');
  });
  it('mirrors bones to the other side', () =>
    expect(mirror('M96 80 C84 76 74 84 60 82 Z')).toBe('M104 80 C116 76 126 84 140 82 Z'));
});
describe('life in weeks', () => {
  it('finds the week of a date', () => {
    expect(cell('1990-05-10', '1990-05-10')).toEqual([0, 0]);
    expect(cell('1990-05-10', '1990-05-17')).toEqual([0, 1]);
    expect(cell('1990-05-10', '2020-05-09')).toEqual([29, 51]);
    expect(cell('1990-05-10', '2020-05-10')).toEqual([30, 0]);
  });
});
