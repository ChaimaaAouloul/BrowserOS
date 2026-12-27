// i18n: list
import { matches } from '@/os/util';
import { tr } from '@/i18n';
import { create } from 'zustand';
import * as db from './db';
import { mimeOf } from './mime';
import { splitName, uid } from './util';

export interface FsNode {
  id: string;
  parentId: string | null;
  name: string;
  kind: 'dir' | 'file';
  mime: string;
  size: number;
  created: number;
  modified: number;
  /** Set while the node sits in Trash: where it came from. */
  trashedFrom?: string;
  /** The date it had before, given back when it is restored. */
  dated?: number;
}

export const ROOT = 'root';
export const TRASH = 'trash';
export const FOLDERS = {
  desktop: 'Desktop',
  documents: 'Documents',
  downloads: 'Downloads',
  pictures: 'Pictures',
  music: 'Music',
  videos: 'Videos',
  projects: 'Projects',
} as const;
export type FolderId = keyof typeof FOLDERS;

const isSystem = (id: string) => id === ROOT || id === TRASH || id in FOLDERS;

export class FsError extends Error {}

/** All metadata lives in memory so listings are synchronous; file contents are read from IndexedDB on demand. */
export const useFs = create<{ nodes: Record<string, FsNode>; ready: boolean }>(() => ({
  nodes: {},
  ready: false,
}));
const nodes = () => useFs.getState().nodes;

let channel: BroadcastChannel | null = null;

function describe(e: unknown): FsError {
  if (e instanceof DOMException && e.name === 'QuotaExceededError')
    return new FsError(
      'Your browser has no storage space left for BrowserOS. Delete some files and empty the Trash.',
    );
  return new FsError('The browser refused to save this change. Your previous files are intact.');
}

/** Persist first, then publish: the interface never shows something that was not stored. */
async function commit(
  changed: FsNode[],
  removed: string[] = [],
  blobs: [string, Blob][] = [],
): Promise<void> {
  try {
    await db.write([
      ...changed.map((n): db.Op => ({ store: 'nodes', put: [n.id, n] })),
      ...blobs.map((b): db.Op => ({ store: 'blobs', put: b })),
      ...removed.flatMap((id): db.Op[] => [
        { store: 'nodes', del: id },
        { store: 'blobs', del: id },
      ]),
    ]);
  } catch (e) {
    throw describe(e);
  }
  const next = { ...nodes() };
  for (const n of changed) next[n.id] = n;
  for (const id of removed) delete next[id];
  useFs.setState({ nodes: next });
  channel?.postMessage({ changed, removed });
}

export async function initFs(): Promise<boolean> {
  const all = await db.entries<FsNode>('nodes');
  const map: Record<string, FsNode> = Object.fromEntries(all);
  const now = Date.now();
  const missing: FsNode[] = [];
  const need = (id: string, name: string, parentId: string | null) => {
    // Built-in folders follow the language of the interface; only their id matters.
    if (map[id]) map[id] = { ...map[id], name };
    if (!map[id])
      missing.push({ id, parentId, name, kind: 'dir', mime: '', size: 0, created: now, modified: now });
  };
  need(ROOT, tr('Home'), null);
  for (const [id, name] of Object.entries(FOLDERS)) need(id, tr(name), ROOT);
  need(TRASH, tr('Trash'), null);
  useFs.setState({ nodes: map, ready: true });
  const fresh = all.length === 0;
  if (missing.length) await commit(missing);
  if (typeof BroadcastChannel !== 'undefined' && typeof window !== 'undefined') {
    channel = new BroadcastChannel('browseros-fs');
    channel.onmessage = (e: MessageEvent<{ changed: FsNode[]; removed: string[] }>) => {
      const next = { ...nodes() };
      for (const n of e.data.changed) next[n.id] = n;
      for (const id of e.data.removed) delete next[id];
      useFs.setState({ nodes: next });
    };
  }
  return fresh;
}

export const getNode = (id: string): FsNode | undefined => nodes()[id];

function must(id: string): FsNode {
  const n = nodes()[id];
  if (!n) throw new FsError('This item no longer exists.');
  return n;
}

export const listDir = (parentId: string, from = nodes()): FsNode[] =>
  Object.values(from).filter((n) => n.parentId === parentId);

