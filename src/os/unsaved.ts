/**
 * A safety copy for changes that may not reach IndexedDB: a browser does not wait for a slow disk when a
 * tab closes. localStorage writes at once, so what is still on its way goes there and is read at the next start.
 */
export const UNSAVED = 'browseros.unsaved';
const LIMIT = 2_000_000;

/** Only plain JSON comes back as it was. */
export function isPlain(v: unknown): boolean {
  if (v === null || typeof v === 'string' || typeof v === 'boolean') return true;
  if (typeof v === 'number') return Number.isFinite(v);
  if (Array.isArray(v)) return v.every(isPlain);
  if (typeof v !== 'object' || Object.getPrototypeOf(v) !== Object.prototype) return false;
  return Object.values(v).every((x) => x === undefined || isPlain(x));
}
/** `closing` tells other open tabs that they have to save it. */
export function keepUnsaved(batch: [string, unknown][], closing: boolean): void {
  try {
    const parts: string[] = [];
    let size = 0;
    for (const e of batch.filter(([, v]) => isPlain(v)).map((x) => JSON.stringify(x))) {
      if ((size += e.length) > LIMIT) size -= e.length;
      else parts.push(e);
    }
    if (parts.length) localStorage.setItem(UNSAVED, `{"closing":${closing},"items":[${parts.join()}]}`);
  } catch {
    // Full or blocked: the normal way of saving still runs.
  }
}
export function readUnsaved(text?: string, onlyClosing = false): [string, unknown][] {
  try {
    const all = JSON.parse(text ?? localStorage.getItem(UNSAVED) ?? 'null') as {
      closing?: boolean;
      items?: unknown;
    } | null;
    const l = all?.items;
    return Array.isArray(l) && (all!.closing || !onlyClosing)
      ? l.filter(
          (x): x is [string, unknown] => Array.isArray(x) && x.length === 2 && typeof x[0] === 'string',
        )
      : [];
  } catch {
    return [];
  }
}
export function dropUnsaved(): void {
  try {
    localStorage.removeItem(UNSAVED);
  } catch {
    // Nothing was kept then.
  }
}
