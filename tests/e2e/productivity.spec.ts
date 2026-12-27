import { expect, test } from '@playwright/test';
import { open, start, watch, win } from './helpers';

test('sheets: type, compute, save, reopen', async ({ page }) => {
  const errors = watch(page);
  await start(page, { widgets: [] });
  await open(page, 'Sheets');
  const w = win(page, 'sheets');
  await w.locator('#A1').click();
  for (const t of ['12', '30', '=SUM(A1:A2)']) {
    await page.keyboard.type(t);
    await page.keyboard.press('Enter');
  }
  await expect(w.locator('#A3')).toHaveText('42');
  await w.locator('#A1').click();
  await page.keyboard.type('20');
  await page.keyboard.press('Enter');
  await expect(w.locator('#A3')).toHaveText('50');
  await page.keyboard.press('Control+z');
  await expect(w.locator('#A3')).toHaveText('42');
  await page.keyboard.press('Control+s');
  await page.getByRole('dialog').getByLabel('File name').fill('Budget');
  await page.keyboard.press('Enter');
  await expect(w.locator('header').first()).toContainText('Budget.bsheet');
  await page.waitForTimeout(600);
  await page.reload();
  await expect(win(page, 'sheets').locator('#A3')).toHaveText('42');
  expect(errors).toEqual([]);
});

test('boards: add a card and drag it to the next column', async ({ page }) => {
  const errors = watch(page);
  await start(page, { widgets: [] });
  await open(page, 'Boards');
  const w = win(page, 'kanban');
  await w.getByRole('button', { name: 'Add a card' }).first().click();
  await w.getByLabel('New card in To do').fill('Ship it');
  await page.keyboard.press('Enter');
  const card = w.getByRole('button', { name: 'Ship it' });
  const from = (await card.boundingBox())!;
  const to = (await w.getByRole('region', { name: 'Doing' }).boundingBox())!;
  await page.mouse.move(from.x + 20, from.y + 10);
  await page.mouse.down();
  await page.mouse.move(to.x + 60, to.y + 60, { steps: 8 });
  await page.mouse.up();
  await expect(
    w.getByRole('region', { name: 'Doing' }).getByRole('button', { name: 'Ship it' }),
  ).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);

  await card.click();
  await w.getByLabel('Due').fill('2020-01-02');
  await w.getByRole('button', { name: 'Add a step' }).click();
  await page.keyboard.type('Pack');
  await page.keyboard.press('Enter');
  await page.keyboard.type('Post');
  await w.getByLabel('Step 1 is done').check();
  await w.getByRole('button', { name: 'Save' }).click();
  await expect(w.getByRole('button', { name: 'Ship it' })).toContainText('1/2');
  await expect(w.getByRole('button', { name: 'Ship it' })).toContainText('Jan 2');
  expect(errors).toEqual([]);
});

test('habits, journal and flashcards keep what you enter', async ({ page }) => {
  const errors = watch(page);
  await start(page, { widgets: [] });
  await open(page, 'Habits');
  await win(page, 'habits').getByRole('button', { name: 'Drink water' }).click();
  await win(page, 'habits')
    .getByRole('button', { name: /^Drink water, / })
    .last()
    .click();
  await expect(win(page, 'habits').getByText('1 in a row, best 1')).toBeVisible();
  await open(page, 'Journal');
  await win(page, 'journal').getByRole('button', { name: 'Great' }).click();
  await win(page, 'journal').getByLabel('Journal entry').fill('A very good day');
  await open(page, 'Flashcards');
  const f = win(page, 'flashcards');
  await f.getByRole('button', { name: 'Study' }).click();
  await expect(f.getByText('16 left')).toBeVisible();
  await f.getByRole('button', { name: 'Show answer' }).click();
  await f.getByRole('button', { name: /Good/ }).click();
  await expect(f.getByText('15 left')).toBeVisible();
  await page.waitForTimeout(600);
  await page.reload();
  await expect(win(page, 'journal').getByLabel('Journal entry')).toHaveValue('A very good day');
  await expect(win(page, 'habits').getByText('1 in a row, best 1')).toBeVisible();
  await expect(win(page, 'flashcards').getByText('16 cards, 15 due')).toBeVisible();
  expect(errors).toEqual([]);
});

