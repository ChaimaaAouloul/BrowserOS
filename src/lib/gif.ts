/** Animated GIF writer. Frames are RGBA; colours beyond 255 are mapped to the nearest frequent one. */
export function encodeGif(
  frames: { data: Uint8ClampedArray; delay: number }[],
  w: number,
  h: number,
  transparent = false,
): Uint8Array<ArrayBuffer> {
  const out: number[] = [];
  const word = (n: number) => out.push(n & 255, (n >> 8) & 255);
  const text = (s: string) => [...s].forEach((c) => out.push(c.charCodeAt(0)));
  // One palette for the whole animation: no flicker between frames.
  const exact = new Map<number, number>();
  for (const f of frames)
    for (let i = 0; i < f.data.length; i += 4)
      if (f.data[i + 3] > 127) {
        const k = (f.data[i] << 16) | (f.data[i + 1] << 8) | f.data[i + 2];
        exact.set(k, (exact.get(k) ?? 0) + 1);
      }
  let counts = exact;
  if (exact.size > 255) {
    counts = new Map();
    for (const [k, n] of exact) {
      const q = (k & 0xf8f8f8) | ((k & 0xe0e0e0) >> 5);
      counts.set(q, (counts.get(q) ?? 0) + n);
    }
  }
  const colors = [...counts]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 255)
    .map(([k]) => k);
  const pal = [0, ...colors]; // Index 0 is kept for transparency.
  const near = new Map(colors.map((k, i) => [k, i + 1]));
  const index = (k: number) => {
    let i = near.get(k);
    if (i !== undefined) return i;
    let best = Infinity;
    i = 1;
    for (let j = 1; j < pal.length; j++) {
      const p = pal[j];
      const d =
        ((k >> 16) - (p >> 16)) ** 2 +
        (((k >> 8) & 255) - ((p >> 8) & 255)) ** 2 +
        ((k & 255) - (p & 255)) ** 2;
      if (d < best) [best, i] = [d, j];
    }
    near.set(k, i);
    return i;
  };
  text('GIF89a');
  word(w);
  word(h);
  out.push(0xf7, 0, 0);
  for (let i = 0; i < 256; i++) {
    const c = pal[i] ?? 0;
    out.push((c >> 16) & 255, (c >> 8) & 255, c & 255);
  }
  if (frames.length > 1) {
    out.push(0x21, 0xff, 11);
    text('NETSCAPE2.0');
    out.push(3, 1, 0, 0, 0);
  }
  for (const f of frames) {
    out.push(0x21, 0xf9, 4, transparent ? 0b1001 : 0);
    word(Math.max(2, Math.round(f.delay / 10)));
    out.push(0, 0, 0x2c);
    word(0);
    word(0);
    word(w);
    word(h);
    out.push(0, 8);
    const px = new Uint8Array(w * h);
    for (let i = 0, j = 0; j < px.length; i += 4, j++)
      px[j] = f.data[i + 3] > 127 ? index((f.data[i] << 16) | (f.data[i + 1] << 8) | f.data[i + 2]) : 0;
    const packed = lzw(px);
    for (let i = 0; i < packed.length; i += 255) {
      const part = packed.subarray(i, i + 255);
      out.push(part.length);
      for (const b of part) out.push(b);
    }
    out.push(0);
  }
  out.push(0x3b);
  return new Uint8Array(out);
}
function lzw(px: Uint8Array): Uint8Array {
  const out: number[] = [];
  let acc = 0;
  let bits = 0;
  let size = 9;
  const put = (code: number) => {
    acc |= code << bits;
    bits += size;
    while (bits >= 8) {
      out.push(acc & 255);
      acc >>>= 8;
      bits -= 8;
    }
  };
  let table = new Map<number, number>();
  let next = 258;
  put(256);
  let cur = px[0];
  for (let i = 1; i < px.length; i++) {
    const key = (cur << 8) | px[i];
    const known = table.get(key);
    if (known !== undefined) {
      cur = known;
      continue;
    }
    put(cur);
    if (next === 4096) {
      put(256);
      table = new Map();
      next = 258;
      size = 9;
    } else {
      if (next >= 1 << size) size++;
      table.set(key, next++);
    }
    cur = px[i];
  }
  put(cur);
  put(257);
  if (bits) out.push(acc & 255);
  return new Uint8Array(out);
}
