import { strFromU8, strToU8, unzipSync, zipSync, type Zippable } from 'fflate';
import { textDir } from '@/os/util';
import { chartItems, type ChartKind } from './chart';
import { chartXml } from './chart-xml';
import { cellId } from './sheet';
import { writeXlsx } from './xlsx';
import { imageSize } from './docx';
import { alignOf, indentOf, type Item, type Page } from './page';
import { commands, isPath, SHAPES } from './shapes';

/** PowerPoint presentations: .pptx to our slides and back. */
export interface Slide extends Page {
  id: string;
  notes: string;
}
/** A text read from a file stands in a box: once its height is known it can be put at the right place. */
export interface Placed extends Item {
  box?: { h: number; anchor: 't' | 'ctr' | 'b' };
}

type Loose = Omit<Item, 'id'>;
const MAX = 600 * 1024 * 1024;
/** EMU in one of our units: a wide PowerPoint slide is 1280 by 720. */
const U = 9525;
const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const OFFICE = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const PKG = 'http://schemas.openxmlformats.org/package/2006';
const NS = `xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="${OFFICE}" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"`;
const esc = (s: string) =>
  s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    // XML has no way to write these.
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '');

/* ---------- Reading ---------- */

const kids = (e: Element | null | undefined, tag: string) =>
  e ? [...e.children].filter((c) => c.localName === tag) : [];
const kid = (e: Element | null | undefined, ...path: string[]): Element | undefined =>
  path.reduce<Element | undefined>((x, tag) => kids(x, tag)[0], e ?? undefined);
const attr = (e: Element | undefined, name: string) => {
  for (const a of e?.attributes ?? []) if (a.localName === name) return a.value;
};
const num = (e: Element | undefined, name: string) => {
  const v = Number(attr(e, name) ?? NaN);
  return Number.isFinite(v) ? v : undefined;
};
const TYPES: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  bmp: 'image/bmp',
  webp: 'image/webp',
};
function base64(b: Uint8Array): string {
  let s = '';
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(s);
}
const PRESET: Record<string, string> = {
  black: '000000',
  white: 'ffffff',
  red: 'ff0000',
  green: '008000',
  blue: '0000ff',
  yellow: 'ffff00',
  gray: '808080',
  grey: '808080',
  orange: 'ffa500',
};
const linear = (x: number) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4);
const screen = (x: number) => (x <= 0.0031308 ? x * 12.92 : 1.055 * x ** (1 / 2.4) - 0.055);
/** Lighter or darker, the way Office writes the shades of a theme. */
function shade(hex: string, e: Element): string {
  let c = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  for (const m of e.children) {
    const v = (num(m, 'val') ?? 100_000) / 100_000;
    if (m.localName === 'lumMod') c = c.map((x) => x * v);
    else if (m.localName === 'shade') c = c.map((x) => screen(linear(x) * v));
    else if (m.localName === 'lumOff') c = c.map((x) => x + v);
    else if (m.localName === 'tint') c = c.map((x) => screen(1 - (1 - linear(x)) * v));
  }
  return `#${c
    .map((x) =>
      Math.round(Math.max(0, Math.min(1, x)) * 255)
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`;
}
interface Part {
  path: string;
  root: Element;
  rels: Map<string, { target: string; type: string }>;
}
interface Frame {
  x: number;
  y: number;
  w: number;
  h: number;
  angle: number;
}

/** A shape drawn by hand, on our square of 1000 by 1000. */
function outline(geom: Element | undefined): string | undefined {
  const out: string[] = [];
  for (const p of kids(kid(geom, 'pathLst'), 'path')) {
    const [w, h] = [num(p, 'w') || 0, num(p, 'h') || 0];
    if (!w || !h) continue;
    let [px, py] = [0, 0];
    const to = (x: number, y: number) => {
      [px, py] = [x, y];
      return `${Math.round((x / w) * 1e5) / 100} ${Math.round((y / h) * 1e5) / 100}`;
    };
    for (const c of p.children) {
      const pts = kids(c, 'pt').map((q) => [num(q, 'x') ?? 0, num(q, 'y') ?? 0] as const);
      const letter = { moveTo: 'M', lnTo: 'L', cubicBezTo: 'C', quadBezTo: 'Q' }[c.localName];
      if (letter) out.push(letter + pts.map(([x, y]) => to(x, y)).join(' '));
      else if (c.localName === 'close') out.push('Z');
      else if (c.localName === 'arcTo') {
        const [rx, ry] = [num(c, 'wR') ?? 0, num(c, 'hR') ?? 0];
        const from = ((num(c, 'stAng') ?? 0) / 60_000) * (Math.PI / 180);
        const turn = ((num(c, 'swAng') ?? 0) / 60_000) * (Math.PI / 180);
        const [cx, cy] = [px - rx * Math.cos(from), py - ry * Math.sin(from)];
        for (let n = 1; n <= 16; n++) {
          const a = from + (turn * n) / 16;
          out.push(`L${to(cx + rx * Math.cos(a), cy + ry * Math.sin(a))}`);
        }
      }
    }
  }
  const path = out.join('');
  return isPath(path) ? path : undefined;
}

