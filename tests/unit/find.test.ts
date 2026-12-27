// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { placesOf, rangesOf, replaceAll } from '@/lib/find';

describe('find', () => {
  it('ignores capitals and does not overlap', () => {
    expect(placesOf('Banana bANana', 'ana')).toEqual([1, 8]);
    expect(placesOf('text', '')).toEqual([]);
    expect(replaceAll('A cat, a Cat', 'cat', '$&')).toBe('A $&, a $&');
  });
  it('sees through bold but not across paragraphs', () => {
    const root = document.createElement('div');
    root.innerHTML = '<p>he<b>l</b>lo</p><p>hel</p><p>lo <i>Hello</i></p>';
    expect(rangesOf(root, 'hello').map((r) => r.toString())).toEqual(['hello', 'Hello']);
  });
});
