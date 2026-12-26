import { settings } from './settings';

let ctx: AudioContext | null = null;
/** One shared AudioContext. Call from a user gesture. */
export function audio(): AudioContext {
  ctx ??= new AudioContext();
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

type Cue = 'open' | 'close' | 'notify' | 'error' | 'trash' | 'win' | 'tap';
// [frequency Hz, start s, length s, gain]
const CUES: Record<Cue, [number, number, number, number][]> = {
  open: [
    [523, 0, 0.09, 0.5],
    [784, 0.05, 0.14, 0.5],
  ],
  close: [
    [659, 0, 0.08, 0.4],
    [440, 0.05, 0.12, 0.4],
  ],
  notify: [
    [880, 0, 0.16, 0.5],
    [1175, 0.11, 0.3, 0.45],
  ],
  error: [
    [220, 0, 0.12, 0.6],
    [196, 0.13, 0.2, 0.6],
  ],
  trash: [
    [330, 0, 0.05, 0.4],
    [247, 0.04, 0.07, 0.4],
    [185, 0.09, 0.09, 0.4],
  ],
  win: [
    [523, 0, 0.12, 0.5],
    [659, 0.1, 0.12, 0.5],
    [784, 0.2, 0.12, 0.5],
    [1047, 0.3, 0.4, 0.5],
  ],
  tap: [[700, 0, 0.03, 0.3]],
};

export function play(cue: Cue): void {
  const s = settings();
  if (!s.sounds || s.volume === 0) return;
  try {
    const a = audio();
    const retro =
      document.documentElement.dataset.chrome === 'bevel' ||
      document.documentElement.dataset.chrome === 'pixel';
    for (const [f, at, len, g] of CUES[cue]) {
      const o = a.createOscillator();
      const v = a.createGain();
      o.type = retro ? 'square' : 'sine';
      o.frequency.value = f;
      const t = a.currentTime + at;
      const peak = g * s.volume * (retro ? 0.12 : 0.35);
      v.gain.setValueAtTime(0, t);
      v.gain.linearRampToValueAtTime(peak, t + 0.008);
      v.gain.exponentialRampToValueAtTime(0.0001, t + len);
      o.connect(v).connect(a.destination);
      o.start(t);
      o.stop(t + len + 0.02);
    }
  } catch {
    /* No audio device: stay silent. */
  }
}
