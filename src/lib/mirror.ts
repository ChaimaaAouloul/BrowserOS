// i18n: all
import { create } from 'zustand';
import * as db from '@/os/db';
import { createBackup } from '@/os/backup';
import { isTrashed, pathOf, readBlob, ROOT, useFs, type FsNode } from '@/os/fs';

/**
 * Copies files to a real folder of the computer, one way: BrowserOS writes there and never reads or deletes.
 * It works inside a folder it creates itself, so nothing that was already on the computer is replaced.
 * Only Chrome, Edge and other Chromium browsers on a computer offer this.
 */
type Handle = FileSystemDirectoryHandle & {
  queryPermission?(o: { mode: 'readwrite' }): Promise<PermissionState>;
  requestPermission?(o: { mode: 'readwrite' }): Promise<PermissionState>;
};
type Picker = (o: { id: string; mode: 'readwrite'; startIn: string }) => Promise<Handle>;
interface Saved {
  dir: Handle;
  /** "Documents / BrowserOS copy", for people to recognise. */
  name: string;
  last: number;
  auto: boolean;
  /** Path of each copy, and what it is a copy of. */
  done: Record<string, string>;
}
/** Kept next to the app data; keys starting with @ belong to this device and never go into a backup. */
const KEY = '@folder';
const picker = () => (globalThis as unknown as { showDirectoryPicker?: Picker }).showDirectoryPicker;
export const canMirror = () => !!picker() && !db.isEphemeral();

export type MirrorState = 'none' | 'ready' | 'busy' | 'ask' | 'error';
export const useMirror = create<{ state: MirrorState; saved?: Saved; count: number; error?: string }>(() => ({
  state: 'none',
  count: 0,
}));

/** A name that Windows, macOS and Linux all accept. */
export function safeName(name: string): string {
  const s = [...name]
    .map((c) => (c < ' ' || '<>:"/\\|?*'.includes(c) ? '_' : c))
    .join('')
    .replace(/[. ]+$/, '_');
  return /^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(s) ? `_${s}` : s || '_';
}
/** Where every file goes. Two names that become the same one are kept apart. */
export function plan(nodes: Record<string, FsNode>): Map<string, FsNode> {
  const out = new Map<string, FsNode>();
  const used = new Set<string>();
  const files = Object.values(nodes).filter((n) => n.kind === 'file' && !isTrashed(n.id, nodes));
  for (const n of files.sort((a, b) => a.created - b.created || (a.id < b.id ? -1 : 1))) {
    let path = pathOf(n.id, nodes)
      .filter((x) => x.id !== ROOT)
      .map((x) => safeName(x.name))
      .join('/');
    if (used.has(path.toLowerCase()))
      path = path.replace(/(\.[^./]*)?$/, (ext) => ` (${n.id.slice(0, 6)})${ext}`);
    used.add(path.toLowerCase());
    out.set(path, n);
  }
  return out;
}
const mark = (n: FsNode) => `${n.id}:${n.modified}:${n.size}`;

async function put(root: Handle, path: string, data: Blob) {
  const parts = path.split('/');
  const name = parts.pop()!;
  let dir: FileSystemDirectoryHandle = root;
  for (const p of parts) dir = await dir.getDirectoryHandle(p, { create: true });
  const w = await (await dir.getFileHandle(name, { create: true })).createWritable();
  try {
    await w.write(data);
    await w.close();
  } catch (e) {
    await w.abort().catch(() => {});
    throw e;
  }
}
const store = (s: Saved) => db.write([{ store: 'appdata', put: [KEY, s] }]);

