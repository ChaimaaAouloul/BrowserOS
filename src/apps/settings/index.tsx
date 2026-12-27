// i18n: values
import {
  Accessibility,
  ArrowLeft,
  Database,
  Info,
  LayoutPanelTop,
  MonitorCog,
  Palette,
  Volume2,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { flush } from '@/os/appdata';
import { LANGUAGES } from '@/i18n';
import { setSettings, useSettings } from '@/os/settings';
import { ACCENTS, themeById } from '@/os/themes';
import { cx, formatBytes, launch, play, toast, useFs, useWindow } from '@/os/sdk';
import { Button, Segmented, Slider, Split, Switch } from '@/ui';

const TABS = [
  { id: 'look', name: 'Appearance', icon: Palette },
  { id: 'bar', name: 'Dock and taskbar', icon: LayoutPanelTop },
  { id: 'desktop', name: 'Desktop and windows', icon: MonitorCog },
  { id: 'sound', name: 'Sound', icon: Volume2 },
  { id: 'access', name: 'Accessibility', icon: Accessibility },
  { id: 'storage', name: 'Storage and privacy', icon: Database },
  { id: 'about', name: 'About', icon: Info },
];
/** The names of ACCENTS, in the same order. */
const ACCENT_NAMES = ['Teal', 'Blue', 'Purple', 'Magenta', 'Red', 'Orange', 'Olive', 'Green', 'Grey'];
const Row = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <div className="flex flex-wrap items-center justify-between gap-3 py-2 text-sm">
    <span>{label}</span>
    {children}
  </div>
);

