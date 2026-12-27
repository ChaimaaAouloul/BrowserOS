import { expect, test } from '@playwright/test';
import { open, start, watch, win } from './helpers';

test('first visit: choose a desktop, then it is remembered', async ({ page }) => {
  const errors = watch(page);
  await page.goto('/');
  await page.getByRole('button', { name: /Retro computing/ }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'retro95');
  await page.getByLabel(/What should we call you/).fill('Sam');
  await page.getByRole('button', { name: 'Start exploring' }).click();
  await expect(page.getByRole('navigation', { name: 'Taskbar' })).toBeVisible();
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'retro95');
  await expect(page.getByText('Welcome to your new desktop')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('windows drag, resize, snap, maximize, minimize, restore and close', async ({ page }) => {
  const errors = watch(page);
  await start(page);
  await open(page, 'calculator');
  const w = win(page, 'calculator');
  await expect(w.getByText('Scientific')).toBeVisible();
  await page.waitForTimeout(300);
  const a = (await w.boundingBox())!;
  const drag = async (fx: number, fy: number, tx: number, ty: number) => {
    await page.mouse.move(fx, fy);
    await page.mouse.down();
    await page.mouse.move((fx + tx) / 2, (fy + ty) / 2, { steps: 4 });
    await page.mouse.move(tx, ty, { steps: 4 });
    await page.mouse.up();
  };
  await drag(a.x + 120, a.y + 15, a.x + 20, a.y + 55);
  const b = (await w.boundingBox())!;
  expect(Math.round(b.x - a.x)).toBe(-100);
  expect(Math.round(b.y - a.y)).toBe(40);
  await drag(b.x + b.width - 6, b.y + b.height - 6, b.x + b.width + 74, b.y + b.height + 24);
  const c = (await w.boundingBox())!;
  expect(Math.round(c.width - b.width)).toBe(80);
  await drag(c.x + 120, c.y + 15, 2, 400);
  const d = (await w.boundingBox())!;
  expect(d.x).toBe(0);
  expect(Math.round(d.width)).toBe(683);
  await drag(300, d.y + 15, 600, 200);
  expect(Math.round((await w.boundingBox())!.width)).toBe(Math.round(c.width));
  await w.locator('header').dblclick({ position: { x: 150, y: 15 } });
  expect((await w.boundingBox())!.width).toBe(1366);
  await w.getByRole('button', { name: 'Minimize' }).click();
  await expect(w).toBeHidden();
  await page.getByRole('navigation', { name: 'Dock' }).getByRole('button', { name: 'Calculator' }).click();
  await expect(w).toBeVisible();
  await w.getByRole('button', { name: 'Close' }).click();
  await expect(page.locator('.win')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('session, virtual desktops and shortcuts', async ({ page }) => {
  await start(page);
  await open(page, 'calculator');
  await expect(win(page, 'calculator').getByRole('button', { name: 'equals' })).toBeVisible();
  await page.keyboard.press('Alt+2');
  await expect(win(page, 'calculator')).toBeHidden();
  await open(page, 'clock');
  await expect(win(page, 'clock').getByRole('button', { name: 'Alarms' })).toBeVisible();
  await page.keyboard.press('Alt+ArrowLeft');
  await page.waitForTimeout(500);
  const before = await win(page, 'clock').boundingBox();
  await page.reload();
  await expect(win(page, 'clock')).toBeVisible();
  expect(await win(page, 'clock').boundingBox()).toEqual(before);
  await page.keyboard.press('Alt+1');
  await expect(win(page, 'calculator')).toBeVisible();
  await page.keyboard.press('Alt+w');
  await expect(win(page, 'calculator')).toHaveCount(0);
});

test('search answers sums and finds files', async ({ page }) => {
  await start(page);
  await page.keyboard.press('Control+k');
  await page.locator('[aria-controls=search-results]').fill('12*(3+4)');
  await expect(page.getByRole('option', { name: /= 84/ })).toBeVisible();
  await page.locator('[aria-controls=search-results]').fill('welcome');
  await page.getByRole('option', { name: /Welcome\.md/ }).click();
  await expect(win(page, 'editor').getByRole('heading', { name: 'Welcome to BrowserOS' })).toBeVisible();
});

test('shared desktop link asks first, then applies', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'Other browsers do not let a test read the clipboard');
  await start(page);
  await open(page, 'themes');
  await win(page, 'themes').getByRole('button', { name: 'Themes', exact: true }).click();
  await win(page, 'themes')
    .getByRole('button', { name: /Space Quiet/ })
    .click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'space');
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await win(page, 'themes').getByRole('button', { name: 'Share my desktop' }).click();
  await expect(page.getByText('Link copied')).toBeVisible();
  const link = await page.evaluate(() => navigator.clipboard.readText());
  const other = await page.context().browser()!.newContext();
  const p2 = await other.newPage();
  await p2.goto(link);
  await p2.getByRole('button', { name: 'Use it' }).click();
  await expect(p2.locator('html')).toHaveAttribute('data-theme', 'space');
  await other.close();
});

test('nothing can be sent to another address', async ({ page }) => {
  await start(page);
  const sent = await page.evaluate(async () => {
    const blocked = new Promise<string>((ok) =>
      document.addEventListener('securitypolicyviolation', (e) => ok(e.effectiveDirective), { once: true }),
    );
    const ok = await fetch('https://example.com/', { mode: 'no-cors' }).then(
      () => true,
      () => false,
    );
    return [ok, await blocked];
  });
  expect(sent).toEqual([false, 'connect-src']);
});

test('menus answer the mouse', async ({ page }) => {
  await start(page);
  await page.mouse.click(700, 300, { button: 'right' });
  await page.getByRole('menuitem', { name: 'New folder' }).click();
  await expect(page.getByRole('menu')).toBeHidden();
  await expect(page.getByText('New folder')).toBeVisible();
  // An entry that opens a second menu.
  await page.mouse.click(700, 300, { button: 'right' });
  await page.getByRole('menuitem', { name: 'Icon size' }).click();
  await page.getByRole('menuitemcheckbox').last().click();
  await expect(page.getByRole('menu')).toHaveCount(0);
  // A press outside only closes it.
  await page.mouse.click(700, 300, { button: 'right' });
  await page.mouse.click(300, 600);
  await expect(page.getByRole('menu')).toHaveCount(0);
});
