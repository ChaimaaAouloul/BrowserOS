import { expect, test, type Page } from '@playwright/test';
import { strToU8, zipSync } from 'fflate';
import { open, start, watch, win, withVoice } from './helpers';

/** Real, tiny files made in the browser, so the tests ship no media. */
const film = (page: Page) =>
  page.evaluate(async () => {
    const c = document.createElement('canvas');
    c.width = 160;
    c.height = 90;
    const g = c.getContext('2d')!;
    const r = new MediaRecorder(c.captureStream(20), { mimeType: 'video/webm' });
    const parts: Blob[] = [];
    r.ondataavailable = (e) => parts.push(e.data);
    r.start();
    for (let i = 0; i < 20; i++) {
      g.fillStyle = `hsl(${i * 18} 70% 50%)`;
      g.fillRect(0, 0, 160, 90);
      await new Promise((ok) => setTimeout(ok, 60));
    }
    await new Promise((ok) => ((r.onstop = ok), r.stop()));
    return [...new Uint8Array(await new Blob(parts).arrayBuffer())];
  });

test('kitchen: a recipe goes to the shopping list and stays there', async ({ page }) => {
  const errors = watch(page);
  await start(page, { widgets: [] });
  await open(page, 'Recipes');
  const r = win(page, 'recipes');
  await r
    .getByRole('button', { name: /Shakshuka/ })
    .first()
    .click();
  await r.getByRole('button', { name: /shopping list/i }).click();
  await open(page, 'Shopping');
  const s = win(page, 'shopping');
  await expect(s.getByText('1 red pepper')).toBeVisible();
  await page.waitForTimeout(500);
  await page.reload();
  await expect(win(page, 'shopping').getByText('1 red pepper')).toBeVisible();
  expect(errors).toEqual([]);
});

