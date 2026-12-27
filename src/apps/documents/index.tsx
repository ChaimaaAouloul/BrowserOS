// i18n: list
import { lang, tr } from '@/i18n';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  FilePlus,
  FolderOpen,
  Printer,
  Save,
  SquareSplitVertical,
  Table,
} from 'lucide-react';
import { useRef, useState } from 'react';
import { readDocx, writeDocx } from '@/lib/docx';
import { openMenu, saveAs, toast, toastError, uid, useDocument } from '@/os/sdk';
import { mimeOf } from '@/os/mime';
import { Button, Divider, Loading } from '@/ui';
import { htmlToText, RichText, sanitizeHtml, type RichTextApi } from '@/ui/RichText';
import type { TableEdit } from '@/ui/tables';
import { toMarkdown } from '../notes';

const page = (title: string, body: string) =>
  `<!doctype html><html><head><meta charset="utf-8"><title>${title.replace(/[<&]/g, '')}</title><style>body{font:16px/1.6 Georgia,serif;max-width:42em;margin:3em auto;padding:0 1.5em;color:#1a1a1a}img{max-width:100%}blockquote{margin-inline:0;padding-inline-start:1em;color:#555}table{border-collapse:collapse}td,th{border:1px solid #bbb;padding:.3em .6em}hr[style*=break-after]{border:0;margin:0}@page{margin:18mm}@media print{body{margin:0;padding:0;max-width:none}}</style></head><body>${sanitizeHtml(body)}</body></html>`;

export default function Documents() {
  const html = useRef('');
  const editor = useRef<RichTextApi | null>(null);
  const [key, setKey] = useState(() => uid());
  const [words, setWords] = useState(0);
  const [size, setSize] = useState(17);
  const count = () => setWords(htmlToText(html.current).split(/\s+/).filter(Boolean).length);
  const set = (h: string) => {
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
        set(sanitizeHtml(readDocx(new Uint8Array(await b.arrayBuffer()))));
        toast('Opened as a copy. The Word file stays as it is.');
        return 'copy';
      }
      const text = await b.text();
      if (n.name.endsWith('.bdoc')) {
        const d = JSON.parse(text);
        if (d.format !== 'browseros-doc') throw new Error('This document is damaged or in another format.');
        set(sanitizeHtml(String(d.html)));
      } else set(sanitizeHtml(new DOMParser().parseFromString(text, 'text/html').body.innerHTML));
    },
    serialize: () =>
      doc.node && !doc.node.name.endsWith('.bdoc')
        ? page(doc.node.name, html.current)
        : JSON.stringify({ format: 'browseros-doc', version: 1, html: sanitizeHtml(html.current) }),
  });
  const name = ((doc.node ?? doc.origin)?.name ?? tr('Untitled document')).replace(/\.\w+$/, '');
  const word = () => {
    try {
      void saveAs(
        new Blob([writeDocx(sanitizeHtml(html.current), name, lang) as BlobPart], { type: mimeOf('a.docx') }),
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
    f.srcdoc = page(name, html.current);
    f.onload = () => {
      f.contentWindow?.focus();
      f.contentWindow?.print();
      setTimeout(() => f.remove(), 60_000);
    };
    document.body.append(f);
  };
  const align = (v: string) => {
    document.execCommand('styleWithCSS', false, 'true');
    document.execCommand(v);
  };
  if (doc.loading) return <Loading what="Opening document" />;
  return (
    <div className="flex h-full flex-col">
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
                        new Blob([page(name, html.current)], { type: 'text/html' }),
                        `${name}.html`,
                      ),
                  },
                  {
                    label: 'Markdown (.md)',
                    onClick: () => void saveAs(toMarkdown(html.current), `${name}.md`),
                  },
                  {
                    label: 'Plain text (.txt)',
                    onClick: () => void saveAs(htmlToText(html.current), `${name}.txt`),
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
              aria-label="Align left"
              icon={<AlignLeft size={16} />}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => align('justifyLeft')}
            />
            <Button
              tone="ghost"
              aria-label="Centre"
              icon={<AlignCenter size={16} />}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => align('justifyCenter')}
            />
            <Button
              tone="ghost"
              aria-label="Align right"
              icon={<AlignRight size={16} />}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => align('justifyRight')}
            />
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
            <Divider />
          </>
        }
      />
      <style>{`:root{--doc:${size}px}`}</style>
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
