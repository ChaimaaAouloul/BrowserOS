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
