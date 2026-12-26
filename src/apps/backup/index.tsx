import { useRef, useState } from 'react';
import { unlock } from '@/os/achievements';
import { createBackup, eraseEverything, readBackup, restoreBackup } from '@/os/backup';
import { useWm } from '@/os/wm';
import {
  askConfirm,
  dayKey,
  downloadBlob,
  formatBytes,
  toast,
  toastError,
  useAppData,
  useFs,
} from '@/os/sdk';
import { Button } from '@/ui';

/** Reload without letting open windows write their old state back. */
function restart() {
  useWm.setState({ wins: [] });
  setTimeout(() => location.reload(), 80);
}
export default function Backup() {
  const [last, setLast] = useAppData<number | null>('backup.last', null);
  const [busy, setBusy] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const nodes = useFs((s) => s.nodes);
  const files = Object.values(nodes).filter((n) => n.kind === 'file');
  const save = async () => {
    setBusy('Preparing your backup');
    try {
      setLast(Date.now());
      downloadBlob(await createBackup(), `BrowserOS backup ${dayKey()}.zip`);
      unlock('saver');
      toast('Backup downloaded', { tone: 'success' });
    } catch (e) {
      toastError(e);
    }
    setBusy('');
  };
  const load = async (f: File) => {
    setBusy('Checking the backup');
    try {
      const b = await readBackup(f);
      const ok = await askConfirm({
        title: 'Replace everything with this backup?',
        body: `Made ${new Date(b.created).toLocaleString()}, with ${b.files} files (${formatBytes(b.bytes)}).\n\nYour current files, notes and settings will be replaced.`,
        ok: 'Restore backup',
        danger: true,
      });
      if (ok) {
        setBusy('Restoring');
        await restoreBackup(b);
        return restart();
      }
    } catch (e) {
      toastError(e);
    }
    setBusy('');
  };
  const wipe = async () => {
    if (
      !(await askConfirm({
        title: 'Erase everything?',
        body: `${files.length} files and all app data will be deleted from this browser. This cannot be undone. Consider making a backup first.`,
        ok: 'Erase everything',
        danger: true,
      }))
    )
      return;
    await eraseEverything().then(restart, toastError);
  };
  return (
    <div className="h-full overflow-y-auto p-5">
      <h1 className="text-xl font-bold">Backup</h1>
      <p className="mt-1 text-sm text-muted">
        BrowserOS keeps everything in this browser. If its data is cleared, or the device is lost, a backup is
        the only way back.
      </p>
      <section className="mt-5 grid justify-items-start gap-2 rounded-[calc(var(--radius)*1.4)] bg-sunken p-4">
        <h2 className="font-semibold">Save a backup</h2>
        <p className="text-sm text-muted">
          One ZIP file with {files.length} files ({formatBytes(files.reduce((s, n) => s + n.size, 0))}), your
          notes, tasks, scores and settings.{' '}
          {last
            ? `Last backup: ${new Date(last).toLocaleDateString(undefined, { dateStyle: 'long' })}.`
            : 'You have not made one yet.'}
        </p>
        <Button tone="primary" disabled={!!busy} onClick={() => void save()}>
          Download backup
        </Button>
        <p className="text-xs text-muted">The file is not encrypted. Keep it somewhere private.</p>
      </section>
      <section className="mt-3 grid justify-items-start gap-2 rounded-[calc(var(--radius)*1.4)] bg-sunken p-4">
        <h2 className="font-semibold">Restore</h2>
        <p className="text-sm text-muted">The file is checked completely before anything is replaced.</p>
        <Button disabled={!!busy} onClick={() => input.current?.click()}>
          Choose a backup file
        </Button>
        <input
          ref={input}
          type="file"
          accept=".zip,application/zip"
          hidden
          onChange={(e) => (e.target.files?.[0] && void load(e.target.files[0]), (e.target.value = ''))}
        />
      </section>
      <section className="mt-3 grid justify-items-start gap-2 p-4">
        <h2 className="font-semibold">Start over</h2>
        <Button tone="danger" disabled={!!busy} onClick={() => void wipe()}>
          Erase everything
        </Button>
      </section>
      <p role="status" className="text-sm">
        {busy && `${busy}…`}
      </p>
    </div>
  );
}
