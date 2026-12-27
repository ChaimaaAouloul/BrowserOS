import DOMPurify from 'dompurify';
import { unzipSync, strFromU8 } from 'fflate';
import { rangesOf } from './find';

export interface Chapter {
  title: string;
  html: string;
  path: string;
}
export interface Book {
  title: string;
  author: string;
  chapters: Chapter[];
  /** A picture inside the book, for the shelf. */
  cover?: Blob;
  /** Object URLs to release when the book closes. */
  urls: string[];
}
const TYPES: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  gif: 'image/gif',
  webp: 'image/webp',
};
/** Resolves "../images/a.png" against "OEBPS/text/one.xhtml". */
export function resolve(base: string, href: string): string {
  let h = href.split('#')[0];
  try {
    h = decodeURIComponent(h);
  } catch {
    /* Keep a badly escaped name as it is. */
  }
  const out = h.startsWith('/') ? [] : base.split('/').slice(0, -1);
  for (const p of h.split('/')) {
    if (p === '..') out.pop();
    else if (p && p !== '.') out.push(p);
  }
  return out.join('/');
}
const MAX = 400 * 1024 * 1024;
const xml = (s: string) => new DOMParser().parseFromString(s, 'application/xml');
const byTag = (d: Document | Element, tag: string) => [...d.getElementsByTagNameNS('*', tag)];
/** Only text, structure and pictures survive: no scripts, styles, forms or links to the outside. */
const clean = (el: Element) =>
  DOMPurify.sanitize(el.innerHTML, {
    ALLOWED_TAGS:
      'p br hr h1 h2 h3 h4 h5 h6 em i strong b u s small sub sup blockquote q cite pre code ul ol li dl dt dd table thead tbody tr th td caption figure figcaption img div span section article a'.split(
        ' ',
      ),
    ALLOWED_ATTR: ['src', 'alt', 'colspan', 'rowspan', 'data-href'],
    ALLOWED_URI_REGEXP: /^blob:/,
  });

