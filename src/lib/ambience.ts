// i18n: list
import { useEffect } from 'react';
import { create } from 'zustand';
import { audio } from '@/os/sdk';
import { getAppData, setAppData } from '@/os/appdata';

/** Nature sounds built from filtered noise: nothing to download, no loop to notice. */
export const SOUNDS = [
  'Rain',
  'Thunder',
  'Wind',
  'Waves',
  'Stream',
  'Fire',
  'Birds',
  'Crickets',
  'Train',
  'Fan',
] as const;
export type Sound = (typeof SOUNDS)[number];
export const MIXES: Record<string, Partial<Record<Sound, number>>> = {
  'Storm at home': { Rain: 0.75, Thunder: 0.7, Fire: 0.45 },
  Forest: { Birds: 0.6, Wind: 0.35, Stream: 0.5 },
  'Night train': { Train: 0.7, Rain: 0.35 },
  Beach: { Waves: 0.8, Wind: 0.25 },
  Campfire: { Fire: 0.75, Crickets: 0.45, Wind: 0.15 },
  'Steady noise': { Fan: 0.8 },
};
interface Voice {
  gain: GainNode;
  stop: () => void;
}
interface State {
  levels: Partial<Record<Sound, number>>;
  master: number;
  playing: boolean;
  /** Time at which the sound fades out, or null. */
  until: number | null;
}
const KEY = 'ambience';
export const useAmbience = create<State>(() => ({ levels: {}, master: 0.7, playing: false, until: null }));
let loaded = false;
const live = new Map<Sound, Voice>();
let out: GainNode | null = null;
let users = 0;

