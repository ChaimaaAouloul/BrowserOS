// i18n: list
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { drawPage } from '@/lib/page';
import { clamp, prefersReducedMotion } from '@/os/util';
import { useNow } from '@/os/sdk';
import { Button } from '@/ui';
import { Mini } from '@/ui/page-editor';
import type { Deck } from './looks';

type Images = Map<string, HTMLImageElement>;
/** The presentation over the whole screen. */
export function Show({
  deck,
  start,
  images,
  onClose,
}: {
  deck: Deck;
  start: number;
  images: Images;
  onClose: (at: number) => void;
}) {
  const [at, setAt] = useState(start);
  const [black, setBlack] = useState(false);
  const [bar, setBar] = useState(true);
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [view, setView] = useState({ w: innerWidth, h: innerHeight });
  const last = useRef(start);
  const down = useRef<{ x: number; y: number } | null>(null);
  const close = useRef(() => {});
  close.current = () => onClose(Math.min(at, deck.slides.length - 1));
  // One step past the last slide is a black end, so that nobody sees the desktop by accident.
  const go = (d: number) => {
    if (black) return setBlack(false);
    if (at + d > deck.slides.length) return close.current();
    setAt(clamp(at + d, 0, deck.slides.length));
  };
  useEffect(() => {
    const el = box.current!;
    const before = document.activeElement as HTMLElement | null;
    el.focus();
    const size = () => setView({ w: innerWidth, h: innerHeight });
    let full = false;
    const change = () => {
      if (document.fullscreenElement === el) full = true;
      else if (full) close.current();
      size();
    };
    document.addEventListener('fullscreenchange', change);
    addEventListener('resize', size);
    // Phones without full screen still get the slides over the whole page.
    void el.requestFullscreen?.().catch(() => {});
    return () => {
      document.removeEventListener('fullscreenchange', change);
      removeEventListener('resize', size);
      if (document.fullscreenElement === el) void document.exitFullscreen().catch(() => {});
      before?.focus();
    };
  }, []);
  useEffect(() => {
    if (!bar) return;
    const h = setTimeout(() => setBar(false), 2600);
    return () => clearTimeout(h);
  }, [bar, at]);
  useEffect(() => {
    const c = canvas.current!;
    const g = c.getContext('2d')!;
    const dpr = Math.min(3, devicePixelRatio || 1);
    c.width = view.w * dpr;
    c.height = view.h * dpr;
    const k = Math.min(c.width / deck.w, c.height / deck.h);
    const [ox, oy] = [(c.width - deck.w * k) / 2, (c.height - deck.h * k) / 2];
    const picture = (n: number) => {
      const p = document.createElement('canvas');
      p.width = Math.max(1, deck.w * k);
      p.height = Math.max(1, deck.h * k);
      if (deck.slides[n]) drawPage(p.getContext('2d')!, deck.slides[n], k, images);
      return p;
    };
    const to = picture(at);
    const moved = last.current !== at && deck.move !== 'None' && !prefersReducedMotion();
    const from = moved ? picture(last.current) : null;
    const way = at > last.current ? 1 : -1;
    last.current = at;
    const paint = (t: number) => {
      g.fillStyle = '#000';
      g.fillRect(0, 0, c.width, c.height);
      const e = 1 - (1 - t) ** 3;
      g.save();
      g.beginPath();
      g.rect(ox, oy, to.width, to.height);
      g.clip();
      if (from && deck.move === 'Push') {
        g.drawImage(from, ox - way * e * to.width, oy);
        g.drawImage(to, ox + way * (1 - e) * to.width, oy);
      } else {
        if (from) g.drawImage(from, ox, oy);
        g.globalAlpha = from ? t : 1;
        g.drawImage(to, ox, oy);
      }
      g.restore();
    };
    if (!from) return paint(1);
    let h = 0;
    const began = performance.now();
    const step = (now: number) => {
      const t = clamp((now - began) / 380, 0, 1);
      paint(t);
      if (t < 1) h = requestAnimationFrame(step);
    };
    h = requestAnimationFrame(step);
    return () => cancelAnimationFrame(h);
  }, [at, view, deck, images]);
  const end = at === deck.slides.length;
  return createPortal(
    <div
      ref={box}
      role="dialog"
      aria-modal="true"
      aria-label="Presentation"
      tabIndex={-1}
      className={`fixed inset-0 z-[10500] touch-none bg-black outline-none select-none ${bar ? '' : 'cursor-none'}`}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (['ArrowRight', 'ArrowDown', 'PageDown', ' ', 'Enter'].includes(e.key)) go(1);
        else if (['ArrowLeft', 'ArrowUp', 'PageUp', 'Backspace'].includes(e.key)) go(-1);
        else if (e.key === 'Home') setAt(0);
        else if (e.key === 'End') setAt(deck.slides.length - 1);
        else if (e.key === 'b' || e.key === '.') setBlack(!black);
        else if (e.key === 'Escape') close.current();
        else return;
        e.preventDefault();
      }}
      onPointerMove={(e) => (Math.abs(e.movementX) + Math.abs(e.movementY) > 1 ? setBar(true) : undefined)}
      onPointerDown={(e) => (down.current = { x: e.clientX, y: e.clientY })}
      onPointerUp={(e) => {
        const d = down.current;
        down.current = null;
        if (!d || (e.target as HTMLElement).closest('button')) return;
        const dx = e.clientX - d.x;
        if (Math.abs(dx) > 40) go(dx < 0 ? 1 : -1);
        else go(e.pointerType !== 'mouse' && e.clientX < innerWidth / 3 ? -1 : 1);
      }}
    >
      <canvas ref={canvas} aria-hidden className="absolute inset-0 size-full" />
      <p className="sr-only" aria-live="polite">
        {end
          ? 'End of the presentation'
          : deck.slides[at].items
              .filter((i) => i.kind === 'text')
              .map((i) => i.text)
              .join('. ')}
      </p>
      {black && <div className="absolute inset-0 bg-black" />}
      {end && (
        <p className="absolute inset-0 grid place-items-center text-lg text-white/70">
          End of the presentation. One more click closes it.
        </p>
      )}
      <div
        dir="ltr"
        className={`absolute inset-x-0 bottom-4 mx-auto flex w-fit items-center gap-1 rounded-full bg-[#14191c] p-1 text-white transition-opacity ${bar ? '' : 'pointer-events-none opacity-0'}`}
      >
        <ShowButton label="Previous slide" onClick={() => go(-1)}>
          <ChevronLeft size={18} />
        </ShowButton>
        <span className="min-w-14 text-center text-sm tabular-nums">
          {Math.min(at + 1, deck.slides.length)} / {deck.slides.length}
        </span>
        <ShowButton label="Next slide" onClick={() => go(1)}>
          <ChevronRight size={18} />
        </ShowButton>
        <ShowButton label="End the presentation" onClick={() => close.current()}>
          <X size={18} />
        </ShowButton>
      </div>
    </div>,
    document.body,
  );
}
function ShowButton({
  label,
  onClick,
  children,
}: {
  label: string;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className="grid size-10 place-items-center rounded-full hover:bg-white/15"
      onClick={onClick}
    >
      {children}
    </button>
  );
}

