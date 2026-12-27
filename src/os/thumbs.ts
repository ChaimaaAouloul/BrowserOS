import { useEffect, useState } from 'react';
import { readBlob, type FsNode } from './fs';
import { canvasBlob, loadImage } from './util';

/** Small previews are made once per picture version and kept for the session. */
const made = new Map<string, Promise<string>>();
const ready = new Map<string, string>();
let queue = Promise.resolve();
const keyOf = (n: FsNode) => `${n.id}@${n.modified}@${n.size}`;

function thumb(n: FsNode): Promise<string> {
  const key = keyOf(n);
  let p = made.get(key);
  if (!p) {
    // One at a time: a folder of large photos must not fill the memory.
    p = queue.then(async () => {
      const im = await loadImage(await readBlob(n.id));
      const k = Math.min(1, 360 / Math.min(im.width || 360, im.height || 360));
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round((im.width || 360) * k));
      c.height = Math.max(1, Math.round((im.height || 360) * k));
      c.getContext('2d')!.drawImage(im, 0, 0, c.width, c.height);
      const url = URL.createObjectURL(await canvasBlob(c));
      ready.set(key, url);
      return url;
    });
    queue = p.then(
      () => {},
      () => {},
    );
    made.set(key, p);
  }
  return p;
}

/** The small picture of a file, asked for only once its place is on screen. */
export function useThumb(node: FsNode, box: React.RefObject<Element | null>): { src: string; bad: boolean } {
  const [got, setGot] = useState({ key: '', src: '', bad: false });
  const key = keyOf(node);
  const image = node.mime.startsWith('image/');
  const now = ready.get(key);
  useEffect(() => {
    if (!image || ready.has(key) || !box.current) return;
    let on = true;
    const io = new IntersectionObserver((e) => {
      if (!e.some((x) => x.isIntersecting)) return;
      io.disconnect();
      thumb(node).then(
        (src) => on && setGot({ key, src, bad: false }),
        () => on && setGot({ key, src: '', bad: true }),
      );
    });
    io.observe(box.current);
    return () => {
      on = false;
      io.disconnect();
    };
  }, [node, key, image, box]);
  return got.key === key ? got : { src: now ?? '', bad: false };
}
