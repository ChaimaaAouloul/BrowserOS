import { tr } from '@/i18n';
/**
 * Everything an app may use. Apps import from here and from "@/ui", nothing else in src/os.
 */
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { flush } from './appdata';
import * as fsApi from './fs';
import { useFs, type FsNode } from './fs';
import { mimeOf } from './mime';
import type { LaunchParams } from './types';
import { setSettings } from './settings';
import { askConfirm, pickFiles, pickSave, toast, toastError } from './ui-state';
import { activeWindow, closeWindow, setCloseGuard, setParams, setTitle, useWm } from './wm';
import { splitName } from './util';

export { useAppData } from './appdata';
export { useThumb } from './thumbs';
export { deleteWithUndo, trashWithUndo } from './undo';
export { useFs, FsError, type FsNode } from './fs';
export {
  askConfirm,
  askText,
  notify,
  openMenu,
  pickFiles,
  showText,
  toast,
  toastError,
  type MenuItem,
} from './ui-state';
export { audio, play } from './sound';
export { useSettings } from './settings';
export { launch, openFile } from './registry';
export * from './util';
export const fs = fsApi;

export const WindowContext = createContext<string>('');

export interface WindowApi {
  id: string;
  params: LaunchParams;
  /** False when another window is in front: pause games and animations. */
  active: boolean;
  /** False when minimised or on another desktop. */
  visible: boolean;
  mobile: boolean;
  setTitle: (t: string) => void;
  setParams: (p: LaunchParams) => void;
  close: () => void;
}
export function useWindow(): WindowApi {
  const id = useContext(WindowContext);
  const params = useWm((s) => s.wins.find((w) => w.id === id)?.params);
  const active = useWm((s) => activeWindow(s)?.id === id);
  const visible = useWm((s) => s.wins.some((w) => w.id === id && !w.min && w.desk === s.desk));
  const mobile = useWm((s) => s.mobile);
  return useMemo(
    () => ({
      id,
      params: params ?? {},
      active,
      visible,
      mobile,
      setTitle: (t) => setTitle(id, t),
      setParams: (p) => setParams(id, p),
      close: () => void closeWindow(id),
    }),
    [id, params, active, visible, mobile],
  );
}

/** Children of a folder, live. */
export function useDir(parentId: string): FsNode[] {
  const nodes = useFs((s) => s.nodes);
  return useMemo(() => fsApi.listDir(parentId, nodes), [nodes, parentId]);
}
/** All non-trashed files of given kinds, newest first, live. */
export function useFilesOf(patterns: string[]): FsNode[] {
  const nodes = useFs((s) => s.nodes);
  const key = patterns.join();
  return useMemo(
    () =>
      Object.values(nodes)
        .filter(
          (n) =>
            n.kind === 'file' &&
            key
              .split(',')
              .some((p) => (p[0] === '.' ? n.name.toLowerCase().endsWith(p) : n.mime.startsWith(p))),
        )
        .filter((n) => !fsApi.isTrashed(n.id, nodes))
        .sort((a, b) => b.modified - a.modified),
    [nodes, key],
  );
}

/** Object URL for a stored file, released automatically. */
export function useFileUrl(id: string | null | undefined): string | null {
  const [url, setUrl] = useState<string | null>(null);
  const modified = useFs((s) => (id ? s.nodes[id]?.modified : undefined));
  useEffect(() => {
    if (!id || modified === undefined) return setUrl(null);
    let u: string | null = null;
    let on = true;
    fsApi.readBlob(id).then(
      (b) => on && setUrl((u = URL.createObjectURL(b))),
      () => on && setUrl(null),
    );
    return () => {
      on = false;
      if (u) URL.revokeObjectURL(u);
    };
  }, [id, modified]);
  return url;
}

/** Save a blob somewhere the user chooses. Returns the new file, or null if cancelled. */
export async function saveAs(
  blob: Blob | string,
  name: string,
  folderId: string = 'documents',
): Promise<FsNode | null> {
  const where = await pickSave({ name, folderId });
  if (!where) return null;
  try {
    const ext = splitName(name)[1];
    const n = await fsApi.createFile(
      where.folderId,
      where.name.toLowerCase().endsWith(ext) ? where.name : where.name + ext,
      blob,
    );
    toast(`Saved to ${fsApi.pathString(n.id)}`, { tone: 'success' });
    return n;
  } catch (e) {
    toastError(e);
    return null;
  }
}

export async function pickOne(accept: string[], title?: string): Promise<FsNode | null> {
  const [id] = await pickFiles({ accept, title });
  return id ? (fsApi.getNode(id) ?? null) : null;
}

