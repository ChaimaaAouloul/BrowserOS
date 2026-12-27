// i18n: list
import { tr } from '@/i18n';
import {
  ArrowUpRight,
  Circle,
  Eraser,
  FilePlus2,
  FolderOpen,
  Hand,
  ImageDown,
  Maximize,
  Minus,
  MousePointer2,
  Pencil,
  Plus,
  Redo2,
  Save,
  Square,
  StickyNote,
  Trash2,
  Type,
  Undo2,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { svgText, svgToPng } from '@/lib/svg';
import { clamp, cx, saveAs, toast, uid, useDocument, useKeys, useLive, useShortcut } from '@/os/sdk';
import { Button, Divider, Toolbar } from '@/ui';
import { bounds, hits, moveBy, pathOf, resizeTo, type El } from './logic';

type Tool = 'select' | 'pan' | 'pen' | 'rect' | 'ellipse' | 'arrow' | 'note' | 'text' | 'eraser';
const TOOLS: [Tool, string, typeof Hand, string][] = [
  ['select', 'Select', MousePointer2, 'v'],
  ['pan', 'Move around', Hand, 'h'],
  ['pen', 'Pen', Pencil, 'p'],
  ['rect', 'Rectangle', Square, 'r'],
  ['ellipse', 'Ellipse', Circle, 'o'],
  ['arrow', 'Arrow', ArrowUpRight, 'a'],
  ['note', 'Sticky note', StickyNote, 'n'],
  ['text', 'Text', Type, 't'],
  ['eraser', 'Eraser', Eraser, 'e'],
];
const COLORS = ['#22313a', '#c8432f', '#d98512', '#2f8558', '#2b6fa8', '#74509a'];
const NAMES = ['Ink', 'Red', 'Orange', 'Green', 'Blue', 'Purple'];
const NOTES = ['#fff3a8', '#ffc9b8', '#ffdca0', '#c5e8c4', '#bfe0f5', '#dccdf0'];

export default function Whiteboard() {
  const [els, setEls] = useState<El[]>([]);
  const [tool, setTool] = useState<Tool>('pen');
  const [color, setColor] = useState(0);
  const [width, setWidth] = useState(4);
  const [view, setView] = useState({ x: 0, y: 0, k: 1 });
  const [sel, setSel] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, drawing, setDraft] = useLive<El>();
  const past = useRef<El[][]>([]);
  const future = useRef<El[][]>([]);
  const svg = useRef<SVGSVGElement>(null);
  const pointers = useRef(new Map<number, [number, number]>());
  const act = useRef<
    | { kind: 'pan'; before: El[] }
    | { kind: 'draw'; before: El[] }
    | { kind: 'erase'; before: El[] }
    | { kind: 'move' | 'size'; before: El[]; from: [number, number]; el: El; moved: boolean }
    | null
  >(null);
  const doc = useDocument({
    ext: '.bboard',
    folder: 'documents',
    untitled: 'Whiteboard',
    load: async (b) => {
      const j = JSON.parse(await b.text()) as { els?: El[] };
      if (!Array.isArray(j.els)) throw new Error('This is not a BrowserOS whiteboard.');
      past.current = [];
      future.current = [];
      setEls(
        j.els.filter((e) => e && typeof e.id === 'string' && Number.isFinite(e.x) && Number.isFinite(e.y)),
      );
      setSel(null);
      setTool('select');
      setTimeout(fit);
    },
    serialize: () => JSON.stringify({ els }),
  });
  const latest = useRef(els);
  latest.current = els;
  const remember = (before: El[]) => {
    past.current = [...past.current.slice(-80), before];
    future.current = [];
    doc.touch();
  };
  const commit = (next: El[]) => (remember(els), setEls(next));
  const undo = () => {
    const p = past.current.pop();
    if (p) (future.current.push(els), setEls(p), setSel(null), doc.touch());
  };
  const redo = () => {
    const n = future.current.pop();
    if (n) (past.current.push(els), setEls(n), setSel(null), doc.touch());
  };
  const remove = (id: string) => (commit(els.filter((e) => e.id !== id)), setSel(null));

  const fit = () => {
    const box = svg.current?.getBoundingClientRect();
    if (!box) return;
    if (!latest.current.length) return setView({ x: 0, y: 0, k: 1 });
    const b = bounds(latest.current);
    const k = clamp(Math.min((box.width - 60) / b.w, (box.height - 60) / b.h), 0.1, 1.5);
    setView({ k, x: box.width / 2 - (b.x + b.w / 2) * k, y: box.height / 2 - (b.y + b.h / 2) * k });
  };
  const zoom = (f: number, cx?: number, cy?: number) => {
    const box = svg.current!.getBoundingClientRect();
    const [px, py] = [cx ?? box.width / 2, cy ?? box.height / 2];
    setView((v) => {
      const k = clamp(v.k * f, 0.1, 6);
      return { k, x: px - ((px - v.x) / v.k) * k, y: py - ((py - v.y) / v.k) * k };
    });
  };
  useEffect(() => {
    const el = svg.current!;
    // Native listener: React's are passive and could not stop the page from zooming.
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      const r = el.getBoundingClientRect();
      if (e.ctrlKey || e.metaKey) zoom(Math.exp(-e.deltaY * 0.01), e.clientX - r.left, e.clientY - r.top);
      else setView((v) => ({ ...v, x: v.x - e.deltaX, y: v.y - e.deltaY }));
    };
    el.addEventListener('wheel', wheel, { passive: false });
    return () => el.removeEventListener('wheel', wheel);
  }, []);
  const local = (e: React.PointerEvent): [number, number] => {
    const r = svg.current!.getBoundingClientRect();
    return [(e.clientX - r.left - view.x) / view.k, (e.clientY - r.top - view.y) / view.k];
  };
  const find = (x: number, y: number) => [...els].reverse().find((e) => hits(e, x, y, 8 / view.k));

  const down = (e: React.PointerEvent<SVGSVGElement>) => {
    if (e.button > 1) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    pointers.current.set(e.pointerId, [e.clientX, e.clientY]);
    if (pointers.current.size === 2) {
      // A second finger turns the gesture into pan and zoom.
      if (act.current?.kind === 'move' || act.current?.kind === 'size') setEls(act.current.before);
      act.current = { kind: 'pan', before: els };
      return setDraft(null);
    }
    const [x, y] = local(e);
    if (tool === 'pan' || e.button === 1) return void (act.current = { kind: 'pan', before: els });
    if (tool === 'eraser') {
      act.current = { kind: 'erase', before: els };
      const h = find(x, y);
      if (h) setEls((l) => l.filter((q) => q !== h));
      return;
    }
    if (tool === 'select') {
      const cur = els.find((q) => q.id === sel);
      if (cur && cur.kind !== 'pen') {
        const b = bounds([cur]);
        if (Math.hypot(x - b.x - b.w, y - b.y - b.h) < 14 / view.k)
          return void (act.current = { kind: 'size', before: els, from: [x, y], el: cur, moved: false });
      }
      const h = find(x, y);
      setSel(h?.id ?? null);
      act.current = h
        ? { kind: 'move', before: els, from: [x, y], el: h, moved: false }
        : { kind: 'pan', before: els };
      return;
    }
    const base = { id: uid(), x, y, color: COLORS[color], width };
    if (tool === 'note' || tool === 'text') {
      const el: El =
        tool === 'note'
          ? { ...base, kind: 'note', x: x - 80, y: y - 80, w: 160, h: 160, text: '', color: NOTES[color] }
          : { ...base, kind: 'text', w: 220, h: 34, text: '' };
      e.preventDefault();
      commit([...els, el]);
      setSel(el.id);
      setEditing(el.id);
      return setTool('select');
    }
    act.current = { kind: 'draw', before: els };
    setDraft(tool === 'pen' ? { ...base, kind: 'pen', pts: [0, 0] } : { ...base, kind: tool, w: 0, h: 0 });
  };
  const move = (e: React.PointerEvent<SVGSVGElement>) => {
    const last = pointers.current.get(e.pointerId);
    if (!last) return;
    const a = act.current;
    const [dx, dy] = [e.clientX - last[0], e.clientY - last[1]];
    if (pointers.current.size === 2) {
      const other = [...pointers.current].find(([id]) => id !== e.pointerId)![1];
      const d0 = Math.hypot(last[0] - other[0], last[1] - other[1]);
      const d1 = Math.hypot(e.clientX - other[0], e.clientY - other[1]);
      const r = svg.current!.getBoundingClientRect();
      setView((v) => ({ ...v, x: v.x + dx / 2, y: v.y + dy / 2 }));
      if (d0 > 20) zoom(d1 / d0, (e.clientX + other[0]) / 2 - r.left, (e.clientY + other[1]) / 2 - r.top);
    } else if (a?.kind === 'pan') setView((v) => ({ ...v, x: v.x + dx, y: v.y + dy }));
    pointers.current.set(e.pointerId, [e.clientX, e.clientY]);
    if (!a || a.kind === 'pan') return;
    const [x, y] = local(e);
    if (a.kind === 'draw') {
      const d = drawing.current;
      if (!d) return;
      if (d.kind !== 'pen') return setDraft({ ...d, w: x - d.x, h: y - d.y });
      const p = [Math.round((x - d.x) * 10) / 10, Math.round((y - d.y) * 10) / 10];
      setDraft({ ...d, pts: [...d.pts!, ...p] });
    } else if (a.kind === 'erase') {
      const h = find(x, y);
      if (h) setEls((l) => l.filter((q) => q.id !== h.id));
    } else {
      const [mx, my] = [x - a.from[0], y - a.from[1]];
      if (!a.moved && Math.hypot(mx, my) * view.k < 4) return;
      a.moved = true;
      const n = a.kind === 'move' ? moveBy(a.el, mx, my) : resizeTo(a.el, mx, my);
      setEls((l) => l.map((q) => (q.id === n.id ? n : q)));
    }
  };
  const up = (e: React.PointerEvent) => {
    pointers.current.delete(e.pointerId);
    const a = act.current;
    if (pointers.current.size) return;
    act.current = null;
    if (!a) return;
    const draft = drawing.current;
    if (a.kind === 'draw' && draft) {
      const big = draft.kind === 'pen' || Math.hypot(draft.w!, draft.h!) > 5;
      if (big) {
        remember(a.before);
        setEls([...els, draft]);
        if (draft.kind !== 'pen') (setSel(draft.id), setTool('select'));
      }
      setDraft(null);
    } else if (a.kind !== 'pan' && latest.current !== a.before) remember(a.before);
  };
  useShortcut('z', (e) => (e.shiftKey ? redo() : undo()));
  useShortcut('y', redo);
  useShortcut('d', () => {
    const c = els.find((x) => x.id === sel);
    if (!c) return;
    const n = { ...moveBy(c, 20, 20), id: uid() };
    commit([...els, n]);
    setSel(n.id);
  });
  useKeys((e) => {
    if ((e.key === 'Delete' || e.key === 'Backspace') && sel) remove(sel);
    else if (e.key === 'Escape') setSel(null);
    else if (e.key.startsWith('Arrow') && sel) {
      const n = e.shiftKey ? 20 : 4;
      const [dx, dy] = { ArrowLeft: [-n, 0], ArrowRight: [n, 0], ArrowUp: [0, -n], ArrowDown: [0, n] }[
        e.key
      ]!;
      commit(els.map((x) => (x.id === sel ? moveBy(x, dx, dy) : x)));
      e.preventDefault();
    } else {
      const t = TOOLS.find((x) => x[3] === e.key.toLowerCase());
      if (t) setTool(t[0]);
    }
  });
  const picture = async () => {
    if (!els.length) return toast('The board is empty');
    const b = bounds(els);
    const copy = svg.current!.cloneNode(true) as SVGSVGElement;
    copy.querySelectorAll('[data-ui]').forEach((n) => n.remove());
    copy.querySelector('g')!.removeAttribute('transform');
    copy.setAttribute('viewBox', `${b.x - 30} ${b.y - 30} ${b.w + 60} ${b.h + 60}`);
    copy.setAttribute('width', `${b.w + 60}`);
    copy.setAttribute('height', `${b.h + 60}`);
    copy.style.background = '#fff';
    await saveAs(await svgToPng(svgText(copy), b.w + 60, b.h + 60), 'Whiteboard.png', 'pictures');
  };
  const cur = els.find((e) => e.id === sel);
  const box = cur && bounds([cur]);
  const edited = els.find((e) => e.id === editing);
  const setText = (text: string) => {
    setEls((l) => l.map((e) => (e.id === editing ? { ...e, text } : e)));
    doc.touch();
  };
  const stopEditing = () => {
    if (edited && edited.kind === 'text' && !edited.text!.trim())
      setEls((l) => l.filter((e) => e.id !== editing));
    setEditing(null);
  };
  return (
    <div className="flex h-full flex-col">
      <Toolbar>
        <Button
          tone="ghost"
          aria-label="New"
          icon={<FilePlus2 size={16} />}
          onClick={() =>
            void doc
              .reset()
              .then(
                (ok) => ok && (setEls([]), setSel(null), (past.current = []), setView({ x: 0, y: 0, k: 1 })),
              )
          }
        />
        <Button
          tone="ghost"
          aria-label="Open"
          icon={<FolderOpen size={16} />}
          onClick={() => void doc.openPicker(['.bboard'])}
        />
        <Button tone="ghost" aria-label="Save" icon={<Save size={16} />} onClick={() => void doc.save()} />
        <Button
          tone="ghost"
          aria-label="Save as picture"
          icon={<ImageDown size={16} />}
          onClick={() => void picture()}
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
        {COLORS.map((c, i) => (
          <button
            key={c}
            type="button"
            aria-label={tr(NAMES[i])}
            title={tr(NAMES[i])}
            aria-pressed={i === color}
            className="size-6 shrink-0 rounded-full aria-pressed:outline-2 aria-pressed:outline-offset-2 aria-pressed:outline-accent pointer-coarse:size-9"
            style={{ background: c }}
            onClick={() => {
              setColor(i);
              if (cur)
                commit(
                  els.map((e) => (e.id === sel ? { ...e, color: e.kind === 'note' ? NOTES[i] : c } : e)),
                );
            }}
          />
        ))}
        <select
          aria-label="Line width"
          className="field ms-1 shrink-0"
          value={width}
          onChange={(e) => {
            setWidth(+e.target.value);
            if (cur) commit(els.map((x) => (x.id === sel ? { ...x, width: +e.target.value } : x)));
          }}
        >
          <option value={2}>Thin</option>
          <option value={4}>Medium</option>
          <option value={9}>Thick</option>
        </select>
        {cur && (
          <Button
            tone="ghost"
            aria-label="Delete selection"
            icon={<Trash2 size={16} />}
            onClick={() => remove(cur.id)}
          />
        )}
      </Toolbar>
      <div className="relative min-h-0 flex-1">
        <svg
          ref={svg}
          xmlns="http://www.w3.org/2000/svg"
          role="application"
          aria-label={`Whiteboard with ${els.length} items`}
          className={cx(
            'absolute inset-0 size-full touch-none bg-[#fdfcf8] select-none',
            tool === 'pan' ? 'cursor-grab' : tool === 'select' ? 'cursor-default' : 'cursor-crosshair',
          )}
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={up}
          onDoubleClick={(e) => {
            const r = svg.current!.getBoundingClientRect();
            const h = find((e.clientX - r.left - view.x) / view.k, (e.clientY - r.top - view.y) / view.k);
            if (h && (h.kind === 'note' || h.kind === 'text'))
              (remember(els), setSel(h.id), setEditing(h.id));
          }}
        >
          <defs data-ui>
            <pattern
              id="wb-dots"
              width={28 * view.k}
              height={28 * view.k}
              x={view.x}
              y={view.y}
              patternUnits="userSpaceOnUse"
            >
              <circle cx="1.5" cy="1.5" r="1.1" fill="#d5d2c6" />
            </pattern>
          </defs>
          {view.k > 0.4 && <rect data-ui width="100%" height="100%" fill="url(#wb-dots)" />}
          <g transform={`translate(${view.x} ${view.y}) scale(${view.k})`}>
            {[...els, ...(draft ? [draft] : [])].map((e) => (
              <Shape key={e.id} e={e} hide={e.id === editing} />
            ))}
            {box && cur && tool === 'select' && !editing && (
              <g data-ui>
                <rect
                  x={box.x - 5}
                  y={box.y - 5}
                  width={box.w + 10}
                  height={box.h + 10}
                  fill="none"
                  stroke="#2b6fa8"
                  strokeWidth={1.5 / view.k}
                  strokeDasharray={`${5 / view.k} ${4 / view.k}`}
                />
                {cur.kind !== 'pen' && (
                  <circle
                    cx={box.x + box.w}
                    cy={box.y + box.h}
                    r={7 / view.k}
                    fill="#fff"
                    stroke="#2b6fa8"
                    strokeWidth={2 / view.k}
                    className="cursor-nwse-resize"
                  />
                )}
              </g>
            )}
          </g>
        </svg>
        {edited && (
          <textarea
            autoFocus
            aria-label="Text"
            className="absolute resize-none overflow-hidden bg-transparent text-[#1c2a31] outline-none"
            style={{
              left: view.x + edited.x * view.k,
              top: view.y + edited.y * view.k,
              width: edited.w! * view.k,
              height: Math.max(edited.h!, 34) * view.k,
              padding: (edited.kind === 'note' ? 12 : 2) * view.k,
              fontSize: (edited.kind === 'note' ? 17 : 22) * view.k,
              lineHeight: 1.3,
              fontFamily: 'sans-serif',
              background: edited.kind === 'note' ? edited.color : '#fff',
              color: edited.kind === 'text' ? edited.color : undefined,
              boxShadow: '0 0 0 2px #2b6fa8',
            }}
            value={edited.text}
            onChange={(e) => setText(e.target.value)}
            onBlur={stopEditing}
            onKeyDown={(e) => {
              if (e.key === 'Escape') (e.stopPropagation(), e.currentTarget.blur());
            }}
          />
        )}
        {!els.length && !draft && (
          <p className="pointer-events-none absolute inset-0 grid place-items-center pe-6 ps-18 text-center text-balance text-[#66716f]">
            Draw anywhere. Scroll to move, Ctrl + scroll or pinch to zoom.
          </p>
        )}
        <div
          role="toolbar"
          aria-label="Tools"
          className="panel absolute top-1/2 left-2 grid -translate-y-1/2 gap-0.5 rounded-[calc(var(--radius)*1.4)] p-1 text-fg!"
        >
          {TOOLS.map(([t, name, Icon, k]) => (
            <Button
              key={t}
              tone="ghost"
              className="text-panel-fg! aria-pressed:text-fg! pointer-coarse:min-h-9! pointer-coarse:w-9!"
              aria-label={tr(name)}
              title={`${tr(name)} (${k.toUpperCase()})`}
              pressed={tool === t}
              icon={<Icon size={17} />}
              onClick={() => (setTool(t), t !== 'select' && setSel(null))}
            />
          ))}
        </div>
        <div className="panel absolute right-2 bottom-2 flex items-center rounded-ui p-0.5">
          <Button
            tone="ghost"
            className="text-panel-fg!"
            aria-label="Zoom out"
            icon={<Minus size={15} />}
            onClick={() => zoom(1 / 1.25)}
          />
          <span className="w-12 text-center text-xs tabular-nums">{Math.round(view.k * 100)}%</span>
          <Button
            tone="ghost"
            className="text-panel-fg!"
            aria-label="Zoom in"
            icon={<Plus size={15} />}
            onClick={() => zoom(1.25)}
          />
          <Button
            tone="ghost"
            className="text-panel-fg!"
            aria-label="Show everything"
            icon={<Maximize size={15} />}
            onClick={fit}
          />
        </div>
      </div>
    </div>
  );
}

