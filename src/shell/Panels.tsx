// i18n: list
import { tr } from '@/i18n';
import {
  File as FileIcon,
  Folder,
  Maximize,
  Moon,
  Search,
  Sun,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { calculate } from '@/lib/calc';
import { isTrashed, pathString, search as searchFs, useFs } from '@/os/fs';
import { appById, APPS, launch, openFile, searchApps } from '@/os/registry';
import { applyTheme, setSettings, useSettings } from '@/os/settings';
import { play } from '@/os/sound';
import { themeById, THEMES } from '@/os/themes';
import type { Category } from '@/os/types';
import { clearNotices, openPanel, removeNotice, toast, useUi } from '@/os/ui-state';
import { matches, cx } from '@/os/util';
import { closeWindow, DESKS, focusWindow, goToDesk, useWm } from '@/os/wm';
import { AppIcon, Button, Empty, Slider, Switch } from '@/ui';
import { appMenu } from './Bar';
import { findThings } from './things';

const close = () => openPanel(null);

/** Shared behaviour: Escape closes, focus returns, clicks outside dismiss. */
function Panel({
  children,
  className,
  label,
  shade,
}: {
  children: React.ReactNode;
  className: string;
  label: string;
  shade?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    const el = ref.current!;
    (el.querySelector<HTMLElement>('[data-autofocus]') ?? el).focus({ preventScroll: true });
    return () => {
      if (el.contains(document.activeElement) || document.activeElement === document.body)
        before?.focus?.({ preventScroll: true });
    };
  }, []);
  return (
    <>
      <div className={cx('fixed inset-0 z-[8500]', shade && 'anim-fade bg-black/30')} onPointerDown={close} />
      <div
        ref={ref}
        role="dialog"
        aria-label={label}
        tabIndex={-1}
        onKeyDown={(e) => e.key === 'Escape' && (e.stopPropagation(), close())}
        className={cx('panel anim-up fixed z-[8600] outline-none', className)}
      >
        {children}
      </div>
    </>
  );
}

const CATS: Category[] = [
  'Productivity',
  'Utilities',
  'Creativity',
  'Games',
  'Education',
  'Lifestyle',
  'Media',
  'System',
];

export function Launcher() {
  const mobile = useWm((s) => s.mobile);
  const bar = useSettings((s) => s.bar);
  const recent = useWm((s) => s.recent);
  const [q, setQ] = useState('');
  const [cat, setCat] = useState<Category | 'All'>('All');
  const found = useMemo(() => searchApps(q).filter((a) => cat === 'All' || a.category === cat), [q, cat]);
  const go = (id: string) => {
    close();
    launch(id);
  };
  const tile = (id: string, small = false) => {
    const a = appById(id)!;
    return (
      <button
        type="button"
        key={id}
        onClick={() => go(id)}
        onContextMenu={(e) => {
          e.preventDefault();
          appMenu(id, e.clientX, e.clientY);
        }}
        className="grid content-start justify-items-center gap-1.5 rounded-[calc(var(--radius)*1.5)] p-2 text-center text-[0.8125rem] leading-tight hover:bg-current/10 focus-visible:bg-current/10"
      >
        <AppIcon id={id} size={small ? 40 : 52} />
        <span className="line-clamp-2">{a.name}</span>
      </button>
    );
  };
  return (
    <Panel
      label="App launcher"
      shade={bar === 'dock'}
      className={cx(
        'flex flex-col overflow-hidden',
        mobile
          ? 'inset-0 bottom-[calc(3.25rem+env(safe-area-inset-bottom))]'
          : bar === 'taskbar'
            ? 'bottom-12 start-1.5 h-[min(620px,calc(100dvh-70px))] w-[min(620px,calc(100vw-12px))] rounded-[var(--win-radius)] shadow-pop'
            : 'top-1/2 left-1/2 h-[min(640px,calc(100dvh-120px))] w-[min(860px,calc(100vw-32px))] -translate-1/2 rounded-[calc(var(--win-radius)*1.5)] shadow-pop',
      )}
    >
      <div className="flex items-center gap-2 p-3">
        <Search size={17} className="ms-1 shrink-0" />
        <input
          data-autofocus={mobile ? undefined : true}
          aria-label="Search apps"
          placeholder={`Search ${APPS.length} apps`}
          className="h-9 min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-current/70"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && found[0] && go(found[0].id)}
        />
        <button
          type="button"
          aria-label="Close"
          className="grid size-9 place-items-center rounded-ui hover:bg-current/10"
          onClick={close}
        >
          <X size={18} />
        </button>
      </div>
      <div
        role="group"
        aria-label="Categories"
        className="flex shrink-0 gap-1 overflow-x-auto px-3 pb-2 [scrollbar-width:none]"
      >
        {(['All', ...CATS] as const).map((c) => (
          <button
            type="button"
            key={c}
            aria-pressed={cat === c}
            onClick={() => setCat(c)}
            className={cx(
              'min-h-8 rounded-full px-3 text-[0.8125rem] font-medium whitespace-nowrap pointer-coarse:min-h-10',
              cat === c ? 'bg-panel-fg text-[var(--panel-solid)]' : 'hover:bg-current/10',
            )}
          >
            {tr(c)}
          </button>
        ))}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-4">
        {!q && cat === 'All' && recent.length > 0 && (
          <section className="mb-3">
            <h2 className="px-2 py-1 text-[0.8125rem] font-semibold opacity-75">Recent</h2>
            <div className="grid grid-cols-[repeat(auto-fill,minmax(84px,1fr))]">
              {recent
                .filter((r) => appById(r))
                .slice(0, mobile ? 4 : 7)
                .map((id) => tile(id, true))}
            </div>
          </section>
        )}
        {q || cat !== 'All' ? (
          <div className="grid grid-cols-[repeat(auto-fill,minmax(92px,1fr))] gap-1">
            {found.map((a) => tile(a.id))}
          </div>
        ) : (
          CATS.map((c) => {
            const list = found.filter((a) => a.category === c);
            return (
              list.length > 0 && (
                <section key={c} className="mb-3">
                  <h2 className="px-2 py-1 text-[0.8125rem] font-semibold opacity-75">{tr(c)}</h2>
                  <div className="grid grid-cols-[repeat(auto-fill,minmax(92px,1fr))] gap-1">
                    {list.map((a) => tile(a.id))}
                  </div>
                </section>
              )
            );
          })
        )}
        {!found.length && (
          <Empty title={`No app matches “${q}”`}>
            Try a word for what you want to do, such as “draw” or “budget”.
          </Empty>
        )}
      </div>
    </Panel>
  );
}

