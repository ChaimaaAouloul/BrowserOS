// i18n: list
import { Mic, Pause, Pencil, Play, Square, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { audioType, captureError, clockText, extFor, stamp, useRecorder } from '@/lib/recorder';
import {
  askText,
  audio,
  formatBytes,
  fs,
  splitName,
  toast,
  toastError,
  trashWithUndo,
  useAppData,
  useCanvasSize,
  useFilesOf,
  useFileUrl,
  useFrame,
} from '@/os/sdk';
import { Button, Empty } from '@/ui';

export default function VoiceRecorder() {
  const files = useFilesOf(['audio/']).filter((f) => f.name.startsWith('Voice'));
  const [lengths, setLengths] = useAppData<Record<string, number>>('voice-recorder.lengths', {});
  const [playing, setPlaying] = useState<string | null>(null);
  const url = useFileUrl(playing);
  const player = useRef<HTMLAudioElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const analyser = useRef<AnalyserNode | null>(null);
  const levels = useRef<number[]>([]);
  const size = useCanvasSize(canvas);
  const rec = useRecorder((blob, seconds, closed) => {
    analyser.current = null;
    // Chrome writes audio in a .webm container; mark it as audio so other apps recognise it.
    const b = new Blob([blob], { type: blob.type.startsWith('audio/') ? blob.type : 'audio/webm' });
    fs.createFile('music', `Voice ${stamp()}${extFor(b.type, true)}`, b).then((n) => {
      setLengths((l) => ({ ...l, [n.id]: seconds }));
      if (closed) toast(`Saved to ${fs.pathString(n.id)}`, { tone: 'success' });
    }, toastError);
  });
  const start = async () => {
    try {
      const s = await navigator.mediaDevices.getUserMedia({ audio: true });
      const a = audio();
      const an = a.createAnalyser();
      an.fftSize = 1024;
      a.createMediaStreamSource(s).connect(an);
      analyser.current = an;
      levels.current = [];
      player.current?.pause();
      rec.start(s, [s], audioType());
    } catch (e) {
      toastError(captureError(e, 'microphone'));
    }
  };
  const acc = useRef(0);
  useFrame((dt) => {
    const c = canvas.current;
    if (!c || !size.w) return;
    acc.current += dt;
    if (analyser.current && rec.state === 'recording' && acc.current > 0.045) {
      acc.current = 0;
      const d = new Float32Array(analyser.current.fftSize);
      analyser.current.getFloatTimeDomainData(d);
      levels.current.push(Math.min(1, Math.sqrt(d.reduce((s, v) => s + v * v, 0) / d.length) * 4));
    }
    c.width = size.w * size.dpr;
    c.height = size.h * size.dpr;
    const g = c.getContext('2d')!;
    g.scale(size.dpr, size.dpr);
    const css = getComputedStyle(c);
    g.fillStyle = css.getPropertyValue(rec.state === 'idle' ? '--line' : '--accent');
    const n = Math.ceil(size.w / 5);
    const l = levels.current.slice(-n);
    for (let i = 0; i < n; i++) {
      const v = l[l.length - n + i] ?? 0;
      const h = Math.max(3, v * (size.h - 10));
      g.beginPath();
      g.roundRect(i * 5, (size.h - h) / 2, 3, h, 1.5);
      g.fill();
    }
  });
  useEffect(() => {
    if (url) void player.current?.play().catch(() => {});
  }, [url]);
  const idle = rec.state === 'idle';
  return (
    <div className="flex h-full flex-col">
      <div className="grid justify-items-center gap-3 bg-sunken p-5">
        <div className="h-24 w-full">
          <canvas ref={canvas} aria-hidden className="block size-full" />
        </div>
        <p role="timer" className="text-4xl font-light tabular-nums">
          {clockText(rec.seconds)}
        </p>
        <div className="flex items-center gap-3">
          {idle ? (
            <button
              type="button"
              aria-label="Record"
              className="grid size-16 place-items-center rounded-full bg-[#c5382b] text-white active:scale-95"
              onClick={() => void start()}
            >
              <Mic size={26} />
            </button>
          ) : (
            <>
              <Button
                className="min-h-12! w-28"
                icon={rec.state === 'paused' ? <Play size={16} /> : <Pause size={16} />}
                onClick={rec.pause}
              >
                {rec.state === 'paused' ? 'Resume' : 'Pause'}
              </Button>
              <button
                type="button"
                aria-label="Stop and save"
                className="grid size-16 place-items-center rounded-full bg-[#c5382b] text-white active:scale-95"
                onClick={rec.stop}
              >
                <Square size={22} fill="currentColor" />
              </button>
            </>
          )}
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-2">
        {files.length ? (
          <ul>
            {files.map((f) => (
              <li key={f.id} className="flex items-center gap-1 rounded-ui pe-1 hover:bg-sunken">
                <button
                  type="button"
                  className="row hover:bg-transparent!"
                  onClick={() => setPlaying(playing === f.id ? null : f.id)}
                >
                  {playing === f.id ? <Square size={15} /> : <Play size={15} />}
                  <span className="min-w-0 flex-1 truncate">{splitName(f.name)[0]}</span>
                  <span className="text-xs text-muted tabular-nums">
                    {lengths[f.id] ? clockText(lengths[f.id]) : formatBytes(f.size)}
                  </span>
                </button>
                <Button
                  tone="ghost"
                  aria-label={`Rename ${f.name}`}
                  icon={<Pencil size={14} />}
                  onClick={() => {
                    const [b, ext] = splitName(f.name);
                    void askText({
                      title: 'Rename recording',
                      value: b.replace(/^Voice /, ''),
                      ok: 'Rename',
                    }).then((n) => void (n && fs.rename(f.id, `Voice ${n}${ext}`).catch(toastError)));
                  }}
                />
                <Button
                  tone="ghost"
                  aria-label={`Delete ${f.name}`}
                  icon={<Trash2 size={14} />}
                  onClick={() => void trashWithUndo([f.id])}
                />
              </li>
            ))}
          </ul>
        ) : (
          <Empty title="No recordings yet">Your recordings stay on this device, in the Music folder.</Empty>
        )}
      </div>
      {url && (
        <audio
          ref={player}
          src={url}
          controls
          aria-label="Recording"
          className="m-2 w-[calc(100%-1rem)]"
          onEnded={() => setPlaying(null)}
        />
      )}
    </div>
  );
}
