import { subsFor } from '@/apps/video/subs';
import type { FsNode } from '@/os/fs';
// @vitest-environment jsdom
import { strToU8, zipSync } from 'fflate';
import { beforeAll, describe, expect, it } from 'vitest';
import { addAmounts, remember, suggest } from '@/lib/shopping';
import { changeFrom, inMonth, inYear, stopFrom, toCents, type Entry } from '@/lib/budget';
import { phaseAt } from '@/apps/breathing';
import { daysTo } from '@/lib/countdown';
import { pickIndex } from '@/apps/decision-wheel';
import { srtToVtt } from '@/apps/video/subs';
import { bookDir, readEpub, readText, resolve, searchBook } from '@/lib/epub';
import { parseAmount, scale, stepMinutes } from '@/lib/recipes';
import { addTo, firstList } from '@/lib/shopping';
import { nextDue, readRepeat, tick } from '@/lib/tasks';
import type { Task } from '@/lib/data-types';

beforeAll(() => {
  URL.createObjectURL ??= () => 'blob:test';
});
describe('kitchen', () => {
  it('reads and scales amounts', () => {
    expect(parseAmount('1/2 lemon')).toEqual([0.5, 'lemon']);
    expect(parseAmount('Salt')).toEqual([null, 'Salt']);
    expect(scale('2 eggs', 2)).toBe('4 eggs');
    expect(scale('1 onion', 0.5)).toBe('½ onion');
    expect(scale('1½ cups milk', 2)).toBe('3 cups milk');
    expect(scale('Salt', 3)).toBe('Salt');
    expect(scale('2-3 eggs', 2)).toBe('4-6 eggs');
    expect(scale('100 to 150g flour', 2)).toBe('200 to 300 g flour');
    expect(scale('1 1/2 cups milk', 2)).toBe('3 cups milk');
    expect(scale('1 / 2 lemon', 3)).toBe('1½ lemon');
    expect(scale('٢ بيض', 2)).toBe('4 بيض');
    expect(scale('0,5 l water', 3)).toBe('1½ l water');
    expect(scale('200 g flour', 1.5)).toBe('300 g flour');
    expect(scale('1 orange', 2)).toBe('2 orange');
    expect(parseAmount('2-3 eggs')[0]).toBeNull();
  });
  it('adds to the shopping list without doubles', () => {
    let l = addTo(firstList(), 'main', ['Eggs', 'eggs', ' Milk ', '']);
    expect(l[0].items.map((i) => i.text)).toEqual(['Eggs', 'Milk']);
    l = addTo(l, 'gone', ['Milk', 'Tea']);
    expect(l[0].items).toHaveLength(3);
  });
});
describe('money and days', () => {
  it('keeps cents exact', () => {
    expect(toCents('12.30')).toBe(1230);
    expect(toCents('0,1')).toBe(10);
    expect(toCents('1,200.50')).toBe(120050);
    expect(toCents('nope')).toBe(0);
  });
  it('shows entries of one month', () => {
    const e = (date: string) => ({ id: date, date }) as Entry;
    expect(inMonth([e('2026-12-01'), e('2026-11-30')], '2026-12').map((x) => x.id)).toEqual(['2026-12-01']);
  });
  it('ends or changes one that repeats without touching the months before', () => {
    const rent: Entry = {
      id: 'r',
      date: '2026-01-31',
      cents: 100,
      kind: 'out',
      cat: 'Home',
      note: '',
      monthly: true,
    };
    const stopped = stopFrom([rent], 'r', '2026-04');
    expect(stopped[0].until).toBe('2026-03');
    expect(inMonth(stopped, '2026-03')).toHaveLength(1);
    expect(inMonth(stopped, '2026-04')).toHaveLength(0);
    expect(stopFrom([rent], 'r', '2026-01')).toEqual([]);
    const l = changeFrom([rent], { ...rent, cents: 120 }, '2026-04', 's');
    expect(
      ['2026-02', '2026-03', '2026-04', '2026-12'].map((m) => inMonth(l, m).map((e) => e.cents)),
    ).toEqual([[100], [100], [120], [120]]);
    const { months, cats } = inYear(l, 2026, '2026-05');
    expect(months.map((m) => m.out)).toEqual([100, 100, 100, 120, 120, 0, 0, 0, 0, 0, 0, 0]);
    expect(cats).toEqual([['Home', 540]]);
  });
  it('counts days, yearly ones come round again', () => {
    expect(daysTo({ date: '2026-12-31', yearly: false }, '2026-12-26')).toBe(5);
    expect(daysTo({ date: '2000-01-01', yearly: true }, '2026-12-26')).toBe(6);
    expect(daysTo({ date: '2000-12-26', yearly: true }, '2026-12-26')).toBe(0);
  });
});
it('breathing walks through its phases', () => {
  expect(phaseAt([4, 0, 4, 0], 1).i).toBe(0);
  expect(phaseAt([4, 0, 4, 0], 5).i).toBe(2);
  expect(phaseAt([4, 7, 8, 0], 20).i).toBe(0);
});
it('the wheel stays inside its choices', () => {
  for (let i = 0; i < 500; i++) expect([0, 1, 2]).toContain(pickIndex(3));
});
it('turns SubRip into WebVTT', () => {
  expect(srtToVtt('\uFEFF1\r\n00:00:01,500 --> 00:00:02,000\r\nHi, you')).toBe(
    'WEBVTT\n\n1\n00:00:01.500 --> 00:00:02.000\nHi, you',
  );
  expect(srtToVtt('WEBVTT\n\nx')).toBe('WEBVTT\n\nx');
});
describe('books', () => {
  const book = (page: string) =>
    zipSync({
      'META-INF/container.xml': strToU8(
        '<container><rootfiles><rootfile full-path="OEBPS/b.opf"/></rootfiles></container>',
      ),
      'OEBPS/b.opf': strToU8(
        '<package xmlns:dc="http://purl.org/dc/elements/1.1/"><metadata><dc:title>Tide</dc:title><dc:creator>A. Writer</dc:creator></metadata><manifest><item id="n" href="nav.xhtml" properties="nav"/><item id="a" href="text/one.xhtml"/><item id="b" href="text/two.xhtml"/></manifest><spine><itemref idref="a"/><itemref idref="b"/></spine></package>',
      ),
      'OEBPS/nav.xhtml': strToU8('<html><body><nav><a href="text/one.xhtml">First</a></nav></body></html>'),
      'OEBPS/text/one.xhtml': strToU8(`<html><body>${page}</body></html>`),
      'OEBPS/text/two.xhtml': strToU8('<html><body><h1>Second</h1><p>End</p></body></html>'),
      'OEBPS/i/a.png': new Uint8Array([1, 2, 3]),
    });
  it('reads chapters in order with their names', () => {
    const b = readEpub(
      book('<p>Hello</p><img src="../i/a.png" alt="A wave"/><a href="two.xhtml#x">next</a>'),
    );
    expect([b.title, b.author]).toEqual(['Tide', 'A. Writer']);
    expect(b.chapters.map((c) => c.title)).toEqual(['First', 'Second']);
    expect(b.chapters[0].html).toContain('src="blob:');
    expect(b.chapters[0].html).toContain('data-href="OEBPS/text/two.xhtml"');
  });
  it('drops scripts, handlers and remote pictures', () => {
    const { html } = readEpub(
      book(
        '<p onclick="x()">Hi</p><script>evil()</script><img src="https://t.example/p.gif"/><iframe src="https://t.example"></iframe><a href="javascript:x()">go</a>',
      ),
    ).chapters[0];
    expect(html).not.toMatch(/script|onclick|https?:|iframe/);
  });
  it('refuses files that are not books', () => {
    expect(() => readEpub(zipSync({ 'a.xml': strToU8('<a/>') }))).toThrow('not a readable EPUB');
  });
  it('resolves paths inside the book', () => {
    expect(resolve('OEBPS/text/one.xhtml', '../i/a%20b.png#x')).toBe('OEBPS/i/a b.png');
    expect(resolve('a/b.html', '../../../etc/x')).toBe('etc/x');
  });
  it('finds words across chapters and formatting', () => {
    const b = readEpub(book('<p>The <b>old</b> tide</p><p>and OLD tide, old tide</p>'));
    expect(searchBook(b, 'old tide').map((h) => [h.ch, h.k, h.word, h.after])).toEqual([
      [0, 0, 'old tide', ''],
      [0, 1, 'OLD tide', ', old tide'],
      [0, 2, 'old tide', ''],
    ]);
    expect(searchBook(b, 'End')[0].ch).toBe(1);
    expect(searchBook(b, '  ')).toEqual([]);
  });
  it('knows which way the pages turn', () => {
    expect(bookDir(readText('a.txt', 'الفصل الأول\n\nكان يا ما كان في قديم الزمان (once)'))).toBe('rtl');
    expect(bookDir(readText('a.txt', 'He said سلام and left the room'))).toBe('ltr');
  });
  it('splits plain text at chapter lines', () => {
    const b = readText('x.txt', 'Intro <b>\n\nCHAPTER I\n\nOne\ntwo\n\nChapter 2. Road\n\nThree');
    expect(b.chapters.map((c) => c.title)).toEqual(['Start', 'CHAPTER I', 'Chapter 2. Road']);
    expect(b.chapters[0].html).toBe('<p>Intro &lt;b></p>');
  });
});

