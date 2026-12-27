import { Download, ImagePlus, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import {
  canvasBlob,
  formatBytes,
  fs,
  loadImage,
  pickFiles,
  splitName,
  toast,
  toastError,
  uid,
  useWindow,
} from '@/os/sdk';
import { Button, Empty, Field, Segmented, Slider } from '@/ui';

interface Item {
  id: string;
  name: string;
  blob: Blob;
  url: string;
  w: number;
  h: number;
  out?: { blob: Blob; w: number; h: number };
  error?: string;
}
type Format = 'image/jpeg' | 'image/webp' | 'image/png';
const EXT: Record<Format, string> = { 'image/jpeg': '.jpg', 'image/webp': '.webp', 'image/png': '.png' };
/** Safari reads WebP but cannot write it. */
const canWebp = (() => {
  const c = document.createElement('canvas');
  c.width = c.height = 1;
  return c.toDataURL('image/webp').startsWith('data:image/webp');
})();
type Mode = 'keep' | 'fit' | 'percent';

export default function ImageTools() {
  const [items, setItems] = useState<Item[]>([]);
  const [format, setFormat] = useState<Format>(canWebp ? 'image/webp' : 'image/jpeg');
  const [quality, setQuality] = useState(80);
  const [mode, setMode] = useState<Mode>('keep');
  const [fit, setFit] = useState(1600);
  const [percent, setPercent] = useState(50);
  const [busy, setBusy] = useState(false);
  const win = useWindow();
  const add = async (ids: string[]) => {
    for (const id of ids) {
      const n = fs.getNode(id);
      if (!n) continue;
      try {
        const blob = await fs.readBlob(id);
        const img = await loadImage(blob);
        const it = {
          id: uid(),
          name: n.name,
          blob,
          url: URL.createObjectURL(blob),
          w: img.naturalWidth || 512,
          h: img.naturalHeight || 512,
        };
        setItems((l) => [...l, it]);
      } catch (e) {
        toastError(e);
      }
    }
  };
  const first = win.params.fileId;
  const seen = useRef<string>(undefined);
  useEffect(() => {
    if (first && seen.current !== first) ((seen.current = first), void add([first]));
  }, [first]);
  const all = useRef(items);
  all.current = items;
  useEffect(() => () => all.current.forEach((i) => URL.revokeObjectURL(i.url)), []);

  // Convert again a moment after the last change, so sliders stay smooth.
  const sources = items.map((i) => i.id).join();
  useEffect(() => {
    if (!sources) return;
    let on = true;
    setBusy(true);
    const h = setTimeout(async () => {
      for (const it of all.current) {
        if (!on) return;
        let r: Partial<Item>;
        try {
          const k =
            mode === 'fit' && fit
              ? Math.min(1, fit / Math.max(it.w, it.h))
              : mode === 'percent'
                ? percent / 100
                : 1;
          const c = document.createElement('canvas');
          c.width = Math.max(1, Math.round(it.w * k));
          c.height = Math.max(1, Math.round(it.h * k));
          const g = c.getContext('2d')!;
          if (format === 'image/jpeg') {
            // JPEG has no transparency: use white, not black.
            g.fillStyle = '#fff';
            g.fillRect(0, 0, c.width, c.height);
          }
          g.imageSmoothingQuality = 'high';
          g.drawImage(await loadImage(it.blob), 0, 0, c.width, c.height);
          const blob = await canvasBlob(c, format, quality / 100);
          if (blob.type !== format) throw new Error('This browser cannot write this format');
          r = { out: { blob, w: c.width, h: c.height }, error: undefined };
        } catch (e) {
          r = { out: undefined, error: (e as Error).message };
        }
        if (on) setItems((l) => l.map((x) => (x.id === it.id ? { ...x, ...r } : x)));
      }
      if (on) setBusy(false);
    }, 180);
    return () => {
      on = false;
      clearTimeout(h);
    };
  }, [sources, format, quality, mode, fit, percent]);

  const done = items.filter((i) => i.out);
  const before = done.reduce((s, i) => s + i.blob.size, 0);
  const after = done.reduce((s, i) => s + i.out!.blob.size, 0);
  const save = async () => {
    try {
      await fs.createFiles(
        done.map((i) => ({
          to: 'pictures',
          file: new File([i.out!.blob], splitName(i.name)[0] + EXT[format], { type: format }),
        })),
      );
      toast(`${done.length} ${done.length === 1 ? 'picture' : 'pictures'} saved to Pictures`, {
        tone: 'success',
      });
    } catch (e) {
      toastError(e);
    }
  };
  const pick = () => void pickFiles({ accept: ['image/'], multiple: true }).then(add);
  if (!items.length)
    return (
      <Empty title="Make pictures smaller, or change their format">
        Works on many pictures at once, without sending them anywhere.
        <Button tone="primary" icon={<ImagePlus size={16} />} onClick={pick}>
          Choose pictures
        </Button>
      </Empty>
    );
  return (
    <div className="flex h-full flex-col @2xl:flex-row">
      <div className="grid flex-none grid-cols-1 content-start gap-4 overflow-y-auto border-line bg-sunken p-4 @max-2xl:max-h-[50%] @max-2xl:border-b @2xl:w-64 @2xl:border-e">
        <Segmented<Format>
          label="Format"
          value={format}
          onChange={setFormat}
          options={[
            ...(canWebp ? [{ value: 'image/webp' as const, label: 'WebP' }] : []),
            { value: 'image/jpeg', label: 'JPEG' },
            { value: 'image/png', label: 'PNG' },
          ]}
        />
        {format !== 'image/png' ? (
          <Slider
            label="Quality"
            value={quality}
            min={10}
            max={100}
            onChange={setQuality}
            format={(v) => `${v}%`}
          />
        ) : (
          <p className="text-sm text-muted">
            PNG keeps every detail and transparency. Reduce the size to make it lighter.
          </p>
        )}
        <Segmented<Mode>
          label="Size"
          value={mode}
          onChange={setMode}
          options={[
            { value: 'keep', label: 'Same size' },
            { value: 'fit', label: 'Fit' },
            { value: 'percent', label: 'Percent' },
          ]}
        />
        {mode === 'fit' && (
          <Field label="Longest side, pixels">
            <input
              type="number"
              min={16}
              max={12000}
              className="field"
              value={fit || ''}
              onChange={(e) => setFit(Math.min(12000, +e.target.value))}
            />
          </Field>
        )}
        {mode === 'percent' && (
          <Slider
            label="Scale"
            value={percent}
            min={5}
            max={200}
            step={5}
            onChange={setPercent}
            format={(v) => `${v}%`}
          />
        )}
        <p role="status" className="text-sm">
          {busy ? (
            'Working…'
          ) : (
            <>
              {formatBytes(before)} to <b>{formatBytes(after)}</b>
              {before > 0 &&
                `, ${after < before ? `${Math.round((1 - after / before) * 100)}% lighter` : 'not lighter'}`}
            </>
          )}
        </p>
        <Button
          tone="primary"
          icon={<Download size={15} />}
          disabled={busy || !done.length}
          onClick={() => void save()}
        >
          Save to Pictures
        </Button>
        <Button icon={<ImagePlus size={15} />} onClick={pick}>
          Add pictures
        </Button>
      </div>
      <ul className="grid min-h-0 flex-1 content-start gap-2 overflow-y-auto p-4">
        {items.map((i) => (
          <li key={i.id} className="flex items-center gap-3 rounded-ui border border-line p-2">
            <img src={i.url} alt="" className="size-16 rounded-ui bg-raised object-cover" />
            <div className="min-w-0 flex-1 text-sm">
              <p className="truncate font-medium">{i.name}</p>
              <p className="text-muted">
                {i.w} × {i.h}, {formatBytes(i.blob.size)}
              </p>
              <p className={i.error ? 'text-danger' : ''}>
                {i.error ?? (i.out && `${i.out.w} × ${i.out.h}, ${formatBytes(i.out.blob.size)}`)}
              </p>
            </div>
            <Button
              tone="ghost"
              aria-label={`Remove ${i.name}`}
              icon={<X size={16} />}
              onClick={() => (URL.revokeObjectURL(i.url), setItems((l) => l.filter((x) => x.id !== i.id)))}
            />
          </li>
        ))}
      </ul>
    </div>
  );
}
