// @vitest-environment jsdom
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { evaluator } from '@/lib/sheet';
import { dateKind, readXlsx, sheetName, writeXlsx, type SheetData } from '@/lib/xlsx';
import { readPptx, writePptx } from '@/lib/pptx';
import { SHAPES } from '@/lib/shapes';
import type { Item } from '@/lib/page';
import type { ChartData } from '@/lib/chart';
import { commentsOf, withoutComments } from '@/ui/Comments';
import { imageSize, lookCss, readDocx, readLook, toHex, writeDocx } from '@/lib/docx';

const PNG =
  'iVBORw0KGgoAAAANSUhEUgAAAAIAAAABCAYAAAD0In+KAAAAEUlEQVR4nGP4z8DwHwyBNAAAR8oF+zN8qCYAAAAASUVORK5CYII=';
const round = (html: string) => readDocx(writeDocx(html, 'Test'));
const word = (body: string, extra: Record<string, string> = {}) =>
  zipSync(
    Object.fromEntries(
      Object.entries({
        'word/document.xml': `<w:document xmlns:w="w" xmlns:r="r"><w:body>${body}</w:body></w:document>`,
        ...extra,
      }).map(([k, v]) => [k, strToU8(v)]),
    ),
  );

describe('word documents', () => {
  it('keep headings, looks, links and alignment', () => {
    expect(round('<h1>Plan</h1><h2>First</h2><p>One <b>bold</b>, <i>italic</i> and <u>under</u></p>')).toBe(
      '<h1>Plan</h1><h2>First</h2><p>One <b>bold</b>, <i>italic</i> and <u>under</u></p>',
    );
    expect(round('<p style="text-align:center">Middle</p>')).toBe('<p style="text-align:center">Middle</p>');
    expect(round('<p><a href="https://example.com/?a=1&amp;b=2">Site</a></p>')).toContain(
      '<a href="https://example.com/?a=1&amp;b=2">',
    );
    expect(round('<p>H<sub>2</sub>O <s>no</s> <span style="color:#c5382b">red</span></p>')).toBe(
      '<p>H<sub>2</sub>O <s>no</s> <span style="color:#c5382b">red</span></p>',
    );
  });
  it('keep lists, nested and mixed', () => {
    const html = '<ul><li>a<ol><li>b</li><li>c</li></ol></li><li>d</li></ul><p>x</p><ol><li>e</li></ol>';
    expect(round(html)).toBe(html);
  });
  it('restart each numbered list', () => {
    const files = unzipSync(writeDocx('<ol><li>a</li></ol><p>x</p><ol><li>b</li></ol>', 'T'));
    const ids = [...strFromU8(files['word/document.xml']).matchAll(/numId w:val="(\d+)"/g)].map((m) => m[1]);
    expect(new Set(ids).size).toBe(2);
    expect(strFromU8(files['word/numbering.xml'])).toContain(`<w:num w:numId="${ids[1]}">`);
  });
  it('keep tables with joined cells', () => {
    const html =
      '<table><tbody><tr><td colspan="2">a</td><td>b</td></tr><tr><td rowspan="2">c</td><td>d</td><td>e</td></tr><tr><td>f</td><td>g</td></tr></tbody></table>';
    expect(round(html)).toBe(`${html}<p><br></p>`);
  });
  it('keep pictures, page breaks and empty lines', () => {
    const out = round(
      `<p>a</p><p><br></p><hr style="break-after:page"><p><img src="data:image/png;base64,${PNG}" alt=""></p>`,
    );
    expect(out).toBe(
      `<p>a</p><p><br></p><hr style="break-after:page"><p><img src="data:image/png;base64,${PNG}" alt="" width="2"></p>`,
    );
  });
  it('mark Arabic text as right to left', () => {
    expect(round('<p>مرحبا</p><p>Hello</p>')).toBe('<p dir="rtl">مرحبا</p><p>Hello</p>');
    expect(round('<p style="text-align:left">مرحبا</p>')).toBe(
      '<p dir="rtl" style="text-align:left">مرحبا</p>',
    );
  });
  it('read what Word writes: styles, tracked changes, fields, notes', () => {
    const styles = `<w:styles xmlns:w="w"><w:style w:styleId="Titre1" w:type="paragraph"><w:name w:val="heading 1"/></w:style><w:style w:styleId="Mine" w:type="paragraph"><w:name w:val="Mine"/><w:basedOn w:val="Titre1"/></w:style></w:styles>`;
    const p = (inner: string) => `<w:p>${inner}</w:p>`;
    const r = (t: string) => `<w:r><w:t>${t}</w:t></w:r>`;
    const doc = word(
      p(`<w:pPr><w:pStyle w:val="Mine"/></w:pPr>${r('Title')}`) +
        p(`<w:ins>${r('new')}</w:ins><w:del><w:r><w:delText>old</w:delText></w:r></w:del>`) +
        p(`<w:r><w:instrText>PAGE</w:instrText></w:r><w:fldSimple>${r('3')}</w:fldSimple>`) +
        p(`<w:r><w:rPr><w:b w:val="0"/></w:rPr><w:t>&lt;script&gt;</w:t></w:r>`) +
        p(`${r('Fact')}<w:r><w:footnoteReference w:id="2"/></w:r>`),
      {
        'word/styles.xml': styles,
        'word/footnotes.xml': `<w:footnotes xmlns:w="w"><w:footnote w:id="2">${p(r('Source'))}</w:footnote></w:footnotes>`,
      },
    );
    expect(readDocx(doc)).toBe(
      '<h1>Title</h1><p>new</p><p>3</p><p>&lt;script&gt;</p><p>Fact<sup>1</sup></p><hr><ol><li>Source</li></ol>',
    );
  });
  it('refuse a file that is not one', () => {
    expect(() => readDocx(strToU8('hello'))).toThrow('damaged');
    expect(() => readDocx(zipSync({ 'a.txt': strToU8('a') }))).toThrow('damaged');
  });
  it('read colours and picture sizes', () => {
    expect(toHex('rgb(197, 56, 43)')).toBe('C5382B');
    expect(toHex('#abc')).toBe('AABBCC');
    expect(toHex('rgba(0, 0, 0, 0)')).toBe('');
    expect(imageSize(Uint8Array.from(atob(PNG), (c) => c.charCodeAt(0)))).toEqual([2, 1]);
  });
});

