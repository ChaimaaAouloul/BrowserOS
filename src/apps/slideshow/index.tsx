// i18n: list
import { tr } from '@/i18n';
import { Maximize, Music, Pause, Play, SkipBack, SkipForward, Video, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import {
  audio,
  clamp,
  cx,
  fs,
  loadImage,
  pickFiles,
  pickOne,
  play as sound,
  saveAs,
  toast,
  toastError,
  useAppData,
  useCanvasSize,
  useFileUrl,
  useFrame,
  useFs,
  useWindow,
} from '@/os/sdk';
import { extFor, videoType } from '@/lib/recorder';
import { Button, Empty, Field, Segmented, Sheet, Toolbar } from '@/ui';

const MOVES = ['Fade', 'Slide', 'Zoom', 'Cut'] as const;
type Move = (typeof MOVES)[number];
interface Show {
  files: string[];
  seconds: number;
  move: Move;
  drift: boolean;
  fit: 'cover' | 'contain';
  music: string | null;
  loop: boolean;
}
const BLANK: Show = {
  files: [],
  seconds: 5,
  move: 'Fade',
  drift: true,
  fit: 'cover',
  music: null,
  loop: true,
};
const BLEND = 0.9;

/** Paints the show at a moment, so the window, the full screen and the exported film are identical. */
export function paintShow(
  c: CanvasRenderingContext2D,
  W: number,
  H: number,
  pics: (HTMLImageElement | ImageBitmap | null)[],
  show: Pick<Show, 'seconds' | 'move' | 'drift' | 'fit'>,
  t: number,
  loop: boolean,
): void {
  c.globalAlpha = 1;
  c.fillStyle = '#0d1214';
  c.fillRect(0, 0, W, H);
  const n = pics.length;
  if (!n) return;
  const pos = t / show.seconds;
  const i = Math.floor(pos);
  const into = (pos - i) * show.seconds;
  const one = (k: number, age: number, alpha: number, dx = 0, scale = 1) => {
    const im = pics[((k % n) + n) % n];
    if (!im) return;
    const base =
      show.fit === 'cover' ? Math.max(W / im.width, H / im.height) : Math.min(W / im.width, H / im.height);
    // Every picture drifts another way, slowly enough to be felt rather than seen.
    const d = show.drift && show.fit === 'cover' ? 1.04 + (k % 2 ? 0.07 * age : 0.07 * (1 - age)) : 1;
    const s = base * d * scale;
    const [w, h] = [im.width * s, im.height * s];
    const pan = show.drift && show.fit === 'cover' ? ((k % 3) - 1) * (age - 0.5) * (w - W) * 0.4 : 0;
    c.globalAlpha = alpha;
    c.drawImage(im, (W - w) / 2 + pan + dx, (H - h) / 2, w, h);
  };
  const last = !loop && i >= n - 1;
  const k = loop ? i : Math.min(i, n - 1);
  const first = i === 0;
  const span = show.seconds + BLEND;
  const b = first && t < show.seconds ? 1 : clamp(into / BLEND, 0, 1);
  const e = b * b * (3 - 2 * b);
  const age = last ? clamp((t - (n - 1) * show.seconds) / span, 0, 1) : into / span;
  if (e < 1 && show.move !== 'Cut' && !(last && i > n - 1)) {
    one(k - 1, (into + show.seconds) / span, 1, show.move === 'Slide' ? -W * e : 0);
    one(
      k,
      age,
      show.move === 'Slide' ? 1 : e,
      show.move === 'Slide' ? W * (1 - e) : 0,
      show.move === 'Zoom' ? 1.25 - 0.25 * e : 1,
    );
  } else one(k, age, 1);
  c.globalAlpha = 1;
}
function Mini({
  id,
  onRemove,
  onLeft,
  onRight,
}: {
  id: string;
  onRemove: () => void;
  onLeft?: () => void;
  onRight?: () => void;
}) {
  const url = useFileUrl(id);
  const name = useFs((s) => s.nodes[id]?.name ?? 'Deleted picture');
  return (
    <li className="group relative aspect-4/3 overflow-hidden rounded-ui bg-sunken">
      {url && <img src={url} alt={name} loading="lazy" className="size-full object-cover" />}
      <div className="absolute inset-x-0 bottom-0 flex justify-between bg-black/65 opacity-0 group-focus-within:opacity-100 group-hover:opacity-100 pointer-coarse:opacity-100 [&_button]:text-white [&_button:hover]:bg-white/20">
        <Button
          tone="ghost"
          icon={<SkipBack size={14} />}
          aria-label={`Move ${name} earlier`}
          disabled={!onLeft}
          onClick={onLeft}
        />
        <Button tone="ghost" icon={<X size={14} />} aria-label={`Take ${name} out`} onClick={onRemove} />
        <Button
          tone="ghost"
          icon={<SkipForward size={14} />}
          aria-label={`Move ${name} later`}
          disabled={!onRight}
          onClick={onRight}
        />
      </div>
    </li>
  );
}
export default function Slideshow() {
  const { visible } = useWindow();
  const [show, setShow] = useAppData<Show>('slideshow', BLANK);
  const nodes = useFs((s) => s.nodes);
  const [mode, setMode] = useState<'edit' | 'play'>('edit');
  const [run, setRun] = useState(true);
  const [pics, setPics] = useState<(ImageBitmap | null)[]>([]);
  const [idle, setIdle] = useState(false);
  const [film, setFilm] = useState<{ part: number; stop: () => void } | null>(null);
  const cv = useRef<HTMLCanvasElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLAudioElement>(null);
  const time = useRef(0);
  const size = useCanvasSize(cv);
  const files = show.files.filter((id) => nodes[id] && !fs.isTrashed(id));
  const key = files.join();
  const music = useFileUrl(show.music);
  const song = show.music ? nodes[show.music] : undefined;
  const patch = (p: Partial<Show>) => setShow({ ...show, ...p });
  const load = async () => {
    const out: (ImageBitmap | null)[] = [];
    for (const id of files)
      try {
        const im = await loadImage(await fs.readBlob(id));
        const k = Math.min(1, 2400 / Math.max(im.width, im.height));
        out.push(
          await createImageBitmap(im, {
            resizeWidth: Math.round(im.width * k),
            resizeHeight: Math.round(im.height * k),
            resizeQuality: 'high',
          }),
        );
      } catch {
        out.push(null);
      }
    return out;
  };
  useEffect(() => {
    if (mode !== 'play') return;
    let on = true;
    void load().then((l) => on && setPics(l));
    return () => {
      on = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `key` stands for the list of files
  }, [mode, key]);
  useEffect(() => () => pics.forEach((p) => p?.close()), [pics]);
  useFrame(
    (dt) => {
      const c = cv.current?.getContext('2d');
      if (!c || !size.w) return;
      if (c.canvas.width !== size.w * size.dpr || c.canvas.height !== size.h * size.dpr) {
        c.canvas.width = size.w * size.dpr;
        c.canvas.height = size.h * size.dpr;
      }
      if (run && pics.length) time.current += dt;
      if (!show.loop && pics.length && time.current > pics.length * show.seconds) setMode('edit');
      paintShow(c, c.canvas.width, c.canvas.height, pics, show, time.current, show.loop);
    },
    mode === 'play' && visible,
  );
  useEffect(() => {
    const a = track.current;
    if (!a) return;
    if (mode === 'play' && run && pics.length) void a.play().catch(() => {});
    else a.pause();
  }, [mode, run, pics, music]);
  useEffect(() => {
    if (mode !== 'play' || idle) return;
    const h = setTimeout(() => setIdle(true), 2500);
    return () => clearTimeout(h);
  }, [mode, idle]);
  const hop = (d: number) => {
    const n = Math.max(1, pics.length);
    time.current = ((Math.floor(time.current / show.seconds) + d + n) % n) * show.seconds + (d ? 0.001 : 0);
  };
  const record = async () => {
    const l = await load();
    const c = document.createElement('canvas');
    c.width = 1280;
    c.height = 720;
    const g = c.getContext('2d')!;
    const stream = c.captureStream(30);
    let src: AudioBufferSourceNode | null = null;
    if (song) {
      const ctx = audio();
      try {
        const out = ctx.createMediaStreamDestination();
        src = ctx.createBufferSource();
        src.buffer = await ctx.decodeAudioData(await (await fs.readBlob(song.id)).arrayBuffer());
        src.loop = true;
        src.connect(out);
        stream.addTrack(out.stream.getAudioTracks()[0]);
      } catch {
        src = null;
        toast('The music could not be read, so the film is silent');
      }
    }
    const type = videoType(stream);
    if (!type) return toastError(new Error('This browser cannot record video.'));
    const rec = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 6e6 });
    const parts: Blob[] = [];
    const total = l.length * show.seconds;
    let cancelled = false;
    rec.ondataavailable = (e) => e.data.size && parts.push(e.data);
    const from = performance.now();
    // A timer, because animation frames stop in a hidden tab.
    const h = setInterval(() => {
      const t = (performance.now() - from) / 1000;
      if (t >= total) return stop();
      paintShow(g, 1280, 720, l, show, t, false);
      setFilm((f) => f && { ...f, part: t / total });
    }, 1000 / 30);
    const stop = () => {
      clearInterval(h);
      if (rec.state !== 'inactive') rec.stop();
    };
    rec.onstop = async () => {
      src?.stop();
      setFilm(null);
      l.forEach((p) => p?.close());
      if (cancelled) return;
      sound('win');
      const n = await saveAs(
        new Blob(parts, { type: type.split(';')[0] }),
        `Slideshow${extFor(type, false)}`,
        'videos',
      );
      if (n) toast('Film saved to Videos');
    };
    paintShow(g, 1280, 720, l, show, 0, false);
    src?.start();
    rec.start(1000);
    setFilm({ part: 0, stop: () => ((cancelled = true), stop()) });
  };
  if (mode === 'play') {
    const hidden = idle && run;
    return (
      <div
        ref={box}
        className={cx('relative h-full overflow-hidden bg-black text-white', hidden && 'cursor-none')}
        onPointerMove={() => setIdle(false)}
      >
        <canvas
          ref={cv}
          role="img"
          aria-label={`Slideshow of ${files.length} pictures`}
          className="absolute inset-0 size-full"
        />
        {music && <audio ref={track} src={music} loop />}
        <div
          className={cx(
            'absolute bottom-4 left-1/2 flex -translate-x-1/2 gap-1 rounded-ui bg-black/70 p-1.5 transition-opacity focus-within:opacity-100 [&_button]:text-white [&_button:hover]:bg-white/15',
            hidden && 'opacity-0',
          )}
        >
          <Button
            tone="ghost"
            icon={<SkipBack size={17} />}
            aria-label="Previous picture"
            onClick={() => hop(-1)}
          />
          <Button
            tone="ghost"
            icon={run ? <Pause size={18} /> : <Play size={18} />}
            aria-label={run ? 'Pause' : 'Play'}
            onClick={() => setRun(!run)}
          />
          <Button
            tone="ghost"
            icon={<SkipForward size={17} />}
            aria-label="Next picture"
            onClick={() => hop(1)}
          />
          <Button
            tone="ghost"
            icon={<Maximize size={17} />}
            aria-label="Full screen"
            onClick={() =>
              void (
                document.fullscreenElement ? document.exitFullscreen() : box.current!.requestFullscreen()
              ).catch(() => {})
            }
          />
          <Button tone="ghost" icon={<X size={18} />} aria-label="Stop" onClick={() => setMode('edit')} />
        </div>
      </div>
    );
  }
  const swap = (a: number, b: number) => {
    const l = [...files];
    [l[a], l[b]] = [l[b], l[a]];
    patch({ files: l });
  };
  const choose = async () => {
    const ids = await pickFiles({ accept: ['image/'], multiple: true, title: 'Choose pictures' });
    if (ids) patch({ files: [...files, ...ids.filter((i) => !files.includes(i))] });
  };
  return (
    <div className="flex h-full flex-col">
      <Toolbar>
        <Button
          tone="primary"
          icon={<Play size={16} />}
          disabled={!files.length}
          onClick={() => {
            time.current = 0;
            setRun(true);
            setIdle(false);
            setPics([]);
            setMode('play');
          }}
        >
          Play
        </Button>
        <Button onClick={choose}>Add pictures</Button>
        <span className="flex-1" />
        <Button
          icon={<Video size={16} />}
          disabled={!files.length}
          onClick={() => void record().catch(toastError)}
        >
          Save as film
        </Button>
      </Toolbar>
      <div className="flex min-h-0 flex-1 flex-col @2xl:flex-row">
        <div className="min-h-0 flex-1 overflow-y-auto p-3">
          {files.length ? (
            <ul className="grid grid-cols-2 gap-2 @xl:grid-cols-3">
              {files.map((id, i) => (
                <Mini
                  key={id}
                  id={id}
                  onRemove={() => patch({ files: files.filter((x) => x !== id) })}
                  onLeft={i ? () => swap(i, i - 1) : undefined}
                  onRight={i < files.length - 1 ? () => swap(i, i + 1) : undefined}
                />
              ))}
            </ul>
          ) : (
            <Empty title="Turn your pictures into a show">
              Add music, play it full screen, or save it as a film.
              <Button tone="primary" onClick={choose}>
                Choose pictures
              </Button>
            </Empty>
          )}
        </div>
        <aside className="grid flex-none grid-cols-1 content-start gap-4 overflow-y-auto border-line bg-sunken p-4 @max-2xl:max-h-[45%] @max-2xl:border-t @2xl:w-64 @2xl:border-s">
          <Field label="Transition">
            <select
              className="field"
              value={show.move}
              onChange={(e) => patch({ move: e.target.value as Move })}
            >
              {MOVES.map((m) => (
                <option key={m} value={m}>
                  {tr(m)}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Seconds per picture">
            <input
              className="field"
              type="number"
              min={2}
              max={60}
              value={show.seconds}
              onChange={(e) => patch({ seconds: clamp(Number(e.target.value) || 5, 2, 60) })}
            />
          </Field>
          <Segmented
            label="Pictures"
            value={show.fit}
            onChange={(fit) => patch({ fit })}
            options={[
              { value: 'cover', label: 'Fill' },
              { value: 'contain', label: 'Whole picture' },
            ]}
          />
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              className="size-4 accent-(--color-accent)"
              checked={show.drift}
              onChange={(e) => patch({ drift: e.target.checked })}
            />
            Slow movement
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              className="size-4 accent-(--color-accent)"
              checked={show.loop}
              onChange={(e) => patch({ loop: e.target.checked })}
            />
            Start again at the end
          </label>
          <div>
            <Button
              icon={<Music size={16} />}
              onClick={async () => {
                const n = await pickOne(['audio/']);
                if (n) patch({ music: n.id });
              }}
            >
              {song ? 'Change music' : 'Add music'}
            </Button>
            {song && (
              <p className="mt-2 flex items-center gap-1 text-sm">
                <span className="min-w-0 flex-1 truncate">{song.name}</span>
                <Button
                  tone="ghost"
                  icon={<X size={14} />}
                  aria-label="Remove the music"
                  onClick={() => patch({ music: null })}
                />
              </p>
            )}
          </div>
        </aside>
      </div>
      {film && (
        <Sheet
          title="Making your film"
          onClose={film.stop}
          footer={<Button onClick={film.stop}>Cancel</Button>}
        >
          <p className="text-muted">It records in real time. Keep this tab open.</p>
          <progress className="mt-4 w-full accent-(--color-accent)" value={film.part} aria-label="Progress" />
          <p className="mt-1 text-sm tabular-nums">{Math.round(film.part * 100)}%</p>
        </Sheet>
      )}
    </div>
  );
}