test('cozy room: furniture moves, stays, and lights switch', async ({ page }) => {
  const errors = watch(page);
  await start(page, { widgets: [] });
  await open(page, 'Cozy Room');
  const w = win(page, 'cozy-room');
  await w.getByRole('button', { name: 'Arrange' }).click();
  const sofa = w.getByRole('button', { name: 'Sofa' });
  const before = (await sofa.boundingBox())!;
  await page.mouse.move(before.x + before.width / 2, before.y + before.height / 2);
  await page.mouse.down();
  await page.mouse.move(before.x + before.width / 2 + 60, before.y + before.height / 2, { steps: 4 });
  await page.mouse.up();
  expect((await sofa.boundingBox())!.x).toBeGreaterThan(before.x + 40);
  await w.getByRole('button', { name: 'Remove' }).click();
  await expect(sofa).toHaveCount(0);
  await w.getByRole('button', { name: 'Done' }).click();
  await w.getByRole('button', { name: 'Floor lamp: Switch' }).click();
  await page.waitForTimeout(500);
  await page.reload();
  await expect(win(page, 'cozy-room').getByRole('button', { name: 'Floor lamp: Switch' })).toBeVisible();
  await win(page, 'cozy-room').getByRole('button', { name: 'Arrange' }).click();
  await expect(win(page, 'cozy-room').getByRole('button', { name: 'Sofa' })).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('sounds play and stop, a vision board becomes a picture', async ({ page }) => {
  const errors = watch(page);
  await start(page, { widgets: [] });
  await open(page, 'Ambient Sounds');
  const a = win(page, 'ambient');
  await a.getByRole('button', { name: 'Storm at home' }).click();
  await expect(a.getByRole('button', { name: 'Pause' })).toBeVisible();
  await a.getByRole('button', { name: 'Pause' }).click();
  await expect(a.getByRole('button', { name: 'Play', exact: true })).toBeVisible();
  await open(page, 'Vision Board');
  const v = win(page, 'vision-board');
  await v.getByRole('button', { name: 'Word' }).click();
  await v.getByLabel('Text', { exact: true }).fill('Learn to sail');
  await v.getByRole('button', { name: 'Save picture' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Saved to Pictures')).toBeVisible();
  await open(page, 'Photo Gallery');
  await expect(win(page, 'gallery').getByRole('button', { name: 'Vision board.png' })).toBeVisible();
  expect(errors).toEqual([]);
});

test('gallery: open, favourite and bring back from the trash', async ({ page }) => {
  const errors = watch(page);
  await start(page, { widgets: [] });
  await open(page, 'Photo Gallery');
  const g = win(page, 'gallery');
  await g.getByRole('button', { name: 'Tide.png' }).click();
  await expect(g.getByRole('img', { name: 'Tide.png' })).toBeVisible();
  await g.getByRole('button', { name: 'Favourite' }).click();
  await page.keyboard.press('ArrowRight');
  await expect(g.getByRole('img', { name: 'Tide.png' })).toHaveCount(0);
  await g.getByRole('button', { name: 'Back to all pictures' }).click();
  await g.getByLabel('Album').selectOption('Favourites');
  await g.getByRole('button', { name: 'Tide.png' }).click();
  await g.getByRole('button', { name: 'Move to Trash' }).click();
  await expect(g.getByText('No favourites yet')).toBeVisible();
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(g.getByRole('button', { name: 'Tide.png' })).toBeVisible();
  // Several at once: into a new album, then to the Trash and back.
  await g.getByLabel('Album').selectOption('');
  const count = await g.getByRole('listitem').count();
  await g.getByRole('button', { name: 'Select', exact: true }).click();
  await g.getByRole('listitem').getByRole('button').nth(0).click();
  await g.getByRole('listitem').getByRole('button').nth(1).click();
  await expect(g.getByText('2 chosen')).toBeVisible();
  await g.getByRole('button', { name: 'Move to an album' }).click();
  await page.getByRole('menuitem', { name: 'New album' }).click();
  await page.getByRole('dialog').getByRole('textbox').fill('Summer');
  await page.keyboard.press('Enter');
  await expect(page.getByText('2 moved to “Summer”')).toBeVisible();
  await g.getByLabel('Album').selectOption({ label: 'Summer' });
  await expect(g.getByRole('listitem')).toHaveCount(2);
  await g.getByLabel('Album').selectOption('');
  await g.getByRole('button', { name: 'Select', exact: true }).click();
  await g.getByRole('button', { name: 'All', exact: true }).click();
  await g.getByRole('button', { name: 'Move to Trash' }).click();
  await expect(g.getByText('No pictures yet')).toBeVisible();
  await page.getByRole('button', { name: 'Undo' }).last().click();
  await expect(g.getByRole('listitem')).toHaveCount(count);
  expect(errors).toEqual([]);
});

test('video plays, slideshow runs and becomes a film', async ({ page }) => {
  const errors = watch(page);
  await start(page, { widgets: [] });
  test.skip(
    await page.evaluate(() => typeof MediaRecorder === 'undefined'),
    'This browser build cannot record',
  );
  const bytes = await film(page);
  await open(page, 'Video Player');
  const v = win(page, 'video');
  await v
    .locator('input[type=file]:not([webkitdirectory])')
    .setInputFiles({ name: 'Colours.webm', mimeType: 'video/webm', buffer: Buffer.from(bytes) });
  await expect(v.getByLabel('Position')).toBeVisible();
  await expect
    .poll(() => v.locator('video').evaluate((e: HTMLVideoElement) => e.currentTime))
    .toBeGreaterThan(0.2);
  await v.getByLabel('Speed').selectOption('2');
  expect(await v.locator('video').evaluate((e: HTMLVideoElement) => e.playbackRate)).toBe(2);
  await open(page, 'Slideshow');
  const s = win(page, 'slideshow');
  await s.getByRole('button', { name: 'Choose pictures' }).click();
  const d = page.getByRole('dialog');
  await d.getByText('Tide.png').click();
  await d.getByRole('button', { name: /^(Open|Choose)/ }).click();
  await s.getByLabel('Seconds per picture').fill('2');
  await s.getByRole('button', { name: 'Play' }).click();
  await expect(s.getByRole('img', { name: 'Slideshow of 1 pictures' })).toBeVisible();
  await s.getByRole('button', { name: 'Stop' }).click();
  await s.getByRole('button', { name: 'Save as film' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Save' }).click({ timeout: 15000 });
  await expect(page.getByText('Film saved to Videos')).toBeVisible();
  expect(errors).toEqual([]);
});

test('books: an EPUB opens, pages turn and the place is remembered', async ({ page }) => {
  const errors = watch(page);
  await start(page, { widgets: [] });
  const words = '<p>The tide came in slowly and nobody on the pier looked up from their work.</p>'.repeat(
    120,
  );
  const epub = zipSync({
    'META-INF/container.xml': strToU8(
      '<container><rootfiles><rootfile full-path="b.opf"/></rootfiles></container>',
    ),
    'b.opf': strToU8(
      '<package xmlns:dc="http://purl.org/dc/elements/1.1/"><metadata><dc:title>Tide</dc:title></metadata><manifest><item id="a" href="a.xhtml"/><item id="b" href="b.xhtml"/></manifest><spine><itemref idref="a"/><itemref idref="b"/></spine></package>',
    ),
    'a.xhtml': strToU8(`<html><body><h1>One</h1>${words}</body></html>`),
    'b.xhtml': strToU8('<html><body><h1>Two</h1><p>The end of it.</p></body></html>'),
  });
  await open(page, 'E-book Reader');
  const w = win(page, 'ebook');
  await w
    .locator('input[type=file]:not([webkitdirectory])')
    .setInputFiles({ name: 'Tide.epub', mimeType: 'application/epub+zip', buffer: Buffer.from(epub) });
  await w.getByRole('button', { name: /Tide/ }).click();
  await expect(w.getByText(/^Page 1 of \d+/)).toBeVisible();
  await w.getByRole('button', { name: 'Next page' }).click();
  await w.getByRole('button', { name: 'Next page' }).click();
  await expect(w.getByText(/^Page 3 of/)).toBeVisible();
  await w.getByRole('button', { name: 'Library' }).click();
  await w.getByRole('button', { name: /Tide/ }).click();
  await expect(w.getByText(/^Page 3 of/)).toBeVisible();
  await w.getByRole('button', { name: 'Contents' }).click();
  await w.getByRole('button', { name: 'Two', exact: true }).click();
  await expect(w.getByText('The end of it.')).toBeInViewport();
  await w.getByRole('button', { name: 'Search in this book' }).click();
  await w.getByLabel('Words to find').fill('slowly and nobody');
  await w
    .getByRole('button', { name: /slowly and nobody/ })
    .nth(100)
    .click();
  await expect(w.getByText(/^Page \d+ of/)).toBeVisible();
  await expect(w.locator('.book-text p').nth(100)).toBeInViewport();
  expect(errors).toEqual([]);
});

test('books: an Arabic book turns its pages from right to left', async ({ page }) => {
  await start(page, { widgets: [] });
  await open(page, 'E-book Reader');
  const w = win(page, 'ebook');
  const text = Array.from({ length: 200 }, (_, i) => `الفقرة ${i} من قصة طويلة عن البحر والمدينة`).join(
    '\n\n',
  );
  await w
    .locator('input[type=file]')
    .setInputFiles({ name: 'bahr.txt', mimeType: 'text/plain', buffer: Buffer.from(text) });
  await w.getByRole('button', { name: /bahr/ }).click();
  await expect(w.locator('.book-text p').first()).toBeInViewport();
  const [next, back] = [
    w.getByRole('button', { name: 'Next page' }),
    w.getByRole('button', { name: 'Previous page' }),
  ];
  expect((await next.boundingBox())!.x).toBeLessThan((await back.boundingBox())!.x);
  await next.click();
  await expect(w.getByText(/^Page 2 of/)).toBeVisible();
  await expect(w.locator('.book-text p').first()).not.toBeInViewport();
  await page.keyboard.press('ArrowLeft');
  await expect(w.getByText(/^Page 3 of/)).toBeVisible();
  await w.getByRole('button', { name: 'Search in this book' }).click();
  await w.getByLabel('Words to find').fill('الفقرة 150');
  await w.getByRole('button', { name: /الفقرة 150/ }).click();
  await expect(w.locator('.book-text p').nth(150)).toBeInViewport();
});

test('widgets: habits tick in both places, countdown and sounds respond', async ({ page }) => {
  const errors = watch(page);
  await start(page, {
    widgets: [
      { id: 'a', type: 'habits', x: 700, y: 20 },
      { id: 'b', type: 'sounds', x: 700, y: 260 },
      { id: 'c', type: 'countdown', x: 700, y: 480 },
    ],
  });
  await open(page, 'Habits');
  await win(page, 'habits').getByRole('button', { name: 'Drink water' }).click();
  await page.keyboard.press('Alt+m');
  await page.getByRole('checkbox', { name: 'Drink water' }).check();
  await expect(page.getByText('Habits, 1 of 1')).toBeVisible();
  await page.getByRole('button', { name: 'Beach' }).click();
  await expect(page.getByRole('button', { name: 'Beach' })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Beach' }).click();
  await expect(page.getByRole('button', { name: 'Beach' })).toHaveAttribute('aria-pressed', 'false');
  await page.getByRole('button', { name: 'Countdowns' }).click();
  await expect(win(page, 'countdowns')).toBeVisible();
  expect(errors).toEqual([]);
});

test('widgets: shopping, pet and recent files work from the desktop', async ({ page }) => {
  const errors = watch(page);
  await start(page, {
    widgets: ['shopping', 'pet', 'files'].map((type, i) => ({ id: `w${i}`, type, x: 200 + i * 260, y: 60 })),
  });
  const box = (type: string) => page.locator(`[data-widget="${type}"]`);
  await box('shopping').getByLabel('Something to buy').fill('Milk, bread');
  await page.keyboard.press('Enter');
  await expect(box('shopping').getByRole('checkbox')).toHaveCount(2);
  await box('shopping').getByRole('checkbox', { name: 'Milk' }).click();
  await expect(box('shopping').getByRole('checkbox')).toHaveCount(1);
  await box('files')
    .getByRole('button', { name: /Welcome\.md/ })
    .click();
  await expect(win(page, 'editor')).toBeVisible();
  await expect(box('pet')).toContainText('Adopt');
  expect(errors).toEqual([]);
});

test('budget: a monthly expense can stop without losing the months before, and the year adds up', async ({
  page,
}) => {
  const errors = watch(page);
  await start(page);
  await open(page, 'Budget');
  const w = win(page, 'budget');
  await w.getByRole('button', { name: 'Previous month' }).click();
  await w.getByRole('button', { name: 'Add', exact: true }).click();
  await w.getByLabel(/^Amount/).fill('50');
  await w.getByLabel('Note').fill('Gym');
  await w.getByLabel('Repeats every month').check();
  await w.getByRole('button', { name: 'Save', exact: true }).click();
  await w.getByRole('button', { name: 'Next month' }).click();
  await w.getByRole('button', { name: /^Gym/ }).click();
  await w.getByLabel(/^Amount/).fill('60');
  await w.getByRole('button', { name: 'Save', exact: true }).click();
  await page.getByRole('button', { name: 'From this month' }).click();
  await expect(w.getByRole('button', { name: /^Gym/ })).toContainText('60');
  await w.getByRole('button', { name: 'Previous month' }).click();
  await expect(w.getByRole('button', { name: /^Gym/ })).toContainText('50');
  await w.getByRole('button', { name: 'Next month' }).click();
  await w.getByRole('button', { name: /^Gym/ }).click();
  await w.getByRole('button', { name: 'Delete' }).click();
  await expect(w.getByText('Nothing this month')).toBeVisible();
  await w.getByRole('button', { name: 'Year', exact: true }).click();
  await w.getByRole('button', { name: /: MAD 0 in, MAD 50 out/ }).click();
  await expect(w.getByRole('button', { name: /^Gym/ })).toContainText('50');
  expect(errors).toEqual([]);
});

test('shopping: remembers what is bought often, corrects an item, renames a list', async ({ page }) => {
  await start(page);
  await open(page, 'Shopping');
  const w = win(page, 'shopping');
  await w.getByLabel('Add an item').fill('Mlik, eggs');
  await page.keyboard.press('Enter');
  await w.getByRole('button', { name: 'Change Mlik' }).click();
  await page.getByRole('dialog').getByRole('textbox').fill('Milk');
  await page.getByRole('dialog').getByRole('button', { name: 'Save' }).click();
  await w.getByRole('checkbox', { name: 'Milk' }).click();
  await w.getByRole('button', { name: 'Clear' }).click();
  await expect(w.getByRole('checkbox', { name: 'Milk' })).toHaveCount(0);
  await w.getByRole('button', { name: 'Milk', exact: true }).click();
  await expect(w.getByRole('checkbox', { name: 'Milk' })).toBeVisible();
  await w.getByRole('button', { name: 'Rename this list' }).click();
  await page.getByRole('dialog').getByRole('textbox').fill('Weekend');
  await page.getByRole('dialog').getByRole('button', { name: 'Rename' }).click();
  await expect(w.getByLabel('List', { exact: true }).locator('option')).toHaveText(['Weekend']);
});

test('recipes: a step with a time starts the timer', async ({ page }) => {
  const errors = watch(page);
  await start(page);
  await open(page, 'Recipes');
  const r = win(page, 'recipes');
  await r
    .getByRole('button', { name: /Shakshuka/ })
    .first()
    .click();
  await r.getByRole('button', { name: 'Cook step by step' }).click();
  await r.getByRole('button', { name: 'Start 10 min' }).click();
  await expect(r.getByRole('timer')).toHaveText(/^(10:00|9:5\d)$/);
  await r.getByRole('button', { name: 'Next step' }).click();
  await expect(r.getByRole('timer')).toBeVisible();
  await r.getByRole('button', { name: 'Stop the timer' }).click();
  await expect(r.getByRole('timer')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('books: read aloud follows the text, turns the pages and stops', async ({ page }) => {
  const errors = watch(page);
  const said = await withVoice(page);
  await start(page, { widgets: [] });
  await open(page, 'E-book Reader');
  const w = win(page, 'ebook');
  const text = Array.from({ length: 60 }, (_, i) => `Line ${i} of the story and the sea.`).join('\n\n');
  await w
    .locator('input[type=file]')
    .setInputFiles({ name: 'sea.txt', mimeType: 'text/plain', buffer: Buffer.from(text) });
  await w.getByRole('button', { name: /sea/ }).click();
  await expect(w.getByText(/^Page 1 of/)).toBeVisible();
  await w.getByRole('button', { name: 'Read aloud' }).click();
  // The last words are on the last page: none is counted that stays empty.
  await expect(w.getByText(/^Page ([2-9]) of \1/)).toBeVisible();
  // Only the voice that stays on the device is used, and every line is read once.
  await expect(w.getByRole('button', { name: 'Read aloud' })).toBeVisible();
  expect(await said()).toEqual(text.split('\n\n').map((l) => `near: ${l}`));
  // From the first page again, so that there is time to stop.
  while (!(await w.getByText(/^Page 1 of/).isVisible()))
    await w.getByRole('button', { name: 'Previous page' }).click();
  await w.getByRole('button', { name: 'Read aloud' }).click();
  await w.getByRole('button', { name: 'Stop reading aloud' }).click();
  const n = (await said()).length;
  await page.waitForTimeout(300);
  expect((await said()).length).toBe(n);
  expect(errors).toEqual([]);
});

test('flashcards: say a card aloud, ask the back first, search and save the list', async ({ page }) => {
  const errors = watch(page);
  const said = await withVoice(page);
  await start(page, { widgets: [] });
  await open(page, 'Flashcards');
  const w = win(page, 'flashcards');
  await w.getByRole('button', { name: /World capitals/ }).click();
  await w.getByLabel('Search the cards').fill('rab');
  await expect(w.getByRole('listitem')).toHaveCount(1);
  await expect(w.getByRole('listitem')).toContainText('Morocco');
  await w.getByLabel('Search the cards').fill('');
  await w.getByRole('button', { name: 'Languages and direction' }).click();
  await page.getByLabel('Language of the front').selectOption('en');
  await page.getByText('Show the back first').click();
  await page.getByRole('button', { name: 'Done' }).click();
  await w.getByRole('button', { name: /^Study/ }).click();
  await expect(w.getByRole('button', { name: /^Listen to/ })).toHaveCount(0);
  await w.getByRole('button', { name: 'Show answer' }).click();
  await w.getByRole('button', { name: /^Listen to/ }).click();
  const once = await said();
  expect(once).toHaveLength(1);
  await page.keyboard.press('s');
  await expect.poll(said).toEqual([once[0], once[0]]);
  await w.getByRole('button', { name: 'Stop studying' }).click();
  await w.getByRole('button', { name: 'Save the cards to a file' }).click();
  await page.getByRole('dialog', { name: 'Save as' }).getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Saved to /Documents/World capitals.txt')).toBeVisible();
  expect(errors).toEqual([]);
});

test('video: subtitles beside the film come along, and keys change the volume', async ({
  page,
  browserName,
}) => {
  test.skip(browserName === 'webkit', 'Safari for Linux cannot record the film used here');
  const errors = watch(page);
  await start(page, { widgets: [] });
  const bytes = await film(page);
  await open(page, 'Video Player');
  const v = win(page, 'video');
  await v.locator('input[type=file]').setInputFiles([
    { name: 'Colours.webm', mimeType: 'video/webm', buffer: Buffer.from(bytes) },
    {
      name: 'Colours.en.srt',
      mimeType: 'application/x-subrip',
      buffer: Buffer.from('1\n00:00:00,000 --> 00:00:09,000\nHello sea\n'),
    },
  ]);
  await expect(v.getByRole('button', { name: 'Remove subtitles' })).toBeVisible();
  const said = () =>
    v
      .locator('video')
      .evaluate((e: HTMLVideoElement) => (e.textTracks[0]?.cues?.[0] as VTTCue | undefined)?.text);
  await expect.poll(said).toBe('Hello sea');
  await v.locator('video').focus();
  await page.keyboard.press('m');
  await expect(v.getByRole('button', { name: 'Unmute' })).toBeVisible();
  await page.keyboard.press('ArrowUp');
  await expect(v.getByLabel('Volume')).toHaveValue('0.1');
  expect(errors).toEqual([]);
});
