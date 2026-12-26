import { AxeBuilder } from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { APPS } from '../../src/apps';
import { watch } from './helpers';

/** Every advertised app opens, renders something, throws nothing and has no serious accessibility problem. */
for (const app of APPS)
  test(`app: ${app.name}`, async ({ page }) => {
    const errors = watch(page);
    await page.addInitScript(() =>
      localStorage.setItem(
        'browseros.settings',
        JSON.stringify({ onboarded: true, widgets: [], motion: 'reduced' }),
      ),
    );
    await page.goto(`/?app=${app.id}`);
    const w = page.locator(`.win[data-app="${app.id}"]`);
    await expect(w).toBeVisible();
    await expect(w.getByRole('status').filter({ hasText: /^Opening/ })).toHaveCount(0, { timeout: 15_000 });
    await page.waitForTimeout(400);
    await expect(w.getByText('ran into a problem')).toHaveCount(0);
    expect((await w.locator('.win-body').innerHTML()).length).toBeGreaterThan(100);
    const axe = await new AxeBuilder({ page }).include(`.win[data-app="${app.id}"]`).analyze();
    expect(
      axe.violations
        .filter((v) => v.impact === 'critical' || v.impact === 'serious')
        .map((v) => `${v.id}: ${v.nodes[0].html.slice(0, 160)} ${v.nodes[0].any[0]?.message ?? ''}`),
    ).toEqual([]);
    expect(errors).toEqual([]);
  });
