// i18n: list
import { tr } from '@/i18n';
import {
  ArrowDown,
  ArrowUp,
  Eraser,
  FileImage,
  FilePlus2,
  FolderOpen,
  Highlighter,
  Minus,
  MousePointer2,
  PanelLeft,
  PenLine,
  Plus,
  RotateCw,
  Save,
  Search,
  Signature,
  Trash2,
  Type,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import {
  askText,
  clamp,
  cx,
  fs,
  pickFiles,
  saveAs,
  toast,
  toastError,
  uid,
  useDocument,
  useLive,
  useShortcut,
} from '@/os/sdk';
import { Button, Divider, Empty, Loading, Sheet, Spacer, Toolbar } from '@/ui';
import { buildPdf, openPdf, pageText, picturesToPdf, viewportOf, type Leaf, type Mark } from './engine';

type Tool = 'read' | 'text' | 'ink' | 'highlight' | 'sign' | 'erase';
const COLORS = ['#1c2a31', '#c5382b', '#2560a8', '#2f7d4f'];
const askPassword = () =>
  askText({ title: 'This PDF is locked', body: 'Enter its password to open it.', ok: 'Open' });

export default function Pdf() {
  const [leaves, setLeaves] = useState<Leaf[]>([]);
  const [zoom, setZoom] = useState(1);
  const [tool, setTool] = useState<Tool>('read');
  const [color, setColor] = useState(COLORS[0]);
  const [side, setSide] = useState(true);
  const [current, setCurrent] = useState(0);
  const [busy, setBusy] = useState(false);
  const [find, setFind] = useState<string | null>(null);
  const [hitsOn, setHits] = useState<number[] | null>(null);
  const [signature, setSignature] = useState<{ url: string; ratio: number } | null>(null);
  const [signing, setSigning] = useState(false);
  const scroller = useRef<HTMLDivElement>(null);
  const doc = useDocument({
    ext: '.pdf',
    folder: 'documents',
    untitled: 'PDF',
    load: async (b) => {
      setLeaves(await openPdf(new Uint8Array(await b.arrayBuffer()), askPassword));
      setCurrent(0);
      setHits(null);
    },
    serialize: () => {
      if (!leaves.length) throw new Error('There are no pages to save yet.');
      return buildPdf(leaves);
    },
  });
  const change = (f: (l: Leaf[]) => Leaf[]) => (setLeaves(f), doc.touch());
  const mark = (id: string, f: (m: Mark[]) => Mark[]) =>
    change((l) => l.map((x) => (x.id === id ? { ...x, marks: f(x.marks) } : x)));
  const cur = leaves[current];
  const add = async () => {
    const ids = await pickFiles({
      accept: ['.pdf', 'image/'],
      multiple: true,
      title: 'Add pages from PDF files or pictures',
    });
    if (!ids.length) return;
    setBusy(true);
    try {
      const extra: Leaf[] = [];
      for (const id of ids) {
        const n = fs.getNode(id)!;
        const blob = await fs.readBlob(id);
        const bytes = n.mime.startsWith('image/')
          ? await picturesToPdf([blob])
          : new Uint8Array(await blob.arrayBuffer());
        extra.push(...(await openPdf(bytes, askPassword)));
      }
      change((l) => [...l, ...extra]);
      toast(`${extra.length} ${extra.length === 1 ? 'page' : 'pages'} added`);
    } catch (e) {
      toastError(e);
    } finally {
      setBusy(false);
    }
  };
  const go = (i: number) => {
    const n = clamp(i, 0, leaves.length - 1);
    scroller.current?.querySelector(`[data-page="${n}"]`)?.scrollIntoView({ block: 'start' });
    setCurrent(n);
  };
  const shift = (d: number) => {
    const to = current + d;
    change((l) => {
      const n = [...l];
      [n[current], n[to]] = [n[to], n[current]];
      return n;
    });
    setCurrent(to);
    setTimeout(() => go(to));
  };
  const search = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = find!.trim().toLowerCase();
    if (!q) return;
    const found: number[] = [];
    for (const [i, l] of leaves.entries())
      if ((await pageText(l.page)).toLowerCase().includes(q)) found.push(i);
    setHits(found);
    if (found.length) go(found.find((i) => i > current) ?? found[0]);
  };
  const exportText = async () => {
    const all = await Promise.all(leaves.map((l) => pageText(l.page)));
    if (!all.join('').trim()) return toast('No text found. This PDF may be a scan.');
    await saveAs(all.join('\n\n'), 'Text from PDF.txt');
  };
  const exportPicture = async () => {
    const vp = viewportOf(cur, 2);
    const c = document.createElement('canvas');
    c.width = vp.width;
    c.height = vp.height;
    await cur.page.render({ canvas: c, viewport: vp }).promise;
    const b = await new Promise<Blob | null>((r) => c.toBlob(r, 'image/png'));
    if (b) await saveAs(b, `Page ${current + 1}.png`, 'pictures');
  };
  useShortcut('f', () => leaves.length && setFind(find ?? ''));
  useEffect(() => {
    // Which page is mostly on screen?
    const box = scroller.current;
    if (!box) return;
    const f = () => {
      const mid = box.getBoundingClientRect().top + box.clientHeight / 3;
      const all = [...box.querySelectorAll<HTMLElement>('[data-page]')];
      const i = all.findIndex((p) => p.getBoundingClientRect().bottom > mid);
      if (i >= 0) setCurrent(i);
    };
    box.addEventListener('scroll', f, { passive: true });
    return () => box.removeEventListener('scroll', f);
  }, [leaves.length]);

  if (doc.loading) return <Loading what="Opening the PDF" />;
  if (!leaves.length)
    return (
      <Empty title="Read, annotate, merge and reorder PDF files">
        Everything happens on this device.
        <span className="flex flex-wrap justify-center gap-2">
          <Button
            tone="primary"
            icon={<FolderOpen size={16} />}
            onClick={() => void doc.openPicker(['.pdf'])}
          >
            Open a PDF
          </Button>
          <Button icon={<FileImage size={16} />} disabled={busy} onClick={() => void add()}>
            Combine files or pictures
          </Button>
        </span>
      </Empty>
    );
  const tools: [Tool, string, typeof Type][] = [
    ['read', 'Read', MousePointer2],
    ['text', 'Add text', Type],
    ['ink', 'Draw', PenLine],
    ['highlight', 'Highlight', Highlighter],
    ['sign', 'Sign', Signature],
    ['erase', 'Remove a mark', Eraser],
  ];
  return (
    <div className="flex h-full flex-col">
      <Toolbar>
        <Button
          tone="ghost"
          aria-label="Page list"
          pressed={side}
          icon={<PanelLeft size={16} />}
          onClick={() => setSide(!side)}
        />
        <Button
          tone="ghost"
          aria-label="Open"
          icon={<FolderOpen size={16} />}
          onClick={() => void doc.openPicker(['.pdf'])}
        />
        <Button tone="ghost" aria-label="Save" icon={<Save size={16} />} onClick={() => void doc.save()} />
        <Button
          tone="ghost"
          aria-label="Add pages"
          disabled={busy}
          icon={<FilePlus2 size={16} />}
          onClick={() => void add()}
        />
        <Divider />
        {tools.map(([t, name, Icon]) => (
          <Button
            key={t}
            tone="ghost"
            aria-label={tr(name)}
            pressed={tool === t}
            icon={<Icon size={16} />}
            onClick={() => (setTool(t), t === 'sign' && !signature && setSigning(true))}
          />
        ))}
        {(tool === 'text' || tool === 'ink') &&
          COLORS.map((c, i) => (
            <button
              key={c}
              type="button"
              aria-label={['Black', 'Red', 'Blue', 'Green'][i]}
              aria-pressed={c === color}
              className="size-5 shrink-0 rounded-full aria-pressed:outline-2 aria-pressed:outline-offset-2 aria-pressed:outline-accent pointer-coarse:size-8"
              style={{ background: c }}
              onClick={() => setColor(c)}
            />
          ))}
        {tool === 'sign' && signature && <Button onClick={() => setSigning(true)}>New signature</Button>}
        <Spacer />
        <Button
          tone="ghost"
          aria-label="Find"
          icon={<Search size={16} />}
          onClick={() => setFind(find === null ? '' : null)}
        />
        <Button
          tone="ghost"
          aria-label="Zoom out"
          icon={<Minus size={16} />}
          onClick={() => setZoom((z) => clamp(z / 1.2, 0.3, 4))}
        />
        <span className="w-10 text-center text-xs tabular-nums">{Math.round(zoom * 100)}%</span>
        <Button
          tone="ghost"
          aria-label="Zoom in"
          icon={<Plus size={16} />}
          onClick={() => setZoom((z) => clamp(z * 1.2, 0.3, 4))}
        />
      </Toolbar>
      {find !== null && (
        <form
          onSubmit={(e) => void search(e)}
          className="flex items-center gap-2 border-b border-line px-2 py-1.5"
        >
          <input
            autoFocus
            aria-label="Find in this PDF"
            placeholder="Find in this PDF"
            className="field min-w-0 flex-1"
            value={find}
            onChange={(e) => (setFind(e.target.value), setHits(null))}
            onKeyDown={(e) => e.key === 'Escape' && setFind(null)}
          />
          <span role="status" className="text-sm text-muted">
            {hitsOn &&
              (hitsOn.length ? `On ${hitsOn.length} page${hitsOn.length > 1 ? 's' : ''}` : 'Not found')}
          </span>
          <Button type="submit">Next</Button>
        </form>
      )}
      <div className="flex min-h-0 flex-1">
        {side && (
          <nav
            aria-label="Pages"
            className="hidden w-36 shrink-0 overflow-y-auto border-e border-line bg-sunken p-2 @xl:block"
          >
            {leaves.map((l, i) => (
              <button
                key={l.id}
                type="button"
                aria-label={`Page ${i + 1}`}
                aria-current={i === current ? 'page' : undefined}
                className="mb-2 grid w-full justify-items-center gap-1 rounded-ui p-2 text-xs aria-[current]:bg-tint"
                onClick={() => go(i)}
              >
                <PageCanvas leaf={l} width={96} />
                {i + 1}
              </button>
            ))}
          </nav>
        )}
        <div
          ref={scroller}
          tabIndex={0}
          role="region"
          aria-label="Document"
          className="min-w-0 flex-1 overflow-auto bg-raised p-4"
        >
          <div className="mx-auto grid w-max min-w-full justify-items-center gap-4">
            {leaves.map((l, i) => (
              <PageView
                key={l.id}
                leaf={l}
                i={i}
                zoom={zoom}
                tool={tool}
                color={color}
                signature={signature}
                setMarks={(f) => mark(l.id, f)}
              />
            ))}
          </div>
        </div>
      </div>
      <footer className="flex flex-none items-center gap-1 overflow-x-auto border-t border-line bg-sunken px-2 py-1 text-sm">
        <span className="px-1 whitespace-nowrap tabular-nums">
          Page {current + 1} of {leaves.length}
        </span>
        <Button
          tone="ghost"
          aria-label="Rotate page"
          icon={<RotateCw size={15} />}
          onClick={() => change((l) => l.map((x) => (x === cur ? { ...x, turn: (x.turn + 90) % 360 } : x)))}
        />
        <Button
          tone="ghost"
          aria-label="Move page up"
          disabled={!current}
          icon={<ArrowUp size={15} />}
          onClick={() => shift(-1)}
        />
        <Button
          tone="ghost"
          aria-label="Move page down"
          disabled={current >= leaves.length - 1}
          icon={<ArrowDown size={15} />}
          onClick={() => shift(1)}
        />
        <Button
          tone="ghost"
          aria-label="Delete page"
          disabled={leaves.length < 2}
          icon={<Trash2 size={15} />}
          onClick={() => (change((l) => l.filter((x) => x !== cur)), setCurrent(Math.max(0, current - 1)))}
        />
        <Spacer />
        <Button
          tone="ghost"
          onClick={() => void buildPdf([cur]).then((b) => saveAs(b, `Page ${current + 1}.pdf`), toastError)}
        >
          Extract page
        </Button>
        <Button tone="ghost" onClick={() => void exportPicture()}>
          As picture
        </Button>
        <Button tone="ghost" onClick={() => void exportText()}>
          As text
        </Button>
      </footer>
      {signing && (
        <SignaturePad
          onClose={() => setSigning(false)}
          onDone={(s) => (
            setSignature(s),
            setSigning(false),
            toast('Click on the page to place your signature')
          )}
        />
      )}
    </div>
  );
}

