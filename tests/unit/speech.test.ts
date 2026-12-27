import { expect, it } from 'vitest';
import { guessLang, sentences } from '@/lib/speech';

it('guesses the language of a text', () => {
  expect(guessLang('The cat is on the table and it sleeps in the sun.')).toBe('en');
  expect(guessLang('Le chat est sur la table et il dort dans le salon.')).toBe('fr');
  expect(guessLang('El gato está en la mesa y no quiere que lo muevan de su sitio.')).toBe('es');
  expect(guessLang('القط على الطاولة وينام في الشمس')).toBe('ar');
  expect(guessLang('猫在桌子上睡觉')).toBe('zh');
  expect(guessLang('猫はテーブルの上で寝ています')).toBe('ja');
});
it('cuts into short sentences and loses no word', () => {
  expect(sentences('Hello there! How are you?  Fine.')).toEqual(['Hello there!', 'How are you?', 'Fine.']);
  const long = `${'many words in a row, '.repeat(40)}the end`;
  const parts = sentences(long);
  expect(parts.every((p) => p.length <= 180)).toBe(true);
  expect(parts.join(' ')).toBe(long);
  expect(sentences('x'.repeat(500)).join('')).toBe('x'.repeat(500));
  expect(sentences('  ')).toEqual([]);
});
