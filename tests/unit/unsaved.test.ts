import { beforeEach, describe, expect, it, vi } from 'vitest';
import { dropUnsaved, isPlain, keepUnsaved, readUnsaved, UNSAVED } from '@/os/unsaved';

const box = new Map<string, string>();
beforeEach(() => {
  box.clear();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => box.get(k) ?? null,
    setItem: (k: string, v: string) => void box.set(k, v),
    removeItem: (k: string) => void box.delete(k),
  });
});
describe('changes on their way when the tab closes', () => {
  it('come back as they were', () => {
    const batch: [string, unknown][] = [
      ['notes.items', [{ id: 'a', html: '<p>"é"</p>', pinned: false }]],
      ['x', null],
    ];
    keepUnsaved(batch, true);
    expect(readUnsaved()).toEqual(batch);
    dropUnsaved();
    expect(readUnsaved()).toEqual([]);
  });
  it('leaves out what JSON would change', () => {
    expect([new Uint8Array(2), new Date(), NaN, [new Map()], () => 1].some(isPlain)).toBe(false);
    keepUnsaved(
      [
        ['a', new Uint8Array(2)],
        ['b', 1],
      ],
      true,
    );
    expect(readUnsaved()).toEqual([['b', 1]]);
  });
  it('is ignored by other tabs unless the tab closes, and when it is damaged', () => {
    keepUnsaved([['b', 1]], false);
    expect(readUnsaved(box.get(UNSAVED), true)).toEqual([]);
    expect(readUnsaved('{"items":[1,["a"],["b",2]],"closing":true}', true)).toEqual([['b', 2]]);
    expect(readUnsaved('nope')).toEqual([]);
  });
  it('keeps small changes when one is far too large', () => {
    keepUnsaved(
      [
        ['big', 'x'.repeat(3_000_000)],
        ['b', 1],
      ],
      true,
    );
    expect(readUnsaved()).toEqual([['b', 1]]);
  });
});
