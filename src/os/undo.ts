import { getAppData, setAppData } from './appdata';
import { getNode, restore, trash } from './fs';
import { play } from './sound';
import { toast, toastError } from './ui-state';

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
/** Moves files to the Trash and offers to bring them back at once. */
export async function trashWithUndo(ids: string[]): Promise<void> {
  if (!ids.length) return;
  const name = getNode(ids[0])?.name ?? '';
  try {
    await trash(ids);
    play('trash');
    toast(ids.length === 1 ? `“${name.slice(0, 40)}” moved to Trash` : `${ids.length} items moved to Trash`, {
      action: { label: 'Undo', run: () => void restore(ids).catch(toastError) },
    });
  } catch (e) {
    toastError(e);
  }
}
