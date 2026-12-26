import type { Dir } from '@/ui/game';

export interface Tile {
  id: number;
  v: number;
  x: number;
  y: number;
  merged?: boolean;
  isNew?: boolean;
}
export interface G {
  tiles: Tile[];
  score: number;
  won: boolean;
  next: number;
}

export function addTile(g: G, random = Math.random): G {
  const free: [number, number][] = [];
  for (let y = 0; y < 4; y++)
    for (let x = 0; x < 4; x++) if (!g.tiles.some((t) => t.x === x && t.y === y)) free.push([x, y]);
  if (!free.length) return g;
  const [x, y] = free[Math.floor(random() * free.length)];
  return {
    ...g,
    next: g.next + 1,
    tiles: [...g.tiles, { id: g.next, v: random() < 0.9 ? 2 : 4, x, y, isNew: true }],
  };
}
export const newGame = (random = Math.random) =>
  addTile(addTile({ tiles: [], score: 0, won: false, next: 1 }, random), random);

/** Slide without adding a tile. Returns the same object when nothing can move. */
export function slide(g: G, dir: Dir): G {
  const horizontal = dir === 'left' || dir === 'right';
  const back = dir === 'right' || dir === 'down';
  const tiles: Tile[] = [];
  let score = g.score;
  let moved = false;
  for (let line = 0; line < 4; line++) {
    const row = g.tiles
      .filter((t) => (horizontal ? t.y : t.x) === line)
      .sort((a, b) => ((horizontal ? a.x - b.x : a.y - b.y) || 0) * (back ? -1 : 1));
    let at = 0;
    let last: Tile | null = null;
    for (const t of row) {
      if (last && !last.merged && last.v === t.v) {
        last.v *= 2;
        last.merged = true;
        // Keep the identity of the tile that travelled, so it animates into place.
        last.id = t.id;
        score += last.v;
        moved = true;
        continue;
      }
      const p = back ? 3 - at : at;
      const n: Tile = { id: t.id, v: t.v, x: horizontal ? p : line, y: horizontal ? line : p };
      if (n.x !== t.x || n.y !== t.y) moved = true;
      tiles.push(n);
      last = n;
      at++;
    }
  }
  return moved ? { ...g, tiles, score, won: g.won || tiles.some((t) => t.v >= 2048) } : g;
}
export const canMove = (g: G) =>
  g.tiles.length < 16 || (['left', 'up'] as const).some((d) => slide(g, d) !== g);
