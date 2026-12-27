import { expect, test } from '@playwright/test';
import { open, start, watch, win } from './helpers';

test('calendar: move one of a series with the mouse, delete those after it, a holiday of several days', async ({
  page,
}) => {
  const errors = watch(page);
  await page.clock.setFixedTime(new Date('2026-12-09T08:00:00'));
  await start(page);
  await open(page, 'Calendar');
  const w = win(page, 'calendar');
  await w.getByRole('button', { name: 'New event' }).click();
  await w.getByLabel('Title').fill('Piano');
  await w.getByLabel('Repeat').selectOption({ label: 'Every week' });
  await w.getByRole('button', { name: 'Save' }).click();
  const day = (d: number) => w.locator(`[data-day="2026-12-${String(d).padStart(2, '0')}"]`);
  const piano = (d: number) => day(d).getByRole('button', { name: /Piano/ });
  await expect(w.getByRole('button', { name: /Piano/ })).toHaveCount(4);

  const [a, b] = [(await piano(16).boundingBox())!, (await day(18).boundingBox())!];
  await page.mouse.move(a.x + 20, a.y + 6);
  await page.mouse.down();
  await page.mouse.move(a.x + 60, a.y + 10, { steps: 3 });
  await page.mouse.move(b.x + 30, b.y + 50, { steps: 5 });
  await page.mouse.up();
  await expect(piano(18)).toBeVisible();
  await expect(piano(16)).toHaveCount(0);
  await expect(piano(23)).toBeVisible();
  await expect(w.getByLabel('Title')).toHaveCount(0);

  await piano(23).click();
  await w.getByLabel('Change or delete').selectOption({ label: 'This one and those after it' });
  await w.getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(w.getByRole('button', { name: /Piano/ })).toHaveCount(2);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(w.getByRole('button', { name: /Piano/ })).toHaveCount(4);
  await piano(23).click();
  await w.getByLabel('Change or delete').selectOption('on');
  await w.getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(w.getByRole('button', { name: /Piano/ })).toHaveCount(2);

  await w.getByRole('button', { name: 'New event' }).click();
  await w.getByLabel('Title').fill('Holiday');
  await w.getByLabel('All day').check();
  await w.getByLabel('First day').fill('2026-12-22');
  await w.getByLabel('Last day').fill('2026-12-24');
  await w.getByRole('button', { name: 'Save' }).click();
  await expect(w.getByRole('button', { name: 'Holiday' })).toHaveCount(3);

  // In the week, pulling moves the time and the lower edge changes the end.
  await w.getByRole('button', { name: 'Week', exact: true }).click();
  const c = (await piano(9).boundingBox())!;
  await page.mouse.move(c.x + 20, c.y + 20);
  await page.mouse.down();
  await page.mouse.move(c.x + 22, c.y + 44, { steps: 4 });
  await page.mouse.up();
  await expect(piano(9)).toContainText('09:30 to 10:30');
  const d = (await piano(9).boundingBox())!;
  await page.mouse.move(d.x + 20, d.y + d.height - 3);
  await page.mouse.down();
  await page.mouse.move(d.x + 20, d.y + d.height + 45, { steps: 4 });
  await page.mouse.up();
  await expect(piano(9)).toContainText('09:30 to 11:30');
  expect(errors).toEqual([]);
});
