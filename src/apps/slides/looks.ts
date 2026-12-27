import { ahead } from '@/i18n';
import { cleanPage, fitText, type Item } from '@/lib/page';
import type { Placed, Slide as Base } from '@/lib/pptx';
import { uid } from '@/os/util';
import { OUTLINES, TEXTS, type Layout } from './texts';

export interface Slide extends Base {
  /** Shown in the strong colours of the look: titles and chapters. */
  strong?: boolean;
  /** The background was chosen by hand and stays when the look changes. */
  own?: boolean;
}
export type Move = 'None' | 'Fade' | 'Push';
export const MOVES: Move[] = ['None', 'Fade', 'Push'];
export interface Deck {
  w: number;
  h: number;
  look: string;
  move: Move;
  slides: Slide[];
}
export interface Look {
  bg: string;
  ink: string;
  soft: string;
  accent: string;
  /** Text on the accent colour. */
  on: string;
  font: string;
}
export const LOOKS: Record<string, Look> = {
  Harbour: {
    bg: '#f7f2e6',
    ink: '#1c2a31',
    soft: '#55646a',
    accent: '#0d6a6e',
    on: '#ffffff',
    font: 'Onest',
  },
  Paper: {
    bg: '#ffffff',
    ink: '#22262a',
    soft: '#5f6970',
    accent: '#b4522b',
    on: '#ffffff',
    font: 'Classic',
  },
  Lantern: {
    bg: '#1d2230',
    ink: '#f7e8c6',
    soft: '#b9b3a2',
    accent: '#e8a33c',
    on: '#1d2230',
    font: 'Grotesk',
  },
  Meadow: { bg: '#eef4e6', ink: '#23372a', soft: '#50634f', accent: '#38734a', on: '#ffffff', font: 'Round' },
  Signal: { bg: '#0f1a20', ink: '#eaf3f2', soft: '#9db3b5', accent: '#f25c3b', on: '#0f1a20', font: 'Tech' },
  Orchard: {
    bg: '#fbeeea',
    ink: '#3b2430',
    soft: '#7d5d66',
    accent: '#a83a5c',
    on: '#ffffff',
    font: 'Round',
  },
};
export const W = 1280;
export const H = 720;
const M = 96;

type Part = Partial<Item> & Pick<Item, 'kind' | 'x' | 'y' | 'w'>;
const title = (text: string): Part => ({
  kind: 'text',
  role: 'ink',
  bold: true,
  x: M,
  y: 76,
  w: W - 2 * M,
  size: 56,
  text,
});
const list = (text: string, x = M, w = W - 2 * M): Part => ({
  kind: 'text',
  role: 'ink',
  list: true,
  x,
  y: 212,
  w,
  size: 40,
  text,
});

/** What each kind of slide holds. The texts say what could go there. */
const PARTS: Record<Layout, (a: string, b: string, c: string) => Part[]> = {
  Title: (a, b) => [
    { kind: 'rect', role: 'ink', x: M, y: 212, w: 96, h: 10 },
    { kind: 'text', role: 'ink', bold: true, x: M, y: 250, w: 1010, size: 88, text: a },
    { kind: 'text', role: 'soft', x: M, y: 560, w: 1010, size: 34, text: b },
  ],
  Text: (a, b) => [title(a), list(b)],
  'Two columns': (a, b, c) => [
    title(a),
    list(b, M, 510),
    { kind: 'rect', role: 'soft', x: W / 2 - 1, y: 212, w: 2, h: 380 },
    list(c, W / 2 + 34, 510),
  ],
  Picture: (a, b) => [
    { ...title(a), w: 500 },
    { kind: 'text', role: 'soft', x: M, y: 260, w: 460, size: 32, text: b },
    { kind: 'rect', role: 'accent', x: W / 2, y: 0, w: W / 2, h: H },
  ],
  Number: (a, b) => [
    { kind: 'text', role: 'accent', bold: true, x: M, y: 170, w: W - 2 * M, size: 230, text: a },
    { kind: 'text', role: 'ink', x: M, y: 470, w: 860, size: 40, text: b },
  ],
  Quote: (a, b) => [
    { kind: 'rect', role: 'accent', x: M, y: 190, w: 10, h: 300 },
    { kind: 'text', role: 'ink', x: M + 60, y: 190, w: 960, size: 60, text: a },
    { kind: 'text', role: 'soft', x: M + 60, y: 540, w: 960, size: 32, text: b },
  ],
  Chapter: (a) => [{ kind: 'text', role: 'ink', bold: true, x: M, y: 290, w: W - 2 * M, size: 96, text: a }],
  Empty: () => [],
};
export const LAYOUTS = Object.keys(PARTS) as Layout[];

