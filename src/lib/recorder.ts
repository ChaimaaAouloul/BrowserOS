// i18n: all
import { useEffect, useRef, useState } from 'react';
import { toastError } from '@/os/sdk';

export type RecState = 'idle' | 'recording' | 'paused';
const best = (types: string[]) =>
  typeof MediaRecorder === 'undefined' ? '' : (types.find((t) => MediaRecorder.isTypeSupported(t)) ?? '');
/** Firefox never finishes a recording that promises a sound codec but has no sound track. */
export const videoType = (stream: MediaStream) => {
  const opus = stream.getAudioTracks().length ? ',opus' : '';
  return best([`video/webm;codecs=vp9${opus}`, `video/webm;codecs=vp8${opus}`, 'video/webm', 'video/mp4']);
};
export const audioType = () => best(['audio/webm;codecs=opus', 'audio/ogg;codecs=opus', 'audio/mp4']);
export const extFor = (type: string, audio: boolean) =>
  type.includes('mp4')
    ? audio
      ? '.m4a'
      : '.mp4'
    : type.includes('ogg')
      ? '.ogg'
      : audio
        ? '.weba'
        : '.webm';

/** Friendly words for the errors browsers give when capture is refused. */
export function captureError(e: unknown, what: string): Error {
  const n = (e as DOMException).name;
  if (n === 'NotAllowedError')
    return new Error(
      `Access to the ${what} was not allowed. You can change it in your browser's site settings.`,
    );
  if (n === 'NotFoundError') return new Error(`No ${what} was found on this device.`);
  if (n === 'NotReadableError') return new Error(`The ${what} is already in use by another program.`);
  return new Error(`The ${what} could not be used on this device.`);
}

/** MediaRecorder with a clock that stops while paused. Tracks are released when finished or closed. */
export function useRecorder(onDone: (blob: Blob, seconds: number, closed: boolean) => void) {
  const [state, setState] = useState<RecState>('idle');
  const [seconds, setSeconds] = useState(0);
  const rec = useRef<MediaRecorder | null>(null);
  const streams = useRef<MediaStream[]>([]);
  const clock = useRef({ sum: 0, from: 0 });
  const done = useRef(onDone);
  done.current = onDone;
  const closed = useRef(false);
  const elapsed = () =>
    clock.current.sum + (clock.current.from ? (performance.now() - clock.current.from) / 1000 : 0);
  const free = () => {
    streams.current.forEach((s) => s.getTracks().forEach((t) => t.stop()));
    streams.current = [];
  };
  useEffect(() => {
    if (state !== 'recording') return;
    const h = setInterval(() => setSeconds(elapsed()), 200);
    return () => clearInterval(h);
  }, [state]);
  useEffect(() => {
    closed.current = false;
    return () => {
      // Closing the window keeps what was recorded: the recorder still hands it over.
      closed.current = true;
      if (rec.current && rec.current.state !== 'inactive') rec.current.stop();
      else free();
    };
  }, []);
  const start = (stream: MediaStream, all: MediaStream[], type: string) => {
    const parts: Blob[] = [];
    const r = new MediaRecorder(stream, type ? { mimeType: type } : undefined);
    rec.current = r;
    streams.current = all;
    r.ondataavailable = (e) => e.data.size && parts.push(e.data);
    r.onerror = () => toastError(new Error('Recording stopped because of a device error.'));
    r.onstop = () => {
      const s = elapsed();
      clock.current = { sum: 0, from: 0 };
      free();
      setState('idle');
      setSeconds(0);
      const t = (r.mimeType || type).split(';')[0];
      if (parts.length) done.current(new Blob(parts, { type: t }), s, closed.current);
    };
    r.start(1000);
    clock.current = { sum: 0, from: performance.now() };
    setSeconds(0);
    setState('recording');
  };
  const pause = () => {
    const r = rec.current;
    if (r?.state === 'recording') {
      r.pause();
      clock.current = { sum: elapsed(), from: 0 };
      setState('paused');
    } else if (r?.state === 'paused') {
      r.resume();
      clock.current.from = performance.now();
      setState('recording');
    }
  };
  const stop = () => rec.current?.state !== 'inactive' && rec.current?.stop();
  return { state, seconds, start, pause, stop };
}
export const clockText = (s: number) =>
  `${s >= 3600 ? `${Math.floor(s / 3600)}:` : ''}${String(Math.floor(s / 60) % 60).padStart(s >= 3600 ? 2 : 1, '0')}:${String(Math.floor(s) % 60).padStart(2, '0')}`;
export const stamp = () => {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}.${p(d.getMinutes())}.${p(d.getSeconds())}`;
};
