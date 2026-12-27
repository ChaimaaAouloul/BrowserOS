import { expect, it } from 'vitest';
import { colour, indent, langOf, nextLine, type Lang } from '@/apps/editor/colours';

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
