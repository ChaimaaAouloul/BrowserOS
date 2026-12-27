import { textDir } from '@/os/util';
export interface Item {
  id: string;
  kind: 'text' | 'rect' | 'circle' | 'image';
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
}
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
export const fontOf = (i: Item) =>
  `${i.bold ? 700 : 400} ${i.size}px ${FONTS[i.font ?? 'Onest'] ?? FONTS.Onest}`;
export function wrapText(g: CanvasRenderingContext2D, i: Item): string[] {
  g.font = fontOf(i);
  return (i.text ?? '').split('\n').flatMap((p) => {
    const out: string[] = [];
    let line = '';
    for (const word of p.split(' ')) {
      const t = line ? `${line} ${word}` : word;
      if (line && g.measureText(t).width > i.w) (out.push(line), (line = word));
      else line = t;
    }
    return [...out, line];
  });
}
export const LINE = 1.12;
export function drawPage(
  g: CanvasRenderingContext2D,
  p: Page,
  k: number,
  images: Map<string, HTMLImageElement>,
): void {
  g.save();
  g.scale(k, k);
  g.fillStyle = p.bg;
  g.fillRect(0, 0, p.w, p.h);
  for (const i of p.items) {
    g.save();
    g.translate(i.x + i.w / 2, i.y + i.h / 2);
    g.rotate((i.angle * Math.PI) / 180);
    g.translate(-i.w / 2, -i.h / 2);
    g.fillStyle = i.color;
    if (i.kind === 'text') {
      const align = alignOf(i);
      g.direction = textDir(i.text);
      g.textAlign = align;
      g.textBaseline = 'alphabetic';
      const x = align === 'center' ? i.w / 2 : align === 'right' ? i.w : 0;
      wrapText(g, i).forEach((l, n) => g.fillText(l, x, i.size! * (0.86 + n * LINE)));
    } else {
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
  }
  g.restore();
}
/** Arabic and Hebrew start on the right unless an alignment was chosen. */
export const alignOf = (i: Pick<Item, 'align' | 'text'>) =>
  i.align ?? (textDir(i.text) === 'rtl' ? 'right' : 'left');
