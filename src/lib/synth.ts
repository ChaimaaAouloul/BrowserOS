// i18n: list
/** Small synthesizers written for any audio context, so the same code plays live and renders to a file. */
export const NOTE_NAMES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
export const noteName = (midi: number) => NOTE_NAMES[((midi % 12) + 12) % 12] + (Math.floor(midi / 12) - 1);
export const freq = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

export const INSTRUMENTS = [
  'Piano',
  'Electric piano',
  'Organ',
  'Strings',
  'Music box',
  'Bass',
  'Square lead',
] as const;
export type Instrument = (typeof INSTRUMENTS)[number];
interface Voice {
  /** [waveform, frequency multiple, level, detune in cents] */
  osc: [OscillatorType, number, number, number?][];
  attack: number;
  /** Seconds to fall to `sustain`. */
  decay: number;
  sustain: number;
  release: number;
  /** Low-pass, as a multiple of the note. */
  cut?: number;
  level: number;
}
const VOICES: Record<Instrument, Voice> = {
  Piano: {
    osc: [
      ['triangle', 1, 0.75],
      ['sine', 2, 0.28],
      ['sine', 3, 0.12],
      ['sine', 4.02, 0.06],
    ],
    attack: 0.004,
    decay: 1.6,
    sustain: 0.02,
    release: 0.25,
    cut: 9,
    level: 0.5,
  },
  'Electric piano': {
    osc: [
      ['sine', 1, 0.8],
      ['sine', 2, 0.12],
      ['sine', 7, 0.07],
    ],
    attack: 0.005,
    decay: 2,
    sustain: 0.05,
    release: 0.3,
    level: 0.5,
  },
  Organ: {
    osc: [
      ['sine', 1, 0.5],
      ['sine', 2, 0.32],
      ['sine', 3, 0.18],
      ['sine', 4, 0.12],
      ['sine', 0.5, 0.25],
    ],
    attack: 0.02,
    decay: 0.1,
    sustain: 0.9,
    release: 0.08,
    level: 0.32,
  },
  Strings: {
    osc: [
      ['sawtooth', 1, 0.3, -7],
      ['sawtooth', 1, 0.3, 7],
      ['sawtooth', 2, 0.08, 3],
    ],
    attack: 0.16,
    decay: 0.4,
    sustain: 0.75,
    release: 0.45,
    cut: 5,
    level: 0.4,
  },
  'Music box': {
    osc: [
      ['sine', 2, 0.6],
      ['sine', 6.1, 0.18],
      ['sine', 11, 0.06],
    ],
    attack: 0.002,
    decay: 1.1,
    sustain: 0,
    release: 0.7,
    level: 0.42,
  },
  Bass: {
    osc: [
      ['triangle', 1, 0.8],
      ['sawtooth', 1, 0.2],
    ],
    attack: 0.006,
    decay: 0.7,
    sustain: 0.35,
    release: 0.12,
    cut: 5,
    level: 0.65,
  },
  'Square lead': {
    osc: [['square', 1, 0.4]],
    attack: 0.004,
    decay: 0.25,
    sustain: 0.55,
    release: 0.08,
    cut: 10,
    level: 0.32,
  },
};
/** Starts a note and returns the function that releases it. */
export function startNote(
  ctx: BaseAudioContext,
  to: AudioNode,
  inst: Instrument,
  midi: number,
  at = ctx.currentTime,
  vel = 1,
): (end?: number) => void {
  const v = VOICES[inst];
  const f = freq(midi);
  const g = ctx.createGain();
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = Math.min(18000, f * (v.cut ?? 40));
  // Low notes ring longer than high ones.
  const decay = v.decay * Math.min(2, Math.max(0.4, 2 ** ((60 - midi) / 24)));
  const peak = v.level * vel;
  g.gain.setValueAtTime(0, at);
  g.gain.linearRampToValueAtTime(peak, at + v.attack);
  g.gain.setTargetAtTime(peak * v.sustain, at + v.attack, decay / 3);
  g.connect(lp).connect(to);
  const oscs = v.osc.map(([type, mult, level, detune = 0]) => {
    const o = ctx.createOscillator();
    const og = ctx.createGain();
    o.type = type;
    o.frequency.value = f * mult;
    o.detune.value = detune;
    og.gain.value = level;
    o.connect(og).connect(g);
    o.start(at);
    return o;
  });
  let ended = false;
  return (end = ctx.currentTime) => {
    if (ended) return;
    ended = true;
    const t = Math.max(end, at + v.attack);
    g.gain.setTargetAtTime(0, t, v.release / 4);
    oscs.forEach((o) => o.stop(t + v.release * 2));
  };
}