export function pathOf(id: string, from = nodes()): FsNode[] {
  const out: FsNode[] = [];
  let n: FsNode | undefined = from[id];
  while (n && out.length < 200) {
    out.unshift(n);
    n = n.parentId ? from[n.parentId] : undefined;
  }
  return out;
}
export const pathString = (id: string) =>
  '/' +
  pathOf(id)
    .filter((n) => n.id !== ROOT)
    .map((n) => n.name)
    .join('/');

export const isTrashed = (id: string, from = nodes()) => pathOf(id, from)[0]?.id === TRASH;

export function descendants(id: string): FsNode[] {
  const out: FsNode[] = [];
  const stack = [id];
  while (stack.length) {
    for (const c of listDir(stack.pop()!)) {
      out.push(c);
      if (c.kind === 'dir') stack.push(c.id);
    }
  }
  return out;
}

export function cleanName(raw: string): string {
  const name = raw
    .replace(/[/\\\p{Cc}]/gu, '')
    .trim()
    .slice(0, 180);
  if (!name || name === '.' || name === '..') throw new FsError('Please enter a valid name.');
  return name;
}

/** "photo.png" → "photo 2.png" when the folder already has one. */
export const uniqueName = (parentId: string, name: string, ignoreId?: string): string =>
  freeName(namesIn(parentId, ignoreId), name);
const namesIn = (parentId: string, ignoreId?: string) =>
  new Set(
    listDir(parentId)
      .filter((n) => n.id !== ignoreId)
      .map((n) => n.name.toLowerCase()),
  );
export function freeName(taken: Set<string>, name: string): string {
  if (!taken.has(name.toLowerCase())) return name;
  const [base, ext] = splitName(name);
  let i = 2;
  while (taken.has(`${base} ${i}${ext}`.toLowerCase())) i++;
  return `${base} ${i}${ext}`;
}

function mustDir(id: string): FsNode {
  const p = must(id);
  if (p.kind !== 'dir') throw new FsError('The destination is not a folder.');
  return p;
}

export async function createFolder(parentId: string, name = 'New folder'): Promise<FsNode> {
  mustDir(parentId);
  const now = Date.now();
  const n: FsNode = {
    id: uid(),
    parentId,
    name: uniqueName(parentId, cleanName(name)),
    kind: 'dir',
    mime: '',
    size: 0,
    created: now,
    modified: now,
  };
  await commit([n]);
  return n;
}

/** Create a file. An existing file with the same name is never replaced; the new one gets a number. */
export async function createFile(
  parentId: string,
  name: string,
  data: Blob | string,
  modified = Date.now(),
): Promise<FsNode> {
  mustDir(parentId);
  const clean = uniqueName(parentId, cleanName(name));
  const blob = typeof data === 'string' ? new Blob([data], { type: mimeOf(clean, 'text/plain') }) : data;
  const n = fileNode(parentId, clean, blob, modified);
  await commit([n], [], [[n.id, blob]]);
  return n;
}
function fileNode(parentId: string, clean: string, blob: Blob, modified: number): FsNode {
  const now = Date.now();
  return {
    id: uid(),
    parentId,
    name: clean,
    kind: 'file',
    mime: mimeOf(clean, blob.type.split(';')[0] || undefined),
    size: blob.size,
    created: now,
    modified: Math.min(now, modified),
  };
}
/** Many files at once: written in groups, which is much quicker than one after the other. */
export async function createFiles(list: { to: string; file: File }[]): Promise<FsNode[]> {
  const out: FsNode[] = [];
  for (let i = 0; i < list.length;) {
    const group: [FsNode, File][] = [];
    const free = namer();
    // A group is short enough to be written in one go, and to lose little if the disk is full.
    for (let size = 0; i < list.length && group.length < 100 && (!group.length || size < 5e7); i++) {
      const { to, file } = list[i];
      mustDir(to);
      const name = free(to, cleanName(file.name));
      size += file.size;
      group.push([fileNode(to, name, file, file.lastModified), file]);
    }
    try {
      await commit(
        group.map(([n]) => n),
        [],
        group.map(([n, f]) => [n.id, f]),
      );
      out.push(...group.map(([n]) => n));
    } catch {
      // One of them does not fit or cannot be read: keep those before it, and say what is wrong.
      for (const [n, f] of group) out.push(await createFile(n.parentId!, n.name, f, f.lastModified));
    }
  }
  return out;
}

