// Opens a set of apps in every theme, checks contrast with axe and keeps one picture per theme.
// Run: npm run build && npm run preview, then: node scripts/theme-check.mjs
import { chromium } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { mkdirSync, readFileSync } from 'node:fs';

const URL = process.env.URL ?? 'http://localhost:4173/';
const OUT = process.env.OUT ?? 'shots-raw/themes';
const THEMES = [...readFileSync('src/os/themes.ts', 'utf8').matchAll(/^ {4}id: '([\w-]+)'/gm)].map(
  (m) => m[1],
);
const APPS = (
  process.env.APPS ??
  'settings,budget,recipes,calculator,quiz,files,app-store,shopping,clock,music,sheets,meal-planner'
).split(',');
mkdirSync(OUT, { recursive: true });
const b = await chromium.launch();
let bad = 0;
const queue = [...THEMES];
await Promise.all(
  [1, 2, 3, 4].map(async () => {
    for (let theme; (theme = queue.shift());) {
      const c = await b.newContext({ viewport: { width: 1280, height: 800 }, serviceWorkers: 'block' });
      await c.addInitScript((t) => {
        localStorage.setItem(
          'browseros.settings',
          JSON.stringify({ onboarded: true, motion: 'reduced', theme: t }),
        );
        localStorage.removeItem('browseros.session');
      }, theme);
      const p = await c.newPage();
      const found = new Set();
      for (const app of APPS) {
        await p.goto(`${URL}?app=${app}`);
        await p.locator(`.win[data-app="${app}"]`).waitFor();
        await p.waitForTimeout(700);
        if (app === APPS[0]) await p.screenshot({ path: `${OUT}/${theme}.png` });
        const r = await new AxeBuilder({ page: p }).withRules(['color-contrast']).analyze();
        for (const v of r.violations)
          for (const n of v.nodes)
            found.add(
              `${app}: ${n.html.slice(0, 110)} ${n.any[0]?.message.match(/contrast of [\d.]+/)?.[0]}`,
            );
      }
      bad += found.size;
      console.log(`${theme}: ${found.size ? `\n  ${[...found].join('\n  ')}` : 'ok'}`);
      await c.close();
    }
  }),
);
await b.close();
process.exitCode = bad ? 1 : 0;
