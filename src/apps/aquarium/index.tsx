// i18n: values
import { Fish as FishIcon, Lamp, Leaf, Maximize, Minus, Plus } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { cx, play, uid, useAppData, useCanvasSize, useFrame } from '@/os/sdk';
import { Button, Segmented, Toolbar } from '@/ui';

const KINDS = {
  goldfish: { name: 'Goldfish', a: '#ec7f3b', b: '#f7c28b', len: 1, tall: 0.52, speed: 1 },
  tang: { name: 'Blue tang', a: '#2f66b5', b: '#f2c53d', len: 1.1, tall: 0.62, speed: 1.2 },
  clown: { name: 'Clownfish', a: '#ee6b2f', b: '#fffaf0', len: 0.85, tall: 0.46, speed: 1.1 },
  neon: { name: 'Neon tetra', a: '#3bb7c9', b: '#d8432c', len: 0.5, tall: 0.24, speed: 1.6 },
  angel: { name: 'Angelfish', a: '#d9dde0', b: '#3b4348', len: 0.95, tall: 0.92, speed: 0.7 },
  puffer: { name: 'Puffer', a: '#d9b64a', b: '#fdf3d3', len: 0.8, tall: 0.72, speed: 0.6 },
  jelly: { name: 'Jellyfish', a: '#d98ab4', b: '#f4cfe0', len: 0.7, tall: 0.6, speed: 0.4 },
};
type KindId = keyof typeof KINDS;
interface Pet {
  id: string;
  kind: KindId;
  size: number;
}
interface Swimmer {
  x: number;
  y: number;
  vx: number;
  vy: number;
  tx: number;
  ty: number;
  dir: number;
  phase: number;
}
export default function Aquarium() {
  const [fish, setFish] = useAppData<Pet[]>('aquarium.fish', [
    { id: 'a', kind: 'goldfish', size: 1 },
    { id: 'b', kind: 'clown', size: 0.9 },
    { id: 'c', kind: 'tang', size: 1 },
    { id: 'd', kind: 'neon', size: 1 },
    { id: 'e', kind: 'neon', size: 1 },
    { id: 'f', kind: 'neon', size: 0.9 },
  ]);
  const [light, setLight] = useAppData<'day' | 'dusk' | 'night'>('aquarium.light', 'day');
  const [plants, setPlants] = useAppData('aquarium.plants', 7);
  const [panel, setPanel] = useState(false);
  const cv = useRef<HTMLCanvasElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const size = useCanvasSize(cv);
  const swim = useRef(new Map<string, Swimmer>());
  const food = useRef<{ x: number; y: number }[]>([]);
  const bubbles = useRef<{ x: number; y: number; r: number }[]>([]);
  const eaten = useRef<Record<string, number>>({});
  useEffect(() => {
    // Growth is saved now and then, not on every bite.
    const h = setInterval(() => {
      const e = eaten.current;
      if (!Object.keys(e).length) return;
      eaten.current = {};
      setFish((l) => l.map((f) => (e[f.id] ? { ...f, size: Math.min(1.7, f.size + e[f.id] * 0.02) } : f)));
    }, 2000);
    return () => clearInterval(h);
  }, [setFish]);
  useFrame((dt0, t) => {
    const c = cv.current?.getContext('2d');
    const { w, h, dpr } = size;
    if (!c || !w) return;
    const dt = Math.min(dt0, 0.05);
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    const [top, deep] = {
      day: ['#7cc7d8', '#1f6d8c'],
      dusk: ['#e0a07a', '#3b4a78'],
      night: ['#24406b', '#0d1a33'],
    }[light];
    const g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, top);
    g.addColorStop(1, deep);
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
    if (light !== 'night') {
      c.fillStyle = 'rgb(255 255 255 / .06)';
      for (let i = 0; i < 5; i++) {
        const x = w * (0.1 + i * 0.2) + Math.sin(t * 0.3 + i) * 30;
        c.beginPath();
        c.moveTo(x, 0);
        c.lineTo(x + 40, 0);
        c.lineTo(x - 40, h);
        c.lineTo(x - 150, h);
        c.fill();
      }
    }
    const sand = h * 0.88;
    const u = Math.max(26, Math.min(64, Math.min(w, h) * 0.12));
    const weed = (i: number, back: boolean) => {
      const x = ((i * 0.618 + 0.07) % 1) * w;
      const tall = u * (1.7 + ((i * 37) % 10) / 5);
      c.strokeStyle = back ? 'rgb(24 84 82 / .7)' : ['#3f8f5f', '#5aa65a', '#2f7d6a'][i % 3];
      c.lineWidth = u * 0.13;
      c.lineCap = 'round';
      for (let k = -1; k <= 1; k++) {
        c.beginPath();
        c.moveTo(x + k * u * 0.22, h);
        for (let s = 1; s <= 8; s++) {
          const f = s / 8;
          c.lineTo(
            x + k * u * (0.22 + f * 0.25) + Math.sin(t * 1.1 + i + f * 3.2) * f * u * 0.32,
            h - tall * f * (k ? 0.72 : 1),
          );
        }
        c.stroke();
      }
    };
    for (let i = 0; i < plants; i += 2) weed(i, true);
    c.fillStyle = light === 'night' ? '#51607a' : '#e3cc94';
    c.beginPath();
    c.moveTo(0, h);
    for (let x = 0; x <= w + 20; x += 20)
      c.lineTo(x, sand + Math.sin(x * 0.012) * 7 + Math.sin(x * 0.031) * 3);
    c.lineTo(w, h);
    c.fill();
    // A small stone arch.
    c.fillStyle = light === 'night' ? '#35425c' : '#8b8f87';
    c.beginPath();
    c.arc(w * 0.74, sand + 8, u * 1.05, Math.PI, 0);
    c.arc(w * 0.74, sand + 8, u * 0.58, 0, Math.PI, true);
    c.fill();
    for (let i = 1; i < plants; i += 2) weed(i, false);
    const ids = new Set(fish.map((f) => f.id));
    for (const id of swim.current.keys()) if (!ids.has(id)) swim.current.delete(id);
    food.current = food.current.filter((p) => {
      p.y += 22 * dt;
      p.x += Math.sin(t * 3 + p.y * 0.05) * 8 * dt;
      return p.y < sand + 6;
    });
    c.fillStyle = '#a8552c';
    for (const p of food.current) {
      c.beginPath();
      c.arc(p.x, p.y, 2.6, 0, 7);
      c.fill();
    }
    for (const f of [...fish].sort((a, b) => a.size - b.size)) {
      const k = KINDS[f.kind];
      let s = swim.current.get(f.id);
      if (!s)
        swim.current.set(
          f.id,
          (s = {
            x: Math.random() * w,
            y: h * (0.2 + Math.random() * 0.5),
            vx: 0,
            vy: 0,
            tx: Math.random() * w,
            ty: h * 0.4,
            dir: 1,
            phase: Math.random() * 6,
          }),
        );
      const L = u * k.len * f.size;
      let near: { x: number; y: number } | null = null;
      if (f.kind !== 'jelly')
        for (const p of food.current)
          if (!near || Math.hypot(p.x - s.x, p.y - s.y) < Math.hypot(near.x - s.x, near.y - s.y)) near = p;
      if (near) {
        s.tx = near.x;
        s.ty = near.y;
        if (Math.hypot(near.x - s.x, near.y - s.y) < L * 0.5) {
          food.current.splice(food.current.indexOf(near), 1);
          eaten.current[f.id] = (eaten.current[f.id] ?? 0) + 1;
        }
      } else if (Math.hypot(s.tx - s.x, s.ty - s.y) < L || Math.random() < dt * 0.12) {
        // Small fish pick targets near one another, which looks like a school.
        const mate = f.kind === 'neon' ? fish.find((q) => q.kind === 'neon' && q.id !== f.id) : undefined;
        const m = mate && swim.current.get(mate.id);
        s.tx = m && Math.random() < 0.7 ? m.tx + (Math.random() - 0.5) * u * 2 : Math.random() * w;
        s.ty = m && Math.random() < 0.7 ? m.ty + (Math.random() - 0.5) * u : h * (0.1 + Math.random() * 0.68);
      }
      const d = Math.hypot(s.tx - s.x, s.ty - s.y) || 1;
      const v = u * 0.75 * k.speed * (near ? 2.6 : 1) * (light === 'night' ? 0.55 : 1);
      s.vx += (((s.tx - s.x) / d) * v - s.vx) * dt * 1.6;
      s.vy += (((s.ty - s.y) / d) * v * 0.7 - s.vy) * dt * 1.6;
      s.x = Math.max(L * 0.4, Math.min(w - L * 0.4, s.x + s.vx * dt));
      s.y = Math.max(L * 0.4, Math.min(sand - L * 0.2, s.y + s.vy * dt));
      s.phase += dt * (3 + (Math.hypot(s.vx, s.vy) / u) * 6);
      if (Math.abs(s.vx) > 3) s.dir += (Math.sign(s.vx) - s.dir) * Math.min(1, dt * 6);
      c.save();
      c.translate(s.x, s.y);
      if (f.kind === 'jelly') {
        const p = Math.sin(s.phase * 0.7) * 0.08;
        c.scale(L * (1 + p), L * (1 - p));
        c.globalAlpha = 0.82;
        c.strokeStyle = k.b;
        c.lineWidth = 0.05;
        for (let i = -2; i <= 2; i++) {
          c.beginPath();
          c.moveTo(i * 0.17, 0);
          for (let y = 1; y < 7; y++) c.lineTo(i * 0.17 + Math.sin(s.phase + y + i) * 0.07, y * 0.15);
          c.stroke();
        }
        c.fillStyle = k.a;
        c.beginPath();
        c.arc(0, 0, 0.5, Math.PI, 0);
        c.quadraticCurveTo(0.25, 0.14, 0, 0.04);
        c.quadraticCurveTo(-0.25, 0.14, -0.5, 0);
        c.fill();
      } else {
        c.rotate(
          Math.max(-0.4, Math.min(0.4, Math.atan2(s.vy, Math.abs(s.vx) + 12))) * Math.sign(s.dir || 1),
        );
        c.scale(L * (Math.abs(s.dir) < 0.18 ? 0.18 * Math.sign(s.dir || 1) : s.dir), L);
        const wag = Math.sin(s.phase * 2) * 0.12;
        const H = k.tall / 2;
        c.fillStyle = f.kind === 'tang' || f.kind === 'neon' ? k.b : k.a;
        c.beginPath();
        c.moveTo(-0.36, 0);
        c.lineTo(-0.66 + Math.abs(wag) * 0.4, -H * 0.8 + wag);
        c.lineTo(-0.55, wag * 0.5);
        c.lineTo(-0.66 + Math.abs(wag) * 0.4, H * 0.8 + wag);
        c.fill();
        c.fillStyle = k.a;
        if (f.kind === 'angel') {
          c.beginPath();
          c.moveTo(0.1, -H * 0.5);
          c.lineTo(-0.3, -H * 1.5);
          c.lineTo(-0.2, 0);
          c.lineTo(-0.3, H * 1.5);
          c.lineTo(0.1, H * 0.5);
          c.fill();
        } else {
          c.beginPath();
          c.moveTo(0.15, -H * 0.7);
          c.quadraticCurveTo(-0.1, -H * 1.55, -0.28, -H * 0.5);
          c.fill();
        }
        c.beginPath();
        c.moveTo(0.48, 0);
        c.quadraticCurveTo(0.2, -H * 1.35, -0.42, -0.05);
        c.lineTo(-0.42, 0.05);
        c.quadraticCurveTo(0.2, H * 1.35, 0.48, 0);
        c.fill();
        c.save();
        c.clip();
        c.fillStyle = k.b;
        if (f.kind === 'clown') for (const x of [0.2, -0.08, -0.34]) c.fillRect(x - 0.045, -1, 0.09, 2);
        else if (f.kind === 'angel') for (const x of [0.22, -0.02, -0.26]) c.fillRect(x - 0.03, -1, 0.06, 2);
        else if (f.kind === 'neon') c.fillRect(-0.5, 0.01, 0.62, 0.2);
        else if (f.kind === 'tang') ((c.fillStyle = '#15305e'), c.fillRect(-0.3, -0.1, 0.42, 0.07));
        else c.fillRect(-0.6, H * 0.28, 1.2, 1);
        c.restore();
        c.fillStyle = k.b;
        c.globalAlpha = 0.85;
        c.beginPath();
        c.ellipse(0.02, H * 0.25, 0.12, 0.055, 0.6 + wag * 3, 0, 7);
        c.fill();
        c.globalAlpha = 1;
        c.fillStyle = '#fff';
        c.beginPath();
        c.arc(0.31, -0.05, 0.058, 0, 7);
        c.fill();
        c.fillStyle = '#14181b';
        c.beginPath();
        c.arc(0.325, -0.05, 0.034, 0, 7);
        c.fill();
      }
      c.restore();
    }
    if (Math.random() < dt * 2.4)
      bubbles.current.push({ x: w * 0.74 + (Math.random() - 0.5) * u, y: sand, r: 1.5 + Math.random() * 4 });
    c.strokeStyle = 'rgb(255 255 255 / .55)';
    c.lineWidth = 1.2;
    bubbles.current = bubbles.current.filter((b) => {
      b.y -= (30 + b.r * 9) * dt;
      b.x += Math.sin(t * 3 + b.r * 5) * 12 * dt;
      c.beginPath();
      c.arc(b.x, b.y, b.r, 0, 7);
      c.stroke();
      return b.y > -5;
    });
  });
  const feed = (x: number, y: number) => {
    for (let i = 0; i < 5; i++)
      food.current.push({ x: x + (Math.random() - 0.5) * 50, y: y + (Math.random() - 0.5) * 16 });
    food.current = food.current.slice(-60);
    play('tap');
  };
  const count = (k: KindId) => fish.filter((f) => f.kind === k).length;
  return (
    <div ref={root} className="flex h-full flex-col">
      <Toolbar>
        <Button icon={<FishIcon size={16} />} pressed={panel} onClick={() => setPanel(!panel)}>
          Fish ({fish.length})
        </Button>
        <Button onClick={() => feed(size.w * (0.2 + Math.random() * 0.6), 20)}>Feed</Button>
        <Button
          aria-label="Fewer plants"
          icon={<Leaf size={13} />}
          disabled={!plants}
          onClick={() => setPlants(Math.max(0, plants - 1))}
        />
        <Button
          aria-label="More plants"
          icon={<Leaf size={17} />}
          disabled={plants > 23}
          onClick={() => setPlants(plants + 1)}
        />
        <span className="flex-1" />
        <Lamp size={15} className="shrink-0 text-muted" aria-hidden />
        <Segmented
          label="Light"
          value={light}
          onChange={setLight}
          options={[
            { value: 'day', label: 'Day' },
            { value: 'dusk', label: 'Dusk' },
            { value: 'night', label: 'Night' },
          ]}
        />
        <Button
          aria-label="Full screen"
          icon={<Maximize size={16} />}
          onClick={() => void cv.current?.parentElement?.requestFullscreen?.()}
        />
      </Toolbar>
      <div className="relative min-h-0 flex-1 overflow-hidden">
        <canvas
          ref={cv}
          width={size.w * size.dpr}
          height={size.h * size.dpr}
          role="img"
          aria-label={`Aquarium with ${fish.length} fish. Click the water to feed them.`}
          className="absolute inset-0 size-full cursor-pointer"
          onPointerDown={(e) => {
            const r = e.currentTarget.getBoundingClientRect();
            feed(e.clientX - r.left, e.clientY - r.top);
          }}
        />
        {panel && (
          <div className="anim-pop panel absolute top-3 left-3 w-60 p-2 shadow-pop">
            {(Object.keys(KINDS) as KindId[]).map((k) => (
              <div key={k} className="flex h-10 items-center gap-2 px-1.5">
                <span
                  className="size-4 rounded-full border-4"
                  style={{ background: KINDS[k].b, borderColor: KINDS[k].a }}
                />
                <span className="flex-1">{KINDS[k].name}</span>
                <Button
                  aria-label={`Remove a ${KINDS[k].name}`}
                  disabled={!count(k)}
                  icon={<Minus size={14} />}
                  onClick={() =>
                    setFish((l) => {
                      const i = l.findLastIndex((f) => f.kind === k);
                      return l.filter((_, n) => n !== i);
                    })
                  }
                />
                <span className={cx('w-5 text-center tabular-nums', !count(k) && 'text-muted')}>
                  {count(k)}
                </span>
                <Button
                  aria-label={`Add a ${KINDS[k].name}`}
                  disabled={fish.length > 39}
                  icon={<Plus size={14} />}
                  onClick={() => setFish((l) => [...l, { id: uid(), kind: k, size: 0.7 }])}
                />
              </div>
            ))}
            <p className="px-1.5 pt-1 text-xs text-muted">
              Click the water to feed them. Fish that eat grow.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
