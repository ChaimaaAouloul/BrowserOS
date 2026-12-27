import { lang } from '@/i18n';
import type { FsNode } from '@/os/fs';
import { fold } from '@/os/util';

/** Browsers read WebVTT only; SubRip differs by its header and the comma in times. */
export function srtToVtt(s: string): string {
  const t = s.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  if (t.startsWith('WEBVTT')) return t;
  return `WEBVTT\n\n${t.replace(/(\d{1,2}:\d{2}:\d{2}),(\d{3})/g, (_, a: string, b: string) => `${a.padStart(8, '0')}.${b}`)}`;
}

/** The subtitles that belong to a film: the same name, perhaps with a language, in the same folder. */
export function subsFor(film: FsNode, folder: FsNode[]): FsNode | undefined {
  const base = fold(film.name.replace(/\.\w+$/, ''));
  const fit = folder.flatMap((n) => {
    const m = /^(.*?)(?:\.([a-z]{2,3})(?:-\w+)?)?\.(?:srt|vtt)$/i.exec(n.name);
    return m && fold(m[1]) === base ? [{ n, lang: m[2]?.toLowerCase() }] : [];
  });
  return (fit.find((x) => x.lang === lang) ?? fit.find((x) => !x.lang) ?? fit[0])?.n;
}
