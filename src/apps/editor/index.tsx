import { Eye, FilePlus, FolderOpen, Pencil, Save, Search, WrapText } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { cx, toast, useDocument, useShortcut, type FsNode } from '@/os/sdk';
import { markdownToHtml } from '@/lib/markdown';
import { placesOf, replaceAll } from '@/lib/find';
import { FindBar } from '@/ui/FindBar';
import { Button, Loading, Segmented, Spacer, Toolbar } from '@/ui';

export default function Editor() {
  const [text, setText] = useState('');
  const [wrap, setWrap] = useState(true);
  const [mode, setMode] = useState<'edit' | 'view'>('edit');
  const [pos, setPos] = useState([1, 1]);
  const [find, setFind] = useState<string | null>(null);
  const [hit, setHit] = useState(-1);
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
  const toggleFind = () => {
    setMode('edit');
    setHit(-1);
    setFind((f) => (f === null ? '' : null));
  };
  useShortcut('f', toggleFind);
  const md = doc.node?.name.endsWith('.md');
  const lines = useMemo(() => text.split('\n').length, [text]);
  const places = useMemo(() => placesOf(text, find ?? ''), [text, find]);
  const show = (list: number[], n: number, t = text) => {
    setHit(n);
    const el = area.current;
    if (!el || n < 0) return;
    el.setSelectionRange(list[n], list[n] + find!.length);
    el.scrollTop = (t.slice(0, list[n]).split('\n').length - 5) * 21;
  };
  const step = (d: 1 | -1) =>
    places.length &&
    show(places, hit < 0 && d < 0 ? places.length - 1 : (hit + d + places.length) % places.length);
  const put = (t: string) => {
    // Through the browser's own editing, so that undo works.
    const el = area.current!;
    el.focus();
    if (!document.execCommand('insertText', false, t)) el.setRangeText(t);
    setText(el.value);
    doc.touch();
    return el.value;
  };
  const replace = (by: string) => {
    if (!places.length) return;
    if (hit < 0) return show(places, 0);
    const from = document.activeElement as HTMLElement | null;
    const n = Math.min(hit, places.length - 1);
    area.current!.setSelectionRange(places[n], places[n] + find!.length);
    const now = put(by);
    const rest = placesOf(now, find!);
    show(rest, rest.length ? n % rest.length : -1, now);
    from?.focus();
  };
  const all = (by: string) => {
    const n = places.length;
    area.current!.select();
    put(replaceAll(text, find!, by));
    setHit(-1);
    toast(`${n} replaced`);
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
        <Button
          tone="ghost"
          aria-label="Find and replace"
          pressed={find !== null}
          icon={<Search size={16} />}
          onClick={toggleFind}
        />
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
        <FindBar
          query={find}
          count={places.length}
          at={hit}
          onQuery={(q) => (setFind(q), setHit(-1))}
          onStep={step}
          onReplace={replace}
          onReplaceAll={all}
          onClose={() => (setFind(null), area.current?.focus())}
        />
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
              className="overflow-hidden bg-sunken py-3 pe-2 ps-3 text-end text-muted select-none"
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
