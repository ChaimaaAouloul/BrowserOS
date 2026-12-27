// @vitest-environment jsdom
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { imageSize, readDocx, toHex, writeDocx } from '@/lib/docx';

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
