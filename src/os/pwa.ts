import { toast } from './ui-state';

export function registerServiceWorker(): void {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  // Without a controller this page came straight from the network, so it is already the newest one.
  const fresh = !navigator.serviceWorker.controller;
  void import('virtual:pwa-register').then(
    ({ registerSW }) => {
      const update = registerSW({
        onNeedRefresh: () =>
          !fresh &&
          toast('A new version of BrowserOS is ready', {
            action: { label: 'Update now', run: () => void update(true) },
          }),
        onOfflineReady: () => toast('Ready to work offline'),
      });
    },
    () => {},
  );
}
