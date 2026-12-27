import { ahead, tr } from '@/i18n';
import { Check, ChevronRight, File as FileIcon, Folder, Upload, X } from 'lucide-react';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createFolder, FOLDERS, getNode, importFiles, listDir, pathOf, ROOT, useFs } from '@/os/fs';
import { accepts } from '@/os/mime';
import { play } from '@/os/sound';
import { closeMenu, dismissToast, toastError, useUi, type DialogSpec, type MenuItem } from '@/os/ui-state';
import { cx, formatBytes, splitName } from '@/os/util';
import { AppIcon, Button, trapTab } from '@/ui';

/* ---------- Context menus ---------- */
function MenuList({
  items,
  x,
  y,
  sub,
  onExit,
}: {
  items: MenuItem[];
  x: number;
  y: number;
  sub?: boolean;
  onExit?: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState<{ i: number; x: number; y: number } | null>(null);
  const [pos, setPos] = useState({ x, y });
  // Right to left, menus open towards the left.
  useLayoutEffect(() => {
    const el = ref.current!;
    const { width, height } = el.getBoundingClientRect();
    setPos({
      x:
        ahead < 0 && x - width >= 6
          ? x - width
          : x + width > innerWidth - 6
            ? Math.max(6, sub ? x - width - el.parentElement!.offsetWidth - 180 : innerWidth - width - 6)
            : x,
      y: Math.max(6, Math.min(y, innerHeight - height - 6)),
    });
    el.querySelector<HTMLElement>('[role^=menuitem]:not([aria-disabled=true])')?.focus();
  }, [x, y, sub]);
  const step = (d: number) => {
    const all = [
      ...ref.current!.querySelectorAll<HTMLElement>(':scope > [role^=menuitem]:not([aria-disabled=true])'),
    ];
    all[(all.indexOf(document.activeElement as HTMLElement) + d + all.length) % all.length]?.focus();
  };
  const enter = (el: HTMLElement, i: number) => {
    const b = el.getBoundingClientRect();
    setOpen({ i, x: ahead < 0 ? b.left + 2 : b.right - 2, y: b.top - 5 });
  };
  return (
    <>
      <div
        ref={ref}
        role="menu"
        className="panel anim-pop fixed z-[10001] max-h-[calc(100dvh-12px)] min-w-48 overflow-y-auto rounded-[calc(var(--radius)*1.2)] p-1 text-sm shadow-pop"
        style={{ left: pos.x, top: pos.y, background: 'var(--panel-solid)' }}
        // The desktop closes menus when it is pressed. A press in here must reach the click.
        onPointerDown={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === 'ArrowDown') step(1);
          else if (e.key === 'ArrowUp') step(-1);
          else if (e.key === 'Escape') onExit ? onExit() : closeMenu();
          else if (e.key === (ahead < 0 ? 'ArrowRight' : 'ArrowLeft') && onExit) onExit();
          else if (e.key === 'Tab') closeMenu();
          else return;
          e.preventDefault();
        }}
      >
        {items.map((it, i) =>
          it === '-' ? (
            <div key={i} role="separator" className="mx-2 my-1 h-px bg-current opacity-15" />
          ) : (
            <button
              type="button"
              key={i}
              role={it.checked === undefined ? 'menuitem' : 'menuitemcheckbox'}
              aria-checked={it.checked}
              aria-disabled={it.disabled}
              aria-haspopup={it.sub ? 'menu' : undefined}
              className={cx(
                'flex min-h-8 w-full items-center gap-2 rounded-ui px-2 text-start outline-none pointer-coarse:min-h-11',
                it.disabled
                  ? 'opacity-40'
                  : 'hover:bg-accent hover:text-on-accent focus:bg-accent focus:text-on-accent',
                it.danger && !it.disabled && 'text-danger',
              )}
              onPointerEnter={(e) => {
                if (e.pointerType === 'touch') return;
                it.sub ? enter(e.currentTarget, i) : setOpen(null);
                if (!it.disabled) e.currentTarget.focus();
              }}
              onKeyDown={(e) =>
                it.sub &&
                (e.key === (ahead < 0 ? 'ArrowLeft' : 'ArrowRight') || e.key === 'Enter') &&
                enter(e.currentTarget, i)
              }
              onClick={(e) => {
                if (it.disabled) return;
                if (it.sub) return enter(e.currentTarget, i);
                closeMenu();
                it.onClick?.();
              }}
            >
              <span className="grid w-4 place-items-center">
                {it.checked ? <Check size={14} /> : it.icon}
              </span>
              <span className="flex-1">{it.label}</span>
              {it.hint && <span className="ps-4 text-xs opacity-65">{it.hint}</span>}
              {it.sub && <ChevronRight size={14} />}
            </button>
          ),
        )}
      </div>
      {open && (items[open.i] as { sub?: MenuItem[] }).sub && (
        <MenuList
          key={open.i}
          items={(items[open.i] as { sub: MenuItem[] }).sub}
          x={open.x}
          y={open.y}
          sub
          onExit={() => setOpen(null)}
        />
      )}
    </>
  );
}
export function MenuLayer() {
  const menu = useUi((s) => s.menu);
  const back = useRef<HTMLElement | null>(null);
  useEffect(() => {
    if (menu) back.current ??= document.activeElement as HTMLElement;
    else {
      back.current?.focus?.({ preventScroll: true });
      back.current = null;
    }
  }, [menu]);
  if (!menu) return null;
  return (
    <>
      <div
        className="fixed inset-0 z-[10000]"
        onPointerDown={closeMenu}
        onContextMenu={(e) => {
          e.preventDefault();
          closeMenu();
        }}
      />
      <MenuList key={`${menu.x},${menu.y}`} {...menu} />
    </>
  );
}

