// i18n: all
import { splitName } from './util';

const BY_EXT: Record<string, string> = {
  txt: 'text/plain',
  md: 'text/markdown',
  csv: 'text/csv',
  html: 'text/html',
  htm: 'text/html',
  json: 'application/json',
  js: 'text/javascript',
  ts: 'text/typescript',
  css: 'text/css',
  xml: 'application/xml',
  log: 'text/plain',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
  avif: 'image/avif',
  svg: 'image/svg+xml',
  bmp: 'image/bmp',
  ico: 'image/x-icon',
  mp3: 'audio/mpeg',
  wav: 'audio/wav',
  ogg: 'audio/ogg',
  oga: 'audio/ogg',
  m4a: 'audio/mp4',
  flac: 'audio/flac',
  opus: 'audio/ogg',
  weba: 'audio/webm',
  mp4: 'video/mp4',
  webm: 'video/webm',
  ogv: 'video/ogg',
  mov: 'video/quicktime',
  mkv: 'video/x-matroska',
  pdf: 'application/pdf',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  zip: 'application/zip',
  epub: 'application/epub+zip',
  bdoc: 'application/x-browseros-document',
  bsheet: 'application/x-browseros-sheet',
  bpaint: 'application/x-browseros-paint',
  bpix: 'application/x-browseros-pixel',
  bflip: 'application/x-browseros-flipbook',
  bboard: 'application/x-browseros-board',
  bmind: 'application/x-browseros-mindmap',
  bposter: 'application/x-browseros-poster',
  bslides: 'application/x-browseros-slides',
  btheme: 'application/x-browseros-theme',
};

// Code and settings are plain text for the Text Editor.
for (const e of 'mjs jsx tsx c h cpp cs java kt go rs php swift py rb sh yml yaml toml ini sql srt vtt ics tex conf env'.split(
  ' ',
))
  BY_EXT[e] ??= 'text/plain';

export const extOf = (name: string) => splitName(name)[1].slice(1).toLowerCase();
export const mimeOf = (name: string, fallback = 'application/octet-stream') =>
  BY_EXT[extOf(name)] ?? fallback;

export function kindLabel(name: string, mime: string): string {
  const e = extOf(name);
  if (mime.startsWith('image/')) return `${e.toUpperCase() || 'Image'} image`;
  if (mime.startsWith('audio/')) return `${e.toUpperCase() || 'Audio'} audio`;
  if (mime.startsWith('video/')) return `${e.toUpperCase() || 'Video'} video`;
  const names: Record<string, string> = {
    pdf: 'PDF document',
    docx: 'Word document',
    xlsx: 'Excel workbook',
    pptx: 'PowerPoint presentation',
    zip: 'ZIP archive',
    epub: 'E-book',
    txt: 'Text',
    md: 'Markdown text',
    csv: 'CSV table',
    bdoc: 'Document',
    bsheet: 'Spreadsheet',
    bpaint: 'Painting',
    bpix: 'Pixel art',
    bflip: 'Flipbook',
    bboard: 'Whiteboard',
    bmind: 'Mind map',
    bposter: 'Poster',
    bslides: 'Presentation',
    btheme: 'Theme',
    json: 'JSON data',
    html: 'Web page',
  };
  return names[e] ?? (e ? `${e.toUpperCase()} file` : 'File');
}

/** Does a list of ".ext" / "mime/" patterns accept this file? */
export function accepts(patterns: string[] | undefined, name: string, mime: string): boolean {
  if (!patterns) return true;
  const ext = `.${extOf(name)}`;
  return patterns.some((p) => (p.startsWith('.') ? p === ext : mime.startsWith(p)));
}