/** True when the work may go: it was saved, or the person does not want to keep it. */
async function askToSave(name: string, save: () => Promise<boolean>): Promise<boolean> {
  const a = await askConfirm({
    title: `Save changes to “${name}”?`,
    body: 'If you do not save, your latest changes will be lost.',
    ok: 'Save',
    extra: 'Do not save',
  });
  return a === 'extra' ? true : a ? save() : false;
}
/** Asks before work that is not saved is lost, for apps that do not use `useDocument`. */
export function useUnsaved(dirty: boolean, name: string, save: () => Promise<boolean>) {
  const { id } = useWindow();
  const leave = async () => !dirty || askToSave(name, save);
  const ref = useRef(leave);
  ref.current = leave;
  useEffect(() => {
    setCloseGuard(id, () => ref.current());
    return () => setCloseGuard(id, null);
  }, [id]);
  return leave;
}

/**
 * Open / edit / save for apps with documents. `serialize` turns the state into file contents.
 * Handles the window title, unsaved-change prompts and Ctrl+S.
 */
export function useDocument(o: {
  ext: string;
  folder: string;
  untitled: string;
  /** Return 'copy' for a file in another format: saving then makes a new file and leaves that one alone. */
  load: (data: Blob, node: FsNode) => void | 'copy' | Promise<void | 'copy'>;
  serialize: () => Blob | string | Promise<Blob | string>;
}) {
  const win = useWindow();
  const latest = useRef(o);
  latest.current = o;
  const [fileId, setFileId] = useState<string | null>(null);
  const [origin, setOrigin] = useState<FsNode | null>(null);
  const [dirty, setDirty] = useState(false);
  const [loading, setLoading] = useState(!!win.params.fileId);
  const dirtyRef = useRef(false);
  const node = useFs((s) => (fileId ? s.nodes[fileId] : undefined));
  const mark = (v: boolean) => {
    dirtyRef.current = v;
    setDirty(v);
  };

  const open = async (id: string) => {
    const n = fsApi.getNode(id);
    if (!n) return void setLoading(false);
    setLoading(true);
    try {
      const copy = (await latest.current.load(await fsApi.readBlob(id), n)) === 'copy';
      setOrigin(copy ? n : null);
      setFileId(copy ? null : id);
      mark(false);
      win.setParams({ fileId: id });
    } catch (e) {
      toastError(e);
    } finally {
      setLoading(false);
    }
  };
  const save = async (as = false): Promise<boolean> => {
    try {
      const data = await latest.current.serialize();
      const cur = fileId ? fsApi.getNode(fileId) : undefined;
      if (cur && !as) {
        await fsApi.writeFile(cur.id, data);
        mark(false);
        toast('Saved', { tone: 'success' });
        return true;
      }
      const name =
        cur?.name ?? (origin ? splitName(origin.name)[0] : tr(latest.current.untitled)) + latest.current.ext;
      const blob = typeof data === 'string' ? new Blob([data], { type: mimeOf(name, 'text/plain') }) : data;
      const made = await saveAs(blob, name, (cur ?? origin)?.parentId ?? latest.current.folder);
      if (!made) return false;
      setFileId(made.id);
      setOrigin(null);
      mark(false);
      win.setParams({ fileId: made.id });
      return true;
    } catch (e) {
      toastError(e);
      return false;
    }
  };
  const leave = async (): Promise<boolean> =>
    !dirtyRef.current ||
    askToSave((node ?? origin)?.name ?? tr(latest.current.untitled), () => saveRef.current());
  const saveRef = useRef(save);
  saveRef.current = save;
  const leaveRef = useRef(leave);
  leaveRef.current = leave;

  const want = win.params.fileId;
  useEffect(() => {
    if (want && want !== fileId && want !== origin?.id)
      void leaveRef.current().then((ok) => ok && open(want));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [want]);
  useEffect(() => {
    setCloseGuard(win.id, () => leaveRef.current());
    return () => setCloseGuard(win.id, null);
  }, [win.id]);
  const title = `${(node ?? origin)?.name ?? tr(o.untitled)}${dirty ? ' •' : ''}`;
  useEffect(() => setTitle(win.id, title), [win.id, title]);
  useShortcut('s', () => void saveRef.current());

  return {
    node,
    /** The file this copy was made from, until it is saved. */
    origin,
    dirty,
    loading,
    touch: () => !dirtyRef.current && mark(true),
    save: () => save(false),
    saveAs: () => save(true),
    openPicker: async (accept: string[]) => {
      if (!(await leave())) return;
      const n = await pickOne(accept);
      if (n) await open(n.id);
    },
    reset: async (): Promise<boolean> => {
      if (!(await leave())) return false;
      setFileId(null);
      setOrigin(null);
      win.setParams({});
      mark(false);
      return true;
    },
  };
}

/** Ctrl/⌘ + key while this window is active. */
export function useShortcut(key: string, run: (e: KeyboardEvent) => void): void {
  const { active } = useWindow();
  const ref = useRef(run);
  ref.current = run;
  useEffect(() => {
    if (!active) return;
    const f = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === key) {
        e.preventDefault();
        ref.current(e);
      }
    };
    addEventListener('keydown', f);
    return () => removeEventListener('keydown', f);
  }, [active, key]);
}