const sheet = (name: string, cells: Record<string, string>, more: Partial<SheetData> = {}): SheetData => ({
  name,
  cells,
  styles: {},
  widths: {},
  ...more,
});
describe('top and bottom of every page', () => {
  it('go to Word and back', () => {
    for (const look of [
      { top: 'Report <1>', bottom: 'Draft', numbers: 'all' as const },
      { numbers: 'one' as const },
      { top: 'تقرير' },
      {},
    ])
      expect(readLook(writeDocx('<p>a</p>', 't', 'en', look))).toEqual(look);
  });
  it('are read from fields and tabs as Word writes them', () => {
    const w =
      'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';
    const run = (x: string) => `<w:r>${x}</w:r>`;
    const field = (f: string) =>
      run('<w:fldChar w:fldCharType="begin"/>') +
      run(`<w:instrText> ${f} \\* MERGEFORMAT </w:instrText>`) +
      run('<w:fldChar w:fldCharType="separate"/>') +
      run('<w:t>7</w:t>') +
      run('<w:fldChar w:fldCharType="end"/>');
    const doc = zipSync({
      'word/document.xml': strToU8(
        `<w:document ${w}><w:body><w:p/><w:sectPr><w:footerReference w:type="first" r:id="x"/><w:footerReference w:type="default" r:id="f"/></w:sectPr></w:body></w:document>`,
      ),
      'word/_rels/document.xml.rels': strToU8(
        '<Relationships><Relationship Id="f" Target="footer2.xml"/></Relationships>',
      ),
      'word/footer2.xml': strToU8(
        `<w:ftr ${w}><w:p>${run('<w:t>Annual report</w:t>')}${run('<w:tab/>')}${run('<w:t xml:space="preserve">Page </w:t>')}${field('PAGE')}${run('<w:t xml:space="preserve"> of </w:t>')}${field('NUMPAGES')}</w:p></w:ftr>`,
      ),
    });
    expect(readLook(doc)).toEqual({ bottom: 'Annual report', numbers: 'all' });
  });
  it('cannot break out of the style sheet', () => {
    const css = lookCss({ top: 'a"}</style><script>\\' }, false);
    expect(css).not.toMatch(/<|a"|\\\\/);
    expect(css).toContain('@top-left');
  });
});
describe('excel workbooks', () => {
  it('keep a filter', () => {
    const s = {
      name: 'S',
      cells: { A1: 'Kind', B1: 'n', A2: 'tea', B2: '1', A3: 'milk', B3: '2', A4: 'tea', B4: '3', B5: '4' },
      styles: {},
      widths: {},
      filter: { area: [0, 1, 1, 4] as [number, number, number, number], off: { 0: ['tea', ''] } },
    };
    expect(readXlsx(writeXlsx([s])).sheets[0].filter).toEqual(s.filter);
  });
  it('keep what stays in view', () => {
    for (const frozen of [
      [0, 1],
      [2, 0],
      [1, 3],
    ] as [number, number][]) {
      const s = { name: 'S', cells: { A1: 'x' }, styles: {}, widths: {}, frozen };
      expect(readXlsx(writeXlsx([s])).sheets[0].frozen).toEqual(frozen);
    }
  });
  it('keep texts, numbers, dates, formulas, looks and widths', () => {
    const a = sheet(
      'Plan',
      {
        A1: 'Rent & food',
        A2: '0612345678',
        A3: "'=not a formula",
        B1: '700.5',
        B2: '2026-12-27',
        B3: 'TRUE',
        C1: "=SUM(B1,'My costs'!A1)*2",
        C2: '=B2+1',
        C3: '=1/0',
        C4: '=CONCAT(A1,"!")',
      },
      {
        styles: { A1: { bold: true, fill: '#cfe8c9' }, B1: { format: 'currency', align: 'center' } },
        widths: { 0: 180 },
      },
    );
    const b = sheet('My costs', { A1: '10%' });
    const { sheets, kept, cut } = readXlsx(writeXlsx([a, b]));
    expect(kept).toBe(0);
    expect(cut).toBe(false);
    expect(sheets.map((s) => s.name)).toEqual(['Plan', 'My costs']);
    expect(sheets[0].cells).toEqual(a.cells);
    expect(sheets[0].styles).toEqual(a.styles);
    expect(sheets[0].widths).toEqual({ 0: 180 });
    expect(sheets[1].cells.A1).toBe('0.1');
  });
  const book = (rows: string, extra: Record<string, string> = {}) =>
    zipSync(
      Object.fromEntries(
        Object.entries({
          'xl/workbook.xml': '<workbook xmlns:r="r"><sheets><sheet name="S" r:id="a"/></sheets></workbook>',
          'xl/_rels/workbook.xml.rels':
            '<Relationships><Relationship Id="a" Target="worksheets/sheet1.xml"/></Relationships>',
          'xl/worksheets/sheet1.xml': `<worksheet><sheetData>${rows}</sheetData></worksheet>`,
          ...extra,
        }).map(([k, v]) => [k, strToU8(v)]),
      ),
    );
  it('fill in shared formulas and keep the result of unknown ones', () => {
    const { sheets, kept } = readXlsx(
      book(
        '<row r="1"><c r="A1"><v>2</v></c><c r="B1"><f t="shared" ref="B1:B2" si="0">A1*$A$1</f><v>4</v></c></row>' +
          '<row r="2"><c r="A2"><v>3</v></c><c r="B2"><f t="shared" si="0"/><v>6</v></c><c r="C2"><f>FORECAST(1,2,3)</f><v>42</v></c><c r="D2"><f>C2+1</f><v>43</v></c></row>',
      ),
    );
    expect(sheets[0].cells).toEqual({
      A1: '2',
      B1: '=A1*$A$1',
      A2: '3',
      B2: '=A2*$A$1',
      C2: '42',
      D2: '=C2+1',
    });
    expect(kept).toBe(1);
    expect(evaluator(sheets[0].cells)('D2').value).toBe(43);
  });
  it('read shared strings in parts and dates by their format', () => {
    const { sheets } = readXlsx(
      book(
        '<row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" s="1"><v>46383</v></c><c r="C1" s="2"><v>0.5</v></c></row>',
        {
          'xl/sharedStrings.xml': '<sst><si><r><t>Hel</t></r><r><t>lo</t></r><rPh><t>x</t></rPh></si></sst>',
          'xl/styles.xml':
            '<styleSheet><cellXfs><xf numFmtId="0"/><xf numFmtId="14"/><xf numFmtId="20"/></cellXfs></styleSheet>',
        },
      ),
    );
    expect(sheets[0].cells).toEqual({ A1: 'Hello', B1: '2026-12-27', C1: '12:00' });
  });
  it('tell dates from numbers', () => {
    expect(dateKind('dd/mm/yyyy')).toBe('date');
    expect(dateKind('[$-409]d mmm yy h:mm')).toBe('both');
    expect(dateKind('#,##0.00 "days"')).toBe(null);
    expect(dateKind('[Red]0.00')).toBe(null);
    expect(dateKind('General')).toBe(null);
  });
  it('give sheets a name Excel accepts', () => {
    expect(sheetName('a/b', [])).toBe('a b');
    expect(sheetName('Plan', ['plan'])).toBe('Plan 2');
    expect(sheetName('x'.repeat(40), []).length).toBe(31);
  });
  it('refuse a file that is not one', () => {
    expect(() => readXlsx(strToU8('hello'))).toThrow('damaged');
  });
});

describe('comments in Word files', () => {
  it('come back over the same words', () => {
    const html =
      '<p>One <span data-comment="a" data-note="Why &amp; how?\nReally" data-by="">two <b>three</b></span></p><p><span data-comment="a" data-note="Why &amp; how?\nReally" data-by="">five</span> <span data-comment="b" data-note="No" data-by="Sam">six</span></p>';
    const root = document.createElement('div');
    root.innerHTML = round(html);
    const list = commentsOf(root);
    expect(list.map((c) => [c.note, c.by])).toEqual([
      ['Why & how?\nReally', ''],
      ['No', 'Sam'],
    ]);
    expect(list[0].quote.replace(/ +/g, ' ')).toBe('two three five');
    const apart = round(
      '<p><span data-comment="a" data-note="x">one</span> two <span data-comment="a" data-note="x">three</span></p>',
    );
    root.innerHTML = apart;
    expect(root.textContent).toBe('one two three');
    expect(commentsOf(root)[0].quote).toBe('one');
    expect(withoutComments(html)).toBe('<p>One two <b>three</b></p><p>five six</p>');
  });
});

describe('PowerPoint files', () => {
  const png =
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
  const base = { id: 'a', x: 96, y: 80, w: 500, h: 60, angle: 0, color: '#1c2a31' };
  const slide = (items: Item[], notes = '') => ({ id: 's', w: 1280, h: 720, bg: '#f7f2e6', notes, items });
  it('come back as they went out', () => {
    const deck = {
      w: 1280,
      h: 720,
      slides: [
        slide(
          [
            { ...base, kind: 'text', text: 'Fish & <chips>', size: 40, bold: true },
            { ...base, kind: 'text', text: 'One\nTwo', size: 32, list: true, align: 'center' },
            { ...base, kind: 'text', text: 'مرحبا بكم', size: 32 },
            { ...base, kind: 'rect', round: 40, angle: -30 },
            { ...base, kind: 'rect', path: SHAPES.star5 },
            { ...base, kind: 'rect', path: 'M0 0L1000 500.5L0 1000Z' },
            { ...base, kind: 'circle', color: '#e8613c' },
            { ...base, kind: 'image', src: png },
          ],
          'Smile\nBreathe',
        ),
        slide([]),
      ],
    };
    const back = readPptx(writePptx(deck, 'Test'));
    expect([back.w, back.h, back.left, back.slides.length]).toEqual([1280, 720, 0, 2]);
    const [a, b] = back.slides;
    expect(a.notes).toBe('Smile\nBreathe');
    expect(b.notes).toBe('');
    expect(a.bg).toBe('#f7f2e6');
    expect(a.items.map((i) => i.kind)).toEqual(deck.slides[0].items.map((i) => i.kind));
    expect(a.items[0]).toMatchObject({ x: 96, y: 80, w: 500, text: 'Fish & <chips>', size: 40, bold: true });
    expect(a.items[1]).toMatchObject({ text: 'One\nTwo', list: true, align: 'center', bold: false });
    expect(a.items[2]).toMatchObject({ text: 'مرحبا بكم', align: 'right' });
    expect(a.items[3]).toMatchObject({ round: 40, angle: -30, color: '#1c2a31' });
    expect(a.items[4].path).toBe(SHAPES.star5);
    expect(a.items[5].path).toBe('M0 0L1000 500.5L0 1000Z');
    expect(a.items[7].src).toBe(png);
  });
  it('keep charts as charts, with their numbers in a workbook', () => {
    const chart = (kind: ChartData['kind'], more: Partial<ChartData> = {}): Item => ({
      ...base,
      h: 300,
      kind: 'chart',
      chart: {
        kind,
        title: 'Boats & <cars>',
        names: ['2025', '2026'],
        series: [
          { name: 'Red', values: [3, -4.5] },
          { name: 'Blue', values: [5, 6] },
        ],
        stacked: false,
        colors: ['#0d6a6e', '#e8973f'],
        ...more,
      },
    });
    const items = [
      chart('columns'),
      chart('bars', { stacked: true, title: '' }),
      chart('lines'),
      chart('pie', { series: [{ name: '', values: [1, 2] }] }),
      chart('ring', { series: [{ name: '', values: [1, 2] }] }),
    ];
    const file = writePptx({ w: 1280, h: 720, slides: [slide(items)] }, 'Test');
    const back = readPptx(file);
    expect(back.left).toBe(0);
    back.slides[0].items.forEach((i, n) => {
      expect(i).toMatchObject({ kind: 'chart', x: 96, w: 500, h: 300, color: '#1c2a31' });
      const { series, ...rest } = items[n].chart!;
      expect(i.chart).toMatchObject(rest);
      expect(i.chart!.series.map((s) => [s.name, s.values])).toEqual(series.map((s) => [s.name, s.values]));
    });
    const book = readXlsx(unzipSync(file)['ppt/embeddings/numbers1.xlsx']);
    expect(JSON.stringify(book)).toContain('"C3":"6"');
  });
  it('take what a slide does not say from its layout, its master and the theme', () => {
    const A =
      'xmlns:a="a" xmlns:p="p" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';
    const rel = (...l: string[]) =>
      strToU8(
        `<Relationships>${l.map((t, i) => `<Relationship Id="r${i + 1}" Type="x/${t.split('=')[0]}" Target="${t.split('=')[1]}"/>`).join('')}</Relationships>`,
      );
    const holder = (type: string, rest: string) =>
      `<p:sp><p:nvSpPr><p:nvPr><p:ph type="${type}"/></p:nvPr></p:nvSpPr>${rest}</p:sp>`;
    const { slides } = readPptx(
      zipSync({
        'ppt/presentation.xml': strToU8(
          `<p:presentation ${A}><p:sldIdLst><p:sldId id="256" r:id="r1"/></p:sldIdLst><p:sldSz cx="9144000" cy="6858000"/></p:presentation>`,
        ),
        'ppt/_rels/presentation.xml.rels': rel('slide=slides/slide1.xml'),
        'ppt/slides/slide1.xml': strToU8(
          `<p:sld ${A}><p:cSld><p:spTree>${holder('title', '<p:spPr/><p:txBody><a:bodyPr/><a:p><a:r><a:t>Hello</a:t></a:r></a:p></p:txBody>')}</p:spTree></p:cSld></p:sld>`,
        ),
        'ppt/slides/_rels/slide1.xml.rels': rel('slideLayout=../slideLayouts/slideLayout1.xml'),
        'ppt/slideLayouts/slideLayout1.xml': strToU8(
          `<p:sldLayout ${A}><p:cSld><p:spTree>${holder('ctrTitle', '<p:spPr><a:xfrm><a:off x="952500" y="0"/><a:ext cx="1905000" cy="952500"/></a:xfrm></p:spPr><p:txBody><a:bodyPr anchor="b"/><a:p><a:r><a:t>Click to edit</a:t></a:r></a:p></p:txBody>')}</p:spTree></p:cSld></p:sldLayout>`,
        ),
        'ppt/slideLayouts/_rels/slideLayout1.xml.rels': rel('slideMaster=../slideMasters/slideMaster1.xml'),
        'ppt/slideMasters/slideMaster1.xml': strToU8(
          `<p:sldMaster ${A}><p:cSld><p:bg><p:bgPr><a:solidFill><a:schemeClr val="bg1"/></a:solidFill></p:bgPr></p:bg><p:spTree/></p:cSld><p:clrMap bg1="dk1" tx1="lt1"/><p:txStyles><p:titleStyle><a:lvl1pPr algn="ctr"><a:defRPr sz="4400" b="1"><a:solidFill><a:schemeClr val="tx1"/></a:solidFill></a:defRPr></a:lvl1pPr></p:titleStyle></p:txStyles></p:sldMaster>`,
        ),
        'ppt/slideMasters/_rels/slideMaster1.xml.rels': rel('theme=../theme/theme1.xml'),
        'ppt/theme/theme1.xml': strToU8(
          `<a:theme ${A}><a:themeElements><a:clrScheme><a:dk1><a:srgbClr val="102030"/></a:dk1><a:lt1><a:sysClr val="window" lastClr="FFFFFF"/></a:lt1></a:clrScheme></a:themeElements></a:theme>`,
        ),
      }),
    );
    expect(slides[0].bg).toBe('#102030');
    expect(slides[0].items).toHaveLength(1);
    expect(slides[0].items[0]).toMatchObject({
      text: 'Hello',
      color: '#ffffff',
      bold: true,
      align: 'center',
      box: { anchor: 'b' },
    });
    expect(slides[0].items[0].size).toBeCloseTo(44 / 0.75);
    expect(slides[0].items[0].x).toBeCloseTo(100 + 9.6);
  });
  it('refuse a file that is not one', () => {
    expect(() => readPptx(strToU8('hello'))).toThrow('damaged');
    expect(() => readPptx(zipSync({ 'a.xml': strToU8('<a/>') }))).toThrow('not a PowerPoint');
  });
});
