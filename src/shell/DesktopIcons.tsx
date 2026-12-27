import { ahead } from '@/i18n';
import {
  File as FileIcon,
  FilePlus,
  FolderPlus,
  Image as ImageIcon,
  LayoutGrid,
  Palette,
  Settings2,
  SquareStack,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  createFile,
  createFolder,
  getNode,
  listDir,
  move,
  readBlob,
  rename,
  trash,
  useFs,
  type FsNode,
} from '@/os/fs';
import { appById, appsFor, launch, openFile } from '@/os/registry';
import { setSettings, useSettings } from '@/os/settings';
import { play } from '@/os/sound';
import { askText, openMenu, toastError, type MenuItem } from '@/os/ui-state';
import { clamp, cx, downloadBlob } from '@/os/util';
import { tile, useWm } from '@/os/wm';
import { AppIcon } from '@/ui';
import { appMenu } from './Bar';

const CELL = { s: [82, 82, 40], m: [96, 98, 52], l: [116, 122, 70] } as const;
type Item = { key: string; app?: string; node?: FsNode; label: string };

export function fileMenu(ids: string[]): MenuItem[] {
  const n = getNode(ids[0]);
  if (!n) return [];
  const one = ids.length === 1;
  const withApps = one ? appsFor(n) : [];
  return [
    { label: 'Open', onClick: () => ids.forEach((id) => openFile(id)) },
    ...(withApps.length > 1
      ? [
          {
            label: 'Open with',
            sub: withApps.map((a) => ({
              label: a.name,
              icon: <AppIcon id={a.id} size={16} />,
              onClick: () => openFile(n.id, a.id),
            })),
          },
        ]
      : []),
    ...(one && n.mime.startsWith('image/')
      ? [
          {
            label: 'Set as wallpaper',
            onClick: () => setSettings({ wallpaper: { kind: 'file', fileId: n.id } }),
          },
        ]
      : []),
    ...(one && n.kind === 'file'
      ? [
          {
            label: 'Download to this device',
            onClick: () => void readBlob(n.id).then((b) => downloadBlob(b, n.name), toastError),
          },
        ]
      : []),
    '-',
    ...(one
      ? [
          {
            label: 'Rename',
            onClick: () =>
              void askText({ title: 'Rename', value: n.name, ok: 'Rename' }).then((v) =>
                v ? rename(n.id, v).catch(toastError) : undefined,
              ),
          },
        ]
      : []),
    {
      label: 'Move to Trash',
      danger: true,
      onClick: () => void trash(ids).then(() => play('trash'), toastError),
    },
  ];
}

export function FileThumb({ node, size }: { node: FsNode; size: number }) {
  const [url, setUrl] = useState<string | null>(null);
  const img = node.mime.startsWith('image/') && node.size < 30_000_000;
  useEffect(() => {
    if (!img) return;
    let u = '';
    let on = true;
    readBlob(node.id).then(
      (b) => on && setUrl((u = URL.createObjectURL(b))),
      () => {},
    );
    return () => {
      on = false;
      URL.revokeObjectURL(u);
    };
  }, [img, node.id, node.modified]);
  if (node.kind === 'dir') return <AppIcon id="files" size={size} />;
  if (url)
    return (
      <img
        src={url}
        alt=""
        loading="lazy"
        draggable={false}
        className="rounded-[calc(var(--radius)*0.6)] bg-white object-cover shadow-md"
        style={{ width: size, height: size }}
      />
    );
  const app = appsFor(node)[0];
  return (
    <span className="relative block" style={{ width: size, height: size }}>
      <svg viewBox="0 0 64 64" className="size-full drop-shadow" aria-hidden>
        <path d="M13 6h26l13 13v36a3 3 0 0 1-3 3H13a3 3 0 0 1-3-3V9a3 3 0 0 1 3-3z" fill="#fbf6ea" />
        <path d="M39 6v13h13z" fill="#d9cfb8" />
      </svg>
      <span className="absolute inset-x-0 bottom-[16%] grid place-items-center">
        {app ? <AppIcon id={app.id} size={size * 0.44} /> : <FileIcon size={size * 0.35} color="#1c2f36" />}
      </span>
    </span>
  );
}

