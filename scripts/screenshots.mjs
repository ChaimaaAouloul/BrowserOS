// Takes the pictures used by the website and the README from a running build.
// Run: npm run build && npm run preview, then: node scripts/screenshots.mjs [name ...]
// In another language: LOCALE=fr-FR node scripts/screenshots.mjs daylight files office phone-home phone-app
import { chromium } from '@playwright/test';
import { mkdirSync, readFileSync } from 'node:fs';

const URL = process.env.URL ?? 'http://localhost:4173/';
const OUT = process.env.OUT ?? 'shots-raw';
const locale = process.env.LOCALE ?? 'en-US';
const lang = locale.slice(0, 2);
const dict = lang === 'en' ? {} : JSON.parse(readFileSync(`src/i18n/${lang}.json`, 'utf8'));
const t = (s) => dict[s] ?? s;
const japan = new Intl.DisplayNames(locale, { type: 'region' }).of('JP');
const only = process.argv.slice(2);
mkdirSync(OUT, { recursive: true });
const NAMES = Object.fromEntries(
  [...readFileSync('src/apps/index.ts', 'utf8').matchAll(/app\(\s*'([^']+)',\s*'([^']+)'/g)].map((m) => [
    m[1],
    m[2],
  ]),
);
/** app, x, y, w, h */
const win = ([appId, x, y, w, h], z) => ({
  id: `w${z}`,
  appId,
  title: t(NAMES[appId]),
  // From right to left, the desktop icons are on the other side.
  x: lang === 'ar' && w > 390 ? 1440 - x - w : x,
  y,
  w,
  h,
  z,
  desk: 0,
  min: false,
  max: false,
  full: false,
  snap: null,
  params: {},
});
const in_ = (p, app) => p.locator(`.win[data-app="${app}"]`);
const SHOTS = {
  daylight: {
    wins: [
      ['photo-editor', 116, 300, 800, 510],
      ['music-studio', 130, 56, 760, 420],
      ['world', 640, 66, 760, 620],
    ],
    act: async (p) => {
      await in_(p, 'photo-editor')
        .getByRole('button', { name: t('Choose a picture') })
        .click();
      await p.getByRole('dialog').getByText(t('Late sun.png')).click();
      await p
        .getByRole('dialog')
        .getByRole('button', { name: t('Open') })
        .click();
      await in_(p, 'world').getByLabel(t('Search countries')).fill(japan);
      await in_(p, 'world').getByRole('button', { name: japan, exact: true }).click();
      await p.waitForTimeout(1800);
    },
  },
  retro95: {
    set: { theme: 'retro95', wallpaper: { kind: 'builtin', id: 'teal' }, bar: 'taskbar' },
    wins: [
      ['paint', 130, 60, 700, 480],
      ['minesweeper', 800, 90, 520, 600],
      ['solitaire', 210, 330, 680, 480],
    ],
    act: async (p) => in_(p, 'minesweeper').getByRole('gridcell').nth(40).click(),
  },
  cyberpunk: {
    set: { theme: 'cyberpunk', wallpaper: { kind: 'builtin', id: 'night-city' }, bar: 'dock' },
    wins: [
      ['drums', 130, 60, 760, 470],
      ['solar-system', 540, 330, 820, 480],
    ],
  },
  cozy: {
    set: { theme: 'cozy', wallpaper: { kind: 'builtin', id: 'window-seat' }, bar: 'dock' },
    wins: [
      ['journal', 740, 60, 620, 460],
      ['garden', 120, 60, 720, 600],
      ['pet', 880, 240, 440, 560],
    ],
    act: async (p) => {
      const g = in_(p, 'garden');
      for (const [n, seed] of [
        [1, 'Daisy'],
        [2, 'Tulip'],
        [4, 'Daisy'],
      ]) {
        await g.getByRole('radio', { name: new RegExp(seed) }).click();
        await g.getByRole('button', { name: new RegExp(`^Bed ${n},`) }).click();
      }
      await g.getByRole('button', { name: /^Water all/ }).click();
      await in_(p, 'pet').getByRole('button', { name: 'Adopt' }).click();
      await p.clock.runFor(130000);
    },
    clock: true,
  },
  pixel: {
    set: { theme: 'pixel', wallpaper: { kind: 'builtin', id: 'pixel-valley' }, bar: 'taskbar' },
    wins: [
      ['pixel-art', 120, 60, 780, 640],
      ['g2048', 900, 150, 430, 600],
    ],
    act: async (p) => {
      const art = [
        '................',
        '....33333333....',
        '...3333333333...',
        '..333333333333..',
        '..33.33333.333..',
        '.333..333..3333.',
        '.3333333333333..',
        '..333333333333..',
        '..33..3333..33..',
        '...33......33...',
        '...3333333333...',
        '....33333333....',
        '................',
      ];
      const c = in_(p, 'pixel-art').getByRole('application');
      const box = await c.boundingBox();
      const u = box.width / 16;
      for (const [y, row] of art.entries())
        for (const m of row.matchAll(/3+/g)) {
          await p.mouse.move(box.x + (m.index + 0.5) * u, box.y + (y + 2.5) * u);
          await p.mouse.down();
          await p.mouse.move(box.x + (m.index + m[0].length - 0.5) * u, box.y + (y + 2.5) * u, { steps: 3 });
          await p.mouse.up();
        }
      await in_(p, 'g2048').getByText('Score').first().click();
      for (let i = 0; i < 44; i++)
        await p.keyboard.press(['ArrowLeft', 'ArrowDown', 'ArrowRight', 'ArrowDown'][i % 4]);
    },
  },
  space: {
    set: { theme: 'space', wallpaper: { kind: 'builtin', id: 'orbit' }, bar: 'dock' },
    wins: [
      ['solar-system', 120, 60, 1000, 640],
      ['clock', 960, 380, 420, 420],
    ],
  },
  files: {
    wins: [
      ['photo-editor', 520, 230, 800, 540],
      ['files', 120, 60, 800, 520],
    ],
    act: async (p) => {
      await in_(p, 'photo-editor')
        .getByRole('button', { name: t('Choose a picture') })
        .dispatchEvent('click');
      await p.getByRole('dialog').getByText(t('Tide.png')).click();
      await p
        .getByRole('dialog')
        .getByRole('button', { name: t('Open') })
        .click();
      await in_(p, 'files').getByText(t('Pictures')).first().click();
    },
  },
  office: {
    wins: [
      ['slides', 580, 300, 820, 510],
      ['sheets', 116, 50, 800, 480],
    ],
    act: async (p) => {
      const slides = in_(p, 'slides');
      await slides.getByRole('button', { name: t('Present a project') }).dispatchEvent('click');
      const sheets = in_(p, 'sheets');
      await sheets.locator('#A1').click();
      const rows = [
        ['', 2025, 2026],
        [t('Spring'), 120, 148],
        [t('Summer'), 210, 262],
        [t('Autumn'), 154, 171],
        [t('Winter'), 96, 133],
      ];
      await p.evaluate(
        (text) => {
          const data = new DataTransfer();
          data.setData('text/plain', text);
          document.activeElement.dispatchEvent(
            new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }),
          );
        },
        rows.map((r) => r.join('\t')).join('\n'),
      );
      await sheets.locator('#B2').click();
      await sheets.getByRole('button', { name: t('Chart'), exact: true }).click();
      const dialog = sheets.getByRole('dialog');
      await dialog.getByLabel(t('Title')).fill(t('Income'));
      await dialog.getByRole('button', { name: t('Add'), exact: true }).click();
      await sheets.locator('#A7').click();
    },
  },
  'phone-home': { w: 390, h: 844, wins: [] },
  'phone-app': { w: 390, h: 844, wins: [['chess', 0, 0, 390, 700]] },
};
const b = await chromium.launch();
for (const [name, s] of Object.entries(SHOTS)) {
  if (only.length && !only.includes(name)) continue;
  const [w, h] = [s.w ?? 1440, s.h ?? 900];
  const c = await b.newContext({
    locale,
    viewport: { width: w, height: h },
    deviceScaleFactor: 2,
    hasTouch: w < 720,
    isMobile: w < 720,
  });
  const p = await c.newPage();
  if (s.clock) await p.clock.install();
  const put = async (session) => {
    await p.evaluate(
      ([set, sess]) => {
        window.addEventListener('pagehide', () => {
          localStorage.setItem(
            'browseros.settings',
            JSON.stringify({ onboarded: true, widgets: [], ...set }),
          );
          localStorage.setItem('browseros.session', JSON.stringify(sess));
        });
      },
      [s.set ?? {}, session],
    );
    await p.reload();
  };
  await p.goto(URL);
  await p.locator('html[data-ready=true]').waitFor();
  await p.waitForTimeout(1500);
  await p.evaluate(() => navigator.serviceWorker?.ready.then(() => 0));
  await put({
    wins: s.wins.map((x, i) => win(x, i + 1)),
    desk: 0,
    z: s.wins.length,
    geometry: {},
    recent: [],
  });
  await p.locator('html[data-ready=true]').waitFor();
  await p.waitForTimeout(3200);
  // Notifications and hints belong to a first visit, not to the picture.
  if (s.act) await s.act(p);
  await p.waitForTimeout(900);
  await p.addStyleTag({ content: '[data-toasts]{display:none!important}' });
  await p.screenshot({ path: `${OUT}/${name}.png` });
  await c.close();
  console.log(name);
}
await b.close();
