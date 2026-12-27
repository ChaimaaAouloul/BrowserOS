import { useEffect, useRef, useState } from 'react';
import { unlock } from '@/os/achievements';
import { importTree, readDrop } from '@/os/fs';
import { appById, openFile } from '@/os/registry';
import { useSettings, type Settings } from '@/os/settings';
import { closeMenu, openPanel, toast, toastError, togglePanel, useUi } from '@/os/ui-state';
import { cx } from '@/os/util';
import { nowHour, renderWallpaper, WALLPAPERS } from '@/os/wallpapers';
import {
  activeWindow,
  closeWindow,
  cycle,
  DESKS,
  goToDesk,
  hasGuards,
  minimize,
  saveSession,
  setArea,
  showDesktop,
  snapWindow,
  toggleMax,
  useWm,
} from '@/os/wm';
import { Ringing } from './Ringing';
import { useLongPress } from './long-press';
import { useServices } from './services';
import { Dock, MobileBar, Taskbar, TopBar } from './Bar';
import { DesktopIcons } from './DesktopIcons';
import { MobileHome } from './Mobile';
import { DialogLayer, MenuLayer, ToastLayer } from './Overlays';
import { PanelLayer } from './Panels';
import { useSnapPreview } from './store';
import { Welcome } from './Welcome';
import { WidgetLayer } from './Widgets';
import { WindowFrame } from './WindowFrame';

function Wallpaper() {
  const wp = useSettings((s) => s.wallpaper);
  const [layers, setLayers] = useState<string[]>([]);
  const [tick, setTick] = useState(0);
  const key = JSON.stringify(wp);
  const live = wp.kind === 'builtin' && WALLPAPERS.find((w) => w.id === wp.id)?.live;
  useEffect(() => {
    let t: ReturnType<typeof setTimeout>;
    const f = () => {
      clearTimeout(t);
      t = setTimeout(() => setTick((x) => x + 1), 350);
    };
    addEventListener('resize', f);
    const h = live ? setInterval(f, 5 * 60_000) : undefined;
    return () => {
      removeEventListener('resize', f);
      clearTimeout(t);
      clearInterval(h);
    };
  }, [live]);
  useEffect(() => {
    let on = true;
    const d = Math.min(2, devicePixelRatio || 1);
    renderWallpaper(
      JSON.parse(key),
      Math.min(3840, innerWidth * d),
      Math.min(2400, innerHeight * d),
      nowHour(),
    ).then(
      (b) => {
        const u = URL.createObjectURL(b);
        if (on) setLayers((l) => [...l.slice(-1), u]);
        else URL.revokeObjectURL(u);
      },
      () => on && useSettings.setState({ wallpaper: { kind: 'builtin', id: 'ridgeline' } }),
    );
    return () => {
      on = false;
    };
  }, [key, tick]);
  const prev = useRef<string[]>([]);
  useEffect(() => {
    for (const u of prev.current) if (!layers.includes(u)) URL.revokeObjectURL(u);
    prev.current = layers;
  }, [layers]);
  return (
    <div className="absolute inset-0 bg-[#17323a]" aria-hidden>
      {layers.map((u) => (
        <div
          key={u}
          className="absolute inset-0 animate-[fade_.6s_ease-out] bg-cover bg-center"
          style={{ backgroundImage: `url(${u})` }}
        />
      ))}
    </div>
  );
}

function useArea(s: Settings) {
  useEffect(() => {
    const f = () => {
      const mobile = innerWidth < 720 || (innerHeight < 480 && matchMedia('(pointer: coarse)').matches);
      const [w, h] = [innerWidth, innerHeight];
      if (mobile) {
        const nav =
          document.querySelector('nav[aria-label=Navigation]')?.getBoundingClientRect().height ?? 52;
        return setArea({ x: 0, y: 0, w, h: h - nav }, true);
      }
      if (s.bar === 'taskbar') return setArea({ x: 0, y: 0, w, h: h - 44 }, false);
      const dock = s.barAutoHide ? 0 : s.barSize + 26;
      setArea(
        {
          x: s.barSide === 'left' ? dock : 0,
          y: 30,
          w: w - (s.barSide === 'bottom' ? 0 : dock),
          h: h - 30 - (s.barSide === 'bottom' ? dock : 0),
        },
        false,
      );
    };
    f();
    addEventListener('resize', f);
    return () => removeEventListener('resize', f);
  }, [s.bar, s.barAutoHide, s.barSide, s.barSize]);
}

