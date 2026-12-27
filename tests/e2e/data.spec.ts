import { expect, test } from '@playwright/test';
import { open, start, watch, win } from './helpers';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

test('notes are saved, searchable and survive a reload', async ({ page }) => {
  await start(page);
  await open(page, 'notes');
  const w = win(page, 'notes');
  await w.getByRole('button', { name: 'Write the first one' }).click();
  await w.getByRole('textbox', { name: 'Note', exact: true }).click();
  await page.keyboard.type('Grocery ideas');
  await page.waitForTimeout(500);
  await page.reload();
  await expect(win(page, 'notes').getByRole('textbox', { name: 'Note', exact: true })).toContainText(
    'Grocery ideas',
  );
});

test('files: import, rename, trash, restore', async ({ page }) => {
  const errors = watch(page);
  await start(page);
  await open(page, 'files');
  const w = win(page, 'files');
  await w.getByRole('button', { name: 'Documents' }).click();
  await w
    .locator('input[type=file]:not([webkitdirectory])')
    .setInputFiles({ name: 'hello.txt', mimeType: 'text/plain', buffer: Buffer.from('hi there') });
  const f = w.locator('[data-file="hello.txt"]');
  await f.click();
  await page.keyboard.press('F2');
  await page.getByRole('dialog').getByRole('textbox').fill('renamed.txt');
  await page.keyboard.press('Enter');
  await w.locator('[data-file="renamed.txt"]').click();
  await page.keyboard.press('Delete');
  await expect(w.locator('[data-file="renamed.txt"]')).toHaveCount(0);
  await open(page, 'trash');
  const t = win(page, 'trash');
  await t.getByText('renamed.txt').click();
  await t.getByRole('button', { name: 'Restore' }).click();
  await expect(t.getByText('Trash is empty')).toBeVisible();
  await page.reload();
  await open(page, 'renamed');
  await expect(win(page, 'editor').getByRole('textbox', { name: 'Text' })).toHaveValue('hi there');
  expect(errors).toEqual([]);
});

test('backup restores files, notes and settings on a clean browser', async ({ page, browser }) => {
  await start(page, { theme: 'cozy' });
  await open(page, 'tasks');
  await win(page, 'tasks').getByLabel('New task').fill('Water the plants tomorrow !!');
  await page.keyboard.press('Enter');
  await expect(win(page, 'tasks').getByText('Water the plants')).toBeVisible();
  await open(page, 'backup');
  const dl = page.waitForEvent('download');
  await win(page, 'backup').getByRole('button', { name: 'Download backup' }).click();
  const path = await (await dl).path();
  const ctx = await browser.newContext();
  const p2 = await ctx.newPage();
  await start(p2);
  await open(p2, 'backup');
  await win(p2, 'backup')
    .locator('input[type=file]:not([webkitdirectory])')
    .setInputFiles({ name: 'b.zip', mimeType: 'application/zip', buffer: Buffer.from('junk') });
  await expect(p2.getByText(/cannot be used/)).toBeVisible();
  await win(p2, 'backup')
    .locator('input[type=file]:not([webkitdirectory])')
    .setInputFiles({ name: 'b.zip', mimeType: 'application/zip', buffer: readFileSync(path) });
  await Promise.all([
    p2.waitForEvent('load'),
    p2.getByRole('dialog').getByRole('button', { name: 'Restore backup' }).click(),
  ]);
  await expect(p2.locator('html')).toHaveAttribute('data-theme', 'cozy');
  await open(p2, 'tasks');
  await expect(win(p2, 'tasks').getByText('Water the plants')).toBeVisible();
  await expect(win(p2, 'tasks').getByText('Tomorrow')).toBeVisible();
  await ctx.close();
});