export function readPptx(data: Uint8Array): {
  w: number;
  h: number;
  slides: (Omit<Slide, 'items'> & { items: Placed[] })[];
  /** Charts and other parts we cannot show. */
  left: number;
} {
  let total = 0;
  let zip: Record<string, Uint8Array>;
  try {
    zip = unzipSync(data, {
      filter: (f) => (total += f.originalSize) < MAX && /\.(xml|rels|png|jpe?g|gif|bmp|webp)$/i.test(f.name),
    });
  } catch {
    throw new Error('This presentation is damaged or protected by a password.');
  }
  const xml = (path: string) => {
    const f = zip[path];
    if (!f) return undefined;
    const d = new DOMParser().parseFromString(strFromU8(f), 'application/xml');
    return d.getElementsByTagName('parsererror').length ? undefined : d.documentElement;
  };
  const parts = new Map<string, Part | undefined>();
  const part = (path: string): Part | undefined => {
    if (parts.has(path)) return parts.get(path);
    const root = xml(path);
    const at = path.lastIndexOf('/');
    const dir = path.slice(0, at + 1);
    const rels: Part['rels'] = new Map();
    for (const r of kids(xml(`${dir}_rels/${path.slice(at + 1)}.rels`), 'Relationship')) {
      if (attr(r, 'TargetMode') === 'External') continue;
      const target = attr(r, 'Target') ?? '';
      rels.set(attr(r, 'Id') ?? '', {
        target: new URL(target, `http://x/${dir}`).pathname.slice(1),
        type: (attr(r, 'Type') ?? '').split('/').pop()!,
      });
    }
    const p = root && { path, root, rels };
    parts.set(path, p);
    return p;
  };
  const linked = (p: Part | undefined, type: string) => {
    for (const r of p?.rels.values() ?? []) if (r.type === type) return part(r.target);
  };
  const show = part('ppt/presentation.xml');
  if (!show) throw new Error('This file is not a PowerPoint presentation.');
  const size = kid(show.root, 'sldSz');
  const W = Math.min(8000, Math.max(100, (num(size, 'cx') ?? 12_192_000) / U));
  const H = Math.min(8000, Math.max(100, (num(size, 'cy') ?? 6_858_000) / U));
  let left = 0;
  let count = 0;
  const pictures = new Map<string, string | null>();
  const picture = (p: Part, id: string | undefined): string | null => {
    const path = p.rels.get(id ?? '')?.target;
    if (!path) return null;
    if (!pictures.has(path)) {
      const type = TYPES[path.split('.').pop()!.toLowerCase()];
      const f = zip[path];
      pictures.set(path, type && f ? `data:${type};base64,${base64(f)}` : null);
    }
    return pictures.get(path)!;
  };

  const slide = (p: Part): Omit<Slide, 'items'> & { items: Placed[] } => {
    const layout = linked(p, 'slideLayout');
    const master = linked(layout, 'slideMaster');
    const theme = linked(master, 'theme');
    const scheme = kid(theme?.root, 'themeElements', 'clrScheme');
    const map = kid(master?.root, 'clrMap');
    const over =
      kid(p.root, 'clrMapOvr', 'overrideClrMapping') ?? kid(layout?.root, 'clrMapOvr', 'overrideClrMapping');
    /** The colour inside a fill, or undefined when there is none. */
    const color = (e: Element | undefined, own?: string): string | undefined => {
      const c = e?.children[0];
      if (!c) return;
      const v = attr(c, 'val') ?? '';
      if (c.localName === 'srgbClr') return shade(/^[0-9a-f]{6}$/i.test(v) ? v : '000000', c);
      if (c.localName === 'sysClr') return shade(attr(c, 'lastClr') ?? '000000', c);
      if (c.localName === 'prstClr') return shade(PRESET[v] ?? '000000', c);
      if (c.localName === 'schemeClr') {
        if (v === 'phClr') return own;
        const name = attr(over, v) ?? attr(map, v) ?? v;
        const s = kid(scheme, name)?.children[0];
        const hex = attr(s, 'lastClr') ?? attr(s, 'val') ?? '';
        return shade(/^[0-9a-f]{6}$/i.test(hex) ? hex : '000000', c);
      }
    };
    /** One colour for any fill: a gradient gives its middle one. */
    const fill = (e: Element | undefined, own?: string): string | undefined => {
      const solid = kid(e, 'solidFill');
      if (solid) return color(solid, own);
      const stops = kids(kid(e, 'gradFill', 'gsLst'), 'gs');
      if (stops.length) return color(stops[stops.length >> 1], own);
      const pattern = kid(e, 'pattFill', 'bgClr');
      return pattern && color(pattern, own);
    };
    const items: Placed[] = [];
    const push = (i: Omit<Placed, 'id'>) => void items.push({ id: `p${count++}`, ...i });

    let bg = '#ffffff';
    for (const q of [p, layout, master]) {
      const b = kid(q?.root, 'cSld', 'bg');
      if (!b || !q) continue;
      const pr = kid(b, 'bgPr');
      const pic = picture(q, attr(kid(pr, 'blipFill', 'blip'), 'embed'));
      bg = (pr ? fill(pr) : color(kid(b, 'bgRef'))) ?? '#ffffff';
      if (pic) push({ kind: 'image', x: 0, y: 0, w: W, h: H, angle: 0, color: '#000000', src: pic });
      break;
    }

    /** The same placeholder on the layout and the master, where its place and looks are kept. */
    const holders = (sp: Element, from: Part) => {
      const ph = kid(sp, 'nvSpPr', 'nvPr', 'ph') ?? kid(sp, 'nvPicPr', 'nvPr', 'ph');
      if (!ph) return { type: undefined, list: [] as Element[] };
      const type = attr(ph, 'type') ?? 'body';
      const same = (a: string, b: string) => {
        const base = (t: string) =>
          t === 'ctrTitle'
            ? 'title'
            : ['subTitle', 'obj', 'half', 'pic', 'tbl', 'chart'].includes(t)
              ? 'body'
              : t;
        return base(a) === base(b);
      };
      const find = (q: Part | undefined, byIndex: boolean) => {
        const all = kids(kid(q?.root, 'cSld', 'spTree'), 'sp').map((s) => ({
          s,
          ph: kid(s, 'nvSpPr', 'nvPr', 'ph'),
        }));
        const idx = attr(ph, 'idx');
        return (
          (byIndex && idx ? all.find((o) => o.ph && attr(o.ph, 'idx') === idx) : undefined) ??
          all.find((o) => o.ph && same(attr(o.ph, 'type') ?? 'body', type))
        )?.s;
      };
      const list = [from === p ? find(layout, true) : undefined, find(master, false)].filter(
        (s): s is Element => !!s,
      );
      return { type, list };
    };
    const frame = (x: Element | undefined, at: (f: Frame) => Frame): Frame | undefined => {
      const [off, ext] = [kid(x, 'off'), kid(x, 'ext')];
      if (!off || !ext) return;
      return at({
        x: (num(off, 'x') ?? 0) / U,
        y: (num(off, 'y') ?? 0) / U,
        w: (num(ext, 'cx') ?? 0) / U,
        h: (num(ext, 'cy') ?? 0) / U,
        angle: (num(x, 'rot') ?? 0) / 60_000,
      });
    };
    const turned = (a: number) => (((a % 360) + 540) % 360) - 180;

    const text = (
      body: Element | undefined,
      f: Frame,
      o: { styles: (Element | undefined)[]; bodies: (Element | undefined)[]; own?: string },
    ) => {
      const paras = kids(body, 'p');
      const lines = paras.map((q) =>
        [...q.children]
          .map((r) =>
            r.localName === 'r' || r.localName === 'fld'
              ? (kid(r, 't')?.textContent ?? '')
              : r.localName === 'br'
                ? '\n'
                : '',
          )
          .join(''),
      );
      while (lines.length && !lines[lines.length - 1].trim()) lines.pop();
      while (lines.length && !lines[0].trim()) (lines.shift(), paras.shift());
      if (!lines.length) return;
      const main = paras[lines.findIndex((l) => l.trim())];
      const level = (num(kid(main, 'pPr'), 'lvl') ?? 0) + 1;
      const run = kids(main, 'r')[0] ?? kids(main, 'fld')[0];
      // From the letters themselves to the master: the first one that says something wins.
      const ps = [kid(main, 'pPr'), ...o.styles.map((s) => kid(s, `lvl${level}pPr`) ?? kid(s, 'defPPr'))];
      const rs = [kid(run, 'rPr'), ...ps.map((x) => kid(x, 'defRPr'))];
      const first = <T>(list: (Element | undefined)[], get: (e: Element) => T | undefined) => {
        for (const e of list) {
          const v = e && get(e);
          if (v !== undefined) return v;
        }
      };
      const inset = (name: string, base: number) => first(o.bodies, (e) => num(e, name)) ?? base;
      const [l, t, r, b] = [
        inset('lIns', 91_440) / U,
        inset('tIns', 45_720) / U,
        inset('rIns', 91_440) / U,
        inset('bIns', 45_720) / U,
      ];
      const fitted = (num(kid(o.bodies[0], 'normAutofit'), 'fontScale') ?? 100_000) / 100_000;
      const points = (first(rs, (e) => num(e, 'sz')) ?? 1800) / 100;
      const algn = first(ps, (e) => attr(e, 'algn'));
      const face = first(rs, (e) => attr(kid(e, 'latin'), 'typeface')) ?? '';
      const anchor = first(o.bodies, (e) => attr(e, 'anchor')) ?? 't';
      const bold = first(rs, (e) => attr(e, 'b'));
      const dots = first(ps, (e) =>
        kid(e, 'buNone')
          ? false
          : kid(e, 'buChar') || kid(e, 'buAutoNum') || kid(e, 'buBlip')
            ? true
            : undefined,
      );
      const caps = first(rs, (e) => attr(e, 'cap')) === 'all';
      const words = lines.join('\n');
      push({
        kind: 'text',
        x: f.x + l,
        y: f.y + t,
        w: Math.max(8, f.w - l - r),
        h: Math.max(1, f.h - t - b),
        angle: f.angle,
        text: caps ? words.toLocaleUpperCase() : words,
        size: Math.max(1, (points * fitted) / 0.75),
        bold: bold === '1' || bold === 'true',
        color:
          first(rs.slice(0, 3), (e) => fill(e)) ?? o.own ?? first(rs.slice(3), (e) => fill(e)) ?? ink('tx1'),
        ...(algn === 'ctr' ? { align: 'center' as const } : algn === 'r' ? { align: 'right' as const } : {}),
        ...(/georgia|times|garamond|serif|cambria|roman/i.test(face) && !/sans/i.test(face)
          ? { font: 'Classic' }
          : {}),
        ...(dots ? { list: true } : {}),
        box: { h: Math.max(1, f.h - t - b), anchor: anchor === 'ctr' || anchor === 'b' ? anchor : 't' },
      });
    };
    const ink = (name: string) => {
      const s = kid(scheme, attr(over, name) ?? attr(map, name) ?? 'dk1')?.children[0];
      return `#${attr(s, 'lastClr') ?? attr(s, 'val') ?? '000000'}`;
    };

    const table = (t: Element, f: Frame) => {
      const cols = kids(kid(t, 'tblGrid'), 'gridCol').map((c) => (num(c, 'w') ?? 0) / U);
      let y = f.y;
      // The usual table style of PowerPoint: a coloured head and pale bands.
      const look = kid(t, 'tblPr');
      const styled = !!kid(look, 'tableStyleId');
      const on = (name: string) => styled && attr(look, name) === '1';
      const accent = ink('accent1');
      const pale = (v: number) =>
        `#${[1, 3, 5]
          .map((i) =>
            Math.round(255 - (255 - parseInt(accent.slice(i, i + 2), 16)) * v)
              .toString(16)
              .padStart(2, '0'),
          )
          .join('')}`;
      for (const [n, row] of kids(t, 'tr').entries()) {
        const h = (num(row, 'h') ?? 0) / U;
        let x = f.x;
        for (const [c, cell] of kids(row, 'tc').entries()) {
          const span = num(cell, 'gridSpan') ?? 1;
          const w = cols.slice(c, c + span).reduce((a, b) => a + b, 0);
          const pr = kid(cell, 'tcPr');
          if (!attr(cell, 'hMerge') && !attr(cell, 'vMerge')) {
            const head = on('firstRow') && !n;
            const band = on('bandRow') ? pale((n + (on('firstRow') ? 1 : 0)) % 2 ? 0.2 : 0.4) : undefined;
            const back = kid(pr, 'noFill') ? undefined : (fill(pr) ?? (head ? accent : band));
            if (back) push({ kind: 'rect', x, y, w, h, angle: 0, color: back });
            text(
              kid(cell, 'txBody'),
              { x, y, w, h, angle: 0 },
              {
                styles: [],
                bodies: [pr],
                own: head ? ink('bg1') : styled ? ink('tx1') : undefined,
              },
            );
          }
          x += cols[c] ?? 0;
        }
        y += h;
        push({
          kind: 'rect',
          x: f.x,
          y: y - 0.5,
          w: cols.reduce((a, b) => a + b, 0),
          h: n ? 1 : 2,
          angle: 0,
          color: '#9aa3a8',
        });
      }
    };

    /** Columns, bars, lines and pies, drawn again with our shapes from the numbers kept in the file. */
    const chart = (q: Part | undefined, f: Frame): boolean => {
      const c = kid(q?.root, 'chart');
      const plots = [...(kid(c, 'plotArea')?.children ?? [])].filter((e) =>
        /^(bar|bar3D|line|area|pie|pie3D|doughnut)Chart$/.test(e.localName),
      );
      const series = plots.flatMap((p) =>
        kids(p, 'ser').map((s) => {
          const points = (e: Element | undefined) => {
            const cache = e?.children[0];
            const holder = kid(cache, 'numCache') ?? kid(cache, 'strCache') ?? cache;
            const out: string[] = [];
            for (const pt of kids(holder, 'pt')) out[num(pt, 'idx') ?? 0] = kid(pt, 'v')?.textContent ?? '';
            return out;
          };
          return {
            plot: p,
            node: s,
            names: points(kid(s, 'cat')),
            name: points(kid(s, 'tx'))[0] ?? '',
            values: Array.from(points(kid(s, 'val')), (v) => Number(v) || 0),
          };
        }),
      );
      const count = Math.min(200, Math.max(0, ...series.map((s) => s.values.length)));
      if (!count) return false;
      const paint = (n: number) => ink(`accent${(n % 6) + 1}`);
      const first = plots[0];
      const kind: ChartKind = first.localName.startsWith('pie')
        ? 'pie'
        : first.localName.startsWith('dough')
          ? 'ring'
          : attr(kid(first, 'barDir'), 'val') === 'bar'
            ? 'bars'
            : plots.every((e) => e.localName.startsWith('line'))
              ? 'lines'
              : 'columns';
      const round = kind === 'pie' || kind === 'ring';
      const slices = new Map(
        kids(series[0].node, 'dPt').map((d) => [num(kid(d, 'idx'), 'val'), fill(kid(d, 'spPr'))]),
      );
      const heading =
        [...(kid(c, 'title')?.getElementsByTagName('*') ?? [])]
          .filter((e) => e.localName === 't')
          .map((e) => e.textContent)
          .join('') ||
        (attr(kid(c, 'autoTitleDeleted'), 'val') === '0' && series.length === 1 ? series[0].name : '');
      push({
        kind: 'chart',
        ...f,
        color: fill(kid(q?.root, 'txPr', 'p', 'pPr', 'defRPr')) ?? ink('tx1'),
        chart: {
          kind,
          title: heading,
          names: series.map((s) => s.names).find((n) => n.length) ?? [],
          stacked: /tacked/.test(attr(kid(first, 'grouping'), 'val') ?? ''),
          series: series.map((s) => ({
            name: s.name,
            values: s.values.slice(0, count),
            as: s.plot.localName.startsWith('area')
              ? 'area'
              : kind !== 'lines' && s.plot.localName.startsWith('line')
                ? 'line'
                : undefined,
          })),
          colors: round
            ? Array.from({ length: count }, (_, n) => slices.get(n) ?? paint(n))
            : series.map((s, n) => fill(kid(s.node, 'spPr')) ?? fill(kid(s.node, 'spPr', 'ln')) ?? paint(n)),
        },
      });
      return true;
    };

    const tree = (t: Element | undefined, from: Part, at: (f: Frame) => Frame) => {
      for (const s of t?.children ?? []) {
        const pr = kid(s, 'spPr');
        if (s.localName === 'grpSp') {
          const x = kid(s, 'grpSpPr', 'xfrm');
          const [o, e, co, ce] = ['off', 'ext', 'chOff', 'chExt'].map((n) => kid(x, n));
          const [sx, sy] = [
            (num(e, 'cx') ?? 1) / (num(ce, 'cx') || num(e, 'cx') || 1),
            (num(e, 'cy') ?? 1) / (num(ce, 'cy') || num(e, 'cy') || 1),
          ];
          tree(s, from, (f) =>
            at(
              x
                ? {
                    x: (num(o, 'x') ?? 0) / U + (f.x - (num(co, 'x') ?? 0) / U) * sx,
                    y: (num(o, 'y') ?? 0) / U + (f.y - (num(co, 'y') ?? 0) / U) * sy,
                    w: f.w * sx,
                    h: f.h * sy,
                    angle: f.angle,
                  }
                : f,
            ),
          );
        } else if (s.localName === 'pic') {
          const f = frame(kid(pr, 'xfrm') ?? kid(holders(s, from).list[0], 'spPr', 'xfrm'), at);
          const src = picture(from, attr(kid(s, 'blipFill', 'blip'), 'embed'));
          if (!f) continue;
          if (!src) left++;
          else push({ kind: 'image', ...f, angle: turned(f.angle), color: '#000000', src });
        } else if (s.localName === 'graphicFrame') {
          const f = frame(kid(s, 'xfrm'), at);
          const tbl = kid(s, 'graphic', 'graphicData', 'tbl');
          const graph = kid(s, 'graphic', 'graphicData', 'chart');
          if (tbl && f) table(tbl, f);
          else if (graph && f && chart(part(from.rels.get(attr(graph, 'id') ?? '')?.target ?? ''), f))
            continue;
          else left++;
        } else if (s.localName === 'cxnSp') {
          const f = frame(kid(pr, 'xfrm'), at);
          const ln = kid(pr, 'ln');
          if (!f || kid(ln, 'noFill')) continue;
          const thick = Math.max(1, (num(ln, 'w') ?? 12_700) / U);
          const long = Math.hypot(f.w, f.h);
          const x = kid(pr, 'xfrm');
          const up = (attr(x, 'flipV') === '1') !== (attr(x, 'flipH') === '1');
          push({
            kind: 'rect',
            x: f.x + f.w / 2 - long / 2,
            y: f.y + f.h / 2 - thick / 2,
            w: long,
            h: thick,
            angle: turned(f.angle + ((Math.atan2(f.h, f.w) * 180) / Math.PI) * (up ? -1 : 1)),
            color: fill(ln) ?? color(kid(s, 'style', 'lnRef')) ?? '#808080',
          });
        } else if (s.localName === 'sp') {
          const { type, list } = holders(s, from);
          // Texts such as "Click to edit the title" on a layout are only there to be replaced.
          if (type && from !== p) continue;
          const f = frame(kid(pr, 'xfrm') ?? list.map((h) => kid(h, 'spPr', 'xfrm')).find(Boolean), at);
          if (!f) continue;
          const geom = attr(kid(pr, 'prstGeom'), 'prst') ?? 'rect';
          const line = kid(pr, 'ln');
          const back = kid(pr, 'noFill')
            ? undefined
            : (fill(pr) ?? (kid(pr, 'blipFill') ? undefined : color(kid(s, 'style', 'fillRef'))));
          const quiet = attr(kid(s, 'style', 'fillRef'), 'idx') === '0' && !fill(pr);
          const pic = picture(from, attr(kid(pr, 'blipFill', 'blip'), 'embed'));
          const adj = /val (\d+)/.exec(attr(kid(pr, 'prstGeom', 'avLst', 'gd'), 'fmla') ?? '')?.[1];
          const angle = turned(f.angle);
          const round =
            geom === 'roundRect' ? { round: Math.min(100, (Number(adj ?? 16_667) / 50_000) * 100) } : {};
          const path = outline(kid(pr, 'custGeom')) ?? SHAPES[geom];
          if (pic) push({ kind: 'image', ...f, angle, color: '#000000', src: pic, ...round });
          else if (back && !quiet && f.w > 0 && f.h > 0)
            push({
              kind: geom === 'ellipse' ? 'circle' : 'rect',
              ...f,
              angle,
              color: back,
              ...round,
              ...(path ? { path } : {}),
            });
          else if (line && fill(line) && f.w > 0 && f.h <= 2)
            push({
              kind: 'rect',
              ...f,
              h: Math.max(1, (num(line, 'w') ?? 12_700) / U),
              angle,
              color: fill(line)!,
            });
          const body = kid(s, 'txBody');
          const styles = kid(master?.root, 'txStyles');
          const base = /title/i.test(type ?? '')
            ? 'titleStyle'
            : type && !/^(dt|ftr|sldNum)$/.test(type)
              ? 'bodyStyle'
              : 'otherStyle';
          text(
            body,
            { ...f, angle },
            {
              styles: [
                kid(body, 'lstStyle'),
                ...list.map((h) => kid(h, 'txBody', 'lstStyle')),
                kid(styles, base),
                ...(type ? [] : [kid(show.root, 'defaultTextStyle')]),
              ],
              bodies: [kid(body, 'bodyPr'), ...list.map((h) => kid(h, 'txBody', 'bodyPr'))],
              own: color(kid(s, 'style', 'fontRef')),
            },
          );
        }
      }
    };
    const same = (f: Frame) => f;
    if (attr(p.root, 'showMasterSp') !== '0') {
      if (master && attr(layout?.root, 'showMasterSp') !== '0')
        tree(kid(master.root, 'cSld', 'spTree'), master, same);
      if (layout) tree(kid(layout.root, 'cSld', 'spTree'), layout, same);
    }
    tree(kid(p.root, 'cSld', 'spTree'), p, same);

    const notes = kids(kid(linked(p, 'notesSlide')?.root, 'cSld', 'spTree'), 'sp')
      .filter((s) => attr(kid(s, 'nvSpPr', 'nvPr', 'ph'), 'type') === 'body')
      .flatMap((s) => kids(kid(s, 'txBody'), 'p'))
      .map((q) =>
        kids(q, 'r')
          .map((r) => kid(r, 't')?.textContent ?? '')
          .join(''),
      )
      .join('\n')
      .trim();
    return { id: `s${count++}`, w: W, h: H, bg, items, notes };
  };

  const slides = kids(kid(show.root, 'sldIdLst'), 'sldId').flatMap((s) => {
    // Both the slide's number and its link are called "id": the link is the one with a namespace.
    const id = s.getAttributeNS(OFFICE, 'id') ?? s.getAttribute('r:id') ?? '';
    const p = part(show.rels.get(id)?.target ?? '');
    return p ? [slide(p)] : [];
  });
  if (!slides.length) throw new Error('This presentation has no slides.');
  return { w: W, h: H, slides, left };
}