const CODE = 'ArrowUp ArrowUp ArrowDown ArrowDown ArrowLeft ArrowRight ArrowLeft ArrowRight b a'.split(' ');
function useGlobalKeys(party: () => void) {
  useEffect(() => {
    let at = 0;
    const f = (e: KeyboardEvent) => {
      at = e.key === CODE[at] ? at + 1 : e.key === CODE[0] ? 1 : 0;
      if (at === CODE.length) {
        at = 0;
        party();
      }
      const mod = e.ctrlKey || e.metaKey;
      if (mod && !e.altKey && !e.shiftKey && (e.key.toLowerCase() === 'k' || e.code === 'Space')) {
        e.preventDefault();
        return togglePanel('search');
      }
      if (e.key === 'Escape' && useUi.getState().panel) return openPanel(null);
      if (!e.altKey || mod || e.getModifierState('AltGraph') || useUi.getState().dialogs.length) return;
      const editing = (e.target as HTMLElement).closest?.('input, textarea, [contenteditable=true]');
      const w = activeWindow();
      const act: Record<string, () => void> = {
        Space: () => togglePanel('launcher'),
        Backquote: () => cycle(e.shiftKey ? -1 : 1),
        KeyW: () => w && void closeWindow(w.id),
        KeyM: () => w && minimize(w.id),
        KeyD: showDesktop,
        KeyO: () => togglePanel('overview'),
        Enter: () => w && toggleMax(w.id),
        ...(!editing &&
          w && {
            ArrowLeft: () => snapWindow(w.id, 'left'),
            ArrowRight: () => snapWindow(w.id, 'right'),
            ArrowUp: () => snapWindow(w.id, 'max'),
            ArrowDown: () => (w.max || w.snap ? toggleMax(w.id) : minimize(w.id)),
          }),
        ...Object.fromEntries(Array.from({ length: DESKS }, (_, i) => [`Digit${i + 1}`, () => goToDesk(i)])),
      };
      const run = act[e.code];
      if (run) {
        e.preventDefault();
        run();
      }
    };
    addEventListener('keydown', f);
    document.documentElement.dataset.ready = 'true';
    return () => removeEventListener('keydown', f);
  }, [party]);
}

/** Easter egg: pixel confetti. */
function Confetti({ done }: { done: () => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current!;
    const g = c.getContext('2d')!;
    c.width = innerWidth;
    c.height = innerHeight;
    const bits = Array.from({ length: 220 }, () => ({
      x: Math.random() * c.width,
      y: -Math.random() * c.height,
      v: 140 + Math.random() * 220,
      s: 6 + Math.random() * 8,
      a: Math.random() * 7,
      f: ['#e8613c', '#f2b33d', '#4c9a6a', '#4f9fc4', '#fbf6ea'][Math.floor(Math.random() * 5)],
    }));
    const t0 = performance.now();
    let last = t0;
    let h = requestAnimationFrame(function step(t) {
      const dt = (t - last) / 1000;
      last = t;
      g.clearRect(0, 0, c.width, c.height);
      for (const b of bits) {
        b.y += b.v * dt;
        g.fillStyle = b.f;
        g.fillRect(
          Math.round((b.x + Math.sin(t / 400 + b.a) * 20) / 4) * 4,
          Math.round(b.y / 4) * 4,
          b.s,
          b.s,
        );
      }
      if (t - t0 < 5000) h = requestAnimationFrame(step);
      else done();
    });
    return () => cancelAnimationFrame(h);
  }, [done]);
  return <canvas ref={ref} aria-hidden className="pointer-events-none fixed inset-0 z-[9990]" />;
}

