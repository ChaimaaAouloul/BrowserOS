import { ArrowLeft, Maximize2, Minimize2, Minus, Square, X, Copy as Restore } from 'lucide-react';
import { Component, lazy, Suspense, useEffect, useRef, type ComponentType, type ReactNode } from 'react';
import { appById } from '@/os/registry';
import { WindowContext } from '@/os/sdk';
import { useSettings } from '@/os/settings';
import { play } from '@/os/sound';
import type { AppManifest } from '@/os/types';
import { openMenu } from '@/os/ui-state';
import { clamp, cx } from '@/os/util';
import {
  activeWindow,
  closeWindow,
  DESKS,
  focusWindow,
  minimize,
  rectOf,
  sendToDesk,
  setRect,
  snapRect,
  snapWindow,
  toggleFull,
  toggleMax,
  useWm,
  zoneAt,
  type Win,
} from '@/os/wm';
import { AppIcon, Button, Empty, Loading } from '@/ui';
import { useSnapPreview } from './store';

const cache = new Map<string, ComponentType>();
function appComponent(app: AppManifest): ComponentType {
  if (!cache.has(app.id)) cache.set(app.id, lazy(app.load));
  return cache.get(app.id)!;
}

class Boundary extends Component<
  { name: string; appId: string; children: ReactNode },
  { error: Error | null }
> {
  state = { error: null as Error | null };
  static getDerivedStateFromError = (error: Error) => ({ error });
  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    // The code of this app did not arrive: no connection, or a newer version took its place.
    const missing = /dynamically imported|Importing a module|Failed to fetch|module script/i.test(
      error.message,
    );
    const old = missing && navigator.onLine;
    const offline = missing && !old;
    return (
      <Empty
        title={
          offline
            ? `${this.props.name} is not available offline yet`
            : old
              ? `${this.props.name} could not be loaded`
              : `${this.props.name} ran into a problem`
        }
      >
        <p>
          {offline
            ? 'Connect to the internet once so it can be stored on this device.'
            : old
              ? 'BrowserOS may have been updated since you opened it. Load it again to get the new version.'
              : 'Your saved files are safe. The rest of BrowserOS keeps running.'}
        </p>
        <Button
          tone="primary"
          onClick={() => {
            if (old) return location.reload();
            cache.delete(this.props.appId);
            this.setState({ error: null });
          }}
        >
          {old ? 'Load again' : 'Try again'}
        </Button>
        {!offline && <code className="text-xs break-all">{error.message}</code>}
      </Empty>
    );
  }
}

const EDGES = ['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw'] as const;
const EDGE_CLASS: Record<(typeof EDGES)[number], string> = {
  n: 'inset-x-3 top-0 h-1.5 cursor-ns-resize',
  s: 'inset-x-3 bottom-0 h-1.5 cursor-ns-resize',
  e: 'inset-y-3 right-0 w-1.5 cursor-ew-resize',
  w: 'inset-y-3 left-0 w-1.5 cursor-ew-resize',
  ne: 'top-0 right-0 size-3.5 cursor-nesw-resize',
  sw: 'bottom-0 left-0 size-3.5 cursor-nesw-resize',
  nw: 'top-0 left-0 size-3.5 cursor-nwse-resize',
  se: 'right-0 bottom-0 size-4 cursor-nwse-resize',
};

export function windowMenu(win: Win, x: number, y: number) {
  openMenu(x, y, [
    { label: win.max || win.snap ? 'Restore' : 'Maximize', onClick: () => toggleMax(win.id) },
    { label: 'Minimize', onClick: () => minimize(win.id) },
    { label: 'Full screen', onClick: () => toggleFull(win.id, true) },
    '-',
    { label: 'Left half', onClick: () => snapWindow(win.id, 'left') },
    { label: 'Right half', onClick: () => snapWindow(win.id, 'right') },
    {
      label: 'Move to desktop',
      sub: Array.from({ length: DESKS }, (_, i) => ({
        label: `Desktop ${i + 1}`,
        checked: win.desk === i,
        onClick: () => sendToDesk(win.id, i),
      })),
    },
    '-',
    { label: 'Close', onClick: () => void closeWindow(win.id) },
  ]);
}