export function DesktopIcons() {
  const s = useSettings();
  const mobile = useWm((w) => w.mobile);
  const area = useWm((w) => w.area);
  const nodes = useFs((f) => f.nodes);
  const [sel, setSel] = useState<string[]>([]);
  const [box, setBox] = useState<[number, number, number, number] | null>(null);
  const [drag, setDrag] = useState<{ keys: string[]; dx: number; dy: number } | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const [cw, ch, icon] = CELL[s.iconSize];
  const cols = Math.max(1, Math.floor((area.w - 16) / cw));
  const rows = Math.max(1, Math.floor((area.h - 16) / ch));

  const items = useMemo<Item[]>(
    () => [
      ...s.desktopApps
        .filter((id) => appById(id))
        .map((id) => ({ key: `app-${id}`, app: id, label: appById(id)!.name })),
      ...listDir('desktop', nodes)
        .sort((a, b) => a.created - b.created)
        .map((n) => ({ key: n.id, node: n, label: n.name })),
    ],
    [s.desktopApps, nodes],
  );
  const cells = useMemo(() => {
    const used = new Set<string>();
    const out = new Map<string, [number, number]>();
    for (const it of items) {
      const p = s.iconPos[it.key];
      if (p && p[0] < cols && p[1] < rows && !used.has(p.join())) {
        out.set(it.key, p);
        used.add(p.join());
      }
    }
    let i = 0;
    for (const it of items) {
      if (out.has(it.key)) continue;
      while (used.has(`${Math.floor(i / rows)},${i % rows}`)) i++;
      const p: [number, number] = [Math.min(cols - 1, Math.floor(i / rows)), i % rows];
      out.set(it.key, p);
      used.add(p.join());
    }
    return out;
  }, [items, s.iconPos, cols, rows]);

  const open = (it: Item) => (it.app ? launch(it.app) : openFile(it.node!.id));
  const fileIds = (keys: string[]) => keys.filter((k) => !k.startsWith('app-'));

  const background = (e: React.MouseEvent) => {
    e.preventDefault();
    const [x, y] = [e.clientX, e.clientY];
    openMenu(x, y, [
      {
        label: 'New folder',
        icon: <FolderPlus size={14} />,
        onClick: () => void createFolder('desktop').catch(toastError),
      },
      {
        label: 'New text file',
        icon: <FilePlus size={14} />,
        onClick: () => void createFile('desktop', 'Untitled.txt', '').catch(toastError),
      },
      '-',
      {
        label: 'Change wallpaper',
        icon: <ImageIcon size={14} />,
        onClick: () => void launch('themes', { tab: 'wallpapers' }),
      },
      {
        label: 'Themes',
        icon: <Palette size={14} />,
        onClick: () => void launch('themes', { tab: 'themes' }),
      },
      {
        label: 'Add widgets',
        icon: <LayoutGrid size={14} />,
        onClick: () => void launch('themes', { tab: 'widgets' }),
      },
      '-',
      { label: 'Arrange windows', icon: <SquareStack size={14} />, onClick: tile },
      {
        label: 'Icon size',
        sub: (['s', 'm', 'l'] as const).map((v) => ({
          label: { s: 'Small', m: 'Medium', l: 'Large' }[v],
          checked: s.iconSize === v,
          onClick: () => setSettings({ iconSize: v }),
        })),
      },
      { label: 'Tidy up icons', onClick: () => setSettings({ iconPos: {} }) },
      '-',
      { label: 'Settings', icon: <Settings2 size={14} />, onClick: () => void launch('settings') },
    ]);
  };

  const marquee = (e: React.PointerEvent) => {
    if (e.target !== root.current || e.button !== 0 || e.pointerType === 'touch') return;
    root.current!.focus();
    setSel([]);
    const [sx, sy] = [e.clientX - area.x, e.clientY - area.y];
    const mv = (ev: PointerEvent) => {
      const [x, y] = [ev.clientX - area.x, ev.clientY - area.y];
      const b: [number, number, number, number] = [
        Math.min(sx, x),
        Math.min(sy, y),
        Math.abs(x - sx),
        Math.abs(y - sy),
      ];
      setBox(b);
      setSel(
        items
          .filter((it) => {
            const [c, r] = cells.get(it.key)!;
            const [ix, iy] = [ahead < 0 ? area.w - 8 - (c + 1) * cw : 8 + c * cw, 8 + r * ch];
            return ix < b[0] + b[2] && ix + cw > b[0] && iy < b[1] + b[3] && iy + ch > b[1];
          })
          .map((it) => it.key),
      );
    };
    const up = () => {
      setBox(null);
      removeEventListener('pointermove', mv);
      removeEventListener('pointerup', up);
    };
    addEventListener('pointermove', mv);
    addEventListener('pointerup', up);
  };

  const startDrag = (e: React.PointerEvent, it: Item) => {
    if (e.button !== 0 || e.pointerType === 'touch') return;
    const keys = sel.includes(it.key) ? sel : [it.key];
    const [sx, sy] = [e.clientX, e.clientY];
    let moved = false;
    const mv = (ev: PointerEvent) => {
      if (!moved && Math.hypot(ev.clientX - sx, ev.clientY - sy) < 6) return;
      moved = true;
      setDrag({ keys, dx: ev.clientX - sx, dy: ev.clientY - sy });
    };
    const up = (ev: PointerEvent) => {
      removeEventListener('pointermove', mv);
      removeEventListener('pointerup', up);
      setDrag(null);
      if (!moved) return;
      const fromStart = ahead < 0 ? area.x + area.w - ev.clientX : ev.clientX - area.x;
      const c = Math.floor((fromStart - 8) / cw);
      const r = Math.floor((ev.clientY - area.y - 8) / ch);
      const over = items.find((o) => !keys.includes(o.key) && cells.get(o.key)!.join() === `${c},${r}`);
      const ids = fileIds(keys);
      if (over?.app === 'trash' && ids.length) return void trash(ids).then(() => play('trash'), toastError);
      if (over?.node?.kind === 'dir' && ids.length) return void move(ids, over.node.id).catch(toastError);
      if (over) return;
      const [c0, r0] = cells.get(it.key)!;
      const pos = Object.fromEntries(cells);
      for (const k of keys)
        pos[k] = [clamp(pos[k][0] + c - c0, 0, cols - 1), clamp(pos[k][1] + r - r0, 0, rows - 1)];
      setSettings({ iconPos: pos });
    };
    addEventListener('pointermove', mv);
    addEventListener('pointerup', up);
  };

  const onKey = (e: React.KeyboardEvent) => {
    if (e.target !== root.current && !(e.target as HTMLElement).closest('[data-icon]')) return;
    const cur = items.find((i) => i.key === sel[sel.length - 1]);
    if (e.key === 'Enter' && cur) sel.forEach((k) => open(items.find((i) => i.key === k)!));
    else if (e.key === 'Delete' && fileIds(sel).length)
      void trash(fileIds(sel)).then(() => play('trash'), toastError);
    else if (e.key === 'F2' && cur?.node)
      void askText({ title: 'Rename', value: cur.label, ok: 'Rename' }).then((v) =>
        v ? rename(cur.node!.id, v).catch(toastError) : undefined,
      );
    else if (e.key === 'a' && (e.ctrlKey || e.metaKey)) setSel(items.map((i) => i.key));
    else if (e.key.startsWith('Arrow')) {
      const [c, r] = cur ? cells.get(cur.key)! : [0, -1];
      const [dc, dr] = {
        ArrowUp: [0, -1],
        ArrowDown: [0, 1],
        ArrowLeft: [-ahead, 0],
        ArrowRight: [ahead, 0],
      }[e.key] ?? [0, 0];
      const next = items
        .filter((i) => i !== cur)
        .map((i) => ({ i, p: cells.get(i.key)! }))
        .filter(({ p }) => (dc ? (p[0] - c) * dc > 0 : p[0] === c && (p[1] - r) * dr > 0))
        .sort(
          (a, b) =>
            Math.hypot(a.p[0] - c, (a.p[1] - r) * (dc ? 0.1 : 1)) -
            Math.hypot(b.p[0] - c, (b.p[1] - r) * (dc ? 0.1 : 1)),
        )[0];
      if (next) {
        setSel([next.i.key]);
        root.current!.querySelector<HTMLElement>(`[data-icon="${next.i.key}"]`)?.focus();
      }
    } else return;
    e.preventDefault();
  };

  if (mobile) return null;
  return (
    <div
      ref={root}
      role="group"
      aria-label="Desktop"
      tabIndex={-1}
      className="absolute outline-none"
      style={{ left: area.x, top: area.y, width: area.w, height: area.h }}
      onPointerDown={marquee}
      onContextMenu={(e) => e.target === root.current && background(e)}
      onKeyDown={onKey}
    >
      {s.showDesktopIcons &&
        items.map((it) => {
          const [c, r] = cells.get(it.key)!;
          const on = sel.includes(it.key);
          const d = drag?.keys.includes(it.key) ? drag : null;
          return (
            <button
              type="button"
              key={it.key}
              data-icon={it.key}
              aria-pressed={on}
              className={cx(
                'absolute flex flex-col items-center gap-1 rounded-ui p-1 text-center',
                d && 'pointer-events-none z-10 opacity-80',
              )}
              style={{
                insetInlineStart: 8 + c * cw,
                top: 8 + r * ch,
                width: cw - 6,
                height: ch - 4,
                transform: d ? `translate(${d.dx}px,${d.dy}px)` : undefined,
                background: on ? 'color-mix(in srgb, var(--accent) 45%, transparent)' : undefined,
              }}
              onPointerDown={(e) => startDrag(e, it)}
              onClick={(e) =>
                e.ctrlKey || e.metaKey
                  ? setSel((x) => (on ? x.filter((k) => k !== it.key) : [...x, it.key]))
                  : setSel([it.key])
              }
              onDoubleClick={() => open(it)}
              onContextMenu={(e) => {
                e.preventDefault();
                if (it.app) return appMenu(it.app, e.clientX, e.clientY);
                const keys = on ? sel : [it.key];
                setSel(keys);
                openMenu(e.clientX, e.clientY, fileMenu(fileIds(keys)));
              }}
            >
              {it.app ? (
                <AppIcon id={it.app} size={icon} className="shadow-md" />
              ) : (
                <FileThumb node={it.node!} size={icon} />
              )}
              <span
                className={cx(
                  'line-clamp-2 max-w-full px-1 text-xs leading-tight font-medium text-white',
                  s.iconSize === 'l' && 'text-[0.8125rem]',
                )}
                style={{
                  textShadow: '0 0 3px rgb(0 0 0 / .9), 0 1px 5px rgb(0 0 0 / .8)',
                  overflowWrap: 'anywhere',
                }}
              >
                {it.label}
              </span>
            </button>
          );
        })}
      {box && (
        <div
          className="pointer-events-none absolute border border-accent bg-accent/20"
          style={{ left: box[0], top: box[1], width: box[2], height: box[3] }}
        />
      )}
    </div>
  );
}
