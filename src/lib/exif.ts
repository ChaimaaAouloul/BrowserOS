/** The day a photo was taken, as written by the camera in a JPEG, or null. */
export function takenAt(d: Uint8Array): number | null {
  if (d[0] !== 0xff || d[1] !== 0xd8) return null;
  const v = new DataView(d.buffer, d.byteOffset, d.byteLength);
  try {
    for (let i = 2; i + 4 < d.length && d[i] === 0xff; i += 2 + v.getUint16(i + 2)) {
      if (d[i + 1] === 0xda) return null;
      // "Exif" and two zeros, then a small TIFF file.
      if (d[i + 1] !== 0xe1 || v.getUint32(i + 4) !== 0x45786966) continue;
      const base = i + 10;
      const little = v.getUint16(base) === 0x4949;
      const find = (at: number, tag: number) => {
        for (let k = 0, n = v.getUint16(base + at, little); k < n; k++) {
          const e = base + at + 2 + k * 12;
          if (v.getUint16(e, little) === tag) return v.getUint32(e + 8, little);
        }
        return null;
      };
      const first = v.getUint32(base + 4, little);
      const more = find(first, 0x8769);
      const at = (more !== null ? find(more, 0x9003) : null) ?? find(first, 0x0132);
      if (at === null) return null;
      const text = String.fromCharCode(...d.subarray(base + at, base + at + 19));
      const m = /^(\d{4}):(\d\d):(\d\d) (\d\d):(\d\d):(\d\d)$/.exec(text);
      if (!m || +m[1] < 1900) return null;
      return new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]).getTime();
    }
  } catch {
    // Damaged data ends the search.
  }
  return null;
}