export function WindowFrame({ win }: { win: Win }) {
  const app = appById(win.appId)!;
  const App = appComponent(app);
  const ref = useRef<HTMLDivElement>(null);
  const area = useWm((s) => s.area);
  const mobile = useWm((s) => s.mobile);
  const desk = useWm((s) => s.desk);
  const active = useWm((s) => activeWindow(s)?.id === win.id);
  const buttons = useSettings((s) => s.winButtons);
  const away = win.desk !== desk;
  const flush = win.full || mobile || win.max || !!win.snap;
  const r = win.full ? { x: 0, y: 0, w: innerWidth, h: innerHeight } : mobile ? area : rectOf(win, area);

  useEffect(() => {
    if (active && !ref.current?.contains(document.activeElement)) ref.current?.focus({ preventScroll: true });
  }, [active]);

  useEffect(() => {
    if (!win.full) return;
    const exit = () => !document.fullscreenElement && toggleFull(win.id, false);
    void document.documentElement.requestFullscreen?.().catch(() => {});
    document.addEventListener('fullscreenchange', exit);
    return () => {
      document.removeEventListener('fullscreenchange', exit);
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
    };
  }, [win.full, win.id]);

  /** Moves the element directly while dragging and stores the result once, on release. */
  const track = (e: React.PointerEvent, move: (e: PointerEvent) => void, done: () => void) => {
    const target = e.currentTarget as HTMLElement;
    target.setPointerCapture(e.pointerId);
    // Safari would start selecting text under the window, then drag that text instead of the window.
    getSelection()?.removeAllRanges();
    const still = (ev: Event) => ev.preventDefault();
    document.addEventListener('selectstart', still);
    document.addEventListener('dragstart', still);
    const up = () => {
      target.removeEventListener('pointermove', move);
      target.removeEventListener('pointerup', up);
      target.removeEventListener('pointercancel', up);
      document.removeEventListener('selectstart', still);
      document.removeEventListener('dragstart', still);
      done();
    };
    target.addEventListener('pointermove', move);
    target.addEventListener('pointerup', up);
    target.addEventListener('pointercancel', up);
  };

  const startDrag = (e: React.PointerEvent) => {
    if (e.button !== 0 || mobile || win.full || (e.target as HTMLElement).closest('button')) return;
    const el = ref.current!;
    const sx = e.clientX;
    const sy = e.clientY;
    let base = { x: r.x, y: r.y, w: r.w, h: r.h };
    let moved = false;
    let zone: ReturnType<typeof zoneAt> = null;
    track(
      e,
      (ev) => {
        if (!moved) {
          if (Math.hypot(ev.clientX - sx, ev.clientY - sy) < 4) return;
          moved = true;
          if (win.max || win.snap) {
            // Pull a snapped window loose, keeping the pointer over the same part of the title bar.
            const ratio = (sx - r.x) / r.w;
            base = { x: sx - win.w * ratio, y: r.y, w: win.w, h: win.h };
            el.style.width = `${win.w}px`;
            el.style.height = `${win.h}px`;
          }
        }
        const x = base.x + ev.clientX - sx;
        const y = clamp(base.y + ev.clientY - sy, area.y, area.y + area.h - 30);
        el.style.left = `${x}px`;
        el.style.top = `${y}px`;
        zone = zoneAt(ev.clientX, ev.clientY, innerWidth, innerHeight);
        useSnapPreview.setState({ rect: zone ? (zone === 'max' ? area : snapRect(zone, area)) : null });
      },
      () => {
        useSnapPreview.setState({ rect: null });
        if (!moved) return;
        const x = parseFloat(el.style.left);
        const y = parseFloat(el.style.top);
        setRect(win.id, {
          x: Math.round(clamp(x, area.x - base.w + 120, area.x + area.w - 120)),
          y: Math.round(y),
          w: base.w,
          h: base.h,
        });
        if (zone) snapWindow(win.id, zone);
      },
    );
  };

  const startResize = (edge: (typeof EDGES)[number]) => (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    focusWindow(win.id);
    const el = ref.current!;
    const [mw, mh] = app.min;
    const sx = e.clientX;
    const sy = e.clientY;
    const o = { x: r.x, y: r.y, w: r.w, h: r.h };
    let n = o;
    track(
      e,
      (ev) => {
        const dx = ev.clientX - sx;
        const dy = ev.clientY - sy;
        n = { ...o };
        if (edge.includes('e')) n.w = Math.max(mw, o.w + dx);
        if (edge.includes('s')) n.h = Math.max(mh, o.h + dy);
        if (edge.includes('w')) {
          n.w = Math.max(mw, o.w - dx);
          n.x = o.x + o.w - n.w;
        }
        if (edge.includes('n')) {
          n.y = Math.max(area.y, Math.min(o.y + o.h - mh, o.y + dy));
          n.h = o.y + o.h - n.y;
        }
        Object.assign(el.style, { left: `${n.x}px`, top: `${n.y}px`, width: `${n.w}px`, height: `${n.h}px` });
      },
      () => n !== o && setRect(win.id, n),
    );
  };

  const close = () => {
    play('close');
    void closeWindow(win.id);
  };
  const controls = (
    <div className={cx('flex items-center', buttons === 'left' && 'flex-row-reverse')}>
      {!mobile && (
        <>
          <button
            type="button"
            className="win-btn"
            aria-label="Minimize"
            title="Minimize"
            onClick={() => minimize(win.id)}
          >
            <Minus size={15} />
          </button>
          <button
            type="button"
            className="win-btn"
            aria-label={win.max || win.snap ? 'Restore' : 'Maximize'}
            title={win.max || win.snap ? 'Restore' : 'Maximize'}
            onClick={() => toggleMax(win.id)}
          >
            {win.max || win.snap ? <Restore size={12} /> : <Square size={11.5} />}
          </button>
        </>
      )}
      <button type="button" className="win-btn close" aria-label="Close" title="Close" onClick={close}>
        <X size={16} />
      </button>
    </div>
  );

  return (
    <div
      ref={ref}
      role="region"
      aria-label={`${win.title} window`}
      data-app={win.appId}
      data-active={active}
      data-flush={flush}
      tabIndex={-1}
      inert={win.min || away || (mobile && !active)}
      className={cx('win anim-open', win.min && 'win-min')}
      style={{
        left: r.x,
        top: r.y,
        width: r.w,
        height: r.h,
        zIndex: win.full ? 9000 : win.z,
        display: away || (mobile && !active && !win.min) ? 'none' : undefined,
      }}
      onPointerDownCapture={() => focusWindow(win.id)}
    >
      <header
        className="win-title"
        onPointerDown={startDrag}
        onDoubleClick={(e) => !mobile && !(e.target as HTMLElement).closest('button') && toggleMax(win.id)}
        onContextMenu={(e) => {
          e.preventDefault();
          windowMenu(win, e.clientX, e.clientY);
        }}
      >
        {mobile ? (
          <button
            type="button"
            className="win-btn -ms-2"
            aria-label="Back to home"
            onClick={() => minimize(win.id)}
          >
            <ArrowLeft size={20} />
          </button>
        ) : (
          buttons === 'left' && !win.full && controls
        )}
        <AppIcon id={win.appId} size={18} />
        <span className="min-w-0 flex-1 truncate">{win.title}</span>
        {win.full ? (
          <button
            type="button"
            className="win-btn"
            aria-label="Leave full screen"
            onClick={() => toggleFull(win.id, false)}
          >
            <Minimize2 size={15} />
          </button>
        ) : (
          <>
            <button
              type="button"
              className="win-btn"
              aria-label="Full screen"
              title="Full screen"
              onClick={() => toggleFull(win.id, true)}
            >
              <Maximize2 size={12.5} />
            </button>
            {(buttons === 'right' || mobile) && controls}
          </>
        )}
      </header>
      <div className="win-body">
        <WindowContext value={win.id}>
          <Boundary name={app.name} appId={app.id}>
            <Suspense fallback={<Loading what={`Opening ${app.name}`} />}>
              <App />
            </Suspense>
          </Boundary>
        </WindowContext>
      </div>
      {!flush &&
        EDGES.map((e) => (
          <div
            key={e}
            className={cx('absolute z-40 touch-none', EDGE_CLASS[e])}
            onPointerDown={startResize(e)}
          />
        ))}
    </div>
  );
}
