import { Timer, X } from 'lucide-react';
import { clockText, leftOf, newTimer, useTimers } from '@/lib/timers';
import { play, useNow } from '@/os/sdk';
import { Button } from '@/ui';

/** Starts a timer of the Clock for one step; it rings in any app, and several can run together. */
export function StepTimer({ minutes, label }: { minutes: number; label: string }) {
  const [timers, setTimers] = useTimers();
  useNow(500);
  const mine = timers.find((t) => t.endsAt && t.label === label);
  const drop = () => setTimers((l) => l.filter((t) => t.label !== label));
  if (mine)
    return (
      <span className="flex items-center gap-2">
        <span role="timer" className="text-2xl font-semibold tabular-nums">
          {clockText(leftOf(mine))}
        </span>
        <Button tone="ghost" icon={<X size={16} />} aria-label="Stop the timer" onClick={drop} />
      </span>
    );
  if (!minutes) return null;
  return (
    <Button
      icon={<Timer size={16} />}
      className="min-h-12!"
      onClick={() => {
        play('tap');
        setTimers((l) => [...l.filter((t) => t.label !== label), newTimer(minutes * 60, label)]);
      }}
    >
      {`Start ${minutes} min`}
    </Button>
  );
}
