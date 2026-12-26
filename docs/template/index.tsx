import { Plus } from 'lucide-react';
import { useAppData, useShortcut } from '@/os/sdk';
import { Button, Toolbar } from '@/ui';

/** Copy this folder to src/apps/<your-id>, then add it to src/apps/index.ts. */
export default function Counter() {
  // Saved on the device under this key, included in backups.
  const [count, setCount] = useAppData('counter.value', 0);
  useShortcut('enter', () => setCount(count + 1));
  return (
    <div className="flex h-full flex-col">
      <Toolbar>
        <Button onClick={() => setCount(0)} disabled={!count}>
          Reset
        </Button>
      </Toolbar>
      <div className="grid flex-1 place-content-center justify-items-center gap-4">
        <p role="status" className="text-7xl font-light tabular-nums">
          {count}
        </p>
        <Button tone="primary" icon={<Plus size={16} />} onClick={() => setCount(count + 1)}>
          Count
        </Button>
      </div>
    </div>
  );
}
