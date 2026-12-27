// Clicks and types at random in every app and reports crashes, console errors and broken numbers.
// Run: npm run build && npx vite preview --port 4173, then: node scripts/monkey.mjs [seed] [phone] [ar | es | fr]
import { chromium } from '@playwright/test';
import fs from 'node:fs';
const [seed = 1, mob] = process.argv.slice(2).filter((x) => !/^(ar|es|fr)$/.test(x));
const locale = ['ar', 'es', 'fr'].find((x) => process.argv.includes(x)) ?? 'en-US';
let r = +seed * 7919;
const rnd = () => (r = (r * 1103515245 + 12345) % 2147483648) / 2147483648;
const ids = [...fs.readFileSync('src/apps/index.ts', 'utf8').matchAll(/app\(\s*'([\w-]+)'/g)].map(
  (m) => m[1],
);
const b = await chromium.launch();
let i = 0,
  bad = 0;
await Promise.all(
  [0, 1, 2].map(async () => {
    while (i < ids.length) {
      const id = ids[i++];
      const c = await b.newContext({
        locale,
        viewport: mob ? { width: 390, height: 800 } : { width: 1280, height: 800 },
        hasTouch: !!mob,
      });
      await c.addInitScript(() => {
        if (!localStorage.getItem('browseros.settings'))
          localStorage.setItem(
            'browseros.settings',
            JSON.stringify({ onboarded: true, motion: 'reduced', widgets: [] }),
          );
      });
      const p = await c.newPage();
      const err = new Set(),
        log = [];
      p.on('pageerror', (e) =>
        err.add(
          'PAGE ' + e.message.slice(0, 200) + ' @ ' + (e.stack || '').split('\n')[1]?.trim().slice(0, 120),
        ),
      );
      p.on('console', (m) => m.type() === 'error' && err.add('CON ' + m.text().slice(0, 250)));
      p.on('dialog', (d) => (d.type() === 'beforeunload' ? d.accept() : d.dismiss()).catch(() => {}));
      p.on('filechooser', () => {});
      try {
        await p.goto('http://localhost:4173/?app=' + id);
        const w = p.locator(`.win[data-app="${id}"]`);
        await w.waitFor({ timeout: 10000 });
        await p.waitForTimeout(300);
        for (let k = 0; k < 70; k++) {
          const el = await p.evaluateHandle(
            ([id, x]) => {
              const d =
                document.querySelector('[role=dialog],[role=menu]') ||
                document.querySelector(`.win[data-app="${id}"]`);
              if (!d) return null;
              const l = [
                ...d.querySelectorAll(
                  'button:not([disabled]),input:not([hidden]),select,textarea,[contenteditable=true],canvas,[role=button],[tabindex="0"]',
                ),
              ].filter(
                (e) =>
                  !e.closest('.win-title') &&
                  e.getClientRects().length &&
                  !/^(Erase everything|Print|Reload)/.test(e.textContent || ''),
              );
              return l[Math.floor(x * l.length)];
            },
            [id, rnd()],
          );
          const e = el.asElement();
          if (!e) {
            if (!(await w.count())) break;
            await p.keyboard.press('Escape');
            continue;
          }
          const t = await e.evaluate((n) => [
            n.tagName,
            n.type,
            (n.getAttribute('aria-label') || n.textContent || '').trim().slice(0, 30),
          ]);
          log.push(t.join(':'));
          try {
            if (t[0] === 'SELECT') {
              const n = await e.evaluate((n) => n.options.length);
              await e.selectOption({ index: Math.floor(rnd() * n) }, { timeout: 600 });
            } else if (t[0] === 'INPUT' && t[1] === 'range') {
              await e.focus();
              await p.keyboard.press(rnd() < 0.5 ? 'End' : 'Home');
            } else if (
              ['TEXTAREA', 'DIV'].includes(t[0]) ||
              (t[0] === 'INPUT' &&
                ['text', 'search', 'number', 'password', 'email', 'url', 'tel'].includes(t[1]))
            ) {
              await e.click({ timeout: 600 });
              await p.keyboard.type(
                ['12', '-5', 'été "x" <b>', '=1/0', '999999999999', 'a,b;c'][Math.floor(rnd() * 6)],
              );
              if (rnd() < 0.5) await p.keyboard.press('Enter');
            } else if (t[1] !== 'file') await e.click({ timeout: 600 });
            if (rnd() < 0.15)
              await p.keyboard.press(
                ['Control+z', 'Escape', 'ArrowLeft', 'Space', 'Delete'][Math.floor(rnd() * 5)],
              );
          } catch {}
          if (
            await p
              .getByText(/ran into a problem|a rencontré un problème|ha tenido un problema|واجه .* مشكلة/)
              .count()
          ) {
            err.add(
              'CRASH ' +
                (await p
                  .locator('.win code')
                  .first()
                  .innerText()
                  .catch(() => '')),
            );
            break;
          }
        }
        const nan = await w
          .innerText()
          .then((t) => t.match(/.{0,25}(NaN|undefined|Infinity|\[object).{0,15}/))
          .catch(() => null);
        if (nan) err.add('TEXT ' + nan[0]);
        await p.waitForTimeout(700);
        await p.goto('http://localhost:4173/');
        await p.locator('html[data-ready=true]').waitFor({ timeout: 10000 });
        await p.waitForTimeout(500);
        if (
          await p
            .getByText(/ran into a problem|a rencontré un problème|ha tenido un problema|واجه .* مشكلة/)
            .count()
        )
          err.add('CRASH AFTER RELOAD');
      } catch (x) {
        err.add('RUN ' + x.message.slice(0, 200));
      }
      if (err.size) {
        bad++;
        console.log('##', id, [...err].slice(0, 4).join('\n   '), '\n   last:', log.slice(-4).join(' > '));
      }
      await c.close();
    }
  }),
);
console.log('apps', ids.length, 'with findings', bad);
await b.close();
