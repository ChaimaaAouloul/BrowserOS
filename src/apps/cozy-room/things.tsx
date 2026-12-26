import type { ReactNode } from 'react';

export type Kind =
  | 'sofa'
  | 'bed'
  | 'desk'
  | 'shelf'
  | 'fire'
  | 'lamp'
  | 'plant'
  | 'cactus'
  | 'rug'
  | 'picture'
  | 'radio'
  | 'cat'
  | 'clock'
  | 'lights'
  | 'table'
  | 'beanbag';
export interface Item {
  id: string;
  kind: Kind;
  x: number;
  y: number;
  flip?: boolean;
  color: number;
  on?: boolean;
  file?: string;
}
export interface Look {
  c: string;
  on: boolean;
  time: Date;
  pic?: string;
  still: boolean;
}
export const TONES = ['#c8644a', '#4c7f86', '#7f9a5a', '#e0ab4c', '#8a6a9c', '#c98f8f', '#55646e', '#e9dcc3'];
const W = '#8d5f3f';
const WD = '#6e4730';
const r = (x: number, y: number, w: number, h: number, f: string, rx = 0) => (
  <rect x={x} y={y} width={w} height={h} fill={f} rx={rx} />
);

/** Drawn with the origin at the bottom centre; `w` and `h` are used for dragging and clicking. */
export const KINDS: Record<
  Kind,
  { name: string; w: number; h: number; wall?: boolean; act?: string; draw: (l: Look) => ReactNode }
