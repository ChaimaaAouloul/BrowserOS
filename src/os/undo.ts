import { getAppData, setAppData } from './appdata';
import { toast } from './ui-state';

interface Item {
  id: string;
}
/** Puts back what went from `before` to `after`, and leaves alone what changed since. */
export function putBack<T extends Item>(now: T[], before: T[], after: T[]): T[] {
  const out = [...now];
  before.forEach((old, i) => {
    if (after.includes(old)) return;
    const at = out.findIndex((x) => x.id === old.id);
    if (at >= 0) out[at] = old;
    else out.splice(Math.min(i, out.length), 0, old);
  });
  return out;
}
/** Deletes something from a list of app data and offers to bring it back. */
export function deleteWithUndo(key: string, name: string, act: () => void): void {
  const before = getAppData<Item[]>(key, []);
  act();
  const after = getAppData<Item[]>(key, []);
  toast(name ? `“${name.slice(0, 40)}” deleted` : 'Deleted', {
    action: {
      label: 'Undo',
      run: () => setAppData(key, putBack(getAppData<Item[]>(key, []), before, after)),
    },
  });
}