describe('tasks that repeat', () => {
  it('find their next day', () => {
    expect(nextDue('2026-12-27', 'day', '2026-12-27')).toBe('2026-12-28');
    expect(nextDue('2026-12-20', 'day', '2026-12-27')).toBe('2026-12-27'); // Late: today, not a week of them.
    expect(nextDue('2026-12-25', 'workdays', '2026-12-25')).toBe('2026-12-28'); // Friday to Monday.
    expect(nextDue('2026-12-10', 'week', '2026-12-27')).toBe('2026-12-31');
    expect(nextDue('2026-01-31', 'month', '2026-01-31')).toBe('2026-02-28');
    expect(nextDue('2026-02-28', 'month', '2026-02-28', 31)).toBe('2026-03-31');
    expect(nextDue('2028-02-29', 'year', '2028-02-29')).toBe('2029-02-28');
    expect(nextDue('2027-01-05', 'week', '2026-12-27')).toBe('2027-01-12'); // Done early.
  });
  it('leave the next one behind and take it back', () => {
    const t: Task = {
      id: 'a',
      title: 'Water',
      done: false,
      priority: 0,
      list: 'Home',
      due: '2026-12-27',
      note: '',
      created: 1,
      repeat: 'week',
      steps: [{ text: 'Fern', done: true }],
    };
    const l = tick([t], 'a', true, '2026-12-27', 'b');
    expect(l).toHaveLength(2);
    expect(l[0]).toMatchObject({
      id: 'b',
      done: false,
      due: '2027-01-03',
      steps: [{ text: 'Fern', done: false }],
    });
    expect(l[1]).toMatchObject({ id: 'a', done: true });
    expect(tick(l, 'a', true, '2026-12-27', 'c')).toBe(l);
    expect(tick(l, 'a', false, '2026-12-27', 'c')).toEqual([{ ...t, doneAt: undefined }]);
  });
  it('read the rhythm in four languages', () => {
    expect(readRepeat('Water the plants every week')).toEqual(['Water the plants', 'week']);
    expect(readRepeat('Payer le loyer tous les mois')).toEqual(['Payer le loyer', 'month']);
    expect(readRepeat('Correr cada día')).toEqual(['Correr', 'day']);
    expect(readRepeat('اتصل بأمي كل أسبوع')).toEqual(['اتصل بأمي', 'week']);
    expect(readRepeat('every day')).toEqual(['every day', undefined]);
  });
});
it('reads the time of a step', () => {
  const l = [
    'Cook for 5 to 7 minutes.',
    'Cuire 2 heures',
    '20 دقيقة',
    'de 5 a 7 minutos',
    'Add 2 minced onions',
    'Stir',
    '10 min.',
  ];
  expect(l.map(stepMinutes)).toEqual([5, 120, 20, 5, 0, 0, 10]);
});
it('remembers what is bought often', () => {
  const buy = (...l: string[]) => l.map((text) => ({ id: text, text, done: true }));
  const u = remember(remember({}, buy('Milk', 'Eggs')), buy('eggs', 'Bread'));
  expect(u).toEqual({ Eggs: 2, Milk: 1, Bread: 1 });
  expect(suggest(u, buy('milk'))).toEqual(['Eggs', 'Bread']);
});
it('adds up what several recipes need', () => {
  let l = addAmounts(firstList(), 'main', ['1 onion', '400 g flour', 'Salt', '1 onion', '½ lemon', 'salt']);
  l = addAmounts(l, 'main', ['100 g flour', '1 lemon']);
  expect(l[0].items.map((i) => i.text)).toEqual(['2 onion', '500 g flour', '1½ lemon', 'Salt']);
  l[0].items[0].done = true;
  expect(addAmounts(l, 'main', ['3 onion'])[0].items.at(-1)!.text).toBe('3 onion');
});
describe('subtitles', () => {
  it('finds those of a film', () => {
    const f = (name: string) => ({ id: name, name }) as FsNode;
    const all = ['Trip.fr.srt', 'Trip.srt', 'Trip 2.srt', 'Trip.txt', 'Été.vtt', 'Sea.fr.srt'].map(f);
    expect(subsFor(f('Trip.mp4'), all)?.name).toBe('Trip.srt');
    expect(subsFor(f('ete.webm'), all)?.name).toBe('Été.vtt');
    expect(subsFor(f('Sea.mp4'), all)?.name).toBe('Sea.fr.srt');
    expect(subsFor(f('Other.mp4'), all)).toBeUndefined();
  });
});