/** Apps, files, themes, quick maths and system actions from one field. */
export function SearchPanel() {
  const [q, setQ] = useState('');
  const [i, setI] = useState(0);
  const nodes = useFs((s) => s.nodes);
  const list = useRef<HTMLDivElement>(null);
  const results = useMemo(() => {
    const out: { key: string; icon: React.ReactNode; title: string; sub: string; run: () => void }[] = [];
    const t = q.trim();
    if (t && /[\d)]/.test(t) && /[-+*/^%(]|sqrt|sin|cos|tan|log|ln/.test(t)) {
      try {
        const v = String(calculate(t));
        out.push({
          key: 'calc',
          icon: <AppIcon id="calculator" size={30} />,
          title: `= ${v}`,
          sub: 'Copy the result',
          run: () =>
            void navigator.clipboard?.writeText(v).then(
              () => toast('Result copied'),
              () => toast(`Result: ${v}`),
            ),
        });
      } catch {
        /* Not a complete expression yet. */
      }
    }
    for (const a of (t ? searchApps(t) : APPS.filter((x) => useWm.getState().recent.includes(x.id))).slice(
      0,
      7,
    ))
      out.push({
        key: `a-${a.id}`,
        icon: <AppIcon id={a.id} size={30} />,
        title: a.name,
        sub: a.description,
        run: () => void launch(a.id),
      });
    if (t) {
      for (const n of searchFs(t, 8))
        if (!isTrashed(n.id, nodes))
          out.push({
            key: `f-${n.id}`,
            icon: n.kind === 'dir' ? <Folder size={22} /> : <FileIcon size={22} />,
            title: n.name,
            sub: pathString(n.id),
            run: () => openFile(n.id),
          });
      for (const x of findThings(t))
        out.push({
          key: `x-${x.app}-${x.id}`,
          icon: <AppIcon id={x.app} size={30} />,
          title: String(x.title),
          sub: [appById(x.app)!.name, x.sub].filter(Boolean).join(', '),
          run: () => void launch(x.app, { item: x.id }),
        });
      for (const th of THEMES)
        if (matches(`${th.name} theme`, t))
          out.push({
            key: `t-${th.id}`,
            icon: <AppIcon id="themes" size={30} />,
            title: `${th.name} theme`,
            sub: 'Switch the whole desktop',
            run: () => applyTheme(th.id),
          });
    }
    return out.slice(0, 24);
  }, [q, nodes]);
  useEffect(() => setI(0), [q]);
  useEffect(() => void list.current?.children[i]?.scrollIntoView({ block: 'nearest' }), [i]);
  const run = (n: number) => {
    const r = results[n];
    if (!r) return;
    close();
    r.run();
  };
  return (
    <Panel
      label="Search"
      className="top-[12dvh] left-1/2 flex max-h-[70dvh] w-[min(600px,calc(100vw-20px))] -translate-x-1/2 flex-col overflow-hidden rounded-[calc(var(--win-radius)*1.2)] shadow-pop"
    >
      <div className="flex items-center gap-3 px-4 py-2.5">
        <Search size={19} className="shrink-0" />
        <input
          data-autofocus
          role="combobox"
          aria-expanded="true"
          aria-controls="search-results"
          aria-activedescendant={results[i] ? `sr-${i}` : undefined}
          aria-label="Search apps, files, notes, tasks and events, or type a calculation"
          placeholder="Search apps, files and notes, or calculate"
          className="h-10 min-w-0 flex-1 bg-transparent text-lg outline-none placeholder:text-current/70"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') setI((v) => Math.min(results.length - 1, v + 1));
            else if (e.key === 'ArrowUp') setI((v) => Math.max(0, v - 1));
            else if (e.key === 'Enter') run(i);
            else return;
            e.preventDefault();
          }}
        />
      </div>
      <div
        id="search-results"
        ref={list}
        role="listbox"
        aria-label="Results"
        className="min-h-0 overflow-y-auto px-2 pb-2"
      >
        {results.map((r, n) => (
          <div
            key={r.key}
            id={`sr-${n}`}
            role="option"
            aria-selected={n === i}
            onClick={() => run(n)}
            onPointerMove={() => setI(n)}
            className={cx(
              'flex cursor-pointer items-center gap-3 rounded-ui px-2 py-1.5',
              n === i && 'bg-accent text-on-accent',
            )}
          >
            <span className="grid size-8 shrink-0 place-items-center">{r.icon}</span>
            <span className="min-w-0">
              <span className="block truncate text-sm font-medium">{r.title}</span>
              <span className="block truncate text-xs opacity-75">{r.sub}</span>
            </span>
          </div>
        ))}
        {!results.length && (
          <p className="px-3 py-6 text-center text-sm">
            {q
              ? 'Nothing found. Try another word.'
              : 'Start typing to find apps, files, notes, tasks and events.'}
          </p>
        )}
      </div>
    </Panel>
  );
}

