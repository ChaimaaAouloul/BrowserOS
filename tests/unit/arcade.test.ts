import { describe, expect, it } from 'vitest';
import * as blocks from '@/apps/blocks/logic';
import * as garden from '@/apps/garden/logic';
import { createMaze, go, route, STEP } from '@/apps/maze/logic';
import { care, mood, passTime, type Pet } from '@/apps/pet/logic';
import { check, daily } from '@/apps/words/logic';
import { WORDS } from '@/apps/words/words';

describe('falling blocks', () => {
  it('clears lines and scores them', () => {
    const g = blocks.create(() => 0.5);
    g.grid[19] = [1, 1, 1, 0, 0, 0, 0, 1, 1, 1];
    g.cur = { t: 0, r: 0, x: 3, y: 0 };
    expect(blocks.hardDrop(g, () => 0.5)).toEqual([19]);
    expect(g.lines).toBe(1);
    expect(g.grid.flat().some(Boolean)).toBe(false);
    expect(g.score).toBeGreaterThanOrEqual(100);
  });
  it('kicks off walls, holds once per piece and ends when full', () => {
    const g = blocks.create();
    g.cur = { t: 0, r: 1, x: -2, y: 5 };
    expect(blocks.rotate(g, 1)).toBe(true);
    expect(blocks.cells(g.cur).every(([x]) => x >= 0)).toBe(true);
    blocks.hold(g);
    const c = g.cur;
    blocks.hold(g);
    expect(g.cur).toBe(c);
    for (let i = 0; i < 60 && !g.over; i++) blocks.hardDrop(g);
    expect(g.over).toBe(true);
  });
});
describe('maze', () => {
  it('connects every cell and finds the shortest way', () => {
    const m = createMaze(19, 7);
    const seen = new Set([0]);
    const todo = [0];
    for (const i of todo)
      for (const [, , s] of STEP) {
        const j = go(m, i, s);
        if (!seen.has(j)) (seen.add(j), todo.push(j));
        if (j !== i) expect(go(m, j, s < 4 ? s << 2 : s >> 2)).toBe(i);
      }
    expect(seen.size).toBe(361);
    const r = route(m, 0, 360);
    expect([r[0], r.at(-1)]).toEqual([0, 360]);
  });
});
describe('words', () => {
  it('marks repeated letters only as often as they occur', () => {
    expect(check('apple', 'paper')).toEqual(['near', 'near', 'hit', 'miss', 'near']);
    expect(check('eerie', 'these')).toEqual(['near', 'miss', 'miss', 'miss', 'hit']);
  });
  it('has only distinct five-letter words, and a stable word of the day', () => {
    expect(WORDS.every((w) => /^[a-z]{5}$/.test(w))).toBe(true);
    expect(new Set(WORDS).size).toBe(WORDS.length);
    const l = Array.from({ length: 60 }, (_, i) =>
      daily(new Date(Date.UTC(2027, 0, 1 + i)).toISOString().slice(0, 10), WORDS.length),
    );
    expect(new Set(l).size).toBe(60);
  });
});
describe('pet', () => {
  const p: Pet = {
    name: 'P',
    kind: 'cat',
    color: '#e8973f',
    born: 0,
    seen: 0,
    food: 80,
    fun: 80,
    clean: 80,
    rest: 80,
    asleep: false,
    love: 0,
  };
  it('gets hungry but survives a month alone, and recovers with care', () => {
    const n = passTime(p, 30 * 864e5);
    expect(n.food).toBe(12);
    expect(mood(n)).not.toBe('content');
    expect(care(n, 'feed').pet.food).toBe(40);
    expect(passTime({ ...p, asleep: true, rest: 20 }, 2 * 36e5)).toMatchObject({ rest: 100, asleep: false });
  });
});
describe('garden', () => {
  it('grows with water, more slowly without, and pays for the harvest', () => {
    let g = garden.plant(garden.start(0), 0, 'daisy');
    expect(g.coins).toBe(10);
    expect(garden.growTo(g, 6e4).plots[0].grown).toBeCloseTo(0.25);
    g = garden.growTo(garden.water(g, 0, 0), 6e4);
    expect(g.plots[0].grown).toBe(1);
    g = garden.pick(g, 0);
    expect(g.coins).toBe(15);
    expect(g.plots[0].kind).toBeNull();
    expect(garden.plant(g, 0, 'lotus')).toBe(g);
  });
});
