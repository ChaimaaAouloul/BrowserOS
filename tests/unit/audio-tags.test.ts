import { expect, it } from 'vitest';
import { id3, readTags } from '@/lib/audio-tags';

const bytes = (s: string) => [...s].map((c) => c.charCodeAt(0));
const frame = (id: string, body: number[]) => [
  ...bytes(id),
  0,
  0,
  body.length >> 8,
  body.length & 255,
  0,
  0,
  ...body,
];
const tag = (version: number, body: number[]) =>
  new Uint8Array([...bytes('ID3'), version, 0, 0, 0, 0, body.length >> 7, body.length & 127, ...body]);
const utf16 = (s: string) => [
  1,
  0xff,
  0xfe,
  ...[...s].flatMap((c) => [c.charCodeAt(0) & 255, c.charCodeAt(0) >> 8]),
];

it('reads title, artist and cover of an MP3', async () => {
  const png = [0x89, ...bytes('PNG'), 1, 2, 3];
  const t = tag(3, [
    ...frame('TIT2', utf16('أغنية')),
    ...frame('TPE1', [0, ...bytes('Zo\xeb')]),
    ...frame('APIC', [0, ...bytes('image/png'), 0, 3, ...bytes('front'), 0, ...png]),
  ]);
  const got = await readTags(new Blob([t]));
  expect([got.title, got.artist, got.cover?.type, got.cover?.size]).toEqual(['أغنية', 'Zoë', 'image/png', 7]);
});
it('ignores a cover that is no picture, and damaged files', async () => {
  const t = tag(3, frame('APIC', [0, ...bytes('text/html'), 0, 3, 0, ...bytes('<script>')]));
  expect(id3(t).cover).toBeUndefined();
  for (const n of [0, 5, 11, 20]) expect(await readTags(new Blob([t.slice(0, n)]))).toEqual({});
  expect(await readTags(new Blob(['fLaC\x84\xff\xff\xff']))).toEqual({});
  expect(await readTags(new Blob(['\0\0\0\x08ftypM4A ']))).toEqual({});
});
