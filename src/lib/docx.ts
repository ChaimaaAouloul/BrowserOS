import { strFromU8, strToU8, unzipSync, zipSync, type Zippable } from 'fflate';

/** Word documents: .docx to simple HTML and back. The HTML still has to be sanitized by the caller. */

const MAX = 300 * 1024 * 1024;
/** Author of the comments that were written here. */
const ME = 'BrowserOS';
const PAGE_BREAK = '<hr style="break-after:page">';
const esc = (s: string) =>
  s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    // XML has no way to write these.
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '');
const RTL = /[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufefc]/;
const STRONG = /[A-Za-z\u00c0-\u024f\u0370-\u08ff\u0900-\ufdff\ufe70-\ufefc]/;
const isRtl = (s: string) => RTL.test(STRONG.exec(s)?.[0] ?? '');

/** What stands at the top and bottom of every page. Numbers are "3" or "3 / 8", at the end of the last line. */
export interface PageLook {
  top?: string;
  bottom?: string;
  numbers?: 'one' | 'all';
}
/** Keeps only what we know, from a file that may hold anything. */
export function cleanLook(v: unknown): PageLook {
  const o = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;
  const text = (x: unknown) => (typeof x === 'string' && x.trim() ? x.trim().slice(0, 200) : undefined);
  const numbers = o.numbers === 'one' || o.numbers === 'all' ? o.numbers : undefined;
  return { top: text(o.top), bottom: text(o.bottom), numbers };
}
/** The same for a printed web page: boxes in the margins. */
export function lookCss(l: PageLook, rtl: boolean): string {
  const quote = (s: string) =>
    `"${s.replace(/["\\<>&\n\r\f]/g, (c) => `\\${c.charCodeAt(0).toString(16)} `)}"`;
  const [start, end] = rtl ? ['right', 'left'] : ['left', 'right'];
  const box = (place: string, content: string) =>
    `@${place}{content:${content};font:12px Georgia,serif;color:#555}`;
  return [
    l.top ? box(`top-${start}`, quote(l.top)) : '',
    l.bottom ? box(`bottom-${start}`, quote(l.bottom)) : '',
    l.numbers
      ? box(`bottom-${end}`, l.numbers === 'one' ? 'counter(page)' : 'counter(page) " / " counter(pages)')
      : '',
  ].join('');
}

/* ---------- Reading ---------- */

const xmlOf = (f: Uint8Array | undefined) => {
  if (!f) return undefined;
  const d = new DOMParser().parseFromString(strFromU8(f), 'application/xml');
  return d.getElementsByTagName('parsererror').length ? undefined : d.documentElement;
};
/** Top and bottom of the pages of a Word document. Pictures and looks are left out. */
export function readLook(data: Uint8Array): PageLook {
  let total = 0;
  const zip = unzipSync(data, {
    filter: (f) =>
      (total += f.originalSize) < MAX &&
      /^word\/(document|header\d*|footer\d*|_rels\/document)\.xml/.test(f.name),
  });
  const rels = new Map(
    kids(xmlOf(zip['word/_rels/document.xml.rels']), 'Relationship').map((r) => [
      attr(r, 'Id'),
      attr(r, 'Target'),
    ]),
  );
  const section = kid(xmlOf(zip['word/document.xml']), 'body', 'sectPr');
  let numbers: PageLook['numbers'];
  const read = (tag: string) => {
    const ref = kids(section, tag).find((r) => attr(r, 'type') === 'default');
    const file = ref && rels.get(attr(ref, 'id'));
    const root = file && xmlOf(zip[`word/${file.replace(/^\/word\//, '')}`]);
    if (!root) return undefined;
    let text = '';
    /** Inside a field: what it asks for, then the result that Word kept, which we skip. */
    let field: 'ask' | 'result' | null = null;
    const ask = (s: string) => {
      if (/\bNUMPAGES\b|\bSECTIONPAGES\b/.test(s)) text += '\u0002';
      else if (/\bPAGE\b/.test(s)) text += '\u0001';
    };
    const walk = (e: Element) => {
      for (const c of e.children) {
        const n = c.localName;
        if (n === 'Fallback') continue;
        if (n === 'fldSimple') ask(attr(c, 'instr') ?? '');
        else if (n === 'fldChar') {
          const type = attr(c, 'fldCharType');
          field = type === 'begin' ? 'ask' : type === 'separate' ? 'result' : null;
        } else if (n === 'instrText') ask(c.textContent ?? '');
        else if (n === 't' && !field) text += c.textContent;
        else if ((n === 'tab' && e.localName === 'r') || n === 'ptab' || n === 'br') text += '\t';
        else {
          walk(c);
          if (n === 'p') text += '\t';
        }
      }
    };
    walk(root);
    if (/[\u0001\u0002]/.test(text)) numbers = text.includes('\u0002') ? 'all' : 'one';
    // "Page 3 of 8" is a number, not words to keep.
    return text
      .split('\t')
      .filter((t) => t.trim() && !/[\u0001\u0002]/.test(t))
      .map((t) => t.trim())
      .join(' · ');
  };
  const [top, bottom] = [read('headerReference'), read('footerReference')];
  return cleanLook({ top, bottom, numbers });
}

const kids = (e: Element | null | undefined, tag: string) =>
  e ? [...e.children].filter((c) => c.localName === tag) : [];
