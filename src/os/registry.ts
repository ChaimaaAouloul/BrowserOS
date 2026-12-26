import { APPS } from '@/apps';
import { trackLaunch } from './achievements';
import { getNode, type FsNode } from './fs';
import { accepts } from './mime';
import { play } from './sound';
import type { AppManifest, LaunchParams } from './types';
import { toast } from './ui-state';
import { openWindow } from './wm';

export { APPS };
const BY_ID = new Map(APPS.map((a) => [a.id, a]));
export const appById = (id: string): AppManifest | undefined => BY_ID.get(id);

export function launch(id: string, params: LaunchParams = {}): string | null {
  const app = BY_ID.get(id);
  if (!app) return null;
  play('open');
  trackLaunch(id);
  return openWindow(app, params);
}

export const appsFor = (n: FsNode): AppManifest[] =>
  n.kind === 'dir'
    ? []
    : APPS.filter((a) => a.opens && accepts(a.opens, n.name, n.mime)).sort(
        (a, b) => Number(!!b.viewer) - Number(!!a.viewer),
      );

export function openFile(id: string, withApp?: string): void {
  const n = getNode(id);
  if (!n) return;
  if (n.kind === 'dir') return void launch(n.id === 'trash' ? 'trash' : 'files', { folderId: n.id });
  const app = withApp ?? appsFor(n)[0]?.id;
  if (app) launch(app, { fileId: id });
  else toast(`No app can open “${n.name}” yet. You can still download it from Files.`);
}

export function searchApps(q: string): AppManifest[] {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return APPS;
  const score = (a: AppManifest) => {
    const name = a.name.toLowerCase();
    const all = `${name} ${a.category} ${a.keywords ?? ''} ${a.description}`.toLowerCase();
    if (!words.every((w) => all.includes(w))) return 0;
    return name.startsWith(words[0])
      ? 4
      : name.includes(words[0])
        ? 3
        : (a.keywords ?? '').includes(words[0])
          ? 2
          : 1;
  };
  return APPS.map((a) => [score(a), a] as const)
    .filter(([s]) => s)
    .sort((a, b) => b[0] - a[0] || a[1].name.localeCompare(b[1].name))
    .map(([, a]) => a);
}