/* ---------- Dialogs ---------- */
function Browser({
  folder,
  setFolder,
  accept,
  picked,
  onPick,
  onOpen,
  foldersOnly,
}: {
  folder: string;
  setFolder: (id: string) => void;
  accept?: string[];
  picked: string[];
  onPick?: (id: string, add: boolean) => void;
  onOpen?: (id: string) => void;
  foldersOnly?: boolean;
}) {
  const nodes = useFs((s) => s.nodes);
  const items = useMemo(
    () =>
      listDir(folder, nodes)
        .filter((n) => n.kind === 'dir' || foldersOnly || accepts(accept, n.name, n.mime))
        .sort((a, b) => (a.kind === b.kind ? b.modified - a.modified : a.kind === 'dir' ? -1 : 1)),
    [nodes, folder, accept, foldersOnly],
  );
  return (
    <div className="grid min-h-0 grid-cols-1 gap-2 sm:grid-cols-[9rem_1fr]">
      <nav aria-label="Folders" className="flex gap-1 overflow-x-auto sm:flex-col">
        {Object.entries(FOLDERS).map(([id, name]) => (
          <button
            type="button"
            key={id}
            className="row w-auto shrink-0 sm:w-full"
            aria-current={pathOf(folder, nodes).some((p) => p.id === id)}
            onClick={() => setFolder(id)}
          >
            <Folder size={15} className="shrink-0" /> {tr(name)}
          </button>
        ))}
      </nav>
      <div className="min-w-0">
        <div className="mb-1 truncate text-[0.8125rem] text-muted">
          {pathOf(folder, nodes)
            .filter((p) => p.id !== ROOT)
            .map((p, i) => (
              <button type="button" key={p.id} className="hover:underline" onClick={() => setFolder(p.id)}>
                {i > 0 && ' / '}
                {p.id in FOLDERS ? tr(p.name) : p.name}
              </button>
            ))}
        </div>
        <div className="h-56 overflow-y-auto rounded-ui border border-line p-1">
          {items.map((n) => (
            <button
              type="button"
              key={n.id}
              className="row disabled:opacity-45"
              disabled={foldersOnly && n.kind === 'file'}
              aria-selected={picked.includes(n.id)}
              onClick={(e) =>
                n.kind === 'dir'
                  ? setFolder(n.id)
                  : onPick?.(n.id, e.ctrlKey || e.metaKey || matchMedia('(pointer: coarse)').matches)
              }
              onDoubleClick={() => n.kind === 'file' && onOpen?.(n.id)}
            >
              {n.kind === 'dir' ? (
                <Folder size={16} className="shrink-0" />
              ) : (
                <FileIcon size={16} className="shrink-0" />
              )}
              <span className="flex-1 truncate">{n.id in FOLDERS ? tr(n.name) : n.name}</span>
              {n.kind === 'file' && <span className="text-xs text-muted">{formatBytes(n.size)}</span>}
            </button>
          ))}
          {!items.length && (
            <p className="p-6 text-center text-sm text-muted">Nothing to show in this folder.</p>
          )}
        </div>
      </div>
    </div>
  );
}

