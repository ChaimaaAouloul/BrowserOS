import { tr } from '@/i18n';
import {
  Camera,
  Captions,
  Maximize,
  Pause,
  PictureInPicture2,
  Play,
  SkipBack,
  SkipForward,
  Upload,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import {
  canvasBlob,
  clamp,
  cx,
  fs,
  pickOne,
  toast,
  toastError,
  useAppData,
  useFilesOf,
  useFileUrl,
  useWindow,
} from '@/os/sdk';
import { clockText } from '@/lib/recorder';
import { Button, Empty } from '@/ui';
import { srtToVtt, subsFor } from './subs';

const subsUrl = (text: string) => URL.createObjectURL(new Blob([srtToVtt(text)], { type: 'text/vtt' }));
const RATES = [0.5, 0.75, 1, 1.25, 1.5, 2];
export default function Video() {
  const win = useWindow();
  const files = useFilesOf(['video/']);
  const [cur, setCur] = useState<string | null>(win.params.fileId ?? null);
  const [seen, setSeen] = useAppData<Record<string, number>>('video.seen', {});
  const [prefs, setPrefs] = useAppData('video.prefs', { volume: 0.9, rate: 1 });
  const [on, setOn] = useState(false);
  const [t, setT] = useState(0);
  const [len, setLen] = useState(0);
  const [idle, setIdle] = useState(false);
  const [subs, setSubs] = useState<string | null>(null);
  const [broken, setBroken] = useState(false);
  const el = useRef<HTMLVideoElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const url = useFileUrl(cur);
  const file = files.find((f) => f.id === cur);
  useEffect(() => {
    if (win.params.fileId) setCur(win.params.fileId);
  }, [win.params.fileId]);
  const title = file?.name.replace(/\.\w+$/, '') ?? tr('Video Player');
  const setTitle = win.setTitle;
  useEffect(() => setTitle(title), [title, setTitle]);
  useEffect(() => {
    setSubs(null);
    setBroken(false);
    // Subtitles named like the film, in the same folder, come along: "Trip.srt" or "Trip.fr.vtt".
    const film = cur ? fs.getNode(cur) : undefined;
    const beside = film && subsFor(film, fs.listDir(film.parentId!));
    if (!beside) return;
    let on = true;
    fs.readText(beside.id).then((t) => on && setSubs(subsUrl(t)), toastError);
    return () => void (on = false);
  }, [cur]);
  useEffect(() => () => void (subs && URL.revokeObjectURL(subs)), [subs]);
  useEffect(() => {
    if (!on) return setIdle(false);
    const h = setTimeout(() => setIdle(true), 2600);
    return () => clearTimeout(h);
  }, [on, t === 0, idle]); // eslint-disable-line react-hooks/exhaustive-deps
  const keep = () => {
    const v = el.current;
    if (!v || !cur || !Number.isFinite(v.duration)) return;
    // Near the end counts as finished: start over next time.
    const at = v.duration - v.currentTime < 8 ? 0 : Math.floor(v.currentTime);
    setSeen((s) => ({ ...s, [cur]: at }));
  };
  const toggle = () => {
    const v = el.current;
    if (v) void (v.paused ? v.play().catch(() => {}) : v.pause());
  };
  const seek = (d: number) => {
    const v = el.current;
    if (v) v.currentTime = Math.max(0, Math.min(v.duration || 0, v.currentTime + d));
  };
  const setVolume = (volume: number) => {
    setPrefs({ ...prefs, volume });
    if (el.current) el.current.volume = volume;
  };
  const full = () => {
    const film = el.current as (HTMLVideoElement & { webkitEnterFullscreen?: () => void }) | null;
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
    // The iPhone only knows a full screen for the film itself.
    else if ('requestFullscreen' in Element.prototype) void box.current!.requestFullscreen().catch(() => {});
    else film?.webkitEnterFullscreen?.();
  };
  const hop = (d: number) => {
    const i = files.findIndex((f) => f.id === cur);
    if (files.length) setCur(files[(i + d + files.length) % files.length].id);
  };
  const add = (
    <>
      <input
        ref={input}
        type="file"
        accept="video/*"
        multiple
        hidden
        onChange={(e) => {
          void fs
            .importFiles([...(e.target.files ?? [])], 'videos')
            .then((n) => n[0] && setCur(n[0].id), toastError);
          e.target.value = '';
        }}
      />
      <Button
        icon={<Upload size={16} />}
        tone={files.length ? 'plain' : 'primary'}
        onClick={() => input.current!.click()}
      >
        Add videos
      </Button>
    </>
  );
  if (!cur || !file)
    return (
      <div className="flex h-full flex-col">
        {files.length ? (
          <>
            <div className="flex flex-none items-center justify-between border-b border-line bg-sunken p-2 ps-4">
              <h2 className="font-semibold">Your videos</h2>
              {add}
            </div>
            <ul className="min-h-0 flex-1 overflow-y-auto p-2">
              {files.map((f) => (
                <li key={f.id}>
                  <button
                    className="flex min-h-12 w-full items-center gap-3 rounded-ui px-3 text-start hover:bg-tint"
                    onClick={() => setCur(f.id)}
                  >
                    <Play size={16} className="flex-none text-accent" />
                    <span className="min-w-0 flex-1 truncate">{f.name}</span>
                    {seen[f.id] > 0 && (
                      <span className="text-sm text-muted tabular-nums">at {clockText(seen[f.id])}</span>
                    )}
                  </button>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <Empty title="No videos yet">Videos you add stay on this device. {add}</Empty>
        )}
      </div>
    );
  const hidden = on && idle;
  return (
    <div
      ref={box}
      className={cx('relative h-full overflow-hidden bg-black text-white', hidden && 'cursor-none')}
      onPointerMove={() => setIdle(false)}
      onKeyDown={(e) => {
        if ((e.target as HTMLElement).tagName === 'SELECT' || (e.target as HTMLElement).tagName === 'INPUT')
          return;
        setIdle(false);
        if (e.key === ' ' && (e.target as HTMLElement).tagName !== 'BUTTON') (e.preventDefault(), toggle());
        if (e.key === 'ArrowLeft') seek(-5);
        if (e.key === 'ArrowRight') seek(5);
        const louder = { ArrowUp: 0.1, ArrowDown: -0.1 }[e.key];
        if (louder) (e.preventDefault(), setVolume(clamp(prefs.volume + louder, 0, 1)));
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        if (e.key.toLowerCase() === 'm') setVolume(prefs.volume ? 0 : 0.9);
        if (e.key.toLowerCase() === 'f') full();
      }}
    >
      {url && (
        <video
          key={url}
          ref={el}
          src={url}
          tabIndex={0}
          aria-label={title}
          className="size-full outline-none"
          playsInline
          autoPlay
          onClick={toggle}
          onPlay={() => setOn(true)}
          onPause={() => (setOn(false), keep())}
          onEnded={() => files.length > 1 && hop(1)}
          onTimeUpdate={(e) => {
            const now = e.currentTarget.currentTime;
            setT(now);
            // Now and then, because a window that closes has no time to say where it was.
            if (on && Math.abs(now - (seen[cur] ?? 0)) >= 5) keep();
          }}
          onLoadedMetadata={(e) => {
            const v = e.currentTarget;
            setLen(v.duration);
            v.volume = prefs.volume;
            v.playbackRate = prefs.rate;
            if (seen[cur]) v.currentTime = seen[cur];
          }}
          onDurationChange={(e) => setLen(e.currentTarget.duration)}
          onError={() => setBroken(true)}
        >
          {subs && <track key={subs} kind="subtitles" src={subs} label="Subtitles" default />}
        </video>
      )}
      {broken && (
        <div
          role="alert"
          className="absolute inset-0 grid place-content-center justify-items-center gap-2 bg-black p-6 text-center"
        >
          <p className="text-lg font-semibold">This browser cannot play this video</p>
          <p className="text-sm opacity-80">MP4 (H.264) and WebM work in most browsers.</p>
        </div>
      )}
      <div
        className={cx(
          'absolute inset-x-0 bottom-0 bg-black/75 p-3 transition-opacity duration-200 focus-within:opacity-100',
          hidden && 'opacity-0',
        )}
      >
        <input
          type="range"
          aria-label="Position"
          aria-valuetext={`${clockText(t)} of ${clockText(len)}`}
          className="w-full accent-white"
          min={0}
          max={Number.isFinite(len) ? len : 0}
          step={0.1}
          value={t}
          onChange={(e) => el.current && (el.current.currentTime = Number(e.target.value))}
        />
        <div className="flex flex-wrap items-center gap-1 [&_button]:text-white [&_button:hover]:bg-white/15">
          <Button
            tone="ghost"
            icon={<SkipBack size={17} />}
            aria-label="Previous video"
            disabled={files.length < 2}
            onClick={() => hop(-1)}
          />
          <Button
            tone="ghost"
            icon={on ? <Pause size={20} /> : <Play size={20} />}
            aria-label={on ? 'Pause' : 'Play'}
            onClick={toggle}
          />
          <Button
            tone="ghost"
            icon={<SkipForward size={17} />}
            aria-label="Next video"
            disabled={files.length < 2}
            onClick={() => hop(1)}
          />
          <span className="px-2 text-sm tabular-nums">
            {clockText(t)} / {Number.isFinite(len) ? clockText(len) : '--:--'}
          </span>
          <Button
            tone="ghost"
            icon={prefs.volume ? <Volume2 size={17} /> : <VolumeX size={17} />}
            aria-label={prefs.volume ? 'Mute' : 'Unmute'}
            title={prefs.volume ? 'Mute (M)' : 'Unmute (M)'}
            onClick={() => setVolume(prefs.volume ? 0 : 0.9)}
          />
          <input
            type="range"
            aria-label="Volume"
            className="w-20 accent-white"
            min={0}
            max={1}
            step={0.05}
            value={prefs.volume}
            onChange={(e) => setVolume(Number(e.target.value))}
          />
          <span className="flex-1" />
          <Button tone="ghost" onClick={() => (keep(), setCur(null))}>
            Library
          </Button>
          <select
            aria-label="Speed"
            className="h-8 rounded-ui bg-white/15 px-2 text-sm [&_option]:text-black"
            value={prefs.rate}
            onChange={(e) => {
              const rate = Number(e.target.value);
              setPrefs({ ...prefs, rate });
              if (el.current) el.current.playbackRate = rate;
            }}
          >
            {RATES.map((r) => (
              <option key={r} value={r}>
                {r}×
              </option>
            ))}
          </select>
          <Button
            tone="ghost"
            pressed={!!subs}
            icon={<Captions size={17} />}
            aria-label={subs ? 'Remove subtitles' : 'Add subtitles'}
            title={subs ? 'Remove subtitles' : 'Add subtitles (.srt or .vtt)'}
            onClick={async () => {
              if (subs) return setSubs(null);
              const n = await pickOne(['.srt', '.vtt']);
              if (!n) return;
              setSubs(subsUrl(await fs.readText(n.id)));
            }}
          />
          <Button
            tone="ghost"
            icon={<Camera size={17} />}
            aria-label="Save this frame"
            title="Save this frame"
            onClick={async () => {
              const v = el.current!;
              const c = document.createElement('canvas');
              c.width = v.videoWidth;
              c.height = v.videoHeight;
              c.getContext('2d')!.drawImage(v, 0, 0);
              try {
                await fs.createFile(
                  'pictures',
                  `${title} ${clockText(t).replace(/:/g, '.')}.png`,
                  await canvasBlob(c),
                );
                toast('Saved to Pictures');
              } catch (e) {
                toastError(e);
              }
            }}
          />
          {document.pictureInPictureEnabled && (
            <Button
              tone="ghost"
              icon={<PictureInPicture2 size={17} />}
              aria-label="Picture in picture"
              title="Picture in picture"
              onClick={() =>
                (document.pictureInPictureElement
                  ? document.exitPictureInPicture()
                  : el.current!.requestPictureInPicture()
                ).catch(toastError)
              }
            />
          )}
          <Button
            tone="ghost"
            icon={<Maximize size={17} />}
            aria-label="Full screen"
            title="Full screen (F)"
            onClick={full}
          />
        </div>
      </div>
    </div>
  );
}
