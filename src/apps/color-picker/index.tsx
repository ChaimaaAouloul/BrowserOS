// i18n: values
import { Copy, ImageUp, Pipette, Plus, X } from 'lucide-react';
import { useState } from 'react';
import { contrast, hslToRgb, palette, rgbToCmyk, rgbToHsl, toHex, toRgb, type Rgb } from '@/lib/color';
import { fs, loadImage, pickOne, toast, toastError, useAppData } from '@/os/sdk';
import { Button, Segmented, Slider } from '@/ui';

interface EyeDropperLike {
  open: () => Promise<{ sRGBHex: string }>;
}
const Dropper = (globalThis as { EyeDropper?: new () => EyeDropperLike }).EyeDropper;
const HARMONY = {
  Shades: [-32, -16, 0, 16, 32],
  Similar: [-40, -20, 0, 20, 40],
  Opposite: [0, 180],
  Triad: [0, 120, 240],
  Square: [0, 90, 180, 270],
} as const;
type Harmony = keyof typeof HARMONY;
const copy = (t: string) =>
  void navigator.clipboard.writeText(t).then(
    () => toast(`Copied ${t}`),
    () => toast('This browser blocked the clipboard'),
  );

export default function ColorPicker() {
  const [hsl, setHsl] = useAppData<Rgb>('color-picker.color', [184, 75, 25]);
  const [saved, setSaved] = useAppData<string[]>('color-picker.saved', []);
  const [harmony, setHarmony] = useState<Harmony>('Shades');
  const [against, setAgainst] = useState('#ffffff');
  const [found, setFound] = useState<string[]>([]);
  const rgb = hslToRgb(hsl).map(Math.round) as Rgb;
  const hex = toHex(rgb);
  const [draft, setDraft] = useState<string | null>(null);
  const setHex = (h: string) => setHsl(rgbToHsl(toRgb(h)));
  const [h, s, l] = hsl.map(Math.round);
  const cmyk = rgbToCmyk(rgb);
  const family = HARMONY[harmony].map((d) =>
    toHex(
      hslToRgb(
        harmony === 'Shades'
          ? [hsl[0], hsl[1], Math.max(4, Math.min(96, hsl[2] + d))]
          : [hsl[0] + d, hsl[1], hsl[2]],
      ),
    ),
  );
  const ratio = contrast(hex, against);
  const swatch = (c: string, i: number, remove?: () => void) => (
    <li key={c + i} className="relative">
      <button
        type="button"
        title={c}
        aria-label={`Use ${c}`}
        className="block h-12 w-full rounded-ui border border-line"
        style={{ background: c }}
        onClick={() => setHex(c)}
      />
      {remove ? (
        <button
          type="button"
          aria-label={`Remove ${c}`}
          className="absolute -top-1.5 -right-1.5 grid size-5 place-items-center rounded-full border border-line bg-surface"
          onClick={remove}
        >
          <X size={12} />
        </button>
      ) : (
        <button
          type="button"
          className="w-full py-0.5 text-center text-xs text-muted hover:text-fg"
          onClick={() => copy(c)}
        >
          {c}
        </button>
      )}
    </li>
  );
  const fromPicture = async () => {
    const n = await pickOne(['image/']);
    if (!n) return;
    try {
      const img = await loadImage(await fs.readBlob(n.id));
      const c = document.createElement('canvas');
      c.width = c.height = 96;
      const g = c.getContext('2d', { willReadFrequently: true })!;
      g.drawImage(img, 0, 0, 96, 96);
      setFound(palette(g.getImageData(0, 0, 96, 96).data, 6));
    } catch (e) {
      toastError(e);
    }
  };
  const hue = (v: number) => `hsl(${v} 85% 50%)`;
  return (
    <div className="grid h-full content-start gap-5 overflow-y-auto p-4 @xl:grid-cols-2">
      <div className="grid content-start gap-4">
        <div
          className="h-28 rounded-[calc(var(--radius)*1.4)] border border-line"
          style={{ background: hex }}
        />
        <div className="flex gap-2">
          <input
            aria-label="Colour code"
            className="field min-w-0 flex-1 font-mono"
            value={draft ?? hex}
            spellCheck={false}
            onChange={(e) => {
              const v = e.target.value.trim();
              setDraft(v);
              if (/^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.test(v)) setHex(v);
            }}
            onBlur={() => setDraft(null)}
          />
          {Dropper && (
            <Button
              icon={<Pipette size={16} />}
              onClick={() =>
                void new Dropper().open().then(
                  (r) => setHex(r.sRGBHex),
                  () => {},
                )
              }
            >
              Pick
            </Button>
          )}
          <Button
            aria-label="Save this colour"
            icon={<Plus size={16} />}
            onClick={() => setSaved((x) => [hex, ...x.filter((c) => c !== hex)].slice(0, 40))}
          />
        </div>
        <div className="grid gap-1">
          <Slider
            label="Hue"
            value={h}
            min={0}
            max={360}
            onChange={(v) => setHsl([v, hsl[1], hsl[2]])}
            format={(v) => `${v}°`}
          />
          <div
            aria-hidden
            className="h-2 rounded-full"
            style={{
              background: `linear-gradient(90deg, ${[0, 60, 120, 180, 240, 300, 360].map(hue).join()})`,
            }}
          />
          <Slider
            label="Saturation"
            value={s}
            min={0}
            max={100}
            onChange={(v) => setHsl([hsl[0], v, hsl[2]])}
            format={(v) => `${v}%`}
          />
          <Slider
            label="Lightness"
            value={l}
            min={0}
            max={100}
            onChange={(v) => setHsl([hsl[0], hsl[1], v])}
            format={(v) => `${v}%`}
          />
        </div>
        <ul className="divide-y divide-line border-y border-line font-mono text-sm">
          {[
            hex,
            `rgb(${rgb.join(' ')})`,
            `hsl(${h} ${s}% ${l}%)`,
            `cmyk(${cmyk.map((v) => `${v}%`).join(' ')})`,
          ].map((t) => (
            <li key={t}>
              <button type="button" className="row justify-between font-mono" onClick={() => copy(t)}>
                {t} <Copy size={14} className="text-muted" aria-label="Copy" />
              </button>
            </li>
          ))}
        </ul>
      </div>
      <div className="grid content-start gap-5">
        <section className="grid gap-2">
          <h2 className="font-semibold">Goes well with</h2>
          <div className="overflow-x-auto">
            <Segmented
              label="Kind"
              value={harmony}
              onChange={setHarmony}
              options={Object.keys(HARMONY) as Harmony[]}
            />
          </div>
          <ul className="grid auto-cols-fr grid-flow-col gap-1.5">{family.map((c, i) => swatch(c, i))}</ul>
        </section>
        <section className="grid gap-2">
          <h2 className="font-semibold">Readable text?</h2>
          <div
            className="flex items-center gap-3 rounded-ui border border-line p-3"
            style={{ background: against, color: hex }}
          >
            <span className="text-2xl font-bold">Aa</span>
            <span className="text-sm">The quick brown fox</span>
          </div>
          <div className="flex items-center gap-3 text-sm">
            <label className="flex items-center gap-2">
              Background
              <input
                type="color"
                className="field w-12 p-1!"
                value={against}
                onChange={(e) => setAgainst(e.target.value)}
              />
            </label>
            <span role="status">
              <b className="tabular-nums">{ratio.toFixed(2)}</b>
              {ratio >= 7
                ? ', excellent'
                : ratio >= 4.5
                  ? ', good'
                  : ratio >= 3
                    ? ', large text only'
                    : ', too low'}
            </span>
          </div>
        </section>
        <section className="grid gap-2">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold">From a picture</h2>
            <Button icon={<ImageUp size={15} />} onClick={() => void fromPicture()}>
              Choose
            </Button>
          </div>
          {found.length > 0 && (
            <ul className="grid grid-cols-6 gap-1.5">{found.map((c, i) => swatch(c, i))}</ul>
          )}
        </section>
        <section className="grid gap-2">
          <h2 className="font-semibold">Saved</h2>
          {saved.length ? (
            <ul className="grid grid-cols-6 gap-2">
              {saved.map((c, i) => swatch(c, i, () => setSaved((x) => x.filter((q) => q !== c))))}
            </ul>
          ) : (
            <p className="text-sm text-muted">Press + to keep a colour here.</p>
          )}
        </section>
      </div>
    </div>
  );
}