/** Renders only when near the screen, and again when the size changes. */
function PageCanvas({ leaf, width, scale }: { leaf: Leaf; width?: number; scale?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [near, setNear] = useState(false);
  const base = viewportOf(leaf, 1);
  const k = scale ?? width! / base.width;
  const { page, turn } = leaf;
  useEffect(() => {
    const o = new IntersectionObserver(([e]) => setNear(e.isIntersecting), { rootMargin: '600px' });
    o.observe(ref.current!);
    return () => o.disconnect();
  }, []);
  useEffect(() => {
    if (!near) return;
    const c = ref.current!;
    const vp = page.getViewport({
      scale: k * Math.min(2, devicePixelRatio || 1),
      rotation: page.rotate + turn,
    });
    // Draw aside first so the page does not flash while zooming.
    const off = document.createElement('canvas');
    off.width = vp.width;
    off.height = vp.height;
    const task = page.render({ canvas: off, viewport: vp });
    task.promise.then(
      () => {
        c.width = off.width;
        c.height = off.height;
        c.getContext('2d')!.drawImage(off, 0, 0);
      },
      () => {},
    );
    return () => task.cancel();
  }, [near, page, turn, k]);
  return (
    <canvas
      ref={ref}
      className="block bg-white shadow-sm"
      style={{ width: base.width * k, height: base.height * k }}
    />
  );
}

function PageView({
  leaf,
  i,
  zoom,
  tool,
  color,
  signature,
  setMarks,
}: {
  leaf: Leaf;
  i: number;
  zoom: number;
  tool: Tool;
  color: string;
  signature: { url: string; ratio: number } | null;
  setMarks: (f: (m: Mark[]) => Mark[]) => void;
}) {
  const scale = zoom * 1.25;
  const vp = viewportOf(leaf, scale);
  const rot = vp.rotation;
  const [live, now, setLive] = useLive<number[]>();
  const [typing, setTyping] = useState<{ x: number; y: number; text: string } | null>(null);
  const at = (e: React.PointerEvent): [number, number] => {
    const r = e.currentTarget.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  };
  const toPdf = (x: number, y: number) => vp.convertToPdfPoint(x, y) as [number, number];
  const toView = (p: number[]) => {
    const out: string[] = [];
    for (let j = 0; j < p.length; j += 2) out.push(vp.convertToViewportPoint(p[j], p[j + 1]).join());
    return out.join(' ');
  };
  const size = 14;
  const place = () => {
    if (typing?.text.trim()) {
      const [x, y] = toPdf(typing.x, typing.y + size * scale);
      setMarks((m) => [...m, { id: uid(), kind: 'text', x, y, text: typing.text, size, color }]);
    }
    setTyping(null);
  };
  return (
    <div data-page={i} className="relative" style={{ width: vp.width, height: vp.height }}>
      <PageCanvas leaf={leaf} scale={scale} />
      <svg
        role="img"
        aria-label={`Page ${i + 1}, ${leaf.marks.length} marks`}
        className={cx('absolute inset-0 size-full', tool !== 'read' && 'touch-none cursor-crosshair')}
        onPointerDown={(e) => {
          if (tool === 'read' || e.button) return;
          const [x, y] = at(e);
          if (tool === 'ink' || tool === 'highlight') {
            e.currentTarget.setPointerCapture(e.pointerId);
            setLive([...toPdf(x, y)]);
          } else if (tool === 'text') {
            e.preventDefault();
            if (typing) place();
            else setTyping({ x, y: y - (size * scale) / 2, text: '' });
          } else if (tool === 'sign' && signature) {
            const [w, h] = [150, 150 * signature.ratio];
            const [px, py] = toPdf(x - (w * scale) / 2, y + (h * scale) / 2);
            setMarks((m) => [...m, { id: uid(), kind: 'image', x: px, y: py, w, h, url: signature.url }]);
          }
        }}
        onPointerMove={(e) => {
          const live = now.current;
          if (!live) return;
          const [x, y] = at(e);
          const p = toPdf(x, y);
          if (tool === 'highlight') {
            // Highlights stay on a straight line, along the text.
            const [, y0] = vp.convertToViewportPoint(live[0], live[1]);
            setLive([live[0], live[1], ...toPdf(x, y0)]);
          } else setLive([...live, ...p]);
        }}
        onPointerUp={() => {
          const live = now.current;
          if (live && live.length > 2)
            setMarks((m) => [
              ...m,
              tool === 'highlight'
                ? { id: uid(), kind: 'highlight', pts: live, color: '#ffd400' }
                : { id: uid(), kind: 'ink', pts: live, color, width: 2 },
            ]);
          setLive(null);
        }}
      >
        {[
          ...leaf.marks,
          ...(live
            ? [
                (tool === 'highlight'
                  ? { id: 'live', kind: 'highlight', pts: live, color: '#ffd400' }
                  : { id: 'live', kind: 'ink', pts: live, color, width: 2 }) as Mark,
              ]
            : []),
        ].map((m) => {
          const bin = {
            onPointerDown: (e: React.PointerEvent) =>
              tool === 'erase' && (e.stopPropagation(), setMarks((l) => l.filter((x) => x.id !== m.id))),
            className: tool === 'erase' ? 'cursor-pointer hover:opacity-50' : undefined,
          };
          if (m.kind === 'text') {
            const [x, y] = vp.convertToViewportPoint(m.x, m.y);
            return (
              <text
                key={m.id}
                {...bin}
                x={x}
                y={y}
                fill={m.color}
                fontSize={m.size * scale}
                fontFamily="Helvetica, Arial, sans-serif"
              >
                {m.text.split('\n').map((l, j) => (
                  <tspan key={j} x={x} dy={j ? m.size * scale * 1.25 : 0}>
                    {l || ' '}
                  </tspan>
                ))}
              </text>
            );
          }
          if (m.kind === 'image') {
            const [x, y] = vp.convertToViewportPoint(m.x, m.y);
            return (
              <image
                key={m.id}
                {...bin}
                href={m.url}
                x={x}
                y={y - m.h * scale}
                width={m.w * scale}
                height={m.h * scale}
              />
            );
          }
          return (
            <polyline
              key={m.id}
              {...bin}
              points={toView(m.pts)}
              fill="none"
              stroke={m.color}
              strokeWidth={(m.kind === 'highlight' ? 14 : m.width) * scale}
              strokeOpacity={m.kind === 'highlight' ? 0.35 : 1}
              strokeLinecap={m.kind === 'highlight' ? 'butt' : 'round'}
              strokeLinejoin="round"
            />
          );
        })}
      </svg>
      {typing && (
        <textarea
          autoFocus
          aria-label="Text to add"
          rows={Math.max(1, typing.text.split('\n').length)}
          className="absolute resize-none bg-white/80 whitespace-pre outline-2 outline-accent"
          style={{
            left: typing.x,
            top: typing.y,
            color,
            fontSize: size * scale,
            lineHeight: 1.25,
            fontFamily: 'Helvetica, Arial, sans-serif',
            minWidth: 160,
          }}
          value={typing.text}
          onChange={(e) => setTyping({ ...typing, text: e.target.value })}
          onBlur={place}
          onKeyDown={(e) => {
            e.stopPropagation();
            if (e.key === 'Escape') setTyping(null);
            if (e.key === 'Enter' && !e.shiftKey) (e.preventDefault(), place());
          }}
        />
      )}
      <span className="sr-only">{rot ? `Rotated ${rot} degrees` : ''}</span>
    </div>
  );
}

function SignaturePad({
  onClose,
  onDone,
}: {
  onClose: () => void;
  onDone: (s: { url: string; ratio: number }) => void;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const last = useRef<[number, number] | null>(null);
  const [any, setAny] = useState(false);
  const pos = (e: React.PointerEvent): [number, number] => {
    const r = ref.current!.getBoundingClientRect();
    return [((e.clientX - r.left) / r.width) * 800, ((e.clientY - r.top) / r.height) * 320];
  };
  return (
    <Sheet
      title="Draw your signature"
      onClose={onClose}
      footer={
        <>
          <Button
            className="me-auto"
            onClick={() => (ref.current!.getContext('2d')!.clearRect(0, 0, 800, 320), setAny(false))}
          >
            Clear
          </Button>
          <Button onClick={onClose}>Cancel</Button>
          <Button
            tone="primary"
            disabled={!any}
            onClick={() => onDone({ url: ref.current!.toDataURL('image/png'), ratio: 0.4 })}
          >
            Use signature
          </Button>
        </>
      }
    >
      <canvas
        ref={ref}
        width={800}
        height={320}
        role="img"
        aria-label="Signature area"
        className="w-full touch-none rounded-ui border border-line bg-white"
        onPointerDown={(e) => (e.currentTarget.setPointerCapture(e.pointerId), (last.current = pos(e)))}
        onPointerMove={(e) => {
          if (!last.current) return;
          const g = ref.current!.getContext('2d')!;
          const p = pos(e);
          g.strokeStyle = '#14233f';
          g.lineWidth = 6;
          g.lineCap = 'round';
          g.beginPath();
          g.moveTo(...last.current);
          g.lineTo(...p);
          g.stroke();
          last.current = p;
          setAny(true);
        }}
        onPointerUp={() => (last.current = null)}
      />
      <p className="text-sm text-muted">It is only kept until you close this window.</p>
    </Sheet>
  );
}