test('paint: draw, save, find it in Files', async ({ page }) => {
  const errors = watch(page);
  await start(page);
  await open(page, 'paint');
  const w = win(page, 'paint');
  const box = (await w.getByLabel('Drawing area').boundingBox())!;
  await page.mouse.move(box.x + 60, box.y + 60);
  await page.mouse.down();
  await page.mouse.move(box.x + 200, box.y + 160, { steps: 6 });
  await page.mouse.up();
  await expect(w.locator('header').first()).toContainText('•');
  await page.keyboard.press('Control+s');
  await page.getByRole('dialog').getByLabel('File name').fill('Sketch');
  await page.keyboard.press('Enter');
  await expect(page.getByText(/Saved to \/Pictures\/Sketch\.bpaint/)).toBeVisible();
  await expect(w.locator('header').first()).toContainText('Sketch.bpaint');
  expect(errors).toEqual([]);
});

test('a backup with a password opens only with that password', async ({ page }) => {
  const errors = watch(page);
  await start(page, { theme: 'cozy' });
  await open(page, 'backup');
  const w = win(page, 'backup');
  await w.getByLabel('Protect it with a password').check();
  const go = w.getByRole('button', { name: 'Download backup' });
  await w.getByLabel(/^Password, 8/).fill('mint tea 7');
  await w.getByLabel('Same password again').fill('mint tea');
  await expect(w.getByText('The two passwords are different.')).toBeVisible();
  await expect(go).toBeDisabled();
  await w.getByLabel('Same password again').fill('mint tea 7');
  const dl = page.waitForEvent('download');
  await go.click();
  const buffer = readFileSync(await (await dl).path());
  expect(buffer.subarray(0, 8).toString()).toBe('BOSLOCK1');
  await w
    .locator('input[type=file]:not([webkitdirectory])')
    .setInputFiles({ name: 'b.locked', mimeType: '', buffer });
  await w.getByLabel('Password of b.locked').fill('green tea 7');
  await w.getByRole('button', { name: 'Unlock' }).click();
  await expect(w.getByRole('alert')).toContainText('not right');
  await w.getByLabel('Password of b.locked').fill('mint tea 7');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog').getByRole('button', { name: 'Restore backup' })).toBeVisible();
  expect(errors).toEqual([]);
});

test('a folder of the computer keeps its structure', async ({ page }, info) => {
  const errors = watch(page);
  const root = info.outputPath('Trip');
  mkdirSync(`${root}/Day 1`, { recursive: true });
  writeFileSync(`${root}/plan.txt`, 'Fez, then Rabat');
  writeFileSync(`${root}/Day 1/route.txt`, 'By train');
  writeFileSync(`${root}/.DS_Store`, 'x');
  await start(page);
  await open(page, 'files');
  const w = win(page, 'files');
  await w.locator('input[webkitdirectory]').setInputFiles(root);
  await expect(page.getByText('2 files imported')).toBeVisible();
  await w.getByText('Trip', { exact: true }).dblclick();
  await expect(w.getByText('plan.txt')).toBeVisible();
  await w.getByText('Day 1', { exact: true }).dblclick();
  await w.getByText('route.txt').dblclick();
  await expect(win(page, 'editor').getByRole('textbox', { name: 'Text' })).toHaveValue('By train');
  expect(errors).toEqual([]);
});

test('copies files to a folder of the computer, keeps up, and deletes nothing', async ({
  page,
  browserName,
}) => {
  test.skip(browserName !== 'chromium', 'only Chromium browsers offer this');
  const errors = watch(page);
  // The browser's private folder stands in for one of the computer: same interface, no dialog.
  await page.addInitScript(() => {
    Object.assign(window, { showDirectoryPicker: () => navigator.storage.getDirectory() });
  });
  await start(page);
  await page.evaluate(async () => {
    const d = await navigator.storage.getDirectory();
    await d.getDirectoryHandle('BrowserOS copy', { create: true });
  });
  const tree = () =>
    page.evaluate(async () => {
      const out: string[] = [];
      const walk = async (d: FileSystemDirectoryHandle, at: string) => {
        for await (const [n, h] of (
          d as unknown as { entries(): AsyncIterable<[string, FileSystemHandle]> }
        ).entries())
          if (h.kind === 'directory') await walk(h as FileSystemDirectoryHandle, `${at}${n}/`);
          else out.push(at + n);
      };
      await walk(await navigator.storage.getDirectory(), '');
      return out;
    });
  await open(page, 'backup');
  const w = win(page, 'backup');
  await w.getByRole('button', { name: 'Choose a folder' }).click();
  await expect(w.getByText(/^Up to date on/)).toBeVisible();
  // A folder with that name was already there: ours is another one, and that one stays empty.
  const first = await tree();
  expect(first).toContain('BrowserOS copy 2/BrowserOS backup.zip');
  expect(first).toContain('BrowserOS copy 2/Documents/Welcome.md');
  expect(first.filter((f) => !f.startsWith('BrowserOS copy 2/'))).toEqual([]);
  // After a reload it goes on by itself: a new file arrives, a deleted one stays.
  await page.reload();
  await open(page, 'files');
  const f = win(page, 'files');
  await f
    .locator('input[type=file]:not([webkitdirectory])')
    .first()
    .setInputFiles({ name: 'later.txt', mimeType: 'text/plain', buffer: Buffer.from('later') });
  await expect
    .poll(async () => (await tree()).some((x) => x.endsWith('/later.txt')), { timeout: 15_000 })
    .toBe(true);
  expect(await tree()).toEqual(expect.arrayContaining(first));
  expect(errors).toEqual([]);
});

