import { expect, test } from '@playwright/test';
import { open, start, watch, win } from './helpers';

test('education: find an element, a country and a bone', async ({ page }) => {
  const errors = watch(page);
  await start(page, { widgets: [] });
  await open(page, 'Periodic Table');
  const t = win(page, 'periodic-table');
  await t.getByLabel('Find an element').fill('au');
  await t.getByLabel('Find an element').press('Enter');
  await expect(page.getByText('Never rusts. Treasured')).toBeVisible();
  await page.keyboard.press('Escape');
  await open(page, 'World Explorer');
  const w = win(page, 'world');
  await w.getByLabel('Search countries').fill('Rabat');
  await w.getByRole('button', { name: 'Morocco' }).click();
  await expect(w.getByText('Moroccan dirham')).toBeVisible();
  await open(page, 'Human Body');
  const a = win(page, 'anatomy');
  await a
    .getByRole('radio', { name: 'Bones' })
    .or(a.getByRole('button', { name: 'Bones', exact: true }))
    .first()
    .click();
  await a.getByRole('group', { name: 'All bones' }).getByRole('button', { name: 'Kneecap' }).click();
  await expect(a.getByRole('heading', { name: 'Kneecap' })).toBeVisible();
  expect(errors).toEqual([]);
});

test('quiz: a round ends with a result, own questions are kept', async ({ page }) => {
  await start(page, { widgets: [] });
  await open(page, 'Quiz');
  const q = win(page, 'quiz');
  await q.getByRole('button', { name: /^Science/ }).click();
  for (let i = 1; i <= 10; i++) {
    await expect(q.getByText(`Question ${i} of 10`)).toBeVisible();
    await page.keyboard.press('1');
    await page.keyboard.press('Enter');
  }
  await expect(q.getByRole('heading', { name: /of 10/ })).toBeVisible();
  await q.getByRole('button', { name: 'Back' }).click();
  await expect(q.getByRole('button', { name: /^Science Best/ })).toBeVisible();
  await q.getByRole('button', { name: 'New quiz' }).click();
  const d = page.getByRole('dialog');
  await d.getByLabel('Name').fill('Family');
  await d.getByLabel('Question').fill('Who bakes the best bread?');
  await d.getByLabel('Right answer').fill('Grandma');
  await d.getByLabel('Wrong answer 1').fill('The shop');
  await d.getByRole('button', { name: 'Save 1 question' }).click();
  await page.waitForTimeout(500);
  await page.reload();
  await win(page, 'quiz').getByRole('button', { name: 'Play', exact: true }).click();
  await expect(win(page, 'quiz').getByText('Who bakes the best bread?')).toBeVisible();
});

test('math draws a function and scores practice', async ({ page }) => {
  const errors = watch(page);
  await start(page, { widgets: [] });
  await open(page, 'Math Lab');
  const m = win(page, 'math');
  await m.getByLabel('Function 1', { exact: true }).fill('x^3 +');
  await expect(m.getByText('Not a formula yet')).toBeVisible();
  await m.getByLabel('Function 1', { exact: true }).fill('x^3');
  await expect(m.getByRole('img', { name: /x\^3/ })).toBeVisible();
  await m.getByText('Practice', { exact: true }).click();
  await m.getByRole('button', { name: 'Start' }).click();
  const text = await m.getByText(/= \?$/).innerText();
  const [, a, op, b] = text.match(/(\d+) (.) (\d+)/)!;
  const r = { '+': +a + +b, '−': +a - +b, '×': +a * +b }[op]!;
  await m.getByLabel('Your answer').fill(String(r));
  await m.getByLabel('Your answer').press('Enter');
  await expect(m.getByText('1 right')).toBeVisible();
  expect(errors).toEqual([]);
});

test('life in weeks, scale and physics start up and react', async ({ page }) => {
  const errors = watch(page);
  await start(page, { widgets: [] });
  await open(page, 'Life in Weeks');
  const l = win(page, 'life-weeks');
  await l.getByLabel('Your date of birth').fill('1990-05-10');
  await l.getByRole('button', { name: 'Draw my weeks' }).click();
  await expect(l.getByRole('img', { name: /of 4680 weeks lived/ })).toBeVisible();
  await open(page, 'Scale of Everything');
  const s = win(page, 'scale');
  await s.getByRole('button', { name: 'Something bigger' }).click();
  await expect(s.getByRole('heading', { name: 'Giraffe' })).toBeVisible();
  await open(page, 'Physics Sandbox');
  const p = win(page, 'physics');
  await p.getByLabel('Scene', { exact: true }).selectOption('Empty');
  await expect(p.getByRole('application', { name: / 0 particles\./ })).toBeVisible();
  await p.getByRole('application').press('Enter');
  await expect(p.getByRole('application', { name: / 1 particle\./ })).toBeVisible();
  expect(errors).toEqual([]);
});
