// i18n: all
export interface Thing {
  /** Longest side, in metres. */
  m: number;
  name: string;
  note: string;
  /** SVG in a 100×100 box. */
  art: string;
}
const c = (x: number, y: number, r: number, f: string, more = '') =>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="${f}" ${more}/>`;
const p = (d: string, f: string, more = '') => `<path d="${d}" fill="${f}" ${more}/>`;
const l = (d: string, s: string, w: number) =>
  `<path d="${d}" fill="none" stroke="${s}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const planet = (f: string, bands: [number, number, string][] = [], id = '') =>
  `<clipPath id="sc-${id}"><circle cx="50" cy="50" r="50"/></clipPath><g clip-path="url(#sc-${id})"><rect width="100" height="100" fill="${f}"/>${bands
    .map(([y, h, b]) => `<rect y="${y}" width="100" height="${h}" fill="${b}"/>`)
    .join(
      '',
    )}<circle cx="72" cy="58" r="62" fill="none" stroke="#000" stroke-opacity=".16" stroke-width="26"/></g>`;
const orbit = (n: number, col: string) =>
  Array.from(
    { length: n },
    (_, i) =>
      `<ellipse cx="50" cy="50" rx="48" ry="17" fill="none" stroke="${col}" stroke-width="1.6" transform="rotate(${(i * 180) / n} 50 50)"/>`,
  ).join('');
const spiral = (a: string, b: string) => {
  const arm = (o: number) => {
    let d = '';
    for (let i = 0; i <= 40; i++) {
      const r = 6 + i * 1.02;
      const t = o + i * 0.115;
      d += `${i ? 'L' : 'M'}${(50 + Math.cos(t) * r).toFixed(1)} ${(50 + Math.sin(t) * r).toFixed(1)}`;
    }
    return d;
  };
  return (
    [0, 1, 2, 3].map((i) => l(arm((i * Math.PI) / 2), i % 2 ? a : b, 5)).join('') + c(50, 50, 11, '#f6e3b4')
  );
};
const cells = (n: number, r: number, cols: string[]) =>
  Array.from({ length: n }, (_, i) => {
    const t = i * 2.39996;
    const d = Math.sqrt(i / n) * (50 - r);
    return c(
      50 + Math.cos(t) * d,
      50 + Math.sin(t) * d,
      r * (0.7 + ((i * 7) % 5) / 10),
      cols[i % cols.length],
    );
  }).join('');

