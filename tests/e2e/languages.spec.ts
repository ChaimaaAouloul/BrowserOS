import { expect, test } from '@playwright/test';
import { APPS } from '../../src/apps';
import { start, watch, win } from './helpers';

test.use({ locale: 'fr-FR' });

test('follows the language of the browser, and the choice in Settings', async ({ page }) => {
  const errors = watch(page);
  await start(page);
  await expect(page.locator('html')).toHaveAttribute('lang', 'fr');
  await page.keyboard.press('Control+k');
  // Both the French and the English word find an app.
  const box = page.locator('[aria-controls=search-results]');
  const first = page.locator('#search-results').getByRole('option').first();
  await box.fill('calculatrice');
  await expect(first).toContainText('Calculatrice');
  await box.fill('chess');
  await expect(first).toContainText('Échecs');
  await box.fill('réglages');
  await first.click();
  const s = win(page, 'settings');
  await s
    .getByRole('button', { name: /Bureau|Apparence/ })
    .first()
    .click();
  await s.getByLabel('Langue').selectOption('en');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.locator('html')).toHaveAttribute('data-ready', 'true', { timeout: 20_000 });
  await expect(win(page, 'settings').getByLabel('Language')).toHaveValue('en');
  expect(errors).toEqual([]);
});

test('what people write is never translated', async ({ page }) => {
  await start(page);
  await page.goto('/?app=tasks');
  const t = win(page, 'tasks');
  const add = t.getByLabel('Nouvelle tâche');
  await add.fill('Open Settings');
  await add.press('Enter');
  await expect(t.getByText('Open Settings')).toBeVisible();
});

test('a new card in Boards', async ({ page }) => {
  const errors = watch(page);
  await start(page);
  await page.goto('/?app=kanban');
  const k = win(page, 'kanban');
  await k.getByRole('button', { name: 'Ajouter une carte' }).first().click();
  await page.keyboard.type('Acheter des fleurs');
  await page.keyboard.press('Enter');
  await expect(k.getByText('Acheter des fleurs')).toBeVisible();
  expect(errors).toEqual([]);
});

test.describe('in Spanish', () => {
  test.use({ locale: 'es-ES' });
  test('the desktop and the quick task work', async ({ page }) => {
    const errors = watch(page);
    await start(page);
    await expect(page.locator('html')).toHaveAttribute('lang', 'es');
    await page.goto('/?app=tasks');
    const t = win(page, 'tasks');
    await t.getByLabel('Nueva tarea').fill('Comprar pan mañana !!');
    await page.keyboard.press('Enter');
    await expect(t.getByText('Comprar pan', { exact: true })).toBeVisible();
    await t.getByLabel('Nueva tarea').fill('Llamar a Ana por la mañana');
    await page.keyboard.press('Enter');
    await expect(t.getByText('Llamar a Ana por la mañana')).toBeVisible();
    expect(errors).toEqual([]);
  });
});

test.describe('in Arabic', () => {
  test.use({ locale: 'ar' });
  test('the desktop runs from right to left', async ({ page }) => {
    const errors = watch(page);
    await start(page);
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    const width = page.viewportSize()!.width;
    const icon = (await page.locator('[data-icon]').first().boundingBox())!;
    expect(icon.x).toBeGreaterThan(width / 2);
    await page.goto('/?app=tasks');
    const t = win(page, 'tasks');
    await t.getByLabel('مهمة جديدة').fill('شراء الخبز غدا !!');
    await page.keyboard.press('Enter');
    await expect(t.getByText('شراء الخبز', { exact: true })).toBeVisible();
    await page.goto('/?app=calculator');
    const c = win(page, 'calculator');
    const [seven, eight] = await Promise.all(
      ['7', '8'].map((n) => c.getByRole('button', { name: n, exact: true }).boundingBox()),
    );
    expect(seven!.x).toBeLessThan(eight!.x);
    expect(errors).toEqual([]);
  });
});

// Words that the code also uses as names must not be translated: an app that mixes them up breaks only in other languages.
for (const part of [0, 1, 2, 3])
  test(`apps open in Arabic, part ${part + 1}`, async ({ browser }) => {
    test.setTimeout(120_000);
    const context = await browser.newContext({ locale: 'ar' });
    const page = await context.newPage();
    const errors = watch(page);
    await page.addInitScript(() => {
      localStorage.removeItem('browseros.session');
      localStorage.setItem(
        'browseros.settings',
        JSON.stringify({ onboarded: true, widgets: [], motion: 'reduced' }),
      );
    });
    for (const app of APPS.filter((_, i) => i % 4 === part)) {
      await page.goto(`/?app=${app.id}`);
      const w = win(page, app.id);
      await expect(w.locator('.win-body')).toBeVisible();
      await expect(w.getByRole('status').filter({ hasText: /^جارٍ فتح/ })).toHaveCount(0);
      await page.waitForTimeout(150);
      await expect(w.getByText(/^واجه .+ مشكلة$/), app.id).toHaveCount(0);
    }
    expect(errors).toEqual([]);
    await context.close();
  });