const colorOf = (l: Look, strong: boolean | undefined, role: NonNullable<Item['role']>) =>
  strong ? (role === 'accent' ? l.ink : l.on) : l[role];
/** The colour of the look first, then colours that stay apart from each other. */
export const chartColors = (l: Look, strong?: boolean) => [
  strong ? l.on : l.accent,
  ...['#e8973f', '#5b8fb0', '#7fa65a', '#c8623a', '#8a74b0', '#d9b44a', '#7b8a90'].filter(
    (c) => c !== l.accent,
  ),
];
/** The slide in the colours of a look. Anything changed by hand stays. */
export function dress(s: Slide, look: string, from?: string): Slide {
  const l = LOOKS[look];
  const before = from && LOOKS[from].font;
  return {
    ...s,
    bg: s.own ? s.bg : s.strong ? l.accent : l.bg,
    items: s.items.map((i) =>
      fitText({
        ...i,
        color: i.role ? colorOf(l, s.strong, i.role) : i.color,
        chart:
          i.chart && i.role && from
            ? {
                ...i.chart,
                // Only the colour that came from the look changes.
                colors: i.chart.colors.map((c) =>
                  c === chartColors(LOOKS[from], s.strong)[0] ? chartColors(l, s.strong)[0] : c,
                ),
              }
            : i.chart,
        font:
          (i.kind === 'text' || i.kind === 'chart') && i.role && (!i.font || i.font === before)
            ? l.font
            : i.font,
      }),
    ),
  };
}
export function makeSlide(layout: Layout, look: string, a?: string, b?: string, c?: string): Slide {
  const t = TEXTS[layout];
  return dress(
    {
      id: uid(),
      w: W,
      h: H,
      bg: '#ffffff',
      notes: '',
      strong: layout === 'Title' || layout === 'Chapter',
      items: PARTS[layout](a ?? t[0], b ?? t[1], c ?? t[2]).map((i) => ({
        h: 0,
        angle: 0,
        color: '#000000',
        // Numbers have no direction of their own: they start on the side where reading starts.
        ...(i.kind === 'text' && ahead < 0 ? { align: 'right' as const } : {}),
        ...i,
        id: uid(),
        x: ahead < 0 ? W - i.x - i.w : i.x,
      })),
    },
    look,
  );
}
export const makeDeck = (outline: string, look: string): Deck => ({
  w: W,
  h: H,
  look,
  move: 'Fade',
  slides: OUTLINES[outline].map((o) => {
    const [layout, texts] = Object.entries(o)[0];
    return makeSlide(layout as Layout, look, ...texts);
  }),
});

/** A text from PowerPoint, made as small as its box needs with our fonts, and put at its place in the box. */
export function settleText({ box, ...i }: Placed): Item {
  let t = fitText(i);
  if (!box) return t;
  for (let n = 0; n < 8 && t.h > box.h * 1.04 && t.size! > 8; n++)
    t = fitText({ ...t, size: t.size! * 0.95 });
  const free = box.h - t.h;
  return { ...t, y: t.y + (box.anchor === 'ctr' ? free / 2 : box.anchor === 'b' ? free : 0) };
}
export function cleanDeck(raw: unknown): Deck {
  const d = raw as Partial<Deck> | null;
  const slides = (Array.isArray(d?.slides) ? d.slides : []).flatMap((s): Slide[] => {
    const p = cleanPage(s);
    return p
      ? [
          {
            ...p,
            id: uid(),
            notes: typeof s.notes === 'string' ? s.notes : '',
            strong: !!s.strong,
            own: !!s.own,
          },
        ]
      : [];
  });
  if (!slides.length) throw new Error('This is not a BrowserOS presentation.');
  return {
    w: slides[0].w,
    h: slides[0].h,
    look: Object.hasOwn(LOOKS, d!.look ?? '') ? d!.look! : 'Harbour',
    move: MOVES.includes(d!.move!) ? d!.move! : 'Fade',
    slides,
  };
}