/** Plain keys for games, only while the window is in front and no text field has focus. */
/** Runs when the window is asked to show one thing, at once or while it is already open. */
export function useItem(show: (id: string) => void): void {
  const { params } = useWindow();
  const last = useRef(show);
  useEffect(() => {
    last.current = show;
  });
  useEffect(() => {
    if (params.item) last.current(params.item);
  }, [params]);
}
export function useKeys(run: (e: KeyboardEvent) => void, onUp?: (e: KeyboardEvent) => void): void {
  const { active } = useWindow();
  const ref = useRef({ run, onUp });
  ref.current = { run, onUp };
  useEffect(() => {
    if (!active) return;
    const typing = (e: KeyboardEvent) =>
      e.ctrlKey ||
      e.metaKey ||
      e.altKey ||
      (e.target instanceof HTMLElement &&
        !!e.target.closest('input:not([type=range]), textarea, select, [contenteditable=true]')) ||
      !!document.querySelector('[role=dialog][aria-modal=true], [role=menu]');
    const d = (e: KeyboardEvent) => !typing(e) && ref.current.run(e);
    const u = (e: KeyboardEvent) => ref.current.onUp?.(e);
    addEventListener('keydown', d);
    addEventListener('keyup', u);
    return () => {
      removeEventListener('keydown', d);
      removeEventListener('keyup', u);
    };
  }, [active]);
}

/**
 * What is being drawn or dragged: the value to show, the same value for event handlers, and its setter.
 * Several moves can arrive before React draws again, so handlers must not read the shown value.
 */
export function useLive<T>(): [T | null, React.RefObject<T | null>, (v: T | null) => void] {
  const [value, setValue] = useState<T | null>(null);
  const now = useRef<T | null>(null);
  const set = useCallback((v: T | null) => {
    now.current = v;
    setValue(v);
  }, []);
  return [value, now, set];
}

/** Animation loop. `dt` is in seconds, capped so a stalled tab does not jump. */
export function useFrame(run: (dt: number, t: number) => void, on = true): void {
  const { visible } = useWindow();
  const ref = useRef(run);
  ref.current = run;
  useEffect(() => {
    if (!on || !visible) return;
    let last = performance.now();
    let h = requestAnimationFrame(function step(t) {
      const dt = Math.min(0.05, (t - last) / 1000);
      last = t;
      ref.current(dt, t / 1000);
      h = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(h);
  }, [on, visible]);
}

/** Canvas that follows its container and the screen density. Draw in CSS pixels. */
export function useCanvasSize(ref: React.RefObject<HTMLCanvasElement | null>): {
  w: number;
  h: number;
  dpr: number;
} {
  const [size, set] = useState({ w: 0, h: 0, dpr: 1 });
  const [box, setBox] = useState<HTMLElement | null>(null);
  // Checked after every render: the canvas may only appear once there is something to show.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useLayoutEffect(() => setBox(ref.current?.parentElement ?? null));
  useEffect(() => {
    if (!box) return;
    const o = new ResizeObserver(() => {
      const dpr = Math.min(2, devicePixelRatio || 1);
      set({ w: box.clientWidth, h: box.clientHeight, dpr });
    });
    o.observe(box);
    return () => o.disconnect();
  }, [box]);
  return size;
}

/** Re-render every `ms`, for clocks. */
export function useNow(ms = 1000): Date {
  const [now, set] = useState(() => new Date());
  useEffect(() => {
    const h = setInterval(() => set(new Date()), ms);
    return () => clearInterval(h);
  }, [ms]);
  return now;
}

export const flushData = flush;

/** Use one of the user's pictures as the wallpaper. */
export function setSettingsWallpaper(fileId: string): void {
  setSettings({ wallpaper: { kind: 'file', fileId } });
  toast('Wallpaper changed', { tone: 'success' });
}
