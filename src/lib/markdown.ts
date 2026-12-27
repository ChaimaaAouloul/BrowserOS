import { sanitizeHtml } from '@/ui/RichText';

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const inline = (s: string) =>
  esc(s)
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[^*\w])\*([^*\s][^*]*)\*/g, '$1<em>$2</em>')
    .replace(/~~([^~]+)~~/g, '<s>$1</s>')
    .replace(/\[([^\]]+)\]\((https?:[^)\s]+|mailto:[^)\s]+)\)/g, '<a href="$2">$1</a>');

/** The common subset of Markdown: headings, lists, quotes, code, links and emphasis. */
export function markdownToHtml(src: string): string {
  return sanitizeHtml(renderMarkdown(src));
}
export function renderMarkdown(src: string): string {
  const out: string[] = [];
  const lines = src.replace(/\r/g, '').split('\n');
  for (let i = 0; i < lines.length;) {
    const l = lines[i];
    const take = (re: RegExp) => {
      const got: string[] = [];
      while (i < lines.length && re.test(lines[i])) got.push(lines[i++].replace(re, ''));
      return got;
    };
    const h = /^(#{1,6})\s+(.*)/.exec(l);
    if (l.startsWith('```')) {
      const code: string[] = [];
      i++;
      while (i < lines.length && !lines[i].startsWith('```')) code.push(lines[i++]);
      i++;
      out.push(`<pre><code>${esc(code.join('\n'))}</code></pre>`);
    } else if (h) {
      const n = Math.min(3, h[1].length);
      out.push(`<h${n}>${inline(h[2])}</h${n}>`);
      i++;
    } else if (/^\s*[-*+]\s+/.test(l))
      out.push(
        `<ul>${take(/^\s*[-*+]\s+/)
          .map((x) => {
            const box = /^\[([ xX])\]\s+/.exec(x);
            return box
              ? `<li data-done="${box[1] === ' ' ? 0 : 1}">${inline(x.slice(box[0].length))}</li>`
              : `<li>${inline(x)}</li>`;
          })
          .join('')}</ul>`,
      );
    else if (/^\s*\d+[.)]\s+/.test(l))
      out.push(
        `<ol>${take(/^\s*\d+[.)]\s+/)
          .map((x) => `<li>${inline(x)}</li>`)
          .join('')}</ol>`,
      );
    else if (/^>\s?/.test(l)) out.push(`<blockquote>${take(/^>\s?/).map(inline).join('<br>')}</blockquote>`);
    else if (/^(-{3,}|\*{3,})\s*$/.test(l)) {
      out.push('<hr>');
      i++;
    } else if (!l.trim()) i++;
    else {
      const p: string[] = [];
      while (
        i < lines.length &&
        lines[i].trim() &&
        !/^(#{1,6}\s|```|>\s?|\s*[-*+]\s+|\s*\d+[.)]\s+)/.test(lines[i])
      )
        p.push(lines[i++]);
      if (!p.length) p.push(lines[i++]);
      out.push(`<p>${p.map(inline).join('<br>')}</p>`);
    }
  }
  return out.join('\n');
}
