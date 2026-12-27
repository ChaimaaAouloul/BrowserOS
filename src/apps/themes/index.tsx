// i18n: list
import { Check, Download, Link2, Plus, Trash2, Upload } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import {
  applyPreset,
  applyTheme,
  exportLook,
  lookToHash,
  parseLook,
  PRESETS,
  setSettings,
  useSettings,
  type Wallpaper,
} from '@/os/settings';
import { THEMES, type Theme } from '@/os/themes';
import { useThumb, WALLPAPERS } from '@/os/wallpapers';
import {
  askConfirm,
  askText,
  cx,
  downloadBlob,
  fs,
  launch,
  toast,
  toastError,
  useAppData,
  useFilesOf,
  useFileUrl,
  useWindow,
  type FsNode,
} from '@/os/sdk';
import { unlock } from '@/os/achievements';
import { addWidget, removeWidget, WIDGETS } from '@/shell/Widgets';
import { PresetCard } from '@/shell/Welcome';
import { Button, Segmented, Spacer } from '@/ui';

type Tab = 'presets' | 'themes' | 'wallpapers' | 'widgets';

function ThemeCard({ t, on, pick }: { t: Theme; on: boolean; pick: () => void }) {
  const url = useThumb({ kind: 'builtin', id: t.wallpaper });
  const [surface, sunken, , fg, muted, line, accent, onAccent] = t.colors;
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={pick}
      className={cx(
        'flex flex-col rounded-[calc(var(--radius)*1.4)] p-1.5 text-start',
        on ? 'bg-tint outline-2 outline-accent' : 'hover:bg-sunken',
      )}
    >
      <span className="relative block aspect-[16/10] overflow-hidden rounded-ui bg-raised">
        {url && <img src={url} alt="" className="size-full object-cover" />}
        <span
          className="absolute inset-x-[14%] top-[16%] block overflow-hidden shadow-lg"
          style={{
            background: surface,
            color: fg,
            borderRadius: t.winRadius * 0.7,
            fontFamily: t.font,
            border: `1px solid ${line}`,
          }}
        >
          <span
            className="block px-2 py-1 text-[11px] font-semibold"
            style={{ background: t.title?.[0] ?? sunken, color: t.title?.[1] ?? fg }}
          >
            {t.name}
          </span>
          <span className="block px-2 pt-1.5 text-[13px] leading-none">Aa Bb 123</span>
          <span className="flex items-center gap-2 px-2 py-2 text-[10px]">
            <span
              className="px-2 py-1 font-semibold"
              style={{ background: accent, color: onAccent, borderRadius: t.radius * 0.7 }}
            >
              Button
            </span>
            <span style={{ color: muted }}>Details</span>
          </span>
        </span>
      </span>
      <span className="mt-1.5 flex items-center gap-1 px-0.5 text-sm font-semibold">
        {t.name}
        {on && <Check size={14} />}
      </span>
      <span className="block px-0.5 text-[0.8125rem] text-muted">{t.blurb}</span>
    </button>
  );
}
function WallCard({ wp, name, on }: { wp: Wallpaper; name: string; on: boolean }) {
  const url = useThumb(wp);
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={() => setSettings({ wallpaper: wp })}
      className={cx(
        'rounded-[calc(var(--radius)*1.2)] p-1 text-start text-[0.8125rem]',
        on ? 'bg-tint outline-2 outline-accent' : 'hover:bg-sunken',
      )}
    >
      <span className="block aspect-[16/10] overflow-hidden rounded-ui bg-raised">
        {url && <img src={url} alt="" className="anim-fade size-full object-cover" />}
      </span>
      <span className="mt-1 block truncate px-0.5">{name}</span>
    </button>
  );
}
function PhotoCard({ f, on }: { f: FsNode; on: boolean }) {
  const url = useFileUrl(f.id);
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={() => setSettings({ wallpaper: { kind: 'file', fileId: f.id } })}
      className={cx(
        'rounded-[calc(var(--radius)*1.2)] p-1 text-start text-[0.8125rem]',
        on ? 'bg-tint outline-2 outline-accent' : 'hover:bg-sunken',
      )}
    >
      <span className="block aspect-[16/10] overflow-hidden rounded-ui bg-raised">
        {url && <img src={url} alt="" loading="lazy" className="size-full object-cover" />}
      </span>
      <span className="mt-1 block truncate px-0.5">{f.name}</span>
    </button>
  );
}

