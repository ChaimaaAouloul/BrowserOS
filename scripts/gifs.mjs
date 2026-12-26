// Records the animated pictures of the README from a running build.
// Run: npm run build && npm run preview, then: node scripts/gifs.mjs [name ...]   Needs ffmpeg.
import { chromium } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const URL = process.env.URL ?? 'http://localhost:4173/';
const OUT = 'docs/media';
const only = process.argv.slice(2);
mkdirSync(OUT, { recursive: true });
const win = (p, app) => p.locator(`.win[data-app="${app}"]`).last();
/** Moves like a hand: eased, and always from where the pointer was. */
const hand = (p) => {
  let at = [640, 420];
  const go = async (x, y, ms = 420) => {
    const n = Math.max(6, Math.round(ms / 24));
    const [a, b] = at;
    for (let i = 1; i <= n; i++) {
      const k = 1 - (1 - i / n) ** 3;
      await p.mouse.move(a + (x - a) * k, b + (y - b) * k);
      await p.waitForTimeout(16);
    }
    at = [x, y];
  };
  const to = async (l, ms) => {
    const r = await l.boundingBox();
    await go(r.x + r.width / 2, r.y + r.height / 2, ms);
  };
  return {
    go,
    to,
    click: async (l, ms) => {
      await to(l, ms);
      await p.waitForTimeout(90);
      await p.mouse.down();
      await p.waitForTimeout(60);
      await p.mouse.up();
      await p.waitForTimeout(260);
    },
    drag: async (from, x, y) => {
      await go(...from);
      await p.mouse.down();
      await go(x, y, 700);
      await p.waitForTimeout(250);
      await p.mouse.up();
      await p.waitForTimeout(450);
    },
  };
};
const search = async (p, text) => {
  await p.keyboard.press('Control+k');
  await p.waitForTimeout(250);
  await p.keyboard.type(text, { delay: 70 });
  await p.waitForTimeout(450);
  await p.keyboard.press('Enter');
  await p.waitForTimeout(900);
};
const title = async (l) => {
  const r = await l.boundingBox();
  return [r.x + r.width * 0.45, r.y + 18];
};
const SCENES = {
  desktop: {
    run: async (p, h) => {
      await search(p, 'world');
      await h.drag(await title(win(p, 'world')), 3, 380);
      await search(p, 'cozy');
      await h.drag(await title(win(p, 'cozy-room')), 1277, 380);
      await p.waitForTimeout(500);
      const w = win(p, 'world');
      const r = await w.boundingBox();
      await h.drag([r.x + r.width * 0.3, r.y + 330], r.x + r.width * 0.55, r.y + 350);
      await h.click(win(p, 'cozy-room').getByRole('button', { name: 'Night', exact: true }));
      await p.waitForTimeout(700);
      await h.click(win(p, 'cozy-room').getByRole('button', { name: 'Fireplace: Light or put out' }));
      await p.waitForTimeout(900);
    },
  },
  themes: {
    before: async (p) => {
      await search(p, 'themes');
      const w = win(p, 'themes');
      await p.mouse.move(...(await title(w)));
    },
    run: async (p, h) => {
      const w = win(p, 'themes');
      for (const name of ['Cozy study', 'Gamer', 'Retro computing', 'Artist', 'Everyday']) {
        const b = w.getByRole('button', { name: new RegExp(name, 'i') }).first();
        if (!(await b.count())) throw new Error(`No preset called ${name}`);
        await b.evaluate((e) => e.scrollIntoView({ block: 'center', behavior: 'smooth' }));
        await p.waitForTimeout(450);
        await h.click(b);
        await p.waitForTimeout(900);
      }
    },
  },
  create: {
    before: async (p) => search(p, 'pixel art'),
    run: async (p, h) => {
      const c = win(p, 'pixel-art').getByRole('application');
      const b = await c.boundingBox();
      const u = b.width / 16;
      const rows = [
        '..33....33..',
        '.3333..3333.',
        '333333333333',
        '333333333333',
        '.3333333333.',
        '..33333333..',
        '...333333...',
        '....3333....',
        '.....33.....',
      ];
      for (const [y, row] of rows.entries())
        for (const m of row.matchAll(/3+/g)) {
          await p.mouse.move(b.x + (m.index + 2.5) * u, b.y + (y + 3.5) * u);
          await p.mouse.down();
          await p.mouse.move(b.x + (m.index + m[0].length + 1.5) * u, b.y + (y + 3.5) * u, { steps: 4 });
          await p.mouse.up();
          await p.waitForTimeout(70);
        }
      await p.waitForTimeout(500);
      await search(p, 'physics');
      const s = await win(p, 'physics').boundingBox();
      await p.waitForTimeout(500);
      await h.drag(
        [s.x + s.width * 0.198, s.y + s.height * 0.74],
        s.x + s.width * 0.03,
        s.y + s.height * 0.5,
      );
      await p.waitForTimeout(2600);
    },
  },
};
const b = await chromium.launch();
for (const [name, s] of Object.entries(SCENES)) {
  if (only.length && !only.includes(name)) continue;
  const c = await b.newContext({ viewport: { width: 1280, height: 800 }, serviceWorkers: 'block' });
  await c.addInitScript(() => {
    if (!localStorage.getItem('browseros.settings'))
      localStorage.setItem('browseros.settings', JSON.stringify({ onboarded: true, widgets: [] }));
    addEventListener('DOMContentLoaded', () => {
      const s = document.createElement('style');
      s.textContent =
        '[data-toasts]{display:none!important}#hand{position:fixed;z-index:99999;left:0;top:0;width:22px;pointer-events:none}';
      const i = document.createElement('div');
      i.id = 'hand';
      i.innerHTML =
        '<svg viewBox="0 0 22 28"><path d="M2 2v19l5-4.500 3.300 8 3.600-1.500-3.300-7.800h7z" fill="#111" stroke="#fff" stroke-width="1.600"/></svg>';
      document.documentElement.append(s, i);
      addEventListener(
        'pointermove',
        (e) => (i.style.transform = `translate(${e.clientX - 2}px,${e.clientY - 2}px)`),
        true,
      );
    });
  });
  const p = await c.newPage();
  await p.goto(URL);
  await p.locator('html[data-ready=true]').waitFor();
  await p.waitForTimeout(1200);
  await s.before?.(p);
  await p.waitForTimeout(500);
  const dir = mkdtempSync(join(tmpdir(), 'gif-'));
  const cdp = await c.newCDPSession(p);
  const frames = [];
  cdp.on('Page.screencastFrame', ({ data, metadata, sessionId }) => {
    const f = join(dir, `${frames.length}.jpg`);
    writeFileSync(f, Buffer.from(data, 'base64'));
    frames.push([f, metadata.timestamp]);
    void cdp.send('Page.screencastFrameAck', { sessionId });
  });
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 95, everyNthFrame: 2 });
  await s.run(p, hand(p));
  await p.waitForTimeout(1200);
  cdp.removeAllListeners('Page.screencastFrame');
  await cdp.send('Page.stopScreencast');
  writeFileSync(
    join(dir, 'list.txt'),
    frames
      .map(
        ([f, t], i) =>
          `file '${f}'\nduration ${Math.max(0.01, (frames[i + 1]?.[1] ?? t + 1.2) - t).toFixed(3)}`,
      )
      .join('\n') + `\nfile '${frames.at(-1)[0]}'\n`,
  );
  const gif = `${OUT}/${name}.gif`;
  execFileSync('ffmpeg', [
    '-y',
    '-loglevel',
    'error',
    '-f',
    'concat',
    '-safe',
    '0',
    '-i',
    join(dir, 'list.txt'),
    '-vf',
    'fps=10,scale=800:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=128:stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=4:diff_mode=rectangle',
    gif,
  ]);
  rmSync(dir, { recursive: true });
  console.log(name, frames.length, 'frames', (statSync(gif).size / 1e6).toFixed(1), 'MB');
  await c.close();
}
await b.close();
