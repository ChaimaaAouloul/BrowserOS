// i18n: list
import { tr } from '@/i18n';
import {
  geoDistance,
  geoGraticule10,
  geoNaturalEarth1,
  geoOrthographic,
  geoPath,
  type GeoPermissibleObjects,
} from 'd3-geo';
import { Globe2, Map as MapIcon, Minus, Plus, Shuffle } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { feature } from 'topojson-client';
import type { GeometryCollection, Topology } from 'topojson-specification';
import { submitScore } from '@/os/achievements';
import { cx, play, shuffle, useAppData, useCanvasSize, useFrame } from '@/os/sdk';
import { COUNTRIES, type Country } from '@/data/countries';
import { Button, Segmented, Toolbar } from '@/ui';

type Shape = GeoPermissibleObjects & { id?: string | number; properties: { name: string } };
const BY_ID = new Map(COUNTRIES.map((c) => [c.id, c]));
const BY_C3 = new Map(COUNTRIES.map((c) => [c.c3, c]));
const LAND: Record<string, string> = {
  Africa: '#e3a95c',
  Americas: '#7fb38a',
  Asia: '#dd8a6a',
  Europe: '#8aa7c9',
  Oceania: '#c79ac0',
  Antarctic: '#e9eef0',
};
const shapes = (t: unknown) => {
  const topo = t as Topology<{ countries: GeometryCollection<{ name: string }> }>;
  return feature(topo, topo.objects.countries).features as unknown as Shape[];
};
const ROUNDS = 10;
type Mode = 'explore' | 'find' | 'flags' | 'capitals';
interface Quiz {
  list: Country[];
  options: Country[][];
  at: number;
  score: number;
  answer: Country | null;
}
const GRID = geoGraticule10();
const isKnown = (s: Shape) => BY_ID.get(String(s.id)) ?? BY_ID.get(s.properties.name);
function newQuiz(find: boolean): Quiz {
  // On the globe, ask only for countries large enough to hit.
  const pool = shuffle(COUNTRIES.filter((c) => c.un && c.capital && (!find || c.area > 60000)));
  const list = pool.slice(0, ROUNDS);
  return {
    list,
    options: list.map((c) =>
      shuffle([c, ...shuffle(pool.filter((x) => x !== c && x.region === c.region)).slice(0, 3)]),
    ),
    at: 0,
    score: 0,
    answer: null,
  };
}
export default function World() {
  const [flat, setFlat] = useAppData('world.flat', false);
  const [mode, setMode] = useState<Mode>('explore');
  const [low, setLow] = useState<Shape[]>([]);
  const [high, setHigh] = useState<Shape[]>([]);
  const [flags, setFlags] = useState<Record<string, string>>({});
  const [sel, setSel] = useState<Country | null>(null);
  const [q, setQ] = useState('');
  const [list, setList] = useState(true);
  const [quiz, setQuiz] = useState<Quiz | null>(null);
  const cv = useRef<HTMLCanvasElement>(null);
  const size = useCanvasSize(cv);
  const view = useRef({
    lon: 10,
    lat: 20,
    zoom: 1,
    tx: 10,
    ty: 20,
    moving: 0,
    idle: true,
    turned: 0,
    wait: 0,
  });
  const drag = useRef<{
    x: number;
    y: number;
    moved: boolean;
    pts: Map<number, [number, number]>;
    gap: number;
  } | null>(null);
  const dirty = useRef(true);
  const [hover, setHover] = useState<string | null>(null);
  useEffect(() => {
    void import('world-atlas/countries-110m.json').then((m) => setLow(shapes(m.default)));
    void import('world-atlas/countries-50m.json').then((m) => setHigh(shapes(m.default)));
    void import('@/data/flags').then((m) => setFlags(m.FLAGS));
  }, []);
  const project = (w: number, h: number) => {
    const v = view.current;
    if (flat)
      return geoNaturalEarth1()
        .rotate([-v.lon, 0])
        .center([0, v.lat])
        .scale(Math.min(w / 5.6, h / 2.75) * v.zoom)
        .translate([w / 2, h / 2]);
    return geoOrthographic()
      .rotate([-v.lon, -v.lat])
      .scale((Math.min(w, h) / 2 - 14) * v.zoom)
      .translate([w / 2, h / 2])
      .clipAngle(90);
  };
  const goTo = (c: Country) => {
    view.current.tx = c.at[1];
    view.current.ty = Math.max(-75, Math.min(75, c.at[0]));
    view.current.idle = false;
    if (view.current.zoom < 1.8 && c.area < 400000) view.current.zoom = 2.4;
    dirty.current = true;
  };
  const choose = (c: Country | null) => {
    setSel(c);
    if (c) goTo(c);
  };
  const target = quiz && !quiz.answer ? null : quiz?.list[quiz.at];
  useEffect(() => {
    dirty.current = true;
  }, [low, high, sel, flat, size, hover, quiz, mode]);
  useFrame((dt) => {
    const v = view.current;
    const c = cv.current?.getContext('2d');
    const { w, h, dpr } = size;
    if (!c || !w || !low.length) return;
    const turning = v.idle && mode === 'explore' && !flat && !drag.current;
    if (turning) {
      // A slow turn to say hello, thirty times a second; then the globe rests, and so does the battery.
      v.wait += dt;
      v.turned += dt;
      if (v.turned > 15) v.idle = false;
      if (v.wait >= 0.032) {
        v.tx = v.lon = v.lon + v.wait * 4;
        v.wait = 0;
        dirty.current = true;
      }
    }
    const dl = ((((v.tx - v.lon + 540) % 360) + 360) % 360) - 180;
    if (Math.abs(dl) + Math.abs(v.ty - v.lat) > 0.05) {
      const k = Math.min(1, dt * 7);
      v.lon += dl * k;
      v.lat += (v.ty - v.lat) * k;
      v.moving = 0.15;
      dirty.current = true;
    }
    if (v.moving > 0 && (v.moving -= dt) <= 0) dirty.current = true;
    if (!dirty.current) return;
    dirty.current = false;
    if (c.canvas.width !== Math.round(w * dpr) || c.canvas.height !== Math.round(h * dpr)) {
      c.canvas.width = Math.round(w * dpr);
      c.canvas.height = Math.round(h * dpr);
    }
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, w, h);
    const p = project(w, h);
    // Fewer points while it moves: nobody sees the difference.
    if (turning) p.precision(3);
    const path = geoPath(p, c);
    c.beginPath();
    path({ type: 'Sphere' });
    c.fillStyle = '#bcdde6';
    c.fill();
    c.beginPath();
    path(GRID);
    c.strokeStyle = 'rgb(255 255 255 / .45)';
    c.lineWidth = 0.7;
    c.stroke();
    // The detailed coastlines are drawn once the globe stands still.
    const set = high.length && v.moving <= 0 && !(v.idle && turning) ? high : low;
    c.lineWidth = 0.7;
    c.strokeStyle = '#fbf7ec';
    c.lineJoin = 'round';
    // While it turns, countries of one colour are drawn in one go.
    const plain = set === low && !sel && !target && !hover && !quiz?.answer;
    if (plain)
      for (const [region, all] of Map.groupBy(set, (s) => isKnown(s)?.region ?? '')) {
        c.beginPath();
        for (const s of all) path(s);
        c.fillStyle = LAND[region] ?? '#cfcdbf';
        c.fill();
        c.stroke();
      }
    for (const s of plain ? [] : set) {
      const k = isKnown(s);
      c.beginPath();
      path(s);
      const on = k && (k === sel || k === target);
      c.fillStyle = on
        ? '#c5382b'
        : k && quiz?.answer === k
          ? '#6d7579'
          : (LAND[k?.region ?? ''] ?? '#cfcdbf');
      if (hover && k?.id === hover && !on) c.fillStyle = '#f2cf5b';
      c.fill();
      c.stroke();
    }
    const dot = sel ?? target;
    if (dot && (flat || geoDistance([dot.at[1], dot.at[0]], [v.lon, v.lat]) < 1.5) && dot.area < 30000) {
      const [x, y] = p([dot.at[1], dot.at[0]])!;
      c.beginPath();
      c.arc(x, y, 9, 0, 7);
      c.strokeStyle = '#c5382b';
      c.lineWidth = 3;
      c.stroke();
    }
    c.beginPath();
    path({ type: 'Sphere' });
    c.strokeStyle = 'rgb(30 60 75 / .35)';
    c.lineWidth = 1.5;
    c.stroke();
  });
  const at = (x: number, y: number): Country | null => {
    const c = cv.current?.getContext('2d');
    if (!c) return null;
    const p = project(size.w, size.h);
    const ll = p.invert?.([x, y]);
    if (!ll || (!flat && Math.hypot(x - size.w / 2, y - size.h / 2) > p.scale())) return null;
    const path = geoPath(p, c);
    c.save();
    c.setTransform(1, 0, 0, 1, 0, 0);
    let found: Country | null = null;
    for (const s of high.length ? high : low) {
      c.beginPath();
      path(s);
      if (c.isPointInPath(x, y)) {
        found = isKnown(s) ?? null;
        break;
      }
    }
    c.restore();
    // Tiny islands: take the nearest one within a few pixels.
    if (!found)
      for (const k of COUNTRIES) {
        if (
          k.area > 5000 ||
          (!flat && geoDistance([k.at[1], k.at[0]], [view.current.lon, view.current.lat]) > 1.4)
        )
          continue;
        const [a, b] = p([k.at[1], k.at[0]]) ?? [-99, -99];
        if (Math.hypot(a - x, b - y) < 9) found = k;
      }
    return found;
  };
  const zoom = (f: number) => {
    const v = view.current;
    v.zoom = Math.max(1, Math.min(14, v.zoom * f));
    v.idle = false;
    dirty.current = true;
  };
  const start = (m: Mode) => {
    setMode(m);
    setSel(null);
    view.current.idle = false;
    setQuiz(m === 'explore' ? null : newQuiz(m === 'find'));
  };
  const reply = (c: Country) => {
    if (!quiz || quiz.answer) return;
    const right = c === quiz.list[quiz.at];
    play(right ? 'notify' : 'error');
    setQuiz({ ...quiz, answer: c, score: quiz.score + +right });
    goTo(quiz.list[quiz.at]);
  };
  const next = () => {
    if (!quiz) return;
    if (quiz.at + 1 === ROUNDS) submitScore(`World (${mode})`, quiz.score);
    setQuiz({ ...quiz, at: quiz.at + 1, answer: null });
  };
  const cur = quiz?.list[quiz.at];
  const found = useMemo(() => {
    const s = q.trim().toLowerCase();
    return COUNTRIES.filter(
      (c) => !s || `${c.name} ${c.capital} ${tr(c.region)} ${c.sub}`.toLowerCase().includes(s),
    );
  }, [q]);
  const flag = (c: Country, cls: string) =>
    flags[c.code] ? (
      <img src={flags[c.code]} alt="" className={cx('rounded-[3px] outline outline-black/15', cls)} />
    ) : (
      <span className={cx('bg-raised', cls)} />
    );
  const side = quiz ? (
    <div className="grid content-start gap-3 p-4">
      {cur ? (
        <>
          <p className="text-sm text-muted">
            Question {quiz.at + 1} of {ROUNDS}, {quiz.score} right
          </p>
          <h2 className="text-lg leading-snug font-bold">
            {mode === 'find'
              ? `Find ${cur.name} on the map`
              : mode === 'flags'
                ? 'Whose flag is this?'
                : `${cur.capital} is the capital of…`}
          </h2>
          {(mode === 'flags' || (mode === 'find' && quiz.answer)) && flag(cur, 'w-40')}
          {mode !== 'find' &&
            quiz.options[quiz.at].map((o) => (
              <Button
                key={o.id}
                className="h-auto! min-h-10 justify-start! py-1.5! text-start whitespace-normal!"
                disabled={!!quiz.answer && o !== cur && o !== quiz.answer}
                pressed={!!quiz.answer && o === cur}
                onClick={() => reply(o)}
              >
                {o.name}
                {quiz.answer && (o === cur ? ' ✓' : o === quiz.answer ? ' ✗' : '')}
              </Button>
            ))}
          {quiz.answer && (
            <>
              <p role="status">
                {quiz.answer === cur
                  ? 'Right!'
                  : mode === 'find'
                    ? `That was ${quiz.answer.name}. ${cur.name} is shown in red.`
                    : `It was ${cur.name}.`}
              </p>
              <Button tone="primary" onClick={next}>
                {quiz.at + 1 === ROUNDS ? 'See the result' : 'Next'}
              </Button>
            </>
          )}
        </>
      ) : (
        <>
          <h2 className="text-xl font-bold">
            {quiz.score} out of {ROUNDS}
          </h2>
          <p className="text-muted">
            {quiz.score === ROUNDS
              ? 'Perfect round.'
              : quiz.score > 6
                ? 'You know your way around.'
                : 'Every round teaches a few more.'}
          </p>
          <Button tone="primary" onClick={() => start(mode)}>
            Play again
          </Button>
        </>
      )}
    </div>
  ) : sel ? (
    <article className="grid content-start gap-3 p-4">
      <Button className="justify-self-start" onClick={() => setSel(null)}>
        All countries
      </Button>
      {flag(sel, 'w-44')}
      <h2 className="text-xl font-bold">{sel.name}</h2>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
        {[
          ['Capital', sel.capital],
          ['Region', sel.sub || tr(sel.region)],
          ['Area', `${Math.round(sel.area).toLocaleString('en')} km²`],
          ['Languages', sel.langs],
          ['Currency', sel.money],
        ].map(
          ([k, v]) =>
            v && (
              <div key={k} className="col-span-2 grid grid-cols-subgrid">
                <dt className="text-muted">{tr(k)}</dt>
                <dd>{v}</dd>
              </div>
            ),
        )}
      </dl>
      {sel.near.length > 0 && (
        <div className="grid gap-1.5">
          <h3 className="text-sm text-muted">Neighbours</h3>
          <div className="flex flex-wrap gap-1.5">
            {sel.near.map((n) => {
              const c = BY_C3.get(n);
              return (
                c && (
                  <Button key={n} onClick={() => choose(c)}>
                    {c.name}
                  </Button>
                )
              );
            })}
          </div>
        </div>
      )}
    </article>
  ) : (
    <div className="flex h-full flex-col">
      <div className="p-2">
        <input
          className="field w-full"
          type="search"
          aria-label="Search countries"
          placeholder="Country, capital or region"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
      </div>
      <ul className="min-h-0 flex-1 overflow-y-auto px-2 pb-2">
        {found.map((c) => (
          <li key={c.id}>
            <button type="button" className="row" onClick={() => choose(c)}>
              {flag(c, 'h-4 w-6 shrink-0')}
              <span className="truncate">{c.name}</span>
            </button>
          </li>
        ))}
      </ul>
      <p className="border-t border-line px-3 py-1.5 text-xs text-muted">
        Map: Natural Earth. Facts: world-countries (ODbL).
      </p>
    </div>
  );
  return (
    <div className="flex h-full flex-col">
      <Toolbar>
        <Segmented<Mode>
          label="Mode"
          value={mode}
          onChange={start}
          options={[
            { value: 'explore', label: 'Explore' },
            { value: 'find', label: 'Find it' },
            { value: 'flags', label: 'Flags' },
            { value: 'capitals', label: 'Capitals' },
          ]}
        />
        <span className="flex-1" />
        {mode === 'explore' && (
          <Button
            aria-label="Surprise me"
            icon={<Shuffle size={16} />}
            onClick={() => choose(COUNTRIES[Math.floor(Math.random() * COUNTRIES.length)])}
          />
        )}
        <Button
          aria-label={flat ? 'Show globe' : 'Show flat map'}
          icon={flat ? <Globe2 size={16} /> : <MapIcon size={16} />}
          onClick={() => setFlat(!flat)}
        />
        <Button aria-label="Zoom out" icon={<Minus size={16} />} onClick={() => zoom(1 / 1.5)} />
        <Button aria-label="Zoom in" icon={<Plus size={16} />} onClick={() => zoom(1.5)} />
        <Button className="@2xl:hidden" onClick={() => setList(!list)}>
          {list ? 'Map only' : 'Details'}
        </Button>
      </Toolbar>
      <div className="flex min-h-0 flex-1 flex-col-reverse @2xl:flex-row">
        <div
          className={cx(
            'min-h-0 flex-none overflow-y-auto border-line bg-sunken @max-2xl:h-[45%] @max-2xl:border-t @2xl:w-64 @2xl:border-e',
            !list && '@max-2xl:hidden',
          )}
          tabIndex={-1}
        >
          {side}
        </div>
        <div className="relative min-h-0 min-w-0 flex-1 bg-surface">
          <canvas
            ref={cv}
            role="img"
            aria-label={`${flat ? 'Map' : 'Globe'}${sel ? `, ${sel.name} highlighted` : ''}. The list has every country.`}
            className="absolute inset-0 size-full cursor-grab touch-none active:cursor-grabbing"
            onWheel={(e) => zoom(Math.exp(-e.deltaY * 0.0015))}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              drag.current ??= { x: e.clientX, y: e.clientY, moved: false, pts: new Map(), gap: 0 };
              drag.current.pts.set(e.pointerId, [e.clientX, e.clientY]);
              view.current.idle = false;
            }}
            onPointerMove={(e) => {
              const d = drag.current;
              const r = e.currentTarget.getBoundingClientRect();
              if (!d) {
                if (e.pointerType === 'mouse')
                  setHover(at(e.clientX - r.left, e.clientY - r.top)?.id ?? null);
                return;
              }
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
              const v = view.current;
              const k = 57.3 / project(size.w, size.h).scale();
              v.lon = v.tx = v.lon - (e.clientX - d.x) * k;
              v.lat = v.ty = Math.max(-85, Math.min(85, v.lat + (e.clientY - d.y) * k));
              v.moving = 0.15;
              dirty.current = true;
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
              const c = at(e.clientX - r.left, e.clientY - r.top);
              if (mode === 'explore') choose(c);
              else if (mode === 'find' && c) reply(c);
            }}
            onPointerCancel={() => (drag.current = null)}
            onPointerLeave={() => setHover(null)}
          />
          {hover && mode === 'explore' && (
            <span className="pointer-events-none absolute bottom-3 left-3 rounded-ui bg-[#1c2a31] px-2.5 py-1 text-sm text-white">
              {BY_ID.get(hover)?.name}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
