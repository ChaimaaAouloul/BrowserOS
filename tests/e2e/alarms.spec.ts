import { expect, test } from '@playwright/test';
import { open, start, watch, win } from './helpers';

test('alarms: two at the same minute ring once, wait five minutes, and only one tab makes a sound', async ({
  page,
  context,
}) => {
  const errors = watch(page);
  // Counts the sounds each tab makes.
  await context.addInitScript(() => {
    const w = window as unknown as { sounds: number };
    w.sounds = 0;
    const play = OscillatorNode.prototype.start;
    OscillatorNode.prototype.start = function (...a: [number?]) {
      w.sounds++;
      return play.apply(this, a);
    };
  });
  await context.clock.install({ time: new Date('2026-12-28T07:29:30') });
  await start(page);
  await open(page, 'Clock');
  const w = win(page, 'clock');
  await w.getByRole('button', { name: 'Alarms' }).click();
  for (const name of ['Train', 'Bread']) {
    await w.getByLabel('Alarm time').fill('07:30');
    await w.getByLabel('Label').fill(name);
    await w.getByRole('button', { name: 'Add alarm' }).click();
  }
  await page.waitForTimeout(500);
  const other = await context.newPage();
  await start(other);
  await context.clock.runFor(40_000);
  const ring = page.getByRole('alertdialog');
  await expect(ring).toContainText('Alarm 07:30');
  await expect(ring).toContainText('Train');
  await expect(ring).toContainText('Bread');
  await expect(other.getByRole('alertdialog')).toBeVisible();
  const heard = await Promise.all(
    [page, other].map((p) => p.evaluate(() => (window as unknown as { sounds: number }).sounds > 9)),
  );
  expect(heard.filter(Boolean)).toHaveLength(1);
  // Both were meant for once: neither rings tomorrow.
  await expect(w.getByRole('switch', { checked: true })).toHaveCount(0);

  await ring.getByRole('button', { name: '5 more minutes' }).click();
  await expect(ring).toHaveCount(0);
  await context.clock.runFor(1000);
  await expect(other.getByRole('alertdialog')).toHaveCount(0);
  await context.clock.runFor(300_000);
  await expect(ring).toBeVisible();
  await ring.getByRole('button', { name: 'Stop' }).click();
  await expect(ring).toHaveCount(0);
  expect(errors).toEqual([]);
});