/** Practise with the notes, the next slide and a clock. */
export function Rehearse({
  deck,
  start,
  images,
  onClose,
}: {
  deck: Deck;
  start: number;
  images: Images;
  onClose: (at: number) => void;
}) {
  const [at, setAt] = useState(start);
  const [began, setBegan] = useState(() => Date.now());
  const spent = Math.max(0, Math.floor((useNow(1000).getTime() - began) / 1000));
  const s = deck.slides[at];
  const next = deck.slides[at + 1];
  const go = (d: number) => setAt(clamp(at + d, 0, deck.slides.length - 1));
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => box.current?.focus(), []);
  return (
    <div
      ref={box}
      role="region"
      aria-label="Rehearsal"
      tabIndex={-1}
      className="flex h-full flex-col gap-3 bg-sunken p-3 outline-none"
      onKeyDown={(e) => {
        if ((e.target as HTMLElement).closest('button') && (e.key === ' ' || e.key === 'Enter')) return;
        if (['ArrowRight', 'ArrowDown', 'PageDown', ' '].includes(e.key)) go(1);
        else if (['ArrowLeft', 'ArrowUp', 'PageUp'].includes(e.key)) go(-1);
        else if (e.key === 'Escape') onClose(at);
        else return;
        e.preventDefault();
        e.stopPropagation();
      }}
    >
      <div className="flex min-h-0 flex-1 flex-col gap-3 @2xl:flex-row">
        <div className="min-w-0 @2xl:flex-[3]">
          <Mini page={s} images={images} size={1100} />
        </div>
        <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-3 @2xl:flex-[2]">
          <div className="flex items-start gap-3">
            <div className="w-2/5 shrink-0">
              {next ? (
                <Mini page={next} images={images} size={420} />
              ) : (
                <p className="rounded-ui border border-line p-3 text-sm text-muted">
                  This is the last slide.
                </p>
              )}
            </div>
            <div>
              <p className="text-3xl font-semibold tabular-nums">
                {Math.floor(spent / 60)}:{String(spent % 60).padStart(2, '0')}
              </p>
              <Button className="mt-1" onClick={() => setBegan(Date.now())}>
                Start the clock again
              </Button>
            </div>
          </div>
          <p
            className="min-h-0 flex-1 overflow-y-auto text-lg leading-relaxed whitespace-pre-wrap"
            dir="auto"
            tabIndex={0}
          >
            {s.notes || <span className="text-muted">No notes for this slide.</span>}
          </p>
        </div>
      </div>
      <div className="flex items-center justify-center gap-2">
        <Button
          icon={<ChevronLeft size={16} />}
          aria-label="Previous slide"
          disabled={!at}
          onClick={() => go(-1)}
        />
        <span className="min-w-16 text-center tabular-nums">
          {at + 1} / {deck.slides.length}
        </span>
        <Button
          icon={<ChevronRight size={16} />}
          aria-label="Next slide"
          disabled={!next}
          onClick={() => go(1)}
        />
        <Button onClick={() => onClose(at)}>Back to editing</Button>
      </div>
    </div>
  );
}
