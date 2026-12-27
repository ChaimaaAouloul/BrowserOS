import { textDir, uid } from '@/os/util';
import { chartItems, cleanChart, type ChartData } from './chart';
import { isPath } from './shapes';

/** Pages made of texts, shapes and pictures: posters and slides. */
export interface Item {
  id: string;
  kind: 'text' | 'rect' | 'circle' | 'image' | 'chart';
  /** Top left corner and size, in page units. */
  x: number;
  y: number;
  w: number;
  h: number;
  color: string;
  angle: number;
  text?: string;
  font?: string;
  size?: number;
  bold?: boolean;
  align?: 'left' | 'center' | 'right';
  /** Data URL: the poster file stays complete on its own. */
  src?: string;
  round?: number;
  /** Numbers of a chart. Its own colour is the one of the words. */
  chart?: ChartData;
  /** Outline of a rectangle that is something else: an arrow, a star. See shapes.ts. */
  path?: string;
  /** Every line of the text starts with a dot. */
  list?: boolean;
  /** Follows the colours of the presentation until a colour is chosen by hand. */
  role?: 'ink' | 'soft' | 'accent';
}
type Loose = Omit<Item, 'id'>;
export interface Page {
  w: number;
  h: number;
  bg: string;
  items: Item[];
}
export const FONTS: Record<string, string> = {
  Onest: "'Onest Variable', 'Vazirmatn Variable', sans-serif",
  Grotesk: "'Space Grotesk Variable', 'Vazirmatn Variable', sans-serif",
  Round: "'Nunito Variable', 'Vazirmatn Variable', sans-serif",
  Tech: "'Chakra Petch', 'Vazirmatn Variable', sans-serif",
  Classic: "Georgia, 'Times New Roman', serif",
  Pixel: "'Pixelify Sans Variable', monospace",
  Terminal: 'VT323, monospace',
};
export const fontOf = (i: Loose) =>
  `${i.bold ? 700 : 400} ${i.size}px ${FONTS[i.font ?? 'Onest'] ?? FONTS.Onest}`;
/** Room for the dot in front of a line of a list. */
export const indentOf = (i: Loose) => (i.list ? i.size! * 0.85 : 0);
export function wrapText(g: CanvasRenderingContext2D, i: Loose): { text: string; first: boolean }[] {
  g.font = fontOf(i);
  const width = i.w - indentOf(i);
  return (i.text ?? '').split('\n').flatMap((p) => {
    const out: string[] = [];
    let line = '';
    for (const word of p.split(' ')) {
      const t = line ? `${line} ${word}` : word;
      if (line && g.measureText(t).width > width) (out.push(line), (line = word));
      else line = t;
    }
    return [...out, line].map((text, n) => ({ text, first: !n && !!p.trim() }));
  });
}
/** Height of a line, in letter sizes. The points of a list stand further apart. */
export const lineOf = (i: Loose) => (i.list ? 1.45 : 1.12);
export function drawPage(
  g: CanvasRenderingContext2D,
  p: Page,
  k: number,
  images: Map<string, HTMLImageElement>,
  /** An item that is being edited on top of the page. */
  skip?: string | null,
): void {
  g.save();
  g.scale(k, k);
  g.fillStyle = p.bg;
  g.fillRect(0, 0, p.w, p.h);
  const draw = (i: Loose & { id?: string }) => {
    if (skip && i.id === skip) return;
    g.save();
    g.translate(i.x + i.w / 2, i.y + i.h / 2);
    g.rotate((i.angle * Math.PI) / 180);
    g.translate(-i.w / 2, -i.h / 2);
    g.fillStyle = i.color;
    if (i.kind === 'chart') {
      if (i.chart) chartItems(i.chart, { x: 0, y: 0, w: i.w, h: i.h }, i.color, i.font).forEach(draw);
    } else if (i.kind === 'text') {
      const align = alignOf(i);
      g.direction = textDir(i.text);
      g.textAlign = align;
      g.textBaseline = 'alphabetic';
      const rtl = g.direction === 'rtl';
      const dot = indentOf(i);
      // The lines share what is left beside the dots.
      const from = rtl ? 0 : dot;
      const x = align === 'center' ? from + (i.w - dot) / 2 : align === 'right' ? from + i.w - dot : from;
      wrapText(g, i).forEach((l, n) => {
        const y = i.size! * (lineOf(i) / 2 + 0.3 + n * lineOf(i));
        g.fillText(l.text, x, y);
        if (!dot || !l.first) return;
        g.beginPath();
        g.arc(rtl ? i.w - i.size! * 0.3 : i.size! * 0.3, y - i.size! * 0.32, i.size! * 0.1, 0, 7);
        g.fill();
      });
    } else {
      if (i.kind === 'rect' && i.path) {
        g.scale(i.w / 1000, i.h / 1000);
        g.fill(new Path2D(i.path));
        g.restore();
        return;
      }
      g.beginPath();
      if (i.kind === 'circle') g.ellipse(i.w / 2, i.h / 2, i.w / 2, i.h / 2, 0, 0, 7);
      else g.roundRect(0, 0, i.w, i.h, (Math.min(i.w, i.h) / 2) * ((i.round ?? 0) / 100));
      const img = i.src && images.get(i.src);
      if (i.kind === 'image' && img) {
        g.clip();
        const s = Math.max(i.w / img.naturalWidth, i.h / img.naturalHeight);
        const [w, h] = [img.naturalWidth * s, img.naturalHeight * s];
        g.imageSmoothingQuality = 'high';
        g.drawImage(img, (i.w - w) / 2, (i.h - h) / 2, w, h);
      } else g.fill();
    }
    g.restore();
  };
  p.items.forEach(draw);
  g.restore();
}
/** Arabic and Hebrew start on the right unless an alignment was chosen. */
export const alignOf = (i: Pick<Item, 'align' | 'text'>) =>
  i.align ?? (textDir(i.text) === 'rtl' ? 'right' : 'left');

