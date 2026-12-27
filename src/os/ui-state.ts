import type { ReactNode } from 'react';
import { create } from 'zustand';
import { uid } from './util';

/* ---------- Menus ---------- */
export type MenuItem =
  | '-'
  | {
      label: string;
      icon?: ReactNode;
      hint?: string;
      onClick?: () => void;
      disabled?: boolean;
      danger?: boolean;
      checked?: boolean;
      sub?: MenuItem[];
    };
interface MenuState {
  x: number;
  y: number;
  items: MenuItem[];
}

/* ---------- Dialogs ---------- */
export type DialogSpec =
  | {
      id: string;
      kind: 'confirm';
      title: string;
      body?: string;
      ok: string;
      cancel?: string;
      danger?: boolean;
      extra?: string;
      /** Nothing to decide: one button. */
      only?: boolean;
      done: (v: unknown) => void;
    }
  | {
      id: string;
      kind: 'prompt';
      title: string;
      body?: string;
      value: string;
      ok: string;
      done: (v: unknown) => void;
    }
  | {
      id: string;
      kind: 'open';
      title: string;
      accept?: string[];
      multiple?: boolean;
      done: (v: unknown) => void;
    }
  | { id: string; kind: 'save'; title: string; name: string; folderId: string; done: (v: unknown) => void };

/* ---------- Notifications ---------- */
export interface Notice {
  id: string;
  title: string;
  body?: string;
  appId?: string;
  time: number;
  tone?: 'info' | 'success' | 'error';
  /** Toasts only: shown briefly and not kept in the notification center. */
  transient?: boolean;
  action?: { label: string; run: () => void };
}

interface Ui {
  menu: MenuState | null;
  dialogs: DialogSpec[];
  toasts: Notice[];
  notices: Notice[];
  panel: 'launcher' | 'search' | 'quick' | 'notices' | 'overview' | null;
  dnd: boolean;
}
export const useUi = create<Ui>(() => ({
  menu: null,
  dialogs: [],
  toasts: [],
  notices: [],
  panel: null,
  dnd: false,
}));
const set = useUi.setState;

export const openMenu = (x: number, y: number, items: MenuItem[]) => set({ menu: { x, y, items } });
export const closeMenu = () => useUi.getState().menu && set({ menu: null });
export const openPanel = (panel: Ui['panel']) => set({ panel });
export const togglePanel = (panel: Ui['panel']) => set((s) => ({ panel: s.panel === panel ? null : panel }));

type WithoutPlumbing<T> = T extends unknown ? Omit<T, 'id' | 'done'> : never;
function ask<T>(spec: WithoutPlumbing<DialogSpec>): Promise<T> {
  return new Promise((resolve) => {
    const id = uid();
    const done = (v: unknown) => {
      set((s) => ({ dialogs: s.dialogs.filter((d) => d.id !== id) }));
      resolve(v as T);
    };
    set((s) => ({ dialogs: [...s.dialogs, { ...spec, id, done } as DialogSpec] }));
  });
}
/** Resolves true, false, or "extra" when the optional third button is pressed. */
export const askConfirm = (o: {
  title: string;
  body?: string;
  ok?: string;
  cancel?: string;
  danger?: boolean;
  extra?: string;
}) => ask<boolean | 'extra'>({ kind: 'confirm', ...o, ok: o.ok ?? 'OK' });
/** Shows something to read, with one button. */
export const showText = (title: string, body: string) =>
  ask<boolean>({ kind: 'confirm', title, body, ok: 'Close', only: true });
export const askText = (o: { title: string; body?: string; value?: string; ok?: string }) =>
  ask<string | null>({ kind: 'prompt', ...o, value: o.value ?? '', ok: o.ok ?? 'OK' });
/** Pick files from BrowserOS storage (or import from the device). Resolves file ids. */
export const pickFiles = (o: { title?: string; accept?: string[]; multiple?: boolean } = {}) =>
  ask<string[]>({ kind: 'open', ...o, title: o.title ?? 'Open a file' });
export const pickSave = (o: { title?: string; name: string; folderId: string }) =>
  ask<{ name: string; folderId: string } | null>({ kind: 'save', ...o, title: o.title ?? 'Save as' });

export function notify(n: Omit<Notice, 'id' | 'time'>): void {
  const note: Notice = { ...n, id: uid(), time: Date.now() };
  set((s) => ({
    toasts: s.dnd && !n.transient ? s.toasts : [...s.toasts, note].slice(-4),
    notices: n.transient ? s.notices : [note, ...s.notices].slice(0, 60),
  }));
  setTimeout(() => dismissToast(note.id), n.action ? 9000 : n.tone === 'error' ? 7000 : 4500);
}
export const toast = (title: string, o: Partial<Notice> = {}) => notify({ title, transient: true, ...o });
export const toastError = (e: unknown) =>
  toast(e instanceof Error && e.message ? e.message : 'Something went wrong. Please try again.', {
    tone: 'error',
  });
export const dismissToast = (id: string) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
export const clearNotices = () => set({ notices: [] });
export const removeNotice = (id: string) => set((s) => ({ notices: s.notices.filter((n) => n.id !== id) }));