export default function Settings() {
  const s = useSettings();
  const win = useWindow();
  const [tab, setTab] = useState(win.params.tab ?? 'look');
  const [open, setOpen] = useState(!!win.params.tab || !win.mobile);
  const [est, setEst] = useState<StorageEstimate>({});
  const [kept, setKept] = useState<boolean | null>(null);
  const nodes = useFs((f) => f.nodes);
  useEffect(() => {
    if (win.params.tab) setTab(win.params.tab);
  }, [win.params.tab]);
  useEffect(() => {
    void navigator.storage?.estimate?.().then(setEst, () => {});
    void navigator.storage?.persisted?.().then(setKept, () => {});
  }, [nodes]);
  const t = themeById(s.theme);
  const body = {
    look: (
      <>
        <Row label="Theme">
          <span className="flex items-center gap-2">
            <b>{t.name}</b>
            <Button onClick={() => launch('themes', { tab: 'themes' })}>Change</Button>
          </span>
        </Row>
        <Row label="Wallpaper">
          <Button onClick={() => launch('themes', { tab: 'wallpapers' })}>Choose</Button>
        </Row>
        <Row label="Accent colour">
          <span className="flex flex-wrap items-center gap-2" role="group" aria-label="Accent colour">
            <Button pressed={s.accent === null} onClick={() => setSettings({ accent: null })}>
              Theme
            </Button>
            {ACCENTS.map((c, i) => (
              <button
                type="button"
                key={c}
                aria-label={ACCENT_NAMES[i]}
                title={ACCENT_NAMES[i]}
                aria-pressed={s.accent === c}
                className={cx(
                  'size-7 rounded-full',
                  s.accent === c && 'outline-2 outline-offset-2 outline-fg',
                )}
                style={{ background: c }}
                onClick={() => setSettings({ accent: c })}
              />
            ))}
            <label
              className="relative grid size-7 place-items-center overflow-hidden rounded-full border-2 border-dashed border-muted text-xs"
              title="Custom"
            >
              +
              <input
                type="color"
                aria-label="Custom accent colour"
                className="absolute inset-0 cursor-pointer opacity-0"
                value={s.accent ?? t.colors[6]}
                onChange={(e) => setSettings({ accent: e.target.value })}
              />
            </label>
          </span>
        </Row>
        <Slider
          label="Panel transparency"
          value={s.transparency}
          min={0}
          max={60}
          format={(v) => `${v}%`}
          onChange={(v) => setSettings({ transparency: v })}
        />
        <Slider
          label="Text size"
          value={s.fontScale}
          min={0.85}
          max={1.5}
          step={0.05}
          format={(v) => `${Math.round(v * 100)}%`}
          onChange={(v) => setSettings({ fontScale: v })}
        />
        <Row label="Language">
          <select
            aria-label="Language"
            className="field w-48"
            value={s.lang}
            onChange={(e) => {
              setSettings({ lang: e.target.value as typeof s.lang });
              void flush().then(() => location.reload());
            }}
          >
            <option value="auto">Same as the browser</option>
            {Object.entries(LANGUAGES).map(([id, name]) => (
              <option key={id} value={id} lang={id}>
                {name}
              </option>
            ))}
          </select>
        </Row>
        <Row label="Your name">
          <input
            aria-label="Your name"
            className="field w-48"
            maxLength={40}
            value={s.userName}
            placeholder="Shown in the greeting"
            onChange={(e) => setSettings({ userName: e.target.value })}
          />
        </Row>
      </>
    ),
    bar: (
      <>
        <Row label="Style">
          <Segmented
            label="Bar style"
            value={s.bar}
            onChange={(bar) => setSettings({ bar })}
            options={[
              { value: 'dock', label: 'Dock' },
              { value: 'taskbar', label: 'Taskbar' },
            ]}
          />
        </Row>
        {s.bar === 'dock' ? (
          <>
            <Row label="Position">
              <Segmented
                label="Dock position"
                value={s.barSide}
                onChange={(barSide) => setSettings({ barSide })}
                options={[
                  { value: 'left', label: 'Left' },
                  { value: 'bottom', label: 'Bottom' },
                  { value: 'right', label: 'Right' },
                ]}
              />
            </Row>
            <Slider
              label="Size"
              value={s.barSize}
              min={32}
              max={72}
              format={(v) => `${v} px`}
              onChange={(v) => setSettings({ barSize: v })}
            />
            <Switch
              label="Enlarge icons under the pointer"
              checked={s.magnify}
              onChange={(v) => setSettings({ magnify: v })}
            />
            <Switch
              label="Hide automatically"
              hint="Move the pointer to the edge to bring it back."
              checked={s.barAutoHide}
              onChange={(v) => setSettings({ barAutoHide: v })}
            />
          </>
        ) : (
          <p className="py-2 text-sm text-muted">
            The taskbar shows a Start button and one button per open window.
          </p>
        )}
        <p className="py-2 text-sm text-muted">
          Right-click any app to pin or unpin it. Drag dock icons to reorder them.
        </p>
      </>
    ),
    desktop: (
      <>
        <Switch
          label="Show desktop icons"
          checked={s.showDesktopIcons}
          onChange={(v) => setSettings({ showDesktopIcons: v })}
        />
        <Row label="Icon size">
          <Segmented
            label="Icon size"
            value={s.iconSize}
            onChange={(iconSize) => setSettings({ iconSize })}
            options={[
              { value: 's', label: 'Small' },
              { value: 'm', label: 'Medium' },
              { value: 'l', label: 'Large' },
            ]}
          />
        </Row>
        <Row label="Window buttons">
          <Segmented
            label="Window buttons"
            value={s.winButtons}
            onChange={(winButtons) => setSettings({ winButtons })}
            options={[
              { value: 'left', label: 'Left' },
              { value: 'right', label: 'Right' },
            ]}
          />
        </Row>
        <Switch
          label="Reopen windows next time"
          checked={s.restoreSession}
          onChange={(v) => setSettings({ restoreSession: v })}
        />
        <Switch label="12-hour clock" checked={s.hour12} onChange={(v) => setSettings({ hour12: v })} />
        <Row label="Week starts on">
          <Segmented
            label="Week start"
            value={s.weekStart}
            onChange={(weekStart) => setSettings({ weekStart: weekStart as 0 | 1 })}
            options={[
              { value: 1, label: 'Monday' },
              { value: 0, label: 'Sunday' },
            ]}
          />
        </Row>
        <Row label="Widgets">
          <Button onClick={() => launch('themes', { tab: 'widgets' })}>Add or remove</Button>
        </Row>
      </>
    ),
    sound: (
      <>
        <Switch
          label="Interface sounds"
          hint="Short cues for windows, notifications and games."
          checked={s.sounds}
          onChange={(v) => (setSettings({ sounds: v }), v && play('notify'))}
        />
        <Slider
          label="Volume"
          value={Math.round(s.volume * 100)}
          min={0}
          max={100}
          format={(v) => `${v}%`}
          onChange={(v) => setSettings({ volume: v / 100 })}
        />
        <Button onClick={() => play('win')} disabled={!s.sounds}>
          Play a sample
        </Button>
      </>
    ),
    access: (
      <>
        <Slider
          label="Text size"
          value={s.fontScale}
          min={0.85}
          max={1.5}
          step={0.05}
          format={(v) => `${Math.round(v * 100)}%`}
          onChange={(v) => setSettings({ fontScale: v })}
        />
        <Switch
          label="Reduce motion"
          hint="Turns off animations. Your system preference is respected as well."
          checked={s.motion === 'reduced'}
          onChange={(v) => setSettings({ motion: v ? 'reduced' : 'full' })}
        />
        <Switch
          label="Thicker focus outlines"
          hint="Easier to follow when using the keyboard."
          checked={s.highFocus}
          onChange={(v) => setSettings({ highFocus: v })}
        />
        <Row label="High contrast theme">
          <Button
            onClick={() =>
              setSettings({
                theme: 'contrast',
                accent: null,
                wallpaper: { kind: 'builtin', id: 'black' },
                transparency: 0,
              })
            }
          >
            Use it
          </Button>
        </Row>
        <Row label="Keyboard shortcuts">
          <Button onClick={() => launch('help', { tab: 'keys' })}>See all</Button>
        </Row>
      </>
    ),
    storage: (
      <>
        <p className="text-sm">
          {est.quota
            ? `${formatBytes(est.usage ?? 0)} used of about ${formatBytes(est.quota)} this browser allows.`
            : 'This browser does not report storage use.'}
        </p>
        {!!est.quota && (
          <progress
            aria-label="Storage used"
            className="my-2 h-2 w-full accent-accent"
            value={est.usage}
            max={est.quota}
          />
        )}
        <Row
          label={
            kept
              ? 'Protected from automatic cleanup'
              : 'The browser may clear data if the disk is nearly full'
          }
        >
          {kept === false && (
            <Button
              onClick={() =>
                void navigator.storage
                  .persist()
                  .then(
                    (ok) => (
                      setKept(ok),
                      toast(
                        ok
                          ? 'Storage is now protected'
                          : 'The browser declined. Installing BrowserOS or bookmarking it can help.',
                      )
                    ),
                  )
              }
            >
              Protect my data
            </Button>
          )}
        </Row>
        <div className="my-2 grid gap-2 text-sm text-muted">
          <p>
            Your files, notes and settings are stored only in this browser on this device. There is no
            account, no tracking and no server that receives them.
          </p>
          <p>
            Clearing site data, or using a private window, removes everything. A backup file is the only copy
            outside this browser.
          </p>
        </div>
        <Button tone="primary" onClick={() => launch('backup')}>
          Open Backup
        </Button>
      </>
    ),
    about: (
      <>
        <p className="text-sm">BrowserOS is free and open source, under the MIT licence.</p>
        <Button className="mt-2" onClick={() => launch('about')}>
          Version and device information
        </Button>
      </>
    ),
  }[tab];
  return (
    <Split
      showMain={open}
      width={210}
      side={
        <div className="grid gap-0.5 p-2">
          {TABS.map((x) => (
            <button
              type="button"
              key={x.id}
              className="row min-h-9"
              aria-current={tab === x.id}
              onClick={() => (setTab(x.id), setOpen(true))}
            >
              <x.icon size={16} />
              {x.name}
            </button>
          ))}
        </div>
      }
    >
      <div className="min-h-0 flex-1 overflow-y-auto p-5">
        <div className="mb-3 flex items-center gap-2">
          <Button
            className="@xl:hidden"
            tone="ghost"
            aria-label="All settings"
            icon={<ArrowLeft size={17} />}
            onClick={() => setOpen(false)}
          />
          <h1 className="text-xl font-bold">{TABS.find((x) => x.id === tab)?.name}</h1>
        </div>
        <div className="max-w-xl">{body}</div>
      </div>
    </Split>
  );
}
