// i18n: list
import { Bell, BellOff, LayoutGrid, Search, SlidersHorizontal } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { appById, launch } from '@/os/registry';
import { useNow } from '@/os/sdk';
import { setSettings, useSettings } from '@/os/settings';
import { openMenu, togglePanel, useUi } from '@/os/ui-state';
import { cx } from '@/os/util';
import {
  activeWindow,
  closeAll,
  DESKS,
  focusWindow,
  goToDesk,
  minimize,
  showDesktop,
  toggleFromBar,
  useWm,
} from '@/os/wm';
import { AppIcon } from '@/ui';
import { windowMenu } from './WindowFrame';

export function Logo({ size = 18 }: { size?: number }) {
  return (
    <svg viewBox="0 0 64 64" width={size} height={size} aria-hidden fill="currentColor">
      <path d="M12 8h40a6 6 0 0 1 6 6v6H6v-6a6 6 0 0 1 6-6z" />
      <path d="M6 25h52v1L42.500 42 32 31.500 14 50.500 6 43z" opacity=".55" />
      <path d="M6 48.500L14 56H12a6 6 0 0 1-6-6zM58 32v18a6 6 0 0 1-6 6H19.500L32 42.700l10.500 10.500 4-4L42.500 48z" />
    </svg>
  );
}

function appMenu(id: string, x: number, y: number) {
  const app = appById(id)!;
  const s = useSettings.getState();
  const wins = useWm.getState().wins.filter((w) => w.appId === id);
  const pinned = s.pinned.includes(id);
  const onDesk = s.desktopApps.includes(id);
  openMenu(x, y, [
    ...wins.map((w) => ({ label: w.title.slice(0, 40), onClick: () => focusWindow(w.id) })),
    ...(wins.length ? ['-' as const] : []),
    {
      label: app.single && wins.length ? 'Show' : wins.length ? 'New window' : 'Open',
      onClick: () => void launch(id),
    },
    {
      label: pinned ? 'Unpin from bar' : 'Pin to bar',
      onClick: () => setSettings({ pinned: pinned ? s.pinned.filter((p) => p !== id) : [...s.pinned, id] }),
    },
    {
      label: onDesk ? 'Remove from desktop' : 'Add to desktop',
      onClick: () =>
        setSettings({ desktopApps: onDesk ? s.desktopApps.filter((p) => p !== id) : [...s.desktopApps, id] }),
    },
    ...(wins.length
      ? [
          '-' as const,
          { label: wins.length > 1 ? 'Close all windows' : 'Close', onClick: () => void closeAll(id) },
        ]
      : []),
  ]);
}
export { appMenu };

function useBarApps() {
  const pinned = useSettings((s) => s.pinned);
  const wins = useWm((s) => s.wins);
  return useMemo(() => {
    const known = pinned.filter((id) => appById(id));
    const running = [...new Set(wins.map((w) => w.appId))];
    return { pinned: known, extra: running.filter((id) => !known.includes(id)), running: new Set(running) };
  }, [pinned, wins]);
}

