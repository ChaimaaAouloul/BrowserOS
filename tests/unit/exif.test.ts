import { expect, it } from 'vitest';
import { takenAt } from '@/lib/exif';

/** A JPEG that only holds its EXIF part, in either byte order. */
function photo(little: boolean, original: string | null, changed = '2020:01:02 03:04:05'): Uint8Array {
  const tiff = new Uint8Array(120);
  const v = new DataView(tiff.buffer);
  const text = (at: number, s: string) => [...s].forEach((c, i) => (tiff[at + i] = c.charCodeAt(0)));
  const entry = (at: number, tag: number, type: number, n: number, value: number) => {
    v.setUint16(at, tag, little);
    v.setUint16(at + 2, type, little);
    v.setUint32(at + 4, n, little);
    v.setUint32(at + 8, value, little);
  };
  text(0, little ? 'II' : 'MM');
  v.setUint16(2, 42, little);
  v.setUint32(4, 8, little);
  v.setUint16(8, original ? 2 : 1, little);
  entry(10, 0x0132, 2, 20, 70);
  text(70, changed);
  if (original) {
    entry(22, 0x8769, 4, 1, 40);
    v.setUint16(40, 1, little);
    entry(42, 0x9003, 2, 20, 95);
    text(95, original);
  }
  const app = [0xff, 0xe1, 0, 128, 0x45, 0x78, 0x69, 0x66, 0, 0, ...tiff];
  return new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 4, 1, 2, ...app, 0xff, 0xda]);
}
it('reads the day a photo was taken', () => {
  const day = new Date(2021, 5, 15, 10, 20, 30).getTime();
  expect(takenAt(photo(true, '2021:06:15 10:20:30'))).toBe(day);
  expect(takenAt(photo(false, '2021:06:15 10:20:30'))).toBe(day);
  expect(takenAt(photo(false, null))).toBe(new Date(2020, 0, 2, 3, 4, 5).getTime());
});
it('gives nothing for other files, empty dates and damaged data', () => {
  expect(takenAt(new Uint8Array([1, 2, 3]))).toBeNull();
  expect(takenAt(photo(true, '0000:00:00 00:00:00'))).toBeNull();
  const p = photo(true, '2021:06:15 10:20:30');
  for (const n of [2, 6, 20, 40, 60, 100]) expect(takenAt(p.slice(0, n))).toBeNull();
});
