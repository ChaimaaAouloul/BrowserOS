import { AlarmClock } from 'lucide-react';
import { useAppData, useNow } from '@/os/sdk';
import { Button } from '@/ui';
import { RINGING, type Ringing as Ring, type Snoozed } from './services';

/** Stays on top while an alarm or a timer rings, in every open tab. */
export function Ringing() {
  const [r, setR] = useAppData<Ring | null>(RINGING, null);
  const [, setSnoozed] = useAppData<Snoozed[]>('clock.snoozed', []);
  const now = useNow(1000);
  if (!r || r.until <= now.getTime()) return null;
  return (
    <div
      role="alertdialog"
      aria-label={r.title}
      aria-describedby="ringing"
      className="fixed inset-x-3 top-14 z-[9999] mx-auto grid max-w-sm gap-3 rounded-ui border border-line bg-surface p-4 text-fg shadow-2xl"
    >
      <div className="flex items-center gap-3">
        <AlarmClock size={28} className="flex-none text-accent" />
        <div className="min-w-0">
          <p className="text-lg font-semibold">{r.title}</p>
          <p id="ringing" className="wrap-anywhere text-muted">
            {r.body}
          </p>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Button
          className="min-h-11!"
          onClick={() => {
            setSnoozed((l) => [...l, { title: r.title, body: r.body, at: Date.now() + 300_000 }]);
            setR(null);
          }}
        >
          5 more minutes
        </Button>
        <Button tone="primary" className="min-h-11!" onClick={() => setR(null)}>
          Stop
        </Button>
      </div>
    </div>
  );
}
