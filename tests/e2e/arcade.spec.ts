import { expect, test } from '@playwright/test';
import { open, start, watch, win } from './helpers';

test('arcade games run, score and pause', async ({ page }) => {
  const errors = watch(page);
  await start(page, { widgets: [] });
  await open(page, 'Falling Blocks');
  const b = win(page, 'blocks');
  await b.getByRole('button', { name: 'Start' }).click();
  await page.locator('body').press('Space');
  await expect(b.getByRole('img', { name: /score [1-9]/ })).toBeVisible();
  for (const [name, id] of [
    ['Pong', 'pong'],
    ['Brick Breaker', 'breakout'],
    ['Paper Bird', 'flappy'],
  ]) {
    await open(page, name);
    await win(page, id).getByRole('button', { name: 'Start' }).click();
    await page.waitForTimeout(300);
  }
  // Another window is active now, so the first game waits.
  await expect(b.getByRole('heading', { name: 'Paused' })).toBeAttached();
  expect(errors).toEqual([]);
});

test('words: guess with the keyboard, result is kept', async ({ page }) => {
  await start(page, { widgets: [] });
  await open(page, 'Words');
  const w = win(page, 'words');
  await expect(w.getByRole('button', { name: 'Enter word' })).toBeVisible();
  await page.keyboard.type('crane');
  await page.keyboard.press('Enter');
  await expect(w.getByRole('row').first().getByRole('cell').first()).toHaveAccessibleName(/^c, /);
  await page.waitForTimeout(600);
  await page.reload();
  await expect(win(page, 'words').getByRole('row').first().getByRole('cell').first()).toHaveAccessibleName(
    /^c, /,
  );
});

test('pet, garden and aquarium: look after them', async ({ page }) => {
  const errors = watch(page);
  await start(page, { widgets: [] });
  await open(page, 'Virtual Pet');
  const p = win(page, 'pet');
  await p.getByRole('button', { name: 'Dragon' }).click();
  await p.getByLabel('Name').fill('Ember');
  await p.getByRole('button', { name: 'Adopt' }).click();
  const food = p.getByRole('meter', { name: 'Food' });
  const before = Number(await food.getAttribute('aria-valuenow'));
  await p.getByRole('button', { name: 'Feed' }).click();
  await expect.poll(async () => Number(await food.getAttribute('aria-valuenow'))).toBeGreaterThan(before);
  await open(page, 'Garden');
  const g = win(page, 'garden');
  await g.getByRole('button', { name: /Bed 1, Empty bed/ }).click();
  await g.getByRole('button', { name: /Bed 1, Daisy/ }).click();
  await expect(g.getByText('under a minute left')).toBeVisible();
  await open(page, 'Aquarium');
  const a = win(page, 'aquarium');
  await a.getByRole('button', { name: /^Fish/ }).click();
  await a.getByRole('button', { name: 'Add a Puffer' }).click();
  await expect(a.getByRole('button', { name: 'Fish (7)' })).toBeVisible();
  expect(errors).toEqual([]);
});

test('typing and maze react to the keyboard', async ({ page }) => {
  await start(page, { widgets: [] });
  await open(page, 'Maze');
  const m = win(page, 'maze');
  await expect(m.getByRole('img', { name: /row 1, column 1 / })).toBeVisible();
  for (const k of ['ArrowRight', 'ArrowDown']) await page.locator('body').press(k);
  await expect(m.getByRole('img', { name: /row 1, column 1 / })).toHaveCount(0);
  await open(page, 'Typing');
  const t = win(page, 'typing');
  await t.getByLabel('Type the text here').pressSequentially('zzzz');
  await expect(t.getByText('0%')).toBeVisible();
});
