import { audio } from '@/os/sound';
import { settings } from '@/os/settings';

/** Alarm bell. Plays even when interface sounds are off, because the user asked for the alarm. */
export function chime(): void {
  try {
    const a = audio();
    const vol = Math.max(0.25, settings().volume);
    for (let i = 0; i < 3; i++)
      for (const [f, d] of [
        [880, 0],
        [1108.7, 0.16],
        [1318.5, 0.32],
      ]) {
        const t = a.currentTime + i * 0.95 + d;
        const o = a.createOscillator();
        const g = a.createGain();
        o.frequency.value = f;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.3 * vol, t + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.55);
        o.connect(g).connect(a.destination);
        o.start(t);
        o.stop(t + 0.6);
      }
  } catch {
    /* No audio device. */
  }
}