type Kind = 'white' | 'pink' | 'brown';
const buffers = new Map<Kind, AudioBuffer>();
function noise(c: AudioContext, kind: Kind): AudioBufferSourceNode {
  let b = buffers.get(kind);
  if (!b || b.sampleRate !== c.sampleRate) {
    const n = c.sampleRate * 8;
    b = c.createBuffer(2, n, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = b.getChannelData(ch);
      let [b0, b1, b2, last] = [0, 0, 0, 0];
      for (let i = 0; i < n; i++) {
        const w = Math.random() * 2 - 1;
        if (kind === 'white') d[i] = w * 0.5;
        else if (kind === 'pink') {
          b0 = 0.99765 * b0 + w * 0.099046;
          b1 = 0.963 * b1 + w * 0.2965164;
          b2 = 0.57 * b2 + w * 1.0526913;
          d[i] = (b0 + b1 + b2 + w * 0.1848) * 0.14;
        } else d[i] = (last = (last + 0.02 * w) / 1.02) * 3;
      }
      // Blend the end into the start, so the loop has no click.
      const f = Math.floor(c.sampleRate / 4);
      for (let i = 0; i < f; i++) d[i] = d[i] * Math.sqrt(i / f) + d[n - f + i] * Math.sqrt(1 - i / f);
    }
    buffers.set(kind, b);
  }
  const s = c.createBufferSource();
  s.buffer = b;
  s.loop = true;
  s.loopEnd = b.duration - 0.25;
  return s;
}
const filter = (c: AudioContext, type: BiquadFilterType, f: number, q = 0.7) => {
  const n = c.createBiquadFilter();
  n.type = type;
  n.frequency.value = f;
  n.Q.value = q;
  return n;
};
function build(c: AudioContext, s: Sound): Voice {
  const gain = c.createGain();
  const nodes: AudioScheduledSourceNode[] = [];
  let timer = 0;
  let dead = false;
  const bed = (kind: Kind, level: number, ...fs: BiquadFilterNode[]) => {
    const n = noise(c, kind);
    const g = c.createGain();
    g.gain.value = level;
    let at: AudioNode = n;
    for (const f of fs) at = at.connect(f);
    at.connect(g).connect(gain);
    n.start(0, Math.random() * 6);
    nodes.push(n);
    return g;
  };
  const wobble = (p: AudioParam, hz: number, depth: number) => {
    const o = c.createOscillator();
    const g = c.createGain();
    o.frequency.value = hz;
    g.gain.value = depth;
    o.connect(g).connect(p);
    o.start();
    nodes.push(o);
  };
  /** Runs `f` again and again with a pause of min to max seconds. */
  const often = (min: number, max: number, f: (t: number) => void) => {
    const next = () => {
      if (dead) return;
      f(c.currentTime + 0.03);
      timer = window.setTimeout(next, (min + Math.random() * (max - min)) * 1000);
    };
    timer = window.setTimeout(next, min * 500);
  };
  const burst = (t: number, kind: Kind, f: BiquadFilterNode, level: number, attack: number, len: number) => {
    const n = noise(c, kind);
    const g = c.createGain();
    const pan = c.createStereoPanner();
    pan.pan.value = Math.random() * 1.2 - 0.6;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(level, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + len);
    n.connect(f).connect(g).connect(pan).connect(gain);
    n.start(t, Math.random() * 6);
    n.stop(t + attack + len + 0.05);
  };
  const chirp = (t: number, from: number, to: number, len: number, level: number, pan: number) => {
    const o = c.createOscillator();
    const g = c.createGain();
    const p = c.createStereoPanner();
    p.pan.value = pan;
    o.frequency.setValueAtTime(from, t);
    o.frequency.exponentialRampToValueAtTime(to, t + len);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(level, t + len * 0.25);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(g).connect(p).connect(gain);
    o.start(t);
    o.stop(t + len + 0.02);
  };
  switch (s) {
    case 'Rain':
      bed('white', 0.16, filter(c, 'highpass', 900), filter(c, 'lowpass', 7000));
      bed('pink', 0.25, filter(c, 'lowpass', 700));
      often(0.03, 0.16, (t) =>
        burst(
          t,
          'white',
          filter(c, 'bandpass', 1500 + Math.random() * 4000, 6),
          0.12 + Math.random() * 0.2,
          0.002,
          0.03,
        ),
      );
      break;
    case 'Thunder':
      often(9, 28, (t) => {
        burst(
          t,
          'brown',
          filter(c, 'lowpass', 160 + Math.random() * 120),
          1.6,
          0.15 + Math.random() * 0.5,
          4 + Math.random() * 3,
        );
        burst(t + 0.5, 'brown', filter(c, 'lowpass', 90), 1.2, 0.9, 3.5);
      });
      break;
    case 'Wind': {
      const f = filter(c, 'bandpass', 420, 1.4);
      const g = bed('pink', 0.8, f);
      wobble(f.frequency, 0.07, 170);
      wobble(f.frequency, 0.19, 70);
      wobble(g.gain, 0.11, 0.35);
      break;
    }
    case 'Waves': {
      const f = filter(c, 'lowpass', 700);
      const g = bed('pink', 0.55, f);
      wobble(g.gain, 0.1, 0.42);
      wobble(f.frequency, 0.1, 420);
      bed('brown', 0.25, filter(c, 'lowpass', 200));
      break;
    }
    case 'Stream': {
      const f = filter(c, 'bandpass', 1100, 0.8);
      bed('pink', 0.55, f);
      wobble(f.frequency, 1.7, 160);
      wobble(f.frequency, 0.43, 220);
      often(0.05, 0.25, (t) => {
        const k = 500 + Math.random() * 900;
        chirp(t, k, k * 1.5, 0.05 + Math.random() * 0.05, 0.05, Math.random() - 0.5);
      });
      break;
    }
    case 'Fire':
      bed('brown', 0.45, filter(c, 'lowpass', 380));
      bed('pink', 0.08, filter(c, 'bandpass', 1200));
      often(0.04, 0.5, (t) =>
        burst(
          t,
          'white',
          filter(c, 'bandpass', 900 + Math.random() * 3500, 3),
          0.2 + Math.random() * 0.7,
          0.001,
          0.012 + Math.random() * 0.04,
        ),
      );
      break;
    case 'Birds':
      often(0.6, 3.4, (t) => {
        const k = 2200 + Math.random() * 2400;
        const n = 2 + Math.floor(Math.random() * 5);
        const up = Math.random() < 0.5;
        const pan = Math.random() * 1.6 - 0.8;
        for (let i = 0; i < n; i++)
          chirp(t + i * 0.13, k * (up ? 1 : 1.35), k * (up ? 1.35 : 1), 0.09, 0.09, pan);
      });
      break;
    case 'Crickets':
      often(0.55, 0.8, (t) => {
        for (let i = 0; i < 4; i++) chirp(t + i * 0.045, 4300, 4450, 0.035, 0.05, -0.4);
        if (Math.random() < 0.6)
          for (let i = 0; i < 3; i++) chirp(t + 0.3 + i * 0.05, 3800, 3900, 0.04, 0.035, 0.6);
      });
      break;
    case 'Train':
      bed('brown', 0.6, filter(c, 'lowpass', 260));
      often(1.05, 1.1, (t) => {
        for (const d of [0, 0.13]) burst(t + d, 'brown', filter(c, 'bandpass', 210, 2), 1.1, 0.005, 0.11);
      });
      break;
    case 'Fan':
      bed('brown', 0.5, filter(c, 'lowpass', 900));
      bed('pink', 0.12, filter(c, 'bandpass', 320, 3));
  }
  return {
    gain,
    stop: () => {
      dead = true;
      clearTimeout(timer);
      gain.gain.setTargetAtTime(0, c.currentTime, 0.15);
      setTimeout(() => {
        for (const n of nodes) n.stop();
        gain.disconnect();
      }, 900);
    },
  };
}
function sync(): void {
  const s = useAmbience.getState();
  const on = s.playing ? SOUNDS.filter((k) => (s.levels[k] ?? 0) > 0) : [];
  for (const [k, v] of live)
    if (!on.includes(k)) {
      v.stop();
      live.delete(k);
    }
  if (!on.length) return;
  const c = audio();
  if (!out || out.context !== c) {
    out = c.createGain();
    out.connect(c.destination);
  }
  out.gain.setTargetAtTime(s.master, c.currentTime, 0.1);
  for (const k of on) {
    let v = live.get(k);
    if (!v) {
      v = build(c, k);
      v.gain.gain.value = 0;
      v.gain.connect(out);
      live.set(k, v);
    }
    // Loudness is felt in ratios, so the slider is squared.
    v.gain.gain.setTargetAtTime(s.levels[k]! ** 2, c.currentTime, 0.2);
  }
}
export function setAmbience(p: Partial<State>): void {
  useAmbience.setState(p);
  const { levels, master } = useAmbience.getState();
  setAppData(KEY, { levels, master });
  sync();
}
export const setLevel = (s: Sound, v: number) => {
  const st = useAmbience.getState();
  setAmbience({ levels: { ...st.levels, [s]: v }, playing: st.playing || v > 0 });
};
/** Keeps the sounds alive while an app that uses them is open, and handles the sleep timer. */
export function useAmbiencePlayer(): State {
  useEffect(() => {
    if (!loaded) {
      loaded = true;
      const d = getAppData<Partial<State>>(KEY, {});
      useAmbience.setState({ levels: d.levels ?? {}, master: d.master ?? 0.7 });
    }
    users++;
    const h = setInterval(() => {
      const { until } = useAmbience.getState();
      if (until && Date.now() >= until) setAmbience({ playing: false, until: null });
    }, 1000);
    return () => {
      clearInterval(h);
      if (--users === 0) setAmbience({ playing: false, until: null });
    };
  }, []);
  return useAmbience();
}