export function QuickSettings() {
  const s = useSettings();
  const dnd = useUi((u) => u.dnd);
  const bar = useSettings((x) => x.bar);
  const mobile = useWm((x) => x.mobile);
  const dark = themeById(s.theme).dark;
  return (
    <Panel
      label="Quick settings"
      className={cx(
        'end-2 grid w-[min(330px,calc(100vw-16px))] gap-3 rounded-[calc(var(--win-radius)*1.2)] p-4 shadow-pop',
        mobile ? 'bottom-[calc(3.7rem+env(safe-area-inset-bottom))]' : bar === 'dock' ? 'top-9' : 'bottom-12',
      )}
    >
      <div className="grid grid-cols-3 gap-2 text-xs">
        {[
          {
            on: dark,
            icon: dark ? <Moon size={18} /> : <Sun size={18} />,
            label: dark ? 'Dark' : 'Light',
            run: () => applyTheme(dark ? 'daylight' : 'midnight'),
          },
          {
            on: s.sounds,
            icon: s.sounds ? <Volume2 size={18} /> : <VolumeX size={18} />,
            label: 'Sounds',
            run: () => (setSettings({ sounds: !s.sounds }), play('notify')),
          },
          {
            on: !!document.fullscreenElement,
            icon: <Maximize size={18} />,
            label: 'Full screen',
            run: () =>
              void (
                document.fullscreenElement
                  ? document.exitFullscreen()
                  : document.documentElement.requestFullscreen?.()
              )?.catch(() => toast('Full screen is not available here')),
          },
        ].map((b) => (
          <button
            type="button"
            key={b.label}
            aria-pressed={b.on}
            onClick={b.run}
            className={cx(
              'grid h-16 place-content-center justify-items-center gap-1.5 rounded-[calc(var(--radius)*1.3)] font-medium',
              b.on ? 'bg-accent text-on-accent' : 'bg-current/10',
            )}
          >
            {b.icon}
            {b.label}
          </button>
        ))}
      </div>
      <Slider
        label="Volume"
        value={Math.round(s.volume * 100)}
        min={0}
        max={100}
        format={(v) => `${v}%`}
        onChange={(v) => setSettings({ volume: v / 100, sounds: v > 0 })}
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
      <div>
        <Switch label="Do not disturb" checked={dnd} onChange={(v) => useUi.setState({ dnd: v })} />
        <Switch
          label="Reduce motion"
          checked={s.motion === 'reduced'}
          onChange={(v) => setSettings({ motion: v ? 'reduced' : 'full' })}
        />
      </div>
      <div className="flex gap-2">
        <Button className="flex-1" onClick={() => (close(), launch('themes'))}>
          Themes
        </Button>
        <Button className="flex-1" onClick={() => (close(), launch('settings'))}>
          All settings
        </Button>
      </div>
    </Panel>
  );
}

