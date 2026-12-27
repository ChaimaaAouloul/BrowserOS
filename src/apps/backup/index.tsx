import { useEffect, useRef, useState } from 'react';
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
import {
  canMirror,
  chooseFolder,
  copyNow,
  forgetFolder,
  setAuto,
  startMirror,
  useMirror,
} from '@/lib/mirror';
import { isLocked, lockFile, unlockFile } from '@/lib/lock';
import { Button, Field } from '@/ui';

/** Reload without letting open windows write their old state back. */
function restart() {
  useWm.setState({ wins: [] });
  setTimeout(() => location.reload(), 80);
}
function Folder() {
  const { state, saved, count, error } = useMirror();
  const [checked, setChecked] = useState(false);
  useEffect(() => void startMirror().finally(() => setChecked(true)), []);
  const run = (p: Promise<unknown>) => void p.catch(toastError);
  if (!checked) return null;
  return (
    <section className="mt-3 grid justify-items-start gap-2 rounded-[calc(var(--radius)*1.4)] bg-sunken p-4">
      <h2 className="font-semibold">Copy to a folder on this computer</h2>
      <p className="text-sm text-muted">
        Your files as normal files, plus a complete backup. BrowserOS makes its own folder there and never
        deletes anything from it.
      </p>
      {!saved ? (
        <Button onClick={() => run(chooseFolder())}>Choose a folder</Button>
      ) : (
        <>
          <p className="text-sm font-medium">{String(saved.name)}</p>
          <p role="status" className="text-sm text-muted">
            {state === 'busy'
              ? `Copying, ${count} files done`
              : state === 'ask'
                ? 'The browser needs your permission again before it can write there.'
                : (error ??
                  (saved.last
                    ? `Up to date on ${new Date(saved.last).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}.`
                    : 'Nothing has been copied yet.'))}
          </p>
          <label className="flex min-h-9 items-center gap-2 text-sm">
            <input
              type="checkbox"
              className="size-4 accent-accent"
              checked={saved.auto}
              onChange={(e) => run(setAuto(e.target.checked))}
            />
            Copy new and changed files while BrowserOS is open
          </label>
          <div className="flex flex-wrap gap-2">
            <Button tone="primary" disabled={state === 'busy'} onClick={() => run(copyNow(true))}>
              {state === 'ask' ? 'Allow and copy' : 'Copy now'}
            </Button>
            <Button disabled={state === 'busy'} onClick={() => run(chooseFolder())}>
              Choose another folder
            </Button>
            <Button disabled={state === 'busy'} onClick={() => run(forgetFolder())}>
              Stop copying
            </Button>
          </div>
        </>
      )}
    </section>
  );
}
export default function Backup() {
  const [last, setLast] = useAppData<number | null>('backup.last', null);
  const [busy, setBusy] = useState('');
  const [protect, setProtect] = useState(false);
  const [pass, setPass] = useState('');
  const [again, setAgain] = useState('');
  /** A protected file waiting for its password. */
  const [locked, setLocked] = useState<File | null>(null);
  const [key, setKey] = useState('');
  const [wrong, setWrong] = useState('');
  const ready = !protect || (pass.length >= 8 && pass === again);
  const input = useRef<HTMLInputElement>(null);
  const nodes = useFs((s) => s.nodes);
  const files = Object.values(nodes).filter((n) => n.kind === 'file');
  const save = async () => {
    setBusy('Preparing your backup');
    const before = last;
    try {
      // Written first, so that the backup knows its own date.
      setLast(Date.now());
      const zip = await createBackup();
      if (protect) downloadBlob(await lockFile(zip, pass), `BrowserOS backup ${dayKey()}.locked`);
      else downloadBlob(zip, `BrowserOS backup ${dayKey()}.zip`);
      setPass('');
      setAgain('');
      unlock('saver');
      toast('Backup downloaded', { tone: 'success' });
    } catch (e) {
      setLast(before);
      toastError(e);
    }
    setBusy('');
  };
  const load = async (f: Blob) => {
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
  const choose = async (f: File) => {
    setLocked(null);
    setKey('');
    setWrong('');
    if (await isLocked(f)) setLocked(f);
    else await load(f);
  };
  const open = async () => {
    setBusy('Unlocking');
    setWrong('');
    try {
      const zip = await unlockFile(locked!, key);
      setLocked(null);
      setKey('');
      await load(zip);
    } catch (e) {
      setWrong((e as Error).message);
      setBusy('');
    }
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
        <form
          className="grid w-full justify-items-start gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (ready) void save();
          }}
        >
          <label className="flex min-h-9 items-center gap-2 text-sm">
            <input
              type="checkbox"
              className="size-4 accent-accent"
              checked={protect}
              onChange={(e) => setProtect(e.target.checked)}
            />
            Protect it with a password
          </label>
          {protect && (
            <div className="grid w-full gap-3 @lg:grid-cols-2">
              <Field label="Password, 8 characters or more">
                <input
                  type="password"
                  autoComplete="new-password"
                  className="field"
                  value={pass}
                  onChange={(e) => setPass(e.target.value)}
                />
              </Field>
              <Field label="Same password again">
                <input
                  type="password"
                  autoComplete="new-password"
                  className="field"
                  value={again}
                  onChange={(e) => setAgain(e.target.value)}
                />
              </Field>
            </div>
          )}
          <Button tone="primary" type="submit" disabled={!!busy || !ready}>
            Download backup
          </Button>
          <p className="text-xs text-muted" role="status">
            {!protect
              ? 'Without a password, anyone who has the file can read it.'
              : again && pass !== again
                ? 'The two passwords are different.'
                : 'Nobody can recover this password. Without it, the backup cannot be opened.'}
          </p>
        </form>
      </section>
      {canMirror() && <Folder />}
      <section className="mt-3 grid justify-items-start gap-2 rounded-[calc(var(--radius)*1.4)] bg-sunken p-4">
        <h2 className="font-semibold">Restore</h2>
        <p className="text-sm text-muted">The file is checked completely before anything is replaced.</p>
        <Button disabled={!!busy} onClick={() => input.current?.click()}>
          Choose a backup file
        </Button>
        <input
          ref={input}
          type="file"
          accept=".zip,.locked,application/zip"
          hidden
          onChange={(e) => (e.target.files?.[0] && void choose(e.target.files[0]), (e.target.value = ''))}
        />
        {locked && (
          <form
            className="mt-1 grid w-full justify-items-start gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              void open();
            }}
          >
            <Field label={`Password of ${locked.name}`}>
              <input
                type="password"
                autoComplete="off"
                autoFocus
                className="field"
                value={key}
                onChange={(e) => setKey(e.target.value)}
              />
            </Field>
            {wrong && (
              <p role="alert" className="text-sm text-danger">
                {wrong}
              </p>
            )}
            <Button tone="primary" type="submit" disabled={!!busy || !key}>
              Unlock
            </Button>
          </form>
        )}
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
