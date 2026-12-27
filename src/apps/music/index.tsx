// i18n: list
import { tr } from '@/i18n';
import {
  Heart,
  ListPlus,
  MoreHorizontal,
  Pause,
  Play,
  Repeat,
  Repeat1,
  Search,
  Shuffle,
  SkipBack,
  SkipForward,
  Upload,
  Volume2,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { readTags, type Tags } from '@/lib/audio-tags';
import {
  askText,
  audio,
  cx,
  deleteWithUndo,
  fs,
  openMenu,
  shuffle as mixUp,
  toast,
  toastError,
  uid,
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

interface Playlist {
  id: string;
  name: string;
  songs: string[];
}
const ALL = '';
const LOVED = 'loved';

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
  const [tags, setTags] = useAppData<Record<string, Tags>>('music.tags', {});
  const [loved, setLoved] = useAppData<string[]>('music.loved', []);
  const [lists, setLists] = useAppData<Playlist[]>('music.lists', []);
  const [from, setFrom] = useState(ALL);
  const [q, setQ] = useState('');
  const [cover, setCover] = useState('');
  /** What was shown when the music began: looking at another list does not change what comes next. */
  const [line, setLine] = useState<string[]>([]);
  const list = lists.find((l) => l.id === from);
  const byId = useMemo(() => new Map(files.map((f) => [f.id, f])), [files]);
  const titleOf = (id: string) => tags[id]?.title ?? nameOf(byId.get(id)?.name ?? '');
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  /** By artist and album, then as the files are named, which keeps the order of an album. */
  const library = useMemo(() => {
    const key = (id: string) => (tags[id]?.artist ? `${tags[id].artist} ${tags[id].album ?? ''}` : '\uffff');
    return [...files]
      .sort(
        (a, b) =>
          key(a.id).localeCompare(key(b.id)) || a.name.localeCompare(b.name, undefined, { numeric: true }),
      )
      .map((f) => f.id);
  }, [files, tags]);
  const visible = (list ? list.songs : from === LOVED ? loved : library).filter((id) => {
    const text = `${byId.get(id)?.name} ${Object.values(tags[id] ?? {}).join(' ')}`.toLowerCase();
    return byId.has(id) && words.every((w) => text.includes(w));
  });
  const mixed = useMemo(() => mixUp(line), [line]);
  const queue = (prefs.shuffle ? mixed : line).filter((id) => byId.has(id));
  const song = files.find((f) => f.id === cur);

  // Reads the titles of new files, one after the other.
  useEffect(() => {
    const fresh = files.filter((f) => !tags[f.id]);
    if (!fresh.length) return;
    let over = false;
    void (async () => {
      const found: Record<string, Tags> = {};
      for (const f of fresh) {
        if (over) return;
        const b = await fs.readBlob(f.id).catch(() => null);
        const { title, artist, album } = b ? await readTags(b) : {};
        found[f.id] = { title, artist, album };
      }
      if (!over)
        setTags((t) => ({
          ...Object.fromEntries(Object.entries(t).filter(([id]) => fs.getNode(id))),
          ...found,
        }));
    })();
    return () => {
      over = true;
    };
  }, [files, tags, setTags]);

  const start = async (id: string, songs?: string[]) => {
    try {
      if (songs) setLine(songs);
      const a = el.current!;
      const b = await fs.readBlob(id);
      URL.revokeObjectURL(url.current);
      a.src = url.current = URL.createObjectURL(b);
      a.volume = prefs.volume;
      const art = (await readTags(b)).cover;
      setCover((old) => (URL.revokeObjectURL(old), art ? URL.createObjectURL(art) : ''));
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
      ? visible.length &&
        void start(visible[prefs.shuffle ? Math.floor(Math.random() * visible.length) : 0], visible)
      : el.current!.paused
        ? (audio(), void el.current!.play())
        : el.current!.pause();
  const wanted = win.params.fileId;
  useEffect(() => {
    if (wanted) void start(wanted, library);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wanted]);
  useEffect(() => () => URL.revokeObjectURL(url.current), []);
  useEffect(() => {
    win.setTitle(song && playing ? titleOf(song.id) : 'Music');
    if (!('mediaSession' in navigator) || !song) return;
    navigator.mediaSession.metadata = new MediaMetadata({
      title: titleOf(song.id),
      artist: tags[song.id]?.artist ?? 'BrowserOS',
      album: tags[song.id]?.album ?? '',
      artwork: cover ? [{ src: cover }] : [],
    });
    navigator.mediaSession.setActionHandler('nexttrack', () => skip(1));
    navigator.mediaSession.setActionHandler('previoustrack', () => skip(-1));
  });
  const love = (id: string) => setLoved((l) => (l.includes(id) ? l.filter((x) => x !== id) : [...l, id]));
  const patch = (id: string, f: (songs: string[]) => string[]) =>
    setLists((l) => l.map((x) => (x.id === id ? { ...x, songs: f(x.songs) } : x)));
  const newList = async (songs: string[]) => {
    const name = (await askText({ title: 'New playlist', ok: 'Create' }))?.trim();
    if (!name) return;
    const id = uid();
    setLists((l) => [...l, { id, name, songs }]);
    if (!songs.length) setFrom(id);
  };
  const menu = (e: React.MouseEvent, id: string) => {
    const r = e.currentTarget.getBoundingClientRect();
    const i = list?.songs.indexOf(id) ?? -1;
    const shift = (d: number) =>
      patch(list!.id, (songs) => {
        const n = songs.filter((x) => x !== id);
        n.splice(i + d, 0, id);
        return n;
      });
    openMenu(r.left, r.bottom + 4, [
      {
        label: loved.includes(id) ? 'Remove from favourites' : 'Add to favourites',
        onClick: () => love(id),
      },
      ...lists
        .filter((l) => !l.songs.includes(id))
        .map((l) => ({ label: `Add to “${l.name}”`, onClick: () => patch(l.id, (x) => [...x, id]) })),
      { label: 'New playlist with this', onClick: () => void newList([id]) },
      ...(list
        ? [
            { label: 'Move up', disabled: i < 1, onClick: () => shift(-1) },
            { label: 'Move down', disabled: i === list.songs.length - 1, onClick: () => shift(1) },
            {
              label: 'Take off this playlist',
              onClick: () => patch(list.id, (x) => x.filter((y) => y !== id)),
            },
          ]
        : []),
    ]);
  };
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
          {cover && (
            <img src={cover} alt="" className="size-16 flex-none rounded-ui object-cover @2xl:size-24" />
          )}
          <div className="min-w-0 flex-1">
            <p className="truncate text-xl font-bold">{song ? titleOf(song.id) : 'Nothing playing'}</p>
            {song && tags[song.id]?.artist && <p className="truncate">{tags[song.id].artist}</p>}
            <p className="truncate text-sm opacity-80">
              {(song && tags[song.id]?.album) ||
                `${files.length} track${files.length === 1 ? '' : 's'} in your library`}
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
        <label className="ms-3 flex items-center gap-2 text-muted">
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
        <Button className="ms-2" icon={<Upload size={15} />} onClick={() => input.current?.click()}>
          Add music
        </Button>
      </div>
      {files.length > 0 && (
        <div className="flex flex-none items-center gap-2 border-b border-line p-2">
          <select
            className="field w-auto! max-w-40"
            aria-label="Playlist"
            value={from}
            onChange={(e) => setFrom(e.target.value)}
          >
            <option value={ALL}>All music</option>
            <option value={LOVED}>Favourites</option>
            {lists.map((l) => (
              <option key={l.id} value={l.id}>
                {l.name}
              </option>
            ))}
          </select>
          <Button
            tone="ghost"
            icon={<ListPlus size={16} />}
            aria-label="New playlist"
            title="New playlist"
            onClick={() => void newList([])}
          />
          {list && (
            <Button
              tone="ghost"
              icon={<MoreHorizontal size={16} />}
              aria-label="Playlist options"
              onClick={(e) => {
                const r = e.currentTarget.getBoundingClientRect();
                openMenu(r.left, r.bottom + 4, [
                  {
                    label: 'Rename',
                    onClick: () =>
                      void askText({ title: 'Rename playlist', value: list.name, ok: 'Rename' }).then(
                        (n) =>
                          n?.trim() &&
                          setLists((l) => l.map((x) => (x.id === list.id ? { ...x, name: n.trim() } : x))),
                      ),
                  },
                  {
                    label: 'Delete playlist',
                    danger: true,
                    onClick: () => {
                      deleteWithUndo('music.lists', list.name, () =>
                        setLists((l) => l.filter((x) => x.id !== list.id)),
                      );
                      setFrom(ALL);
                    },
                  },
                ]);
              }}
            />
          )}
          <span className="relative ms-auto min-w-0 flex-1 @2xl:max-w-64">
            <Search size={15} className="absolute top-1/2 start-2.5 -translate-y-1/2 text-muted" />
            <input
              type="search"
              className="field w-full ps-8!"
              aria-label="Search music"
              placeholder="Title, artist or album"
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
          </span>
        </div>
      )}
      <ol className={cx('min-h-0 overflow-y-auto p-2', files.length > 0 && 'flex-1')}>
        {visible.map((id, i) => (
          <li key={id} className="flex items-center">
            <button
              type="button"
              className="row min-w-0 flex-1"
              aria-current={id === cur}
              onClick={() => (id === cur ? toggle() : void start(id, visible))}
            >
              <span className="w-6 flex-none text-end text-xs text-muted tabular-nums">
                {id === cur && playing ? <Volume2 size={14} className="ms-auto text-accent" /> : i + 1}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate">{titleOf(id)}</span>
                {tags[id]?.artist && (
                  <span className="block truncate text-xs text-muted">
                    {[tags[id].artist, tags[id].album].filter(Boolean).join(' · ')}
                  </span>
                )}
              </span>
            </button>
            <Button
              tone="ghost"
              icon={<Heart size={15} className={loved.includes(id) ? 'fill-current text-danger' : ''} />}
              pressed={loved.includes(id)}
              aria-label={`Favourite: ${titleOf(id)}`}
              onClick={() => love(id)}
            />
            <Button
              tone="ghost"
              icon={<MoreHorizontal size={16} />}
              aria-label={`Options for ${titleOf(id)}`}
              onClick={(e) => menu(e, id)}
            />
          </li>
        ))}
        {files.length > 0 && !visible.length && (
          <li className="p-4 text-center text-sm text-muted">
            {words.length
              ? 'Nothing matches your search.'
              : 'This list is empty. Add music to it with the button at the end of a title.'}
          </li>
        )}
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
