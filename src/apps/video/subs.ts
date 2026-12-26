/** Browsers read WebVTT only; SubRip differs by its header and the comma in times. */
export function srtToVtt(s: string): string {
  const t = s.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  if (t.startsWith('WEBVTT')) return t;
  return `WEBVTT\n\n${t.replace(/(\d{1,2}:\d{2}:\d{2}),(\d{3})/g, (_, a: string, b: string) => `${a.padStart(8, '0')}.${b}`)}`;
}