const kid = (e: Element | null | undefined, ...path: string[]): Element | undefined =>
  path.reduce<Element | undefined>((x, tag) => kids(x, tag)[0], e ?? undefined);
const attr = (e: Element | undefined, name: string) => {
  for (const a of e?.attributes ?? []) if (a.localName === name) return a.value;
};
const val = (e: Element | undefined) => attr(e, 'val');
/** <w:b/> is on, <w:b w:val="0"/> is off, nothing is undefined. */
const flag = (e: Element | undefined) => (e ? !/^(0|false|off|none)$/i.test(val(e) ?? '1') : undefined);
const HIGHLIGHT: Record<string, string> = {
  yellow: '#fbe38a',
  green: '#a8e6a1',
  cyan: '#a5e8f0',
  magenta: '#f3b5e6',
  blue: '#a9c4f5',
  red: '#f5b0a8',
  darkYellow: '#d9c36a',
  lightGray: '#dcdcdc',
  darkGray: '#b5b5b5',
};
const hex = (v: string | undefined) => (v && /^[0-9a-f]{6}$/i.test(v) ? `#${v.toLowerCase()}` : '');

interface ParaStyle {
  tag: string;
  num?: Element;
  jc?: string;
  bidi?: boolean;
}

export function readDocx(data: Uint8Array): string {
  let total = 0;
  let zip: Record<string, Uint8Array>;
  try {
    zip = unzipSync(data, {
      filter: (f) => (total += f.originalSize) < MAX && /\.(xml|rels|png|jpe?g|gif)$/i.test(f.name),
    });
  } catch {
    throw new Error('This Word document is damaged or protected by a password.');
  }
  const xml = (path: string) => xmlOf(zip[path]);
  const body = kid(xml('word/document.xml'), 'body');
  if (!body) throw new Error('This Word document is damaged or protected by a password.');
  const rels = new Map(
    kids(xml('word/_rels/document.xml.rels'), 'Relationship').map((r) => [
      attr(r, 'Id')!,
      attr(r, 'Target') ?? '',
    ]),
  );

  const stylesXml = xml('word/styles.xml');
  const styleEls = new Map(kids(stylesXml, 'style').map((s) => [attr(s, 'styleId')!, s]));
  const chain = (id: string | undefined): Element[] => {
    const out: Element[] = [];
    for (let s = id ? styleEls.get(id) : undefined; s && out.length < 12;) {
      out.push(s);
      s = styleEls.get(val(kid(s, 'basedOn')) ?? '');
    }
    return out;
  };
  const para = new Map<string, ParaStyle>();
  const paraStyle = (id = ''): ParaStyle => {
    let p = para.get(id);
    if (p) return p;
    p = { tag: 'p' };
    for (const s of chain(id)) {
      const name = (val(kid(s, 'name')) ?? '').toLowerCase();
      const level = /^heading (\d)/.exec(name)?.[1] ?? (name === 'title' ? '1' : undefined);
      const outline = val(kid(s, 'pPr', 'outlineLvl'));
      if (p.tag === 'p') {
        if (level) p.tag = `h${Math.min(3, +level)}`;
        else if (outline && +outline < 9) p.tag = `h${Math.min(3, +outline + 1)}`;
        else if (/quote/.test(name)) p.tag = 'blockquote';
      }
      p.num ??= kid(s, 'pPr', 'numPr');
      p.jc ??= val(kid(s, 'pPr', 'jc'));
      p.bidi ??= flag(kid(s, 'pPr', 'bidi'));
    }
    para.set(id, p);
    return p;
  };
  const normal = [...styleEls.values()].find(
    (s) => attr(s, 'type') === 'paragraph' && attr(s, 'default') === '1',
  );
  const base =
    +(val(kid(normal, 'rPr', 'sz')) ?? val(kid(stylesXml, 'docDefaults', 'rPrDefault', 'rPr', 'sz')) ?? 20) ||
    20;

  const numbering = xml('word/numbering.xml');
  const abstracts = new Map(kids(numbering, 'abstractNum').map((a) => [attr(a, 'abstractNumId'), a]));
  const nums = new Map(
    kids(numbering, 'num').map((n) => [attr(n, 'numId'), abstracts.get(val(kid(n, 'abstractNumId')))]),
  );
  const listTag = (numId: string, level: number) => {
    const lvl = kids(nums.get(numId), 'lvl').find((l) => attr(l, 'ilvl') === `${level}`);
    return /^(bullet|none)$/.test(val(kid(lvl, 'numFmt')) ?? 'bullet') ? 'ul' : 'ol';
  };

  const notes = { foot: xml('word/footnotes.xml'), end: xml('word/endnotes.xml') };
  const used: string[] = [];
  const picture = (id: string | undefined, width?: number) => {
    const target = rels.get(id ?? '');
    const bytes = target && zip[target.startsWith('/') ? target.slice(1) : `word/${target}`];
    const ext = /\.(png|jpe?g|gif)$/i.exec(target ?? '')?.[1].toLowerCase();
    if (!bytes || !ext) return '';
    let s = '';
    for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode(...bytes.subarray(i, i + 32768));
    return `<img src="data:image/${ext === 'jpg' ? 'jpeg' : ext};base64,${btoa(s)}" alt=""${width ? ` width="${width}"` : ''}>`;
  };

  /** Text boxes float in Word. Here their text follows the paragraph they hang on. */
  let boxes: Element[] = [];
  const run = (r: Element, inHeading: boolean, link = false): string => {
    let out = '';
    for (const c of r.children) {
      if (c.localName === 't') out += esc(c.textContent ?? '');
      else if (c.localName === 'tab') out += '&emsp;';
      else if (c.localName === 'noBreakHyphen') out += '\u2011';
      else if (c.localName === 'br') out += attr(c, 'type') === 'page' ? '\f' : '<br>';
      else if (c.localName === 'cr') out += '<br>';
      else if (c.localName === 'sym') out += '•';
      else if (c.localName === 'footnoteReference' || c.localName === 'endnoteReference') {
        const note = kids(notes[c.localName === 'footnoteReference' ? 'foot' : 'end'], 'footnote')
          .concat(kids(notes.end, 'endnote'))
          .find((n) => attr(n, 'id') === attr(c, 'id'));
        if (note) out += `<sup>${used.push(blocks(note))}</sup>`;
      } else if (/^(drawing|pict|object|AlternateContent)$/.test(c.localName)) {
        const from = c.localName === 'AlternateContent' ? (kid(c, 'Choice') ?? c) : c;
        const all = [...from.getElementsByTagName('*')];
        const cx = +(
          attr(
            all.find((e) => e.localName === 'extent'),
            'cx',
          ) ?? 0
        );
        for (const e of all) {
          if (e.localName === 'blip') out += picture(attr(e, 'embed'), Math.round(cx / 9525) || undefined);
          else if (e.localName === 'imagedata') out += picture(attr(e, 'id'));
          else if (e.localName === 'txbxContent') boxes.push(e);
        }
      }
    }
    if (!out || out === '\f') return out;
    const p = kid(r, 'rPr');
    const styles = [p, ...chain(val(kid(p, 'rStyle'))).map((s) => kid(s, 'rPr'))].filter((s) => !!s);
    const find = (tag: string) => styles.map((s) => kid(s, tag)).find((e) => e);
    const css: string[] = [];
    const color = hex(val(find('color')));
    if (color && color !== '#000000' && !link) css.push(`color:${color}`);
    const fill = HIGHLIGHT[val(find('highlight')) ?? ''] ?? hex(attr(find('shd'), 'fill'));
    if (fill && fill !== '#ffffff') css.push(`background-color:${fill}`);
    const size = +(val(find('sz')) ?? 0) / base;
    if (size && !inHeading && Math.abs(size - 1) > 0.06) css.push(`font-size:${+size.toFixed(2)}em`);
    const wrap = (tag: string, on: boolean | undefined) => on && (out = `<${tag}>${out}</${tag}>`);
    wrap('b', !inHeading && flag(find('b')));
    wrap('i', flag(find('i')));
    wrap('u', !link && flag(find('u')));
    wrap('s', flag(find('strike')));
    const vert = val(find('vertAlign'));
    wrap('sup', vert === 'superscript');
    wrap('sub', vert === 'subscript');
    return css.length ? `<span style="${css.join(';')}">${out}</span>` : out;
  };
  const said = new Map(
    kids(xml('word/comments.xml'), 'comment').map((c) => [
      attr(c, 'id') ?? '',
      {
        by: attr(c, 'author') ?? '',
        note: kids(c, 'p')
          .map((p) =>
            [...p.getElementsByTagName('*')]
              .filter((t) => t.localName === 't')
              .map((t) => t.textContent)
              .join(''),
          )
          .join('\n'),
      },
    ]),
  );
  /** Comments that are open where we read. */
  const about = new Set<string>();
  const inline = (e: Element, h: boolean, link = false): string => {
    let out = '';
    for (const c of e.children) {
      if (c.localName === 'commentRangeStart') about.add(attr(c, 'id') ?? '');
      else if (c.localName === 'commentRangeEnd') about.delete(attr(c, 'id') ?? '');
      else if (c.localName === 'r') {
        let text = run(c, h, link);
        if (text && !text.includes('\f'))
          for (const id of about) {
            const s = said.get(id);
            if (s)
              text = `<span data-comment="w${esc(id)}" data-note="${esc(s.note)}" data-by="${esc(s.by === ME ? '' : s.by)}">${text}</span>`;
          }
        out += text;
      } else if (c.localName === 'hyperlink') {
        const href = rels.get(attr(c, 'id') ?? '');
        const text = inline(c, h, true);
        out += href && /^(https?:|mailto:)/i.test(href) ? `<a href="${esc(href)}">${text}</a>` : text;
      } else if (c.localName === 'oMath' || c.localName === 'oMathPara') out += esc(c.textContent ?? '');
      // Text that was deleted with "track changes" stays deleted.
      else if (/^(ins|moveTo|smartTag|fldSimple|sdt|sdtContent|dir|bdo|customXml)$/.test(c.localName))
        out += inline(c, h, link);
    }
    return out;
  };

  function table(t: Element): string {
    const rows: { html: string; cols: number; merge?: string; col: number; span: number }[][] = [];
    for (const tr of kids(t, 'tr')) {
      let col = +(val(kid(tr, 'trPr', 'gridBefore')) ?? 0);
      rows.push(
        kids(tr, 'tc')
          .concat(kids(tr, 'sdt').flatMap((s) => kids(kid(s, 'sdtContent'), 'tc')))
          .map((tc) => {
            const p = kid(tc, 'tcPr');
            const cols = Math.max(1, +(val(kid(p, 'gridSpan')) ?? 1) || 1);
            const m = kid(p, 'vMerge');
            const cell = { html: blocks(tc), cols, merge: m && (val(m) ?? 'continue'), col, span: 1 };
            col += cols;
            return cell;
          }),
      );
    }
    rows.forEach((row, r) =>
      row.forEach((c) => {
        if (c.merge !== 'restart') return;
        while (rows[r + c.span]?.some((d) => d.col === c.col && d.merge === 'continue')) c.span++;
      }),
    );
    return `<table><tbody>${rows
      .map(
        (row) =>
          `<tr>${row
            .filter((c) => c.merge !== 'continue')
            .map((c) => {
              // One plain paragraph needs no tag of its own in a cell.
              const html = /^<p>((?:(?!<p[ >]|<\/p>|<table|<[uo]l|<h\d|<hr).)*)<\/p>$/s.exec(c.html)?.[1];
              return `<td${c.cols > 1 ? ` colspan="${c.cols}"` : ''}${c.span > 1 ? ` rowspan="${c.span}"` : ''}>${html ?? c.html}</td>`;
            })
            .join('')}</tr>`,
      )
      .join('')}</tbody></table>`;
  }

  function blocks(parent: Element): string {
    let out = '';
    // Open lists, from the outside in. Each holds an open <li>.
    let open: { tag: string; num: string }[] = [];
    const close = (depth: number) => {
      while (open.length > depth) out += `</li></${open.pop()!.tag}>`;
    };
    for (const e of parent.children) {
      if (e.localName === 'tbl') {
        close(0);
        out += table(e);
      } else if (e.localName === 'sdt' || e.localName === 'customXml') {
        close(0);
        out += blocks(kid(e, 'sdtContent') ?? e);
      } else if (e.localName === 'p') {
        const pr = kid(e, 'pPr');
        const st = paraStyle(val(kid(pr, 'pStyle')));
        const outline = val(kid(pr, 'outlineLvl'));
        const tag = st.tag === 'p' && outline && +outline < 3 ? `h${+outline + 1}` : st.tag;
        const heading = tag[0] === 'h';
        const outer = boxes;
        boxes = [];
        const html = inline(e, heading);
        const mine = boxes;
        boxes = outer;
        const bidi = flag(kid(pr, 'bidi')) ?? st.bidi;
        // In a right-to-left paragraph, "left" means where the line starts.
        const jc = val(kid(pr, 'jc')) ?? st.jc ?? '';
        const align = /^(center|both|distribute)$/.test(jc)
          ? jc === 'center'
            ? 'center'
            : 'justify'
          : /^(right|end)$/.test(jc)
            ? bidi
              ? 'left'
              : 'right'
            : '';
        const at = `${bidi ? ' dir="rtl"' : ''}${align ? ` style="text-align:${align}"` : ''}`;
        const num = kid(pr, 'numPr') ?? st.num;
        const numId = val(kid(num, 'numId')) ?? val(kid(st.num, 'numId'));
        const breakBefore = flag(kid(pr, 'pageBreakBefore'));
        if (breakBefore) (close(0), (out += PAGE_BREAK));
        if (num && numId && numId !== '0' && !heading) {
          const level = Math.min(8, +(val(kid(num, 'ilvl')) ?? 0));
          close(level + 1);
          if (open.length === level + 1) {
            if (open[level].num === numId) out += '</li>';
            else close(level);
          }
          while (open.length <= level) {
            const list = listTag(numId, open.length);
            out += `<${list}>`;
            open.push({ tag: list, num: numId });
            if (open.length <= level) out += '<li>';
          }
          out += `<li${at}>${html.replace(/\f/g, '')}`;
        } else {
          close(0);
          const parts = html.split('\f');
          parts.forEach((part, i) => {
            if (i) out += PAGE_BREAK;
            // A page break is often alone in its paragraph.
            if (part || parts.length === 1) out += `<${tag}${at}>${part || '<br>'}</${tag}>`;
          });
        }
        if (mine.length) (close(0), (out += mine.map(blocks).join('')));
      }
    }
    close(0);
    open = [];
    return out;
  }
  const html = blocks(body);
  if (!used.length) return html;
  return `${html}<hr><ol>${used.map((n) => `<li>${n.replace(/^<p>(.*)<\/p>$/s, '$1')}</li>`).join('')}</ol>`;
}

