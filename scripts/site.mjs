// Builds the website: the presentation page at the root and the desktop in app/.
// Run after `npm run build`. Output: _site
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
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
const appList = (t) =>
  [...groups]
    .map(
      ([name, list]) =>
        `<div class="group"><h3>${t(name)}</h3><ul>${list.map((a) => `<li><a href="app/?app=${a.id}" title="${t(a.description)}">${svg(a.id)}${t(a.name)}</a></li>`).join('')}</ul></div>`,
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
cpSync(
  'node_modules/@fontsource-variable/vazirmatn/files/vazirmatn-arabic-wght-normal.woff2',
  `${OUT}/fonts/arabic.woff2`,
);
// One line per text, so that the other languages can find each of them.
const page = readFileSync('site/index.html', 'utf8');
const fill = (html, t) =>
  html
    .replaceAll('{{count}}', APPS.length)
    .replaceAll('{{themes}}', THEMES.length)
    .replace('{{apps}}', appList(t));
writeFileSync(
  `${OUT}/index.html`,
  fill(page, (s) => s),
);

const read = (f) => JSON.parse(readFileSync(f, 'utf8'));
const [body, code] = [page.slice(0, page.indexOf('<pre')), page.slice(page.indexOf('<pre'))];
for (const lang of ['ar', 'es', 'fr']) {
  const [texts, dict] = [read(`site/${lang}.json`), read(`src/i18n/${lang}.json`)];
  let html = body.replace(/\s+/g, ' ') + code;
  for (const [en, to] of Object.entries(texts).sort(([a], [b]) => b.length - a.length)) {
    const found = new RegExp(en.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/ /g, '\\s+'), 'g');
    if (!found.test(html)) throw new Error(`site/${lang}.json: "${en}" is no longer on the page`);
    html = html.replace(found, () => to);
  }
  html = fill(html, (s) => dict[s] ?? s)
    .replace('<html lang="en">', `<html lang="${lang}"${lang === 'ar' ? ' dir="rtl"' : ''}>`)
    .replace(/(canonical" href|og:url" content)="([^"]+)"/g, `$1="$2${lang}/"`)
    .replace(
      new RegExp(`<a href="${lang}/"[^>]*>[^<]*</a>`),
      '<a href="../" lang="en" hreflang="en">English</a>',
    )
    .replace(/<a href="(ar|es|fr)\/"/g, '<a href="../$1/"')
    .replace(/(href|src)="(app\/|shots\/|fonts\/|style\.css|site\.js|favicon\.svg|apple-touch)/g, '$1="../$2')
    .replace(/\.\.\/shots\/(daylight|files|office|phone-home|phone-app)\.webp/g, `../shots/${lang}/$1.webp`);
  mkdirSync(`${OUT}/${lang}`);
  writeFileSync(`${OUT}/${lang}/index.html`, html);
  rmSync(`${OUT}/${lang}.json`);
}
console.log(`${OUT}: ${APPS.length} apps, ${THEMES.length} themes`);
process.exit(0);
