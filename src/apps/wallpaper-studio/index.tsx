// i18n: values
import { tr } from '@/i18n';
import { Dices, Download, Image as Pic, Minus, Plus } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { hslToRgb, toHex } from '@/lib/color';
import { setSettings } from '@/os/settings';
import { canvasBlob, saveAs, toast, toastError, useAppData, useCanvasSize } from '@/os/sdk';
import { drawStudio, STUDIO_STYLES } from '@/os/wallpapers';
import { Button, Field, Slider } from '@/ui';

const SETS = [
  ['#f4e3c1', '#e9b872', '#d1784f', '#8d4a43', '#2f2a3a'],
  ['#dff1ee', '#8cc7c1', '#3e8e8f', '#1d5a68', '#12303d'],
  ['#20222f', '#38405f', '#59546c', '#8b939c', '#ff0035'],
  ['#fdf1e7', '#f7c6b5', '#e58f8a', '#a85c74', '#54395b'],
  ['#eef3dc', '#b9cf8b', '#74a25a', '#3f6d47', '#1e3b32'],
  ['#0e1726', '#1b3a5c', '#2d6a8f', '#7fb7c9', '#f3e9d2'],
  ['#fff8e6', '#ffd166', '#ef7b45', '#d84a4a', '#4b2840'],
  ['#ececec', '#c8c8c8', '#8d8d8d', '#4c4c4c', '#1b1b1b'],
];
interface Look {
  style: string;
  colors: string[];
  seed: number;
  detail: number;
}
const SIZES: Record<string, () => [number, number]> = {
  'This screen': () => [
    screen.width * Math.min(2, devicePixelRatio),
    screen.height * Math.min(2, devicePixelRatio),
  ],
  '4K (3840 × 2160)': () => [3840, 2160],
  'Full HD (1920 × 1080)': () => [1920, 1080],
  'Phone (1290 × 2796)': () => [1290, 2796],
  'Square (2048 × 2048)': () => [2048, 2048],
};
export default function WallpaperStudio() {
  const [look, setLook] = useAppData<Look>('wallpaper-studio.look', {
    style: 'hills',
    colors: SETS[0],
    seed: 7,
    detail: 0.4,
  });
  const [size, setSize] = useState('This screen');
  const canvas = useRef<HTMLCanvasElement>(null);
  const area = useCanvasSize(canvas);
  useEffect(() => {
    const c = canvas.current!;
    if (!area.w) return;
    const h = requestAnimationFrame(() => {
      c.width = area.w * area.dpr;
      c.height = area.h * area.dpr;
      drawStudio(c.getContext('2d')!, c.width, c.height, look);
    });
    return () => cancelAnimationFrame(h);
  }, [look, area]);
  const random = () => {
    // Neighbouring hues from light to dark read as one family.
    const h = Math.random() * 360;
    const turn = (Math.random() - 0.5) * 150;
    const n = 4 + Math.floor(Math.random() * 2);
    const own = Array.from({ length: n }, (_, i) =>
      toHex(hslToRgb([h + (turn * i) / n, 35 + Math.random() * 40, 90 - (i * 74) / (n - 1)])),
    );
    setLook((l) => ({
      style: STUDIO_STYLES[Math.floor(Math.random() * STUDIO_STYLES.length)].id,
      colors: Math.random() < 0.5 ? own : SETS[Math.floor(Math.random() * SETS.length)],
      seed: Math.floor(Math.random() * 1e6),
      detail: l.detail,
    }));
  };
  const save = async () => {
    try {
      const [w, h] = SIZES[size]();
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      drawStudio(c.getContext('2d')!, w, h, look);
      await saveAs(await canvasBlob(c), 'Wallpaper.png', 'pictures');
    } catch (e) {
      toastError(e);
    }
  };
  return (
    <div className="flex h-full flex-col @2xl:flex-row">
      <div className="relative min-h-40 min-w-0 flex-1">
        <canvas
          ref={canvas}
          role="img"
          aria-label={`Preview, ${tr(look.style)}`}
          className="absolute inset-0 size-full"
        />
      </div>
      <div className="grid flex-none grid-cols-1 content-start gap-4 overflow-y-auto border-line bg-sunken p-4 @max-2xl:max-h-[58%] @max-2xl:border-t @2xl:w-64 @2xl:border-s">
        <div className="grid grid-cols-2 gap-1.5">
          {STUDIO_STYLES.map((s) => (
            <Button
              key={s.id}
              pressed={look.style === s.id}
              onClick={() => setLook((l) => ({ ...l, style: s.id }))}
            >
              {s.name}
            </Button>
          ))}
        </div>
        <Slider
          label="Detail"
          value={Math.round(look.detail * 100)}
          min={0}
          max={100}
          onChange={(v) => setLook((l) => ({ ...l, detail: v / 100 }))}
          format={(v) => `${v}%`}
        />
        <div className="grid min-w-0 grid-cols-1 gap-2">
          <h2 className="text-sm text-muted">Colours</h2>
          <div className="flex gap-1.5">
            {look.colors.map((c, i) => (
              <input
                key={i}
                type="color"
                aria-label={`Colour ${i + 1}`}
                className="h-9 min-w-0 flex-1 rounded-ui border border-line bg-surface p-0.5"
                value={c}
                onChange={(e) =>
                  setLook((l) => ({ ...l, colors: l.colors.map((x, k) => (k === i ? e.target.value : x)) }))
                }
              />
            ))}
          </div>
          <div className="flex gap-1.5">
            <Button
              aria-label="Remove a colour"
              disabled={look.colors.length < 3}
              icon={<Minus size={15} />}
              onClick={() => setLook((l) => ({ ...l, colors: l.colors.slice(0, -1) }))}
            />
            <Button
              aria-label="Add a colour"
              disabled={look.colors.length > 6}
              icon={<Plus size={15} />}
              onClick={() => setLook((l) => ({ ...l, colors: [...l.colors, l.colors.at(-1)!] }))}
            />
          </div>
          <div className="grid grid-cols-4 gap-1.5">
            {SETS.map((s, i) => (
              <button
                key={i}
                type="button"
                aria-label={`Colour set ${i + 1}`}
                className="flex h-7 overflow-hidden rounded-ui border border-line"
                onClick={() => setLook((l) => ({ ...l, colors: s }))}
              >
                {s.map((c) => (
                  <span key={c} className="h-full flex-1" style={{ background: c }} />
                ))}
              </button>
            ))}
          </div>
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          <Button onClick={() => setLook((l) => ({ ...l, seed: Math.floor(Math.random() * 1e6) }))}>
            New shape
          </Button>
          <Button icon={<Dices size={15} />} onClick={random}>
            Surprise me
          </Button>
        </div>
        <Button
          tone="primary"
          icon={<Pic size={15} />}
          onClick={() => (
            setSettings({ wallpaper: { kind: 'studio', ...look } }),
            toast('Wallpaper changed', { tone: 'success' })
          )}
        >
          Use as wallpaper
        </Button>
        <Field label="Picture size">
          <select className="field" value={size} onChange={(e) => setSize(e.target.value)}>
            {Object.keys(SIZES).map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </Field>
        <Button icon={<Download size={15} />} onClick={() => void save()}>
          Save picture
        </Button>
      </div>
    </div>
  );
}