/* ---------- Writing ---------- */

interface Look {
  b?: boolean;
  i?: boolean;
  u?: boolean;
  s?: boolean;
  code?: boolean;
  sup?: boolean;
  sub?: boolean;
  color?: string;
  bg?: string;
  /** Times the size of the paragraph. */
  size?: number;
  link?: string;
  /** Numbers of the comments about these words. */
  about?: number[];
}
interface Para {
  style?: string;
  list?: [num: number, level: number];
  align?: string;
  dir?: string;
}
const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
const R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const BLOCK = /^(P|DIV|H[1-6]|LI|BLOCKQUOTE|PRE|UL|OL|TABLE|HR|SECTION|ARTICLE)$/;
const SIZES: Record<string, number> = { Heading1: 36, Heading2: 28, Heading3: 24 };
const FONT_SIZES = [0, 0.63, 0.82, 1, 1.13, 1.5, 2, 3]; // <font size="1…7">
const PAGE = 602; // Width of the text on an A4 page, in CSS pixels.

/** "rgb(1, 2, 3)" and "#123" to "010203". Empty for anything else, transparent included. */
export function toHex(css: string): string {
  const h = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(css.trim())?.[1];
  if (h) return (h.length === 3 ? [...h].map((c) => c + c).join('') : h).toUpperCase();
  const m = /^rgba?\((\d+)[, ]+(\d+)[, ]+(\d+)(?:[,/ ]+([\d.]+))?\)$/.exec(css.trim());
  if (!m || m[4] === '0') return '';
  return m
    .slice(1, 4)
    .map((n) => Math.min(255, +n).toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase();
}

/** Width and height, from the first bytes of a PNG, GIF or JPEG file. */
export function imageSize(b: Uint8Array): [number, number] | null {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  if (b.length > 24 && b[0] === 0x89 && b[1] === 0x50) return [v.getUint32(16), v.getUint32(20)];
  if (b.length > 10 && b[0] === 0x47 && b[1] === 0x49) return [v.getUint16(6, true), v.getUint16(8, true)];
  if (b[0] !== 0xff || b[1] !== 0xd8) return null;
  for (let i = 2; i + 9 < b.length;) {
    if (b[i] !== 0xff) return null;
    const m = b[i + 1];
    if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc)
      return [v.getUint16(i + 7), v.getUint16(i + 5)];
    i += m === 0xff ? 1 : 2 + v.getUint16(i + 2);
  }
  return null;
}

