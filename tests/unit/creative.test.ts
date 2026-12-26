import { describe, expect, it } from 'vitest';
import { encodeGif } from '@/lib/gif';
import { fill, line, paint } from '@/apps/pixel-art/logic';
import { adjust, FILTERS, ZERO } from '@/apps/photo-editor/engine';
import { layouts } from '@/apps/collage/layouts';
import { freq, noteName } from '@/lib/synth';

/** Independent GIF reader, enough to check our own files. */
function decode(b: Uint8Array) {
  let i = 13 + 768;
  const pal = b.subarray(13, i);
  const frames: number[][] = [];
  const [w, h] = [b[6] | (b[7] << 8), b[8] | (b[9] << 8)];
  while (b[i] !== 0x3b) {
    if (b[i] === 0x21) {
      i += 2;
      while (b[i]) i += b[i] + 1;
      i++;
      continue;
    }
    expect(b[i]).toBe(0x2c);
    i += 10;
    const min = b[i++];
    const data: number[] = [];
    while (b[i]) (data.push(...b.subarray(i + 1, i + 1 + b[i])), (i += b[i] + 1));
    i++;
    const clear = 1 << min;
    let size = min + 1;
    let table: number[][] = [];
    const reset = () => {
      table = Array.from({ length: clear + 2 }, (_, k) => [k]);
      size = min + 1;
    };
    reset();
    let bit = 0;
    const read = () => {
      let v = 0;
      for (let k = 0; k < size; k++, bit++) v |= ((data[bit >> 3] >> (bit & 7)) & 1) << k;
      return v;
    };
    const out: number[] = [];
    let prev: number[] | null = null;
    for (;;) {
      const c = read();
      if (c === clear) (reset(), (prev = null));
      else if (c === clear + 1) break;
      else {
        const e: number[] = table[c] ?? [...prev!, prev![0]];
        for (const p of e) out.push(p);
        if (prev && table.length < 4096) table.push([...prev, e[0]]);
        if (table.length === 1 << size && size < 12) size++;
        prev = e;
      }
    }
    frames.push(out);
  }
  return { w, h, frames, pal };
}
describe('gif', () => {
  it('writes frames that decode to the same pixels', () => {
    const [w, h] = [90, 70];
    const make = (s: number) => {
      const d = new Uint8ClampedArray(w * h * 4);
      for (let i = 0; i < w * h; i++)
        d.set([((i * 7 + s) % 13) * 16, (Math.floor(i / 9) % 11) * 20, (i * s) % 3 ? 40 : 200, 255], i * 4);
      return d;
    };
    const src = [make(1), make(5)];
    const g = decode(
      encodeGif(
        src.map((data) => ({ data, delay: 100 })),
        w,
        h,
      ),
    );
    expect([g.w, g.h, g.frames.length]).toEqual([w, h, 2]);
    g.frames.forEach((f, k) => {
      expect(f.length).toBe(w * h);
      if (k === 0)
        for (let i = 0; i < f.length; i += 37)
          expect(Math.abs(g.pal[f[i] * 3] - src[0][i * 4])).toBeLessThan(24);
    });
  });
  it('survives a full code table (noise)', () => {
    const d = new Uint8ClampedArray(200 * 200 * 4).map((_, i) =>
      i % 4 === 3 ? 255 : ((i * 7919) % 251) & 0xc0,
    );
    expect(decode(encodeGif([{ data: d, delay: 50 }], 200, 200)).frames[0].length).toBe(40000);
  });
});
describe('pixel art', () => {
  it('draws lines, mirrors and fills', () => {
    expect(line(0, 15, 4)).toEqual([0, 5, 10, 15]);
    const f = paint(Array(16).fill(''), 4, [1, 5, 9, 13], '#ff0000', false);
    expect(paint(f, 4, [0], '#00ff00', true)[3]).toBe('#00ff00');
    const g = fill(f, 4, 2, '#0000ff');
    expect(g.filter((c) => c === '#0000ff')).toHaveLength(8);
    expect(g[0]).toBe('');
  });
});
describe('photo editor', () => {
  it('leaves a picture untouched at zero, and removes colour for Mono', () => {
    const px = new Uint8ClampedArray([10, 120, 250, 255, 0, 0, 0, 255, 255, 255, 255, 255, 90, 30, 60, 128]);
    const a = px.slice();
    adjust(a, 2, 2, ZERO);
    expect([...a]).toEqual([...px]);
    adjust(a, 2, 2, { ...ZERO, ...FILTERS.Mono });
    expect(Math.abs(a[0] - a[2])).toBeLessThan(2);
    expect(a[15]).toBe(128);
  });
});
describe('collage', () => {
  it('covers the page exactly once in every layout', () => {
    for (let n = 1; n <= 9; n++)
      for (const l of layouts(n)) {
        expect(l).toHaveLength(n);
        expect(l.reduce((s, c) => s + c[2] * c[3], 0)).toBeCloseTo(1, 6);
        for (const c of l) expect(c[0] + c[2] <= 1.0001 && c[1] + c[3] <= 1.0001).toBe(true);
      }
  });
});
it('names notes and tunes A to 440 Hz', () => {
  expect(noteName(60)).toBe('C4');
  expect(freq(69)).toBe(440);
});
