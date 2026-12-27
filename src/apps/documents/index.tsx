// i18n: list
import { dir, lang, tr } from '@/i18n';
import { FilePlus, FolderOpen, PanelTop, Printer, Save, SquareSplitVertical, Table } from 'lucide-react';
import { useRef, useState } from 'react';
import { cleanLook, lookCss, readDocx, readLook, writeDocx, type PageLook } from '@/lib/docx';
import { openMenu, saveAs, toast, toastError, uid, useDocument } from '@/os/sdk';
import { mimeOf } from '@/os/mime';
import { Button, Divider, Loading } from '@/ui';
import { withoutComments } from '@/ui/Comments';
import { htmlToText, writtenChecks, RichText, sanitizeHtml, type RichTextApi } from '@/ui/RichText';
import type { TableEdit } from '@/ui/tables';
import { toMarkdown } from '../notes';
import { Pages } from './Pages';

const page = (title: string, body: string, look: PageLook) =>
  `<!doctype html><html><head><meta charset="utf-8"><title>${title.replace(/[<&]/g, '')}</title>${Object.values(look).some(Boolean) ? `<meta name="browseros-pages" content="${JSON.stringify(look).replace(/&/g, '&amp;').replace(/"/g, '&quot;')}">` : ''}<style>body{font:16px/1.6 Georgia,serif;max-width:42em;margin:3em auto;padding:0 1.5em;color:#1a1a1a}img{max-width:100%}blockquote{margin-inline:0;padding-inline-start:1em;color:#555}table{border-collapse:collapse}td,th{border:1px solid #bbb;padding:.3em .6em}hr[style*=break-after]{border:0;margin:0}li[data-done]{list-style:none}li[data-done]::before{content:"☐ "}li[data-done="1"]::before{content:"☑ "}@page{margin:18mm;${lookCss(look, dir === 'rtl')}}@media print{body{margin:0;padding:0;max-width:none}}</style></head><body>${sanitizeHtml(body)}</body></html>`;

