import { fold } from '@/os/util';

/** Finding words, without a difference between capitals and small letters. */
export const lower = (s: string) => {
  const l = s.toLowerCase();
  // A few letters get longer in lower case, which would move every place after them.
  return l.length === s.length ? l : s;
};
/** Also without accents, letter by letter so that every place stays where it was. For reading, not for replacing. */
const loosely = (s: string) => [...lower(s)].map((c) => (fold(c).length === c.length ? fold(c) : c)).join('');
export function placesOf(text: string, query: string, loose = false): number[] {
  const out: number[] = [];
  if (!query) return out;
  const f = loose ? loosely : lower;
  const [t, q] = [f(text), f(query)];
  for (let i = t.indexOf(q); i >= 0 && out.length < 5000; i = t.indexOf(q, i + q.length)) out.push(i);
  return out;
}
export function replaceAll(text: string, query: string, by: string): string {
  let out = '';
  let from = 0;
  for (const i of placesOf(text, query)) {
    out += text.slice(from, i) + by;
    from = i + query.length;
  }
  return out + text.slice(from);
}
const BLOCK = /^(P|DIV|H[1-6]|LI|BLOCKQUOTE|PRE|TD|TH|UL|OL|TABLE|TBODY|TR|HR|BR)$/;
/** Words inside formatted text, even when half of them is bold. They never run from one paragraph into the next. */
export function rangesOf(root: Element, query: string, loose = false): Range[] {
  const out: Range[] = [];
  let nodes: Text[] = [];
  const flush = () => {
    const text = nodes.map((n) => n.data).join('');
    const spot = (at: number, end: boolean): [Text, number] => {
      for (const n of nodes) {
        if (end ? at <= n.length : at < n.length) return [n, at];
        at -= n.length;
      }
      const last = nodes[nodes.length - 1];
      return [last, last.length];
    };
    for (const i of placesOf(text, query, loose)) {
      const r = document.createRange();
      r.setStart(...spot(i, false));
      r.setEnd(...spot(i + query.length, true));
      out.push(r);
    }
    nodes = [];
  };
  const walk = (e: Node) => {
    for (const c of e.childNodes) {
      if (c instanceof Text) nodes.push(c);
      else {
        const block = BLOCK.test(c.nodeName);
        if (block) flush();
        walk(c);
        if (block) flush();
      }
    }
  };
  walk(root);
  flush();
  return out;
}
