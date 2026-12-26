import { RotateCcw, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { askConfirm, formatBytes, fs, play, toast, toastError, useDir } from '@/os/sdk';
import { FileThumb } from '@/shell/DesktopIcons';
import { Button, Empty, Spacer, Toolbar } from '@/ui';

export default function Trash() {
  const list = useDir('trash').sort((a, b) => b.modified - a.modified);
  const [sel, setSel] = useState<string[]>([]);
  const ids = sel.filter((id) => list.some((n) => n.id === id));
  const all = ids.length > 0 && ids.length === list.length;
  const restore = () =>
    fs
      .restore(ids)
      .then(() => (toast(`${ids.length} item${ids.length > 1 ? 's' : ''} restored`), setSel([])), toastError);
  const wipe = async (which: string[], label: string) => {
    if (
      !(await askConfirm({
        title: `${label}?`,
        body: `${which.length} item${which.length > 1 ? 's' : ''} will be deleted permanently. This cannot be undone.`,
        ok: 'Delete forever',
        danger: true,
      }))
    )
      return;
    await fs.deleteForever(which).then(() => play('trash'), toastError);
    setSel([]);
  };
  if (!list.length)
    return <Empty title="Trash is empty">Deleted files wait here until you remove them for good.</Empty>;
  return (
    <div className="flex h-full flex-col">
      <Toolbar>
        <label className="flex items-center gap-2 px-1 text-sm">
          <input
            type="checkbox"
            className="size-4 accent-accent"
            checked={all}
            onChange={() => setSel(all ? [] : list.map((n) => n.id))}
          />{' '}
          Select all
        </label>
        <Spacer />
        <Button icon={<RotateCcw size={15} />} disabled={!ids.length} onClick={() => void restore()}>
          Restore
        </Button>
        <Button
          icon={<Trash2 size={15} />}
          disabled={!ids.length}
          onClick={() => void wipe(ids, 'Delete selected items')}
        >
          Delete
        </Button>
        <Button
          tone="danger"
          onClick={() =>
            void wipe(
              list.map((n) => n.id),
              'Empty the Trash',
            )
          }
        >
          Empty Trash
        </Button>
      </Toolbar>
      <ul className="min-h-0 flex-1 overflow-y-auto p-2">
        {list.map((n) => (
          <li key={n.id}>
            <label className="row">
              <input
                type="checkbox"
                className="size-4 accent-accent"
                checked={sel.includes(n.id)}
                onChange={() =>
                  setSel((s) => (s.includes(n.id) ? s.filter((x) => x !== n.id) : [...s, n.id]))
                }
              />
              <FileThumb node={n} size={28} />
              <span className="min-w-0 flex-1 truncate">{n.name}</span>
              <span className="text-xs text-muted">
                from {fs.getNode(n.trashedFrom ?? '')?.name ?? 'a deleted folder'}
              </span>
              <span className="w-14 text-right text-xs text-muted">
                {n.kind === 'file' && formatBytes(n.size)}
              </span>
            </label>
          </li>
        ))}
      </ul>
    </div>
  );
}
