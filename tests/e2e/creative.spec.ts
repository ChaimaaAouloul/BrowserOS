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

test('music: titles from the files, favourites, a playlist and search', async ({ page }) => {
  const errors = watch(page);
  await start(page, { widgets: [] });
  const mp3 = (title: string, artist: string) => {
    const f = (id: string, v: string) => {
      const b = Buffer.concat([Buffer.from([3]), Buffer.from(v)]);
      return Buffer.concat([Buffer.from(id), Buffer.from([0, 0, 0, b.length, 0, 0]), b]);
    };
    const body = Buffer.concat([f('TIT2', title), f('TPE1', artist)]);
    return Buffer.concat([Buffer.from('ID3'), Buffer.from([4, 0, 0, 0, 0, 0, body.length]), body]);
  };
  await open(page, 'Music');
  const w = win(page, 'music');
  await w.locator('input[type=file]').setInputFiles([
    { name: 'track01.mp3', mimeType: 'audio/mpeg', buffer: mp3('Harbour', 'Nora') },
    { name: 'track02.mp3', mimeType: 'audio/mpeg', buffer: mp3('Night bus', 'Sami') },
    { name: 'plain.mp3', mimeType: 'audio/mpeg', buffer: Buffer.from([255, 251, 0, 0]) },
  ]);
  await expect(w.getByText('Harbour')).toBeVisible();
  await expect(w.getByText('Nora')).toBeVisible();
  await expect(w.getByText('plain')).toBeVisible();
  await w.getByRole('button', { name: 'Favourite: Harbour' }).click();
  await w.getByRole('button', { name: 'Options for Night bus' }).click();
  await page.getByRole('menuitem', { name: 'New playlist with this' }).click();
  await page.getByRole('dialog').getByRole('textbox').fill('Road');
  await page.keyboard.press('Enter');
  await w.getByLabel('Playlist', { exact: true }).selectOption({ label: 'Road' });
  await expect(w.getByRole('listitem')).toHaveCount(1);
  await expect(w.getByText('Night bus')).toBeVisible();
  await w.getByLabel('Playlist', { exact: true }).selectOption({ label: 'Favourites' });
  await expect(w.getByText('Harbour')).toBeVisible();
  await expect(w.getByRole('listitem')).toHaveCount(1);
  await w.getByLabel('Playlist', { exact: true }).selectOption({ label: 'All music' });
  await w.getByLabel('Search music').fill('sami');
  await expect(w.getByRole('listitem')).toHaveCount(1);
  expect(errors).toEqual([]);
});

test('collage: the pictures and their frame are there again after closing', async ({ page }) => {
  const errors = watch(page);
  await start(page, { widgets: [] });
  await open(page, 'Collage');
  const w = win(page, 'collage');
  await w.getByRole('button', { name: 'Choose pictures' }).click();
  const d = page.getByRole('dialog');
  await d.getByText('Tide.png').click();
  await d.getByRole('button', { name: /^(Open|Choose)/ }).click();
  await expect(w.getByRole('img', { name: 'Collage of 1 pictures' })).toBeVisible();
  await w
    .getByRole('radio', { name: 'Wide' })
    .or(w.getByRole('button', { name: 'Wide' }))
    .click();
  const shape = async () => {
    const b = (await w.getByRole('img', { name: /^Collage/ }).boundingBox())!;
    return Math.round((b.width / b.height) * 100);
  };
  await expect.poll(shape).toBe(178);
  await w.getByRole('button', { name: 'Close', exact: true }).click();
  await open(page, 'Collage');
  await expect.poll(shape).toBe(178);
  await expect(w.getByRole('img', { name: 'Collage of 1 pictures' })).toBeVisible();
  expect(errors).toEqual([]);
});

test('photo editor: closing with changes asks first', async ({ page }) => {
  await start(page, { widgets: [] });
  await open(page, 'Photo Editor');
  const w = win(page, 'photo-editor');
  await w.getByRole('button', { name: 'Choose a picture' }).click();
  const d = page.getByRole('dialog');
  await d.getByText('Tide.png').click();
  await d.getByRole('button', { name: 'Open' }).click();
  await w.getByRole('button', { name: 'Undo' }).waitFor();
  await w.getByText('Crop', { exact: true }).click();
  await w
    .getByRole('button', { name: '1:1' })
    .or(w.getByRole('radio', { name: '1:1' }))
    .click();
  await w.getByRole('button', { name: 'Close', exact: true }).click();
  await expect(page.getByText('Save changes to “Tide.png”?')).toBeVisible();
  await page.getByRole('button', { name: 'Cancel' }).click();
  await expect(w).toBeVisible();
  await w.getByRole('button', { name: 'Close', exact: true }).click();
  await page.getByRole('button', { name: 'Do not save' }).click();
  await expect(w).toBeHidden();
});

test('vision board: a card deleted with the keyboard can be brought back', async ({ page }) => {
  await start(page, { widgets: [] });
  await open(page, 'Vision Board');
  const w = win(page, 'vision-board');
  await w.getByRole('button', { name: 'Note', exact: true }).click();
  await w.getByRole('textbox', { name: 'Text' }).fill('A year by the sea');
  const card = w.getByRole('group', { name: 'Note: A year by the sea' });
  await card.focus();
  await page.keyboard.press('Backspace');
  await expect(card).toHaveCount(0);
  await page.getByRole('button', { name: 'Undo', exact: true }).last().click();
  await expect(card).toBeVisible();
});