export function Desktop() {
  const s = useSettings();
  const mobile = useWm((w) => w.mobile);
  const wins = useWm((w) => w.wins);
  const preview = useSnapPreview((p) => p.rect);
  const [party, setParty] = useState(false);
  const [drop, setDrop] = useState(false);
  const [startParty] = useState(() => () => {
    setParty(true);
    unlock('konami');
  });
  const [endParty] = useState(() => () => setParty(false));
  useArea(s);
  useGlobalKeys(startParty);
  useServices();
  useLongPress();
  useEffect(() => {
    if (wins.filter((w) => !w.min).length >= 6) unlock('multitask');
  }, [wins]);
  useEffect(() => {
    let t: ReturnType<typeof setTimeout>;
    const un = useWm.subscribe(() => {
      clearTimeout(t);
      t = setTimeout(saveSession, 300);
    });
    const leave = (e: BeforeUnloadEvent) => {
      saveSession();
      if (hasGuards() && useWm.getState().wins.some((w) => w.title.endsWith('•'))) e.preventDefault();
    };
    addEventListener('beforeunload', leave);
    addEventListener('pagehide', saveSession);
    return () => {
      un();
      removeEventListener('beforeunload', leave);
      removeEventListener('pagehide', saveSession);
    };
  }, []);

  const hasFiles = (e: React.DragEvent) => e.dataTransfer.types.includes('Files');
  return (
    <main
      className={cx('fixed inset-0 overflow-hidden')}
      onContextMenu={(e) => {
        // Keep the browser's own menu where it is useful: text fields and links.
        if (!(e.target as HTMLElement).closest('input, textarea, [contenteditable=true], a, .prose-os'))
          e.preventDefault();
      }}
      onDragOver={(e) => {
        if (!hasFiles(e)) return;
        e.preventDefault();
        setDrop(true);
      }}
      onDragLeave={(e) => e.relatedTarget === null && setDrop(false)}
      onDrop={async (e) => {
        if (!hasFiles(e)) return;
        e.preventDefault();
        setDrop(false);
        try {
          const made = await importTree(await readDrop(e.dataTransfer), 'desktop');
          if (made.length === 1)
            toast(`${made[0].name} is on your desktop`, {
              action: { label: 'Open', run: () => openFile(made[0].id) },
            });
          else if (made.length) toast(`${made.length} files added to your desktop`);
        } catch (err) {
          toastError(err);
        }
      }}
      onDropCapture={() => setDrop(false)}
      onPointerDown={closeMenu}
    >
      <Wallpaper />
      {mobile ? (
        <MobileHome />
      ) : (
        <>
          <DesktopIcons />
          <WidgetLayer />
        </>
      )}
      {preview && (
        <div
          aria-hidden
          className="pointer-events-none fixed z-[7000] rounded-[var(--win-radius)] border-2 border-accent bg-accent/25 transition-all duration-100"
          style={{ left: preview.x + 6, top: preview.y + 6, width: preview.w - 12, height: preview.h - 12 }}
        />
      )}
      <div
        className="absolute inset-0 isolate pointer-events-none [&>*]:pointer-events-auto"
        style={{ zIndex: wins.some((w) => w.full && !w.min) ? 9000 : 10 }}
      >
        {wins
          .filter((w) => appById(w.appId))
          .map((w) => (
            <WindowFrame key={w.id} win={w} />
          ))}
      </div>
      {mobile ? (
        <MobileBar />
      ) : s.bar === 'dock' ? (
        <>
          <TopBar />
          <Dock />
        </>
      ) : (
        <Taskbar />
      )}
      <PanelLayer />
      {!s.onboarded && <Welcome />}
      {drop && (
        <div className="pointer-events-none fixed inset-3 z-[9600] grid place-items-center rounded-2xl border-3 border-dashed border-white bg-black/40 text-xl font-semibold text-white">
          Drop files to keep them in BrowserOS
        </div>
      )}
      <Ringing />
      <DialogLayer />
      <ToastLayer />
      <MenuLayer />
      {party && <Confetti done={endParty} />}
    </main>
  );
}