function Clock({ withDate = true }: { withDate?: boolean }) {
  const now = useNow(1000);
  const hour12 = useSettings((s) => s.hour12);
  return (
    <button
      type="button"
      className="rounded-ui px-2 py-0.5 text-[0.8125rem] font-medium tabular-nums hover:bg-current/10"
      aria-label={`Clock, ${now.toLocaleString()}. Open calendar`}
      onClick={() => launch('calendar')}
    >
      {withDate && (
        <span className="mr-2 max-sm:hidden">
          {now.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })}
        </span>
      )}
      {now.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', hour12 })}
    </button>
  );
}
function Tray() {
  const dnd = useUi((s) => s.dnd);
  const count = useUi((s) => s.notices.length);
  const cls = 'relative grid size-7 place-items-center rounded-ui hover:bg-current/10';
  return (
    <>
      <button
        type="button"
        className={cls}
        aria-label="Quick settings"
        title="Quick settings"
        onClick={() => togglePanel('quick')}
      >
        <SlidersHorizontal size={15} />
      </button>
      <button
        type="button"
        className={cls}
        aria-label={`Notifications${count ? `, ${count}` : ''}`}
        title="Notifications"
        onClick={() => togglePanel('notices')}
      >
        {dnd ? <BellOff size={15} /> : <Bell size={15} />}
        {count > 0 && !dnd && <span className="absolute top-1 right-1 size-2 rounded-full bg-[#e8613c]" />}
      </button>
    </>
  );
}
function Desks() {
  const desk = useWm((s) => s.desk);
  const wins = useWm((s) => s.wins);
  return (
    <div role="group" aria-label="Virtual desktops" className="flex items-center max-md:hidden">
      {Array.from({ length: DESKS }, (_, i) => (
        <button
          type="button"
          key={i}
          aria-label={`Desktop ${i + 1}`}
          aria-pressed={desk === i}
          title={`Desktop ${i + 1}`}
          className="group grid h-7 w-4.5 place-items-center"
          onClick={() => goToDesk(i)}
        >
          <span
            className={cx(
              'h-2 rounded-full bg-current transition-[width]',
              desk === i
                ? 'w-3.5'
                : wins.some((w) => w.desk === i)
                  ? 'w-2 opacity-65'
                  : 'w-2 opacity-30 group-hover:opacity-60',
            )}
          />
        </button>
      ))}
    </div>
  );
}

export function TopBar() {
  const win = useWm((s) => activeWindow(s));
  return (
    <header className="bar panel fixed inset-x-0 top-0 z-[8000] flex h-[30px] items-center gap-1 border-x-0 border-t-0 px-1.5 text-[0.8125rem]">
      <button
        type="button"
        className="flex h-7 items-center gap-2 rounded-ui px-2 font-semibold hover:bg-current/10"
        onClick={() => togglePanel('launcher')}
        aria-label="Open the app launcher"
      >
        <Logo size={15} /> BrowserOS
      </button>
      {win && (
        <button
          type="button"
          className="min-w-0 truncate rounded-ui px-2 py-0.5 hover:bg-current/10"
          onClick={(e) => windowMenu(win, e.currentTarget.getBoundingClientRect().left, 32)}
        >
          {win.title}
        </button>
      )}
      <span className="flex-1" />
      <Desks />
      <button
        type="button"
        className="grid size-7 place-items-center rounded-ui hover:bg-current/10"
        aria-label="Search"
        title="Search (Ctrl K)"
        onClick={() => togglePanel('search')}
      >
        <Search size={15} />
      </button>
      <Tray />
      <Clock />
    </header>
  );
}

