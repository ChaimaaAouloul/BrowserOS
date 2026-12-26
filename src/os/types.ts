import type { ComponentType } from 'react';

export type Category =
  'Productivity' | 'Utilities' | 'Creativity' | 'Games' | 'Education' | 'Lifestyle' | 'Media' | 'System';

export type Permission = 'microphone' | 'camera' | 'screen' | 'notifications' | 'clipboard';

/** Everything the desktop needs to know about an app before loading its code. */
export interface AppManifest {
  /** Unique, kebab-case. Also the folder name in src/apps and the icon key. */
  id: string;
  name: string;
  description: string;
  category: Category;
  version: string;
  /** Default window size in CSS pixels. */
  size: [number, number];
  /** Smallest window size the layout supports. */
  min: [number, number];
  /** Extensions (".txt") or MIME prefixes ("image/") this app can open. First match wins as default. */
  opens?: string[];
  /** Opens its file types on double-click, ahead of editors that also accept them. */
  viewer?: boolean;
  permissions?: Permission[];
  /** Launching again focuses the existing window instead of opening a second one. */
  single?: boolean;
  /** Extra words for search. */
  keywords?: string;
  load: () => Promise<{ default: ComponentType }>;
}

export type LaunchParams = { fileId?: string; folderId?: string; tab?: string; item?: string };
