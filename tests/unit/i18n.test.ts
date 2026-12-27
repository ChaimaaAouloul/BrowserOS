// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { allKeys } from '../../i18n/keys.mjs';
import { transform } from '../../i18n/transform.mjs';
import ar from '@/i18n/ar.json';
import es from '@/i18n/es.json';
import fr from '@/i18n/fr.json';

const dict = fr as Record<string, string>;
const holes = (s: string) => [...new Set(s.match(/\{\d+\}/g))].sort().join();

describe('translation', () => {
  it('wraps what the interface shows and nothing else', () => {
    const code = transform(
      `const x = (n) => <p title="Open file" className="flex gap-2">Hello {n}, <b>welcome</b></p>;`,
      '/src/a.tsx',
    )!.code!;
    expect(code).toContain('title={__t("Open file")}');
    expect(code).toContain('className="flex gap-2"');
    expect(code).toContain('"Hello {0}, {1}"');
    expect(transform(`const user = note.text;`, '/src/a.ts')!.code).toBeNull();
  });
  it('leaves form fields and the names of saved records alone', () => {
    expect(transform(`const f = <input name="title" />;`, '/src/a.tsx')!.code).toBeNull();
    expect(
      transform("submitScore(`Snake (${level})`, 3); useBest('Paper Bird');", '/src/a.ts')!.code,
    ).toBeNull();
  });
  it('gives a word with two meanings its own translation', () => {
    const code = transform(`const b = { label: 'Draw' };`, '/src/apps/pdf/index.tsx')!.code!;
    expect(code).toContain('Draw\\u0004pdf');
    expect(dict['Draw\u0004pdf']).not.toBe(dict.Draw);
  });
  it.each(Object.entries({ ar, es, fr }))(
    'has every sentence in %s',
    (_, d) => {
      const missing = [...allKeys()]
        .filter(
          ([k, file]) =>
            file !== 'countries' &&
            !(k in d) &&
            // A sentence, or a number with a word: "3 places".
            (/^(\{\d\})?\p{Lu}[^<>#:;/]*? \p{Ll}{2,}/u.test(k) || /^(\{\d\}|\d+) \p{Ll}{4,}s?$/u.test(k)),
        )
        .map(([k, file]) => `${file}: ${k}`)
        .filter((k) => !/Lorem ipsum|sans-serif|Pixel art|Drum and bass/.test(k));
      expect(missing).toEqual([]);
    },
    30_000,
  );
  it.each(Object.entries({ ar, es, fr }))('keeps the values inside sentences in %s', (l, d) => {
    // Arabic does not form plurals with an "s", so it may drop that value.
    const same = (k: string) => (l === 'ar' ? k.replace(/(?<=\p{Ll})\{\d\}/gu, '') : k);
    expect(
      Object.entries(d).filter(([k, v]) => holes(k) !== holes(v) && holes(same(k)) !== holes(v)),
    ).toEqual([]);
  });
  it.each(Object.entries({ ar, es, fr }))('keeps the parts of quiz questions and lists in %s', (_, d) => {
    const parts = (s: string) => [s.split('|').length, s.split('\n').length].join();
    const many = Object.entries(d).filter(([k]) => k.includes('|') || k.includes('\n'));
    expect(many.filter(([k, v]) => parts(k) !== parts(v)).map(([k]) => k)).toEqual([]);
  });
  it('gives every choice in a list a value, or the translated word would be saved', () => {
    const files = import.meta.glob('/src/**/*.tsx', { query: '?raw', import: 'default', eager: true });
    const bad = Object.entries(files as Record<string, string>).filter(([, s]) =>
      [...s.matchAll(/<option(?=[\s>])((?:[^>]|=>)*?)>/g)].some((m) => !/\bvalue=/.test(m[1])),
    );
    expect(bad.map(([f]) => f)).toEqual([]);
  });
});