function DialogBox({ d }: { d: DialogSpec }) {
  const [text, setText] = useState(d.kind === 'prompt' ? d.value : d.kind === 'save' ? d.name : '');
  const [folder, setFolder] = useState(
    d.kind === 'save'
      ? getNode(d.folderId)?.kind === 'dir'
        ? d.folderId
        : 'documents'
      : guessFolder(d.kind === 'open' ? d.accept : undefined),
  );
  const [picked, setPicked] = useState<string[]>([]);
  const file = useRef<HTMLInputElement>(null);
  const box = useRef<HTMLFormElement>(null);
  const cancel = () => d.done(d.kind === 'confirm' ? false : d.kind === 'open' ? [] : null);
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    const input = box.current?.querySelector<HTMLInputElement>('input[type=text]');
    if (input) {
      input.focus();
      input.setSelectionRange(0, splitName(input.value)[0].length);
    } else box.current?.querySelector<HTMLElement>('[data-ok]')?.focus();
    return () => before?.focus?.({ preventScroll: true });
  }, []);
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (d.kind === 'confirm') d.done(true);
    else if (d.kind === 'open') picked.length && d.done(picked);
    else if (text.trim()) d.done(d.kind === 'save' ? { name: text.trim(), folderId: folder } : text.trim());
  };
  const wide = d.kind === 'open' || d.kind === 'save';
  return (
    <div className="anim-fade fixed inset-0 z-[9500] grid place-items-center bg-black/40 p-3">
      <form
        ref={box}
        role="dialog"
        aria-modal="true"
        aria-label={d.title}
        onSubmit={submit}
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === 'Escape') cancel();
          else trapTab(e);
        }}
        className={cx(
          'anim-pop grid max-h-full w-full gap-3 overflow-y-auto rounded-[calc(var(--radius)*1.5)] border border-line bg-surface p-4 text-fg shadow-pop',
          wide ? 'max-w-xl' : 'max-w-sm',
        )}
      >
        <h2 className="text-base font-semibold">{d.title}</h2>
        {'body' in d && d.body && <p className="text-sm whitespace-pre-line text-muted">{d.body}</p>}
        {(d.kind === 'prompt' || d.kind === 'save') && (
          <input
            type="text"
            aria-label={d.kind === 'save' ? 'File name' : d.title}
            className="field w-full"
            value={text}
            maxLength={180}
            onChange={(e) => setText(e.target.value)}
          />
        )}
        {wide && (
          <Browser
            folder={folder}
            setFolder={setFolder}
            accept={d.kind === 'open' ? d.accept : undefined}
            foldersOnly={d.kind === 'save'}
            picked={picked}
            onPick={(id, add) =>
              setPicked((p) =>
                d.kind === 'open' && d.multiple && add
                  ? p.includes(id)
                    ? p.filter((x) => x !== id)
                    : [...p, id]
                  : [id],
              )
            }
            onOpen={(id) => d.done([id])}
          />
        )}
        <div className="flex flex-wrap items-center justify-end gap-2">
          {d.kind === 'open' && (
            <>
              <input
                ref={file}
                type="file"
                hidden
                multiple={d.multiple}
                accept={d.accept?.map((a) => (a.endsWith('/') ? `${a}*` : a)).join()}
                onChange={async (e) => {
                  try {
                    const made = await importFiles([...(e.target.files ?? [])]);
                    if (made.length) d.done(made.map((n) => n.id));
                  } catch (err) {
                    toastError(err);
                  }
                }}
              />
              <Button className="me-auto" icon={<Upload size={15} />} onClick={() => file.current?.click()}>
                From this device
              </Button>
            </>
          )}
          {d.kind === 'save' && (
            <Button
              className="me-auto"
              onClick={() => void createFolder(folder).then((n) => setFolder(n.id), toastError)}
            >
              New folder
            </Button>
          )}
          {d.kind === 'confirm' && d.extra && (
            <Button className="me-auto" onClick={() => d.done('extra')}>
              {d.extra}
            </Button>
          )}
          {!(d.kind === 'confirm' && d.only) && (
            <Button onClick={cancel}>{(d.kind === 'confirm' && d.cancel) || 'Cancel'}</Button>
          )}
          <Button
            data-ok
            type="submit"
            tone={d.kind === 'confirm' && d.danger ? 'danger' : 'primary'}
            disabled={d.kind === 'open' ? !picked.length : d.kind !== 'confirm' && !text.trim()}
          >
            {d.kind === 'open' ? 'Open' : d.kind === 'save' ? 'Save' : d.ok}
          </Button>
        </div>
      </form>
    </div>
  );
}
function guessFolder(accept?: string[]): string {
  const a = accept?.[0] ?? '';
  return a.startsWith('image/')
    ? 'pictures'
    : a.startsWith('audio/')
      ? 'music'
      : a.startsWith('video/')
        ? 'videos'
        : 'documents';
}
export function DialogLayer() {
  const d = useUi((s) => s.dialogs[s.dialogs.length - 1]);
  return d ? <DialogBox key={d.id} d={d} /> : null;
}

