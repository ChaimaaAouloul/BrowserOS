/** Minimal promise wrapper around IndexedDB, with an in-memory fallback for private modes that block it. */
export type StoreName = 'nodes' | 'blobs' | 'appdata';
const STORES: StoreName[] = ['nodes', 'blobs', 'appdata'];

let handle: IDBDatabase | null = null;
let memory: Record<StoreName, Map<string, unknown>> | null = null;

/** Safari's private windows refuse Blobs in IndexedDB. Their bytes are stored there instead. */
let plainBlobs = false;
interface Packed {
  packed: ArrayBuffer;
  type: string;
}
const isPacked = (v: unknown): v is Packed => (v as Packed | undefined)?.packed instanceof ArrayBuffer;
const canStoreBlobs = (d: IDBDatabase) =>
  new Promise<boolean>((ok) => {
    const tx = d.transaction('blobs', 'readwrite');
    tx.onabort = () => ok(false);
    tx.oncomplete = () => ok(true);
    try {
      tx.objectStore('blobs').put(new Blob(['1']), '__probe');
      tx.objectStore('blobs').delete('__probe');
    } catch {
      tx.abort();
    }
  });

const PROBED = 'browseros.blobs';
/** The probe writes to the disk, so its good answer is remembered. A private window starts without it. */
async function blobsWork(d: IDBDatabase): Promise<boolean> {
  try {
    if (localStorage.getItem(PROBED)) return true;
  } catch {
    return canStoreBlobs(d);
  }
  const ok = await canStoreBlobs(d);
  if (ok) localStorage.setItem(PROBED, '1');
  return ok;
}

export const isEphemeral = () => memory !== null;

const wrap = <T>(r: IDBRequest<T>) =>
  new Promise<T>((ok, no) => {
    r.onsuccess = () => ok(r.result);
    r.onerror = () => no(r.error);
  });

export async function openDb(name = 'browseros'): Promise<void> {
  try {
    const req = indexedDB.open(name, 1);
    req.onupgradeneeded = () => {
      for (const s of STORES) if (!req.result.objectStoreNames.contains(s)) req.result.createObjectStore(s);
    };
    handle = await wrap(req);
    handle.onversionchange = () => handle?.close();
    plainBlobs = !(await blobsWork(handle));
  } catch {
    memory = { nodes: new Map(), blobs: new Map(), appdata: new Map() };
  }
}

export type Op =
  | { store: StoreName; put: [string, unknown] }
  | { store: StoreName; del: string }
  | { store: StoreName; clear: true };

/** Apply several writes atomically: either every one lands or none does. */
export async function write(ops: Op[]): Promise<void> {
  if (!ops.length) return;
  if (memory) {
    for (const o of ops) {
      if ('put' in o) memory[o.store].set(o.put[0], o.put[1]);
      else if ('del' in o) memory[o.store].delete(o.del);
      else memory[o.store].clear();
    }
    return;
  }
  if (plainBlobs)
    ops = await Promise.all(
      ops.map(async (o) =>
        'put' in o && o.put[1] instanceof Blob
          ? {
              ...o,
              put: [o.put[0], { packed: await o.put[1].arrayBuffer(), type: o.put[1].type }] as [
                string,
                Packed,
              ],
            }
          : o,
      ),
    );
  const tx = handle!.transaction([...new Set(ops.map((o) => o.store))], 'readwrite');
  const done = new Promise<void>((ok, no) => {
    tx.oncomplete = () => ok();
    tx.onerror = () => no(tx.error);
    tx.onabort = () => no(tx.error ?? new Error('Storage write was aborted'));
  });
  for (const o of ops) {
    const s = tx.objectStore(o.store);
    if ('put' in o) s.put(o.put[1], o.put[0]);
    else if ('del' in o) s.delete(o.del);
    else s.clear();
  }
  return done;
}

export async function get<T>(store: StoreName, key: string): Promise<T | undefined> {
  if (memory) return memory[store].get(key) as T | undefined;
  const v: unknown = await wrap(handle!.transaction(store).objectStore(store).get(key));
  return (isPacked(v) ? new Blob([v.packed], { type: v.type }) : v) as T | undefined;
}

export async function entries<T>(store: StoreName): Promise<[string, T][]> {
  if (memory) return [...memory[store]] as [string, T][];
  const s = handle!.transaction(store).objectStore(store);
  const [keys, values] = await Promise.all([wrap(s.getAllKeys()), wrap(s.getAll())]);
  return keys.map((k, i) => [String(k), values[i] as T]);
}
