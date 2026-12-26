import { toast } from './ui-state';

export function registerServiceWorker(): void {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  void import('virtual:pwa-register').then(
    ({ registerSW }) => {
      const update = registerSW({
        onNeedRefresh: () =>
          toast('A new version of BrowserOS is ready', {
            action: { label: 'Update now', run: () => void update(true) },
          }),
        onOfflineReady: () => toast('Ready to work offline'),
      });
    },
    () => {},
  );
}