export const DRUMS = ['Kick', 'Snare', 'Closed hat', 'Open hat', 'Clap', 'Tom', 'Rim', 'Cowbell'] as const;
export type Drum = (typeof DRUMS)[number];
const noises = new WeakMap<BaseAudioContext, AudioBuffer>();
function noise(ctx: BaseAudioContext): AudioBufferSourceNode {
  let b = noises.get(ctx);
  if (!b) {
    b = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    noises.set(ctx, b);
  }
  const s = ctx.createBufferSource();
  s.buffer = b;
  s.loop = true;
  return s;
}
export function hit(ctx: BaseAudioContext, to: AudioNode, drum: Drum, at = ctx.currentTime, vel = 1): void {
  const env = (level: number, len: number, delay = 0) => {
    const g = ctx.createGain();
    g.gain.setValueAtTime(level * vel, at + delay);
    g.gain.exponentialRampToValueAtTime(0.0008, at + delay + len);
    g.connect(to);
    return g;
  };
  const tone = (type: OscillatorType, from: number, end: number, len: number, level: number) => {
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(from, at);
    o.frequency.exponentialRampToValueAtTime(end, at + len * 0.6);
    o.connect(env(level, len));
    o.start(at);
    o.stop(at + len + 0.02);
  };
  const hiss = (type: BiquadFilterType, f: number, q: number, len: number, level: number, delay = 0) => {
    const n = noise(ctx);
    const b = ctx.createBiquadFilter();
    b.type = type;
    b.frequency.value = f;
    b.Q.value = q;
    n.connect(b).connect(env(level, len, delay));
    n.start(at + delay, Math.random() * 0.5);
    n.stop(at + delay + len + 0.02);
  };
  if (drum === 'Kick') (tone('sine', 165, 44, 0.42, 1), hiss('lowpass', 1200, 0.7, 0.02, 0.4));
  else if (drum === 'Snare') (tone('triangle', 230, 150, 0.14, 0.5), hiss('highpass', 1500, 0.7, 0.2, 0.55));
  else if (drum === 'Closed hat') hiss('highpass', 8000, 1, 0.055, 0.42);
  else if (drum === 'Open hat') hiss('highpass', 7400, 1, 0.34, 0.36);
  else if (drum === 'Clap')
    [0, 0.012, 0.024].forEach((d, i) => hiss('bandpass', 1400, 1.6, i === 2 ? 0.2 : 0.03, 0.9, d));
  else if (drum === 'Tom') tone('sine', 190, 92, 0.34, 0.8);
  else if (drum === 'Rim') (tone('square', 1700, 1650, 0.03, 0.25), hiss('bandpass', 2600, 4, 0.03, 0.6));
  else (tone('square', 562, 560, 0.24, 0.2), tone('square', 845, 842, 0.24, 0.17));
}

/** Gentle limiter so many voices together do not crackle. */
export function master(ctx: BaseAudioContext, level = 0.8): GainNode {
  const g = ctx.createGain();
  g.gain.value = level;
  const c = ctx.createDynamicsCompressor();
  c.threshold.value = -14;
  c.ratio.value = 6;
  g.connect(c).connect(ctx.destination);
  return g;
}
export async function render(
  seconds: number,
  play: (ctx: OfflineAudioContext, to: AudioNode) => void,
): Promise<Blob> {
  const ctx = new OfflineAudioContext(2, Math.ceil(seconds * 44100), 44100);
  play(ctx, master(ctx));
  return wav(await ctx.startRendering());
}
export function wav(b: AudioBuffer): Blob {
  const ch = Math.min(2, b.numberOfChannels);
  const out = new DataView(new ArrayBuffer(44 + b.length * ch * 2));
  const text = (at: number, s: string) => [...s].forEach((c, i) => out.setUint8(at + i, c.charCodeAt(0)));
  text(0, 'RIFF');
  out.setUint32(4, 36 + b.length * ch * 2, true);
  text(8, 'WAVEfmt ');
  out.setUint32(16, 16, true);
  out.setUint16(20, 1, true);
  out.setUint16(22, ch, true);
  out.setUint32(24, b.sampleRate, true);
  out.setUint32(28, b.sampleRate * ch * 2, true);
  out.setUint16(32, ch * 2, true);
  out.setUint16(34, 16, true);
  text(36, 'data');
  out.setUint32(40, b.length * ch * 2, true);
  const data = Array.from({ length: ch }, (_, i) => b.getChannelData(i));
  for (let i = 0, at = 44; i < b.length; i++)
    for (const d of data) {
      out.setInt16(at, Math.max(-1, Math.min(1, d[i])) * 32767, true);
      at += 2;
    }
  return new Blob([out], { type: 'audio/wav' });
}