/* ---------- Writing ---------- */

/** Fonts that computers have, close to ours. */
const FACE: Record<string, string> = {
  Classic: 'Georgia',
  Pixel: 'Courier New',
  Terminal: 'Courier New',
};
const emu = (v: number) => Math.round(v * U);

export function writePptx(
  deck: { w: number; h: number; slides: Slide[] },
  title: string,
  lang = 'en',
): Uint8Array {
  const files: Zippable = {};
  const put = (path: string, body: string) => void (files[path] = strToU8(HEAD + body));
  const rels = (path: string, list: [id: string, type: string, target: string][]) =>
    put(
      path,
      `<Relationships xmlns="${PKG}/relationships">${list.map(([id, type, target]) => `<Relationship Id="${id}" Type="${OFFICE}/${type}" Target="${target}"/>`).join('')}</Relationships>`,
    );
  const media = new Map<string, { path: string; size: [number, number] | null }>();
  const image = (src: string) => {
    let m = media.get(src);
    if (!m) {
      const [, ext, b64] = /^data:image\/(png|jpeg|gif);base64,(.*)$/s.exec(src) ?? [];
      if (!ext) return null;
      const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
      m = { path: `media/image${media.size + 1}.${ext}`, size: imageSize(bytes) };
      files[`ppt/${m.path}`] = [bytes, { level: 0 }];
      media.set(src, m);
    }
    return m;
  };
  const solid = (c: string) => `<a:solidFill><a:srgbClr val="${c.slice(1).toUpperCase()}"/></a:solidFill>`;
  const xfrm = (i: Loose) =>
    `<a:xfrm${i.angle ? ` rot="${Math.round((((i.angle % 360) + 360) % 360) * 60_000)}"` : ''}><a:off x="${emu(i.x)}" y="${emu(i.y)}"/><a:ext cx="${Math.max(1, emu(i.w))}" cy="${Math.max(1, emu(i.h))}"/></a:xfrm>`;
  const shape = (i: Loose) => {
    if (i.path && i.kind === 'rect') {
      const known = Object.keys(SHAPES).find((k) => SHAPES[k] === i.path);
      if (known) return `<a:prstGeom prst="${known}"><a:avLst/></a:prstGeom>`;
      const tag: Record<string, string> = { M: 'moveTo', L: 'lnTo', C: 'cubicBezTo', Q: 'quadBezTo' };
      const steps = commands(i.path)
        .map(([c, v]) => {
          if (c === 'Z') return '<a:close/>';
          let pts = '';
          for (let n = 0; n + 1 < v.length; n += 2)
            pts += `<a:pt x="${Math.round(v[n] * 100)}" y="${Math.round(v[n + 1] * 100)}"/>`;
          return `<a:${tag[c]}>${pts}</a:${tag[c]}>`;
        })
        .join('');
      return `<a:custGeom><a:avLst/><a:gdLst/><a:ahLst/><a:cxnLst/><a:rect l="0" t="0" r="r" b="b"/><a:pathLst><a:path w="100000" h="100000">${steps}</a:path></a:pathLst></a:custGeom>`;
    }
    const round = i.kind !== 'circle' && !!i.round;
    return `<a:prstGeom prst="${i.kind === 'circle' ? 'ellipse' : round ? 'roundRect' : 'rect'}"><a:avLst>${round ? `<a:gd name="adj" fmla="val ${Math.round(i.round! * 500)}"/>` : ''}</a:avLst></a:prstGeom>`;
  };
  const paragraphs = (i: Loose) => {
    const face = FACE[i.font ?? ''];
    const look = `${solid(i.color)}${face ? `<a:latin typeface="${face}"/><a:cs typeface="${face}"/>` : ''}`;
    const run = `sz="${Math.max(100, Math.min(400_000, Math.round(i.size! * 75)))}" b="${i.bold ? 1 : 0}"`;
    const algn = { left: 'l', center: 'ctr', right: 'r' }[alignOf(i)];
    const pad = emu(indentOf(i));
    return (i.text ?? '')
      .split('\n')
      .map((l) => {
        const rtl = textDir(i.text) === 'rtl';
        const dot = i.list && l.trim();
        return `<a:p><a:pPr${i.list ? ` marL="${pad}" indent="${dot ? -pad : 0}"` : ''} algn="${algn}"${rtl ? ' rtl="1"' : ''}><a:lnSpc><a:spcPct val="${i.list ? 121_000 : 93_000}"/></a:lnSpc><a:spcBef><a:spcPts val="0"/></a:spcBef>${dot ? '<a:buFont typeface="Arial"/><a:buChar char="•"/>' : '<a:buNone/>'}</a:pPr>${l ? `<a:r><a:rPr lang="${rtl ? 'ar' : lang}" ${run} dirty="0">${look}</a:rPr><a:t>${esc(l)}</a:t></a:r>` : `<a:endParaRPr lang="${lang}" ${run}/>`}</a:p>`;
      })
      .join('');
  };
  const TREE =
    '<p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>';
  const KEEP = '<p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr>';

  let charts = 0;
  deck.slides.forEach((s, n) => {
    const links: [string, string, string][] = [['r1', 'slideLayout', '../slideLayouts/slideLayout1.xml']];
    let k = 1;
    const write = (i: Loose): string => {
      k++;
      const head = (kind: string, name: string) =>
        `<p:nv${kind}Pr><p:cNvPr id="${k}" name="${name} ${k - 1}"/>`;
      if (i.kind === 'chart' && i.chart && !i.angle) {
        // A real chart, with its numbers in a small workbook, so that it can be changed over there.
        const c = i.chart;
        const at = ++charts;
        const id = `r${links.length + 1}`;
        links.push([id, 'chart', `../charts/chart${at}.xml`]);
        put(`ppt/charts/chart${at}.xml`, chartXml(c, i.color, FACE[i.font ?? ''], i.h));
        rels(`ppt/charts/_rels/chart${at}.xml.rels`, [['r1', 'package', `../embeddings/numbers${at}.xlsx`]]);
        const plain = (t: string) => t.replace(/^=/, ' =');
        const cells: Record<string, string> = {};
        c.names.forEach((t, r) => t && (cells[cellId(0, r + 1)] = plain(t)));
        c.series.forEach((x, n) => {
          if (x.name) cells[cellId(n + 1, 0)] = plain(x.name);
          x.values.forEach((v, r) => (cells[cellId(n + 1, r + 1)] = `${v}`));
        });
        files[`ppt/embeddings/numbers${at}.xlsx`] = [
          writeXlsx([{ name: 'Sheet1', cells, styles: {}, widths: {} }]),
          { level: 0 },
        ];
        const place = xfrm(i).replace(/(<\/?)a:xfrm/g, '$1p:xfrm');
        return `<p:graphicFrame>${head('GraphicFrame', 'Chart')}<p:cNvGraphicFramePr/><p:nvPr/></p:nvGraphicFramePr>${place}<a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/chart"><c:chart xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" r:id="${id}"/></a:graphicData></a:graphic></p:graphicFrame>`;
      }
      if (i.kind === 'chart') {
        // A turned chart, which PowerPoint does not have: its shapes stay together as a group.
        const at = xfrm(i);
        const inner = /<a:off.*(?=<\/a:xfrm>)/
          .exec(at)![0]
          .replace('a:off', 'a:chOff')
          .replace('a:ext', 'a:chExt');
        return `<p:grpSp>${head('GrpSp', 'Chart')}<p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr>${at.replace('</a:xfrm>', `${inner}</a:xfrm>`)}</p:grpSpPr>${i.chart ? chartItems(i.chart, i, i.color, i.font).map(write).join('') : ''}</p:grpSp>`;
      }
      if (i.kind === 'image') {
        const m = i.src && image(i.src);
        if (!m) return '';
        const id = `r${links.length + 1}`;
        links.push([id, 'image', `../${m.path}`]);
        // Our pictures fill their frame: what stands out is cropped.
        let crop = '';
        if (m.size) {
          const [pw, ph] = m.size;
          const scale = Math.max(i.w / pw, i.h / ph);
          const [cx, cy] = [(1 - i.w / (pw * scale)) / 2, (1 - i.h / (ph * scale)) / 2].map((v) =>
            Math.round(v * 100_000),
          );
          if (cx > 0 || cy > 0) crop = `<a:srcRect l="${cx}" t="${cy}" r="${cx}" b="${cy}"/>`;
        }
        return `<p:pic>${head('Pic', 'Picture')}<p:cNvPicPr/><p:nvPr/></p:nvPicPr><p:blipFill><a:blip r:embed="${id}"/>${crop}<a:stretch><a:fillRect/></a:stretch></p:blipFill><p:spPr>${xfrm(i)}${shape(i)}</p:spPr></p:pic>`;
      }
      if (i.kind === 'text')
        return `<p:sp>${head('Sp', 'Text')}<p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr><p:spPr>${xfrm(i)}${shape({ ...i, round: 0 })}<a:noFill/></p:spPr><p:txBody><a:bodyPr wrap="square" lIns="0" tIns="0" rIns="0" bIns="0"><a:noAutofit/></a:bodyPr><a:lstStyle/>${paragraphs(i)}</p:txBody></p:sp>`;
      return `<p:sp>${head('Sp', 'Shape')}<p:cNvSpPr/><p:nvPr/></p:nvSpPr><p:spPr>${xfrm(i)}${shape(i)}${solid(i.color)}<a:ln><a:noFill/></a:ln></p:spPr><p:txBody><a:bodyPr/><a:lstStyle/><a:p><a:endParaRPr lang="${lang}"/></a:p></p:txBody></p:sp>`;
    };
    const body = s.items.map(write).join('');
    put(
      `ppt/slides/slide${n + 1}.xml`,
      `<p:sld ${NS}><p:cSld><p:bg><p:bgPr>${solid(s.bg)}<a:effectLst/></p:bgPr></p:bg><p:spTree>${TREE}${body}</p:spTree></p:cSld>${KEEP}</p:sld>`,
    );
    if (s.notes.trim()) {
      links.push([`r${links.length + 1}`, 'notesSlide', `../notesSlides/notesSlide${n + 1}.xml`]);
      put(
        `ppt/notesSlides/notesSlide${n + 1}.xml`,
        `<p:notes ${NS}><p:cSld><p:spTree>${TREE}<p:sp><p:nvSpPr><p:cNvPr id="2" name="Notes"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph type="body" idx="1"/></p:nvPr></p:nvSpPr><p:spPr/><p:txBody><a:bodyPr/><a:lstStyle/>${s.notes
          .split('\n')
          .map((l) => `<a:p><a:r><a:rPr lang="${lang}"/><a:t>${esc(l)}</a:t></a:r></a:p>`)
          .join('')}</p:txBody></p:sp></p:spTree></p:cSld>${KEEP}</p:notes>`,
      );
      rels(`ppt/notesSlides/_rels/notesSlide${n + 1}.xml.rels`, [
        ['r1', 'notesMaster', '../notesMasters/notesMaster1.xml'],
        ['r2', 'slide', `../slides/slide${n + 1}.xml`],
      ]);
    }
    rels(`ppt/slides/_rels/slide${n + 1}.xml.rels`, links);
  });

  const noted = deck.slides.flatMap((s, n) => (s.notes.trim() ? [n + 1] : []));
  const colors = [
    '1C2A31',
    'FFFFFF',
    '33454D',
    'F1EBDD',
    '0D6A6E',
    'E8613C',
    'F2B33D',
    '4C9A6A',
    '7A5C9E',
    '3D7EA6',
    '0B5D91',
    '7A5C9E',
  ];
  const names = [
    'dk1',
    'lt1',
    'dk2',
    'lt2',
    'accent1',
    'accent2',
    'accent3',
    'accent4',
    'accent5',
    'accent6',
    'hlink',
    'folHlink',
  ];
  const flat = '<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>';
  const three = (s: string) => s.repeat(3);
  const theme = `<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="BrowserOS"><a:themeElements><a:clrScheme name="BrowserOS">${names.map((x, i) => `<a:${x}><a:srgbClr val="${colors[i]}"/></a:${x}>`).join('')}</a:clrScheme><a:fontScheme name="BrowserOS"><a:majorFont><a:latin typeface="Arial"/><a:ea typeface=""/><a:cs typeface=""/></a:majorFont><a:minorFont><a:latin typeface="Arial"/><a:ea typeface=""/><a:cs typeface=""/></a:minorFont></a:fontScheme><a:fmtScheme name="BrowserOS"><a:fillStyleLst>${three(flat)}</a:fillStyleLst><a:lnStyleLst>${three(`<a:ln w="9525">${flat}</a:ln>`)}</a:lnStyleLst><a:effectStyleLst>${three('<a:effectStyle><a:effectLst/></a:effectStyle>')}</a:effectStyleLst><a:bgFillStyleLst>${three(flat)}</a:bgFillStyleLst></a:fmtScheme></a:themeElements></a:theme>`;
  const MAP =
    '<p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/>';
  const WHITE = '<p:bg><p:bgRef idx="1001"><a:schemeClr val="bg1"/></p:bgRef></p:bg>';
  put('ppt/theme/theme1.xml', theme);
  put(
    'ppt/slideMasters/slideMaster1.xml',
    `<p:sldMaster ${NS}><p:cSld>${WHITE}<p:spTree>${TREE}</p:spTree></p:cSld>${MAP}<p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="r1"/></p:sldLayoutIdLst><p:txStyles><p:titleStyle/><p:bodyStyle/><p:otherStyle/></p:txStyles></p:sldMaster>`,
  );
  rels('ppt/slideMasters/_rels/slideMaster1.xml.rels', [
    ['r1', 'slideLayout', '../slideLayouts/slideLayout1.xml'],
    ['r2', 'theme', '../theme/theme1.xml'],
  ]);
  put(
    'ppt/slideLayouts/slideLayout1.xml',
    `<p:sldLayout ${NS} type="blank" preserve="1"><p:cSld name="Blank"><p:spTree>${TREE}</p:spTree></p:cSld>${KEEP}</p:sldLayout>`,
  );
  rels('ppt/slideLayouts/_rels/slideLayout1.xml.rels', [
    ['r1', 'slideMaster', '../slideMasters/slideMaster1.xml'],
  ]);
  const top: [string, string, string][] = [
    ['r1', 'slideMaster', 'slideMasters/slideMaster1.xml'],
    ['r2', 'theme', 'theme/theme1.xml'],
  ];
  if (noted.length) {
    top.push(['r3', 'notesMaster', 'notesMasters/notesMaster1.xml']);
    put('ppt/theme/theme2.xml', theme);
    put(
      'ppt/notesMasters/notesMaster1.xml',
      `<p:notesMaster ${NS}><p:cSld>${WHITE}<p:spTree>${TREE}<p:sp><p:nvSpPr><p:cNvPr id="2" name="Notes"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph type="body" sz="quarter" idx="1"/></p:nvPr></p:nvSpPr><p:spPr><a:xfrm><a:off x="685800" y="4400550"/><a:ext cx="5486400" cy="3600450"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr><p:txBody><a:bodyPr/><a:lstStyle/><a:p><a:endParaRPr lang="${lang}"/></a:p></p:txBody></p:sp></p:spTree></p:cSld>${MAP}</p:notesMaster>`,
    );
    rels('ppt/notesMasters/_rels/notesMaster1.xml.rels', [['r1', 'theme', '../theme/theme2.xml']]);
  }
  const base = top.length;
  rels('ppt/_rels/presentation.xml.rels', [
    ...top,
    ...deck.slides.map((_, n): [string, string, string] => [
      `r${base + n + 1}`,
      'slide',
      `slides/slide${n + 1}.xml`,
    ]),
  ]);
  put(
    'ppt/presentation.xml',
    `<p:presentation ${NS}><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="r1"/></p:sldMasterIdLst>${noted.length ? '<p:notesMasterIdLst><p:notesMasterId r:id="r3"/></p:notesMasterIdLst>' : ''}<p:sldIdLst>${deck.slides.map((_, n) => `<p:sldId id="${256 + n}" r:id="r${base + n + 1}"/>`).join('')}</p:sldIdLst><p:sldSz cx="${emu(deck.w)}" cy="${emu(deck.h)}"/><p:notesSz cx="6858000" cy="9144000"/></p:presentation>`,
  );
  const over = (path: string, type: string) =>
    `<Override PartName="/${path}" ContentType="application/vnd.openxmlformats-officedocument.${type}+xml"/>`;
  const pml = 'presentationml.';
  put(
    '[Content_Types].xml',
    `<Types xmlns="${PKG}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Default Extension="jpeg" ContentType="image/jpeg"/><Default Extension="gif" ContentType="image/gif"/><Default Extension="xlsx" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"/>${Array.from({ length: charts }, (_, n) => over(`ppt/charts/chart${n + 1}.xml`, 'drawingml.chart')).join('')}${over('ppt/presentation.xml', `${pml}presentation.main`)}${over('ppt/slideMasters/slideMaster1.xml', `${pml}slideMaster`)}${over('ppt/slideLayouts/slideLayout1.xml', `${pml}slideLayout`)}${over('ppt/theme/theme1.xml', 'theme')}${deck.slides.map((_, n) => over(`ppt/slides/slide${n + 1}.xml`, `${pml}slide`)).join('')}${noted.length ? over('ppt/notesMasters/notesMaster1.xml', `${pml}notesMaster`) + over('ppt/theme/theme2.xml', 'theme') : ''}${noted.map((n) => over(`ppt/notesSlides/notesSlide${n}.xml`, `${pml}notesSlide`)).join('')}<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>`,
  );
  put(
    '_rels/.rels',
    `<Relationships xmlns="${PKG}/relationships"><Relationship Id="r1" Type="${OFFICE}/officeDocument" Target="ppt/presentation.xml"/><Relationship Id="r2" Type="${PKG}/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>`,
  );
  put(
    'docProps/core.xml',
    `<cp:coreProperties xmlns:cp="${PKG}/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>${esc(title)}</dc:title></cp:coreProperties>`,
  );
  return zipSync(files, { level: 6 });
}
