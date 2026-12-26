import { useEffect, useRef, useState } from 'react';
import { audio, useSettings, useWindow } from '@/os/sdk';
import { master } from './synth';

/** One output per app window, following the system volume. */
export function useOutput(): () => { ctx: AudioContext; to: GainNode } {
  const out = useRef<GainNode | null>(null);
  const volume = useSettings((s) => s.volume);
  useEffect(() => {
    if (out.current) out.current.gain.value = 0.9 * volume;
  }, [volume]);
  useEffect(() => () => out.current?.disconnect(), []);
  return () => {
    const ctx = audio();
    out.current ??= master(ctx, 0.9 * volume);
    return { ctx, to: out.current };
  };
}
/** Step clock scheduled a little ahead on the audio clock, so timing stays tight when the page is busy. */
export function useTransport(
  steps: number,
  stepSeconds: number,
  onStep: (step: number, at: number, ctx: AudioContext, to: AudioNode) => void,
) {
  const [playing, setPlaying] = useState(false);
  const [step, setStep] = useState(-1);
  const output = useOutput();
  const latest = useRef({ steps, stepSeconds, onStep });
  latest.current = { steps, stepSeconds, onStep };
  const { visible } = useWindow();
  const shown = useRef(visible);
  shown.current = visible;
  useEffect(() => {
    if (!playing) return setStep(-1);
    const { ctx, to } = output();
    let next = ctx.currentTime + 0.06;
    let i = 0;
    const queue: [number, number][] = [];
    const h = setInterval(() => {
      // After a long pause of the tab, start again from now instead of playing the backlog.
      if (next < ctx.currentTime - 0.2) next = ctx.currentTime + 0.05;
      while (next < ctx.currentTime + (document.hidden ? 1.2 : 0.14)) {
        const l = latest.current;
        i %= l.steps;
        l.onStep(i, next, ctx, to);
        queue.push([i, next]);
        next += l.stepSeconds;
        i++;
      }
      let now = -1;
      while (queue.length && queue[0][1] <= ctx.currentTime) now = queue.shift()![0];
      if (now >= 0 && shown.current) setStep(now);
    }, 25);
    return () => clearInterval(h);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing]);
  return { playing, step, toggle: () => setPlaying((p) => !p), stop: () => setPlaying(false), output };
}
