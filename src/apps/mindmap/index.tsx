// i18n: list
import { tr } from '@/i18n';
import {
  ChevronsDownUp,
  CornerDownRight,
  FilePlus2,
  FolderOpen,
  ImageDown,
  ListTree,
  Maximize,
  Minus,
  Pencil,
  Plus,
  Redo2,
  Save,
  Trash2,
  Undo2,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { svgText, svgToPng } from '@/lib/svg';
import { clamp, saveAs, uid, useDocument, useKeys, useShortcut } from '@/os/sdk';
import { Button, Divider, Toolbar } from '@/ui';
import {
  findTopic,
  layout,
  mapTopic,
  NODE_H,
  outline,
  parentOf,
  removeTopic,
  type Placed,
  type Topic,
} from './logic';

const BRANCH = ['#c8623a', '#2f7fb0', '#3f8f6d', '#a8812a', '#8a5f9e', '#b84f5f', '#4f8c92'];
const topic = (text: string, kids: Topic[] = []): Topic => ({ id: uid(), text: tr(text), kids });
const starter = () =>
  topic('My idea', [
    topic('Why', [topic('What it changes')]),
    topic('Who'),
    topic('How', [topic('First step'), topic('Tools')]),
    topic('When'),
  ]);
let ruler: CanvasRenderingContext2D | null = null;
const font = (depth: number) =>
  `${depth ? (depth === 1 ? 600 : 400) : 700} ${depth ? 14.5 : 19}px sans-serif`;
const measure = (text: string, depth: number) => {
  ruler ??= document.createElement('canvas').getContext('2d')!;
  ruler.font = font(depth);
  return Math.max(56, Math.ceil(ruler.measureText(text || 'New topic').width) + (depth ? 28 : 48));
};
export default function MindMap() {
  const [root, setRoot] = useState<Topic>(starter);
  const [sel, setSel] = useState<string>('');
  const [edit, setEdit] = useState<string | null>(null);
  const [text, setText] = useState('');
  const [view, setView] = useState({ x: 0, y: 0, k: 1 });
  const past = useRef<Topic[]>([]);
  const future = useRef<Topic[]>([]);
  const svg = useRef<SVGSVGElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const placed = useMemo(() => layout(root, measure), [root]);
  const byId = useMemo(() => new Map(placed.map((p) => [p.topic.id, p])), [placed]);
  const cur = byId.get(sel);
  const fit = (list: Placed[] = placed) => {
    const r = box.current?.getBoundingClientRect();
    if (!r?.width) return;
    const x0 = Math.min(...list.map((p) => p.x - p.w / 2));
    const x1 = Math.max(...list.map((p) => p.x + p.w / 2));
    const y0 = Math.min(...list.map((p) => p.y)) - NODE_H;
    const y1 = Math.max(...list.map((p) => p.y)) + NODE_H;
    const k = clamp(Math.min((r.width - 40) / (x1 - x0), (r.height - 40) / (y1 - y0)), 0.2, 1.2);
    setView({ k, x: r.width / 2 - ((x0 + x1) / 2) * k, y: r.height / 2 - ((y0 + y1) / 2) * k });
  };
  const doc = useDocument({
    ext: '.bmind',
    folder: 'documents',
    untitled: 'Mind map',
    load: async (b) => {
      const clean = (t: unknown, depth = 0): Topic => {
        const o = t as Partial<Topic> | null;
        if (!o || typeof o.text !== 'string' || depth > 60)
          throw new Error('This is not a BrowserOS mind map.');
        return {
          id: uid(),
          text: o.text,
          closed: !!o.closed,
          kids: Array.isArray(o.kids) ? o.kids.map((k) => clean(k, depth + 1)) : [],
        };
      };
      const t = clean((JSON.parse(await b.text()) as { root?: unknown }).root);
      past.current = [];
      future.current = [];
      setRoot(t);
      setSel(t.id);
      fit(layout(t, measure));
    },
    serialize: () => JSON.stringify({ root }),
  });
  useEffect(() => {
    const o = new ResizeObserver(() => fit());
    o.observe(box.current!);
    const el = svg.current!;
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      const r = el.getBoundingClientRect();
      const [px, py] = [e.clientX - r.left, e.clientY - r.top];
      if (e.ctrlKey || e.metaKey)
        setView((v) => {
          const k = clamp(v.k * Math.exp(-e.deltaY * 0.01), 0.2, 3);
          return { k, x: px - ((px - v.x) / v.k) * k, y: py - ((py - v.y) / v.k) * k };
        });
      else setView((v) => ({ ...v, x: v.x - e.deltaX, y: v.y - e.deltaY }));
    };
    el.addEventListener('wheel', wheel, { passive: false });
    return () => {
      o.disconnect();
      el.removeEventListener('wheel', wheel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const commit = (t: Topic) => {
    past.current = [...past.current.slice(-60), root];
    future.current = [];
    setRoot(t);
    doc.touch();
  };
  const undo = () => {
    const p = past.current.pop();
    if (p) (future.current.push(root), setRoot(p), doc.touch());
  };
  const redo = () => {
    const n = future.current.pop();
    if (n) (past.current.push(root), setRoot(n), doc.touch());
  };
  const start = (id: string, t: string) => (setSel(id), setEdit(id), setText(t));
  const child = () => {
    const id = cur ? sel : root.id;
    const n = topic('');
    commit(mapTopic(root, id, (t) => ({ ...t, closed: false, kids: [...t.kids, n] })));
    start(n.id, '');
  };
  const sibling = () => {
    const p = parentOf(root, sel);
    if (!p) return child();
    const n = topic('');
    const i = p.kids.findIndex((k) => k.id === sel);
    commit(
      mapTopic(root, p.id, (t) => ({ ...t, kids: [...t.kids.slice(0, i + 1), n, ...t.kids.slice(i + 1)] })),
    );
    start(n.id, '');
  };
  const remove = () => {
    const p = parentOf(root, sel);
    if (!p) return;
    commit(removeTopic(root, sel));
    setSel(p.id);
  };
  const finish = (then?: () => void) => {
    if (!edit) return;
    const id = edit;
    setEdit(null);
    if (!text.trim()) {
      const t = findTopic(root, id);
      if (t && !t.text && id !== root.id) {
        setSel(parentOf(root, id)?.id ?? root.id);
        setRoot(removeTopic(root, id));
      }
    } else if (findTopic(root, id)?.text !== text.trim()) {
      setRoot(mapTopic(root, id, (t) => ({ ...t, text: text.trim() })));
      doc.touch();
    }
    box.current?.focus();
    then?.();
  };
  const go = (dx: number, dy: number) => {
    if (!cur) return setSel(root.id);
    const score = (p: Placed) => {
      const [x, y] = [p.x - cur.x, p.y - cur.y];
      const along = x * dx + y * dy;
      return along <= 1 ? Infinity : along + 2.5 * Math.abs(x * dy + y * dx);
    };
    const best = placed.filter((p) => p !== cur).sort((a, b) => score(a) - score(b))[0];
    if (best && score(best) < Infinity) setSel(best.topic.id);
  };
  useShortcut('z', (e) => (e.shiftKey ? redo() : undo()));
  useShortcut('y', redo);
  useKeys((e) => {
    // Leave Tab and Enter alone when a toolbar button has focus.
    if (e.target instanceof HTMLButtonElement) return;
    const k: Record<string, () => void> = {
      Tab: child,
      Enter: sibling,
      Delete: remove,
      Backspace: remove,
      F2: () => cur && start(sel, cur.topic.text),
      ' ': () =>
        cur && commit(mapTopic(root, sel, (t) => ({ ...t, closed: !t.closed && t.kids.length > 0 }))),
      ArrowLeft: () => go(-1, 0),
      ArrowRight: () => go(1, 0),
      ArrowUp: () => go(0, -1),
      ArrowDown: () => go(0, 1),
    };
    if (e.key === 'Tab' && (!cur || e.shiftKey)) return;
    if (!k[e.key]) return;
    e.preventDefault();
    k[e.key]();
  });
  const drag = useRef<{ x: number; y: number } | null>(null);
  const picture = async () => {
    const x0 = Math.min(...placed.map((p) => p.x - p.w / 2)) - 30;
    const x1 = Math.max(...placed.map((p) => p.x + p.w / 2)) + 30;
    const y0 = Math.min(...placed.map((p) => p.y)) - 50;
    const y1 = Math.max(...placed.map((p) => p.y)) + 50;
    const text = svgText(svg.current!).replace(/<g transform="[^"]*" data-view/, '<g data-view');
    const el = new DOMParser().parseFromString(text, 'image/svg+xml').documentElement;
    el.setAttribute('viewBox', `${x0} ${y0} ${x1 - x0} ${y1 - y0}`);
    el.setAttribute('width', `${x1 - x0}`);
    el.setAttribute('height', `${y1 - y0}`);
    const bg = getComputedStyle(svg.current!).getPropertyValue('--surface').trim();
    el.setAttribute('style', `background:${bg}`);
    await saveAs(
      await svgToPng(new XMLSerializer().serializeToString(el), x1 - x0, y1 - y0),
      'Mind map.png',
      'pictures',
    );
  };
  const at = edit ? byId.get(edit) : undefined;
  const w = at ? measure(text, at.depth) : 0;
  return (
    <div className="flex h-full flex-col">
      <Toolbar>
        <Button
          tone="ghost"
          aria-label="New"
          icon={<FilePlus2 size={16} />}
          onClick={() =>
            void doc.reset().then((ok) => {
              if (!ok) return;
              const t = topic('New idea');
              past.current = [];
              setRoot(t);
              setSel(t.id);
              fit(layout(t, measure));
            })
          }
        />
        <Button
          tone="ghost"
          aria-label="Open"
          icon={<FolderOpen size={16} />}
          onClick={() => void doc.openPicker(['.bmind'])}
        />
        <Button tone="ghost" aria-label="Save" icon={<Save size={16} />} onClick={() => void doc.save()} />
        <Button
          tone="ghost"
          aria-label="Save as picture"
          icon={<ImageDown size={16} />}
          onClick={() => void picture()}
        />
        <Button
          tone="ghost"
          aria-label="Export as text outline"
          icon={<ListTree size={16} />}
          onClick={() => void saveAs(outline(root), 'Mind map.md')}
        />
        <Divider />
        <Button
          tone="ghost"
          aria-label="Undo"
          disabled={!past.current.length}
          icon={<Undo2 size={16} />}
          onClick={undo}
        />
        <Button
          tone="ghost"
          aria-label="Redo"
          disabled={!future.current.length}
          icon={<Redo2 size={16} />}
          onClick={redo}
        />
        <Divider />
        <Button icon={<CornerDownRight size={15} />} title="Tab" onClick={child}>
          Subtopic
        </Button>
        <Button disabled={!cur || sel === root.id} title="Enter" onClick={sibling}>
          Topic
        </Button>
        <Button
          tone="ghost"
          aria-label="Edit topic"
          disabled={!cur}
          icon={<Pencil size={15} />}
          onClick={() => start(sel, cur!.topic.text)}
        />
        <Button
          tone="ghost"
          aria-label="Fold or unfold"
          disabled={!cur?.topic.kids.length}
          icon={<ChevronsDownUp size={15} />}
          onClick={() => commit(mapTopic(root, sel, (t) => ({ ...t, closed: !t.closed })))}
        />
        <Button
          tone="ghost"
          aria-label="Delete topic"
          disabled={!cur || sel === root.id}
          icon={<Trash2 size={15} />}
          onClick={remove}
        />
      </Toolbar>
      <div ref={box} tabIndex={-1} className="relative min-h-0 flex-1 overflow-hidden outline-none">
        <svg
          ref={svg}
          xmlns="http://www.w3.org/2000/svg"
          role="application"
          aria-label={`Mind map. ${cur ? `Selected: ${cur.topic.text}` : 'Nothing selected'}. Tab adds a subtopic, Enter a topic.`}
          className="absolute inset-0 size-full cursor-grab touch-none select-none active:cursor-grabbing"
          onPointerDown={(e) => {
            const id = (e.target as Element).closest<SVGGElement>('[data-id]')?.dataset.id;
            if (id) return setSel(id);
            setSel('');
            drag.current = { x: e.clientX, y: e.clientY };
            e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onPointerMove={(e) => {
            if (!drag.current) return;
            const [dx, dy] = [e.clientX - drag.current.x, e.clientY - drag.current.y];
            drag.current = { x: e.clientX, y: e.clientY };
            setView((v) => ({ ...v, x: v.x + dx, y: v.y + dy }));
          }}
          onPointerUp={() => (drag.current = null)}
          onDoubleClick={(e) => {
            const p = byId.get((e.target as Element).closest<SVGGElement>('[data-id]')?.dataset.id ?? '');
            if (p) start(p.topic.id, p.topic.text);
          }}
        >
          <g transform={`translate(${view.x} ${view.y}) scale(${view.k})`} data-view="">
            {placed.map((p) => {
              const q = p.parent && byId.get(p.parent);
              if (!q) return null;
              const x1 = q.x + (p.side * q.w) / 2;
              const x2 = p.x - (p.side * p.w) / 2;
              const m = (x1 + x2) / 2;
              return (
                <path
                  key={p.topic.id}
                  d={`M${x1},${q.y} C${m},${q.y} ${m},${p.y} ${x2},${p.y}`}
                  fill="none"
                  stroke={BRANCH[p.branch % BRANCH.length]}
                  strokeWidth={p.depth === 1 ? 3 : 2}
                />
              );
            })}
            {placed.map((p) => {
              const c = p.branch < 0 ? 'var(--accent)' : BRANCH[p.branch % BRANCH.length];
              const h = p.depth ? NODE_H : NODE_H + 14;
              return (
                <g key={p.topic.id} data-id={p.topic.id} className="cursor-pointer">
                  {p.topic.id === sel && (
                    <rect
                      x={p.x - p.w / 2 - 4}
                      y={p.y - h / 2 - 4}
                      width={p.w + 8}
                      height={h + 8}
                      rx={h / 2 + 4}
                      fill="none"
                      stroke="var(--fg)"
                      strokeWidth="2"
                    />
                  )}
                  <rect
                    x={p.x - p.w / 2}
                    y={p.y - h / 2}
                    width={p.w}
                    height={h}
                    rx={h / 2}
                    fill={p.depth ? 'var(--surface)' : c}
                    stroke={c}
                    strokeWidth={p.depth === 1 ? 2.5 : 1.5}
                  />
                  <text
                    x={p.x}
                    y={p.y + (p.depth ? 5 : 7)}
                    textAnchor="middle"
                    fontFamily="sans-serif"
                    fontSize={p.depth ? 14.5 : 19}
                    fontWeight={p.depth ? (p.depth === 1 ? 600 : 400) : 700}
                    fill={p.depth ? 'var(--fg)' : 'var(--on-accent)'}
                  >
                    {p.topic.text}
                  </text>
                  {p.topic.closed && (
                    <>
                      <circle cx={p.x + (p.side * p.w) / 2 + p.side * 12} cy={p.y} r="10" fill={c} />
                      <text
                        x={p.x + (p.side * p.w) / 2 + p.side * 12}
                        y={p.y + 4}
                        textAnchor="middle"
                        fontFamily="sans-serif"
                        fontSize="11"
                        fontWeight="700"
                        fill="#fff"
                      >
                        {p.topic.kids.length}
                      </text>
                    </>
                  )}
                </g>
              );
            })}
          </g>
        </svg>
        {at && (
          <input
            autoFocus
            aria-label="Topic text"
            placeholder="New topic"
            className="absolute rounded-full bg-surface text-center text-fg outline-2 outline-accent"
            style={{
              left: view.x + (at.x - w / 2) * view.k,
              top: view.y + (at.y - (at.depth ? NODE_H : NODE_H + 14) / 2) * view.k,
              width: Math.max(w * view.k, 90),
              height: (at.depth ? NODE_H : NODE_H + 14) * view.k,
              fontFamily: 'sans-serif',
              fontSize: (at.depth ? 14.5 : 19) * view.k,
            }}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onFocus={(e) => e.target.select()}
            onBlur={() => finish()}
            onKeyDown={(e) => {
              e.stopPropagation();
              if (e.key === 'Enter' || e.key === 'Escape' || e.key === 'Tab') (e.preventDefault(), finish());
            }}
          />
        )}
        <div className="panel absolute right-2 bottom-2 flex items-center rounded-ui p-0.5">
          {(
            [
              ['Zoom out', Minus, 0.8],
              ['Zoom in', Plus, 1.25],
            ] as const
          ).map(([l, Icon, f]) => (
            <Button
              key={l}
              tone="ghost"
              className="text-panel-fg!"
              aria-label={tr(l)}
              icon={<Icon size={15} />}
              onClick={() => {
                const r = box.current!.getBoundingClientRect();
                setView((v) => {
                  const k = clamp(v.k * f, 0.2, 3);
                  return {
                    k,
                    x: r.width / 2 - ((r.width / 2 - v.x) / v.k) * k,
                    y: r.height / 2 - ((r.height / 2 - v.y) / v.k) * k,
                  };
                });
              }}
            />
          ))}
          <Button
            tone="ghost"
            className="text-panel-fg!"
            aria-label="Show everything"
            icon={<Maximize size={15} />}
            onClick={() => fit()}
          />
        </div>
      </div>
    </div>
  );
}