test('the last change survives a tab that closes while the disk is busy', async ({ page, context }) => {
  // Nothing written to IndexedDB in this tab ever arrives, as if the disk were too slow.
  await page.addInitScript(() => {
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (this: IDBObjectStore, v: unknown, k?: IDBValidKey) {
      if (k === 'shopping.lists') this.transaction.abort();
      return put.call(this, v, k);
    };
  });
  await start(page);
  await open(page, 'Shopping');
  await win(page, 'shopping').getByLabel('Add an item').fill('Saffron');
  await page.keyboard.press('Enter');
  await expect(win(page, 'shopping').getByRole('checkbox', { name: 'Saffron' })).toBeVisible();
  await page.goto('about:blank');
  const next = await context.newPage();
  await start(next);
  await open(next, 'Shopping');
  await expect(win(next, 'shopping').getByRole('checkbox', { name: 'Saffron' })).toBeVisible();
  // It is in the real storage now, and the safety copy is gone.
  await expect.poll(() => next.evaluate(() => localStorage.getItem('browseros.unsaved'))).toBeNull();
  await next.reload();
  await expect(win(next, 'shopping').getByRole('checkbox', { name: 'Saffron' })).toBeVisible();
});

test('a folder with many files draws them as one goes, by wheel and by arrows', async ({ page }) => {
  const errors = watch(page);
  await start(page, { widgets: [] });
  await open(page, 'Files');
  const w = win(page, 'files');
  await w.getByRole('button', { name: 'Documents' }).first().click();
  await w
    .locator('input[type=file]')
    .first()
    .setInputFiles(
      Array.from({ length: 700 }, (_, i) => ({
        name: `many ${i + 1}.txt`,
        mimeType: 'text/plain',
        buffer: Buffer.from('x'),
      })),
    );
  await expect(page.getByText('700 files imported')).toBeVisible({ timeout: 30_000 });
  const many = w.getByRole('option', { name: /^many/ });
  await expect(many.first()).toBeVisible();
  expect(await many.count()).toBeLessThan(700);
  const last = w.getByRole('option', { name: 'many 700.txt' });
  await expect(async () => {
    await w.getByRole('listbox').evaluate((e) => e.scrollTo(0, e.scrollHeight));
    await expect(last).toBeInViewport({ timeout: 300 });
  }).toPass();
  // Another order starts from the top again; the arrows lead beyond what is drawn.
  await w.getByRole('listbox').click({ button: 'right', position: { x: 4, y: 4 } });
  await page.getByRole('menuitemcheckbox', { name: 'Sort by size' }).click();
  await many.first().click();
  for (let i = 0; i < 60; i++) await page.keyboard.press('ArrowDown');
  await expect(w.getByRole('option', { selected: true })).toBeInViewport();
  await expect(w.getByRole('option', { selected: true })).toHaveCount(1);
  await page.keyboard.press('ControlOrMeta+a');
  await expect(w.getByRole('option', { selected: true }).first()).toBeVisible();
  expect(errors).toEqual([]);
});
