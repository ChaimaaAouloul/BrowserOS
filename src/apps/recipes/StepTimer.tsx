import { Timer, X } from 'lucide-react';
import { play, useAppData, useNow } from '@/os/sdk';
import type { Countdown } from '@/shell/services';
import { Button } from '@/ui';

/** Starts the timer of the Clock for one step; it rings in any app. */
export function StepTimer({ minutes, label }: { minutes: number; label: string }) {
  const [t, setT] = useAppData<Countdown | null>('clock.timer', null);
  useNow(500);
  const running = t?.endsAt && t.label === label;
  if (running) {
    const left = Math.max(0, Math.ceil((t.endsAt! - Date.now()) / 1000));
    const time = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
    return (
      <span className="flex items-center gap-2">
        <span role="timer" className="text-2xl font-semibold tabular-nums">
          {time}
        </span>
        <Button tone="ghost" icon={<X size={16} />} aria-label="Stop the timer" onClick={() => setT(null)} />
      </span>
    );
  }
  if (!minutes) return null;
  return (
    <Button
      icon={<Timer size={16} />}
      className="min-h-12!"
      onClick={() => {
        play('tap');
        const total = minutes * 60;
        setT({ total, left: total, endsAt: Date.now() + total * 1000, label });
      }}
    >
      {`Start ${minutes} min`}
    </Button>
  );
}
