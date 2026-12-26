import qrcode from 'qrcode-generator';

export type Level = 'L' | 'M' | 'Q' | 'H';
export function modules(text: string, level: Level): boolean[][] {
  // The library writes Latin-1 by default; UTF-8 is what phones expect.
  const bytes = new TextEncoder().encode(text);
  const q = qrcode(0, level);
  q.addData(String.fromCharCode(...bytes), 'Byte');
  try {
    q.make();
  } catch {
    throw new Error('Too much text for one QR code.');
  }
  const n = q.getModuleCount();
  return Array.from({ length: n }, (_, y) => Array.from({ length: n }, (_, x) => q.isDark(y, x)));
}
const esc = (s: string) => s.replace(/([\\;,":])/g, '\\$1');
export const wifi = (ssid: string, pass: string, kind: 'WPA' | 'WEP' | 'nopass', hidden: boolean) =>
  `WIFI:T:${kind};S:${esc(ssid)};${kind === 'nopass' ? '' : `P:${esc(pass)};`}${hidden ? 'H:true;' : ''};`;
export const vcard = (c: {
  first: string;
  last: string;
  phone: string;
  email: string;
  org: string;
  url: string;
}) => {
  const v = (s: string) => s.replace(/([\\;,])/g, '\\$1').replace(/\n/g, '\\n');
  return [
    'BEGIN:VCARD',
    'VERSION:3.0',
    `N:${v(c.last)};${v(c.first)};;;`,
    `FN:${v(`${c.first} ${c.last}`.trim())}`,
    c.org && `ORG:${v(c.org)}`,
    c.phone && `TEL;TYPE=CELL:${v(c.phone)}`,
    c.email && `EMAIL:${v(c.email)}`,
    c.url && `URL:${v(c.url)}`,
    'END:VCARD',
  ]
    .filter(Boolean)
    .join('\n');
};
export type Shape = 'square' | 'round' | 'dots';
export function qrSvg(m: boolean[][], shape: Shape, dark: string, light: string, size = 1024): string {
  const n = m.length;
  const on = (x: number, y: number) => !!m[y]?.[x];
  const finder = (x: number, y: number) => (x < 7 && y < 7) || (x >= n - 7 && y < 7) || (x < 7 && y >= n - 7);
  let d = '';
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      if (!on(x, y) || (shape !== 'square' && finder(x, y))) continue;
      if (shape === 'square') d += `M${x},${y}h1v1h-1z`;
      else if (shape === 'dots') d += `M${x + 0.06},${y + 0.5}a.44,.44 0 1,0 .88,0a.44,.44 0 1,0 -.88,0z`;
      else {
        // Round only the corners that have no neighbour on either side.
        const r = 0.5;
        const [t, b, l, g] = [on(x, y - 1), on(x, y + 1), on(x - 1, y), on(x + 1, y)];
        const [tl, tr, br, bl] = [!t && !l, !t && !g, !b && !g, !b && !l].map((c) => (c ? r : 0));
        d +=
          `M${x + tl},${y}H${x + 1 - tr}a${tr},${tr} 0 0 1 ${tr},${tr}V${y + 1 - br}` +
          `a${br},${br} 0 0 1 ${-br},${br}H${x + bl}a${bl},${bl} 0 0 1 ${-bl},${-bl}V${y + tl}a${tl},${tl} 0 0 1 ${tl},${-tl}z`;
      }
    }
  const eyes =
    shape === 'square'
      ? ''
      : [
          [0, 0],
          [n - 7, 0],
          [0, n - 7],
        ]
          .map(
            ([x, y]) =>
              `<rect x="${x + 0.5}" y="${y + 0.5}" width="6" height="6" rx="1.8" fill="none" stroke="${dark}"/><rect x="${x + 2}" y="${y + 2}" width="3" height="3" rx="1" fill="${dark}"/>`,
          )
          .join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="-4 -4 ${n + 8} ${n + 8}"><rect x="-4" y="-4" width="${n + 8}" height="${n + 8}" fill="${light}"/><path fill="${dark}" d="${d}"/>${eyes}</svg>`;
}