export function writeDocx(html: string, title: string, lang = 'en', look: PageLook = {}): Uint8Array {
  const root = new DOMParser().parseFromString(html, 'text/html').body;
  const rels: string[] = [];
  const files: Zippable = {};
  const link = (type: string, target: string, external = false) => {
    rels.push(
      `<Relationship Id="r${rels.length + 1}" Type="${R}/${type}" Target="${esc(target)}"${external ? ' TargetMode="External"' : ''}/>`,
    );
    return `r${rels.length}`;
  };
  link('styles', 'styles.xml');
  link('numbering', 'numbering.xml');
  let pictures = 0;
  const said = new Map<string, { n: number; note: string; by: string }>();
  /** Numbered lists, so that each starts again at 1. The first two are the bullets and the first list. */
  let lists = 1;

  const props = (k: Look, style: string | undefined, rtl: boolean) => {
    const size = k.size && Math.round((SIZES[style ?? ''] ?? 22) * k.size);
    const p =
      (k.link ? '<w:rStyle w:val="Hyperlink"/>' : '') +
      (k.code ? '<w:rFonts w:ascii="Consolas" w:hAnsi="Consolas" w:cs="Consolas"/>' : '') +
      (k.b ? '<w:b/><w:bCs/>' : '') +
      (k.i ? '<w:i/><w:iCs/>' : '') +
      (k.s ? '<w:strike/>' : '') +
      (k.color ? `<w:color w:val="${k.color}"/>` : '') +
      (size ? `<w:sz w:val="${size}"/><w:szCs w:val="${size}"/>` : '') +
      (k.u ? '<w:u w:val="single"/>' : '') +
      (k.bg ? `<w:shd w:val="clear" w:color="auto" w:fill="${k.bg}"/>` : '') +
      (k.sup || k.sub ? `<w:vertAlign w:val="${k.sup ? 'superscript' : 'subscript'}"/>` : '') +
      (rtl ? '<w:rtl/>' : '');
    return p && `<w:rPr>${p}</w:rPr>`;
  };
  const image = (el: Element) => {
    const m = /^data:image\/(png|jpeg|gif);base64,([\s\S]+)$/i.exec(el.getAttribute('src') ?? '');
    if (!m) return '';
    let bytes: Uint8Array;
    try {
      bytes = Uint8Array.from(atob(m[2]), (c) => c.charCodeAt(0));
    } catch {
      return '';
    }
    const size = imageSize(bytes);
    if (!size || !size[0] || !size[1]) return '';
    const n = ++pictures;
    const name = `image${n}.${m[1].toLowerCase()}`;
    files[`word/media/${name}`] = [bytes, { level: 0 }];
    const w = Math.min(PAGE, parseInt(el.getAttribute('width') ?? '') || size[0]);
    const [cx, cy] = [Math.round(w * 9525), Math.round(((w * size[1]) / size[0]) * 9525)];
    const alt = esc(el.getAttribute('alt') ?? '');
    return `<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${n}" name="${name}" descr="${alt}"/><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="${n}" name="${name}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${link('image', `media/${name}`)}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`;
  };

  function convert(parent: Element, first: Para): string {
    let out = '';
    /** What the open paragraph holds: text with its look, or finished XML. */
    let runs: ({ text: string; look: Look } | { xml: string; link?: string })[] = [];
    const flush = (p: Para, empty = false) => {
      const last = runs[runs.length - 1];
      if (last && 'text' in last) last.text = last.text.replace(/ $/, '');
      // A line break at the end of a block shows nothing in a browser.
      else if (last && 'xml' in last && last.xml === '<w:br/>') runs.pop();
      if (!runs.length && !empty) return;
      const text = runs.map((r) => ('text' in r ? r.text : '')).join('');
      const rtl = p.dir ? p.dir === 'rtl' : isRtl(text);
      const align = p.align === 'justify' ? 'both' : p.align;
      const side = rtl ? { left: 'right', right: 'left' }[align ?? ''] : undefined;
      const pr =
        (p.style ? `<w:pStyle w:val="${p.style}"/>` : p.list ? '<w:pStyle w:val="ListParagraph"/>' : '') +
        (p.list ? `<w:numPr><w:ilvl w:val="${p.list[1]}"/><w:numId w:val="${p.list[0]}"/></w:numPr>` : '') +
        (rtl ? '<w:bidi/>' : '') +
        (align && align !== 'start' ? `<w:jc w:val="${side ?? (align === 'end' ? 'right' : align)}"/>` : '');
      const content = runs
        .map((r) => {
          if ('xml' in r) return r.xml === '<w:br/>' ? '<w:r><w:br/></w:r>' : r.xml;
          const body = r.text
            .split('\n')
            .map((t) => (t ? `<w:t xml:space="preserve">${esc(t)}</w:t>` : ''))
            .join('<w:br/>');
          const x = `<w:r>${props(r.look, p.style, rtl && RTL.test(r.text))}${body}</w:r>`;
          const y = r.look.link
            ? `<w:hyperlink r:id="${link('hyperlink', r.look.link, true)}">${x}</w:hyperlink>`
            : x;
          // Marks for now: only the first and the last of each comment stay.
          const marks = (r.look.about ?? []).map((n) => [`<!--${n}-->`, `<!--/${n}-->`]);
          return marks.reduce((t, [a, b]) => a + t + b, y);
        })
        .join('');
      out += `<w:p>${pr && `<w:pPr>${pr}</w:pPr>`}${content}</w:p>`;
      runs = [];
    };
    const walk = (node: Node, look: Look, p: Para, depth: number, pre: boolean) => {
      for (const n of node.childNodes) {
        if (n.nodeType === 3) {
          let text = n.textContent ?? '';
          if (!pre) {
            text = text.replace(/[ \t\r\n]+/g, ' ');
            const last = runs[runs.length - 1];
            if (!last || ('text' in last ? / $/.test(last.text) : last.xml === '<w:br/>'))
              text = text.replace(/^ /, '');
          }
          if (text) runs.push({ text, look });
          continue;
        }
        if (n.nodeType !== 1) continue;
        const el = n as HTMLElement;
        const tag = el.tagName;
        const css = el.style;
        if (tag === 'BR') runs.push({ xml: '<w:br/>' });
        else if (tag === 'IMG') {
          const xml = image(el);
          if (xml) runs.push({ xml });
        } else if (tag === 'HR') {
          flush(p);
          out += /break-after:\s*page/.test(el.getAttribute('style') ?? '')
            ? '<w:p><w:r><w:br w:type="page"/></w:r></w:p>'
            : '<w:p><w:pPr><w:pBdr><w:bottom w:val="single" w:sz="6" w:space="1" w:color="AAAAAA"/></w:pBdr></w:pPr></w:p>';
        } else if (tag === 'TABLE') {
          flush(p);
          out += table(el);
        } else if (tag === 'UL' || tag === 'OL') {
          flush(p);
          const num = tag === 'UL' ? 1 : ++lists;
          walk(el, look, { ...p, style: undefined, list: [num, Math.min(8, depth)] }, depth + 1, pre);
          flush(p);
        } else {
          const next: Look = { ...look };
          if (/^(B|STRONG|TH)$/.test(tag)) next.b = true;
          if (/^(I|EM)$/.test(tag)) next.i = true;
          if (tag === 'U') next.u = true;
          if (/^(S|STRIKE|DEL)$/.test(tag)) next.s = true;
          if (/^(CODE|PRE)$/.test(tag)) next.code = true;
          if (tag === 'SUP') next.sup = true;
          if (tag === 'SUB') next.sub = true;
          if (el.dataset.comment) {
            const { comment: id, note = '', by = '' } = el.dataset;
            if (note.trim()) {
              if (!said.has(id)) said.set(id, { n: said.size, note, by });
              next.about = [...(look.about ?? []), said.get(id)!.n];
            }
          }
          if (tag === 'MARK') next.bg = 'FBE38A';
          if (tag === 'A' && /^(https?:|mailto:)/i.test(el.getAttribute('href') ?? ''))
            next.link = el.getAttribute('href')!;
          if (tag === 'FONT' && el.getAttribute('size'))
            next.size = FONT_SIZES[parseInt(el.getAttribute('size')!)] || undefined;
          if (css.fontWeight) next.b = css.fontWeight === 'bold' || +css.fontWeight >= 600;
          if (css.fontStyle) next.i = css.fontStyle === 'italic';
          const line = css.textDecorationLine || css.textDecoration;
          if (/underline/.test(line)) next.u = true;
          if (/line-through/.test(line)) next.s = true;
          if (css.color) next.color = toHex(css.color) || undefined;
          if (css.backgroundColor) next.bg = toHex(css.backgroundColor) || undefined;
          const size = /^([\d.]+)(em|rem|%|px|pt)$/.exec(css.fontSize);
          if (size)
            next.size =
              (look.size ?? 1) * (+size[1] / { em: 1, rem: 1, '%': 100, px: 17, pt: 12.75 }[size[2] as 'em']);
          if (!BLOCK.test(tag)) {
            walk(el, next, p, depth, pre);
            continue;
          }
          flush(p);
          const own: Para = {
            ...p,
            align: css.textAlign || el.getAttribute('align') || p.align,
            dir: el.getAttribute('dir') || p.dir,
          };
          if (/^H[1-6]$/.test(tag)) ((own.style = `Heading${Math.min(3, +tag[1])}`), (next.b = undefined));
          else if (tag === 'BLOCKQUOTE') own.style = 'Quote';
          const before = out.length;
          walk(el, next, own, depth, pre || tag === 'PRE');
          // An empty line that someone typed stays an empty line.
          flush(own, out.length === before && /^(P|DIV|LI|H\d)$/.test(tag));
        }
      }
    };
    walk(parent, first.style === 'th' ? { b: true } : {}, { ...first, style: undefined }, 0, false);
    flush({ ...first, style: undefined });
    return out;
  }

  function table(t: Element): string {
    const rows = [...t.querySelectorAll('tr')].filter((r) => r.closest('table') === t);
    const held: (undefined | { left: number; cols: number })[] = [];
    let width = 1;
    const cell = (cols: number, merge: string, body: string) =>
      `<w:tc><w:tcPr><w:tcW w:w="0" w:type="auto"/>${cols > 1 ? `<w:gridSpan w:val="${cols}"/>` : ''}${merge}</w:tcPr>${body}</w:tc>`;
    const xml = rows.map((tr) => {
      let col = 0;
      let out = '';
      const down = () => {
        for (let h = held[col]; h && h.left > 0; h = held[col]) {
          out += cell(h.cols, '<w:vMerge/>', '<w:p/>');
          h.left--;
          col += h.cols;
        }
      };
      for (const td of [...tr.children] as HTMLTableCellElement[]) {
        down();
        const cols = Math.min(60, Math.max(1, parseInt(td.getAttribute('colspan') ?? '1') || 1));
        const span = Math.min(500, Math.max(1, parseInt(td.getAttribute('rowspan') ?? '1') || 1));
        const body = convert(td, {
          style: td.tagName === 'TH' ? 'th' : undefined,
          align: td.style.textAlign || undefined,
        });
        // A cell has to end with a paragraph.
        out += cell(
          cols,
          span > 1 ? '<w:vMerge w:val="restart"/>' : '',
          /<\/w:p>$|<w:p\/>$/.test(body) ? body : `${body}<w:p/>`,
        );
        held[col] = { left: span - 1, cols };
        col += cols;
      }
      down();
      width = Math.max(width, col);
      return out && `<w:tr>${out}</w:tr>`;
    });
    if (!xml.some(Boolean)) return '';
    const line = ['top', 'left', 'bottom', 'right', 'insideH', 'insideV']
      .map((s) => `<w:${s} w:val="single" w:sz="4" w:space="0" w:color="BBBBBB"/>`)
      .join('');
    const grid = `<w:gridCol w:w="${Math.floor(9026 / width)}"/>`.repeat(width);
    const rtl = isRtl(t.textContent ?? '') ? '<w:bidiVisual/>' : '';
    return `<w:tbl><w:tblPr>${rtl}<w:tblW w:w="5000" w:type="pct"/><w:tblBorders>${line}</w:tblBorders><w:tblCellMar><w:left w:w="100" w:type="dxa"/><w:right w:w="100" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>${grid}</w:tblGrid>${xml.join('')}</w:tbl><w:p/>`;
  }

  let body = convert(root, {});
  for (const { n } of said.values()) {
    const [open, shut] = [`<!--${n}-->`, `<!--/${n}-->`];
    const a = body.indexOf(open);
    if (a < 0) continue;
    // Words that were copied elsewhere with their comment are not part of it: Word knows one stretch only.
    let b = body.indexOf(shut, a);
    for (let next = body.indexOf(open, b); next >= 0; next = body.indexOf(open, b)) {
      if (/<w:(t|drawing)[ >]/.test(body.slice(b, next))) break;
      b = body.indexOf(shut, next);
    }
    const clean = (t: string) => t.replaceAll(open, '').replaceAll(shut, '');
    body = `${body.slice(0, a)}<w:commentRangeStart w:id="${n}"/>${clean(body.slice(a, b))}<w:commentRangeEnd w:id="${n}"/><w:r><w:commentReference w:id="${n}"/></w:r>${clean(body.slice(b))}`;
  }
  if (said.size) {
    link('comments', 'comments.xml');
    files['word/comments.xml'] = strToU8(
      `${HEAD}<w:comments ${W}>${[...said.values()]
        .map(
          (c) =>
            `<w:comment w:id="${c.n}" w:author="${esc(c.by || ME)}" w:initials="${esc((c.by || 'B')[0])}">${c.note
              .split('\n')
              .map((t) => `<w:p><w:r><w:t xml:space="preserve">${esc(t)}</w:t></w:r></w:p>`)
              .join('')}</w:comment>`,
        )
        .join('')}</w:comments>`,
    );
  }
  const parts: { kind: 'header' | 'footer'; id: string }[] = [];
  const edge = (kind: 'header' | 'footer', words = '', numbers?: PageLook['numbers']) => {
    if (!words && !numbers) return;
    const run = (x: string) => `<w:r><w:rPr><w:color w:val="555555"/><w:sz w:val="18"/></w:rPr>${x}</w:r>`;
    const text = (t: string) => run(`<w:t xml:space="preserve">${esc(t)}</w:t>`);
    const field = (f: string) => `<w:fldSimple w:instr=" ${f} ">${run('<w:t>1</w:t>')}</w:fldSimple>`;
    const rtl = words ? isRtl(words) : isRtl(root.textContent ?? '');
    const number = numbers
      ? run('<w:tab/>') + field('PAGE') + (numbers === 'all' ? text(' / ') + field('NUMPAGES') : '')
      : '';
    const tag = kind === 'header' ? 'hdr' : 'ftr';
    files[`word/${kind}1.xml`] = strToU8(
      `${HEAD}<w:${tag} ${W}><w:p><w:pPr><w:tabs><w:tab w:val="right" w:pos="9026"/></w:tabs>${rtl ? '<w:bidi/>' : ''}</w:pPr>${words ? text(words) : ''}${number}</w:p></w:${tag}>`,
    );
    parts.push({ kind, id: link(kind, `${kind}1.xml`) });
  };
  edge('header', look.top);
  edge('footer', look.bottom, look.numbers);
  const level = (i: number, fmt: string, text: string) =>
    `<w:lvl w:ilvl="${i}"><w:start w:val="1"/><w:numFmt w:val="${fmt}"/><w:lvlText w:val="${text}"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="${720 + i * 360}" w:hanging="360"/></w:pPr></w:lvl>`;
  const nine = Array.from({ length: 9 }, (_, i) => i);
  const style = (id: string, name: string, p: string, r: string, type = 'paragraph') =>
    `<w:style w:type="${type}" w:styleId="${id}"${id === 'Normal' ? ' w:default="1"' : ''}><w:name w:val="${name}"/>${id === 'Normal' || type !== 'paragraph' ? '' : '<w:basedOn w:val="Normal"/>'}<w:qFormat/>${p && `<w:pPr>${p}</w:pPr>`}${r && `<w:rPr>${r}</w:rPr>`}</w:style>`;
  const heading = (n: number, before: number) =>
    style(
      `Heading${n}`,
      `heading ${n}`,
      `<w:keepNext/><w:spacing w:before="${before}" w:after="80" w:line="264" w:lineRule="auto"/><w:outlineLvl w:val="${n - 1}"/>`,
      `<w:b/><w:bCs/><w:sz w:val="${SIZES[`Heading${n}`]}"/><w:szCs w:val="${SIZES[`Heading${n}`]}"/>`,
    );
  Object.assign(files, {
    '[Content_Types].xml': strToU8(
      `${HEAD}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Default Extension="jpeg" ContentType="image/jpeg"/><Default Extension="gif" ContentType="image/gif"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/word/numbering.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml"/>${said.size ? '<Override PartName="/word/comments.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.comments+xml"/>' : ''}${parts.map((p) => `<Override PartName="/word/${p.kind}1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.${p.kind}+xml"/>`).join('')}<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>`,
    ),
    '_rels/.rels': strToU8(
      `${HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="r1" Type="${R}/officeDocument" Target="word/document.xml"/><Relationship Id="r2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>`,
    ),
    'docProps/core.xml': strToU8(
      `${HEAD}<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>${esc(title)}</dc:title></cp:coreProperties>`,
    ),
    'word/document.xml': strToU8(
      `${HEAD}<w:document ${W} xmlns:r="${R}" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"><w:body>${body || '<w:p/>'}<w:sectPr>${parts.map((p) => `<w:${p.kind}Reference w:type="default" r:id="${p.id}"/>`).join('')}<w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr></w:body></w:document>`,
    ),
    'word/styles.xml': strToU8(
      `${HEAD}<w:styles ${W}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Georgia" w:hAnsi="Georgia" w:eastAsia="Georgia" w:cs="Times New Roman"/><w:sz w:val="22"/><w:szCs w:val="22"/><w:lang w:val="${lang}"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="140" w:line="300" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>${style('Normal', 'Normal', '', '')}${heading(1, 320)}${heading(2, 260)}${heading(3, 200)}${style('Quote', 'Quote', '<w:pBdr><w:left w:val="single" w:sz="12" w:space="10" w:color="BBBBBB"/></w:pBdr><w:ind w:left="360"/>', '<w:color w:val="555555"/>')}${style('ListParagraph', 'List Paragraph', '<w:spacing w:after="60"/>', '')}${style('Hyperlink', 'Hyperlink', '', '<w:color w:val="0B5D91"/><w:u w:val="single"/>', 'character')}</w:styles>`,
    ),
    'word/numbering.xml': strToU8(
      `${HEAD}<w:numbering ${W}><w:abstractNum w:abstractNumId="0"><w:multiLevelType w:val="hybridMultilevel"/>${nine.map((i) => level(i, 'bullet', '•◦▪'[i % 3])).join('')}</w:abstractNum><w:abstractNum w:abstractNumId="1"><w:multiLevelType w:val="multilevel"/>${nine.map((i) => level(i, ['decimal', 'lowerLetter', 'lowerRoman'][i % 3], `%${i + 1}.`)).join('')}</w:abstractNum><w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num>${Array.from(
        { length: lists - 1 },
        (_, k) =>
          `<w:num w:numId="${k + 2}"><w:abstractNumId w:val="1"/>${nine.map((i) => `<w:lvlOverride w:ilvl="${i}"><w:startOverride w:val="1"/></w:lvlOverride>`).join('')}</w:num>`,
      ).join('')}</w:numbering>`,
    ),
    'word/_rels/document.xml.rels': strToU8(
      `${HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${rels.join('')}</Relationships>`,
    ),
  });
  return zipSync(files, { level: 6 });
}
