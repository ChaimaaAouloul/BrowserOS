/** Title, artist, album and cover written inside an audio file: ID3 (MP3, WAV), FLAC and M4A. */
export interface Tags {
  title?: string;
  artist?: string;
  album?: string;
}
export interface TagsAndCover extends Tags {
  cover?: Blob;
}
type Source = Pick<Blob, 'slice' | 'size'>;
const LIMIT = 16_000_000;

const read = async (b: Source, from: number, to: number) =>
  new Uint8Array(await b.slice(from, Math.min(to, b.size)).arrayBuffer());
const ascii = (d: Uint8Array, from: number, n: number) => String.fromCharCode(...d.subarray(from, from + n));
const u32 = (d: Uint8Array, i: number) =>
  ((d[i] << 24) | (d[i + 1] << 16) | (d[i + 2] << 8) | d[i + 3]) >>> 0;
const seven = (d: Uint8Array, i: number) => (d[i] << 21) | (d[i + 1] << 14) | (d[i + 2] << 7) | d[i + 3];
const clean = (s: string) =>
  s.replace(/\0+$/, '').split('\0').filter(Boolean).join(', ').trim().slice(0, 200) || undefined;
/** Only real pictures: the type written in a file is not to be trusted. */
function picture(d: Uint8Array): Blob | undefined {
  const type =
    d[0] === 0xff && d[1] === 0xd8
      ? 'image/jpeg'
      : ascii(d, 1, 3) === 'PNG'
        ? 'image/png'
        : ascii(d, 8, 4) === 'WEBP'
          ? 'image/webp'
          : '';
  return type ? new Blob([d.slice()], { type }) : undefined;
}

export async function readTags(b: Source): Promise<TagsAndCover> {
  try {
    const h = await read(b, 0, 12);
    if (ascii(h, 0, 3) === 'ID3') return id3(await read(b, 0, 10 + Math.min(LIMIT, seven(h, 6))));
    if (ascii(h, 0, 4) === 'fLaC') return await flac(b);
    if (ascii(h, 4, 4) === 'ftyp') return await m4a(b);
  } catch {
    // A damaged tag: the name of the file is used.
  }
  return {};
}

const ID3: Record<string, keyof Tags | 'cover'> = {
  TIT2: 'title',
  TT2: 'title',
  TPE1: 'artist',
  TP1: 'artist',
  TALB: 'album',
  TAL: 'album',
  APIC: 'cover',
  PIC: 'cover',
};
const wide = (code: number) => code === 1 || code === 2;
function text(d: Uint8Array, code: number): string {
  if (code === 1) {
    const big = d[0] === 0xfe && d[1] === 0xff;
    const mark = big || (d[0] === 0xff && d[1] === 0xfe);
    return new TextDecoder(big ? 'utf-16be' : 'utf-16le').decode(d.subarray(mark ? 2 : 0));
  }
  return new TextDecoder(code === 2 ? 'utf-16be' : code === 3 ? 'utf-8' : 'windows-1252').decode(d);
}
/** Files that avoid the byte pair FF E0 put a zero after each FF. */
const joined = (d: Uint8Array) => d.filter((x, i) => !(x === 0 && d[i - 1] === 0xff));

