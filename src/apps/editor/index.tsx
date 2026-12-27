import { Eye, FilePlus, FolderOpen, Pencil, Save, Search, WrapText } from 'lucide-react';
import { memo, useDeferredValue, useMemo, useRef, useState } from 'react';
import { cx, toast, useDocument, useShortcut, type FsNode } from '@/os/sdk';
import { markdownToHtml } from '@/lib/markdown';
import { placesOf, replaceAll } from '@/lib/find';
import { FindBar } from '@/ui/FindBar';
import { colourBlocks, indent, langOf, nextLine } from './colours';
import { Button, Loading, Segmented, Spacer, Toolbar } from '@/ui';

// Every character of the file is escaped in colours.ts.
const Block = memo(({ html }: { html: string }) => <div dangerouslySetInnerHTML={{ __html: html }} />);
export default function Editor() {
  const [text, setText] = useState('');
  const [wrap, setWrap] = useState(true);
  const [mode, setMode] = useState<'edit' | 'view'>('edit');
  const [pos, setPos] = useState([1, 1]);
  const [find, setFind] = useState<string | null>(null);
  const [hit, setHit] = useState(-1);
  const area = useRef<HTMLTextAreaElement>(null);
  const gutter = useRef<HTMLDivElement>(null);
  const paint = useRef<HTMLPreElement>(null);
  const doc = useDocument({
    ext: '.txt',
    folder: 'documents',
    untitled: 'Untitled',
    load: async (b, n: FsNode) => {
      if (b.size > 5_000_000) throw new Error('This file is too large for the text editor (limit: 5 MB).');
      setText(await b.text());
      setMode(n.name.endsWith('.md') ? 'view' : 'edit');
      const lang = langOf(n.name);
      setWrap(!lang || lang === 'md');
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
  const page = /\.html?$/i.test(doc.node?.name ?? '');
  const lang = langOf(doc.node?.name);
  // The colours may come a moment after the letters, never the other way round.
  const later = useDeferredValue(text);
  const colours = useMemo(
    () => (lang && later.length < 300_000 ? colourBlocks(later, lang) : null),
    [later, lang],
  );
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
        {(md || page) && (
          <Segmented
            label="View"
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
      {mode === 'view' && page ? (
        <>
          <iframe
            title="Preview"
            sandbox=""
            srcDoc={text}
            className="min-h-0 w-full flex-1 border-0 bg-white"
          />
          <p className="border-t border-line bg-sunken px-3 py-1.5 text-xs text-muted">
            For your safety, scripts and files from other sites do not run in this preview.
          </p>
        </>
      ) : mode === 'view' && md ? (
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
          <div className="relative min-w-0 flex-1">
            {colours !== null && (
              <pre
                ref={paint}
                aria-hidden
                className={cx(
                  'code-colours pointer-events-none absolute inset-0 overflow-hidden p-3 [overflow-wrap:break-word] [scrollbar-gutter:stable]',
                  wrap ? 'whitespace-pre-wrap' : 'whitespace-pre',
                )}
              >
                {colours.map((html, i) => (
                  <Block key={i} html={html} />
                ))}
              </pre>
            )}
            <textarea
              ref={area}
              aria-label="Text"
              spellCheck={false}
              className={cx(
                'relative size-full resize-none p-3 outline-none [overflow-wrap:break-word] [scrollbar-gutter:stable]',
                colours === null ? 'bg-surface' : 'bg-transparent text-transparent caret-fg',
                !wrap && 'whitespace-pre',
              )}
              value={text}
              placeholder="Start typing"
              onScroll={(e) => {
                const { scrollTop, scrollLeft } = e.currentTarget;
                if (gutter.current) gutter.current.scrollTop = scrollTop;
                paint.current?.scrollTo(scrollLeft, scrollTop);
              }}
              onSelect={(e) => {
                const b = text.slice(0, e.currentTarget.selectionStart).split('\n');
                setPos([b.length, b[b.length - 1].length + 1]);
              }}
              onChange={(e) => (setText(e.target.value), doc.touch())}
              onKeyDown={(e) => {
                const el = e.currentTarget;
                const { selectionStart: a, selectionEnd: b } = el;
                if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                  const add = nextLine(text.slice(0, a), lang);
                  if (add === '\n') return;
                  e.preventDefault();
                  document.execCommand('insertText', false, add);
                }
                if (e.key !== 'Tab') return;
                e.preventDefault();
                const many = text.slice(a, b).includes('\n');
                if (!many && !e.shiftKey) return void document.execCommand('insertText', false, '  ');
                const from = text.lastIndexOf('\n', a - 1) + 1;
                const end = text.indexOf('\n', many && text[b - 1] === '\n' ? b - 1 : b);
                const to = end < 0 ? text.length : end;
                const next = indent(text.slice(from, to), e.shiftKey);
                if (next === text.slice(from, to)) return;
                el.setSelectionRange(from, to);
                document.execCommand('insertText', false, next);
                if (many) el.setSelectionRange(from, from + next.length);
              }}
            />
          </div>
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