> = {
  rug: {
    name: 'Rug',
    w: 340,
    h: 70,
    draw: ({ c }) => (
      <>
        <ellipse cx="0" cy="-35" rx="170" ry="35" fill={c} />
        <ellipse cx="0" cy="-35" rx="145" ry="28" fill="none" stroke="#fbf3e2" strokeWidth="5" />
        <ellipse cx="0" cy="-35" rx="90" ry="16" fill="#fbf3e2" opacity=".35" />
      </>
    ),
  },
  sofa: {
    name: 'Sofa',
    w: 270,
    h: 130,
    draw: ({ c }) => (
      <>
        {r(-115, -12, 14, 12, WD)}
        {r(101, -12, 14, 12, WD)}
        {r(-118, -128, 236, 90, c, 26)}
        <path d="M-118 -84 h236 v46 h-236 z" fill="#000" opacity=".1" />
        {r(-100, -72, 98, 36, c, 12)}
        {r(2, -72, 98, 36, c, 12)}
        <path
          d="M-96 -72 h90 M6 -72 h90"
          stroke="#fff"
          strokeOpacity=".25"
          strokeWidth="3"
          strokeLinecap="round"
        />
        {r(-118, -44, 236, 34, c, 8)}
        <path d="M-118 -44 h236 v12 h-236 z" fill="#000" opacity=".12" />
        {r(-135, -88, 36, 78, c, 16)}
        {r(99, -88, 36, 78, c, 16)}
        <rect
          x="-88"
          y="-112"
          width="46"
          height="46"
          rx="10"
          fill="#f3e2bd"
          transform="rotate(-10 -65 -89)"
        />
      </>
    ),
  },
  beanbag: {
    name: 'Beanbag',
    w: 130,
    h: 96,
    draw: ({ c }) => (
      <>
        <path d="M-62 -18 C-66 -60 -40 -96 -8 -94 C34 -92 66 -56 64 -20 C62 0 -58 2 -62 -18 Z" fill={c} />
        <path
          d="M-40 -46 C-22 -34 18 -32 42 -48"
          fill="none"
          stroke="#000"
          strokeOpacity=".18"
          strokeWidth="4"
          strokeLinecap="round"
        />
      </>
    ),
  },
  bed: {
    name: 'Bed',
    w: 330,
    h: 150,
    draw: ({ c }) => (
      <>
        {r(-165, -150, 20, 150, W, 6)}
        {r(147, -84, 18, 84, W, 6)}
        {r(-150, -44, 300, 26, WD, 4)}
        {r(-146, -78, 294, 40, '#f8f1e2', 12)}
        {r(-140, -100, 78, 32, '#ffffff', 14)}
        <path d="M-50 -84 H138 C146 -84 149 -78 149 -70 V-34 H-50 Z" fill={c} />
        <path d="M-50 -84 H-26 V-34 H-50 Z" fill="#fff" opacity=".35" />
      </>
    ),
  },
  desk: {
    name: 'Desk',
    w: 230,
    h: 176,
    draw: ({ c }) => (
      <>
        {r(-112, -92, 224, 12, W, 3)}
        {r(-104, -80, 10, 80, WD)}
        {r(94, -80, 10, 80, WD)}
        {r(38, -80, 56, 46, W, 2)}
        <circle cx="66" cy="-57" r="3.500" fill="#e9c46a" />
        {r(-52, -160, 96, 60, '#24353c', 5)}
        {r(-47, -155, 86, 50, '#a9cfd3', 2)}
        <path d="M-47 -122 l24 -16 20 14 18 -12 24 18 v13 h-86 z" fill="#4c7f86" />
        {r(-10, -100, 12, 8, '#24353c')}
        {r(70, -112, 18, 20, c, 3)}
        <path d="M88 -108 c9 0 9 11 0 11" fill="none" stroke={c} strokeWidth="3.500" />
      </>
    ),
  },
  table: {
    name: 'Coffee table',
    w: 160,
    h: 86,
    draw: ({ c }) => (
      <>
        <ellipse cx="0" cy="-48" rx="80" ry="12" fill={W} />
        <path d="M-52 -42 L-60 0 M52 -42 L60 0" stroke={WD} strokeWidth="8" strokeLinecap="round" />
        {r(-34, -66, 48, 8, c, 1)}
        {r(-30, -74, 42, 8, '#f3e2bd', 1)}
        {r(32, -72, 18, 20, '#fbf6ea', 3)}
        <path
          d="M37 -78 c-3 -5 4 -7 1 -12 M45 -78 c-3 -5 4 -7 1 -12"
          fill="none"
          stroke="#fff"
          strokeOpacity=".7"
          strokeWidth="2"
          strokeLinecap="round"
        />
      </>
    ),
  },
  shelf: {
    name: 'Bookshelf',
    w: 150,
    h: 250,
    act: 'Open the reader',
    draw: ({ c }) => (
      <>
        {r(-75, -250, 150, 250, W, 4)}
        {[-240, -164, -88].map((y, k) => (
          <g key={y}>
            {r(-65, y, 130, 66, WD)}
            {[...'abcdefgh'].map((_, i) =>
              k === 1 && i > 4 ? null : (
                <rect
                  key={i}
                  x={-61 + i * 14}
                  y={y + 14 + ((i * 7 + k * 5) % 16)}
                  width="12"
                  height={52 - ((i * 7 + k * 5) % 16)}
                  fill={[c, '#e9dcc3', '#4c7f86', '#e0ab4c', '#7f9a5a', '#c8644a'][(i + k * 2) % 6]}
                />
              ),
            )}
          </g>
        ))}
        <path
          d="M22 -98 c-2 -20 -14 -20 -12 -8 M24 -98 c0 -24 14 -26 14 -12 M24 -98 c6 -14 20 -10 16 0"
          fill="none"
          stroke="#7f9a5a"
          strokeWidth="4"
          strokeLinecap="round"
        />
        {r(14, -112, 24, 14, '#f3e2bd', 2)}
      </>
    ),
  },
  fire: {
    name: 'Fireplace',
    w: 220,
    h: 210,
    act: 'Light or put out',
    draw: ({ c, on, still }) => (
      <>
        {r(-112, -210, 224, 18, WD, 3)}
        {r(-100, -192, 200, 192, c, 2)}
        <path
          d="M-100 -160 h200 M-100 -128 h40 M60 -128 h40 M-100 -96 h40 M60 -96 h40 M-100 -64 h40 M60 -64 h40 M-100 -32 h40 M60 -32 h40 M-60 -192 v32 M0 -192 v32 M60 -192 v32 M-80 -160 v32 M80 -160 v32 M-80 -96 v32 M80 -96 v32"
          stroke="#000"
          strokeOpacity=".16"
          strokeWidth="3"
        />
        <path d="M-60 0 V-94 C-60 -128 60 -128 60 -94 V0 Z" fill="#1c1716" />
        {on && (
          <g className={still ? '' : 'cozy-flame'}>
            <path
              d="M-34 -16 C-46 -52 -16 -58 -18 -92 C8 -76 8 -56 14 -50 C16 -60 22 -66 24 -72 C44 -46 42 -24 32 -16 Z"
              fill="#e8743c"
            />
            <path d="M-16 -16 C-24 -38 -4 -44 -2 -62 C14 -48 22 -30 16 -16 Z" fill="#f7c75c" />
          </g>
        )}
        <path d="M-38 -9 L36 -17 M-36 -17 L38 -9" stroke="#5a3a28" strokeWidth="11" strokeLinecap="round" />
        {r(-82, -238, 12, 28, '#f3e2bd', 2)}
        {r(54, -232, 26, 22, '#4c7f86', 4)}
      </>
    ),
  },
  lamp: {
    name: 'Floor lamp',
    w: 84,
    h: 230,
    act: 'Switch',
    draw: ({ c, on }) => (
      <>
        <ellipse cx="0" cy="-5" rx="28" ry="6" fill="#24353c" />
        {r(-3, -170, 6, 166, '#24353c')}
        <path d="M-24 -228 H24 L42 -166 H-42 Z" fill={on ? '#ffe2a0' : c} />
        <path d="M-24 -228 H24 L42 -166 H-42 Z" fill={c} opacity={on ? 0.35 : 0} />
      </>
    ),
  },
  plant: {
    name: 'Big plant',
    w: 120,
    h: 190,
    draw: ({ c }) => (
      <>
        <path
          d="M0 -50 C-4 -110 -12 -130 -30 -160 M0 -50 C2 -110 14 -140 34 -172 M0 -50 C-10 -90 -30 -100 -52 -108 M0 -50 C10 -90 34 -104 54 -112"
          fill="none"
          stroke="#4d6b3a"
          strokeWidth="5"
        />
        {[
          [-34, -168, -30],
          [38, -180, 30],
          [-56, -112, -65],
          [58, -116, 65],
          [-8, -140, -8],
          [16, -118, 20],
        ].map(([x, y, a]) => (
          <path
            key={x}
            d="M0 26 C-22 8 -18 -20 0 -34 C18 -20 22 8 0 26 Z"
            transform={`translate(${x} ${y}) rotate(${a})`}
            fill={y < -150 ? '#6d9150' : '#5d8245'}
          />
        ))}
        <path d="M-32 -56 H32 L24 0 H-24 Z" fill={c} />
        {r(-35, -60, 70, 12, c, 3)}
        <path d="M-32 -48 h64 l-1 7 h-62 z" fill="#000" opacity=".15" />
      </>
    ),
  },
  cactus: {
    name: 'Cactus',
    w: 70,
    h: 104,
    draw: ({ c }) => (
      <>
        {r(-11, -98, 22, 70, '#5d8b52', 11)}
        <path
          d="M-10 -56 h-10 v-16 M10 -48 h12 v-20"
          fill="none"
          stroke="#5d8b52"
          strokeWidth="10"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="0" cy="-98" r="6" fill="#e08a9a" />
        <path d="M-22 -34 H22 L17 0 H-17 Z" fill={c} />
      </>
    ),
  },
  radio: {
    name: 'Radio',
    w: 104,
    h: 92,
    act: 'Open Music',
    draw: ({ c }) => (
      <>
        <path d="M22 -66 L44 -92" stroke="#24353c" strokeWidth="3" strokeLinecap="round" />
        {r(-50, -66, 100, 62, c, 10)}
        <circle cx="-20" cy="-35" r="20" fill="#24353c" />
        <circle cx="-20" cy="-35" r="7" fill="#fbf3e2" opacity=".6" />
        {r(10, -56, 30, 12, '#fbf3e2', 2)}
        <circle cx="16" cy="-24" r="6" fill="#fbf3e2" />
        <circle cx="34" cy="-24" r="6" fill="#fbf3e2" />
      </>
    ),
  },
  cat: {
    name: 'Cat',
    w: 110,
    h: 70,
    act: 'Stroke',
    draw: ({ c, on, still }) => (
      <g className={still ? '' : 'cozy-breathe'}>
        <path d="M-48 0 C-58 -40 -10 -58 24 -40 C52 -28 52 0 42 0 Z" fill={c} />
        <path d="M44 -4 C58 -4 60 -26 44 -28" fill="none" stroke={c} strokeWidth="9" strokeLinecap="round" />
        <circle cx="-34" cy="-26" r="22" fill={c} />
        <path d="M-54 -36 L-52 -58 L-38 -46 Z M-30 -46 L-16 -58 L-14 -36 Z" fill={c} />
        <path
          d={on ? 'M-45 -27 q4 -6 8 0 M-31 -27 q4 -6 8 0' : 'M-45 -28 q4 5 8 0 M-31 -28 q4 5 8 0'}
          fill="none"
          stroke="#24201c"
          strokeWidth="2.400"
          strokeLinecap="round"
        />
        <path d="M-36 -20 h4 l-2 3 z" fill="#24201c" />
        {on && (
          <path
            d="M0 -66 c-6 -10 -18 -2 -8 7 l8 7 8 -7 c10 -9 -2 -17 -8 -7z"
            fill="#d9614a"
            className="anim-pop"
          />
        )}
      </g>
    ),
  },
  picture: {
    name: 'Picture',
    w: 150,
    h: 116,
    wall: true,
    act: 'Choose a picture',
    draw: ({ c, pic }) => (
      <>
        {r(-75, -116, 150, 116, c, 3)}
        {r(-66, -107, 132, 98, '#fbf6ea')}
        {pic ? (
          <image href={pic} x="-62" y="-103" width="124" height="90" preserveAspectRatio="xMidYMid slice" />
        ) : (
          <>
            {r(-62, -103, 124, 90, '#cfe3e0')}
            <circle cx="28" cy="-78" r="12" fill="#f0b65c" />
            <path d="M-62 -13 V-44 L-28 -72 L4 -40 L24 -54 L62 -26 V-13 Z" fill="#4c7f86" />
          </>
        )}
      </>
    ),
  },
  clock: {
    name: 'Wall clock',
    w: 84,
    h: 84,
    wall: true,
    act: 'Open Clock',
    draw: ({ c, time }) => (
      <g transform="translate(0 -42)">
        <circle r="42" fill={c} />
        <circle r="34" fill="#fbf6ea" />
        {[0, 90, 180, 270].map((a) => (
          <path key={a} d="M0 -31 V-25" stroke="#24353c" strokeWidth="3" transform={`rotate(${a})`} />
        ))}
        <path
          d="M0 4 V-17"
          stroke="#24353c"
          strokeWidth="5"
          strokeLinecap="round"
          transform={`rotate(${(time.getHours() % 12) * 30 + time.getMinutes() / 2})`}
        />
        <path
          d="M0 5 V-26"
          stroke="#24353c"
          strokeWidth="3"
          strokeLinecap="round"
          transform={`rotate(${time.getMinutes() * 6})`}
        />
      </g>
    ),
  },
  lights: {
    name: 'String lights',
    w: 420,
    h: 60,
    wall: true,
    act: 'Switch',
    draw: ({ on }) => (
      <>
        <path
          d="M-210 -58 Q-140 -6 -70 -46 T70 -46 T210 -58"
          fill="none"
          stroke="#3b3029"
          strokeWidth="2.500"
        />
        {[-190, -155, -120, -85, -50, -15, 20, 55, 90, 125, 160, 195].map((x, i) => {
          const y = [-46, -30, -27, -39, -55, -66, -64, -52, -36, -29, -36, -50][i] + 4;
          return (
            <g key={x}>
              {on && <circle cx={x} cy={y + 6} r="15" fill="#ffd98a" opacity=".28" />}
              <ellipse cx={x} cy={y + 6} rx="5" ry="7.500" fill={on ? '#ffe7a8' : '#cdbf9d'} />
            </g>
          );
        })}
      </>
    ),
  },
};