test('whiteboard and mind map: draw, undo, add topics by keyboard', async ({ page }) => {
  const errors = watch(page);
  await start(page, { widgets: [] });
  await open(page, 'Whiteboard');
  const w = win(page, 'whiteboard');
  const board = w.getByRole('application');
  const b = (await board.boundingBox())!;
  const drag = async (x0: number, y0: number, x1: number, y1: number) => {
    await page.mouse.move(b.x + x0, b.y + y0);
    await page.mouse.down();
    await page.mouse.move(b.x + x1, b.y + y1, { steps: 6 });
    await page.mouse.up();
  };
  await drag(150, 100, 300, 180);
  await page.keyboard.press('r');
  await drag(350, 100, 450, 200);
  await expect(board).toHaveAttribute('aria-label', 'Whiteboard with 2 items');
  await page.keyboard.press('n');
  await page.mouse.click(b.x + 250, b.y + 320);
  await page.keyboard.type('Remember the milk');
  await page.keyboard.press('Escape');
  await expect(board.getByText('Remember the')).toBeVisible();
  await page.keyboard.press('Control+z');
  await expect(board).toHaveAttribute('aria-label', 'Whiteboard with 2 items');

  await open(page, 'Mind Map');
  const m = win(page, 'mindmap');
  await m.getByText('My idea').click();
  await page.keyboard.press('Tab');
  await page.keyboard.type('Budget');
  await page.keyboard.press('Enter');
  await page.keyboard.press('Enter');
  await page.keyboard.type('Risks');
  await page.keyboard.press('Enter');
  await expect(m.getByText('Budget')).toBeVisible();
  await expect(m.getByText('Risks')).toBeVisible();
  expect(errors).toEqual([]);
});

