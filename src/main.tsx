import '@fontsource-variable/onest/index.css';
import '@fontsource/vt323/latin-400.css';
import '@fontsource/vt323/latin-ext-400.css';
import '@fontsource-variable/pixelify-sans/index.css';
import '@fontsource-variable/nunito/index.css';
import '@fontsource/chakra-petch/latin-400.css';
import '@fontsource/chakra-petch/latin-600.css';
import '@fontsource/chakra-petch/latin-ext-400.css';
import '@fontsource-variable/space-grotesk/index.css';
import './styles/index.css';
import { createRoot } from 'react-dom/client';
import { initAppData } from './os/appdata';
import { get, openDb } from './os/db';
import { initFs } from './os/fs';
import { appById, launch } from './os/registry';
import { lookFromHash, setSettings, settings } from './os/settings';
import { seedFiles } from './os/seed';
import { askConfirm } from './os/ui-state';
import { restoreSession, ready } from './os/wm';
import { registerServiceWorker } from './os/pwa';
import { Desktop } from './shell/Desktop';

async function boot() {
  await openDb();
  const [fresh] = await Promise.all([initFs(), initAppData()]);
  restoreSession((id) => !!appById(id), settings().restoreSession);
  createRoot(document.getElementById('root')!).render(<Desktop />);
  if (fresh) void seedFiles();
  // Ask the browser not to evict our data under storage pressure.
  void navigator.storage?.persist?.().catch(() => {});
  registerServiceWorker();
  if (await get('appdata', '@folder')) void import('./lib/mirror').then((m) => m.startMirror());

  const shared = lookFromHash(location.hash);
  if (location.hash.startsWith('#look=')) history.replaceState(null, '', location.pathname + location.search);
  if (shared) {
    const ok = await askConfirm({
      title: `Use the shared desktop “${shared.name}”?`,
      body: 'It changes your theme, wallpaper, dock and widgets. Your files and app data are not affected.',
      ok: 'Use it',
      cancel: 'Keep mine',
    });
    if (ok) setSettings({ ...shared.look, onboarded: true });
  }
  const app = new URLSearchParams(location.search).get('app');
  if (app) {
    await ready;
    launch(app);
  }
}
void boot();
