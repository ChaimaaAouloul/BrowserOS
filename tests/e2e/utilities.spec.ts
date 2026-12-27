import { expect, test, type Page } from '@playwright/test';
import { PDFDocument } from 'pdf-lib';
import { open, start, watch, win } from './helpers';

/** Imports files through Files, as a person would. */
async function importFiles(page: Page, files: { name: string; mimeType: string; buffer: Buffer }[]) {
  await open(page, 'Files');
  const [chooser] = await Promise.all([
    page.waitForEvent('filechooser'),
    win(page, 'files').getByRole('button', { name: 'Import' }).first().click(),
  ]);
  await chooser.setFiles(files);
  await expect(page.getByText(/added|imported/i).first()).toBeVisible();
}
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAoAAAAKCAYAAACNMs+9AAAAFUlEQVR42mNk+M9Qz0AEYBxVSF+FAAhKDveksOjmAAAAAElFTkSuQmCC',
  'base64',
);

test('pdf: open, annotate, add a page, save a readable file', async ({ page }) => {
  const errors = watch(page);
  const src = await PDFDocument.create();
  src.addPage([400, 500]).drawText('Hello PDF', { x: 50, y: 400 });
  src.addPage([400, 500]);
  await start(page, { widgets: [] });
  await importFiles(page, [
    { name: 'test.pdf', mimeType: 'application/pdf', buffer: Buffer.from(await src.save()) },
    { name: 'dot.png', mimeType: 'image/png', buffer: PNG },
  ]);
  await open(page, 'test.pdf');
  const w = win(page, 'pdf');
  await expect(w.getByText('Page 1 of 2')).toBeVisible();
  await w.getByRole('button', { name: 'Find' }).click();
  await w.getByLabel('Find in this PDF').fill('hello');
  await page.keyboard.press('Enter');
  await expect(w.getByText('On 1 page')).toBeVisible();
  await w.getByRole('button', { name: 'Add text' }).click();
  await w.getByRole('img', { name: /^Page 1/ }).click({ position: { x: 100, y: 200 } });
  await page.keyboard.type('Bonjour مرحبا');
  await page.keyboard.press('Enter');
  await expect(w.getByRole('img', { name: 'Page 1, 1 marks' })).toBeVisible();
  await w.getByRole('button', { name: 'Rotate page' }).click();
  await w.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText('Saved', { exact: true })).toBeVisible();
  // Read it back from storage with another library.
  const bytes = await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((ok) => {
      const r = indexedDB.open('browseros');
      r.onsuccess = () => ok(r.result);
    });
    const blobs = await new Promise<Blob[]>((ok) => {
      const r = db.transaction('blobs').objectStore('blobs').getAll();
      r.onsuccess = () => ok(r.result as Blob[]);
    });
    const pdf = blobs.find((b) => b.type === 'application/pdf')!;
    // Browsers that refuse Blobs in IndexedDB hold the plain bytes, see os/db.ts.
    return Array.from(
      new Uint8Array('packed' in pdf ? (pdf.packed as ArrayBuffer) : await pdf.arrayBuffer()),
    );
  });
  const saved = await PDFDocument.load(new Uint8Array(bytes));
  expect(saved.getPageCount()).toBe(2);
  expect(saved.getPage(0).getRotation().angle).toBe(90);
  expect(errors).toEqual([]);
});

test('images, archive and QR codes', async ({ page }) => {
  const errors = watch(page);
  await start(page, { widgets: [] });
  await importFiles(page, [{ name: 'dot.png', mimeType: 'image/png', buffer: PNG }]);
  await open(page, 'Image Converter');
  const w = win(page, 'image-tools');
  await w.getByRole('button', { name: 'Choose pictures' }).click();
  await page.getByRole('dialog').getByText('dot.png').click();
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /Open|Choose|Select/ })
    .click();
  // The format it starts with is one this browser can write.
  await expect(w.getByText(/lighter/)).toBeVisible();
  await w.getByRole('button', { name: 'JPEG' }).click();
  await w.getByRole('button', { name: 'Save to Pictures' }).click();
  await expect(page.getByText('1 picture saved to Pictures')).toBeVisible();
  await open(page, 'dot.jpg');
  await open(page, 'QR Codes');
  const q = win(page, 'qr');
  await q.getByRole('textbox', { name: 'Link or text' }).fill('https://example.org');
  await expect(q.getByAltText('Your QR code')).toBeVisible();
  await q.getByRole('button', { name: 'Save as PNG' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Saved to /Pictures/QR code.png')).toBeVisible();
  expect(errors).toEqual([]);
});

test('calculator: the number e and percentages', async ({ page }) => {
  await start(page, { widgets: [] });
  await open(page, 'Calculator');
  const w = win(page, 'calculator');
  await expect(w.getByRole('button', { name: 'equals' })).toBeVisible();
  await page.keyboard.type('2e+3');
  await page.keyboard.press('Enter');
  await expect(w.locator('output')).toHaveText(/^8\.43656/);
  await page.keyboard.press('Escape');
  await page.keyboard.type('200+10%');
  await expect(w.getByText('= 220')).toBeVisible();
});
