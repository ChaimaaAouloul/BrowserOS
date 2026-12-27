import { useCallback, useSyncExternalStore } from 'react';
import * as db from './db';
import { dropUnsaved, keepUnsaved, readUnsaved, UNSAVED } from './unsaved';

/**
 * Small JSON documents owned by apps (notes, tasks, scores…). Everything is loaded at boot, so reads are
 * synchronous; writes are coalesced and flushed to IndexedDB shortly after, and when the page is hidden.
 */
const cache = new Map<string, unknown>();
const listeners = new Map<string, Set<() => void>>();
const dirty = new Set<string>();
/** Batches that IndexedDB has not confirmed yet. */
const onTheWay = new Set<string[]>();
let kept = false;
let timer: ReturnType<typeof setTimeout> | undefined;
let channel: BroadcastChannel | null = null;
let onError: (e: unknown) => void = () => {};
export const onAppDataError = (f: (e: unknown) => void) => (onError = f);

const emit = (key: string) => listeners.get(key)?.forEach((f) => f());

export async function initAppData(): Promise<void> {
  for (const [k, v] of await db.entries('appdata')) {
    // Keys with @ hold things only this device can use, such as the folder of lib/mirror.
    if (!k.startsWith('@')) cache.set(k, v);
  }
  if (typeof window === 'undefined') return;
  if (typeof BroadcastChannel !== 'undefined') {
    channel = new BroadcastChannel('browseros-appdata');
    channel.onmessage = (e: MessageEvent<[string, unknown][]>) => {
      for (const [k, v] of e.data) {
        cache.set(k, v);
        emit(k);
      }
    };
  }
  const last = readUnsaved();
  for (const [k, v] of last) setAppData(k, v);
  kept = last.length > 0;
  // A tab that closed while this one is open leaves its last changes to this one.
  addEventListener('storage', (e) => {
    if (e.key !== UNSAVED || !e.newValue) return;
    const items = readUnsaved(e.newValue, true);
    for (const [k, v] of items) setAppData(k, v);
    kept ||= items.length > 0;
  });
  const leave = (closing: boolean) => {
    const keys = new Set([...dirty, ...[...onTheWay].flat()]);
    if (keys.size) {
      keepUnsaved(
        [...keys].map((k) => [k, cache.get(k)]),
        closing,
      );
      kept = true;
    }
    void flush();
  };
  addEventListener('pagehide', () => leave(true));
  document.addEventListener('visibilitychange', () => document.hidden && leave(false));
}

export async function flush(): Promise<void> {
  clearTimeout(timer);
  timer = undefined;
  if (!dirty.size) return;
  const batch = [...dirty].map((k): [string, unknown] => [k, cache.get(k)]);
  dirty.clear();
  const keys = batch.map(([k]) => k);
  onTheWay.add(keys);
  try {
    await db.write(batch.map(([k, v]) => ({ store: 'appdata', put: [k, v] })));
    onTheWay.delete(keys);
    if (kept && !dirty.size && !onTheWay.size) {
      dropUnsaved();
      kept = false;
    }
    channel?.postMessage(batch);
  } catch (e) {
    onTheWay.delete(keys);
    for (const k of keys) dirty.add(k);
    onError(e);
  }
}

export const getAppData = <T>(key: string, initial: T): T =>
  cache.has(key) ? (cache.get(key) as T) : initial;

export function setAppData<T>(key: string, value: T): void {
  cache.set(key, value);
  dirty.add(key);
  emit(key);
  timer ??= setTimeout(() => void flush(), 250);
}

export const allAppData = () => Object.fromEntries(cache);
export function forgetAppData(): void {
  cache.clear();
  dirty.clear();
  onTheWay.clear();
  dropUnsaved();
  kept = false;
  clearTimeout(timer);
  timer = undefined;
}

/** `useState` that survives reloads and stays in sync between windows and tabs. `key` must start with the app id. */
export function useAppData<T>(key: string, initial: T): [T, (v: T | ((prev: T) => T)) => void] {
  const subscribe = useCallback(
    (f: () => void) => {
      if (!listeners.has(key)) listeners.set(key, new Set());
      listeners.get(key)!.add(f);
      return () => void listeners.get(key)?.delete(f);
    },
    [key],
  );
  // Remember the first `initial` in the cache so its identity is stable across renders.
  if (!cache.has(key)) cache.set(key, initial);
  const value = useSyncExternalStore(subscribe, () => (cache.has(key) ? (cache.get(key) as T) : initial));
  const set = useCallback(
    (v: T | ((prev: T) => T)) =>
      setAppData(key, typeof v === 'function' ? (v as (p: T) => T)(cache.get(key) as T) : v),
    [key],
  );
  return [value, set];
}
