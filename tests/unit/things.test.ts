import { expect, it } from 'vitest';
import { plainText } from '@/shell/things';

it('reads the words of a note', () => {
  expect(plainText('<h1>A &amp; B</h1><p>one<br>two <b>th</b>ree</p>')).toBe('A & B\none\ntwo three\n');
});