export async function writeFile(id: string, data: Blob | string): Promise<FsNode> {
  const old = must(id);
  if (old.kind !== 'file') throw new FsError('This is a folder, not a file.');
  const blob = typeof data === 'string' ? new Blob([data], { type: old.mime }) : data;
  const n = { ...old, size: blob.size, modified: Date.now() };
  await commit([n], [], [[id, blob]]);
  return n;
}

export async function readBlob(id: string): Promise<Blob> {
  const n = must(id);
  const b = await db.get<Blob>('blobs', id);
  if (!b) throw new FsError(`The contents of “${n.name}” could not be found.`);
  return b.type === n.mime ? b : new Blob([b], { type: n.mime });
}
export const readText = async (id: string) => (await readBlob(id)).text();

export async function rename(id: string, name: string): Promise<void> {
  if (isSystem(id)) throw new FsError('Built-in folders cannot be renamed.');
  const n = must(id);
  const clean = uniqueName(n.parentId!, cleanName(name), id);
  await commit([{ ...n, name: clean, mime: n.kind === 'file' ? mimeOf(clean, n.mime) : '' }]);
}

/** Free names in several folders, for changes that are written together. */
function namer() {
  const taken = new Map<string, Set<string>>();
  return (parentId: string, name: string) => {
    const names = taken.get(parentId) ?? namesIn(parentId);
    taken.set(parentId, names);
    const free = freeName(names, name);
    names.add(free.toLowerCase());
    return free;
  };
}
/** Without what lies in a folder that is chosen too: it goes along with that folder. */
function tops(ids: string[]): FsNode[] {
  const all = new Set(ids);
  return [...all].map(must).filter((n) => !pathOf(n.id).some((p) => p.id !== n.id && all.has(p.id)));
}

export async function move(ids: string[], parentId: string): Promise<void> {
  mustDir(parentId);
  const chain = new Set(pathOf(parentId).map((n) => n.id));
  for (const id of ids) {
    if (isSystem(id)) throw new FsError('Built-in folders cannot be moved.');
    if (chain.has(id)) throw new FsError('A folder cannot be moved into itself.');
  }
  const free = namer();
  const moved = tops(ids)
    .filter((n) => n.parentId !== parentId)
    .map(({ trashedFrom: _, ...n }) => ({ ...n, parentId, name: free(parentId, n.name) }));
  if (moved.length) await commit(moved);
}

export async function copy(ids: string[], parentId: string): Promise<FsNode[]> {
  mustDir(parentId);
  if (ids.some((id) => id === ROOT || id === TRASH)) throw new FsError('This folder cannot be copied.');
  const made: FsNode[] = [];
  let [nodesNow, blobs, size]: [FsNode[], [string, Blob][], number] = [[], [], 0];
  let free = namer();
  const flush = async () => {
    if (nodesNow.length) await commit(nodesNow, [], blobs);
    [nodesNow, blobs, size] = [[], [], 0];
    free = namer();
  };
  // Snapshot first so copying a folder into itself cannot recurse forever.
  const sources = tops(ids).map((src) => ({ src, below: descendants(src.id) }));
  for (const { src, below } of sources) {
    const map = new Map([src, ...below].map((n): [string, string] => [n.id, uid()]));
    const now = Date.now();
    const copies: FsNode[] = [
      { ...src, id: map.get(src.id)!, parentId, name: free(parentId, src.name), created: now },
      ...below.map((n) => ({ ...n, id: map.get(n.id)!, parentId: map.get(n.parentId!)!, created: now })),
    ].map(({ trashedFrom: _, ...n }) => n);
    for (const n of [src, ...below])
      if (n.kind === 'file') {
        blobs.push([map.get(n.id)!, await readBlob(n.id)]);
        size += n.size;
      }
    nodesNow.push(...copies);
    made.push(copies[0]);
    if (nodesNow.length >= 100 || size > 5e7) await flush();
  }
  await flush();
  return made;
}

export async function trash(ids: string[]): Promise<void> {
  if (ids.some(isSystem)) throw new FsError('Built-in folders cannot be deleted.');
  const free = namer();
  const now = Date.now();
  const gone = tops(ids)
    .filter((n) => !isTrashed(n.id))
    .map((n) => ({
      ...n,
      parentId: TRASH,
      trashedFrom: n.parentId!,
      dated: n.modified,
      name: free(TRASH, n.name),
      modified: now,
    }));
  if (gone.length) await commit(gone);
}

