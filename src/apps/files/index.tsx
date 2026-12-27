// i18n: list
import { ahead, tr } from '@/i18n';
import {
  ArrowUp,
  CheckSquare,
  Clipboard,
  Copy,
  Download,
  FolderPlus,
  FolderUp,
  Grid2x2,
  List,
  Scissors,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { AppIcon, Button, Divider, Empty, Spacer, Toolbar } from '@/ui';
import { useMore } from '@/ui/more';
import {
  askText,
  cx,
  downloadBlob,
  formatBytes,
  fs,
  openFile,
  openMenu,
  showText,
  toast,
  toastError,
  trashWithUndo,
  uid,
  useAppData,
  useFs,
  useShortcut,
  useWindow,
  type FsNode,
} from '@/os/sdk';
import { fileMenu, FileThumb } from '@/shell/DesktopIcons';
import { kindLabel } from '@/os/mime';

type SortKey = 'name' | 'modified' | 'size' | 'kind';
let clip: { ids: string[]; cut: boolean } | null = null;

export default function Files() {
  const win = useWindow();
  const nodes = useFs((s) => s.nodes);
  const folder = win.params.folderId && nodes[win.params.folderId] ? win.params.folderId : 'root';
  const [view, setView] = useAppData<'grid' | 'list'>('files.view', 'grid');
  const [sort, setSort] = useAppData<{ key: SortKey; desc: boolean }>('files.sort', {
    key: 'name',
    desc: false,
  });
  const [sel, setSel] = useState<string[]>([]);
  const [q, setQ] = useState('');
  const [over, setOver] = useState<string | null>(null);
  const [est, setEst] = useState<StorageEstimate | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const dir = useRef<HTMLInputElement>(null);
  const main = useRef<HTMLDivElement>(null);
  const me = useRef(uid());
  /** On touch screens a tap opens, unless several files are being chosen. */
  const [many, setMany] = useState(false);
  const [, redraw] = useState(0);
  const path = fs.pathOf(folder, nodes);

  useEffect(() => win.setTitle(nodes[folder]?.name ?? 'Files'), [win, nodes, folder]);
  useEffect(() => void navigator.storage?.estimate?.().then(setEst, () => {}), [nodes]);

  const list = useMemo(() => {
    const base = q ? fs.search(q, 200, folder) : fs.listDir(folder, nodes);
    const d = sort.desc ? -1 : 1;
    return [...base].sort((a, b) => {
      if (a.kind !== b.kind) return a.kind === 'dir' ? -1 : 1;
      const v =
        sort.key === 'name'
          ? a.name.localeCompare(b.name, undefined, { numeric: true })
          : sort.key === 'kind'
            ? kindLabel(a.name, a.mime).localeCompare(kindLabel(b.name, b.mime))
            : a[sort.key] - b[sort.key];
      return v * d || a.name.localeCompare(b.name);
    });
  }, [nodes, folder, q, sort]);

  const more = useMore(list.length, `${folder} ${q} ${sort.key} ${sort.desc} ${view}`, 150);
  const chosen = useMemo(() => new Set(sel), [sel]);
  /** The arrows may lead to a file that is not drawn yet, or out of sight. */
  const reach = (i: number) => {
    setSel([list[i].id]);
    if (i >= more.shown) more.grow(i + 60);
    setTimeout(() =>
      main.current?.querySelectorAll('[role=option]')[i]?.scrollIntoView({ block: 'nearest' }),
    );
  };

  const go = (id: string) => {
    setSel([]);
    setQ('');
    win.setParams({ folderId: id });
  };
  const open = (n: FsNode) => (n.kind === 'dir' ? go(n.id) : openFile(n.id));
  const run = (p: Promise<unknown>) => p.catch(toastError);
  const paste = async () => {
    if (!clip) return;
    const c = clip;
    if (c.cut) {
      await fs.move(
        c.ids.filter((id) => nodes[id]),
        folder,
      );
      clip = null;
    } else
      setSel(
        (
          await fs.copy(
            c.ids.filter((id) => nodes[id]),
            folder,
          )
        ).map((n) => n.id),
      );
  };
  const del = () => sel.length && trashWithUndo(sel).then(() => setSel([]));
  const cut = (on: boolean) => {
    if (!sel.length) return;
    clip = { ids: sel, cut: on };
    redraw((n) => n + 1);
    toast(
      `${sel.length} item${sel.length > 1 ? 's' : ''} ${on ? 'ready to move' : 'copied'}. Paste in another folder.`,
    );
  };
  const download = async () => {
    const picked = sel.map((id) => nodes[id]).filter(Boolean);
    if (picked.length === 1 && picked[0].kind === 'file')
      return downloadBlob(await fs.readBlob(picked[0].id), picked[0].name);
    const { zipNodes } = await import('@/lib/zip');
    downloadBlob(
      await zipNodes(picked.map((n) => n.id)),
      `${picked.length === 1 ? picked[0].name : 'BrowserOS files'}.zip`,
    );
  };
  useShortcut('a', () => setSel(list.map((n) => n.id)));
  useShortcut('c', () => cut(false));
  useShortcut('x', () => cut(true));
  useShortcut('v', () => run(paste()));

  const select = (e: React.MouseEvent, n: FsNode) => {
    if (e.ctrlKey || e.metaKey || many)
      setSel((s) => (s.includes(n.id) ? s.filter((x) => x !== n.id) : [...s, n.id]));
    else if (e.shiftKey && sel.length) {
      const ids = list.map((x) => x.id);
      const [a, b] = [ids.indexOf(sel[0]), ids.indexOf(n.id)].sort((x, y) => x - y);
      setSel(ids.slice(a, b + 1));
    } else if (win.mobile) open(n);
    else setSel([n.id]);
  };
  const details = (ids: string[]) => {
    const picked = ids.map((id) => nodes[id]).filter(Boolean);
    const inside = picked.flatMap((n) => (n.kind === 'dir' ? fs.descendants(n.id) : [n]));
    const plain = inside.filter((n) => n.kind === 'file');
    const n = picked[0];
    const date = (t: number) => new Date(t).toLocaleString('en', { dateStyle: 'medium', timeStyle: 'short' });
    const line = (label: string, v: string | number) => tr(label).replace('{0}', String(v));
    const size = formatBytes(plain.reduce((s, x) => s + x.size, 0));
    void showText(
      picked.length === 1 ? n.name : tr('{0} items').replace('{0}', String(picked.length)),
      [
        picked.length === 1 && line('Kind: {0}', tr(n.kind === 'dir' ? 'Folder' : kindLabel(n.name, n.mime))),
        line('Size: {0}', size),
        (picked.length > 1 || n.kind === 'dir') && line('Files inside: {0}', plain.length),
        line('Where: {0}', fs.pathString(n.parentId!)),
        picked.length === 1 && line('Added: {0}', date(n.created)),
        picked.length === 1 && line('Changed: {0}', date(n.modified)),
      ]
        .filter(Boolean)
        .join('\n'),
    );
  };
  const told = (m: unknown[]) => void toast(`${m.length} file${m.length === 1 ? '' : 's'} imported`);
  const dropProps = (id: string) => ({
    onDragOver: (e: React.DragEvent) => {
      if (!e.dataTransfer.types.some((t) => t === 'Files' || t === 'application/x-browseros')) return;
      e.preventDefault();
      e.stopPropagation();
      setOver(id);
    },
    onDragLeave: () => setOver(null),
    onDrop: (e: React.DragEvent) => {
      e.preventDefault();
      e.stopPropagation();
      setOver(null);
      const ids = e.dataTransfer.getData('application/x-browseros');
      if (ids)
        void run(
          fs
            .move(
              ids.split(',').filter((x) => x !== id),
              id,
            )
            .then(() => setSel([])),
        );
      else if (e.dataTransfer.files.length)
        void run(
          fs
            .readDrop(e.dataTransfer)
            .then((x) => fs.importTree(x, id))
            .then(told),
        );
    },
  });
  const itemMenu = (e: React.MouseEvent, n: FsNode) => {
    e.preventDefault();
    e.stopPropagation();
    const ids = sel.includes(n.id) ? sel : [n.id];
    setSel(ids);
    if (n.id in fs.FOLDERS)
      return openMenu(e.clientX, e.clientY, [
        { label: 'Open', onClick: () => go(n.id) },
        { label: 'Copy', onClick: () => void (clip = { ids, cut: false }) },
        { label: 'Details', onClick: () => details(ids) },
      ]);
    openMenu(e.clientX, e.clientY, [
      ...fileMenu(ids).slice(0, -1),
      { label: 'Copy', onClick: () => void (clip = { ids, cut: false }) },
      { label: 'Cut', onClick: () => void (clip = { ids, cut: true }) },
      {
        label: 'Compress to ZIP',
        onClick: () =>
          void run(
            import('@/lib/zip').then(async (z) =>
              fs.createFile(folder, `${ids.length === 1 ? n.name : 'Archive'}.zip`, await z.zipNodes(ids)),
            ),
          ),
      },
      { label: 'Details', onClick: () => details(ids) },
      '-',
      ...fileMenu(ids).slice(-1),
    ]);
  };
  const props = (n: FsNode) => ({
    draggable: !win.mobile && !(n.id in fs.FOLDERS),
    'aria-selected': chosen.has(n.id),
    'data-file': n.name,
    onDragStart: (e: React.DragEvent) => {
      const ids = sel.includes(n.id) ? sel : [n.id];
      e.dataTransfer.setData('application/x-browseros', ids.join());
      e.dataTransfer.effectAllowed = 'move';
    },
    onClick: (e: React.MouseEvent) => (e.stopPropagation(), select(e, n)),
    onDoubleClick: () => open(n),
    onContextMenu: (e: React.MouseEvent) => itemMenu(e, n),
    ...(n.kind === 'dir' ? dropProps(n.id) : {}),
  });

  return (
    <div className="flex h-full" key={me.current}>
      <nav
        aria-label="Places"
        className="hidden w-44 flex-none flex-col gap-0.5 overflow-y-auto border-e border-line bg-sunken p-2 @xl:flex"
      >
        {[['root', 'Home'], ...Object.entries(fs.FOLDERS)].map(([id, name]) => (
          <button
            type="button"
            key={id}
            className={cx('row', over === id && 'outline-2 outline-accent')}
            aria-current={folder === id}
            onClick={() => go(id)}
            {...(id === 'root' ? {} : dropProps(id))}
          >
            <AppIcon
              id={
                {
                  pictures: 'gallery',
                  music: 'music',
                  videos: 'video',
                  documents: 'documents',
                  root: 'backup',
                  projects: 'archive',
                }[id] ?? 'files'
              }
              size={20}
            />
            {tr(name)}
          </button>
        ))}
        <button type="button" className="row" onClick={() => openFile('trash')}>
          <AppIcon id="trash" size={20} /> Trash
        </button>
        {est?.quota ? (
          <div className="mt-auto px-2 pt-3 text-xs text-muted">
            <progress
              className="h-1.5 w-full accent-accent"
              value={est.usage ?? 0}
              max={est.quota}
              aria-label="Storage used"
            />
            {formatBytes(est.usage ?? 0)} used of about {formatBytes(est.quota)}
          </div>
        ) : null}
      </nav>
      <div className="flex min-w-0 flex-1 flex-col">
        <Toolbar>
          <Button
            aria-label="Up one folder"
            icon={<ArrowUp size={16} />}
            disabled={!nodes[folder]?.parentId}
            onClick={() => go(nodes[folder].parentId!)}
          />
          <div className="flex min-w-0 items-center text-sm">
            {path.map((p, i) => (
              <button
                type="button"
                key={p.id}
                className={cx(
                  'max-w-36 truncate rounded-ui px-1.5 py-1 hover:bg-raised',
                  i < path.length - 1 ? 'text-muted' : 'font-semibold',
                )}
                onClick={() => go(p.id)}
              >
                {i > 0 && <span className="me-1.5 font-normal text-muted">/</span>}
                {p.name}
              </button>
            ))}
          </div>
          <Spacer />
          <label className="relative w-28 shrink-0 @lg:w-44">
            <Search size={14} className="absolute top-1/2 start-2 -translate-y-1/2 text-muted" />
            <input
              aria-label="Search this folder"
              placeholder="Search"
              className="field w-full ps-7"
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
          </label>
          <Button
            aria-label={view === 'grid' ? 'List view' : 'Grid view'}
            icon={view === 'grid' ? <List size={16} /> : <Grid2x2 size={16} />}
            onClick={() => setView(view === 'grid' ? 'list' : 'grid')}
          />
        </Toolbar>
        <Toolbar label="File actions">
          <Button icon={<Upload size={15} />} onClick={() => input.current?.click()}>
            Import
          </Button>
          <input
            ref={input}
            type="file"
            multiple
            hidden
            onChange={(e) => (
              void run(
                fs
                  .importFiles([...(e.target.files ?? [])], folder === 'root' ? undefined : folder)
                  .then(told),
              ),
              (e.target.value = '')
            )}
          />
          {/* Phones have no folder chooser. */}
          {!win.mobile && (
            <Button icon={<FolderUp size={15} />} onClick={() => dir.current?.click()}>
              Import folder
            </Button>
          )}
          <input
            ref={dir}
            type="file"
            multiple
            hidden
            webkitdirectory=""
            onChange={(e) => (
              void run(
                fs
                  .importTree(
                    [...(e.target.files ?? [])].map((file) => ({
                      folders: file.webkitRelativePath.split('/').slice(0, -1),
                      file,
                    })),
                    folder,
                  )
                  .then(told),
              ),
              (e.target.value = '')
            )}
          />
          <Button
            icon={<FolderPlus size={15} />}
            onClick={() =>
              void askText({ title: 'New folder', value: 'New folder', ok: 'Create' }).then(
                (n) => n && run(fs.createFolder(folder, n)),
              )
            }
          >
            New folder
          </Button>
          <Divider />
          {win.mobile && (
            <Button
              icon={<CheckSquare size={15} />}
              pressed={many}
              onClick={() => {
                setMany(!many);
                setSel([]);
              }}
            >
              Select
            </Button>
          )}
          <Button
            aria-label="Copy"
            icon={<Copy size={15} />}
            disabled={!sel.length}
            onClick={() => cut(false)}
          />
          <Button
            aria-label="Cut"
            icon={<Scissors size={15} />}
            disabled={!sel.length}
            onClick={() => cut(true)}
          />
          <Button
            aria-label="Paste"
            icon={<Clipboard size={15} />}
            disabled={!clip}
            onClick={() => void run(paste())}
          />
          <Button
            aria-label="Download"
            icon={<Download size={15} />}
            disabled={!sel.length}
            onClick={() => void run(download())}
          />
          <Button
            aria-label="Move to Trash"
            icon={<Trash2 size={15} />}
            disabled={!sel.length}
            onClick={() => void del()}
          />
        </Toolbar>
        <div
          ref={main}
          tabIndex={0}
          role="listbox"
          aria-multiselectable="true"
          aria-label={`${nodes[folder]?.name} contents`}
          className={cx(
            'min-h-0 flex-1 overflow-y-auto p-2 outline-offset-[-3px]',
            over === folder && 'bg-tint',
          )}
          onClick={() => setSel([])}
          onContextMenu={(e) => {
            e.preventDefault();
            openMenu(e.clientX, e.clientY, [
              { label: 'New folder', onClick: () => void run(fs.createFolder(folder)) },
              { label: 'New text file', onClick: () => void run(fs.createFile(folder, 'Untitled.txt', '')) },
              { label: 'Paste', disabled: !clip, onClick: () => void run(paste()) },
              '-',
              ...(['name', 'modified', 'size', 'kind'] as const).map((key) => ({
                label: `Sort by ${key === 'modified' ? 'date' : key}`,
                checked: sort.key === key,
                onClick: () => setSort({ key, desc: sort.key === key ? !sort.desc : key !== 'name' }),
              })),
            ]);
          }}
          onKeyDown={(e) => {
            const i = list.findIndex((n) => n.id === sel[sel.length - 1]);
            const cols =
              view === 'grid' ? Math.max(1, Math.floor((main.current!.clientWidth - 16) / 104)) : 1;
            const step = { ArrowRight: ahead, ArrowLeft: -ahead, ArrowDown: cols, ArrowUp: -cols }[e.key];
            if (step && list.length) reach(Math.max(0, Math.min(list.length - 1, i < 0 ? 0 : i + step)));
            else if (e.key === 'Enter' && i >= 0) open(list[i]);
            else if (e.key === 'Delete') void del();
            else if (e.key === 'Backspace' && nodes[folder].parentId) go(nodes[folder].parentId!);
            else if (e.key === 'F2' && i >= 0)
              void askText({ title: 'Rename', value: list[i].name, ok: 'Rename' }).then(
                (v) => v && run(fs.rename(list[i].id, v)),
              );
            else return;
            e.preventDefault();
          }}
          {...dropProps(folder)}
        >
          {view === 'grid' ? (
            <div className="grid grid-cols-[repeat(auto-fill,minmax(96px,1fr))] gap-1">
              {list.slice(0, more.shown).map((n) => (
                <div
                  key={n.id}
                  role="option"
                  {...props(n)}
                  className={cx(
                    'grid cursor-default content-start justify-items-center gap-1.5 rounded-ui p-2 text-center text-[0.8125rem] leading-tight hover:bg-sunken aria-selected:bg-tint aria-selected:outline-1 aria-selected:outline-accent',
                    over === n.id && 'bg-tint',
                    clip?.cut && clip.ids.includes(n.id) && 'opacity-50',
                  )}
                >
                  <FileThumb node={n} size={54} />
                  <span className="line-clamp-2 [overflow-wrap:anywhere]">{n.name}</span>
                </div>
              ))}
              {more.end}
            </div>
          ) : (
            <div className="min-w-full text-sm">
              <div className="grid grid-cols-[1fr_5rem] gap-2 px-2 pb-1 text-xs text-muted @lg:grid-cols-[1fr_8rem_6rem_5rem]">
                {(['name', 'kind', 'modified', 'size'] as const).map((k) => (
                  <button
                    type="button"
                    key={k}
                    className={cx(
                      'text-start hover:text-fg',
                      (k === 'kind' || k === 'modified') && 'hidden @lg:block',
                    )}
                    onClick={(e) => (
                      e.stopPropagation(),
                      setSort({ key: k, desc: sort.key === k ? !sort.desc : false })
                    )}
                  >
                    {{ name: 'Name', kind: 'Kind', modified: 'Changed', size: 'Size' }[k]}{' '}
                    {sort.key === k && (sort.desc ? '↓' : '↑')}
                  </button>
                ))}
              </div>
              {list.slice(0, more.shown).map((n) => (
                <div
                  key={n.id}
                  role="option"
                  {...props(n)}
                  className={cx(
                    'grid min-h-9 cursor-default grid-cols-[1fr_5rem] items-center gap-2 rounded-ui px-2 hover:bg-sunken aria-selected:bg-tint @lg:grid-cols-[1fr_8rem_6rem_5rem] pointer-coarse:min-h-12',
                    over === n.id && 'bg-tint',
                  )}
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <FileThumb node={n} size={24} />
                    <span className="truncate">{n.name}</span>
                  </span>
                  <span className="hidden truncate text-muted @lg:block">
                    {n.kind === 'dir' ? 'Folder' : kindLabel(n.name, n.mime)}
                  </span>
                  <span className="hidden text-muted @lg:block">
                    {new Date(n.modified).toLocaleDateString()}
                  </span>
                  <span className="text-muted">{n.kind === 'dir' ? '' : formatBytes(n.size)}</span>
                </div>
              ))}
              {more.end}
            </div>
          )}
          {!list.length && (
            <Empty title={q ? 'Nothing matches your search' : 'This folder is empty'}>
              {q
                ? 'Search looks at names in this folder and everything inside it.'
                : 'Import files, or drop files and folders here from your computer.'}
            </Empty>
          )}
        </div>
        <footer className="border-t border-line bg-sunken px-3 py-1 text-xs text-muted">
          {sel.length
            ? `${sel.length} selected, ${formatBytes(sel.reduce((s, id) => s + (nodes[id]?.size ?? 0), 0))}`
            : `${list.length} item${list.length === 1 ? '' : 's'}`}
        </footer>
      </div>
    </div>
  );
}
