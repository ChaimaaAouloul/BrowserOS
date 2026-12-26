// Renders the PNG icons and the social card from the SVG logo. Run: node scripts/icons.mjs
import { chromium } from '@playwright/test';
import { readFileSync } from 'node:fs';
const svg = readFileSync('public/favicon.svg', 'utf8');
const square = svg.replace('rx="15"', 'rx="0"');
const b = await chromium.launch();
const p = await b.newPage();
for (const [name, size, src] of [
  ['icon-192', 192, svg],
  ['icon-512', 512, svg],
  ['icon-maskable-512', 512, square],
  ['apple-touch-icon', 180, square],
]) {
  await p.setViewportSize({ width: size, height: size });
  await p.setContent(
    `<style>body{margin:0}svg{display:block;width:${size}px;height:${size}px}</style>${src}`,
  );
  await p.screenshot({ path: `public/${name}.png`, omitBackground: true });
}
await b.close();