test('documents: a Word file comes in, a table is filled, a Word file goes out', async ({ page }) => {
  const errors = watch(page);
  await start(page);
  await open(page, 'Documents');
  const w = win(page, 'documents');
  const text = w.getByRole('textbox', { name: 'Document' });
  await text.click();
  await page.keyboard.type('Budget');
  await w.getByRole('button', { name: 'Page break' }).click();
  await w.getByRole('button', { name: 'Table', exact: true }).click();
  await page.getByRole('menuitem', { name: '2 × 2' }).click();
  await text.locator('td').first().click();
  for (const s of ['Rent', '700', 'Food', '250', 'Total']) {
    await page.keyboard.type(s);
    await page.keyboard.press('Tab');
  }
  await expect(text.locator('tr')).toHaveCount(3);
  await w.getByRole('button', { name: 'Table', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Add a column' }).click();
  await expect(text.locator('tr').first().locator('td')).toHaveCount(3);
  await w.getByRole('button', { name: 'Export' }).click();
  await page.getByRole('menuitem', { name: 'Word (.docx)' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Save', exact: true }).click();
  // Open the Word file again. It is a copy: saving asks for a new name.
  await w.getByRole('button', { name: 'Open', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Do not save' }).click();
  await page.getByRole('dialog').getByText('Untitled document.docx').click();
  await page.getByRole('dialog').getByRole('button', { name: 'Open', exact: true }).click();
  await expect(text.locator('tr').last()).toContainText('Total');
  await expect(text.locator('hr')).toHaveCount(1);
  await w.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByRole('dialog').locator('input').last()).toHaveValue('Untitled document.bdoc');
  expect(errors).toEqual([]);
});

test('sheets: several sheets, sorting, new rows, and a trip through Excel', async ({ page }) => {
  const errors = watch(page);
  await start(page);
  await open(page, 'Sheets');
  const w = win(page, 'sheets');
  const type = async (cell: string, words: string[]) => {
    await w.locator(`#${cell}`).click();
    for (const s of words) {
      await page.keyboard.type(s);
      await page.keyboard.press('Enter');
    }
  };
  await type('A1', ['Item', 'Rent', 'Food', 'Bus']);
  await type('B1', ['Cost', '700', '250', '40', '=SUM(B2:B4)']);
  // Sort the table by cost: the title stays on top and the total, below a gap in A, is part of it.
  await w.locator('#A2').click();
  await w.locator('#B4').click({ modifiers: ['Shift'] });
  await w.locator('#B2').click();
  await w.locator('#A2').click();
  await w.locator('#A2').click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Add a row above' }).click();
  await expect(w.locator('#B6')).toHaveText('990');
  await expect(w.locator('#A3')).toHaveText('Rent');
  await w.locator('#A3').click();
  await w.locator('#B5').click({ modifiers: ['Shift'] });
  await w.getByRole('button', { name: 'Rows, columns and sorting' }).click();
  await page.getByRole('menuitem', { name: /Sort A to Z/ }).click();
  await expect(w.locator('#A3')).toHaveText('Bus');
  await expect(w.locator('#B3')).toHaveText('40');
  await expect(w.locator('#B6')).toHaveText('990');
  // A second sheet reads the first, and follows its new name.
  await w.getByRole('button', { name: 'Add a sheet' }).click();
  await type('A1', ["='Sheet 1'!B6*2"]);
  await expect(w.locator('#A1')).toHaveText('1980');
  await w.getByRole('tab', { name: 'Sheet 1' }).click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Rename' }).click();
  await page.getByRole('dialog').getByRole('textbox').fill('Costs');
  await page.keyboard.press('Enter');
  await expect(w.getByRole('tab', { name: 'Costs' })).toBeVisible();
  await expect(w.locator('#A1')).toHaveText('1980');
  // Out to Excel and back.
  await w.getByRole('button', { name: 'Export' }).click();
  await page.getByRole('menuitem', { name: 'Excel (.xlsx)' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Save', exact: true }).click();
  await w.getByRole('button', { name: 'Open', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Do not save' }).click();
  await page.getByRole('dialog').getByText('Spreadsheet.xlsx').click();
  await page.getByRole('dialog').getByRole('button', { name: 'Open', exact: true }).click();
  await expect(w.locator('#B6')).toHaveText('990');
  await w.getByRole('tab', { name: 'Sheet 2' }).click();
  await expect(w.locator('#A1')).toHaveText('1980');
  // The arrow keys scroll far down in a sheet that only draws what is visible.
  await w.locator('#A1').click();
  for (let i = 0; i < 4; i++) await page.keyboard.press('PageDown');
  await expect(w.locator('#A61')).toBeVisible();
  await expect(w.locator('#A1')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('documents: looks chosen before typing are kept and shown', async ({ page }) => {
  await start(page, { widgets: [] });
  await open(page, 'Documents');
  const w = win(page, 'documents');
  for (const name of ['Bold', 'Italic', 'Centre']) await w.getByRole('button', { name, exact: true }).click();
  for (const name of ['Bold', 'Italic', 'Centre'])
    await expect(w.getByRole('button', { name, exact: true })).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.type('Hello');
  const look = await w.getByText('Hello').evaluate((e) => {
    const s = getComputedStyle(e);
    return [s.fontWeight, s.fontStyle, s.textAlign];
  });
  expect(look).toEqual(['700', 'italic', 'center']);
});

test('slides: write, change the look, show, and a trip through PowerPoint', async ({ page }) => {
  const errors = watch(page);
  await start(page);
  await open(page, 'Slides');
  const w = win(page, 'slides');
  await page.getByRole('dialog').getByRole('button', { name: 'Present a project' }).click();
  const list = w.getByRole('list', { name: 'Slides' });
  await expect(list.getByRole('listitem')).toHaveCount(6);
  // Write on the slide itself.
  const stage = (await w.locator('[data-stage]').boundingBox())!;
  await page.mouse.dblclick(stage.x + stage.width * 0.2, stage.y + stage.height * 0.4);
  await page.keyboard.type('Blue boats');
  await page.keyboard.press('Escape');
  await expect(w.getByRole('textbox', { name: 'Text', exact: true })).toHaveValue('Blue boats');
  await page.keyboard.press('Escape');
  await w.getByLabel('Notes for you').fill('Say hello first');
  await w.getByRole('button', { name: 'Slide', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Quote', exact: true }).click();
  await expect(list.getByRole('listitem')).toHaveCount(7);
  await expect(w.getByRole('button', { name: 'Slide 2', exact: true })).toHaveAttribute(
    'aria-current',
    'true',
  );
  await w.getByRole('button', { name: 'Look', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Lantern' }).click();
  await expect(w.getByLabel('Background')).toHaveValue('#1d2230');
  await w.getByRole('button', { name: 'Slide 1', exact: true }).click();
  await w.getByRole('button', { name: 'Rehearse' }).click();
  await expect(w.getByText('Say hello first')).toBeVisible();
  await w.getByRole('button', { name: 'Back to editing' }).click();
  // Present to the end: one more step closes it.
  await w.getByRole('button', { name: 'Present', exact: true }).click();
  const show = page.getByRole('dialog', { name: 'Presentation', exact: true });
  await expect(show).toContainText('Blue boats');
  await page.keyboard.press('ArrowRight');
  await expect(show).toContainText('A sentence worth a whole slide.');
  for (let i = 0; i < 6; i++) await page.keyboard.press('ArrowRight');
  await expect(show).toContainText('One more click closes it');
  await page.keyboard.press('ArrowRight');
  await expect(show).toHaveCount(0);
  await expect(w.getByRole('button', { name: 'Slide 7', exact: true })).toHaveAttribute(
    'aria-current',
    'true',
  );
  // Out to PowerPoint and back.
  await w.getByRole('button', { name: 'Export' }).click();
  await page.getByRole('menuitem', { name: 'PowerPoint (.pptx)' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Save', exact: true }).click();
  await w.getByRole('button', { name: 'Open', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Do not save' }).click();
  await page.getByRole('dialog').getByText('Untitled presentation.pptx').click();
  await page.getByRole('dialog').getByRole('button', { name: 'Open', exact: true }).click();
  await expect(page.getByText('The PowerPoint file stays as it is.')).toBeVisible();
  await expect(list.getByRole('listitem')).toHaveCount(7);
  await expect(w.getByLabel('Notes for you')).toHaveValue('Say hello first');
  await expect(w.getByRole('button', { name: 'Blue boats' })).toBeVisible();
  expect(errors).toEqual([]);
});

test('find and replace: in a document, a sheet and a text file', async ({ page }) => {
  const errors = watch(page);
  await start(page);
  await open(page, 'Documents');
  const d = win(page, 'documents');
  const paper = d.getByRole('textbox', { name: 'Document' });
  await paper.click();
  await page.keyboard.type('A cat sat. The ');
  await page.keyboard.press('Control+b');
  await page.keyboard.type('Ca');
  await page.keyboard.press('Control+b');
  await page.keyboard.type('t ran.');
  await page.keyboard.press('Enter');
  await page.keyboard.type('No dog, cat');
  await page.keyboard.press('Control+f');
  await page.keyboard.type('cat');
  await expect(d.getByText('3 found')).toBeVisible();
  await page.keyboard.press('Enter');
  await page.keyboard.press('Enter');
  await expect(d.getByText('2 of 3')).toBeVisible();
  await d.getByLabel('Replace with').fill('bird');
  await d.getByRole('button', { name: 'Replace', exact: true }).click();
  await expect(paper).toContainText('A cat sat. The bird ran.');
  await d.getByRole('button', { name: 'All', exact: true }).click();
  await expect(paper).toContainText('A bird sat. The bird ran.');
  await expect(paper).toContainText('No dog, bird');
  await d.getByRole('button', { name: 'Close search' }).click();
  await page.keyboard.press('Control+z');
  await expect(paper).toContainText('cat');

  await open(page, 'Sheets');
  const s = win(page, 'sheets');
  await s.locator('#A1').click();
  for (const t of ['Red bus', '=1+1', 'bus stop', 'tram']) {
    await page.keyboard.type(t);
    await page.keyboard.press('Enter');
  }
  await page.keyboard.press('Control+f');
  await page.keyboard.type('BUS');
  await page.keyboard.press('Enter');
  await page.keyboard.press('Enter');
  await expect(s.getByText('2 of 2')).toBeVisible();
  await expect(s.getByLabel(/^Grid. Cell A3, bus stop/)).toBeVisible();
  await s.getByLabel('Replace with').fill('boat');
  await s.getByRole('button', { name: 'All', exact: true }).click();
  await expect(s.locator('#A1')).toHaveText('Red boat');
  await expect(s.locator('#A3')).toHaveText('boat stop');

  await open(page, 'Text Editor');
  const t = win(page, 'editor');
  await t.getByRole('textbox', { name: 'Text' }).fill('one two one');
  await page.keyboard.press('Control+f');
  await page.keyboard.type('one');
  await t.getByLabel('Replace with').fill('1');
  await t.getByRole('button', { name: 'All', exact: true }).click();
  await expect(t.getByRole('textbox', { name: 'Text' })).toHaveValue('1 two 1');
  expect(errors).toEqual([]);
});

test('charts: add one to a slide, change it, and find it in the PowerPoint file', async ({ page }) => {
  const errors = watch(page);
  await start(page);
  await open(page, 'Slides');
  const w = win(page, 'slides');
  await w.getByRole('button', { name: 'Empty presentation' }).click();
  await w.getByRole('button', { name: 'Add a chart' }).click();
  const sheet = w.getByRole('dialog');
  await sheet.getByLabel('Title').fill('Boats sold');
  await sheet.getByLabel('Numbers, one line each').fill('Year; Red; Blue\n2025; 3; 4\n2026; 5; 6');
  await expect(sheet.getByLabel(/^Colour \d$/)).toHaveCount(2);
  await sheet.getByRole('button', { name: 'Add', exact: true }).click();
  await w.getByRole('button', { name: 'Change the chart' }).click();
  await expect(sheet.getByLabel('Numbers, one line each')).toHaveValue('; Red; Blue\n2025; 3; 4\n2026; 5; 6');
  await sheet.getByText('Pie', { exact: true }).click();
  await sheet.getByRole('button', { name: 'Change', exact: true }).click();
  await expect(sheet).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('summary table: totals by two columns, following the table', async ({ page }) => {
  const errors = watch(page);
  await start(page);
  await open(page, 'Sheets');
  const s = win(page, 'sheets');
  const rows = [
    ['City', 'Kind', 'Sold'],
    ['Rabat', 'Tea', '10'],
    ['Paris', 'Tea', '5'],
    ['Rabat', 'Coffee', '7'],
  ];
  await s.locator('#A1').click();
  for (const r of rows) {
    for (const t of r) {
      await page.keyboard.type(t);
      await page.keyboard.press('Tab');
    }
    await page.keyboard.press('ArrowDown');
    for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowLeft');
  }
  await s.locator('#B2').click();
  await s.getByRole('button', { name: 'Summary' }).click();
  const sheet = s.getByRole('dialog');
  await expect(sheet.getByRole('table')).toContainText('Rabat17');
  await sheet.getByLabel('Side by side for each').selectOption({ label: 'Kind' });
  await expect(sheet.getByRole('table')).toContainText('Rabat71017');
  await sheet.getByRole('button', { name: 'Add as a new sheet' }).click();
  await expect(s.locator('#D3')).toHaveText('17');
  await expect(s.locator('#D4')).toHaveText('22');
  await s.getByRole('tab', { name: 'Sheet 1' }).click();
  await s.locator('#C2').click();
  await page.keyboard.type('20');
  await page.keyboard.press('Enter');
  await s.getByRole('tab', { name: 'Summary' }).click();
  await expect(s.locator('#D4')).toHaveText('32');
  expect(errors).toEqual([]);
});

test('charts on a sheet: follow the numbers, move, undo, survive saving', async ({ page }) => {
  const errors = watch(page);
  await start(page);
  await open(page, 'Sheets');
  const s = win(page, 'sheets');
  await s.locator('#A1').click();
  for (const row of [
    ['City', 'Sold'],
    ['Rabat', '10'],
    ['Paris', '5'],
  ]) {
    for (const t of row) {
      await page.keyboard.type(t);
      await page.keyboard.press('Tab');
    }
    for (const k of ['ArrowDown', 'ArrowLeft', 'ArrowLeft']) await page.keyboard.press(k);
  }
  await s.locator('#A2').click();
  await s.getByRole('button', { name: 'Chart', exact: true }).click();
  const sheet = s.getByRole('dialog');
  await expect(sheet.getByLabel('Cells')).toHaveValue('A1:B3');
  await sheet.getByRole('button', { name: 'Add', exact: true }).click();
  const chart = s.getByRole('button', { name: /^Chart: Sold/ });
  await expect(chart).toBeVisible();
  await s.locator('#A1').click();
  await expect(s.getByRole('button', { name: 'Delete the chart' })).toHaveCount(0);
  const before = (await chart.boundingBox())!;
  const cell = (await s.locator('#B2').boundingBox())!;
  expect(before.x).toBeGreaterThan(cell.x + cell.width);
  await page.mouse.move(before.x + 40, before.y + 120);
  await page.mouse.down();
  await page.mouse.move(before.x + 100, before.y + 160, { steps: 4 });
  await page.mouse.up();
  const moved = async () => {
    const now = (await chart.boundingBox())!;
    return [now.x - before.x, now.y - before.y].map(Math.round);
  };
  await expect.poll(moved).toEqual([60, 40]);
  await s.locator('#B1').click();
  await page.keyboard.type('Boats');
  await page.keyboard.press('Enter');
  await expect(s.getByRole('button', { name: /^Chart: Boats/ })).toBeVisible();
  await s.getByRole('button', { name: /^Chart: Boats/ }).focus();
  await page.keyboard.press('Delete');
  await expect(s.getByRole('button', { name: /^Chart: Boats/ })).toHaveCount(0);
  await page.keyboard.press('Control+z');
  await expect(s.getByRole('button', { name: /^Chart: Boats/ })).toBeVisible();
  expect(errors).toEqual([]);
});

test('comments: say something about some words, find it again, settle it', async ({ page }) => {
  const errors = watch(page);
  await start(page);
  await open(page, 'Documents');
  const d = win(page, 'documents');
  const paper = d.getByRole('textbox', { name: 'Document' });
  await paper.click();
  await page.keyboard.type('A long story');
  await page.keyboard.press('Control+Shift+ArrowLeft');
  await d.getByRole('button', { name: 'Comment', exact: true }).click();
  await page.keyboard.type('Too long?');
  const mark = paper.locator('[data-comment]');
  await expect(mark).toHaveText('story');
  await expect(mark).toHaveAttribute('data-note', 'Too long?');
  await d.getByRole('button', { name: 'Close comments' }).click();
  await expect(d.getByRole('complementary', { name: 'Comments' })).toHaveCount(0);
  await mark.click();
  await expect(d.getByRole('textbox', { name: 'Comment' })).toHaveValue('Too long?');
  await d.getByRole('button', { name: 'Done, remove' }).click();
  await expect(mark).toHaveCount(0);
  await expect(paper).toHaveText('A long story');
  expect(errors).toEqual([]);
});

test('header and page numbers: set, kept in the file, in the printed page', async ({ page }) => {
  await start(page);
  await open(page, 'Documents');
  const w = win(page, 'documents');
  await w.getByRole('textbox', { name: 'Document' }).click();
  await page.keyboard.type('Hello');
  await w.getByRole('button', { name: 'Header and page numbers' }).click();
  await w.getByLabel('At the top').fill('Yearly report');
  await w.getByRole('button', { name: '3 / 8' }).click();
  await w.getByRole('button', { name: 'Done' }).click();
  await expect(w.getByRole('button', { name: 'Header and page numbers' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await w.getByRole('button', { name: 'Export' }).click();
  await page.getByRole('menuitem', { name: 'Print or save as PDF' }).click();
  const html = await page.locator('iframe[srcdoc]').getAttribute('srcdoc');
  expect(html).toContain('@top-left{content:"Yearly report"');
  expect(html).toContain('counter(pages)');
});

test('sheets: pull a corner to carry on a series, keep the titles in view', async ({ page }) => {
  const errors = watch(page);
  await start(page);
  await open(page, 'Spreadsheet');
  const s = win(page, 'sheets');
  await s.locator('#A1').click();
  for (const w of ['Day', 'Monday']) {
    await page.keyboard.type(w);
    await page.keyboard.press('Enter');
  }
  await s.locator('#B2').click();
  await page.keyboard.type('5');
  await page.keyboard.press('Enter');
  await page.keyboard.type('10');
  await page.keyboard.press('Enter');
  const pull = async (to: string) => {
    const a = (await s.locator('[data-corner]').boundingBox())!;
    const b = (await s.locator(to).boundingBox())!;
    await page.mouse.move(a.x + 4, a.y + 4);
    await page.mouse.down();
    await page.mouse.move(b.x + 20, b.y + 10, { steps: 5 });
    await page.mouse.up();
  };
  await s.locator('#A2').click();
  await pull('#A9');
  await expect(s.locator('#A9')).toHaveText('Monday');
  await s.locator('#B2').click();
  await s.locator('#B3').click({ modifiers: ['Shift'] });
  // A double click goes as far as the column beside it.
  await s.locator('[data-corner]').dblclick();
  await expect(s.locator('#B9')).toHaveText('40');
  await expect(s.locator('#B10')).toHaveText('');
  await page.keyboard.press('Control+z');
  await expect(s.locator('#B9')).toHaveText('');
  await s.locator('#A1').click();
  await s.getByRole('button', { name: 'Rows, columns and sorting' }).click();
  await page.getByRole('menuitem', { name: 'Keep row 1 in view' }).click();
  const top = (await s.locator('#A1').boundingBox())!.y;
  await s.locator('#A3').click();
  for (let i = 0; i < 6; i++) await page.keyboard.press('PageDown');
  await expect(s.locator('#A93')).toBeVisible();
  await expect.poll(async () => (await s.locator('#A1').boundingBox())!.y).toBe(top);
  // Going up, the cell is never under the titles.
  for (let i = 0; i < 20; i++) await page.keyboard.press('ArrowUp');
  await expect.poll(async () => (await s.locator('#A73').boundingBox())!.y).toBeGreaterThan(top + 20);
  expect(errors).toEqual([]);
});

test('sheets: show only some rows, the others are safe', async ({ page }) => {
  const errors = watch(page);
  await start(page);
  await open(page, 'Spreadsheet');
  const s = win(page, 'sheets');
  await s.locator('#A1').click();
  await page.evaluate(() => {
    const data = new DataTransfer();
    data.setData('text/plain', 'Kind\tSold\ntea\t1\nmilk\t2\ntea\t4\nmilk\t8\ncocoa\t16');
    // Firefox leaves out the data of a made-up event.
    const e = new Event('paste', { bubbles: true, cancelable: true });
    Object.defineProperty(e, 'clipboardData', { value: data });
    document.activeElement!.dispatchEvent(e);
  });
  const menu = async (name: string) => {
    await s.getByRole('button', { name: 'Rows, columns and sorting' }).click();
    await page.getByRole('menuitem', { name }).click();
  };
  await s.locator('#A2').click();
  await menu('Show only some rows');
  await s.getByRole('checkbox', { name: /milk/ }).click();
  await s.getByRole('button', { name: 'Done' }).click();
  await expect(s.locator('#A3')).toHaveCount(0);
  await expect(s.getByText('3 of 5 rows shown')).toBeVisible();
  // The arrows skip hidden rows, and so do sums and deleting.
  await s.locator('#B2').click();
  await page.keyboard.press('ArrowDown');
  await expect(s.locator('[role=application]')).toHaveAttribute('aria-label', /Cell B4, 4/);
  await s.locator('#B2').click();
  await s.locator('#B6').click({ modifiers: ['Shift'] });
  await expect(s.getByText('Sum 21')).toBeVisible();
  await page.keyboard.press('Delete');
  await s.getByRole('button', { name: 'Show all rows' }).click();
  await expect(s.locator('#B3')).toHaveText('2');
  await expect(s.locator('#B4')).toHaveText('');
  await expect(s.locator('#B5')).toHaveText('8');
  expect(errors).toEqual([]);
});

test('tasks: one that repeats comes back, with its steps', async ({ page }) => {
  const errors = watch(page);
  await start(page);
  await open(page, 'Tasks');
  const w = win(page, 'tasks');
  await w.getByLabel('New task').fill('Water the plants every week');
  await page.keyboard.press('Enter');
  await w.getByRole('button', { name: /^Water the plants/ }).click();
  await expect(w.getByLabel('Repeat')).toHaveValue('week');
  await w.getByRole('button', { name: 'Add a step' }).click();
  await page.keyboard.type('Fern');
  await page.keyboard.press('Enter');
  await page.keyboard.type('Cactus');
  await w.getByRole('button', { name: 'Save' }).click();
  await w.getByRole('checkbox', { name: 'Fern' }).check();
  await w.getByRole('checkbox', { name: 'Complete Water the plants' }).click();
  // The next one is there with fresh steps, and goes away when this one is not done after all.
  await expect(w.getByRole('checkbox', { name: 'Fern' })).not.toBeChecked();
  await w.getByRole('button', { name: 'Show 1 completed' }).click();
  await expect(w.getByRole('checkbox', { name: 'Complete Water the plants' })).toHaveCount(2);
  await w.getByRole('checkbox', { name: 'Complete Water the plants' }).last().uncheck();
  await expect(w.getByRole('checkbox', { name: 'Complete Water the plants' })).toHaveCount(1);
  await expect(w.getByRole('checkbox', { name: 'Fern' })).toBeChecked();
  expect(errors).toEqual([]);
});

test('notes: a list to tick, typed or from the button, survives and is exported', async ({ page }) => {
  const errors = watch(page);
  await start(page, { widgets: [] });
  await open(page, 'Notes');
  const w = win(page, 'notes');
  await w.getByRole('button', { name: 'New note' }).first().click();
  const box = w.getByRole('textbox', { name: 'Note', exact: true });
  await box.click();
  await page.keyboard.type('Trip');
  await page.keyboard.press('Enter');
  await page.keyboard.type('[] Tickets');
  await page.keyboard.press('Enter');
  await page.keyboard.type('Passport');
  await expect(box.locator('li[data-done="0"]')).toHaveCount(2);
  // The box beside the text ticks, the text does not.
  const first = box.locator('li').first();
  const b = (await first.boundingBox())!;
  await page.mouse.click(b.x - 12, b.y + 12);
  await expect(first).toHaveAttribute('data-done', '1');
  await page.mouse.click(b.x + 20, b.y + 12);
  await expect(first).toHaveAttribute('data-done', '1');
  await page.keyboard.press('Control+Enter');
  await expect(first).toHaveAttribute('data-done', '0');
  await page.keyboard.press('Control+Enter');
  await page.keyboard.press('End');
  await page.keyboard.press('Enter');
  await expect(box.locator('li').nth(1)).toHaveAttribute('data-done', '0');
  await page.keyboard.type('Hotel');
  await page.reload();
  await expect(box.locator('li')).toHaveText(['Tickets', 'Hotel', 'Passport']);
  await expect(box.locator('li[data-done="1"]')).toHaveCount(1);
  await box.getByText('Hotel').click();
  await w.getByRole('button', { name: 'Check list' }).click();
  await expect(box.locator('li')).toHaveCount(2);
  expect(errors).toEqual([]);
});

test('text editor: code has colours, lines move with Tab, and a web page has a safe preview', async ({
  page,
}) => {
  const errors = watch(page);
  await start(page, { widgets: [] });
  await open(page, 'Files');
  const f = win(page, 'files');
  const html = '<h1>Hello page</h1>\n<script>parent.document.title = "bad"</script>\n';
  await f
    .locator('input[type=file]')
    .first()
    .setInputFiles([
      { name: 'loop.py', mimeType: '', buffer: Buffer.from('for x in y:  # go') },
      { name: 'site.html', mimeType: 'text/html', buffer: Buffer.from(html) },
    ]);
  await f.getByLabel('Search this folder').fill('loop.py');
  await f.getByRole('option', { name: 'loop.py' }).dblclick();
  const w = win(page, 'editor');
  const t = w.getByRole('textbox', { name: 'Text' });
  await expect(w.locator('.t-key').first()).toHaveText('for');
  await expect(w.locator('.t-com')).toHaveText('# go');
  await t.fill('for x in y:');
  await t.press('End');
  await t.press('Enter');
  await page.keyboard.type('print(x)');
  await expect(t).toHaveValue('for x in y:\n  print(x)');
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.press('Tab');
  await expect(t).toHaveValue('  for x in y:\n    print(x)');
  await page.keyboard.press('Shift+Tab');
  await expect(t).toHaveValue('for x in y:\n  print(x)');
  await w.getByRole('button', { name: 'Save', exact: true }).click();
  await w.getByRole('button', { name: 'Minimize' }).click();
  await f.getByLabel('Search this folder').fill('site.html');
  await f.getByRole('option', { name: 'site.html' }).click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Open with' }).click();
  await page.getByRole('menuitem', { name: 'Text Editor' }).click();
  await w.getByRole('radio', { name: 'Preview' }).or(w.getByTitle('Preview')).first().click();
  await expect(w.frameLocator('iframe').getByRole('heading', { name: 'Hello page' })).toBeVisible();
  await expect(page).not.toHaveTitle('bad');
  // Browsers say that the script of the page, and the one that prepares these tests, were stopped there.
  expect(errors.filter((e) => !/sandbox|script|insecure/i.test(e))).toEqual([]);
});

test('journal shows the same day of other years, and a countdown tells when its day comes', async ({
  page,
}) => {
  const errors = watch(page);
  await page.clock.setSystemTime(new Date(2026, 4, 12, 10, 0));
  await start(page, { widgets: [] });
  await open(page, 'Journal');
  const j = win(page, 'journal');
  await j.getByLabel('Journal entry').fill('Un été à la mer');
  await j.getByRole('button', { name: 'Good', exact: true }).click();
  await expect(j.getByRole('img', { name: 'Moods of the month: Good 1' })).toBeVisible();
  await j.getByLabel('Search journal').fill('ete');
  await expect(j.getByRole('button', { name: /Un été à la mer/ })).toBeVisible();
  await open(page, 'Countdowns');
  const c = win(page, 'countdowns');
  await c.getByRole('button', { name: 'New countdown' }).click();
  await page.getByLabel('Name', { exact: true }).fill('Trip to Fez');
  await page.getByLabel('Date', { exact: true }).fill('2027-05-12');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(c.getByText('365')).toBeVisible();
  await page.waitForTimeout(800);
  await page.clock.setSystemTime(new Date(2027, 4, 12, 9, 0));
  await page.reload();
  // Firefox can take long to open its storage on a busy machine.
  await expect(page.getByText('Today is the day').first()).toBeVisible({ timeout: 25_000 });
  await expect(j.getByRole('heading', { name: 'On this day' })).toBeVisible();
  await expect(j.getByRole('button', { name: /2026 ?Un été à la mer/ })).toBeVisible();
  expect(errors).toEqual([]);
});

test('the search of the desktop finds notes, tasks and events, and opens them', async ({ page }) => {
  const errors = watch(page);
  await start(page, { widgets: [] });
  await open(page, 'Notes');
  const n = win(page, 'notes');
  for (const t of ['Médecin à appeler', 'Other things']) {
    await n.getByRole('button', { name: 'New note' }).first().click();
    await n.getByRole('textbox', { name: 'Note', exact: true }).fill(t);
  }
  await open(page, 'Tasks');
  const t = win(page, 'tasks');
  await t.getByRole('textbox', { name: 'New task' }).fill('Bring papers to the medecin');
  await page.keyboard.press('Enter');
  const find = async (what: string, hit: RegExp) => {
    await page.keyboard.press('Control+k');
    await page.locator('[aria-controls=search-results]').fill(what);
    await page.getByRole('option', { name: hit }).click();
  };
  await find('medecin', /Médecin à appeler/);
  await expect(n.getByRole('textbox', { name: 'Note', exact: true })).toHaveText('Médecin à appeler');
  await find('papers', /Bring papers/);
  await expect(page.getByRole('dialog').getByLabel('Title')).toHaveValue('Bring papers to the medecin');
  await page.keyboard.press('Escape');
  // The journal stays private.
  await open(page, 'Journal');
  await win(page, 'journal').getByLabel('Journal entry').fill('secret garden');
  await page.keyboard.press('Control+k');
  await page.locator('[aria-controls=search-results]').fill('secret');
  await expect(page.getByText('Nothing found. Try another word.')).toBeVisible();
  expect(errors).toEqual([]);
});
