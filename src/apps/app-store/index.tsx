// i18n: values
import { tr } from '@/i18n';
import { Pin, PinOff, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { APPS, launch, searchApps } from '@/os/registry';
import { setSettings } from '@/os/settings';
import { cx, dayKey, useAppData, useSettings } from '@/os/sdk';
import type { AppManifest } from '@/os/types';
import { AppIcon, Button, Empty } from '@/ui';

const CATS = [...new Set(APPS.map((a) => a.category))];
const perm: Record<string, string> = {
  microphone: 'microphone',
  camera: 'camera',
  screen: 'screen capture',
  notifications: 'notifications',
  clipboard: 'clipboard',
};

export default function AppLibrary() {
  const [q, setQ] = useState('');
  const [cat, setCat] = useState<string>('All');
  const pinned = useSettings((s) => s.pinned);
  const [seen] = useAppData<string[]>('achievements.apps', []);
  const list = useMemo(() => searchApps(q).filter((a) => cat === 'All' || a.category === cat), [q, cat]);
  const pick = useMemo(() => {
    const pool = APPS.filter((a) => a.category !== 'System' && a.category !== 'Utilities');
    const n = [...dayKey()].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
    return pool.filter((_, i) => (i * 7 + n) % Math.max(1, Math.floor(pool.length / 3)) === 0).slice(0, 3);
  }, []);
  const card = (a: AppManifest) => (
    <li key={a.id} className="flex items-start gap-3 rounded-[calc(var(--radius)*1.4)] p-3 hover:bg-sunken">
      <button type="button" aria-label={`Open ${a.name}`} tabIndex={-1} onClick={() => launch(a.id)}>
        <AppIcon id={a.id} size={52} />
      </button>
      <div className="min-w-0 flex-1">
        <h3 className="font-semibold">
          {a.name}
          {!seen.includes(a.id) && (
            <span className="ms-2 rounded-full bg-tint px-1.5 py-0.5 text-[11px] font-medium">Not tried</span>
          )}
        </h3>
        <p className="text-[0.8125rem] leading-snug text-muted">{a.description}</p>
        {a.permissions && (
          <p className="text-xs text-muted">Asks for: {a.permissions.map((p) => tr(perm[p])).join(', ')}</p>
        )}
        <div className="mt-2 flex gap-1.5">
          <Button tone="primary" onClick={() => launch(a.id)}>
            Open
          </Button>
          <Button
            aria-label={pinned.includes(a.id) ? `Unpin ${a.name}` : `Pin ${a.name}`}
            icon={pinned.includes(a.id) ? <PinOff size={15} /> : <Pin size={15} />}
            onClick={() =>
              setSettings({
                pinned: pinned.includes(a.id) ? pinned.filter((p) => p !== a.id) : [...pinned, a.id],
              })
            }
          />
        </div>
      </div>
    </li>
  );
  return (
    <div className="flex h-full flex-col">
      <header className="grid gap-2 border-b border-line bg-sunken p-2">
        <label className="relative">
          <Search size={15} className="absolute top-1/2 start-2.5 -translate-y-1/2 text-muted" />
          <input
            aria-label="Search apps"
            placeholder={`Search ${APPS.length} apps`}
            className="field w-full ps-8"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </label>
        <div role="group" aria-label="Category" className="flex gap-1 overflow-x-auto [scrollbar-width:none]">
          {['All', ...CATS].map((c) => (
            <button
              type="button"
              key={c}
              aria-pressed={cat === c}
              className={cx(
                'min-h-8 rounded-full px-3 text-[0.8125rem] whitespace-nowrap pointer-coarse:min-h-10',
                cat === c ? 'bg-fg text-surface' : 'hover:bg-raised',
              )}
              onClick={() => setCat(c)}
            >
              {c}
            </button>
          ))}
        </div>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto p-3">
        {!q && cat === 'All' && (
          <section className="mb-4">
            <h2 className="px-2 pb-1 font-semibold">Picked for today</h2>
            <ul className="grid gap-2 @2xl:grid-cols-3">
              {pick.map((a) => (
                <li key={a.id}>
                  <button
                    type="button"
                    className="flex w-full flex-col items-center gap-2 rounded-[calc(var(--radius)*1.6)] bg-sunken p-5 text-center hover:bg-raised"
                    onClick={() => launch(a.id)}
                  >
                    <AppIcon id={a.id} size={76} />
                    <span className="font-semibold">{a.name}</span>
                    <span className="text-[0.8125rem] text-muted">{a.description}</span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}
        {CATS.map((c) => {
          const l = list.filter((a) => a.category === c);
          return (
            l.length > 0 && (
              <section key={c} className="mb-3">
                <h2 className="px-2 font-semibold">{c}</h2>
                <ul className="grid gap-1 @2xl:grid-cols-2 @5xl:grid-cols-3">{l.map(card)}</ul>
              </section>
            )
          );
        })}
        {!list.length && <Empty title="No app matches your search" />}
        <p className="px-2 py-3 text-[0.8125rem] text-muted">
          Every app is included, free, and runs on your device. {seen.length} of {APPS.length} tried so far.
        </p>
      </div>
    </div>
  );
}