function Shape({ e, hide }: { e: El; hide: boolean }) {
  const s = {
    stroke: e.color,
    strokeWidth: e.width,
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
    fill: 'none',
  } as const;
  if (e.kind === 'pen') return <path d={pathOf(e)} {...s} />;
  if (e.kind === 'arrow') {
    const [x2, y2] = [e.x + e.w!, e.y + e.h!];
    const a = Math.atan2(e.h!, e.w!);
    const n = 9 + e.width * 2;
    const p = (t: number) => `${x2 - n * Math.cos(a + t)},${y2 - n * Math.sin(a + t)}`;
    return <path d={`M${e.x},${e.y} L${x2},${y2} M${p(0.5)} L${x2},${y2} L${p(-0.5)}`} {...s} />;
  }
  const b = bounds([e]);
  if (e.kind === 'ellipse')
    return <ellipse cx={b.x + b.w / 2} cy={b.y + b.h / 2} rx={b.w / 2} ry={b.h / 2} {...s} />;
  if (e.kind === 'rect') return <rect x={b.x} y={b.y} width={b.w} height={b.h} rx="6" {...s} />;
  if (hide) return null;
  const note = e.kind === 'note';
  const size = note ? 17 : 22;
  const lines = wrap(e.text!, e.w! - (note ? 24 : 4), size);
  return (
    <g>
      {note && (
        <>
          <rect x={b.x + 3} y={b.y + 5} width={b.w} height={b.h} rx="4" fill="#000" opacity="0.12" />
          <rect x={b.x} y={b.y} width={b.w} height={b.h} rx="4" fill={e.color} />
        </>
      )}
      <text
        fontFamily="sans-serif"
        fontSize={size}
        fill={note ? '#1c2a31' : e.color}
        x={e.x + (note ? 12 : 2)}
        y={e.y + (note ? 12 : 2) + size}
      >
        {lines.map((l, i) => (
          <tspan key={i} x={e.x + (note ? 12 : 2)} dy={i ? size * 1.3 : 0}>
            {l || ' '}
          </tspan>
        ))}
      </text>
    </g>
  );
}
let ruler: CanvasRenderingContext2D | null = null;
function wrap(text: string, width: number, size: number): string[] {
  ruler ??= document.createElement('canvas').getContext('2d')!;
  ruler.font = `${size}px sans-serif`;
  return text.split('\n').flatMap((p) => {
    const out = [''];
    for (const word of p.split(' ')) {
      const t = out.at(-1) ? `${out.at(-1)} ${word}` : word;
      if (ruler!.measureText(t).width > width && out.at(-1)) out.push(word);
      else out[out.length - 1] = t;
    }
    return out;
  });
}
