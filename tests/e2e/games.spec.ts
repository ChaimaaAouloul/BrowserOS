import { expect, test } from '@playwright/test';
import { open, start, watch, win } from './helpers';

test('chess: drag a piece, the computer answers, the game survives a reload', async ({ page }) => {
  const errors = watch(page);
  await start(page, { widgets: [] });
  await open(page, 'Chess');
  const w = win(page, 'chess');
  await w.getByRole('button', { name: 'e2, white pawn' }).dragTo(w.getByRole('button', { name: /^e4/ }));
  await expect(w.getByRole('button', { name: 'e4, white pawn' })).toBeVisible();
  await expect(w.getByRole('list', { name: 'Moves' }).getByRole('listitem')).toHaveCount(2, {
    timeout: 15000,
  });
  await page.waitForTimeout(700);
  await page.reload();
  await expect(win(page, 'chess').getByRole('button', { name: 'e4, white pawn' })).toBeVisible();
  await win(page, 'chess').getByRole('button', { name: 'Take back' }).click();
  await expect(win(page, 'chess').getByRole('button', { name: 'e2, white pawn' })).toBeVisible();
  expect(errors).toEqual([]);
});

test('sudoku, minesweeper and solitaire respond', async ({ page }) => {
  const errors = watch(page);
  await start(page, { widgets: [] });
  await open(page, 'Sudoku');
  const s = win(page, 'sudoku');
  await s.getByRole('gridcell', { name: /empty/ }).first().click();
  await s.getByRole('button', { name: 'Hint for this cell' }).click();
  await expect(s.locator('[role=gridcell][aria-selected=true]')).not.toHaveAccessibleName(/empty/);
  await open(page, 'Minesweeper');
  const m = win(page, 'minesweeper');
  await m.getByRole('gridcell').nth(40).click();
  await m
    .getByRole('gridcell', { name: /closed/ })
    .first()
    .click({ button: 'right' });
  await expect(m.getByRole('gridcell', { name: /flag/ })).toHaveCount(1);
  await open(page, 'Solitaire');
  const k = win(page, 'solitaire');
  await k.getByRole('button', { name: 'Pile, 24 cards' }).click();
  await expect(k.getByRole('button', { name: 'Pile, 23 cards' })).toBeVisible();
  expect(errors).toEqual([]);
});

test('turn games: a full match in tic-tac-toe, four in a row and checkers', async ({ page }) => {
  const errors = watch(page);
  await start(page, { widgets: [] });
  await open(page, 'Tic-Tac-Toe');
  const t = win(page, 'tictactoe');
  await t.getByRole('button', { name: '2 players' }).click();
  for (const c of [0, 3, 1, 4, 2])
    await t.getByRole('group', { name: 'Board' }).getByRole('button').nth(c).click();
  await expect(t.getByRole('heading', { name: 'X wins' })).toBeVisible();
  await open(page, 'Four in a Row');
  const f = win(page, 'connect4');
  await f.getByRole('button', { name: '2 players' }).click();
  for (const c of [1, 2, 1, 2, 1, 2, 1])
    await f.getByRole('button', { name: new RegExp(`Column ${c},`) }).click();
  await expect(f.getByRole('heading', { name: 'Red wins' })).toBeVisible();
  await open(page, 'Checkers');
  const c = win(page, 'checkers');
  await c.getByRole('button', { name: 'Row 6, column 1, light man' }).click();
  await c
    .getByRole('button', { name: /possible move/ })
    .first()
    .click();
  await expect(c.getByRole('button', { name: /Row 4, column \d, dark man/ })).toBeVisible();
  expect(errors).toEqual([]);
});
