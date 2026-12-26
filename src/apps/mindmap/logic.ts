export interface Topic {
  id: string;
  text: string;
  kids: Topic[];
  closed?: boolean;
}
export interface Placed {
  topic: Topic;
  parent: string | null;
  x: number;
  y: number;
  w: number;
  /** Branch number, for its colour. */
  branch: number;
  depth: number;
  side: 1 | -1;
}
export const NODE_H = 38;
const GAP_X = 56;
const GAP_Y = 12;
/** Root in the middle, branches shared between right and left so both sides have a similar height. */
export function layout(root: Topic, measure: (text: string, depth: number) => number): Placed[] {
  const height = (t: Topic): number =>
    t.closed || !t.kids.length
      ? NODE_H
      : Math.max(
          NODE_H,
          t.kids.reduce((s, k) => s + height(k) + GAP_Y, -GAP_Y),
        );
  const out: Placed[] = [];
  const rootW = measure(root.text, 0);
  out.push({ topic: root, parent: null, x: 0, y: 0, w: rootW, branch: -1, depth: 0, side: 1 });
  if (root.closed) return out;
  const total = root.kids.reduce((s, k) => s + height(k), 0);
  const right: [Topic, number][] = [];
  const left: [Topic, number][] = [];
  let sum = 0;
  root.kids.forEach((k, i) => {
    (sum < total / 2 || !i ? right : left).push([k, i]);
    sum += height(k);
  });
  const place = (
    t: Topic,
    parent: string,
    x: number,
    y: number,
    branch: number,
    depth: number,
    side: 1 | -1,
  ) => {
    const w = measure(t.text, depth);
    out.push({ topic: t, parent, x: x + (side * w) / 2, y, w, branch, depth, side });
    if (t.closed) return;
    let top = y - t.kids.reduce((s, k) => s + height(k) + GAP_Y, -GAP_Y) / 2;
    for (const k of t.kids) {
      const h = height(k);
      place(k, t.id, x + side * (w + GAP_X), top + h / 2, branch, depth + 1, side);
      top += h + GAP_Y;
    }
  };
  for (const [list, side] of [
    [right, 1],
    [left, -1],
  ] as const) {
    let top = -list.reduce((s, [k]) => s + height(k) + GAP_Y, -GAP_Y) / 2;
    for (const [k, i] of list) {
      const h = height(k);
      place(k, root.id, side * (rootW / 2 + GAP_X), top + h / 2, i, 1, side);
      top += h + GAP_Y;
    }
  }
  return out;
}
export const mapTopic = (t: Topic, id: string, f: (t: Topic) => Topic): Topic =>
  t.id === id ? f(t) : { ...t, kids: t.kids.map((k) => mapTopic(k, id, f)) };
export const removeTopic = (t: Topic, id: string): Topic => ({
  ...t,
  kids: t.kids.filter((k) => k.id !== id).map((k) => removeTopic(k, id)),
});
export const findTopic = (t: Topic, id: string): Topic | undefined => {
  if (t.id === id) return t;
  for (const k of t.kids) {
    const f = findTopic(k, id);
    if (f) return f;
  }
  return undefined;
};
export const parentOf = (t: Topic, id: string): Topic | undefined => {
  if (t.kids.some((k) => k.id === id)) return t;
  for (const k of t.kids) {
    const f = parentOf(k, id);
    if (f) return f;
  }
  return undefined;
};
export const outline = (t: Topic, depth = 0): string =>
  `${'  '.repeat(depth)}- ${t.text}\n${t.kids.map((k) => outline(k, depth + 1)).join('')}`;