export function Dock() {
  const s = useSettings();
  const { pinned, extra, running } = useBarApps();
  const activeApp = useWm((w) => activeWindow(w)?.appId);
  const [hover, setHover] = useState<number | null>(null);
  const [drag, setDrag] = useState<string | null>(null);
  const [peek, setPeek] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const side = s.barSide;
  const vertical = side !== 'bottom';
  const all = [...pinned, ...extra];
  const calm = s.motion === 'reduced' || !s.magnify;
  const fit = Math.min(s.barSize, (vertical ? innerHeight - 90 : innerWidth - 40) / (all.length + 1.4) - 9);
  const hidden = s.barAutoHide && !peek;

  const reorder = (over: string) => {
    if (!drag || drag === over || !pinned.includes(over)) return;
    const list = s.pinned.filter((p) => p !== drag);
    list.splice(list.indexOf(over) + (s.pinned.indexOf(drag) < s.pinned.indexOf(over) ? 1 : 0), 0, drag);
    setSettings({ pinned: list });
  };
  return (
    <>
      {s.barAutoHide && (
        <div
          className={cx(
            'fixed z-[7990]',
            side === 'bottom'
              ? 'inset-x-0 bottom-0 h-1.5'
              : side === 'left'
                ? 'inset-y-0 left-0 w-1.5'
                : 'inset-y-0 right-0 w-1.5',
          )}
          onPointerEnter={() => setPeek(true)}
        />
      )}
      <nav
        ref={ref}
        aria-label="Dock"
        onPointerLeave={() => {
          setHover(null);
          setPeek(false);
        }}
        onFocus={() => setPeek(true)}
        onBlur={() => setPeek(false)}
        className={cx(
          'bar panel fixed z-[8000] flex items-end gap-1.5 rounded-[calc(var(--win-radius)+6px)] p-1.5 transition-transform duration-200',
          vertical && 'top-[calc(50%+15px)] -translate-y-1/2 flex-col items-center',
          side === 'bottom' && 'bottom-2 left-1/2 -translate-x-1/2',
          side === 'left' && 'left-2 items-start',
          side === 'right' && 'right-2 items-end',
          hidden &&
            (side === 'bottom'
              ? 'translate-y-[130%]'
              : side === 'left'
                ? '-translate-x-[130%]'
                : 'translate-x-[130%]'),
        )}
      >
        <button
          type="button"
          aria-label="All apps"
          title="All apps"
          className="mb-[7px] grid place-items-center rounded-[calc(var(--radius)*1.3)] hover:bg-current/10"
          style={{ width: fit, height: fit }}
          onClick={() => togglePanel('launcher')}
        >
          <LayoutGrid size={fit * 0.5} />
        </button>
        {all.map((id, i) => {
          const app = appById(id)!;
          const d = hover === null ? 9 : Math.abs(hover - i);
          const grow = calm || d > 2 ? 0 : [0.34, 0.16, 0.05][d];
          return (
            <span key={id} className="relative flex flex-col items-center">
              {i === pinned.length && (
                <span
                  className={cx(
                    'absolute bg-current opacity-20',
                    vertical ? '-top-1 h-px w-3/4' : 'top-1/8 -left-1 h-3/4 w-px',
                  )}
                />
              )}
              <button
                type="button"
                aria-label={app.name}
                draggable={i < pinned.length}
                onDragStart={(e) => {
                  setDrag(id);
                  e.dataTransfer.effectAllowed = 'move';
                }}
                onDragOver={(e) => {
                  if (!drag) return;
                  e.preventDefault();
                  reorder(id);
                }}
                onDragEnd={() => setDrag(null)}
                onPointerEnter={(e) => e.pointerType === 'mouse' && setHover(i)}
                onClick={() => toggleFromBar(id) === 'open' && launch(id)}
                onContextMenu={(e) => {
                  e.preventDefault();
                  appMenu(id, e.clientX, e.clientY);
                }}
                className={cx(
                  'group relative block transition-[width,height] duration-100',
                  drag === id && 'opacity-40',
                )}
                style={{
                  width: fit * (1 + grow),
                  height: fit * (1 + grow),
                  borderRadius: 'var(--icon-radius)',
                }}
              >
                <AppIcon id={id} size="100%" />
                <span
                  className={cx(
                    'pointer-events-none absolute z-10 hidden rounded-ui bg-fg px-2 py-1 text-xs font-medium whitespace-nowrap text-surface group-hover:block group-focus-visible:block',
                    side === 'bottom'
                      ? 'bottom-[calc(100%+9px)] left-1/2 -translate-x-1/2'
                      : side === 'left'
                        ? 'top-1/2 left-[calc(100%+9px)] -translate-y-1/2'
                        : 'top-1/2 right-[calc(100%+9px)] -translate-y-1/2',
                  )}
                >
                  {app.name}
                </span>
              </button>
              <span
                className={cx(
                  'mt-1 h-[3px] rounded-full bg-current transition-[width,opacity]',
                  !running.has(id) ? 'w-[3px] opacity-0' : activeApp === id ? 'w-3' : 'w-[3px] opacity-60',
                )}
              />
            </span>
          );
        })}
      </nav>
    </>
  );
}