export default function Themes() {
  const s = useSettings();
  const win = useWindow();
  const [tab, setTab] = useState<Tab>((win.params.tab as Tab) ?? 'presets');
  const [tried, setTried] = useAppData<string[]>('themes.tried', []);
  const [saved, setSaved] = useAppData<{ name: string; json: string }[]>('themes.saved', []);
  const photos = useFilesOf(['image/']).slice(0, 24);
  const input = useRef<HTMLInputElement>(null);
  const upload = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (win.params.tab) setTab(win.params.tab as Tab);
  }, [win.params.tab]);
  const pick = (id: string) => {
    applyTheme(id);
    const n = [...new Set([...tried, id])];
    setTried(n);
    if (n.length >= 5) unlock('decorator');
  };
  const importLook = async (text: string) => {
    try {
      const { name, look } = parseLook(text);
      if (
        await askConfirm({
          title: `Use “${name}”?`,
          body: 'Your theme, wallpaper, dock and widgets will change. Your files stay as they are.',
          ok: 'Use it',
        })
      )
        setSettings(look);
    } catch (e) {
      toastError(e);
    }
  };
  const wanted = win.params.fileId;
  useEffect(() => {
    if (wanted) void fs.readText(wanted).then(importLook, toastError);
  }, [wanted]);
  const share = async () => {
    const link = `${location.origin}${location.pathname}${lookToHash(exportLook('Shared desktop', s))}`;
    try {
      if (navigator.share && matchMedia('(pointer: coarse)').matches)
        await navigator.share({ title: 'My BrowserOS desktop', url: link });
      else {
        await navigator.clipboard.writeText(link);
        toast('Link copied', {
          body: 'It contains your theme, wallpaper style, dock and widgets. No files or personal data.',
        });
      }
    } catch (e) {
      if ((e as Error).name !== 'AbortError')
        toastError(new Error('The link could not be copied. Use Export instead.'));
    }
  };
  const same = (w: Wallpaper) => JSON.stringify(w) === JSON.stringify(s.wallpaper);
  return (
    <div className="flex h-full flex-col">
      <header className="flex flex-wrap items-center gap-2 border-b border-line bg-sunken p-2">
        <Segmented
          label="Section"
          value={tab}
          onChange={setTab}
          options={[
            { value: 'presets', label: 'Desktops' },
            { value: 'themes', label: 'Themes' },
            { value: 'wallpapers', label: 'Wallpapers' },
            { value: 'widgets', label: 'Widgets' },
          ]}
        />
        <Spacer />
        <Button icon={<Link2 size={15} />} onClick={() => void share()}>
          Share my desktop
        </Button>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto p-3">
        {tab === 'presets' && (
          <>
            <div className="grid grid-cols-[repeat(auto-fill,minmax(180px,1fr))] gap-2">
              {PRESETS.map((p) => (
                <PresetCard
                  key={p.id}
                  id={p.id}
                  selected={
                    s.theme === p.look.theme && JSON.stringify(s.pinned) === JSON.stringify(p.look.pinned)
                  }
                  onPick={() => applyPreset(p.id)}
                />
              ))}
            </div>
            <h2 className="mt-5 mb-2 px-1 font-semibold">Your saved desktops</h2>
            <div className="flex flex-wrap gap-2 px-1">
              <Button
                icon={<Plus size={15} />}
                onClick={() =>
                  void askText({
                    title: 'Save this desktop',
                    body: 'Keeps the current theme, wallpaper, dock and widgets.',
                    value: 'My desktop',
                    ok: 'Save',
                  }).then((n) => n && setSaved((l) => [...l, { name: n, json: exportLook(n) }]))
                }
              >
                Save current
              </Button>
              <Button
                icon={<Download size={15} />}
                onClick={() =>
                  downloadBlob(
                    new Blob([exportLook('My desktop')], { type: 'application/json' }),
                    'My desktop.btheme',
                  )
                }
              >
                Export file
              </Button>
              <Button icon={<Upload size={15} />} onClick={() => input.current?.click()}>
                Import file
              </Button>
              <input
                ref={input}
                type="file"
                accept=".btheme,.json"
                hidden
                onChange={(e) => (void e.target.files?.[0]?.text().then(importLook), (e.target.value = ''))}
              />
            </div>
            <ul className="mt-2 max-w-md">
              {saved.map((x, i) => (
                <li key={i} className="row">
                  <span className="flex-1 truncate">{x.name}</span>
                  <Button onClick={() => setSettings(parseLook(x.json).look)}>Use</Button>
                  <Button
                    aria-label={`Delete ${x.name}`}
                    icon={<Trash2 size={15} />}
                    onClick={() => {
                      setSaved((l) => l.filter((_, k) => k !== i));
                      toast(`“${x.name.slice(0, 40)}” deleted`, {
                        action: {
                          label: 'Undo',
                          run: () => setSaved((l) => [...l.slice(0, i), x, ...l.slice(i)]),
                        },
                      });
                    }}
                  />
                </li>
              ))}
            </ul>
          </>
        )}
        {tab === 'themes' && (
          <div className="grid grid-cols-[repeat(auto-fill,minmax(190px,1fr))] gap-2">
            {THEMES.map((t) => (
              <ThemeCard key={t.id} t={t} on={s.theme === t.id} pick={() => pick(t.id)} />
            ))}
          </div>
        )}
        {tab === 'wallpapers' && (
          <>
            <div className="mb-3 flex flex-wrap gap-2 px-1">
              <Button icon={<Upload size={15} />} onClick={() => upload.current?.click()}>
                Use a photo
              </Button>
              <Button onClick={() => launch('wallpaper-studio')}>Make your own</Button>
              <input
                ref={upload}
                type="file"
                accept="image/*"
                hidden
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  e.target.value = '';
                  if (f)
                    void fs
                      .createFile('pictures', f.name, f)
                      .then((n) => setSettings({ wallpaper: { kind: 'file', fileId: n.id } }), toastError);
                }}
              />
            </div>
            <div className="grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-1.5">
              {WALLPAPERS.map((w) => (
                <WallCard
                  key={w.id}
                  wp={{ kind: 'builtin', id: w.id }}
                  name={w.name}
                  on={same({ kind: 'builtin', id: w.id })}
                />
              ))}
            </div>
            {photos.length > 0 && (
              <>
                <h2 className="mt-5 mb-2 px-1 font-semibold">Your pictures</h2>
                <div className="grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-1.5">
                  {photos.map((f) => (
                    <PhotoCard key={f.id} f={f} on={same({ kind: 'file', fileId: f.id })} />
                  ))}
                </div>
              </>
            )}
          </>
        )}
        {tab === 'widgets' && (
          <ul className="grid gap-1 @2xl:grid-cols-2">
            {Object.entries(WIDGETS).map(([type, w]) => {
              const mine = s.widgets.filter((x) => x.type === type);
              return (
                <li key={type} className="flex items-center gap-3 rounded-ui p-3 hover:bg-sunken">
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium">{w.name}</span>
                    <span className="block text-[0.8125rem] text-muted">{w.blurb}</span>
                  </span>
                  {mine.length > 0 && (
                    <Button onClick={() => removeWidget(mine[mine.length - 1].id)}>Remove</Button>
                  )}
                  <Button
                    tone={mine.length ? 'plain' : 'primary'}
                    onClick={() => (addWidget(type), toast(`${w.name} added to your desktop`))}
                  >
                    Add
                  </Button>
                </li>
              );
            })}
            <li className="px-3 text-sm text-muted">
              Drag widgets anywhere on the desktop. Right-click one to remove it. Widgets are hidden on
              phones.
            </li>
          </ul>
        )}
      </div>
    </div>
  );
}
