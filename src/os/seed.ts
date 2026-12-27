// i18n: list
import { tr } from '@/i18n';
import { createFile } from './fs';
import { canvasBlob } from './util';
import { drawStudio } from './wallpapers';

/** A few starter files so the first visit is not an empty drive. */
export async function seedFiles(): Promise<void> {
  try {
    await createFile(
      'documents',
      tr('Welcome.md'),
      tr(`# Welcome to BrowserOS

This is a real file. Edit it, rename it, or drag it to the Trash.

## Good to know

- Everything you create is stored in this browser, on this device. Nothing is uploaded.
- Clearing your browser data also clears BrowserOS. Make a backup now and then: open **Backup** from the launcher.
- Drop files from your computer onto the desktop to bring them in.
- Press **Ctrl K** to find any app, file or theme.
- Drag a window to a screen edge to snap it.
`),
    );
    for (const [name, style, colors, seed] of [
      ['Tide.png', 'waves', ['#f3e3c3', '#e8a35c', '#2f7f86', '#12343b'], 4],
      ['Quarry.png', 'facets', ['#f1c27a', '#d9704a', '#5b3d5c', '#1f2a44'], 9],
      ['Late sun.png', 'sunset', ['#1f3b4d', '#f2b33d', '#e8613c'], 2],
    ] as const) {
      const c = document.createElement('canvas');
      c.width = 1200;
      c.height = 800;
      drawStudio(c.getContext('2d')!, 1200, 800, { style, colors: [...colors], seed, detail: 0.4 });
      await createFile('pictures', tr(name), await canvasBlob(c));
    }
  } catch {
    /* Starter files are optional. */
  }
}
