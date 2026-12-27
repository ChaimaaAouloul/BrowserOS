// i18n: list
import { tr } from '@/i18n';
import { Dices, ImagePlus, Save, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import {
  canvasBlob,
  cx,
  fs,
  loadImage,
  pickFiles,
  saveAs,
  shuffle,
  toastError,
  uid,
  useAppData,
  useCanvasSize,
} from '@/os/sdk';
import { Button, Empty, Loading, Segmented, Slider, Spacer, Toolbar } from '@/ui';
import { layouts, type Cell } from './layouts';

interface Photo {
  id: string;
  /** The picture in Files, to find it again next time. */
  file: string;
  img: HTMLImageElement;
  /** Focus point and zoom inside its cell. */
  x: number;
  y: number;
  k: number;
}
const RATIOS = { Square: 1, Wide: 16 / 9, Tall: 4 / 5, Story: 9 / 16 };
type Ratio = keyof typeof RATIOS;
const COLORS = ['#ffffff', '#f4ead7', '#1c2a31', '#c8623a', '#3f8f6d', '#2f5f87', '#e6b8b0'];
const NAMES = ['White', 'Cream', 'Ink', 'Terracotta', 'Green', 'Blue', 'Rose'];
function draw(
  g: CanvasRenderingContext2D,
  W: number,
  H: number,
  cells: Cell[],
  photos: Photo[],
  o: { gap: number; round: number; bg: string },
  sel: string | null,
) {
  const u = Math.min(W, H) / 1000;
  const gap = o.gap * u;
  g.fillStyle = o.bg;
  g.fillRect(0, 0, W, H);
  cells.forEach(([x, y, w, h], i) => {
    const p = photos[i];
    const [cx0, cy0, cw, ch] = [
      gap + x * (W - gap),
      gap + y * (H - gap),
      w * (W - gap) - gap,
      h * (H - gap) - gap,
    ];
    if (!p || cw <= 0 || ch <= 0) return;
    g.save();
    g.beginPath();
    g.roundRect(cx0, cy0, cw, ch, Math.min(cw, ch) * 0.5 * (o.round / 100));
    g.clip();
    const [iw, ih] = [p.img.naturalWidth || 800, p.img.naturalHeight || 600];
    const s = Math.max(cw / iw, ch / ih) * p.k;
    g.imageSmoothingQuality = 'high';
    g.drawImage(p.img, cx0 + (cw - iw * s) * p.x, cy0 + (ch - ih * s) * p.y, iw * s, ih * s);
    if (p.id === sel) {
      g.strokeStyle = '#f2a63d';
      g.lineWidth = 12 * u;
      g.stroke();
    }
    g.restore();
  });
}
interface Work {
  photos: Omit<Photo, 'img'>[];
  ratio: Ratio;
  layout: number;
  gap: number;
  round: number;
  bg: string;
}
export default function Collage() {
  const [work, setWork] = useAppData<Work | null>('collage.work', null);
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [ratio, setRatio] = useState<Ratio>(work?.ratio ?? 'Square');
  const [layout, setLayout] = useState(work?.layout ?? 0);
  const [gap, setGap] = useState(work?.gap ?? 18);
  const [round, setRound] = useState(work?.round ?? 4);
  const [bg, setBg] = useState(work?.bg ?? COLORS[0]);
  const [ready, setReady] = useState(!work?.photos.length);
  // The collage of last time, without the pictures that were deleted since.
  const last = useRef(work);
  useEffect(() => {
    let on = true;
    void Promise.all(
      (last.current?.photos ?? []).map(async (p) => {
        if (!fs.getNode(p.file)) return [];
        return loadImage(await fs.readBlob(p.file)).then(
          (img) => [{ ...p, img }],
          () => [],
        );
      }),
    ).then((l) => on && (setPhotos(l.flat()), setReady(true)));
    return () => void (on = false);
  }, []);
  useEffect(() => {
    if (ready) setWork({ photos: photos.map(({ img: _, ...p }) => p), ratio, layout, gap, round, bg });
  }, [ready, photos, ratio, layout, gap, round, bg, setWork]);
  const [sel, setSel] = useState<string | null>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const area = useCanvasSize(canvas);
  const drag = useRef<{ i: number; x: number; y: number; moved: boolean } | null>(null);
  const r = RATIOS[ratio];
  const all = layouts(photos.length);
  const cells = all[layout % Math.max(1, all.length)] ?? [];
  const w = Math.min(area.w - 24, (area.h - 24) * r);
  const h = w / r;
  const opts = { gap, round, bg };
  const add = async () => {
    const ids = await pickFiles({ accept: ['image/'], multiple: true, title: 'Choose up to 9 pictures' });
    const made: Photo[] = [];
    for (const id of ids.slice(0, 9 - photos.length)) {
      try {
        made.push({ id: uid(), file: id, img: await loadImage(await fs.readBlob(id)), x: 0.5, y: 0.5, k: 1 });
      } catch (e) {
        toastError(e);
      }
    }
    setPhotos((l) => [...l, ...made].slice(0, 9));
  };
  useEffect(() => {
    const c = canvas.current;
    if (!c || w <= 0) return;
    c.width = w * area.dpr;
    c.height = h * area.dpr;
    draw(c.getContext('2d')!, c.width, c.height, cells, photos, { gap, round, bg }, sel);
  }, [photos, cells, gap, round, bg, sel, w, h, area.dpr]);
  const cellAt = (e: React.PointerEvent) => {
    const b = canvas.current!.getBoundingClientRect();
    const [x, y] = [(e.clientX - b.left) / b.width, (e.clientY - b.top) / b.height];
    return cells.findIndex(([a, t, cw, ch]) => x >= a && x <= a + cw && y >= t && y <= t + ch);
  };
  const cur = photos.find((p) => p.id === sel);
  const patch = (id: string, p: Partial<Photo>) =>
    setPhotos((l) => l.map((x) => (x.id === id ? { ...x, ...p } : x)));
  const save = async () => {
    const c = document.createElement('canvas');
    c.width = Math.round(r >= 1 ? 2400 : 2400 * r);
    c.height = Math.round(c.width / r);
    draw(c.getContext('2d')!, c.width, c.height, cells, photos, opts, null);
    await canvasBlob(c, 'image/jpeg', 0.93).then((b) => saveAs(b, 'Collage.jpg', 'pictures'), toastError);
  };
  if (!ready) return <Loading />;
  if (!photos.length)
    return (
      <Empty title="Put your best pictures together">
        Choose between 2 and 9 pictures from your files.
        <Button tone="primary" icon={<ImagePlus size={16} />} onClick={() => void add()}>
          Choose pictures
        </Button>
      </Empty>
    );
  return (
    <div className="flex h-full flex-col">
      <Toolbar>
        <Button icon={<ImagePlus size={16} />} disabled={photos.length > 8} onClick={() => void add()}>
          Add
        </Button>
        <Button
          icon={<Dices size={16} />}
          onClick={() => (setPhotos((l) => shuffle(l)), setLayout((x) => x + 1))}
        >
          Shuffle
        </Button>
        <Segmented<Ratio>
          label="Format"
          value={ratio}
          onChange={setRatio}
          options={Object.keys(RATIOS) as Ratio[]}
        />
        <Spacer />
        <Button tone="primary" icon={<Save size={16} />} onClick={() => void save()}>
          Save
        </Button>
      </Toolbar>
      <div className="flex min-h-0 flex-1 flex-col @2xl:flex-row">
        <div className="relative grid min-h-0 min-w-0 flex-1 place-items-center overflow-hidden bg-raised">
          <canvas
            ref={canvas}
            role="img"
            aria-label={`Collage of ${photos.length} pictures`}
            className="cursor-grab touch-none shadow-pop"
            style={{ width: w, height: h }}
            onPointerDown={(e) => {
              const i = cellAt(e);
              setSel(photos[i]?.id ?? null);
              if (photos[i])
                ((drag.current = { i, x: e.clientX, y: e.clientY, moved: false }),
                  e.currentTarget.setPointerCapture(e.pointerId));
            }}
            onPointerMove={(e) => {
              const d = drag.current;
              if (!d) return;
              const p = photos[d.i];
              const [, , cw, ch] = cells[d.i];
              const [pw, ph] = [cw * w, ch * h];
              const s = Math.max(pw / p.img.naturalWidth, ph / p.img.naturalHeight) * p.k;
              const [ox, oy] = [pw - p.img.naturalWidth * s, ph - p.img.naturalHeight * s];
              const clamp = (v: number) => Math.max(0, Math.min(1, v));
              patch(p.id, {
                x: Math.abs(ox) > 1 ? clamp(p.x + (e.clientX - d.x) / ox) : p.x,
                y: Math.abs(oy) > 1 ? clamp(p.y + (e.clientY - d.y) / oy) : p.y,
              });
              drag.current = { ...d, x: e.clientX, y: e.clientY, moved: true };
            }}
            onPointerUp={(e) => {
              const d = drag.current;
              drag.current = null;
              const to = cellAt(e);
              // Dropping on another cell swaps the two pictures.
              if (d?.moved && to >= 0 && to !== d.i && photos[to])
                setPhotos((l) => {
                  const n = [...l];
                  [n[d.i], n[to]] = [
                    { ...n[to], x: 0.5, y: 0.5 },
                    { ...n[d.i], x: 0.5, y: 0.5 },
                  ];
                  return n;
                });
            }}
          />
        </div>
        <div className="grid flex-none grid-cols-1 content-start gap-4 overflow-y-auto border-line bg-sunken p-4 @max-2xl:max-h-[45%] @max-2xl:border-t @2xl:w-60 @2xl:border-s">
          {all.length > 1 && (
            <div role="group" aria-label="Layout" className="grid grid-cols-5 gap-2 @2xl:grid-cols-4">
              {all.map((l, i) => (
                <button
                  key={i}
                  type="button"
                  aria-label={`Layout ${i + 1}`}
                  aria-pressed={i === layout % all.length}
                  className={cx(
                    'relative aspect-square rounded-[5px] border-2',
                    i === layout % all.length ? 'border-accent' : 'border-line',
                  )}
                  onClick={() => setLayout(i)}
                >
                  {l.map(([x, y, cw, ch], k) => (
                    <span
                      key={k}
                      className="absolute border border-surface bg-muted"
                      style={{
                        left: `${x * 100}%`,
                        top: `${y * 100}%`,
                        width: `${cw * 100}%`,
                        height: `${ch * 100}%`,
                      }}
                    />
                  ))}
                </button>
              ))}
            </div>
          )}
          <Slider label="Spacing" value={gap} min={0} max={70} onChange={setGap} />
          <Slider label="Round corners" value={round} min={0} max={100} onChange={setRound} />
          <div className="flex flex-wrap items-center gap-2">
            {COLORS.map((c, i) => (
              <button
                key={c}
                type="button"
                aria-label={`${tr(NAMES[i])} background`}
                aria-pressed={bg === c}
                className="size-7 rounded-full border border-muted aria-pressed:outline-3 aria-pressed:outline-offset-1 aria-pressed:outline-accent"
                style={{ background: c }}
                onClick={() => setBg(c)}
              />
            ))}
            <input
              type="color"
              aria-label="Other background"
              className="field w-12 p-1!"
              value={bg}
              onChange={(e) => setBg(e.target.value)}
            />
          </div>
          {cur ? (
            <div className="grid gap-2 border-t border-line pt-3">
              <Slider
                label="Zoom"
                value={cur.k}
                min={1}
                max={4}
                step={0.05}
                onChange={(k) => patch(cur.id, { k })}
                format={(v) => `${Math.round(v * 100)}%`}
              />
              <Button
                icon={<Trash2 size={15} />}
                onClick={() => (setPhotos((l) => l.filter((p) => p !== cur)), setSel(null))}
              >
                Remove picture
              </Button>
            </div>
          ) : (
            <p className="text-sm text-muted">Drag a picture to frame it. Drop it on another to swap them.</p>
          )}
        </div>
      </div>
    </div>
  );
}
