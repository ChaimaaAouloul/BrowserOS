import { Eye, FilePlus, FolderOpen, Pencil, Save, WrapText } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { cx, useDocument, useShortcut, type FsNode } from '@/os/sdk';
import { markdownToHtml } from '@/lib/markdown';
import { Button, Loading, Segmented, Spacer, Toolbar } from '@/ui';

export default function Editor() {
  const [text, setText] = useState('');
  const [wrap, setWrap] = useState(true);
  const [mode, setMode] = useState<'edit' | 'view'>('edit');
  const [pos, setPos] = useState([1, 1]);
  const [find, setFind] = useState<string | null>(null);
  const area = useRef<HTMLTextAreaElement>(null);
  const gutter = useRef<HTMLDivElement>(null);
  const doc = useDocument({
    ext: '.txt',
    folder: 'documents',
    untitled: 'Untitled',
    load: async (b, n: FsNode) => {
      if (b.size > 5_000_000) throw new Error('This file is too large for the text editor (limit: 5 MB).');
      setText(await b.text());
      setMode(n.name.endsWith('.md') ? 'view' : 'edit');
    },
    serialize: () => text,
  });
  useShortcut('f', () => setFind((f) => (f === null ? '' : null)));
  const md = doc.node?.name.endsWith('.md');
  const lines = useMemo(() => text.split('\n').length, [text]);
  const next = (e: React.FormEvent) => {
    e.preventDefault();
    const el = area.current;
    if (!el || !find) return;
    const l = text.toLowerCase();
    let i = l.indexOf(find.toLowerCase(), el.selectionEnd);
    if (i < 0) i = l.indexOf(find.toLowerCase());
    if (i < 0) return;
    el.focus();
    el.setSelectionRange(i, i + find.length);
    el.scrollTop = (text.slice(0, i).split('\n').length - 5) * 21;
  };
  if (doc.loading) return <Loading />;
  return (
    <div className="flex h-full flex-col">
      <Toolbar>
        <Button
          aria-label="New file"
          icon={<FilePlus size={16} />}
          onClick={() => void doc.reset().then((ok) => ok && (setText(''), setMode('edit')))}
        />
        <Button
          aria-label="Open"
          icon={<FolderOpen size={16} />}
          onClick={() => void doc.openPicker(['text/', '.json', '.xml'])}
        />
        <Button aria-label="Save" icon={<Save size={16} />} onClick={() => void doc.save()} />
        <Button onClick={() => void doc.saveAs()}>Save as</Button>
        <Spacer />
        {md && (
          <Segmented
            label="Markdown view"
            value={mode}
            onChange={setMode}
            options={[
              { value: 'edit', label: <Pencil size={14} />, title: 'Edit' },
              { value: 'view', label: <Eye size={14} />, title: 'Preview' },
            ]}
          />
        )}
        <Button
          aria-label="Wrap long lines"
          pressed={wrap}
          icon={<WrapText size={16} />}
          onClick={() => setWrap(!wrap)}
        />
      </Toolbar>
      {find !== null && (
        <form onSubmit={next} className="flex gap-2 border-b border-line p-2">
          <input
            autoFocus
            aria-label="Find"
            placeholder="Find in this file"
            className="field flex-1"
            value={find}
            onChange={(e) => setFind(e.target.value)}
            onKeyDown={(e) => e.key === 'Escape' && setFind(null)}
          />
          <Button type="submit">Next</Button>
        </form>
      )}
      {mode === 'view' && md ? (
        <div
          className="prose-os min-h-0 flex-1 overflow-y-auto px-6 py-5"
          dangerouslySetInnerHTML={{ __html: markdownToHtml(text) }}
        />
      ) : (
        <div className="flex min-h-0 flex-1 font-mono text-[13.5px] leading-[21px]">
          {!wrap && (
            <div
              ref={gutter}
              aria-hidden
              className="overflow-hidden bg-sunken py-3 pr-2 pl-3 text-right text-muted select-none"
            >
              {Array.from({ length: lines }, (_, i) => (
                <div key={i}>{i + 1}</div>
              ))}
            </div>
          )}
          <textarea
            ref={area}
            aria-label="Text"
            spellCheck={false}
            className={cx(
              'min-w-0 flex-1 resize-none bg-surface p-3 outline-none',
              !wrap && 'whitespace-pre',
            )}
            value={text}
            placeholder="Start typing"
            onScroll={(e) => gutter.current && (gutter.current.scrollTop = e.currentTarget.scrollTop)}
            onSelect={(e) => {
              const b = text.slice(0, e.currentTarget.selectionStart).split('\n');
              setPos([b.length, b[b.length - 1].length + 1]);
            }}
            onChange={(e) => (setText(e.target.value), doc.touch())}
            onKeyDown={(e) => {
              if (e.key !== 'Tab' || e.shiftKey) return;
              e.preventDefault();
              document.execCommand('insertText', false, '  ');
            }}
          />
        </div>
      )}
      <footer className="flex justify-between border-t border-line bg-sunken px-3 py-1 text-xs text-muted">
        <span>
          Line {pos[0]}, column {pos[1]}
        </span>
        <span>
          {lines} {lines === 1 ? 'line' : 'lines'}, {text.length} characters
        </span>
      </footer>
    </div>
  );
}
