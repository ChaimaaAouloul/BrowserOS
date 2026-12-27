// i18n: values
import { Anchor, Circle, Eraser, Hand, Pause, Play, Spline, Square, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { cx, useCanvasSize, useFrame, useWindow } from '@/os/sdk';
import { Button, Segmented, Slider, Toolbar } from '@/ui';
import { add, box, COLORS, emptyWorld, removeBody, rope, SCENES, step, STEP, type World } from './engine';

type Tool = 'move' | 'ball' | 'box' | 'rope' | 'pin' | 'erase';
const TOOLS: [Tool, string, typeof Hand][] = [
  ['move', 'Drag', Hand],
  ['ball', 'Ball', Circle],
  ['box', 'Box', Square],
  ['rope', 'Rope', Spline],
  ['pin', 'Pin or release', Anchor],
  ['erase', 'Erase', Eraser],
];
const PLANETS = [
  { value: 0, label: 'None' },
  { value: 0.17, label: 'Moon' },
  { value: 0.38, label: 'Mars' },
  { value: 1, label: 'Earth' },
  { value: 2.53, label: 'Jupiter' },
];
const LIMIT = 900;
export default function Physics() {
  const { active, visible } = useWindow();
  const cv = useRef<HTMLCanvasElement>(null);
  const size = useCanvasSize(cv);
  const [tool, setTool] = useState<Tool>('move');
  const [run, setRun] = useState(true);
  const [g, setG] = useState(1);
  const [bounce, setBounce] = useState(0.45);
  const [scene, setScene] = useState('Tower');
  const world = useRef<World>(emptyWorld());
  const hold = useRef<{ i: number; x: number; y: number } | null>(null);
  const lag = useRef(0);
  const [count, setCount] = useState(0);
  const ready = size.w > 0 && size.h > 0;
  const build = (name: string) => {
    const w = emptyWorld();
    if (name && size.w) SCENES[name](w, size.w, size.h);
    w.g = g * 1200;
    // Let the heavy ball stretch its rope before anyone sees it.
    if (name === 'Tower')
      for (let i = 0; i < 600; i++) {
        step(w, size.w, size.h, null);
        for (const p of w.p) {
          p.px += (p.x - p.px) * 0.15;
          p.py += (p.y - p.py) * 0.15;
        }
      }
    w.bounce = name === 'Cradle' ? 0.98 : bounce;
    world.current = w;
    hold.current = null;
    setCount(w.p.length);
    setScene(name);
  };
  useEffect(() => {
    if (ready) build(scene);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only once the size is known
  }, [ready]);
  useEffect(() => {
    world.current.g = g * 1200;
    world.current.bounce = bounce;
  }, [g, bounce]);
  useFrame((dt) => {
    const w = world.current;
    const c = cv.current?.getContext('2d');
    if (!c || !size.w) return;
    if (run) {
      lag.current = Math.min(lag.current + dt, STEP * 5);
      while (lag.current >= STEP) {
        step(w, size.w, size.h, hold.current);
        lag.current -= STEP;
      }
    }
    if (c.canvas.width !== size.w * size.dpr || c.canvas.height !== size.h * size.dpr) {
      c.canvas.width = size.w * size.dpr;
      c.canvas.height = size.h * size.dpr;
    }
    c.setTransform(size.dpr, 0, 0, size.dpr, 0, 0);
    c.clearRect(0, 0, size.w, size.h);
    const inShape = new Set(
      w.shapes.flatMap((s) => w.p.flatMap((p, i) => (p.g === w.p[s.pts[0]].g ? [i] : []))),
    );
    c.lineCap = 'round';
    c.lineWidth = 3;
    for (const s of w.s) {
      if (!s.show) continue;
      const a = w.p[s.a];
      c.strokeStyle = a.r > 20 ? '#8a98a0' : a.c;
      c.beginPath();
      c.moveTo(a.x, a.y);
      c.lineTo(w.p[s.b].x, w.p[s.b].y);
      c.stroke();
    }
    for (const s of w.shapes) {
      const m = s.pts.reduce((q, k) => [q[0] + w.p[k].x / 4, q[1] + w.p[k].y / 4], [0, 0]);
      // The corners are circle centres; the box reaches one radius further out.
      const k = 1.5;
      c.fillStyle = s.c;
      c.beginPath();
      for (const i of s.pts) c.lineTo(m[0] + (w.p[i].x - m[0]) * k, m[1] + (w.p[i].y - m[1]) * k);
      c.fill();
    }
    for (let i = 0; i < w.p.length; i++) {
      const p = w.p[i];
      if (inShape.has(i) || (p.r < 5 && !p.pin)) continue;
      c.fillStyle = p.c;
      c.beginPath();
      c.arc(p.x, p.y, p.r, 0, 7);
      c.fill();
      if (p.r > 10) {
        c.fillStyle = 'rgb(255 255 255 / .28)';
        c.beginPath();
        c.arc(p.x - p.r * 0.3, p.y - p.r * 0.35, p.r * 0.28, 0, 7);
        c.fill();
      }
      if (p.pin) {
        c.fillStyle = '#1c2f36';
        c.beginPath();
        c.arc(p.x, p.y, 4, 0, 7);
        c.fill();
      }
    }
  }, visible);
  const at = (e: React.PointerEvent) => {
    const r = cv.current!.getBoundingClientRect();
    return { x: ((e.clientX - r.left) * size.w) / r.width, y: ((e.clientY - r.top) * size.h) / r.height };
  };
  const nearest = (x: number, y: number, reach = 24) => {
    let best = -1;
    let d = reach;
    world.current.p.forEach((p, i) => {
      const k = Math.hypot(p.x - x, p.y - y) - p.r;
      if (k < d) {
        d = k;
        best = i;
      }
    });
    return best;
  };
  const make = (t: Tool, x: number, y: number) => {
    const w = world.current;
    if (w.p.length > LIMIT) return;
    if (t === 'ball') add(w, x, y, 10 + ((w.p.length * 7) % 18));
    if (t === 'box') box(w, x, y, 46, COLORS[w.shapes.length % 6]);
    if (t === 'rope') rope(w, x, y, 10);
    setCount(w.p.length);
  };
  const down = (e: React.PointerEvent) => {
    const { x, y } = at(e);
    e.currentTarget.setPointerCapture(e.pointerId);
    const i = nearest(x, y);
    if (tool === 'move') hold.current = i < 0 || world.current.p[i].pin ? null : { i, x, y };
    else if (tool === 'pin') {
      if (i >= 0) world.current.p[i].pin = !world.current.p[i].pin;
    } else if (tool === 'erase') {
      if (i >= 0) removeBody(world.current, i);
      setCount(world.current.p.length);
    } else make(tool, x, y);
  };
  return (
    <div className="flex h-full flex-col">
      <Toolbar>
        <Button
          icon={run ? <Pause size={16} /> : <Play size={16} />}
          aria-label={run ? 'Pause' : 'Run'}
          title={run ? 'Pause' : 'Run'}
          onClick={() => setRun(!run)}
        />
        <div className="flex gap-1" role="group" aria-label="Tools">
          {TOOLS.map(([id, name, Icon]) => (
            <Button
              key={id}
              pressed={tool === id}
              tone="ghost"
              icon={<Icon size={16} />}
              aria-label={name}
              title={name}
              onClick={() => setTool(id)}
            />
          ))}
        </div>
        <span className="flex-1" />
        <select
          className="field w-auto!"
          aria-label="Scene"
          value={scene}
          onChange={(e) => build(e.target.value)}
        >
          {Object.keys(SCENES).map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
          <option value="">Empty</option>
        </select>
        <Button
          icon={<Trash2 size={16} />}
          aria-label="Start the scene again"
          title="Start the scene again"
          onClick={() => build(scene)}
        />
      </Toolbar>
      <div className="relative min-h-0 flex-1 overflow-hidden bg-[#eef3f1]">
        <canvas
          ref={cv}
          role="application"
          aria-label={`Physics sandbox, ${count === 1 ? '1 particle' : `${count} particles`}. Enter adds the chosen item in the middle.`}
          tabIndex={0}
          className={cx(
            'absolute inset-0 size-full touch-none',
            tool === 'move' ? 'cursor-grab' : 'cursor-crosshair',
          )}
          onPointerDown={down}
          onPointerMove={(e) => {
            const p = at(e);
            if (hold.current) Object.assign(hold.current, p);
            else if (tool === 'erase' && e.buttons) down(e);
          }}
          onPointerUp={() => (hold.current = null)}
          onPointerCancel={() => (hold.current = null)}
          onKeyDown={(e) => {
            if (!active) return;
            if (e.key === 'Enter') make(tool === 'box' || tool === 'rope' ? tool : 'ball', size.w / 2, 60);
            if (e.key === ' ') {
              e.preventDefault();
              setRun(!run);
            }
          }}
        />
      </div>
      <footer className="flex flex-none flex-wrap items-center gap-x-6 gap-y-2 border-t border-line bg-sunken px-3 py-2">
        <span className="flex items-center gap-2 text-sm">
          Gravity
          <Segmented label="Gravity" value={g} options={PLANETS} onChange={setG} />
        </span>
        <div className="min-w-44 flex-1">
          <Slider
            label="Bounce"
            min={0}
            max={0.95}
            step={0.05}
            value={bounce}
            onChange={setBounce}
            format={(v) => `${Math.round(v * 100)}%`}
          />
        </div>
      </footer>
    </div>
  );
}