export const THINGS: Thing[] = [
  {
    m: 1.7e-15,
    name: 'Proton',
    note: 'A building block of every atomic nucleus.',
    art:
      c(50, 50, 50, '#d9614a') +
      c(36, 38, 15, '#f2b33d') +
      c(63, 42, 15, '#4f9fc4') +
      c(49, 66, 15, '#f2b33d'),
  },
  {
    m: 1.2e-14,
    name: 'Nucleus of iron',
    note: 'Fifty-six protons and neutrons packed together.',
    art: cells(40, 11, ['#d9614a', '#8a98a0']),
  },
  {
    m: 1.1e-10,
    name: 'Hydrogen atom',
    note: 'Almost all of it is empty space.',
    art: c(50, 50, 50, '#4f9fc4', 'opacity=".28"') + orbit(1, '#4f9fc4') + c(50, 50, 3, '#d9614a'),
  },
  {
    m: 2.8e-10,
    name: 'Water molecule',
    note: 'Two atoms of hydrogen and one of oxygen.',
    art: c(50, 42, 32, '#d9614a') + c(20, 68, 20, '#cfdadd') + c(80, 68, 20, '#cfdadd'),
  },
  {
    m: 2e-9,
    name: 'Strand of DNA (width)',
    note: 'Stretched out, the DNA of one cell is about two metres long.',
    art:
      l('M20 2 C80 25 80 25 50 50 C20 75 20 75 80 98', '#4c9a6a', 7) +
      l('M80 2 C20 25 20 25 50 50 C80 75 80 75 20 98', '#e8a33d', 7) +
      l('M34 12 H66 M38 24 H62 M38 76 H62 M34 88 H66', '#8a98a0', 4),
  },
  {
    m: 1e-8,
    name: 'Smallest details in a chip',
    note: 'Only a few dozen atoms wide.',
    art:
      `<rect x="6" y="6" width="88" height="88" rx="6" fill="#1f5a50"/>` +
      l('M20 6 V40 H50 V94 M80 6 V60 H66 V94 M6 70 H32 V94', '#e9c46a', 6),
  },
  {
    m: 1e-7,
    name: 'Virus',
    note: 'Too small for an ordinary microscope.',
    art:
      l(
        Array.from(
          { length: 14 },
          (_, i) =>
            `M50 50 L${(50 + Math.cos(i * 0.4488) * 46).toFixed(1)} ${(50 + Math.sin(i * 0.4488) * 46).toFixed(1)}`,
        ).join(' '),
        '#c9574a',
        5,
      ) +
      c(50, 50, 34, '#8f9ea6') +
      c(40, 42, 6, '#75858e') +
      c(60, 56, 8, '#75858e'),
  },
  {
    m: 2e-6,
    name: 'Bacterium',
    note: 'Your body holds trillions of them, most of them helpful.',
    art:
      `<rect x="2" y="32" width="78" height="36" rx="18" fill="#6fae72"/>` +
      l('M80 50 C86 40 90 60 98 48', '#6fae72', 4) +
      `<rect x="22" y="43" width="38" height="14" rx="7" fill="#3f7d4c"/>`,
  },
  {
    m: 8e-6,
    name: 'Red blood cell',
    note: 'It carries oxygen and lives for about four months.',
    art: c(50, 50, 50, '#c8443c') + c(50, 50, 24, '#a8332d'),
  },
  {
    m: 7e-5,
    name: 'Hair (width)',
    note: 'Close to the smallest thing you can see.',
    art:
      `<rect x="14" width="72" height="100" fill="#7a5236"/>` +
      l('M14 18 L50 28 L86 18 M14 46 L50 56 L86 46 M14 74 L50 84 L86 74', '#5a3a24', 3),
  },
  {
    m: 5e-4,
    name: 'Grain of sand',
    note: 'Often a tiny piece of quartz.',
    art:
      p('M22 14 L62 4 L94 34 L88 76 L50 97 L10 78 L4 40 Z', '#e0bd7c') +
      p('M22 14 L48 42 L4 40 Z M48 42 L94 34 L50 97 Z', '#cda562'),
  },
  {
    m: 5e-3,
    name: 'Ant',
    note: 'It can carry many times its own weight.',
    art:
      l(
        'M46 52 L30 30 M50 52 L50 28 M54 52 L70 30 M46 54 L28 76 M50 54 L50 80 M54 54 L72 76 M12 44 L4 30 M14 42 L14 26',
        '#4a2c22',
        3,
      ) +
      `<ellipse cx="78" cy="52" rx="21" ry="14" fill="#6b3a2a"/><ellipse cx="50" cy="52" rx="11" ry="8" fill="#7d4532"/>` +
      c(20, 50, 13, '#6b3a2a'),
  },
  {
    m: 2.3e-2,
    name: 'Euro coin',
    note: 'One euro is a little over two centimetres across.',
    art:
      c(50, 50, 50, '#d9b65c') +
      c(50, 50, 36, '#c9d0d2') +
      l('M62 36 C44 26 36 40 36 50 C36 60 44 74 62 64 M30 45 H54 M30 55 H52', '#6f7d82', 5),
  },
  {
    m: 0.22,
    name: 'Football',
    note: 'About 22 centimetres across.',
    art:
      c(50, 50, 50, '#f4f2ea') +
      p(
        'M50 32 L67 45 L60 65 L40 65 L33 45 Z M50 0 L62 8 L50 16 L38 8 Z M98 38 L88 46 L78 38 L86 24 Z M2 38 L12 46 L22 38 L14 24 Z M80 88 L68 86 L70 74 L84 74 Z M20 88 L32 86 L30 74 L16 74 Z',
        '#24353c',
      ),
  },
  {
    m: 0.46,
    name: 'Cat',
    note: 'Head and body, without the tail.',
    art:
      p('M10 98 C6 60 22 46 34 42 L30 14 L44 24 H58 L72 14 L70 44 C88 56 92 80 88 98 Z', '#e0964a') +
      c(43, 36, 3, '#24353c') +
      c(59, 36, 3, '#24353c') +
      p('M48 43 H54 L51 47 Z', '#b5503c') +
      l('M22 98 V80 M76 98 V80', '#b8702f', 3),
  },
  {
    m: 1.7,
    name: 'Person',
    note: 'Halfway, roughly, between an atom and the Sun.',
    art:
      c(50, 9, 8, '#c98f68') +
      p(
        'M38 20 H62 C68 20 69 26 69 32 V54 H63 V34 H61 L60 98 H52 V60 H48 V98 H40 L39 34 H37 V54 H31 V32 C31 26 32 20 38 20 Z',
        '#1f7f86',
      ),
  },
  {
    m: 5.5,
    name: 'Giraffe',
    note: 'The tallest animal alive.',
    art:
      p(
        'M62 4 L78 10 L77 17 L68 17 L58 54 L56 98 H50 L49 70 H31 L30 98 H24 L22 60 C22 52 28 49 36 49 H48 L58 10 Z',
        '#e3b053',
      ) +
      p(
        'M58 24 L63 25 L61 31 L57 30 Z M55 38 L60 39 L58 46 L53 44 Z M28 53 L36 53 L35 60 L28 60 Z M40 55 L47 54 L47 62 L41 62 Z',
        '#a8672e',
      ),
  },
  {
    m: 30,
    name: 'Blue whale',
    note: 'The largest animal that has ever lived.',
    art:
      p(
        'M2 52 C10 34 40 30 62 38 C76 43 84 46 88 44 L86 30 L93 36 L100 33 L97 46 C92 58 80 60 68 64 C40 74 8 70 2 52 Z',
        '#4a7f9c',
      ) +
      p('M4 56 C18 64 40 66 58 62 C40 73 12 71 4 56 Z', '#cfdfe4') +
      c(17, 50, 1.6, '#17323a'),
  },
  {
    m: 330,
    name: 'Eiffel Tower',
    note: 'In summer the warm iron makes it a little taller.',
    art:
      p('M49 0 H51 L55 40 L60 62 L72 98 H60 C58 84 42 84 40 98 H28 L40 62 L45 40 Z', '#7d6247') +
      p('M46 66 H54 L57 78 H43 Z M47 44 H53 L55 58 H45 Z', '#f0e8d8'),
  },
  {
    m: 830,
    name: 'Burj Khalifa',
    note: 'The tallest building in the world, in Dubai.',
    art:
      p(
        'M49.500 0 H50.500 L52 20 L55 22 V40 L58 42 V62 L62 64 V80 L66 82 V100 H34 V74 L38 72 V52 L42 50 V32 L46 30 V14 L49 12 Z',
        '#9fb4bf',
      ) + l('M50 14 V98 M42 54 V98 M58 66 V98', '#7c929e', 1.5),
  },
  {
    m: 8849,
    name: 'Mount Everest',
    note: 'Its height above the sea, 8,849 metres.',
    art:
      p('M0 98 L34 36 L44 46 L58 8 L74 44 L82 38 L100 98 Z', '#6f8792') +
      p('M58 8 L70 35 L62 30 L56 40 L49 32 Z M34 36 L42 45 L36 50 L31 44 Z', '#fbfcfb'),
  },
  {
    m: 42000,
    name: 'Marathon',
    note: 'A run of 42.195 kilometres.',
    art:
      l('M4 90 C40 90 20 60 50 56 C84 52 60 20 96 10', '#d9542f', 5) +
      c(4, 90, 4, '#17323a') +
      c(96, 10, 4, '#17323a'),
  },
  {
    m: 1.4e6,
    name: 'Morocco, end to end',
    note: 'About 1,400 kilometres from Tangier to its southern coast.',
    art: l('M66 4 C52 24 34 34 28 50 C24 66 12 78 4 96', '#c1444a', 8) + c(66, 5, 5, '#17323a'),
  },
  {
    m: 3.47e6,
    name: 'Moon',
    note: 'About a quarter as wide as the Earth.',
    art:
      c(50, 50, 50, '#cfd2cd') +
      c(34, 34, 12, '#b5b9b4') +
      c(60, 28, 7, '#b5b9b4') +
      c(64, 60, 15, '#b5b9b4') +
      c(32, 68, 8, '#b5b9b4'),
  },
  {
    m: 1.27e7,
    name: 'Earth',
    note: 'Our home, 12,742 kilometres across.',
    art:
      c(50, 50, 50, '#4f9fc4') +
      p(
        'M30 12 C44 8 54 14 50 24 C46 34 38 32 36 42 C30 44 18 38 16 30 C20 22 24 16 30 12 Z M40 50 C54 48 60 58 56 68 C52 78 46 90 40 86 C36 76 32 58 40 50 Z M66 26 C78 22 90 34 92 48 C92 60 82 62 78 54 C74 46 62 40 66 26 Z',
        '#5f9e5c',
      ) +
      p(
        'M34 3 C44 -1 56 -1 66 3 C56 7 44 7 34 3 Z M34 97 C44 101 56 101 66 97 C56 93 44 93 34 97 Z',
        '#fbfcfb',
      ),
  },
  {
    m: 1.43e8,
    name: 'Jupiter',
    note: 'Eleven Earths side by side would fit across it.',
    art:
      planet(
        '#dcb88f',
        [
          [12, 8, '#b98560'],
          [28, 10, '#efdcc0'],
          [44, 12, '#b98560'],
          [64, 7, '#efdcc0'],
          [78, 9, '#c6946c'],
        ],
        'jup',
      ) + `<ellipse cx="66" cy="66" rx="11" ry="6" fill="#c2563c"/>`,
  },
  {
    m: 7.7e8,
    name: 'Distance to the Moon and back',
    note: 'Light needs about two and a half seconds.',
    art: l('M6 50 H94', '#8fa3ad', 1.2) + c(4, 50, 1.6, '#4f9fc4') + c(95, 50, 0.6, '#cfd2cd'),
  },
  {
    m: 1.39e9,
    name: 'Sun',
    note: 'Over a hundred Earths wide.',
    art: c(50, 50, 50, '#f2b33d') + c(50, 50, 42, '#f7c75c'),
  },
  {
    m: 1.06e12,
    name: 'Betelgeuse',
    note: 'A red giant in Orion. In place of the Sun, it would swallow Mars.',
    art: c(50, 50, 50, '#d9614a') + c(50, 50, 38, '#e67a55') + c(40, 38, 14, '#ef9468'),
  },
  {
    m: 9e12,
    name: 'Orbit of Neptune',
    note: 'Sunlight takes four hours to get there.',
    art:
      [50, 32, 16, 9].map((r) => c(50, 50, r - 0.5, 'none', 'stroke="#8fa3ad" stroke-width=".7"')).join('') +
      c(50, 50, 1.4, '#f2b33d') +
      c(99, 50, 1, '#4668b8'),
  },
  {
    m: 9.46e15,
    name: 'One light-year',
    note: 'The distance light covers in a year.',
    art: l('M2 50 H98 M90 44 L98 50 L90 56 M2 42 V58', '#e0a93d', 2),
  },
  {
    m: 4e16,
    name: 'Way to the nearest star',
    note: 'Proxima Centauri is 4.2 light-years away.',
    art: l('M8 70 L92 30', '#8fa3ad', 0.9) + c(6, 71, 3, '#f2b33d') + c(94, 29, 2, '#d9614a'),
  },
  {
    m: 2.3e17,
    name: 'Orion Nebula',
    note: 'A cloud where new stars are being born.',
    art:
      cells(22, 20, ['#c97b8f', '#b8657c', '#8d6f9e', '#d99a8a']) +
      c(50, 48, 3, '#fff') +
      c(56, 54, 2, '#fff') +
      c(44, 56, 2, '#fff'),
  },
  {
    m: 9.5e20,
    name: 'Milky Way',
    note: 'Our galaxy, about 100,000 light-years across.',
    art: spiral('#8fa9cf', '#c3cfe4'),
  },
  {
    m: 2.4e22,
    name: 'Way to Andromeda',
    note: 'The nearest large galaxy is 2.5 million light-years away.',
    art:
      l('M8 60 L90 36', '#8fa3ad', 0.8) +
      `<ellipse cx="6" cy="61" rx="4" ry="1.6" fill="#8fa9cf"/><ellipse cx="93" cy="35" rx="6" ry="2.2" fill="#d9b48f"/>`,
  },
  {
    m: 5e24,
    name: 'Laniakea',
    note: 'The group of galaxies we belong to, with around 100,000 of them.',
    art:
      l(
        'M50 50 C30 40 20 20 6 14 M50 50 C70 38 76 16 94 12 M50 50 C36 62 24 80 10 88 M50 50 C62 66 80 72 92 90 M50 50 C48 30 54 14 50 2 M50 50 C50 70 46 84 52 98',
        '#d9a35c',
        2,
      ) + cells(40, 2, ['#f2d9a0', '#e8b974']),
  },
  {
    m: 8.8e26,
    name: 'Observable universe',
    note: 'Everything whose light has had time to reach us.',
    art: c(50, 50, 50, '#1d2b45') + cells(120, 1.6, ['#f2d9a0', '#9fb8e0', '#e09a8a', '#ffffff']),
  },
];
