// @vitest-environment jsdom
import { expect, it } from 'vitest';
import { toMarkdown } from '@/apps/notes';
import { markdownToHtml } from '@/lib/markdown';
import { writtenChecks } from '@/ui/RichText';

const LIST = '<ul><li data-done="1">Milk</li><li data-done="0">Bread</li><li>Plain</li></ul>';
it('lists to tick go to Markdown and back', () => {
  expect(toMarkdown(LIST)).toBe('- [x] Milk\n- [ ] Bread\n- Plain\n');
  expect(markdownToHtml(toMarkdown(LIST))).toBe(LIST);
});
it('files without check boxes get the box as a character', () => {
  expect(writtenChecks(LIST)).toBe('<ul><li>☑ Milk</li><li>☐ Bread</li><li>Plain</li></ul>');
  expect(writtenChecks('<p>a</p>')).toBe('<p>a</p>');
});