let ruler: CanvasRenderingContext2D | null = null;
/** Text boxes are as tall as their text. */
export const fitText = (i: Item): Item => {
  if (i.kind !== 'text') return i;
  ruler ??= document.createElement('canvas').getContext('2d')!;
  return { ...i, h: Math.max(1, wrapText(ruler, i).length) * i.size! * lineOf(i) };
};
/** Canvas text needs the fonts loaded first. */
export const loadFonts = () =>
  Promise.all(
    Object.values(FONTS).flatMap((f) => [
      document.fonts.load(`400 20px ${f}`),
      document.fonts.load(`700 20px ${f}`),
    ]),
  );
const HEX = /^#[0-9a-f]{6}$/i;
/** A page from a file, with only what we know how to draw. Null when it is something else. */
export function cleanPage(raw: unknown): Page | null {
  const p = raw as Partial<Page> | null;
  if (!p || !Array.isArray(p.items) || !(p.w! > 0 && p.w! <= 8000) || !(p.h! > 0 && p.h! <= 8000))
    return null;
  return {
    w: p.w!,
    h: p.h!,
    bg: HEX.test(p.bg ?? '') ? p.bg! : '#ffffff',
    items: p.items
      .filter(
        (i) =>
          ['text', 'rect', 'circle', 'image', 'chart'].includes(i.kind) &&
          (i.kind !== 'chart' || cleanChart(i.chart)) &&
          [i.x, i.y, i.w, i.h].every(Number.isFinite),
      )
      // Only embedded pictures: an address could reveal that the file was opened.
      .map((i) => ({
        ...i,
        id: uid(),
        angle: Number(i.angle) || 0,
        color: HEX.test(i.color) ? i.color : '#000000',
        ...(i.kind === 'text' ? { text: String(i.text ?? ''), size: Math.max(1, Number(i.size) || 40) } : {}),
        chart: i.kind === 'chart' ? cleanChart(i.chart) : undefined,
        path: isPath(i.path) ? i.path : undefined,
        src: typeof i.src === 'string' && i.src.startsWith('data:image/') ? i.src : undefined,
      })),
  };
}
