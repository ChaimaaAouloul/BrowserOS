// i18n: values
import { Circle, Pause, Play, Square } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { captureError, clockText, extFor, stamp, useRecorder, videoType } from '@/lib/recorder';
import { audio, formatBytes, fs, openFile, toast, toastError, useAppData, useFilesOf } from '@/os/sdk';
import { Button, Empty, Switch } from '@/ui';

export default function ScreenRecorder() {
  const [mic, setMic] = useAppData('screen-recorder.mic', false);
  const [sound, setSound] = useAppData('screen-recorder.sound', true);
  const preview = useRef<HTMLVideoElement>(null);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const past = useFilesOf(['video/']).filter((f) => f.name.startsWith('Screen '));
  const rec = useRecorder((blob) => {
    setStream(null);
    void fs.createFile('videos', `Screen ${stamp()}${extFor(blob.type, false)}`, blob).then(
      (n) =>
        toast(`Saved to ${fs.pathString(n.id)}`, {
          tone: 'success',
          action: { label: 'Play', run: () => void openFile(n.id) },
        }),
      toastError,
    );
  });
  useEffect(() => {
    if (preview.current) preview.current.srcObject = stream;
  }, [stream]);
  const start = async () => {
    let screen: MediaStream | undefined;
    try {
      screen = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: 30 }, audio: sound });
      const all = [screen];
      let out = screen;
      if (mic) {
        const voice = await navigator.mediaDevices
          .getUserMedia({ audio: { echoCancellation: true } })
          .catch((e: unknown) => {
            throw captureError(e, 'microphone');
          });
        all.push(voice);
        const a = audio();
        const mix = a.createMediaStreamDestination();
        for (const s of all) if (s.getAudioTracks().length) a.createMediaStreamSource(s).connect(mix);
        out = new MediaStream([...screen.getVideoTracks(), ...mix.stream.getAudioTracks()]);
      }
      // The browser's own "Stop sharing" button ends the recording too.
      screen.getVideoTracks()[0].addEventListener('ended', rec.stop);
      rec.start(out, all, videoType(out));
      setStream(screen);
    } catch (e) {
      screen?.getTracks().forEach((t) => t.stop());
      if ((e as DOMException).name === 'NotAllowedError') toast('Screen sharing was cancelled');
      else toastError(e instanceof Error && !(e instanceof DOMException) ? e : captureError(e, 'screen'));
    }
  };
  if (!('getDisplayMedia' in (navigator.mediaDevices ?? {})))
    return (
      <Empty title="Not available here">
        This browser does not allow web pages to record the screen. Phones usually have a built-in recorder.
      </Empty>
    );
  const idle = rec.state === 'idle';
  return (
    <div className="flex h-full flex-col gap-4 overflow-y-auto p-5">
      <div className="relative grid min-h-44 flex-1 place-items-center overflow-hidden rounded-[calc(var(--radius)*1.4)] bg-[#11191d] text-white">
        {stream ? (
          <video
            ref={preview}
            autoPlay
            muted
            playsInline
            className="absolute inset-0 size-full object-contain"
          />
        ) : (
          <p className="max-w-[34ch] p-4 text-center text-sm text-white/80">
            Your browser will ask which screen, window or tab to record.
          </p>
        )}
        {!idle && (
          <span className="absolute top-3 left-3 flex items-center gap-2 rounded-full bg-black/70 px-3 py-1 text-sm tabular-nums">
            <Circle
              size={10}
              fill="#ff5a4a"
              stroke="none"
              className={rec.state === 'recording' ? 'animate-pulse' : ''}
            />
            {clockText(rec.seconds)}
            {rec.state === 'paused' && ' paused'}
          </span>
        )}
      </div>
      {idle ? (
        <>
          <div>
            <Switch
              label="Computer sound"
              hint="When the browser can capture it"
              checked={sound}
              onChange={setSound}
            />
            <Switch label="Microphone" checked={mic} onChange={setMic} />
          </div>
          <Button
            tone="primary"
            className="min-h-11!"
            icon={<Circle size={14} fill="currentColor" />}
            onClick={() => void start()}
          >
            Start recording
          </Button>
        </>
      ) : (
        <div className="grid grid-cols-2 gap-2">
          <Button
            className="min-h-11!"
            icon={rec.state === 'paused' ? <Play size={16} /> : <Pause size={16} />}
            onClick={rec.pause}
          >
            {rec.state === 'paused' ? 'Resume' : 'Pause'}
          </Button>
          <Button
            tone="danger"
            className="min-h-11!"
            icon={<Square size={14} fill="currentColor" />}
            onClick={rec.stop}
          >
            Stop and save
          </Button>
        </div>
      )}
      {past.length > 0 && idle && (
        <ul className="border-t border-line pt-2">
          {past.slice(0, 5).map((f) => (
            <li key={f.id}>
              <button type="button" className="row" onClick={() => void openFile(f.id)}>
                <Play size={14} />
                <span className="min-w-0 flex-1 truncate">{f.name}</span>
                <span className="text-xs text-muted">{formatBytes(f.size)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
