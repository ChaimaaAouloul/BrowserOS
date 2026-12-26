import { Archive as Box, FileArchive, FolderOpen, PackagePlus } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { extractZip, listZip, safeParts, zipNodes, type Entry } from '@/lib/zip';
import {
  formatBytes,
  fs,
  launch,
  pickFiles,
  pickOne,
  saveAs,
  splitName,
  toast,
  toastError,
  useWindow,
  type FsNode,
} from '@/os/sdk';
import { Button, Empty, Loading, Spacer, Toolbar } from '@/ui';

export default function Archive() {
  const win = useWindow();
  const [node, setNode] = useState<FsNode | null>(null);
  const [data, setData] = useState<Uint8Array | null>(null);
  const [list, setList] = useState<Entry[]>([]);
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const run = async (f: () => Promise<void>) => {
    setBusy(true);
    try {
      await f();
    } catch (e) {
      toastError(e);
    }
    setBusy(false);
  };
  const open = (n: FsNode) =>
    run(async () => {
      const d = new Uint8Array(await (await fs.readBlob(n.id)).arrayBuffer());
      const l = await listZip(d);
      setNode(n);
      setData(d);
      setList(l.sort((a, b) => a.path.localeCompare(b.path)));
      setSel(new Set());
      win.setTitle(n.name);
    });
  const openRef = useRef(open);
  openRef.current = open;
  useEffect(() => {
    const n = win.params.fileId && fs.getNode(win.params.fileId);
    if (n) void openRef.current(n);
  }, [win.params.fileId]);
  const extract = (only?: Set<string>) =>
    run(async () => {
      const place = !node!.parentId || node!.parentId === fs.TRASH ? 'documents' : node!.parentId;
      const dir = await fs.createFolder(place, splitName(node!.name)[0]);
      const n = await extractZip(data!, dir.id, only);
      toast(`${n} ${n === 1 ? 'file' : 'files'} extracted to ${fs.pathString(dir.id)}`, {
        tone: 'success',
        action: { label: 'Show', run: () => void launch('files', { folderId: dir.id }) },
      });
    });
  const create = async () => {
    const ids = await pickFiles({ multiple: true, title: 'Files to put in the archive' });
    if (!ids.length) return;
    await run(async () => {
      const made = await saveAs(await zipNodes(ids), 'Archive.zip');
      if (made) await openRef.current(made);
    });
  };
  const files = list.filter((e) => !e.path.endsWith('/'));
  const total = files.reduce((s, e) => s + e.size, 0);
  if (busy && !data) return <Loading what="Working" />;
  if (!data)
    return (
      <Empty icon={<Box size={40} strokeWidth={1.4} />} title="Open or create a ZIP archive">
        You can also compress files from their menu in Files.
        <span className="flex flex-wrap justify-center gap-2">
          <Button
            tone="primary"
            icon={<FolderOpen size={16} />}
            onClick={() => void pickOne(['.zip']).then((n) => n && open(n))}
          >
            Open an archive
          </Button>
          <Button icon={<PackagePlus size={16} />} onClick={() => void create()}>
            Create one
          </Button>
        </span>
      </Empty>
    );
  return (
    <div className="flex h-full flex-col">
      <Toolbar>
        <Button
          tone="ghost"
          aria-label="Open"
          icon={<FolderOpen size={16} />}
          onClick={() => void pickOne(['.zip']).then((n) => n && open(n))}
        />
        <Button
          tone="ghost"
          aria-label="Create an archive"
          icon={<PackagePlus size={16} />}
          onClick={() => void create()}
        />
        <Spacer />
        <Button disabled={busy || !sel.size} onClick={() => void extract(sel)}>
          Extract {sel.size || ''} selected
        </Button>
        <Button tone="primary" disabled={busy || !files.length} onClick={() => void extract()}>
          Extract all
        </Button>
      </Toolbar>
      <ul className="min-h-0 flex-1 overflow-y-auto p-2">
        {files.map((e) => {
          const parts = safeParts(e.path);
          return (
            <li key={e.path}>
              <label className="row">
                <input
                  type="checkbox"
                  className="size-4 accent-accent"
                  checked={sel.has(e.path)}
                  onChange={(x) =>
                    setSel((s) => {
                      const n = new Set(s);
                      if (x.target.checked) n.add(e.path);
                      else n.delete(e.path);
                      return n;
                    })
                  }
                />
                <FileArchive size={16} className="shrink-0 text-muted" />
                <span className="min-w-0 flex-1 truncate">
                  <span className="text-muted">{parts.slice(0, -1).map((p) => `${p} / `)}</span>
                  {parts.at(-1)}
                </span>
                <span className="text-xs text-muted tabular-nums">{formatBytes(e.size)}</span>
              </label>
            </li>
          );
        })}
      </ul>
      <footer className="border-t border-line bg-sunken px-3 py-1 text-xs text-muted">
        {files.length} files, {formatBytes(total)} once extracted, {formatBytes(data.length)} compressed
      </footer>
    </div>
  );
}
