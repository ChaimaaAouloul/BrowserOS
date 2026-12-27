import { unzip, zip, type Unzipped, type Zippable } from 'fflate';
import * as fs from '@/os/fs';
import { mimeOf } from '@/os/mime';

export async function zipNodes(ids: string[]): Promise<Blob> {
  const files: Zippable = {};
  const top = new Set<string>();
  const add = async (id: string, prefix: string) => {
    const n = { ...fs.getNode(id)! };
    // Files chosen in several folders may have the same name.
    if (!prefix) top.add((n.name = fs.freeName(top, n.name)).toLowerCase());
    if (n.kind === 'file')
      files[prefix + n.name] = [
        new Uint8Array(await (await fs.readBlob(id)).arrayBuffer()),
        // ZIP knows no date before 1980.
        { mtime: Math.max(n.modified, Date.UTC(1980, 0, 2)) },
      ];
    else {
      const kids = fs.listDir(id);
      if (!kids.length) files[`${prefix}${n.name}/`] = new Uint8Array();
      for (const k of kids) await add(k.id, `${prefix}${n.name}/`);
    }
  };
  for (const id of ids) await add(id, '');
  const data = await new Promise<Uint8Array>((ok, no) =>
    zip(files, { level: 6 }, (e, d) => (e ? no(e) : ok(d))),
  );
  return new Blob([data as BlobPart], { type: 'application/zip' });
}

const MAX_TOTAL = 1_500_000_000;
export interface Entry {
  path: string;
  size: number;
}
/** List without inflating. Also refuses archives that would expand to an unreasonable size. */
export function listZip(data: Uint8Array): Promise<Entry[]> {
  const out: Entry[] = [];
  return new Promise((ok, no) =>
    unzip(data, { filter: (f) => (out.push({ path: f.name, size: f.originalSize }), false) }, (e) =>
      e ? no(new Error('This ZIP archive is damaged or uses an unsupported format.')) : ok(out),
    ),
  );
}
/** Path parts with traversal removed: "../../x" can never leave the target folder. */
export const safeParts = (path: string) => path.split(/[/\\]/).filter((p) => p && p !== '.' && p !== '..');

export async function extractZip(data: Uint8Array, parentId: string, only?: Set<string>): Promise<number> {
  const all = await listZip(data);
  if (all.reduce((s, e) => s + e.size, 0) > MAX_TOTAL)
    throw new Error('This archive is too large to extract in the browser.');
  const files = await new Promise<Unzipped>((ok, no) =>
    unzip(data, { filter: (f) => !only || only.has(f.name) }, (e, d) =>
      e ? no(new Error('This ZIP archive is damaged or uses an unsupported format.')) : ok(d),
    ),
  );
  const dirs = new Map<string, string>([['', parentId]]);
  const dirFor = async (parts: string[]): Promise<string> => {
    const key = parts.join('/');
    if (dirs.has(key)) return dirs.get(key)!;
    const up = await dirFor(parts.slice(0, -1));
    const name = fs.cleanName(parts[parts.length - 1]);
    const id = (
      fs.listDir(up).find((n) => n.kind === 'dir' && n.name === name) ?? (await fs.createFolder(up, name))
    ).id;
    dirs.set(key, id);
    return id;
  };
  const list: { to: string; file: File }[] = [];
  for (const [path, bytes] of Object.entries(files)) {
    const parts = safeParts(path);
    if (!parts.length) continue;
    if (path.endsWith('/')) await dirFor(parts);
    else {
      const name = parts[parts.length - 1];
      list.push({
        to: await dirFor(parts.slice(0, -1)),
        file: new File([bytes as BlobPart], name, { type: mimeOf(name) }),
      });
    }
  }
  return (await fs.createFiles(list)).length;
}
