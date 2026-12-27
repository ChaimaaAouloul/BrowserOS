import { expect, test } from '@playwright/test';
import { APPS } from '../../src/apps';
import { start, watch } from './helpers';

test('phone: home, launcher, app full screen, switcher', async ({ page }) => {
  const errors = watch(page);
  await start(page);
  await page.getByRole('button', { name: /^All \d+ apps/ }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Calculator' }).click();
  const w = page.locator('.win[data-app=calculator]');
  const box = (await w.boundingBox())!;
  expect(box.x).toBe(0);
  expect(box.width).toBe(page.viewportSize()!.width);
  await page.getByRole('button', { name: 'Home', exact: true }).click();
  await expect(w).toBeHidden();
  await page.getByRole('button', { name: /Open apps/ }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Calculator', exact: true }).click();
  await expect(w).toBeVisible();
  expect(errors).toEqual([]);
});

test('phone: no app overflows sideways', async ({ page }) => {
  test.setTimeout(240_000);
  await start(page);
  const wide: string[] = [];
  for (const app of APPS) {
    await page.goto(`/?app=${app.id}`);
    const body = page.locator(`.win[data-app="${app.id}"] .win-body`);
    await expect(body).toBeVisible();
    await expect(body.getByText(/^Opening/)).toHaveCount(0);
    await page.waitForTimeout(150);
    const over = await body.evaluate((el) => el.scrollWidth - el.clientWidth);
    if (over > 1) wide.push(`${app.id} (${over}px)`);
    await page.evaluate(() => localStorage.removeItem('browseros.session'));
  }
  expect(wide).toEqual([]);
});

test.describe('iPhone', () => {
  test.use({
    userAgent:
      'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1',
  });
  test('a finger held on a file opens its menu, and several files can be chosen', async ({ page }) => {
    const errors = watch(page);
    await start(page);
    await page.goto('/?app=files');
    const w = page.locator('.win[data-app=files]');
    const item = w.getByRole('option', { name: 'Documents' });
    const touch = (type: string) =>
      item.evaluate((el, t) => {
        const r = el.getBoundingClientRect();
        const at = { clientX: r.x + 20, clientY: r.y + 20, bubbles: true, isPrimary: true };
        el.dispatchEvent(new PointerEvent(t, { ...at, pointerType: 'touch', pointerId: 5 }));
      }, type);
    // A short touch does nothing, a long one opens the menu.
    await touch('pointerdown');
    await touch('pointerup');
    await page.waitForTimeout(700);
    await expect(page.getByRole('menu')).toHaveCount(0);
    await touch('pointerdown');
    await page.getByRole('menuitem', { name: 'Details' }).click();
    await expect(page.getByRole('dialog').getByText(/Files inside: \d+/)).toBeVisible();
    await page.getByRole('button', { name: 'Close' }).last().click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await w.getByRole('button', { name: 'Select' }).click();
    await item.tap();
    await w.getByRole('option', { name: 'Music' }).tap();
    await expect(w.getByText(/^2 selected/)).toBeVisible();
    expect(errors).toEqual([]);
  });
});
