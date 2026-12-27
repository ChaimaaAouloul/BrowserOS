// i18n: values
import { ChevronLeft, ChevronRight, Pause, Play } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { cx, fromDayKey, dayKey, useAppData, useCanvasSize, useFrame } from '@/os/sdk';
import { Button, Segmented, Switch, Toolbar } from '@/ui';
import { PLANETS, position } from './planets';

const SPEEDS = { Live: 1 / 86400, '1 day': 1, '1 week': 7, '1 month': 30, '1 year': 365.25 };
type Speed = keyof typeof SPEEDS;
const STARS = Array.from(
  { length: 260 },
  (_, i) => [((i * 7919) % 1000) / 1000, ((i * 104729) % 997) / 997, 0.4 + ((i * 31) % 10) / 8] as const,
);
export default function SolarSystem() {
  const [speed, setSpeed] = useState<Speed>('1 week');
  const [run, setRun] = useState(true);
  const [real, setReal] = useAppData('solar-system.real', false);
  const [names, setNames] = useAppData('solar-system.names', true);
  const [sel, setSel] = useState<string | null>('earth');
  const time = useRef(Date.now());
  const [shown, setShown] = useState(() => new Date());
  const cv = useRef<HTMLCanvasElement>(null);
  const size = useCanvasSize(cv);
  const cam = useRef({ spin: 0.5, tilt: 0.95, zoom: 1 });
  const drag = useRef<{
    x: number;
    y: number;
    moved: boolean;
    pts: Map<number, [number, number]>;
    gap: number;
  } | null>(null);
  const spots = useRef<Record<string, [number, number, number]>>({});
  const last = useRef(0);
  const orbits = useMemo(
    () => PLANETS.map((p) => Array.from({ length: 129 }, (_, i) => position(p, Date.now(), i / 128 - 0.5))),
    [],
  );
  useFrame((dt, t) => {
    const c = cv.current?.getContext('2d');
    const { w, h, dpr } = size;
    if (!c || !w) return;
    if (run) time.current += dt * SPEEDS[speed] * 864e5;
    // The orbit data is good for 1800 to 2050.
    if (time.current > Date.UTC(2050, 0, 1)) time.current = Date.UTC(2050, 0, 1);
    if (t - last.current > 0.2) ((last.current = t), setShown(new Date(time.current)));
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.fillStyle = '#10151f';
    c.fillRect(0, 0, w, h);
    const v = cam.current;
    for (const [x, y, r] of STARS) {
      c.fillStyle = `rgb(255 250 235 / ${0.25 + r * 0.3})`;
      c.fillRect(((((x + v.spin * 0.12) % 1) + 1) % 1) * w, y * h, r, r);
    }
    const R = Math.min(w * 0.48, h * 0.62) * v.zoom;
    const [cs, ss, ct, st] = [Math.cos(v.spin), Math.sin(v.spin), Math.cos(v.tilt), Math.sin(v.tilt)];
    const put = ([x, y, z]: number[]): [number, number, number] => {
      const d = Math.hypot(x, y, z) || 1;
      // The even view keeps directions true and compresses distances.
      const k = (real ? d / 30.4 : (d / 30.4) ** 0.42) / d;
      const [X, Y, Z] = [(x * cs - y * ss) * k, (x * ss + y * cs) * k, z * k];
      return [w / 2 + X * R, h / 2 - (Y * ct + Z * st) * R, Y * st - Z * ct];
    };
    c.lineWidth = 1;
    PLANETS.forEach((p, i) => {
      c.beginPath();
      orbits[i].forEach((o, k) => {
        const [x, y] = put(o);
        if (k) c.lineTo(x, y);
        else c.moveTo(x, y);
      });
      c.strokeStyle = p.id === sel ? '#f2c14e' : 'rgb(190 205 225 / .28)';
      c.stroke();
    });
    const sunR = Math.max(5, (real ? 0.012 : 0.034) * R);
    const bodies = PLANETS.map((p) => ({ p, at: put(position(p, time.current)) })).sort(
      (a, b) => b.at[2] - a.at[2],
    );
    const sun = () => {
      c.fillStyle = 'rgb(246 184 74 / .22)';
      c.beginPath();
      c.arc(w / 2, h / 2, sunR * 1.6, 0, 7);
      c.fill();
      c.fillStyle = '#f8c65a';
      c.beginPath();
      c.arc(w / 2, h / 2, sunR, 0, 7);
      c.fill();
    };
    let lit = false;
    spots.current = {};
    for (const { p, at } of bodies) {
      if (!lit && at[2] < 0) ((lit = true), sun());
      const r = Math.max(2.5, (0.006 + (p.radius / 69911) ** 0.45 * 0.017) * R * (real ? 0.5 : 1));
      const [x, y] = at;
      spots.current[p.id] = [x, y, r];
      if (p.id === 'saturn') {
        c.strokeStyle = '#cbb586';
        c.lineWidth = r * 0.42;
        c.beginPath();
        c.ellipse(x, y, r * 1.85, r * 1.85 * Math.max(0.18, ct * 0.75), -0.3, Math.PI, 0);
        c.stroke();
      }
      c.save();
      c.beginPath();
      c.arc(x, y, r, 0, 7);
      c.clip();
      c.fillStyle = p.color;
      c.fillRect(x - r, y - r, r * 2, r * 2);
      if (p.id === 'jupiter' || p.id === 'saturn') {
        c.fillStyle = 'rgb(120 70 40 / .3)';
        for (const b of [-0.55, -0.1, 0.4]) c.fillRect(x - r, y + b * r, r * 2, r * 0.2);
      }
      if (p.id === 'earth') {
        c.fillStyle = '#7fb36b';
        c.beginPath();
        c.ellipse(x - r * 0.3, y - r * 0.2, r * 0.4, r * 0.55, 0.4, 0, 7);
        c.ellipse(x + r * 0.5, y + r * 0.35, r * 0.3, r * 0.35, 0, 0, 7);
        c.fill();
      }
      // Night side, away from the Sun.
      const a = Math.atan2(y - h / 2, x - w / 2);
      c.fillStyle = 'rgb(8 12 22 / .55)';
      c.beginPath();
      c.arc(x + Math.cos(a) * r * 1.05, y + Math.sin(a) * r * 1.05, r * 1.15, 0, 7);
      c.fill();
      c.restore();
      if (p.id === 'saturn') {
        c.strokeStyle = '#e4d1a2';
        c.lineWidth = r * 0.42;
        c.beginPath();
        c.ellipse(x, y, r * 1.85, r * 1.85 * Math.max(0.18, ct * 0.75), -0.3, 0, Math.PI);
        c.stroke();
      }
      if (p.id === sel) {
        c.strokeStyle = '#f2c14e';
        c.lineWidth = 1.5;
        c.beginPath();
        c.arc(x, y, r + 6, 0, 7);
        c.stroke();
      }
      if (names || p.id === sel) {
        c.font = '500 12px system-ui';
        c.textAlign = 'center';
        c.fillStyle = p.id === sel ? '#f7dc9a' : '#c4cedb';
        c.fillText(p.name, x, y + r + 17);
      }
    }
    if (!lit) sun();
  });
  const zoom = (f: number) => (cam.current.zoom = Math.max(0.6, Math.min(40, cam.current.zoom * f)));
  const i = PLANETS.findIndex((p) => p.id === sel);
  const p = PLANETS[i];
  const dist = p && Math.hypot(...position(p, shown.getTime()));
  const earth = position(PLANETS[2], shown.getTime());
  const away = p && Math.hypot(...position(p, shown.getTime()).map((v, k) => v - earth[k]));
  return (
    <div className="flex h-full flex-col">
      <Toolbar>
        <Button
          aria-label={run ? 'Pause' : 'Play'}
          icon={run ? <Pause size={16} /> : <Play size={16} />}
          onClick={() => setRun(!run)}
        />
        <Segmented<Speed>
          label="Time per second"
          value={speed}
          onChange={setSpeed}
          options={Object.keys(SPEEDS) as Speed[]}
        />
        <input
          type="date"
          aria-label="Date"
          className="field shrink-0"
          min="1800-01-01"
          max="2049-12-31"
          value={dayKey(shown)}
          onChange={(e) => {
            const d = fromDayKey(e.target.value);
            if (e.target.validity.valid && Number.isFinite(d.getTime()))
              ((time.current = d.getTime()), setShown(d));
          }}
        />
        <Button onClick={() => ((time.current = Date.now()), setShown(new Date()))}>Today</Button>
        <span className="flex-1" />
        <span className="flex shrink-0 gap-4 whitespace-nowrap">
          <Switch label="Real distances" checked={real} onChange={setReal} />
          <Switch label="Names" checked={names} onChange={setNames} />
        </span>
      </Toolbar>
      <div className="flex min-h-0 flex-1 flex-col @2xl:flex-row">
        <div className="relative min-h-0 min-w-0 flex-1">
          <canvas
            ref={cv}
            width={size.w * size.dpr}
            height={size.h * size.dpr}
            role="img"
            aria-label={`The solar system on ${shown.toLocaleDateString(undefined, { dateStyle: 'long' })}`}
            className="absolute inset-0 size-full cursor-grab touch-none"
            onWheel={(e) => zoom(Math.exp(-e.deltaY * 0.0015))}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              drag.current ??= { x: e.clientX, y: e.clientY, moved: false, pts: new Map(), gap: 0 };
              drag.current.pts.set(e.pointerId, [e.clientX, e.clientY]);
            }}
            onPointerMove={(e) => {
              const d = drag.current;
              if (!d) return;
              d.pts.set(e.pointerId, [e.clientX, e.clientY]);
              if (d.pts.size > 1) {
                const [a, b] = [...d.pts.values()];
                const gap = Math.hypot(a[0] - b[0], a[1] - b[1]);
                if (d.gap) zoom(gap / d.gap);
                d.gap = gap;
                d.moved = true;
                return;
              }
              if (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 5) return;
              d.moved = true;
              cam.current.spin += (e.clientX - d.x) * 0.006;
              cam.current.tilt = Math.max(0, Math.min(1.45, cam.current.tilt - (e.clientY - d.y) * 0.005));
              d.x = e.clientX;
              d.y = e.clientY;
            }}
            onPointerUp={(e) => {
              const d = drag.current;
              d?.pts.delete(e.pointerId);
              if (d) d.gap = 0;
              if (d?.pts.size) return;
              drag.current = null;
              if (!d || d.moved) return;
              const r = e.currentTarget.getBoundingClientRect();
              const [x, y] = [e.clientX - r.left, e.clientY - r.top];
              const hit = Object.entries(spots.current).sort(
                (a, b) => Math.hypot(a[1][0] - x, a[1][1] - y) - Math.hypot(b[1][0] - x, b[1][1] - y),
              )[0];
              setSel(hit && Math.hypot(hit[1][0] - x, hit[1][1] - y) < hit[1][2] + 18 ? hit[0] : null);
            }}
            onPointerCancel={() => (drag.current = null)}
          />
          <p className="pointer-events-none absolute bottom-3 start-4 text-sm text-[#c4cedb] tabular-nums">
            {shown.toLocaleDateString('en', { day: 'numeric', month: 'long', year: 'numeric' })}
          </p>
        </div>
        {p && (
          <aside
            className="flex-none overflow-y-auto border-line bg-sunken p-4 @max-2xl:max-h-[42%] @max-2xl:border-t @2xl:w-64 @2xl:border-s"
            tabIndex={-1}
          >
            <div className="mb-3 flex items-center gap-1">
              <span className="me-1 size-6 rounded-full" style={{ background: p.color }} />
              <h2 className="flex-1 text-xl font-bold">{p.name}</h2>
              <Button
                aria-label="Previous planet"
                icon={<ChevronLeft size={16} />}
                onClick={() => setSel(PLANETS[(i + 7) % 8].id)}
              />
              <Button
                aria-label="Next planet"
                icon={<ChevronRight size={16} />}
                onClick={() => setSel(PLANETS[(i + 1) % 8].id)}
              />
            </div>
            <p className="mb-4 leading-relaxed">{p.text}</p>
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
              {[
                ['Radius', `${p.radius.toLocaleString('en')} km`],
                ['Day', p.day],
                ['Year', p.year],
                ['Known moons', p.moons],
                ['Temperature', p.temp],
                ['Gravity', `${p.gravity.toLocaleString(undefined)} m/s²`],
                ['From the Sun', `${dist.toLocaleString(undefined, { maximumFractionDigits: 2 })} AU`],
                ...(p.id === 'earth'
                  ? []
                  : [['From Earth', `${Math.round(away * 149.6).toLocaleString('en')} million km`]]),
                ['Sunlight takes', `${Math.round((dist * 499) / 60)} min`],
              ].map(([k, v]) => (
                <div key={k} className={cx('col-span-2 grid grid-cols-subgrid')}>
                  <dt className="text-muted">{k}</dt>
                  <dd className="tabular-nums">{v}</dd>
                </div>
              ))}
            </dl>
          </aside>
        )}
      </div>
    </div>
  );
}
