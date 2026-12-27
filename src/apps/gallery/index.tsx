// i18n: list
import { ahead, tr } from '@/i18n';
import {
  ChevronLeft,
  ChevronRight,
  Heart,
  Info,
  Pencil,
  Presentation,
  RotateCw,
  Trash2,
  Upload,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import {
  canvasBlob,
  clamp,
  cx,
  formatBytes,
  fs,
  launch,
  loadImage,
  openMenu,
  setSettingsWallpaper,
  toast,
  toastError,
  useAppData,
  useFilesOf,
  useFileUrl,
  useFs,
  useKeys,
  useWindow,
  type FsNode,
} from '@/os/sdk';
import { Button, Empty, Toolbar } from '@/ui';

const TYPES = ['image/'];
/** Small previews are made once per picture version and kept for the session. */
const thumbs = new Map<string, Promise<string>>();
let queue = Promise.resolve();
function thumb(n: FsNode): Promise<string> {
  const key = `${n.id}@${n.modified}`;
  let p = thumbs.get(key);
  if (!p) {
    p = queue.then(async () => {
      const im = await loadImage(await fs.readBlob(n.id));
      const k = Math.min(1, 360 / Math.min(im.width, im.height));
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(im.width * k));
      c.height = Math.max(1, Math.round(im.height * k));
      c.getContext('2d')!.drawImage(im, 0, 0, c.width, c.height);
      return URL.createObjectURL(await canvasBlob(c));
    });
    queue = p.then(
      () => {},
      () => {},
    );
    thumbs.set(key, p);
  }
  return p;
}
function Thumb({ node }: { node: FsNode }) {
  const [src, setSrc] = useState('');
  const [bad, setBad] = useState(false);
  const box = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    let on = true;
    const io = new IntersectionObserver((e) => {
      if (!e.some((x) => x.isIntersecting)) return;
      io.disconnect();
      thumb(node).then(
        (u) => on && setSrc(u),
        () => on && setBad(true),
      );
    });
    io.observe(box.current!);
    return () => {
      on = false;
      io.disconnect();
    };
  }, [node]);
  return (
    <span ref={box} className="block size-full bg-sunken">
      {src && <img src={src} alt="" draggable={false} className="anim-fade size-full object-cover" />}
      {bad && (
        <span className="grid size-full place-items-center p-2 text-center text-xs text-muted">
          {node.name}
        </span>
      )}
    </span>
  );
}
function Viewer({
  list,
  id,
  onGo,
  onClose,
}: {
  list: FsNode[];
  id: string;
  onGo: (id: string) => void;
  onClose: () => void;
}) {
  const node = list.find((n) => n.id === id);
  const url = useFileUrl(id);
  const [favs, setFavs] = useAppData<string[]>('gallery.favs', []);
  const [v, setV] = useState({ k: 1, x: 0, y: 0 });
  const [info, setInfo] = useState(false);
  const [size, setSize] = useState<[number, number] | null>(null);
  const pts = useRef(new Map<number, [number, number]>());
  const swipe = useRef<number | null>(null);
  const at = list.findIndex((n) => n.id === id);
  const go = (d: number) => {
    if (list.length < 2) return;
    setV({ k: 1, x: 0, y: 0 });
    onGo(list[(at + d + list.length) % list.length].id);
  };
  const zoom = (f: number) =>
    setV((o) => {
      const k = clamp(o.k * f, 1, 12);
      return k === 1 ? { k, x: 0, y: 0 } : { k, x: (o.x * k) / o.k, y: (o.y * k) / o.k };
    });
  useKeys((e) => {
    if (e.key === 'ArrowRight') go(ahead);
    if (e.key === 'ArrowLeft') go(-ahead);
    if (e.key === 'Escape') onClose();
    if (e.key === '+') zoom(1.4);
    if (e.key === '-') zoom(1 / 1.4);
  });
  if (!node) return null;
  const rotate = async () => {
    try {
      const im = await loadImage(await fs.readBlob(id));
      const c = document.createElement('canvas');
      c.width = im.height;
      c.height = im.width;
      const g = c.getContext('2d')!;
      g.translate(c.width, 0);
      g.rotate(Math.PI / 2);
      g.drawImage(im, 0, 0);
      const type = ['image/jpeg', 'image/webp'].includes(node.mime) ? node.mime : 'image/png';
      const blob = await new Promise<Blob>((ok, no) =>
        c.toBlob((b) => (b ? ok(b) : no(new Error('The picture could not be rotated'))), type, 0.95),
      );
      // Formats a canvas cannot write are kept, and the turned copy gets its own file.
      if (type === node.mime) await fs.writeFile(id, blob);
      else
        onGo(
          (await fs.createFile(node.parentId!, node.name.replace(/\.\w+$/, '') + ' rotated.png', blob)).id,
        );
    } catch (e) {
      toastError(e);
    }
  };
  const fav = favs.includes(id);
  return (
    <div className="absolute inset-0 z-10 flex flex-col bg-[#14191b] text-white">
      <div className="flex flex-none items-center gap-1 p-2 [&_button]:text-white [&_button:hover]:bg-white/15">
        <Button tone="ghost" icon={<X size={18} />} aria-label="Back to all pictures" onClick={onClose} />
        <p className="min-w-0 flex-1 truncate px-2 text-sm">{node.name}</p>
        <Button
          tone="ghost"
          icon={<ZoomOut size={17} />}
          aria-label="Zoom out"
          disabled={v.k === 1}
          onClick={() => zoom(1 / 1.5)}
        />
        <Button tone="ghost" icon={<ZoomIn size={17} />} aria-label="Zoom in" onClick={() => zoom(1.5)} />
        <Button
          tone="ghost"
          icon={<RotateCw size={17} />}
          aria-label="Rotate"
          title="Rotate"
          onClick={rotate}
        />
        <Button
          tone="ghost"
          icon={<Heart size={17} className={fav ? 'fill-current' : ''} />}
          aria-label="Favourite"
          aria-pressed={fav}
          onClick={() => setFavs(fav ? favs.filter((x) => x !== id) : [...favs, id])}
        />
        <Button
          tone="ghost"
          icon={<Pencil size={17} />}
          aria-label="Edit"
          title="Edit"
          onClick={() => launch('photo-editor', { fileId: id })}
        />
        <Button
          tone="ghost"
          icon={<Info size={17} />}
          aria-label="Details"
          aria-pressed={info}
          onClick={() => setInfo(!info)}
        />
        <Button
          tone="ghost"
          icon={<Trash2 size={17} />}
          aria-label="Move to Trash"
          title="Move to Trash"
          onClick={() => {
            const next = list[at + 1] ?? list[at - 1];
            void fs.trash([id]).catch(toastError);
            toast('Moved to Trash', { action: { label: 'Undo', run: () => void fs.restore([id]) } });
            if (next) onGo(next.id);
            else onClose();
          }}
        />
      </div>
      <div
        className={cx('relative min-h-0 flex-1 touch-none overflow-hidden', v.k > 1 && 'cursor-grab')}
        onWheel={(e) => zoom(Math.exp(-e.deltaY * 0.002))}
        onDoubleClick={() => setV(v.k > 1 ? { k: 1, x: 0, y: 0 } : { k: 2.5, x: 0, y: 0 })}
        onPointerDown={(e) => {
          if ((e.target as HTMLElement).closest('button')) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          pts.current.set(e.pointerId, [e.clientX, e.clientY]);
          swipe.current = pts.current.size === 1 ? e.clientX : null;
        }}
        onPointerMove={(e) => {
          const m = pts.current;
          const old = m.get(e.pointerId);
          if (!old) return;
          const other = [...m].find(([p]) => p !== e.pointerId)?.[1];
          if (other) {
            const d = (p: number[]) => Math.hypot(p[0] - other[0], p[1] - other[1]) || 1;
            zoom(d([e.clientX, e.clientY]) / d(old));
          } else if (v.k > 1) setV({ ...v, x: v.x + e.clientX - old[0], y: v.y + e.clientY - old[1] });
          m.set(e.pointerId, [e.clientX, e.clientY]);
        }}
        onPointerUp={(e) => {
          if (swipe.current !== null && v.k === 1 && Math.abs(e.clientX - swipe.current) > 60)
            go(e.clientX < swipe.current ? ahead : -ahead);
          swipe.current = null;
          pts.current.delete(e.pointerId);
        }}
        onPointerCancel={(e) => pts.current.delete(e.pointerId)}
      >
        {url && (
          <img
            src={url}
            alt={node.name}
            draggable={false}
            onLoad={(e) => setSize([e.currentTarget.naturalWidth, e.currentTarget.naturalHeight])}
            className="absolute inset-0 size-full object-contain"
            style={{ transform: `translate(${v.x}px, ${v.y}px) scale(${v.k})` }}
          />
        )}
        {list.length > 1 && (
          <>
            <button
              aria-label="Previous picture"
              onClick={() => go(-1)}
              className="absolute top-1/2 start-2 grid size-11 -translate-y-1/2 place-items-center rounded-full bg-black/45 hover:bg-black/70"
            >
              <ChevronLeft />
            </button>
            <button
              aria-label="Next picture"
              onClick={() => go(1)}
              className="absolute top-1/2 end-2 grid size-11 -translate-y-1/2 place-items-center rounded-full bg-black/45 hover:bg-black/70"
            >
              <ChevronRight />
            </button>
          </>
        )}
        {info && (
          <dl className="absolute end-3 bottom-3 grid max-w-[80%] grid-cols-[auto_1fr] gap-x-4 gap-y-1 rounded-ui bg-black/80 p-4 text-sm">
            {[
              ['Size', size ? `${size[0]} × ${size[1]}` : ''],
              ['Weighs', formatBytes(node.size)],
              ['Type', node.mime.replace('image/', '').toUpperCase()],
              [
                'Changed',
                new Date(node.modified).toLocaleString('en', { dateStyle: 'medium', timeStyle: 'short' }),
              ],
              ['In', fs.pathString(node.parentId!)],
            ].map(([k, val]) => (
              <div key={k} className="col-span-2 grid grid-cols-subgrid">
                <dt className="opacity-70">{tr(k)}</dt>
                <dd className="wrap-anywhere">{val}</dd>
              </div>
            ))}
          </dl>
        )}
      </div>
    </div>
  );
}
export default function Gallery() {
  const win = useWindow();
  const all = useFilesOf(TYPES);
  const nodes = useFs((s) => s.nodes);
  const [favs] = useAppData<string[]>('gallery.favs', []);
  const [album, setAlbum] = useState('');
  const [open, setOpen] = useState<string | null>(win.params.fileId ?? null);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (win.params.fileId) {
      setAlbum('');
      setOpen(win.params.fileId);
    }
  }, [win.params.fileId]);
  const albums = [...new Set(all.map((n) => n.parentId!))].map(
    (id) => [id, nodes[id]?.name ?? 'Home'] as const,
  );
  const list = all.filter((n) => !album || (album === '*' ? favs.includes(n.id) : n.parentId === album));
  const months = Map.groupBy(list, (n) =>
    new Date(n.modified).toLocaleDateString('en', { month: 'long', year: 'numeric' }),
  );
  const importNow = (files: File[]) =>
    void fs
      .importFiles(
        files.filter((f) => f.type.startsWith('image/')),
        'pictures',
      )
      .then(
        (n) => n.length && toast(n.length === 1 ? 'One picture added' : `${n.length} pictures added`),
        toastError,
      );
  return (
    <div className="relative flex h-full flex-col">
      <input
        ref={input}
        type="file"
        accept="image/*"
        multiple
        hidden
        onChange={(e) => (importNow([...(e.target.files ?? [])]), (e.target.value = ''))}
      />
      <Toolbar>
        <select
          className="field w-auto!"
          aria-label="Album"
          value={album}
          onChange={(e) => setAlbum(e.target.value)}
        >
          <option value="">All pictures</option>
          <option value="*">Favourites</option>
          {albums.map(([id, name]) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
        <span className="flex-1" />
        <Button icon={<Presentation size={16} />} disabled={!list.length} onClick={() => launch('slideshow')}>
          Slideshow
        </Button>
        <Button tone="primary" icon={<Upload size={16} />} onClick={() => input.current!.click()}>
          Add
        </Button>
      </Toolbar>
      <div className="min-h-0 flex-1 overflow-y-auto p-3">
        {!list.length && (
          <Empty title={album === '*' ? 'No favourites yet' : 'No pictures yet'}>
            {album === '*' ? 'Open a picture and press the heart.' : 'Pictures you add stay on this device.'}
          </Empty>
        )}
        {[...months].map(([m, l]) => (
          <section key={m} className="mb-5">
            <h2 className="mb-2 font-semibold">{m}</h2>
            <ul className="grid grid-cols-3 gap-1.5 @xl:grid-cols-4 @3xl:grid-cols-6">
              {l.map((n) => (
                <li key={n.id}>
                  <button
                    aria-label={n.name}
                    className="relative block aspect-square w-full overflow-hidden rounded-[calc(var(--radius)*0.6)] hover:brightness-110"
                    onClick={() => setOpen(n.id)}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      openMenu(e.clientX, e.clientY, [
                        { label: 'Open', onClick: () => setOpen(n.id) },
                        { label: 'Edit', onClick: () => launch('photo-editor', { fileId: n.id }) },
                        { label: 'Use as wallpaper', onClick: () => setSettingsWallpaper(n.id) },
                        '-',
                        {
                          label: 'Move to Trash',
                          danger: true,
                          onClick: () => void fs.trash([n.id]).catch(toastError),
                        },
                      ]);
                    }}
                  >
                    <Thumb node={n} />
                    {favs.includes(n.id) && (
                      <Heart
                        size={16}
                        aria-hidden
                        className="absolute end-1.5 bottom-1.5 fill-white text-white drop-shadow"
                      />
                    )}
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
      {open && all.some((n) => n.id === open) && (
        <Viewer
          list={list.some((n) => n.id === open) ? list : all}
          id={open}
          onGo={setOpen}
          onClose={() => setOpen(null)}
        />
      )}
    </div>
  );
}
