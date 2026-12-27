import { useState } from 'react';
import { DEFAULTS, PRESETS, applyPreset, setSettings } from '@/os/settings';
import { themeById } from '@/os/themes';
import { cx } from '@/os/util';
import { useThumb } from '@/os/wallpapers';
import { Button } from '@/ui';
import { Logo } from './Bar';

export function PresetCard({ id, selected, onPick }: { id: string; selected: boolean; onPick: () => void }) {
  const p = PRESETS.find((x) => x.id === id)!;
  const t = themeById(p.look.theme!);
  const url = useThumb({ kind: 'builtin', id: t.wallpaper });
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onPick}
      className={cx(
        'group flex flex-col rounded-[calc(var(--radius)*1.4)] p-1.5 text-start outline-offset-0',
        selected ? 'bg-tint outline-2 outline-accent' : 'hover:bg-raised',
      )}
    >
      <span className="relative block shrink-0 aspect-[16/10] w-full overflow-hidden rounded-ui bg-raised">
        {url && <img src={url} alt="" className="size-full object-cover" />}
        <span
          className="absolute top-[18%] left-[16%] block h-[46%] w-[52%] overflow-hidden shadow-md"
          style={{
            background: t.colors[0],
            borderRadius: t.winRadius / 2.4,
            border: `1px solid ${t.colors[5]}`,
          }}
        >
          <span className="block h-[20%]" style={{ background: t.title?.[0] ?? t.colors[1] }} />
          <span className="mx-[10%] mt-[9%] block h-[7%] w-[60%]" style={{ background: t.colors[3] }} />
          <span className="mx-[10%] mt-[6%] block h-[5%] w-[74%]" style={{ background: t.colors[4] }} />
          <span className="mx-[10%] mt-[8%] block h-[13%] w-[26%]" style={{ background: t.colors[6] }} />
        </span>
        <span
          className={cx(
            'absolute block h-[11%]',
            t.bar === 'dock' ? 'bottom-[5%] left-[28%] w-[44%]' : 'inset-x-0 bottom-0',
          )}
          style={{ background: t.panel ?? t.colors[0], borderRadius: t.bar === 'dock' ? 4 : 0 }}
        />
      </span>
      <span className="mt-1.5 block px-0.5 text-sm font-semibold">{p.name}</span>
      <span className="block px-0.5 pb-0.5 text-[0.8125rem] leading-snug text-muted">{p.blurb}</span>
    </button>
  );
}

/** First visit: pick a desktop and watch the real one change behind the card. */
export function Welcome() {
  const [pick, setPick] = useState('everyday');
  const [name, setName] = useState('');
  return (
    <div className="pointer-events-none fixed inset-0 z-[9000] grid place-items-center-safe overflow-y-auto p-3">
      <form
        aria-label="Welcome to BrowserOS"
        className="anim-up pointer-events-auto grid w-full max-w-2xl gap-4 rounded-[calc(var(--win-radius)*1.6)] border border-line bg-surface p-5 text-fg shadow-pop sm:p-7"
        onSubmit={(e) => {
          e.preventDefault();
          setSettings({ onboarded: true, userName: name.trim() });
        }}
      >
        <div className="flex items-start gap-4">
          <span className="grid size-12 shrink-0 place-items-center rounded-[var(--icon-radius)] bg-accent text-on-accent">
            <Logo size={27} />
          </span>
          <div>
            <h1 className="text-2xl leading-tight font-bold tracking-tight">Welcome to your new desktop</h1>
            <p className="mt-1 text-muted">
              Pick a starting point. Everything can be changed later, and everything you make stays on this
              device.
            </p>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {PRESETS.map((p) => (
            <PresetCard
              key={p.id}
              id={p.id}
              selected={pick === p.id}
              onPick={() => (setPick(p.id), applyPreset(p.id))}
            />
          ))}
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <label className="grid min-w-44 flex-1 gap-1 text-sm">
            <span className="text-muted">What should we call you? (optional)</span>
            <input
              className="field"
              value={name}
              maxLength={40}
              autoComplete="off"
              onChange={(e) => setName(e.target.value)}
            />
          </label>
          <Button type="submit" tone="primary" className="min-h-10! px-6">
            Start exploring
          </Button>
        </div>
      </form>
    </div>
  );
}
export const isFirstRun = (s: { onboarded: boolean }) => !s.onboarded && !DEFAULTS.onboarded;
