import * as pdfjs from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { degrees, LineCapStyle, PDFDocument, rgb, StandardFonts, type PDFPage } from 'pdf-lib';
import { canvasBlob, loadImage, uid } from '@/os/util';

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
export type PdfPage = pdfjs.PDFPageProxy;

/** Positions are PDF points in the page's own space, so they survive zoom and rotation. */
export type Mark =
  | { id: string; kind: 'text'; x: number; y: number; text: string; size: number; color: string }
  | { id: string; kind: 'ink'; pts: number[]; color: string; width: number }
  | { id: string; kind: 'highlight'; pts: number[]; color: string }
  | { id: string; kind: 'image'; x: number; y: number; w: number; h: number; url: string };
export interface Leaf {
  id: string;
  /** Position of the page in its source file. */
  index: number;
  src: Source;
  page: PdfPage;
  /** Extra clockwise rotation added by the user. */
  turn: number;
  marks: Mark[];
}
export interface Source {
  bytes: Uint8Array;
}
export async function openPdf(bytes: Uint8Array, password: () => Promise<string | null>): Promise<Leaf[]> {
  // pdf.js takes ownership of the buffer it receives: give it a copy.
  const task = pdfjs.getDocument({ data: bytes.slice() });
  task.onPassword = (done: (p: string) => void) =>
    void password().then((p) => (p === null ? void task.destroy() : done(p)));
  const doc = await task.promise.catch((e: Error) => {
    throw new Error(
      /destroy/i.test(e.message)
        ? 'This PDF needs its password to open.'
        : 'This file is not a readable PDF. It may be damaged.',
    );
  });
  const src = { bytes };
  const out: Leaf[] = [];
  for (let i = 0; i < doc.numPages; i++)
    out.push({ id: uid(), index: i, src, page: await doc.getPage(i + 1), turn: 0, marks: [] });
  return out;
}
export const rotationOf = (l: Leaf) => (((l.page.rotate + l.turn) % 360) + 360) % 360;
export const viewportOf = (l: Leaf, scale: number) => l.page.getViewport({ scale, rotation: rotationOf(l) });

const hexRgb = (c: string) => {
  const n = parseInt(c.slice(1), 16);
  return rgb((n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
};
/** Any script the device can display, drawn as a picture when the PDF font lacks the letters. */
async function textPicture(text: string, size: number, color: string) {
  const k = 4;
  const c = document.createElement('canvas');
  const g = c.getContext('2d')!;
  g.font = `${size * k}px sans-serif`;
  c.width = Math.ceil(g.measureText(text).width) + 4;
  c.height = Math.ceil(size * k * 1.4);
  g.font = `${size * k}px sans-serif`;
  g.fillStyle = color;
  g.fillText(text, 0, size * k);
  return {
    data: await (await canvasBlob(c)).arrayBuffer(),
    w: c.width / k,
    h: c.height / k,
    drop: c.height / k - size,
  };
}
export async function buildPdf(leaves: Leaf[]): Promise<Blob> {
  const out = await PDFDocument.create();
  const font = await out.embedFont(StandardFonts.Helvetica);
  const docs = new Map<Source, PDFDocument>();
  for (const l of leaves) {
    let from = docs.get(l.src);
    if (!from) {
      try {
        from = await PDFDocument.load(l.src.bytes);
      } catch (e) {
        throw new Error(
          /encrypt/i.test(String(e))
            ? 'This PDF is protected, so its pages cannot be changed or saved again.'
            : 'This PDF uses features that cannot be saved again.',
          { cause: e },
        );
      }
      docs.set(l.src, from);
    }
    const [page] = await out.copyPages(from, [l.index]);
    out.addPage(page);
    page.setRotation(degrees(rotationOf(l)));
    for (const m of l.marks) await stamp(out, page, m, rotationOf(l), font);
  }
  out.setProducer('BrowserOS');
  return new Blob([(await out.save()) as BlobPart], { type: 'application/pdf' });
}
async function stamp(
  out: PDFDocument,
  page: PDFPage,
  m: Mark,
  rot: number,
  font: Awaited<ReturnType<PDFDocument['embedFont']>>,
) {
  // Pages can be stored sideways: turn text and pictures so they are upright for the reader.
  const a = (rot * Math.PI) / 180;
  if (m.kind === 'text') {
    const color = hexRgb(m.color);
    for (const [i, line] of m.text.split('\n').entries()) {
      if (!line) continue;
      const down = i * m.size * 1.25;
      const x = m.x + Math.sin(a) * down;
      const y = m.y - Math.cos(a) * down;
      try {
        font.encodeText(line);
        page.drawText(line, { x, y, size: m.size, font, color, rotate: degrees(rot) });
      } catch {
        const p = await textPicture(line, m.size, m.color);
        const img = await out.embedPng(p.data);
        page.drawImage(img, {
          x: x + Math.sin(a) * p.drop,
          y: y - Math.cos(a) * p.drop,
          width: p.w,
          height: p.h,
          rotate: degrees(rot),
        });
      }
    }
  } else if (m.kind === 'image') {
    const img = await out.embedPng(await (await fetch(m.url)).arrayBuffer());
    page.drawImage(img, { x: m.x, y: m.y, width: m.w, height: m.h, rotate: degrees(rot) });
  } else {
    const hl = m.kind === 'highlight';
    const p = m.pts;
    for (let i = 2; i < p.length; i += 2)
      page.drawLine({
        start: { x: p[i - 2], y: p[i - 1] },
        end: { x: p[i], y: p[i + 1] },
        thickness: hl ? 14 : m.width,
        color: hexRgb(m.color),
        opacity: hl ? 0.35 : 1,
        lineCap: hl ? LineCapStyle.Butt : LineCapStyle.Round,
      });
  }
}
/** Every picture becomes one page, sized to the picture (at most A4). */
export async function picturesToPdf(pictures: Blob[]): Promise<Uint8Array> {
  const out = await PDFDocument.create();
  for (const b of pictures) {
    const img = await loadImage(b);
    const w0 = img.naturalWidth || 800;
    const h0 = img.naturalHeight || 600;
    let data = b;
    if (b.type !== 'image/jpeg' && b.type !== 'image/png') {
      const c = document.createElement('canvas');
      c.width = w0;
      c.height = h0;
      c.getContext('2d')!.drawImage(img, 0, 0, w0, h0);
      data = await canvasBlob(c);
    }
    const bytes = await data.arrayBuffer();
    const e = data.type === 'image/jpeg' ? await out.embedJpg(bytes) : await out.embedPng(bytes);
    const [pw, ph] = w0 > h0 ? [842, 595] : [595, 842];
    const k = Math.min(1, pw / w0, ph / h0);
    const page = out.addPage([w0 * k, h0 * k]);
    page.drawImage(e, { x: 0, y: 0, width: w0 * k, height: h0 * k });
  }
  return out.save();
}
export async function pageText(p: PdfPage): Promise<string> {
  const t = await p.getTextContent();
  return t.items.map((i) => ('str' in i ? i.str + (i.hasEOL ? '\n' : '') : '')).join('');
}
