// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { allKeys } from '../../i18n/keys.mjs';
import { transform } from '../../i18n/transform.mjs';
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
  it('has every sentence in French', () => {
    const missing = [...allKeys()]
      .filter(([k, file]) => file !== 'countries' && !(k in dict) && /^\p{Lu}[^<>#:;/]*? \p{Ll}{2,}/u.test(k))
      .map(([k, file]) => `${file}: ${k}`)
      .filter((k) => !/Lorem ipsum|sans-serif|Pixel art/.test(k));
    expect(missing).toEqual([]);
  }, 30_000);
  it('keeps the values inside translated sentences', () => {
    expect(Object.entries(dict).filter(([k, v]) => holes(k) !== holes(v))).toEqual([]);
  });
  it('gives every choice in a list a value, or the translated word would be saved', () => {
    const files = import.meta.glob('/src/**/*.tsx', { query: '?raw', import: 'default', eager: true });
    const bad = Object.entries(files as Record<string, string>).filter(([, s]) =>
      [...s.matchAll(/<option(?=[\s>])((?:[^>]|=>)*?)>/g)].some((m) => !/\bvalue=/.test(m[1])),
    );
    expect(bad.map(([f]) => f)).toEqual([]);
  });
});
