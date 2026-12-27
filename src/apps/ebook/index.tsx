import { dir } from '@/i18n';
import { ALargeSmall, Bookmark, ChevronLeft, ChevronRight, List, Upload } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { clamp, cx, fs, toast, toastError, useAppData, useFilesOf, useKeys, useWindow } from '@/os/sdk';
import { readEpub, readText, type Book } from '@/lib/epub';
import { renderMarkdown } from '@/lib/markdown';
import { Button, Empty, Loading, Segmented, Slider } from '@/ui';
import { SAMPLE } from './sample';

const PAPER = {
  Paper: ['#fbf6ea', '#2a2520'],
  White: ['#ffffff', '#1b1f21'],
  Sepia: ['#ecdcbc', '#3d2f1e'],
  Night: ['#16191b', '#c9c5bb'],
} as const;
type Paper = keyof typeof PAPER;
interface Place {
  ch: number;
  /** Share of the chapter already read, so it survives another text size. */
  at: number;
  total: number;
}
const SPINES = ['#1f5a5e', '#8d3f33', '#5a5a86', '#7a6a2f', '#3f6a48', '#7c4a63'];
async function open(id: string): Promise<Book> {
  if (id === 'sample') return SAMPLE;
  const n = fs.getNode(id);
  if (!n) throw new Error('This book was deleted.');
  if (/\.epub$/i.test(n.name)) return readEpub(new Uint8Array(await (await fs.readBlob(id)).arrayBuffer()));
  const text = await fs.readText(id);
  if (/\.(md|markdown)$/i.test(n.name))
    return {
      title: n.name.replace(/\.\w+$/, ''),
      author: '',
      chapters: [{ title: 'Start', html: renderMarkdown(text), path: '0' }],
      urls: [],
    };
  return readText(n.name, text);
}
function Reader({ id, onClose }: { id: string; onClose: () => void }) {
  const win = useWindow();
  const [book, setBook] = useState<Book | null>(null);
  const [places, setPlaces] = useAppData<Record<string, Place>>('ebook.places', {});
  const [marks, setMarks] = useAppData<Record<string, Place[]>>('ebook.marks', {});
  const [look, setLook] = useAppData('ebook.look', { size: 19, paper: 'Paper' as Paper, serif: true });
  const [ch, setCh] = useState(places[id]?.ch ?? 0);
  const [page, setPage] = useState(0);
  const [pages, setPages] = useState(1);
  const [panel, setPanel] = useState<'toc' | 'look' | null>(null);
  const [box, setBox] = useState({ w: 0, h: 0 });
  const frame = useRef<HTMLDivElement>(null);
  const flow = useRef<HTMLDivElement>(null);
  /** Where to land once the chapter is laid out. */
  const want = useRef(places[id]?.at ?? 0);
  const title = win.setTitle;
  useEffect(() => {
    let b: Book | null = null;
    let on = true;
    open(id).then(
      (x) => {
        b = x;
        if (!on) return x.urls.forEach((u) => URL.revokeObjectURL(u));
        setCh((c) => clamp(c, 0, x.chapters.length - 1));
        setBook(x);
        title(x.title);
      },
      (e) => {
        toastError(e);
        onClose();
      },
    );
    return () => {
      on = false;
      b?.urls.forEach((u) => URL.revokeObjectURL(u));
      title('E-book Reader');
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- one load per book
  }, [id]);
  useLayoutEffect(() => {
    if (!frame.current) return;
    const ro = new ResizeObserver(([e]) =>
      setBox({ w: Math.floor(e.contentRect.width), h: Math.floor(e.contentRect.height) }),
    );
    ro.observe(frame.current);
    return () => ro.disconnect();
  }, [book]);
  const cols = box.w > 860 ? 2 : 1;
  const gap = 56;
  useLayoutEffect(() => {
    if (!flow.current || !box.w) return;
    const n = Math.max(1, Math.round((flow.current.scrollWidth + gap) / (box.w + gap)));
    setPages(n);
    setPage(Math.min(n - 1, Math.floor(want.current * n + 0.0001)));
  }, [book, ch, box, look, cols]);
  // Pictures change the length of a chapter when they arrive.
  const relayout = () => setBox((b) => ({ ...b }));
  const go = (c: number, p: number, n = pages) => {
    want.current = p / n;
    setPlaces({ ...places, [id]: { ch: c, at: p / n, total: book!.chapters.length } });
    setPage(p);
    setCh(c);
  };
  const turn = (d: number) => {
    if (!book) return;
    if (page + d >= 0 && page + d < pages) go(ch, page + d);
    else if (d > 0 && ch < book.chapters.length - 1) go(ch + 1, 0);
    else if (d < 0 && ch > 0) {
      go(ch - 1, 0);
      want.current = 0.9999;
    }
  };
  useKeys((e) => {
    if ((e.target as HTMLElement).tagName === 'INPUT') return;
    if (e.key === 'ArrowRight' || e.key === 'PageDown') turn(1);
    if (e.key === 'ArrowLeft' || e.key === 'PageUp') turn(-1);
    if (e.key === 'Escape') setPanel(null);
  });
  const touch = useRef<number | null>(null);
  if (!book) return <Loading what="Opening the book" />;
  const [bg, ink] = PAPER[look.paper];
  const here: Place = { ch, at: page / pages, total: book.chapters.length };
  const mine = marks[id] ?? [];
  const same = (m: Place) => m.ch === ch && Math.floor(m.at * pages + 0.0001) === page;
  const done = Math.round(((ch + (page + 1) / pages) / book.chapters.length) * 100);
  return (
    <div className="flex h-full flex-col" style={{ background: bg, color: ink }}>
      <div className="flex flex-none items-center gap-1 px-2 py-1.5 [&_button]:text-inherit [&_button:hover]:bg-black/10">
        <Button tone="ghost" icon={<ChevronLeft size={17} />} onClick={onClose}>
          Library
        </Button>
        <p className="min-w-0 flex-1 truncate text-center text-sm">{book.chapters[ch].title}</p>
        <Button
          tone="ghost"
          icon={<List size={17} />}
          aria-label="Contents"
          aria-expanded={panel === 'toc'}
          onClick={() => setPanel(panel === 'toc' ? null : 'toc')}
        />
        <Button
          tone="ghost"
          icon={<Bookmark size={17} className={mine.some(same) ? 'fill-current' : ''} />}
          aria-label="Bookmark this page"
          aria-pressed={mine.some(same)}
          onClick={() =>
            setMarks({ ...marks, [id]: mine.some(same) ? mine.filter((m) => !same(m)) : [...mine, here] })
          }
        />
        <Button
          tone="ghost"
          icon={<ALargeSmall size={19} />}
          aria-label="Text and paper"
          aria-expanded={panel === 'look'}
          onClick={() => setPanel(panel === 'look' ? null : 'look')}
        />
      </div>
      <div dir="ltr" className="relative min-h-0 flex-1">
        <div
          ref={frame}
          className="absolute inset-x-6 inset-y-3 overflow-hidden @2xl:inset-x-16"
          onPointerDown={(e) => (touch.current = e.pointerType === 'mouse' ? null : e.clientX)}
          onPointerUp={(e) => {
            const d = touch.current === null ? 0 : e.clientX - touch.current;
            touch.current = null;
            if (Math.abs(d) > 45) turn(d < 0 ? 1 : -1);
          }}
        >
          <div
            ref={flow}
            className="book-text h-full"
            tabIndex={0}
            role="document"
            aria-label={`${book.chapters[ch].title}, page ${page + 1} of ${pages}`}
            style={{
              columnWidth: cols === 2 ? (box.w - gap) / 2 : box.w,
              columnGap: gap,
              fontSize: look.size,
              fontFamily: look.serif ? 'Georgia, "Iowan Old Style", "Noto Serif", serif' : 'inherit',
              transform: `translateX(${-page * (box.w + gap)}px)`,
            }}
            onLoadCapture={relayout}
            onClick={(e) => {
              const to = (e.target as HTMLElement).closest('[data-href]')?.getAttribute('data-href');
              const c = book.chapters.findIndex((x) => x.path === to);
              if (c >= 0) go(c, 0);
            }}
            // Sanitized in lib/epub.ts and lib/markdown.ts.
            dangerouslySetInnerHTML={{ __html: book.chapters[ch].html }}
          />
        </div>
        <button
          aria-label="Previous page"
          className="absolute inset-y-0 left-0 grid w-6 place-items-center opacity-50 hover:opacity-100 @2xl:w-14"
          onClick={() => turn(-1)}
        >
          <ChevronLeft size={22} />
        </button>
        <button
          aria-label="Next page"
          className="absolute inset-y-0 right-0 grid w-6 place-items-center opacity-50 hover:opacity-100 @2xl:w-14"
          onClick={() => turn(1)}
        >
          <ChevronRight size={22} />
        </button>
        {panel && (
          <div
            dir={dir}
            className="anim-pop absolute top-1 right-2 z-10 flex max-h-[90%] w-72 flex-col overflow-y-auto rounded-ui border border-line bg-surface p-3 text-fg shadow-pop"
          >
            {panel === 'toc' ? (
              <>
                {mine.length > 0 && (
                  <>
                    <h2 className="mb-1 px-2 font-semibold">Bookmarks</h2>
                    {mine.map((m, i) => (
                      <button
                        key={i}
                        className="rounded-ui px-2 py-1.5 text-start text-sm hover:bg-tint"
                        onClick={() => (go(m.ch, m.at, 1), setPanel(null))}
                      >
                        {book.chapters[m.ch]?.title}, {Math.round(m.at * 100)}%
                      </button>
                    ))}
                  </>
                )}
                <h2 className="mt-2 mb-1 px-2 font-semibold">Contents</h2>
                {book.chapters.map((c, i) => (
                  <button
                    key={c.path}
                    aria-current={i === ch}
                    className={cx(
                      'rounded-ui px-2 py-1.5 text-start text-sm hover:bg-tint',
                      i === ch && 'bg-tint font-semibold',
                    )}
                    onClick={() => (go(i, 0), setPanel(null))}
                  >
                    {c.title}
                  </button>
                ))}
              </>
            ) : (
              <div className="grid gap-4">
                <Slider
                  label="Text size"
                  min={14}
                  max={34}
                  value={look.size}
                  onChange={(size) => setLook({ ...look, size })}
                />
                <Segmented
                  label="Font"
                  value={look.serif ? 'serif' : 'sans'}
                  onChange={(v) => setLook({ ...look, serif: v === 'serif' })}
                  options={[
                    { value: 'serif', label: 'Book' },
                    { value: 'sans', label: 'Plain' },
                  ]}
                />
                <div className="grid grid-cols-4 gap-2" role="radiogroup" aria-label="Paper">
                  {(Object.keys(PAPER) as Paper[]).map((p) => (
                    <button
                      key={p}
                      role="radio"
                      aria-checked={look.paper === p}
                      className={cx(
                        'rounded-ui border border-line py-3 text-xs',
                        look.paper === p && 'outline-2 outline-offset-2 outline-accent',
                      )}
                      style={{ background: PAPER[p][0], color: PAPER[p][1] }}
                      onClick={() => setLook({ ...look, paper: p })}
                    >
                      {p}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
      <p className="flex-none pb-2 text-center text-sm tabular-nums">
        Page {page + 1} of {pages}, {done}% of the book
      </p>
    </div>
  );
}
export default function Ebook() {
  const win = useWindow();
  const files = useFilesOf(['.epub', '.txt', '.md']);
  const [places] = useAppData<Record<string, Place>>('ebook.places', {});
  const [id, setId] = useState<string | null>(win.params.fileId ?? null);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (win.params.fileId) setId(win.params.fileId);
  }, [win.params.fileId]);
  if (id) return <Reader key={id} id={id} onClose={() => setId(null)} />;
  const books = [{ id: 'sample', name: SAMPLE.title }, ...files];
  return (
    <div className="flex h-full flex-col">
      <input
        ref={input}
        type="file"
        accept=".epub,.txt,.md"
        multiple
        hidden
        onChange={(e) => {
          void fs
            .importFiles([...(e.target.files ?? [])], 'documents')
            .then(
              (n) => n.length && toast(n.length === 1 ? 'Book added' : `${n.length} books added`),
              toastError,
            );
          e.target.value = '';
        }}
      />
      <div className="flex flex-none items-center justify-between p-4 pb-2">
        <h2 className="text-2xl font-bold">Your books</h2>
        <Button tone="primary" icon={<Upload size={16} />} onClick={() => input.current!.click()}>
          Add a book
        </Button>
      </div>
      <ul className="grid min-h-0 flex-1 auto-rows-min grid-cols-[repeat(auto-fill,minmax(8.5rem,1fr))] gap-4 overflow-y-auto p-4">
        {books.map((b, i) => {
          const p = places[b.id];
          const share = p ? Math.round(((p.ch + p.at) / p.total) * 100) : 0;
          return (
            <li key={b.id}>
              <button
                onClick={() => setId(b.id)}
                className="grid w-full gap-1.5 text-start transition-[translate] hover:-translate-y-0.5"
              >
                <span
                  className="flex aspect-3/4 flex-col justify-between rounded-[4px] border-s-8 border-black/25 p-3 text-white"
                  style={{ background: SPINES[i % SPINES.length] }}
                >
                  <span className="line-clamp-5 leading-tight font-bold wrap-anywhere">
                    {b.name.replace(/\.\w+$/, '')}
                  </span>
                  <span className="text-xs">
                    {b.id === 'sample' ? SAMPLE.author : b.name.split('.').pop()!.toUpperCase()}
                  </span>
                </span>
                <span className="text-sm text-muted">{share ? `${share}% read` : 'Not started'}</span>
              </button>
            </li>
          );
        })}
      </ul>
      {files.length === 0 && (
        <div className="flex-none pb-4">
          <Empty title="Bring your own">
            EPUB books without copy protection, text and Markdown files all work.
          </Empty>
        </div>
      )}
    </div>
  );
}