export function NoticeCenter() {
  const notices = useUi((s) => s.notices);
  const bar = useSettings((s) => s.bar);
  const mobile = useWm((s) => s.mobile);
  return (
    <Panel
      label="Notifications"
      className={cx(
        'end-2 flex max-h-[70dvh] w-[min(360px,calc(100vw-16px))] flex-col rounded-[calc(var(--win-radius)*1.2)] p-3 shadow-pop',
        mobile ? 'bottom-[calc(3.7rem+env(safe-area-inset-bottom))]' : bar === 'dock' ? 'top-9' : 'bottom-12',
      )}
    >
      <div className="mb-1 flex min-h-9 items-center justify-between px-1">
        <h2 className="font-semibold">Notifications</h2>
        {notices.length > 0 && <Button onClick={clearNotices}>Clear all</Button>}
      </div>
      <ul className="min-h-0 overflow-y-auto">
        {notices.map((n) => (
          <li key={n.id} className="flex items-start gap-3 rounded-ui p-2 text-sm hover:bg-current/7">
            <AppIcon id={n.appId ?? 'about'} size={30} />
            <button
              type="button"
              className="min-w-0 flex-1 text-start"
              onClick={() => n.appId && (close(), launch(n.appId))}
            >
              <span className="block font-medium">{n.title}</span>
              {n.body && <span className="block opacity-80">{n.body}</span>}
              <time className="text-xs opacity-70">
                {new Date(n.time).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })}
              </time>
            </button>
            <button
              type="button"
              aria-label="Dismiss"
              className="grid size-7 place-items-center rounded-ui hover:bg-current/10"
              onClick={() => removeNotice(n.id)}
            >
              <Trash2 size={14} />
            </button>
          </li>
        ))}
      </ul>
      {!notices.length && <Empty title="All quiet">Reminders and timers will show up here.</Empty>}
    </Panel>
  );
}

/** Every open window on every desktop; also the mobile app switcher. */
export function Overview() {
  const wins = useWm((s) => s.wins);
  const desk = useWm((s) => s.desk);
  const mobile = useWm((s) => s.mobile);
  return (
    <Panel
      label="Open windows"
      shade
      className={cx(
        'inset-3 flex flex-col overflow-y-auto rounded-[calc(var(--win-radius)*1.4)] p-4',
        mobile && 'bottom-[calc(3.8rem+env(safe-area-inset-bottom))]',
      )}
    >
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-lg font-semibold">Open windows</h2>
        <button
          type="button"
          aria-label="Close"
          className="grid size-9 place-items-center rounded-ui hover:bg-current/10"
          onClick={close}
        >
          <X size={18} />
        </button>
      </div>
      {(mobile ? [0] : Array.from({ length: DESKS }, (_, i) => i)).map((d) => {
        const list = wins.filter((w) => mobile || w.desk === d).sort((a, b) => b.z - a.z);
        return (
          <section key={d} className="mb-4">
            {!mobile && (
              <button
                type="button"
                className={cx(
                  'mb-2 rounded-ui px-2 py-1 text-sm font-semibold hover:bg-current/10',
                  desk === d && 'underline underline-offset-4',
                )}
                onClick={() => (goToDesk(d), close())}
              >
                Desktop {d + 1}
              </button>
            )}
            <div className="grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-3">
              {list.map((w) => (
                <div key={w.id} className="relative">
                  <button
                    type="button"
                    className="grid h-28 w-full place-content-center justify-items-center gap-2 rounded-[calc(var(--radius)*1.5)] bg-current/8 p-3 text-sm hover:bg-current/15"
                    onClick={() => (close(), focusWindow(w.id))}
                  >
                    <AppIcon id={w.appId} size={42} />
                    <span className="line-clamp-2 text-center leading-tight">{w.title}</span>
                  </button>
                  <button
                    type="button"
                    aria-label={`Close ${w.title}`}
                    className="absolute top-1 end-1 grid size-8 place-items-center rounded-ui hover:bg-current/15"
                    onClick={() => void closeWindow(w.id)}
                  >
                    <X size={15} />
                  </button>
                </div>
              ))}
              {!list.length && (
                <p className="px-2 text-sm opacity-75">{mobile ? 'No apps are open.' : 'No windows here.'}</p>
              )}
            </div>
          </section>
        );
      })}
    </Panel>
  );
}

export function PanelLayer() {
  const panel = useUi((s) => s.panel);
  if (panel === 'launcher') return <Launcher />;
  if (panel === 'search') return <SearchPanel />;
  if (panel === 'quick') return <QuickSettings />;
  if (panel === 'notices') return <NoticeCenter />;
  if (panel === 'overview') return <Overview />;
  return null;
}