export default function Documents() {
  const html = useRef('');
  const editor = useRef<RichTextApi | null>(null);
  const [key, setKey] = useState(() => uid());
  const [words, setWords] = useState(0);
  const [size, setSize] = useState(17);
  const [look, setLook] = useState<PageLook>({});
  const [asking, setAsking] = useState(false);
  const count = () => setWords(htmlToText(html.current).split(/\s+/).filter(Boolean).length);
  const set = (h: string, l: PageLook = {}) => {
    setLook(l);
    html.current = h;
    setKey(uid());
    count();
  };
  const doc = useDocument({
    ext: '.bdoc',
    folder: 'documents',
    untitled: 'Untitled document',
    load: async (b, n) => {
      if (/\.docx$/i.test(n.name)) {
        const data = new Uint8Array(await b.arrayBuffer());
        set(sanitizeHtml(readDocx(data)), readLook(data));
        toast('Opened as a copy. The Word file stays as it is.');
        return 'copy';
      }
      const text = await b.text();
      if (n.name.endsWith('.bdoc')) {
        const d = JSON.parse(text);
        if (d.format !== 'browseros-doc') throw new Error('This document is damaged or in another format.');
        set(sanitizeHtml(String(d.html)), cleanLook(d.pages));
      } else {
        const d = new DOMParser().parseFromString(text, 'text/html');
        const kept = d.querySelector<HTMLMetaElement>('meta[name="browseros-pages"]')?.content;
        set(sanitizeHtml(d.body.innerHTML), kept ? cleanLook(JSON.parse(kept)) : {});
      }
    },
    serialize: () =>
      doc.node && !doc.node.name.endsWith('.bdoc')
        ? page(doc.node.name, html.current, look)
        : JSON.stringify({
            format: 'browseros-doc',
            version: 1,
            html: sanitizeHtml(html.current),
            pages: look,
          }),
  });
  const name = ((doc.node ?? doc.origin)?.name ?? tr('Untitled document')).replace(/\.\w+$/, '');
  const word = () => {
    try {
      void saveAs(
        new Blob([writeDocx(writtenChecks(sanitizeHtml(html.current)), name, lang, look) as BlobPart], {
          type: mimeOf('a.docx'),
        }),
        `${name}.docx`,
      );
    } catch (e) {
      toastError(e);
    }
  };
  const print = () => {
    const f = document.createElement('iframe');
    f.style.cssText = 'position:fixed;width:0;height:0;border:0';
    // No allow-scripts: the document can be printed but cannot run code.
    f.setAttribute('sandbox', 'allow-same-origin allow-modals');
    f.srcdoc = page(name, withoutComments(html.current), look);
    f.onload = () => {
      f.contentWindow?.focus();
      f.contentWindow?.print();
      setTimeout(() => f.remove(), 60_000);
    };
    document.body.append(f);
  };
  if (doc.loading) return <Loading what="Opening document" />;
  return (
    <div className="flex h-full flex-col" style={{ '--doc': `${size}px` } as React.CSSProperties}>
      <RichText
        docKey={key}
        html={html.current}
        paper
        api={editor}
        label="Document"
        className="@2xl:mx-auto @2xl:min-h-[880px] @2xl:max-w-[720px] @2xl:shadow-md bg-surface px-6 py-6 font-[Georgia,'Times_New_Roman',serif] @2xl:px-16 @2xl:py-14 text-(length:--doc)"
        onChange={(h) => {
          html.current = h;
          doc.touch();
          count();
        }}
        extra={
          <>
            <Button
              tone="ghost"
              aria-label="New document"
              icon={<FilePlus size={16} />}
              onClick={() => void doc.reset().then((ok) => ok && set(''))}
            />
            <Button
              tone="ghost"
              aria-label="Open"
              icon={<FolderOpen size={16} />}
              onClick={() => void doc.openPicker(['.bdoc', '.docx', '.html', '.htm'])}
            />
            <Button
              tone="ghost"
              aria-label="Save"
              icon={<Save size={16} />}
              onClick={() => void doc.save()}
            />
            <Button
              tone="ghost"
              onClick={(e) => {
                const r = e.currentTarget.getBoundingClientRect();
                openMenu(r.left, r.bottom + 4, [
                  { label: 'Save as', onClick: () => void doc.saveAs() },
                  { label: 'Word (.docx)', onClick: word },
                  {
                    label: 'Web page (.html)',
                    onClick: () =>
                      void saveAs(
                        new Blob([page(name, withoutComments(html.current), look)], { type: 'text/html' }),
                        `${name}.html`,
                      ),
                  },
                  {
                    label: 'Markdown (.md)',
                    onClick: () => void saveAs(toMarkdown(html.current), `${name}.md`),
                  },
                  {
                    label: 'Plain text (.txt)',
                    onClick: () => void saveAs(htmlToText(writtenChecks(html.current)), `${name}.txt`),
                  },
                  '-',
                  { label: 'Print or save as PDF', icon: <Printer size={14} />, onClick: print },
                ]);
              }}
            >
              Export
            </Button>
            <Divider />
            <Button
              tone="ghost"
              aria-label="Table"
              icon={<Table size={16} />}
              onMouseDown={(e) => e.preventDefault()}
              onClick={(e) => {
                const r = e.currentTarget.getBoundingClientRect();
                const sizes = [
                  [2, 2],
                  [3, 3],
                  [4, 3],
                  [6, 4],
                  [10, 5],
                ].map(([rows, cols]) => ({
                  label: `${cols} × ${rows}`,
                  onClick: () =>
                    editor.current?.insert(
                      `<table><tbody>${`<tr>${'<td><br></td>'.repeat(cols)}</tr>`.repeat(rows)}</tbody></table><p><br></p>`,
                    ),
                }));
                const edit = (label: string, what: TableEdit) => ({
                  label: tr(label),
                  onClick: () => editor.current?.table(what),
                });
                openMenu(
                  r.left,
                  r.bottom + 4,
                  editor.current?.inTable()
                    ? [
                        edit('Add a row', 'row'),
                        edit('Add a column', 'column'),
                        '-',
                        edit('Delete row', 'delete-row'),
                        edit('Delete column', 'delete-column'),
                        edit('Delete table', 'delete-table'),
                      ]
                    : sizes,
                );
              }}
            />
            <Button
              tone="ghost"
              aria-label="Page break"
              icon={<SquareSplitVertical size={16} />}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => editor.current?.insert('<hr style="break-after:page"><p><br></p>')}
            />
            <Button
              tone="ghost"
              aria-label="Header and page numbers"
              pressed={!!(look.top || look.bottom || look.numbers)}
              icon={<PanelTop size={16} />}
              onClick={() => setAsking(true)}
            />
            <Divider />
          </>
        }
      />
      {asking && (
        <Pages
          look={look}
          onClose={() => setAsking(false)}
          onDone={(l) => {
            setLook(l);
            doc.touch();
            setAsking(false);
          }}
        />
      )}
      <footer className="flex items-center justify-between border-t border-line bg-sunken px-3 py-1 text-[0.8125rem] text-muted">
        <span>
          {words} words · about {Math.max(1, Math.round(words / 220))} min to read
        </span>
        <label className="flex items-center gap-2">
          Text size
          <input
            type="range"
            min={13}
            max={26}
            value={size}
            onChange={(e) => setSize(+e.target.value)}
            className="w-24 accent-accent"
          />
        </label>
      </footer>
    </div>
  );
}
