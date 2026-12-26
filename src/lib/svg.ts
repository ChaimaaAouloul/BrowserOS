import { canvasBlob, loadImage } from '@/os/util';

/** Stand-alone SVG text: theme variables are replaced by their current values. */
export function svgText(el: SVGSVGElement): string {
  const css = getComputedStyle(el);
  return new XMLSerializer()
    .serializeToString(el)
    .replace(/var\((--[\w-]+)\)/g, (_, v: string) => css.getPropertyValue(v).trim() || 'currentColor');
}
export async function svgToPng(svg: string, w: number, h: number, scale = 2): Promise<Blob> {
  const img = await loadImage(new Blob([svg], { type: 'image/svg+xml' }));
  const k = Math.min(scale, 8000 / Math.max(w, h));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w * k));
  c.height = Math.max(1, Math.round(h * k));
  c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
  return canvasBlob(c);
}
