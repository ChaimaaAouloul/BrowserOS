import { create } from 'zustand';
import type { LaunchParams } from './types';
import { clamp, uid } from './util';

export type Snap = 'left' | 'right' | 'tl' | 'tr' | 'bl' | 'br' | null;
export interface Win {
  id: string;
  appId: string;
  title: string;
  x: number;
  y: number;
  w: number;
  h: number;
  z: number;
  desk: number;
  min: boolean;
  max: boolean;
  full: boolean;
  snap: Snap;
  params: LaunchParams;
}
export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}
export const DESKS = 4;
export const TITLE_H = 38;

interface WmState {
  wins: Win[];
  desk: number;
  z: number;
  /** Space left for windows once the bars are drawn; kept current by the shell. */
  area: Rect;
  mobile: boolean;
  /** Last size and place used per app. */
  geometry: Record<string, Rect>;
  recent: string[];
}

const KEY = 'browseros.session';
const FRESH: WmState = {
  wins: [],
  desk: 0,
  z: 1,
  area: { x: 0, y: 0, w: 1280, h: 720 },
  mobile: false,
  geometry: {},
  recent: [],
};

export const useWm = create<WmState>(() => FRESH);
const st = useWm.getState;
const set = useWm.setState;

const guards = new Map<string, () => boolean | Promise<boolean>>();
/** An app may veto closing, for example to offer saving. Return true to allow. */
export function setCloseGuard(id: string, guard: (() => boolean | Promise<boolean>) | null): void {
  guard ? guards.set(id, guard) : guards.delete(id);
}
export const hasGuards = () => guards.size > 0;

const patch = (id: string, p: Partial<Win>) =>
  set((s) => ({ wins: s.wins.map((w) => (w.id === id ? { ...w, ...p } : w)) }));

/** Keep the title bar reachable whatever happens to the viewport. */
export function fit(r: Rect, area: Rect): Rect {
  const w = Math.min(r.w, area.w);
  const h = Math.min(r.h, area.h);
  return {
    w,
    h,
    x: Math.round(clamp(r.x, area.x - w + 120, area.x + area.w - 120)),
    y: Math.round(clamp(r.y, area.y, area.y + area.h - TITLE_H)),
  };
}

export function snapRect(snap: Snap, a: Rect): Rect {
  const hw = Math.round(a.w / 2);
  const hh = Math.round(a.h / 2);
  const right = snap === 'right' || snap === 'tr' || snap === 'br';
  const quarter = snap !== 'left' && snap !== 'right';
  const low = snap === 'bl' || snap === 'br';
  return {
    x: a.x + (right ? hw : 0),
    y: a.y + (low ? hh : 0),
    w: right ? a.w - hw : hw,
    h: quarter ? (low ? a.h - hh : hh) : a.h,
  };
}
export const rectOf = (w: Win, area: Rect): Rect => (w.max ? area : w.snap ? snapRect(w.snap, area) : w);

/** Which snap zone, if any, is the pointer in while dragging? */
export function zoneAt(px: number, py: number, vw: number, vh: number): Snap | 'max' {
  const E = 14;
  const C = 110;
  const l = px <= E;
  const r = px >= vw - E;
  const t = py <= E;
  if (l) return py < C ? 'tl' : py > vh - C ? 'bl' : 'left';
  if (r) return py < C ? 'tr' : py > vh - C ? 'br' : 'right';
  if (t) return px < C ? 'tl' : px > vw - C ? 'tr' : 'max';
  return null;
}

export function openWindow(
  app: { id: string; name: string; size: [number, number]; single?: boolean },
  params: LaunchParams = {},
): string {
  const s = st();
  const recent = [app.id, ...s.recent.filter((x) => x !== app.id)].slice(0, 12);
  const same = s.wins.filter((w) => w.appId === app.id);
  const target = Object.keys(params).length ? (params.fileId ?? params.folderId ?? params.tab) : undefined;
  const existing =
    same.find((w) => target && (w.params.fileId ?? w.params.folderId ?? w.params.tab) === target) ??
    (app.single ? same[0] : undefined);
  if (existing) {
    if (target || params.item) patch(existing.id, { params });
    set({ recent });
    focusWindow(existing.id);
    return existing.id;
  }
  const last = s.geometry[app.id];
  const a = s.area;
  const w = Math.min(last?.w ?? app.size[0], a.w - 16);
  const h = Math.min(last?.h ?? app.size[1], a.h - 16);
  const n = s.wins.filter((x) => x.desk === s.desk && !x.min).length % 7;
  let x = last && !same.length ? last.x : a.x + (a.w - w) / 2 + (n - 1) * 26;
  let y = last && !same.length ? last.y : a.y + (a.h - h) / 2.6 + (n - 1) * 24;
  x = clamp(x, a.x + 8, Math.max(a.x + 8, a.x + a.w - w - 8));
  y = clamp(y, a.y + 8, Math.max(a.y + 8, a.y + a.h - h - 8));
  const win: Win = {
    id: uid(),
    appId: app.id,
    title: app.name,
    x: Math.round(x),
    y: Math.round(y),
    w,
    h,
    z: s.z + 1,
    desk: s.desk,
    min: false,
    max: false,
    full: false,
    snap: null,
    params,
  };
  set({ wins: [...s.wins, win], z: s.z + 1, recent });
  return win.id;
}

export function focusWindow(id: string): void {
  const s = st();
  const w = s.wins.find((x) => x.id === id);
  if (!w) return;
  if (w.z === s.z && !w.min && w.desk === s.desk) return;
  set({
    z: s.z + 1,
    desk: w.desk,
    wins: s.wins.map((x) => (x.id === id ? { ...x, z: s.z + 1, min: false } : x)),
  });
}