/* ---------- Toasts ---------- */
export function ToastLayer() {
  const toasts = useUi((s) => s.toasts);
  const last = toasts[toasts.length - 1];
  useEffect(() => {
    if (last) play(last.tone === 'error' ? 'error' : 'notify');
  }, [last]);
  return (
    <div
      data-toasts
      aria-live="polite"
      className="pointer-events-none fixed end-3 bottom-16 start-3 z-[9800] grid justify-items-end gap-2 sm:start-auto"
    >
      {toasts.map((t) => (
        <div
          key={t.id}
          role={t.tone === 'error' ? 'alert' : 'status'}
          className="anim-pop pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-[calc(var(--radius)*1.4)] border border-line bg-surface p-3 text-sm text-fg shadow-pop"
        >
          {t.appId && <AppIcon id={t.appId} size={30} />}
          <div className="min-w-0 flex-1 self-center">
            <p className={cx('font-medium', t.tone === 'error' && 'text-danger')}>{t.title}</p>
            {t.body && <p className="text-muted">{t.body}</p>}
            {t.action && (
              <Button
                className="mt-2"
                tone="primary"
                onClick={() => {
                  t.action!.run();
                  dismissToast(t.id);
                }}
              >
                {t.action.label}
              </Button>
            )}
          </div>
          <button
            type="button"
            aria-label="Dismiss"
            className="grid size-6 place-items-center rounded-ui hover:bg-raised"
            onClick={() => dismissToast(t.id)}
          >
            <X size={14} />
          </button>
        </div>
      ))}
    </div>
  );
}