export function readEpub(data: Uint8Array): Book {
  let total = 0;
  const zip = unzipSync(data, {
    filter: (f) => {
      total += f.originalSize;
      if (total > MAX) throw new Error('This book is too large to open.');
      return /\.(xml|opf|ncx|x?html?|jpe?g|png|gif|webp)$/i.test(f.name);
    },
  });
  const text = (p: string) => (zip[p] ? strFromU8(zip[p]) : '');
  const opf = byTag(xml(text('META-INF/container.xml')), 'rootfile')[0]?.getAttribute('full-path');
  if (!opf || !zip[opf]) throw new Error('This file is not a readable EPUB book.');
  const d = xml(text(opf));
  const files = new Map(byTag(d, 'item').map((i) => [i.getAttribute('id')!, i]));
  const names = new Map<string, string>();
  const nav = [...files.values()].find((i) => i.getAttribute('properties')?.split(' ').includes('nav'));
  const ncx = [...files.values()].find((i) => i.getAttribute('media-type') === 'application/x-dtbncx+xml');
  if (nav) {
    const p = resolve(opf, nav.getAttribute('href')!);
    for (const a of new DOMParser().parseFromString(text(p), 'text/html').querySelectorAll('nav a[href]')) {
      const to = resolve(p, a.getAttribute('href')!);
      if (!names.has(to)) names.set(to, a.textContent!.trim());
    }
  } else if (ncx) {
    const p = resolve(opf, ncx.getAttribute('href')!);
    for (const n of byTag(xml(text(p)), 'navPoint')) {
      const to = resolve(p, byTag(n, 'content')[0]?.getAttribute('src') ?? '');
      if (!names.has(to)) names.set(to, byTag(n, 'text')[0]?.textContent?.trim() ?? '');
    }
  }
  const urls: string[] = [];
  const pics = new Map<string, string>();
  const picture = (p: string) => {
    const type = TYPES[p.split('.').pop()!.toLowerCase()];
    if (!type || !zip[p]) return null;
    if (!pics.has(p)) {
      const u = URL.createObjectURL(new Blob([zip[p] as BlobPart], { type }));
      urls.push(u);
      pics.set(p, u);
    }
    return pics.get(p)!;
  };
  const chapters: Chapter[] = [];
  for (const ref of byTag(d, 'itemref')) {
    const href = files.get(ref.getAttribute('idref') ?? '')?.getAttribute('href');
    if (!href) continue;
    const path = resolve(opf, href);
    const page = new DOMParser().parseFromString(text(path), 'text/html');
    for (const im of page.querySelectorAll('img, image')) {
      const src = im.getAttribute('src') ?? im.getAttribute('xlink:href') ?? im.getAttribute('href');
      const u = src && picture(resolve(path, src));
      const out = page.createElement('img');
      if (u) out.src = u;
      out.alt = im.getAttribute('alt') ?? '';
      const at = im.tagName.toLowerCase() === 'image' ? (im.closest('svg') ?? im) : im;
      if (u) at.replaceWith(out);
      else at.remove();
    }
    for (const a of page.querySelectorAll('a[href]')) {
      const h = a.getAttribute('href')!;
      if (!/^[a-z]+:/i.test(h) && !h.startsWith('#')) a.setAttribute('data-href', resolve(path, h));
    }
    const html = clean(page.body);
    const heading = page.querySelector('h1, h2, h3')?.textContent?.trim();
    const empty = !page.body.textContent!.trim() && !page.querySelector('img');
    if (!empty)
      chapters.push({
        path,
        html,
        title: names.get(path) || heading || (chapters.length ? `Part ${chapters.length + 1}` : 'Start'),
      });
  }
  const coverId = byTag(d, 'meta')
    .find((m) => m.getAttribute('name') === 'cover')
    ?.getAttribute('content');
  const front =
    [...files.values()].find((i) => i.getAttribute('properties')?.split(' ').includes('cover-image')) ??
    files.get(coverId ?? '');
  const at = front && resolve(opf, front.getAttribute('href') ?? '');
  const type = at && TYPES[at.split('.').pop()!.toLowerCase()];
  if (!chapters.length) throw new Error('No readable chapter was found in this book.');
  return {
    title: byTag(d, 'title')[0]?.textContent?.trim() || 'Untitled',
    author: byTag(d, 'creator')[0]?.textContent?.trim() ?? '',
    chapters,
    cover: type && zip[at] ? new Blob([zip[at] as BlobPart], { type }) : undefined,
    urls,
  };
}
const RTL = /[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufefc]/g;
/** Arabic and Hebrew books turn their pages the other way. */
export function bookDir(b: Book): 'rtl' | 'ltr' {
  const text = b.chapters
    .slice(0, 12)
    .map((c) => c.html.replace(/<[^>]*>/g, '').slice(0, 3000))
    .join('');
  return (text.match(RTL)?.length ?? 0) > (text.match(/\p{L}/gu)?.length ?? 0) / 2 ? 'rtl' : 'ltr';
}
export interface Hit {
  ch: number;
  /** Which of the matches in this chapter. */
  k: number;
  before: string;
  word: string;
  after: string;
}
/** Every place of some words in a book, with a few words around each. */
export function searchBook(b: Book, query: string, limit = 200): Hit[] {
  const out: Hit[] = [];
  if (!query.trim()) return out;
  for (let ch = 0; ch < b.chapters.length && out.length < limit; ch++) {
    const { body } = new DOMParser().parseFromString(b.chapters[ch].html, 'text/html');
    const ranges = rangesOf(body, query, true);
    for (let k = 0; k < ranges.length && out.length < limit; k++) {
      const r = ranges[k];
      const from = r.startContainer.textContent!.slice(0, r.startOffset);
      const to = r.endContainer.textContent!.slice(r.endOffset);
      out.push({
        ch,
        k,
        before: from.length > 32 ? '…' + from.slice(-32) : from,
        word: r.toString(),
        after: to.length > 48 ? to.slice(0, 48) + '…' : to,
      });
    }
  }
  return out;
}
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
/** Plain text: chapters start at lines such as "CHAPTER I" or "Chapter 3. The road". */
export function readText(name: string, src: string): Book {
  const paras = src
    .replace(/\r\n?/g, '\n')
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);
  const chapters: Chapter[] = [];
  let cur: string[] = [];
  let title = 'Start';
  const flush = () => {
    if (cur.length) chapters.push({ title, html: cur.join(''), path: String(chapters.length) });
    cur = [];
  };
  for (const p of paras) {
    if (
      p.length < 80 &&
      (/^(chapter|chapitre|part|partie|book|livre|act|acte|capítulo|parte|libro)\s+([ivxlcdm]+|\d+|[a-zé]+)\b/i.test(
        p,
      ) ||
        /^(الفصل|الباب|الجزء)\s/.test(p))
    ) {
      flush();
      title = p.replace(/\s+/g, ' ');
      cur.push(`<h2>${esc(title)}</h2>`);
    } else cur.push(`<p>${esc(p).replace(/\n/g, ' ')}</p>`);
  }
  flush();
  return {
    title: name.replace(/\.\w+$/, ''),
    author: '',
    chapters: chapters.length
      ? chapters
      : [{ title: 'Start', html: '<p>This file is empty.</p>', path: '0' }],
    urls: [],
  };
}