/** Put items back where they were, or in Documents if that folder is gone. */
export async function restore(ids: string[]): Promise<void> {
  const free = namer();
  const back = new Set(ids);
  /** The old folder is there, or comes back at the same time. */
  const there = (id: string) => {
    const [top, first] = pathOf(id);
    return nodes()[id] && (top.id !== TRASH || back.has(first?.id));
  };
  const all = tops(ids).map(({ trashedFrom, dated, ...n }) => {
    const home = trashedFrom && there(trashedFrom) ? trashedFrom : 'documents';
    return { ...n, modified: dated ?? n.modified, parentId: home, name: free(home, n.name) };
  });
  if (all.length) await commit(all);
}

export async function deleteForever(ids: string[]): Promise<void> {
  for (const id of ids) if (isSystem(id)) throw new FsError('Built-in folders cannot be deleted.');
  await commit(
    [],
    ids.flatMap((id) => [id, ...descendants(id).map((n) => n.id)]),
  );
}
export const emptyTrash = () => deleteForever(listDir(TRASH).map((n) => n.id));

export function search(query: string, limit = 50, within?: string): FsNode[] {
  const words = query.trim();
  if (!words) return [];
  const all = nodes();
  return Object.values(all)
    .filter((n) => n.parentId && matches(n.name, words) && !isTrashed(n.id, all))
    .filter((n) => !within || within === ROOT || pathOf(n.id, all).some((p) => p.id === within))
    .sort((a, b) => b.modified - a.modified)
    .slice(0, limit);
}

/** Default folder for something the user imports. */
export function homeFor(mime: string): FolderId {
  if (mime.startsWith('image/')) return 'pictures';
  if (mime.startsWith('audio/')) return 'music';
  if (mime.startsWith('video/')) return 'videos';
  return 'documents';
}

export const importFiles = (files: Iterable<File>, parentId?: string): Promise<FsNode[]> =>
  createFiles([...files].map((file) => ({ to: parentId ?? homeFor(file.type || mimeOf(file.name)), file })));

/** A file with the folders above it, as given by a folder dropped or chosen from the computer. */
export interface Incoming {
  folders: string[];
  file: File;
}
/** Files the system puts everywhere and nobody wants to see. */
const CLUTTER = /^(\.DS_Store|Thumbs\.db|desktop\.ini)$/i;

/** Must be called during the drop event itself: the browser empties the list right after. */
export function readDrop(dt: DataTransfer): Promise<Incoming[]> {
  const entries = [...dt.items].map((i) => (i.kind === 'file' ? i.webkitGetAsEntry?.() : null));
  const plain = [...dt.files].map((file) => ({ folders: [], file }));
  if (!entries.some((e) => e?.isDirectory)) return Promise.resolve(plain);
  const walk = async (e: FileSystemEntry, folders: string[]): Promise<Incoming[]> => {
    if (e.isFile) {
      const file = await new Promise<File>((ok, no) => (e as FileSystemFileEntry).file(ok, no));
      return [{ folders, file }];
    }
    const reader = (e as FileSystemDirectoryEntry).createReader();
    const all: FileSystemEntry[] = [];
    for (;;) {
      // Chromium hands out at most 100 entries at a time.
      const some = await new Promise<FileSystemEntry[]>((ok, no) => reader.readEntries(ok, no));
      if (!some.length) break;
      all.push(...some);
    }
    const out: Incoming[] = [];
    for (const x of all) out.push(...(await walk(x, [...folders, e.name])));
    return out;
  };
  return Promise.all(entries.filter((e) => e !== null && e !== undefined).map((e) => walk(e, []))).then((x) =>
    x.flat(),
  );
}
/** Keeps the folders. A folder that already exists here is left alone and the new one gets a number. */
export async function importTree(items: Incoming[], parentId?: string): Promise<FsNode[]> {
  const made = new Map<string, Promise<FsNode>>();
  const folder = (path: string[]): Promise<FsNode> => {
    const key = path.join('/');
    let n = made.get(key);
    if (!n) {
      n = (async () => {
        const up = path.length > 1 ? (await folder(path.slice(0, -1))).id : (parentId ?? 'documents');
        return createFolder(up, path.at(-1));
      })();
      made.set(key, n);
    }
    return n;
  };
  const list: { to: string; file: File }[] = [];
  for (const { folders, file } of items) {
    if (CLUTTER.test(file.name)) continue;
    const to = folders.length
      ? (await folder(folders)).id
      : (parentId ?? homeFor(file.type || mimeOf(file.name)));
    list.push({ to, file });
  }
  return createFiles(list);
}
