import { expect, test } from '@playwright/test';
import { open, start, watch, win } from './helpers';

test('pixel art: draw, animate, export a GIF, then edit it as a photo', async ({ page }) => {
  const errors = watch(page);
  await start(page, { widgets: [] });
  await open(page, 'Pixel Art');
  const w = win(page, 'pixel-art');
  const c = w.getByRole('application');
  await c.click({ position: { x: 60, y: 60 } });
  await w.getByRole('button', { name: 'Duplicate frame' }).click();
  await w.getByRole('button', { name: 'Fill' }).click();
  await c.click({ position: { x: 200, y: 200 } });
  await w.getByRole('button', { name: 'Export' }).click();
  await w.getByRole('button', { name: 'Animation as GIF' }).click();
  await page.getByRole('dialog', { name: 'Save as' }).getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Saved to /Pictures/Pixel art.gif')).toBeVisible();
  // The browser itself can decode our file.
  await open(page, 'Photo Editor');
  const p = win(page, 'photo-editor');
  await p.getByRole('button', { name: 'Choose a picture' }).click();
  await page.getByRole('dialog').getByText('Pixel art.gif').click();
  await page.getByRole('dialog').getByRole('button', { name: 'Open' }).click();
  await p.getByRole('button', { name: 'Noir' }).click();
  await expect(p.getByRole('img', { name: /Noir filter/ })).toBeVisible();
  await p.getByRole('button', { name: 'Crop', exact: true }).click();
  await p.getByRole('button', { name: '16:9' }).click();
  await p.getByRole('button', { name: 'Save a copy' }).click();
  await page.getByRole('dialog', { name: 'Save as' }).getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Saved to /Pictures/Pixel art edited.png')).toBeVisible();
  expect(errors).toEqual([]);
});

test('poster and wallpaper: edit text, save, use as wallpaper', async ({ page }) => {
  const errors = watch(page);
  await start(page, { widgets: [] });
  await open(page, 'Poster');
  const w = win(page, 'poster');
  await w.getByRole('button', { name: 'NIGHT SWIMMERS' }).click();
  await w.getByLabel('Text', { exact: true }).fill('MORNING RUN');
  await w.getByRole('button', { name: 'Picture', exact: true }).click();
  await page.getByRole('dialog', { name: 'Save as' }).getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Saved to /Pictures/Poster.png')).toBeVisible();
  await open(page, 'Wallpaper Studio');
  await win(page, 'wallpaper-studio').getByRole('button', { name: 'Tiles' }).click();
  await win(page, 'wallpaper-studio').getByRole('button', { name: 'Use as wallpaper' }).click();
  await expect
    .poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('browseros.settings')!).wallpaper.style))
    .toBe('tiles');
  expect(errors).toEqual([]);
});

test('music apps: play, record and save audio', async ({ page }) => {
  const errors = watch(page);
  await start(page, { widgets: [] });
  await open(page, 'Piano');
  const w = win(page, 'piano');
  await w.getByRole('button', { name: 'Record', exact: true }).click();
  for (const k of ['a', 's', 'd']) await page.keyboard.press(k, { delay: 80 });
  await w.getByRole('button', { name: 'Stop', exact: true }).click();
  await w.getByRole('button', { name: 'Save recording' }).click();
  await page.getByRole('dialog', { name: 'Save as' }).getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Saved to /Music/Piano recording.wav')).toBeVisible();
  await open(page, 'Drum Machine');
  const d = win(page, 'drums');
  await d.getByRole('button', { name: 'Tom, step 3' }).click();
  await expect(d.getByRole('button', { name: 'Tom, step 3' })).toHaveAttribute('aria-pressed', 'true');
  await d.getByRole('button', { name: 'Play', exact: true }).click();
  await page.waitForTimeout(500);
  await d.getByRole('button', { name: 'Stop', exact: true }).click();
  await open(page, 'Music Studio');
  await win(page, 'music-studio').getByRole('button', { name: 'Save audio' }).click();
  await page.getByRole('dialog', { name: 'Save as' }).getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Saved to /Music/My song.wav')).toBeVisible();
  expect(errors).toEqual([]);
});
