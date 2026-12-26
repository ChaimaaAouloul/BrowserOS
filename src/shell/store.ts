import { create } from 'zustand';
import type { Rect } from '@/os/wm';
/** Outline shown while a window hovers a snap zone. */
export const useSnapPreview = create<{ rect: Rect | null }>(() => ({ rect: null }));
