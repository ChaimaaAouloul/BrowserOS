// Builds the website: the presentation page at the root and the desktop in app/.
// Run after `npm run build`. Output: _site
import { cpSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'vite';

const OUT = '_site';
const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' });
const { APPS } = await vite.ssrLoadModule('/src/apps/index.ts');
const { ICONS } = await vite.ssrLoadModule('/src/os/icons.ts');
const { THEMES } = await vite.ssrLoadModule('/src/os/themes.ts');
await vite.close();

const groups = Map.groupBy(APPS, (a) => a.category);
const svg = (id) => {
  const icon = ICONS[id];
  return `<svg viewBox="0 0 64 64" aria-hidden="true"><rect width="64" height="64" fill="${icon.tile}"/>${icon.body}</svg>`;
};
const apps = [...groups]
  .map(
    ([name, list]) =>
      `<div class="group"><h3>${name}</h3><ul>${list.map((a) => `<li><a href="app/?app=${a.id}" title="${a.description}">${svg(a.id)}${a.name}</a></li>`).join('')}</ul></div>`,
  )
  .join('\n        ');
rmSync(OUT, { recursive: true, force: true });
cpSync('site', OUT, { recursive: true });
cpSync('dist', `${OUT}/app`, { recursive: true });
for (const f of ['favicon.svg', 'apple-touch-icon.png']) cpSync(`public/${f}`, `${OUT}/${f}`);
cpSync(
  'node_modules/@fontsource-variable/onest/files/onest-latin-wght-normal.woff2',
  `${OUT}/fonts/onest.woff2`,
);
const html = readFileSync('site/index.html', 'utf8')
  .replaceAll('{{count}}', APPS.length)
  .replaceAll('{{themes}}', THEMES.length)
  .replace('{{apps}}', apps);
writeFileSync(`${OUT}/index.html`, html);
console.log(`${OUT}: ${APPS.length} apps, ${THEMES.length} themes`);
process.exit(0);
