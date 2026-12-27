import { expect, it } from 'vitest';
import { colour, colourBlocks, indent, langOf, nextLine, type Lang } from '@/apps/editor/colours';

const plain = (h: string) =>
  h
    .replace(/<\/?span[^>]*>/g, '')
    .replace(/&lt;/g, '<')
    .replace(/&amp;/g, '&');
const found = (h: string) =>
  [...h.matchAll(/<span class="t-(\w+)">(.*?)<\/span>/gs)].map((m) => `${m[1]} ${m[2]}`);
it('colours code and never changes the text', () => {
  const s = 'const a = "x // no"; // yes\nif (a < 3 && f(1.5)) {}';
  expect(found(colour(s, 'script'))).toEqual([
    'key const',
    'str "x // no"',
    'com // yes',
    'key if',
    'num 3',
    'name f',
    'num 1.5',
  ]);
  const odd = '<b a="1">&amp;</b> `${x} "un\nclosed /* # --';
  for (const l of ['c', 'script', 'hash', 'markup', 'css', 'json', 'md', 'sql'] as Lang[])
    expect(plain(colour(odd, l))).toBe(odd);
});
it('cuts into blocks that are complete in themselves', () => {
  const text = 'a = 1 /* one\n\ntwo */ b\n"x"\n`p\nq` + 2';
  for (const n of [1, 2, 60]) {
    const blocks = colourBlocks(text, 'script', n);
    expect(plain(blocks.join(''))).toBe(`${text}\n`);
    for (const b of blocks) expect(b.split('<span').length).toBe(b.split('</span>').length);
  }
  expect(colourBlocks(text, 'script', 1)[2]).toContain('<span class="t-com">two */</span>');
  expect(colourBlocks(text, 'script', 1)[3]).toBe('<span class="t-str">"x"</span>\n');
});
it('knows keys from values in JSON and tags from attributes', () => {
  expect(found(colour('{"a": "b", "n": -1.5, "t": true}', 'json'))).toEqual([
    'name "a"',
    'str "b"',
    'name "n"',
    'num -1.5',
    'name "t"',
    'key true',
  ]);
  expect(found(colour('<a href="x">t</a>', 'markup'))).toEqual([
    'key &lt;a',
    'name href',
    'str "x"',
    'key >',
    'key &lt;/a',
    'key >',
  ]);
});
it('is quick with long and broken files', () => {
  const big = ('"'.repeat(50) + '/*' + '`'.repeat(50) + ' <a b= [x]( ').repeat(800);
  for (const l of ['c', 'script', 'hash', 'markup', 'css', 'json', 'md', 'sql'] as Lang[]) {
    const t = performance.now();
    colour(big, l);
    expect(performance.now() - t, l).toBeLessThan(1500);
  }
});
it('indents', () => {
  expect(indent('a\n\n  b', false)).toBe('  a\n\n    b');
  expect(indent('  a\n b\n\tc', true)).toBe('a\nb\nc');
  expect(nextLine('  if (x) {', 'script')).toBe('\n    ');
  expect(nextLine('def f():', 'hash')).toBe('\n  ');
  expect(nextLine('  - x', 'md')).toBe('\n  ');
  expect([langOf('a.HTML'), langOf('notes.txt'), langOf()]).toEqual(['markup', null, null]);
});
