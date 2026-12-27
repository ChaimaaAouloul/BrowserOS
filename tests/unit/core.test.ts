import { putBack } from '@/os/undo';
import { describe, expect, it } from 'vitest';
import { calculate } from '@/lib/calc';
import { occursOn } from '@/lib/calendar';
import { fromIcs, toIcs } from '@/lib/ics';
import { renderMarkdown } from '@/lib/markdown';
import { POMO_START, pomoFinish, pomoLeft, pomoToggle } from '@/lib/pomodoro';
import { exportLook, lookFromHash, lookToHash, parseLook, sanitizeSettings, DEFAULTS } from '@/os/settings';
import { contrast, THEMES, themeVars, ACCENTS, readableOn } from '@/os/themes';
import { ICONS } from '@/os/icons';
import { APPS } from '@/apps';
import { fit, snapRect, zoneAt } from '@/os/wm';
import { formatBytes, rng } from '@/os/util';
import { addTile, canMove, slide, type G } from '@/apps/g2048/logic';
import { createSnake, stepSnake, turn } from '@/apps/snake/logic';
import { floodFill } from '@/apps/paint/fill';

describe('calculator', () => {
  it.each([
    ['1+2*3', 7],
    ['(1+2)*3', 9],
    ['-2^2', -4],
    ['2^3^2', 512],
    ['2^-1', 0.5],
    ['0.1+0.2', 0.3],
    ['50%', 0.5],
    ['10%3', 1],
    ['5!', 120],
    ['sin(30)', 0.5],
    ['sqrt(16)+1', 5],
    ['2pi', 2 * Math.PI],
    ['3(4+1)', 15],
    ['8÷2×4', 16],
    ['log(1000)', 3],
    ['1,000+1', 1001],
    ['7−10', -3],
    ['1e−10+1', 1.0000000001],
    ['2ℯ+3', 2 * Math.E + 3],
    ['200+10%', 220],
    ['200−10%−5', 175],
    ['200+10%×2', 200.2],
    ['50×10%', 5],
    ['5+10%3', 6],
    ['sin(180)', 0],
    ['cos(90)+2', 2],
  ])('%s', (e, v) => expect(calculate(e)).toBeCloseTo(v, 10));
  it.each(['1/0', '1.5.2', '2+', 'foo', '', '(-5)!', 'sqrt(-1)', 'constructor'])('rejects %s', (e) =>
    expect(() => calculate(e)).toThrow(),
  );
});

describe('calendar', () => {
  it('handles month ends and leap days', () => {
    const e = { date: '2028-02-29', repeat: 'yearly' as const };
    expect(occursOn(e, '2029-02-28')).toBe(true);
    expect(occursOn(e, '2032-02-28')).toBe(false);
    expect(occursOn(e, '2032-02-29')).toBe(true);
    expect(occursOn({ date: '2026-01-31', repeat: 'monthly' }, '2026-04-30')).toBe(true);
    expect(occursOn({ date: '2026-01-31', repeat: 'daily' }, '2026-01-30')).toBe(false);
  });
  it('round-trips through .ics', () => {
    const e = {
      id: '1',
      title: 'Tea, cake; and\\more',
      date: '2026-12-26',
      start: '10:00',
      end: '11:30',
      color: '#0d6a6e',
      note: 'a\nb',
      repeat: 'weekly' as const,
      remind: null,
    };
    expect(fromIcs(toIcs([e]))[0]).toMatchObject({
      title: e.title,
      date: e.date,
      start: e.start,
      end: e.end,
      note: e.note,
      repeat: 'weekly',
    });
    expect(() => fromIcs('nope')).toThrow();
  });
});

describe('looks', () => {
  it('never exports files or names, and survives a link', () => {
    const json = exportLook('Mine', {
      ...DEFAULTS,
      userName: 'Secret',
      wallpaper: { kind: 'file', fileId: 'abc' },
    });
    expect(json).not.toContain('Secret');
    expect(json).not.toContain('abc');
    expect(lookFromHash(lookToHash(json))?.look.theme).toBe('daylight');
  });
  it('drops malicious or unknown values', () => {
    expect(
      sanitizeSettings({ theme: 'evil', accent: 'red;}', barSize: 9999, pinned: ['<img>'], extra: 1 }),
    ).toEqual({ barSize: 72 });
    expect(() => parseLook('{}')).toThrow();
    expect(lookFromHash('#look=%%%')).toBeNull();
  });
});

describe('themes', () => {
  it.each(THEMES.map((t) => [t.name, t] as const))('%s has readable text', (_, t) => {
    const [surface, sunken, raised, fg, muted, , accent, onAccent] = t.colors;
    for (const bg of [surface, sunken, raised]) expect(contrast(fg, bg)).toBeGreaterThanOrEqual(4.5);
    for (const bg of [surface, sunken]) expect(contrast(muted, bg)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(accent, onAccent)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(t.panelFg ?? fg, t.panel ?? surface)).toBeGreaterThanOrEqual(4.5);
    expect(themeVars(t, null)['--accent']).toBe(accent);
  });
  it('accents keep readable labels', () =>
    ACCENTS.forEach((a) => expect(contrast(a, readableOn(a))).toBeGreaterThanOrEqual(4.5)));
});

