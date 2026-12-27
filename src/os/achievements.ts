// i18n: all
import { getAppData, setAppData } from './appdata';
import { notify } from './ui-state';

export interface Achievement {
  id: string;
  name: string;
  how: string;
  secret?: boolean;
}
/** Local, optional, and never sent anywhere. */
export const ACHIEVEMENTS: Achievement[] = [
  { id: 'first-app', name: 'Hello, world', how: 'Open your first app' },
  { id: 'explorer', name: 'Curious', how: 'Open 10 different apps' },
  { id: 'cartographer', name: 'Cartographer', how: 'Open 40 different apps' },
  { id: 'multitask', name: 'Juggler', how: 'Have 6 windows open at once' },
  { id: 'decorator', name: 'Interior designer', how: 'Try 5 different themes' },
  { id: 'saver', name: 'Archivist', how: 'Create a full backup' },
  { id: 'night-owl', name: 'Night owl', how: 'Use BrowserOS between 2 and 4 in the morning', secret: true },
  { id: 'time-traveller', name: 'Time traveller', how: 'Run Solitaire on Retro 95', secret: true },
  { id: 'konami', name: 'Old school', how: 'Enter the famous code on the desktop', secret: true },
  { id: 'champion', name: 'Champion', how: 'Win a game against the computer' },
  { id: 'artist', name: 'Artist', how: 'Save a drawing' },
  { id: 'gardener', name: 'Green thumb', how: 'Grow a plant to full bloom' },
];

export const unlocked = () => getAppData<Record<string, number>>('achievements', {});
export function unlock(id: string): void {
  const got = unlocked();
  const a = ACHIEVEMENTS.find((x) => x.id === id);
  if (!a || got[id]) return;
  setAppData('achievements', { ...got, [id]: Date.now() });
  notify({ title: `Achievement: ${a.name}`, body: a.how, appId: 'achievements', tone: 'success' });
}
export function trackLaunch(id: string): void {
  const seen = getAppData<string[]>('achievements.apps', []);
  if (!seen.includes(id)) setAppData('achievements.apps', [...seen, id]);
  const n = new Set([...seen, id]).size;
  if (n >= 1) unlock('first-app');
  if (n >= 10) unlock('explorer');
  if (n >= 40) unlock('cartographer');
  const h = new Date().getHours();
  if (h >= 2 && h < 4) unlock('night-owl');
  if (id === 'solitaire' && document.documentElement.dataset.theme === 'retro95') unlock('time-traveller');
}

/** Local best scores. Higher is better unless `low` is set. */
export function submitScore(game: string, score: number, low = false): boolean {
  const all = getAppData<Record<string, number>>('scores', {});
  const best = all[game];
  if (best !== undefined && (low ? score >= best : score <= best)) return false;
  setAppData('scores', { ...all, [game]: score });
  return true;
}
