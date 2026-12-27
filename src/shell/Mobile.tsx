// i18n: values
import { useMemo } from 'react';
import { appById, APPS, launch } from '@/os/registry';
import { useNow } from '@/os/sdk';
import { useSettings } from '@/os/settings';
import { togglePanel } from '@/os/ui-state';
import { AppIcon } from '@/ui';
import { appMenu } from './Bar';

/** Phone home screen: big clock, then your apps, within thumb reach. */
export function MobileHome() {
  const s = useSettings();
  const now = useNow(1000);
  const main = useMemo(() => {
    const first = [...new Set([...s.pinned, ...s.desktopApps])].filter((id) => appById(id));
    const more = ['calculator', 'clock', 'gallery', 'g2048', 'world', 'pet', 'shopping', 'piano'].filter(
      (id) => appById(id) && !first.includes(id),
    );
    return [...first, ...more].slice(0, 20);
  }, [s.pinned, s.desktopApps]);
  const shadow = { textShadow: '0 1px 10px rgb(0 0 0 / .55), 0 0 2px rgb(0 0 0 / .5)' };
  return (
    <div className="absolute inset-0 bottom-[calc(3.25rem+env(safe-area-inset-bottom))] flex flex-col overflow-y-auto px-4 pt-[max(2.5rem,env(safe-area-inset-top))] pb-4 text-white">
      <div className="mb-8 px-2" style={shadow}>
        <p className="text-6xl leading-none font-light tabular-nums">
          {now.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', hour12: s.hour12 })}
        </p>
        <p className="mt-2 text-lg">
          {now.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}
        </p>
      </div>
      <div className="mt-auto grid grid-cols-4 gap-x-1 gap-y-3">
        {main.map((id) => (
          <button
            type="button"
            key={id}
            className="grid content-start justify-items-center gap-1.5 text-center text-xs leading-tight font-medium"
            style={shadow}
            onClick={() => launch(id)}
            onContextMenu={(e) => {
              e.preventDefault();
              appMenu(id, e.clientX, e.clientY);
            }}
          >
            <AppIcon id={id} size={56} className="shadow-lg" />
            <span className="line-clamp-2">{appById(id)!.name}</span>
          </button>
        ))}
      </div>
      <button
        type="button"
        className="panel mx-auto mt-5 min-h-11 shrink-0 rounded-full px-6 text-sm font-semibold"
        onClick={() => togglePanel('launcher')}
      >
        All {APPS.length} apps
      </button>
    </div>
  );
}
