/** Scanline flood fill with a colour tolerance, in place. */
export function floodFill(
  img: { data: Uint8ClampedArray; width: number; height: number },
  x: number,
  y: number,
  hex: string,
  tolerance = 0,
): void {
  const { data: d, width: w, height: h } = img;
  if (x < 0 || y < 0 || x >= w || y >= h) return;
  const n = parseInt(hex.slice(1), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  const s = (y * w + x) * 4;
  const [r0, g0, b0, a0] = [d[s], d[s + 1], d[s + 2], d[s + 3]];
  const seen = new Uint8Array(w * h);
  const ok = (p: number) => {
    if (seen[p]) return false;
    const i = p * 4;
    if (a0 === 0 && d[i + 3] === 0) return true;
    return (
      Math.max(
        Math.abs(d[i] - r0),
        Math.abs(d[i + 1] - g0),
        Math.abs(d[i + 2] - b0),
        Math.abs(d[i + 3] - a0),
      ) <= tolerance
    );
  };
  const stack = [y * w + x];
  while (stack.length) {
    let p = stack.pop()!;
    if (!ok(p)) continue;
    const row = Math.floor(p / w) * w;
    while (p > row && ok(p - 1)) p--;
    let up = false;
    let down = false;
    for (; p < row + w && ok(p); p++) {
      seen[p] = 1;
      d.set([r, g, b, 255], p * 4);
      if (p >= w) {
        const o = ok(p - w);
        if (o && !up) stack.push(p - w);
        up = o;
      }
      if (p < w * (h - 1)) {
        const o = ok(p + w);
        if (o && !down) stack.push(p + w);
        down = o;
      }
    }
  }
}