export async function closeWindow(id: string): Promise<boolean> {
  const g = guards.get(id);
  if (g && !(await g())) return false;
  guards.delete(id);
  const w = st().wins.find((x) => x.id === id);
  if (w)
    set((s) => ({
      wins: s.wins.filter((x) => x.id !== id),
      geometry: { ...s.geometry, [w.appId]: { x: w.x, y: w.y, w: w.w, h: w.h } },
    }));
  return true;
}
export async function closeAll(appId?: string): Promise<void> {
  for (const w of st().wins.filter((x) => !appId || x.appId === appId)) await closeWindow(w.id);
}

export const activeWindow = (s: WmState = st()): Win | undefined =>
  s.wins.filter((w) => !w.min && w.desk === s.desk).sort((a, b) => b.z - a.z)[0];

export const minimize = (id: string) => patch(id, { min: true, full: false });
export const toggleMax = (id: string) => {
  const w = st().wins.find((x) => x.id === id);
  if (w) patch(id, { max: !(w.max || w.snap), snap: null });
};
export const setTitle = (id: string, title: string) => {
  if (st().wins.find((w) => w.id === id)?.title !== title) patch(id, { title });
};
export const setParams = (id: string, params: LaunchParams) => patch(id, { params });
export const setRect = (id: string, r: Rect) => patch(id, { ...r, max: false, snap: null });
export const snapWindow = (id: string, snap: Snap | 'max') =>
  patch(id, snap === 'max' ? { max: true, snap: null } : { max: false, snap });
export const toggleFull = (id: string, on?: boolean) => {
  const w = st().wins.find((x) => x.id === id);
  if (w) patch(id, { full: on ?? !w.full });
};
export function toggleFromBar(appId: string): 'open' | 'done' {
  const mine = st()
    .wins.filter((w) => w.appId === appId)
    .sort((a, b) => b.z - a.z);
  if (!mine.length) return 'open';
  const active = activeWindow();
  if (active?.appId === appId) {
    const others = mine.filter((w) => w.id !== active.id && !w.min);
    others.length ? focusWindow(others[others.length - 1].id) : minimize(active.id);
  } else focusWindow(mine[0].id);
  return 'done';
}
export function cycle(dir = 1): void {
  const list = st()
    .wins.filter((w) => w.desk === st().desk)
    .sort((a, b) => a.id.localeCompare(b.id));
  if (!list.length) return;
  const i = list.findIndex((w) => w.id === activeWindow()?.id);
  focusWindow(list[(i + dir + list.length) % list.length].id);
}
export function goToDesk(desk: number): void {
  if (desk >= 0 && desk < DESKS) set({ desk });
}
export const sendToDesk = (id: string, desk: number) => patch(id, { desk });

let shown: string[] = [];
export function showDesktop(): void {
  const s = st();
  const open = s.wins.filter((w) => w.desk === s.desk && !w.min).map((w) => w.id);
  const next = open.length ? open : shown;
  shown = open;
  set({ wins: s.wins.map((w) => (next.includes(w.id) ? { ...w, min: open.length > 0 } : w)) });
}
export function tile(): void {
  const s = st();
  const list = s.wins.filter((w) => w.desk === s.desk && !w.min).sort((a, b) => b.z - a.z);
  if (!list.length) return;
  const cols = Math.ceil(Math.sqrt(list.length));
  const rows = Math.ceil(list.length / cols);
  const { x, y, w, h } = s.area;
  const spots = new Map(
    list.map((win, i) => {
      const r = Math.floor(i / cols);
      const inRow = r === rows - 1 ? list.length - cols * (rows - 1) : cols;
      const cw = w / inRow;
      return [
        win.id,
        {
          x: Math.round(x + (i % cols) * cw),
          y: Math.round(y + (r * h) / rows),
          w: Math.floor(cw),
          h: Math.floor(h / rows),
        },
      ];
    }),
  );
  set({
    wins: s.wins.map((win) =>
      spots.has(win.id) ? { ...win, ...spots.get(win.id)!, max: false, snap: null } : win,
    ),
  });
}

let measured = () => {};
/** Settles once the shell knows how much room the bars leave; opening a window earlier could misplace it. */
export const ready = new Promise<void>((r) => (measured = r));
export function setArea(area: Rect, mobile: boolean): void {
  measured();
  const a = st().area;
  if (a.x === area.x && a.y === area.y && a.w === area.w && a.h === area.h && st().mobile === mobile) return;
  set((s) => ({
    area,
    mobile,
    // Phones show windows full screen; keep desktop positions untouched for when the screen grows back.
    wins: mobile ? s.wins : s.wins.map((w) => ({ ...w, ...fit(w, area) })),
  }));
}

export function saveSession(): void {
  const { wins, desk, z, geometry, recent } = st();
  try {
    localStorage.setItem(
      KEY,
      JSON.stringify({ wins: wins.map((w) => ({ ...w, full: false })), desk, z, geometry, recent }),
    );
  } catch {
    /* Storage blocked: the session is simply not remembered. */
  }
}
export function restoreSession(known: (id: string) => boolean, reopen: boolean): void {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    if (!s) return;
    const wins: Win[] = (Array.isArray(s.wins) ? s.wins : []).filter(
      (w: Win) => known(w.appId) && [w.x, w.y, w.w, w.h, w.z].every(Number.isFinite),
    );
    set({
      wins: reopen ? wins : [],
      desk: clamp(Number(s.desk) || 0, 0, DESKS - 1),
      z: Number(s.z) || 1,
      geometry: s.geometry ?? {},
      recent: (Array.isArray(s.recent) ? s.recent : []).filter(known),
    });
  } catch {
    localStorage.removeItem(KEY);
  }
}
