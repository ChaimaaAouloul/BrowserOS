import {
  AudioWaveform,
  Bird,
  Bug,
  CloudLightning,
  CloudRain,
  Droplets,
  Fan,
  Flame,
  Pause,
  Play,
  TrainFront,
  Waves,
  Wind,
} from 'lucide-react';
import { cx, useNow } from '@/os/sdk';
import { setAmbience, setLevel, SOUNDS, useAmbiencePlayer, type Sound } from '@/lib/ambience';
import { Button, Slider } from '@/ui';

const ICONS: Record<Sound, typeof Bird> = {
  Rain: CloudRain,
  Thunder: CloudLightning,
  Wind,
  Waves,
  Stream: Droplets,
  Fire: Flame,
  Birds: Bird,
  Crickets: Bug,
  Train: TrainFront,
  Fan,
};
const MIXES: Record<string, Partial<Record<Sound, number>>> = {
  'Storm at home': { Rain: 0.75, Thunder: 0.7, Fire: 0.45 },
  Forest: { Birds: 0.6, Wind: 0.35, Stream: 0.5 },
  'Night train': { Train: 0.7, Rain: 0.35 },
  Beach: { Waves: 0.8, Wind: 0.25 },
  Campfire: { Fire: 0.75, Crickets: 0.45, Wind: 0.15 },
  'Steady noise': { Fan: 0.8 },
};
export default function Ambient() {
  const s = useAmbiencePlayer();
  const now = useNow(s.until ? 1000 : 60000).getTime();
  const left = s.until ? Math.max(0, Math.ceil((s.until - now) / 60000)) : 0;
  const any = SOUNDS.some((k) => (s.levels[k] ?? 0) > 0);
  return (
    <div className="flex h-full flex-col">
      <div className="flex flex-none flex-wrap gap-1.5 p-4 pb-0" role="group" aria-label="Ready-made mixes">
        {Object.entries(MIXES).map(([k, v]) => (
          <Button
            key={k}
            pressed={SOUNDS.every((x) => (s.levels[x] ?? 0) === (v[x] ?? 0))}
            onClick={() => setAmbience({ levels: v, playing: true })}
          >
            {k}
          </Button>
        ))}
      </div>
      <ul className="grid min-h-0 flex-1 auto-rows-min grid-cols-2 gap-2 overflow-y-auto p-4 @xl:grid-cols-3 @3xl:grid-cols-5">
        {SOUNDS.map((k) => {
          const v = s.levels[k] ?? 0;
          const Icon = ICONS[k] ?? AudioWaveform;
          return (
            <li
              key={k}
              className={cx('grid gap-2 rounded-ui p-3', v ? 'bg-accent text-on-accent' : 'bg-sunken')}
            >
              <button
                aria-pressed={v > 0}
                className="grid justify-items-center gap-2 pt-2"
                onClick={() => setLevel(k, v ? 0 : 0.6)}
              >
                <Icon size={30} strokeWidth={1.6} />
                <span className="font-semibold">{k}</span>
              </button>
              <input
                type="range"
                className={cx('w-full', v ? 'accent-(--color-on-accent)' : 'accent-(--color-accent)')}
                aria-label={`${k} volume`}
                min={0}
                max={1}
                step={0.05}
                value={v}
                onChange={(e) => setLevel(k, Number(e.target.value))}
              />
            </li>
          );
        })}
      </ul>
      <footer className="flex flex-none flex-wrap items-center gap-x-5 gap-y-2 border-t border-line bg-sunken p-3">
        <Button
          tone="primary"
          className="min-h-11! px-5"
          icon={s.playing ? <Pause size={17} /> : <Play size={17} />}
          disabled={!any}
          onClick={() => setAmbience({ playing: !s.playing, until: null })}
        >
          {s.playing ? 'Pause' : 'Play'}
        </Button>
        <div className="min-w-36 flex-1">
          <Slider
            label="Volume"
            min={0}
            max={1}
            step={0.05}
            value={s.master}
            onChange={(master) => setAmbience({ master })}
            format={(v) => `${Math.round(v * 100)}%`}
          />
        </div>
        <label className="flex items-center gap-2 text-sm">
          Stop after
          <select
            className="field w-auto!"
            value={s.until ? 'on' : ''}
            onChange={(e) =>
              setAmbience({ until: e.target.value ? Date.now() + Number(e.target.value) * 60000 : null })
            }
          >
            <option value="">Never</option>
            {s.until && <option value="on">{left} min left</option>}
            {[15, 30, 60, 120].map((m) => (
              <option key={m} value={m}>
                {m} min
              </option>
            ))}
          </select>
        </label>
      </footer>
    </div>
  );
}