export function Taskbar() {
  const { pinned, extra } = useBarApps();
  const wins = useWm((s) => s.wins);
  const desk = useWm((s) => s.desk);
  const active = useWm((s) => activeWindow(s)?.id);
  const panel = useUi((s) => s.panel);
  const chrome = document.documentElement.dataset.chrome;
  const here = wins.filter((w) => w.desk === desk);
  const idle = [...pinned, ...extra].filter((id) => !here.some((w) => w.appId === id));
  return (
    <nav
      aria-label="Taskbar"
      className="bar panel fixed inset-x-0 bottom-0 z-[8000] flex h-11 items-center gap-1.5 border-x-0 border-b-0 px-1.5 text-[0.8125rem]"
    >
      <button
        type="button"
        aria-expanded={panel === 'launcher'}
        className={cx(
          'flex h-8 items-center gap-2 rounded-ui px-2.5 font-bold',
          chrome === 'gloss'
            ? 'bg-[#3c8f2c] text-white shadow-[inset_0_1px_0_#8fd07c]'
            : chrome === 'bevel'
              ? 'btn'
              : 'bg-current/10 hover:bg-current/20',
        )}
        onClick={() => togglePanel('launcher')}
      >
        <Logo size={16} /> Start
      </button>
      <button
        type="button"
        className="grid size-8 place-items-center rounded-ui hover:bg-current/10"
        aria-label="Search"
        title="Search (Ctrl K)"
        onClick={() => togglePanel('search')}
      >
        <Search size={16} />
      </button>
      <span className="h-6 w-px bg-current opacity-20" />
      <div className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto [scrollbar-width:none]">
        {idle
          .filter((id) => pinned.includes(id))
          .map((id) => (
            <button
              type="button"
              key={id}
              aria-label={appById(id)!.name}
              title={appById(id)!.name}
              className="grid size-8 shrink-0 place-items-center rounded-ui hover:bg-current/10"
              onClick={() => launch(id)}
              onContextMenu={(e) => (e.preventDefault(), appMenu(id, e.clientX, e.clientY))}
            >
              <AppIcon id={id} size={21} />
            </button>
          ))}
        {here.map((w) => (
          <button
            type="button"
            key={w.id}
            aria-pressed={active === w.id}
            title={w.title}
            className={cx(
              'flex h-8 max-w-44 min-w-10 flex-initial items-center gap-1.5 rounded-ui px-2',
              chrome === 'bevel'
                ? 'btn justify-start px-1.5'
                : active === w.id
                  ? 'bg-current/22'
                  : 'bg-current/8 hover:bg-current/14',
            )}
            onClick={() => (active === w.id ? minimize(w.id) : focusWindow(w.id))}
            onContextMenu={(e) => (e.preventDefault(), windowMenu(w, e.clientX, e.clientY))}
          >
            <AppIcon id={w.appId} size={18} />
            <span className="truncate">{w.title}</span>
          </button>
        ))}
      </div>
      <Desks />
      <Tray />
      <Clock withDate={false} />
      <button
        type="button"
        aria-label="Show desktop"
        title="Show desktop"
        className="h-full w-2.5 border-l border-current/25 hover:bg-current/20"
        onClick={showDesktop}
      />
    </nav>
  );
}

export function MobileBar() {
  const open = useWm((s) => s.wins.length);
  const cls = 'grid h-full flex-1 place-items-center';
  return (
    <nav
      aria-label="Navigation"
      className="bar panel fixed inset-x-0 bottom-0 z-[8000] flex h-[calc(3.25rem+env(safe-area-inset-bottom))] items-stretch border-x-0 border-b-0 pb-[env(safe-area-inset-bottom)]"
    >
      <button type="button" className={cls} aria-label="Search" onClick={() => togglePanel('search')}>
        <Search size={21} />
      </button>
      <button
        type="button"
        className={cls}
        aria-label="Home"
        onClick={() => {
          useUi.setState({ panel: null });
          useWm.setState((s) => ({ wins: s.wins.map((w) => ({ ...w, min: true })) }));
        }}
      >
        <Logo size={23} />
      </button>
      <button
        type="button"
        className={cls}
        aria-label={`Open apps, ${open}`}
        onClick={() => togglePanel('overview')}
      >
        <span className="grid size-6 place-items-center rounded-[5px] border-2 border-current text-xs font-bold">
          {open}
        </span>
      </button>
      <button type="button" className={cls} aria-label="Quick settings" onClick={() => togglePanel('quick')}>
        <SlidersHorizontal size={21} />
      </button>
    </nav>
  );
}