/** Ask for a folder and make our own inside it. */
export async function chooseFolder(): Promise<boolean> {
  let parent: Handle;
  try {
    parent = await picker()!({ id: 'browseros', mode: 'readwrite', startIn: 'documents' });
  } catch (e) {
    if ((e as Error).name === 'AbortError') return false;
    throw e;
  }
  const taken = async (n: string) => {
    try {
      await parent.getDirectoryHandle(n);
      return true;
    } catch (e) {
      // NotFoundError: free. TypeMismatchError: a file has this name.
      return (e as Error).name !== 'NotFoundError';
    }
  };
  let name = 'BrowserOS copy';
  for (let i = 2; await taken(name); i++) name = `BrowserOS copy ${i}`;
  const dir = (await parent.getDirectoryHandle(name, { create: true })) as Handle;
  const saved: Saved = { dir, name: `${parent.name || '…'} / ${name}`, last: 0, auto: true, done: {} };
  await store(saved);
  useMirror.setState({ saved, state: 'ready', error: undefined });
  await copyNow(true);
  return true;
}

/** Copy what changed. `full` also writes a complete backup, for notes, tasks and settings. */
export async function copyNow(full = false): Promise<void> {
  const { saved, state } = useMirror.getState();
  if (!saved || state === 'busy') return;
  const o = { mode: 'readwrite' } as const;
  let p = (await saved.dir.queryPermission?.(o)) ?? 'granted';
  // The browser shows its question only after a click.
  if (p !== 'granted' && full) p = (await saved.dir.requestPermission?.(o)) ?? 'granted';
  if (p !== 'granted') return useMirror.setState({ state: 'ask' });
  useMirror.setState({ state: 'busy', count: 0, error: undefined });
  try {
    await navigator.locks.request('browseros-folder', async () => {
      // Another tab may have copied in the meantime.
      const s = (await db.get<Saved>('appdata', KEY)) ?? saved;
      const done = { ...s.done };
      try {
        for (const [path, n] of plan(useFs.getState().nodes)) {
          if (done[path] === mark(n)) continue;
          await put(s.dir, path, await readBlob(n.id));
          done[path] = mark(n);
          useMirror.setState((x) => ({ count: x.count + 1 }));
        }
        if (full) await put(s.dir, 'BrowserOS backup.zip', await createBackup());
      } finally {
        const next = { ...s, done, auto: useMirror.getState().saved?.auto ?? s.auto };
        if (useMirror.getState().saved) {
          await store(next);
          useMirror.setState({ saved: next });
        }
      }
      const next = { ...useMirror.getState().saved!, last: Date.now() };
      await store(next);
      useMirror.setState({ saved: next, state: 'ready' });
    });
  } catch (e) {
    const gone = (e as Error).name === 'NotFoundError';
    useMirror.setState({
      state: 'error',
      error: gone
        ? 'The folder is no longer there. Choose another one.'
        : 'Some files could not be written. Check the free space on the disk, then try again.',
    });
  }
}
export async function setAuto(auto: boolean) {
  const { saved } = useMirror.getState();
  if (!saved) return;
  const next = { ...saved, auto };
  useMirror.setState({ saved: next });
  await store(next);
  if (auto) void copyNow();
}
/** Stop copying. The files already on the computer stay there. */
export async function forgetFolder() {
  useMirror.setState({ saved: undefined, state: 'none', error: undefined });
  await db.write([{ store: 'appdata', del: KEY }]);
}

let started: Promise<void> | undefined;
/** Pick up the folder chosen on an earlier visit, then follow changes. */
export const startMirror = () =>
  (started ??= (async () => {
    if (!canMirror()) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    useFs.subscribe((s, old) => {
      if (s.nodes === old.nodes || !useMirror.getState().saved?.auto) return;
      clearTimeout(timer);
      timer = setTimeout(() => void copyNow(), 3000);
    });
    const saved = await db.get<Saved>('appdata', KEY);
    if (!(saved?.dir instanceof FileSystemDirectoryHandle)) return;
    useMirror.setState({ saved, state: 'ready' });
    if (saved.auto) await copyNow();
    else if ((await saved.dir.queryPermission?.({ mode: 'readwrite' })) === 'prompt')
      useMirror.setState({ state: 'ask' });
  })());