describe('registry', () => {
  it('has unique ids and an icon for every app', () => {
    expect(new Set(APPS.map((a) => a.id)).size).toBe(APPS.length);
    for (const a of APPS) expect(ICONS[a.id], a.id).toBeDefined();
  });
});

describe('windows', () => {
  const area = { x: 0, y: 30, w: 1000, h: 700 };
  it('snaps to halves and quarters', () => {
    expect(snapRect('left', area)).toEqual({ x: 0, y: 30, w: 500, h: 700 });
    expect(snapRect('br', area)).toEqual({ x: 500, y: 380, w: 500, h: 350 });
    expect(zoneAt(2, 400, 1000, 760)).toBe('left');
    expect(zoneAt(500, 2, 1000, 760)).toBe('max');
    expect(zoneAt(500, 400, 1000, 760)).toBeNull();
  });
  it('keeps title bars reachable', () => {
    const r = fit({ x: 5000, y: -400, w: 600, h: 400 }, area);
    expect(r.x).toBeLessThan(1000);
    expect(r.y).toBe(30);
  });
});

describe('games', () => {
  it('2048 merges each pair once', () => {
    const g: G = {
      score: 0,
      won: false,
      next: 9,
      tiles: [2, 2, 2, 2].map((v, x) => ({ id: x, v, x, y: 0 })),
    };
    const s = slide(g, 'left');
    expect(s.tiles.map((t) => [t.v, t.x])).toEqual([
      [4, 0],
      [4, 1],
    ]);
    expect(s.score).toBe(8);
    const r = slide({ ...g, tiles: [4, 2, 2].map((v, x) => ({ id: x, v, x, y: 0 })) }, 'right');
    expect(r.tiles.map((t) => [t.v, t.x]).sort()).toEqual([
      [4, 2],
      [4, 3],
    ]);
    const stuck = {
      ...g,
      tiles: Array.from({ length: 16 }, (_, i) => ({
        id: i,
        v: (i + Math.floor(i / 4)) % 2 ? 2 : 4,
        x: i % 4,
        y: Math.floor(i / 4),
      })),
    };
    expect(canMove(stuck)).toBe(false);
    expect(addTile(stuck)).toBe(stuck);
  });
  it('snake eats, grows, ignores reversal and dies at walls', () => {
    const s = createSnake(9, rng(1));
    turn(s, 'left');
    s.food = [5, 4];
    expect(stepSnake(s)).toBe('eat');
    expect(s.body).toHaveLength(4);
    while (s.body[0][0] < 8) {
      s.food = [0, 0];
      stepSnake(s);
    }
    expect(stepSnake(s)).toBe('dead');
  });
});

describe('other', () => {
  it('fills an enclosed area only', () => {
    const w = 5;
    const img = { width: w, height: 5, data: new Uint8ClampedArray(100).fill(255) };
    for (let y = 0; y < 5; y++) img.data.set([0, 0, 0, 255], (y * w + 2) * 4);
    floodFill(img, 0, 0, '#ff0000');
    expect([...img.data.slice(0, 4)]).toEqual([255, 0, 0, 255]);
    expect([...img.data.slice(12, 16)]).toEqual([255, 255, 255, 255]);
  });
  it('escapes HTML in Markdown', () => {
    expect(renderMarkdown('# Hi <script>')).toBe('<h1>Hi &lt;script&gt;</h1>');
    expect(renderMarkdown('[x](javascript:alert(1))')).not.toContain('href');
    expect(renderMarkdown('- a\n- **b**')).toBe('<ul><li>a</li><li><strong>b</strong></li></ul>');
  });
  it('runs pomodoro cycles', () => {
    const run = pomoToggle(POMO_START, 0);
    expect(pomoLeft(run, 60_000)).toBe(24 * 60);
    let p = POMO_START;
    for (let i = 0; i < 7; i++) p = pomoFinish(p, 0);
    expect(p.phase).toBe('long');
    expect(Object.values(p.log)[0]).toBe(100);
  });
  it('formats sizes', () =>
    expect([0, 999, 1000, 15_400, 2_500_000].map(formatBytes)).toEqual([
      '0 B',
      '999 B',
      '1.0 KB',
      '15 KB',
      '2.5 MB',
    ]));
});

it('brings back what was deleted and keeps later changes', () => {
  const [a, b, c] = ['a', 'b', 'c'].map((id) => ({ id, n: 1 }));
  expect(putBack([a, { ...c, n: 2 }], [a, b, c], [a, c])).toEqual([a, b, { ...c, n: 2 }]);
  const cut = { ...b, n: 5 };
  expect(putBack([a, cut], [a, b], [a, cut])).toEqual([a, b]);
});
