// i18n: list
import { tr } from '@/i18n';
import { Pause, Play, Repeat, Repeat1, Shuffle, SkipBack, SkipForward, Upload, Volume2 } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  audio,
  cx,
  fs,
  shuffle as mixUp,
  toast,
  toastError,
  useAppData,
  useCanvasSize,
  useFilesOf,
  useFrame,
  useWindow,
} from '@/os/sdk';
import { Button, Empty, Segmented } from '@/ui';

const time = (s: number) =>
  Number.isFinite(s) ? `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}` : '0:00';
const nameOf = (n: string) => n.replace(/\.\w+$/, '');
type Look = 'bars' | 'wave' | 'rings';

export default function Music() {
  const win = useWindow();
  const files = useFilesOf(['audio/']);
  const [prefs, setPrefs] = useAppData('music.prefs', {
    volume: 0.8,
    repeat: 'all' as 'off' | 'all' | 'one',
    shuffle: false,
    look: 'bars' as Look,
  });
  const [cur, setCur] = useState<string | null>(null);
  const [playing, setPlaying] = useState(false);
  const [pos, setPos] = useState(0);
  const [len, setLen] = useState(0);
  const el = useRef<HTMLAudioElement>(null);
  const node = useRef<AnalyserNode | null>(null);
  const url = useRef('');
  const input = useRef<HTMLInputElement>(null);
  const order = useMemo(() => files.map((f) => f.id), [files]);
  const mixed = useMemo(() => mixUp(order), [order]);
  const queue = prefs.shuffle ? mixed : order;
  const song = files.find((f) => f.id === cur);

  const start = async (id: string) => {
    try {
      const a = el.current!;
      const b = await fs.readBlob(id);
      URL.revokeObjectURL(url.current);
      a.src = url.current = URL.createObjectURL(b);
      a.volume = prefs.volume;
      if (!node.current) {
        const c = audio();
        node.current = c.createAnalyser();
        node.current.fftSize = 2048;
        c.createMediaElementSource(a).connect(node.current).connect(c.destination);
      }
      audio();
      setCur(id);
      await a.play();
    } catch (e) {
      if ((e as Error).name === 'NotSupportedError')
        toastError(new Error('This browser cannot play that audio format.'));
      else if ((e as Error).name !== 'AbortError') toastError(e);
    }
  };
  const skip = (d: number, auto = false) => {
    if (!queue.length) return;
    const i = queue.indexOf(cur ?? '') + d;
    if (auto && prefs.repeat === 'off' && i >= queue.length) return setPlaying(false);
    void start(queue[(i + queue.length) % queue.length]);
  };
  const toggle = () =>
    !cur
      ? queue.length && void start(queue[0])
      : el.current!.paused
        ? (audio(), void el.current!.play())
        : el.current!.pause();
  const wanted = win.params.fileId;
  useEffect(() => {
    if (wanted) void start(wanted);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wanted]);
  useEffect(() => () => URL.revokeObjectURL(url.current), []);
  useEffect(() => {
    win.setTitle(song && playing ? nameOf(song.name) : 'Music');
    if (!('mediaSession' in navigator) || !song) return;
    navigator.mediaSession.metadata = new MediaMetadata({ title: nameOf(song.name), artist: 'BrowserOS' });
    navigator.mediaSession.setActionHandler('nexttrack', () => skip(1));
    navigator.mediaSession.setActionHandler('previoustrack', () => skip(-1));
  });
  return (
    <div className="flex h-full flex-col">
      <audio
        ref={el}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onTimeUpdate={(e) => setPos(e.currentTarget.currentTime)}
        onLoadedMetadata={(e) => setLen(e.currentTarget.duration)}
        onEnded={() => (prefs.repeat === 'one' ? void el.current!.play() : skip(1, true))}
      />
      <input
        ref={input}
        type="file"
        accept="audio/*"
        multiple
        hidden
        onChange={(e) => (
          void fs
            .importFiles([...(e.target.files ?? [])], 'music')
            .then((n) => n.length && toast(`${n.length} track${n.length > 1 ? 's' : ''} added`), toastError),
          (e.target.value = '')
        )}
      />
      <div className="relative h-40 flex-none bg-[#14262b] text-white @2xl:h-52">
        <Visualizer node={node} look={prefs.look} on={playing} />
        <div className="absolute inset-x-4 top-3 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="truncate text-xl font-bold">{song ? nameOf(song.name) : 'Nothing playing'}</p>
            <p className="text-sm opacity-80">
              {files.length} track{files.length === 1 ? '' : 's'} in your library
            </p>
          </div>
          <div className="text-fg">
            <Segmented
              label="Visualizer"
              value={prefs.look}
              onChange={(look) => setPrefs({ ...prefs, look })}
              options={[
                { value: 'bars', label: 'Bars' },
                { value: 'wave', label: 'Wave' },
                { value: 'rings', label: 'Rings' },
              ]}
            />
          </div>
        </div>
      </div>
      <div className="flex flex-none items-center gap-2 border-b border-line bg-sunken px-3 pt-2 text-xs text-muted tabular-nums">
        {time(pos)}
        <input
          type="range"
          aria-label="Position"
          className="h-6 flex-1 accent-accent"
          min={0}
          max={len || 1}
          step={0.1}
          value={Math.min(pos, len || 1)}
          disabled={!cur}
          onChange={(e) => (el.current!.currentTime = +e.target.value)}
        />
        {time(len)}
      </div>
      <div className="flex flex-none flex-wrap items-center justify-center gap-1.5 border-b border-line bg-sunken p-2">
        <Button
          tone="ghost"
          aria-label="Shuffle"
          pressed={prefs.shuffle}
          icon={<Shuffle size={16} />}
          onClick={() => setPrefs({ ...prefs, shuffle: !prefs.shuffle })}
        />
        <Button
          tone="ghost"
          aria-label="Previous"
          icon={<SkipBack size={18} />}
          onClick={() => (pos > 3 ? (el.current!.currentTime = 0) : skip(-1))}
        />
        <Button
          tone="primary"
          aria-label={playing ? 'Pause' : 'Play'}
          className="size-11! rounded-full!"
          icon={playing ? <Pause size={20} fill="currentColor" /> : <Play size={20} fill="currentColor" />}
          disabled={!files.length}
          onClick={toggle}
        />
        <Button tone="ghost" aria-label="Next" icon={<SkipForward size={18} />} onClick={() => skip(1)} />
        <Button
          tone="ghost"
          aria-label={`Repeat: ${tr(prefs.repeat)}`}
          pressed={prefs.repeat !== 'off'}
          icon={prefs.repeat === 'one' ? <Repeat1 size={16} /> : <Repeat size={16} />}
          onClick={() =>
            setPrefs({ ...prefs, repeat: ({ off: 'all', all: 'one', one: 'off' } as const)[prefs.repeat] })
          }
        />
        <label className="ml-3 flex items-center gap-2 text-muted">
          <Volume2 size={16} />
          <input
            type="range"
            aria-label="Volume"
            min={0}
            max={1}
            step={0.01}
            value={prefs.volume}
            className="w-24 accent-accent"
            onChange={(e) => (
              setPrefs({ ...prefs, volume: +e.target.value }),
              el.current && (el.current.volume = +e.target.value)
            )}
          />
        </label>
        <Button className="ml-2" icon={<Upload size={15} />} onClick={() => input.current?.click()}>
          Add music
        </Button>
      </div>
      <ol className={cx('min-h-0 overflow-y-auto p-2', files.length > 0 && 'flex-1')}>
        {queue.map((id, i) => {
          const f = files.find((x) => x.id === id);
          return (
            f && (
              <li key={id}>
                <button
                  type="button"
                  className="row"
                  aria-current={id === cur}
                  onClick={() => (id === cur ? toggle() : void start(id))}
                >
                  <span className="w-6 text-right text-xs text-muted tabular-nums">
                    {id === cur && playing ? <Volume2 size={14} className="ml-auto text-accent" /> : i + 1}
                  </span>
                  <span className="flex-1 truncate">{nameOf(f.name)}</span>
                  <span className="text-xs text-muted">{fs.getNode(f.parentId!)?.name}</span>
                </button>
              </li>
            )
          );
        })}
      </ol>
      {!files.length && (
        <Empty title="Your library is empty">
          Add audio files from this device. They stay in your browser.
          <Button tone="primary" onClick={() => input.current?.click()}>
            Add music
          </Button>
        </Empty>
      )}
    </div>
  );
}