export function id3(all: Uint8Array): TagsAndCover {
  const version = all[3];
  const flags = all[5];
  let d = all.subarray(10);
  if (flags & 0x80 && version < 4) d = joined(d);
  let i = 0;
  if (flags & 0x40 && version > 2) i = version === 4 ? seven(d, 0) : u32(d, 0) + 4;
  const [name, head] = version === 2 ? [3, 6] : [4, 10];
  const out: TagsAndCover = {};
  while (i + head < d.length && d[i]) {
    const id = ascii(d, i, name);
    const size =
      version === 2
        ? (d[i + 3] << 16) | (d[i + 4] << 8) | d[i + 5]
        : version === 4
          ? seven(d, i + 4)
          : u32(d, i + 4);
    let body = d.subarray(i + head, i + head + size);
    if (version === 4 && d[i + 9] & 1) body = body.subarray(4);
    if (version === 4 && d[i + 9] & 2) body = joined(body);
    const key = ID3[id];
    if (key === 'cover') out.cover ??= picture(body.subarray(coverStart(body, version)));
    else if (key) out[key] ??= clean(text(body.subarray(1), body[0]));
    i += head + size;
  }
  return out;
}
/** After the encoding, the type and a description that ends with zeros. */
function coverStart(d: Uint8Array, version: number): number {
  let i = version === 2 ? 4 : d.indexOf(0, 1) + 1;
  i++;
  if (!wide(d[0])) return d.indexOf(0, i) + 1;
  while (i < d.length && (d[i] || d[i + 1])) i += 2;
  return i + 2;
}

async function flac(b: Source): Promise<TagsAndCover> {
  const out: TagsAndCover = {};
  for (let at = 4, last = false; !last && at < b.size;) {
    const h = await read(b, at, at + 4);
    last = !!(h[0] & 0x80);
    const type = h[0] & 0x7f;
    const size = (h[1] << 16) | (h[2] << 8) | h[3];
    if (type === 4 || type === 6) {
      const d = await read(b, at + 4, at + 4 + size);
      const v = new DataView(d.buffer);
      if (type === 6) {
        let i = 4 + 4 + u32(d, 4);
        i += 4 + u32(d, i) + 16;
        out.cover ??= picture(d.subarray(i + 4, i + 4 + u32(d, i)));
      } else {
        let i = 4 + v.getUint32(0, true);
        for (let n = v.getUint32(i, true), k = ((i += 4), 0); k < n; k++) {
          const l = v.getUint32(i, true);
          const [, key, value] =
            /^([^=]+)=(.*)$/s.exec(new TextDecoder().decode(d.subarray(i + 4, i + 4 + l))) ?? [];
          const name = key?.toLowerCase();
          if (name === 'title' || name === 'artist' || name === 'album')
            out[name] = clean(out[name] ? `${out[name]}, ${value}` : value);
          i += 4 + l;
        }
      }
    }
    at += 4 + size;
  }
  return out;
}

async function m4a(b: Source): Promise<TagsAndCover> {
  const top = await box(b, 0, b.size, 'moov');
  const user = top && (await box(b, top[0], top[1], 'udta'));
  const meta = user && (await box(b, user[0], user[1], 'meta'));
  const list = meta && (await box(b, meta[0] + 4, meta[1], 'ilst'));
  if (!list || list[1] - list[0] > LIMIT) return {};
  const d = await read(b, list[0], list[1]);
  const out: TagsAndCover = {};
  for (let i = 0; i + 24 < d.length;) {
    const size = u32(d, i);
    if (size < 8) break;
    const id = ascii(d, i + 4, 4);
    // Each entry holds a box "data": size, name, type and language come before the value.
    const value = d.subarray(i + 24, i + 8 + u32(d, i + 8));
    if (id === '\xa9nam') out.title = clean(new TextDecoder().decode(value));
    else if (id === '\xa9ART') out.artist = clean(new TextDecoder().decode(value));
    else if (id === '\xa9alb') out.album = clean(new TextDecoder().decode(value));
    else if (id === 'covr') out.cover = picture(value);
    i += size;
  }
  return out;
}
/** Where the content of a box begins and ends. */
async function box(b: Source, from: number, to: number, name: string): Promise<[number, number] | null> {
  for (let i = from, n = 0; i + 8 <= to && n < 500; n++) {
    const h = await read(b, i, i + 16);
    let size = u32(h, 0);
    let head = 8;
    if (size === 1) {
      size = u32(h, 8) * 2 ** 32 + u32(h, 12);
      head = 16;
    } else if (!size) size = to - i;
    if (size < head) return null;
    if (ascii(h, 4, 4) === name) return [i + head, i + size];
    i += size;
  }
  return null;
}