export function Visualizer({
  node,
  look,
  on,
  colors = ['#f2b33d', '#e8613c', '#4f9fc4'],
}: {
  node: React.RefObject<AnalyserNode | null>;
  look: Look;
  on: boolean;
  colors?: string[];
}) {
  const cv = useRef<HTMLCanvasElement>(null);
  const { w, h, dpr } = useCanvasSize(cv);
  const level = useRef(new Float32Array(64));
  const buf = useRef(new Uint8Array(1024));
  useFrame((dt) => {
    const c = cv.current?.getContext('2d');
    if (!c || !w) return;
    const a = node.current;
    const data = buf.current;
    if (a) a.getByteFrequencyData(data);
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, w, h);
    const n = Math.min(64, Math.floor(w / 9));
    for (let i = 0; i < n; i++) {
      // Logarithmic bands: ears hear octaves, not hertz.
      const lo = Math.floor(2 * 220 ** (i / n));
      const hi = Math.max(lo + 1, Math.floor(2 * 220 ** ((i + 1) / n)));
      let m = 0;
      for (let k = lo; k < hi; k++) m = Math.max(m, data[k]);
      const v = a && on ? m / 255 : 0;
      level.current[i] = Math.max(v, level.current[i] - dt * 1.4);
    }
    if (look === 'bars') {
      const bw = w / n;
      for (let i = 0; i < n; i++) {
        const v = Math.max(0.015, level.current[i]);
        c.fillStyle = colors[v > 0.75 ? 1 : 0];
        c.fillRect(i * bw + 1.5, h - v * h * 0.72, bw - 3, v * h * 0.72);
      }
    } else if (look === 'wave') {
      const t = new Uint8Array(1024);
      if (a && on) a.getByteTimeDomainData(t);
      else t.fill(128);
      c.strokeStyle = colors[0];
      c.lineWidth = 2.5;
      c.beginPath();
      for (let i = 0; i < 512; i++) c.lineTo((i / 511) * w, h * 0.6 + ((t[i] - 128) / 128) * h * 0.38);
      c.stroke();
    } else {
      for (let r = 0; r < 3; r++) {
        c.strokeStyle = colors[r];
        c.lineWidth = 3;
        c.beginPath();
        for (let i = 0; i <= 72; i++) {
          const k = Math.floor((Math.abs(36 - i) / 36) * (n / 3 - 1)) + Math.floor((r * n) / 3);
          const R = h * (0.12 + r * 0.09) + level.current[k] * h * 0.16;
          const an = (i / 72) * Math.PI * 2 - Math.PI / 2;
          c.lineTo(w / 2 + Math.cos(an) * R, h * 0.56 + Math.sin(an) * R);
        }
        c.closePath();
        c.stroke();
      }
    }
  });
  return (
    <canvas
      ref={cv}
      aria-hidden
      width={w * dpr}
      height={h * dpr}
      className={cx('absolute inset-0 size-full')}
    />
  );
}
