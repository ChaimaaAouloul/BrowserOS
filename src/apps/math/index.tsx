// i18n: values
import { Crosshair, ImageDown, Minus, Plus, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { submitScore } from '@/os/achievements';
import { canvasBlob, cx, play, saveAs, toast, useAppData, useCanvasSize, useNow } from '@/os/sdk';
import { Button, Segmented, Toolbar } from '@/ui';
import { calculate } from '@/lib/calc';
import { LEVELS, makeTask, TOPICS, type Level, type Task, type Topic } from './tasks';

const COLORS = ['#d9542f', '#1f7f86', '#7c5c9c', '#b8860b', '#3a7d4f', '#3c6fae'];
const EXAMPLES = ['sin(x)', 'x^2/4-3', '3*cos(2x)', 'sqrt(x)', '1/x', 'ln(x)'];

/** 1, 2 or 5 times a power of ten, so grid lines fall on readable numbers. */
export function niceStep(raw: number): number {
  const p = 10 ** Math.floor(Math.log10(raw));
  const m = raw / p;
  return (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * p;
}
const tidy = (n: number) => String(Number(n.toPrecision(6)));
const value = (f: string, x: number) => {
  try {
    return calculate(f, 'rad', { x });
  } catch {
    return NaN;
  }
};
/** A formula is accepted when it parses for at least one x. */
const valid = (f: string) => [0.7, -0.7, 3, 12].some((x) => Number.isFinite(value(f, x)));

function Graph() {
  const [fs, setFs] = useAppData<string[]>('math.functions', ['sin(x)', 'x^2/4-3']);
  const [v, setV] = useState({ x: 0, y: 0, s: 48 });
  const [cursor, setCursor] = useState<number | null>(null);
  const cv = useRef<HTMLCanvasElement>(null);
  const { w, h, dpr } = useCanvasSize(cv);
  const pts = useRef(new Map<number, [number, number]>());
  useEffect(() => {
    const c = cv.current?.getContext('2d');
    if (!c || !w) return;
    c.canvas.width = w * dpr;
    c.canvas.height = h * dpr;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.fillStyle = '#fdfdfb';
    c.fillRect(0, 0, w, h);
    const X = (x: number) => w / 2 + (x - v.x) * v.s;
    const Y = (y: number) => h / 2 - (y - v.y) * v.s;
    const st = niceStep(80 / v.s);
    c.font = '12px Onest Variable, sans-serif';
    c.lineWidth = 1;
    const ax = Math.min(Math.max(X(0), 0), w);
    const ay = Math.min(Math.max(Y(0), 0), h);
    for (const sub of [true, false]) {
      const g = sub ? st / 5 : st;
      c.strokeStyle = sub ? '#eef1f0' : '#d8dfdd';
      c.beginPath();
      for (let x = Math.ceil((v.x - w / 2 / v.s) / g) * g; X(x) < w; x += g) {
        c.moveTo(X(x), 0);
        c.lineTo(X(x), h);
      }
      for (let y = Math.ceil((v.y - h / 2 / v.s) / g) * g; Y(y) > 0; y += g) {
        c.moveTo(0, Y(y));
        c.lineTo(w, Y(y));
      }
      c.stroke();
    }
    c.strokeStyle = '#51646a';
    c.lineWidth = 1.5;
    c.beginPath();
    c.moveTo(X(0), 0);
    c.lineTo(X(0), h);
    c.moveTo(0, Y(0));
    c.lineTo(w, Y(0));
    c.stroke();
    c.fillStyle = '#51646a';
    c.textAlign = 'center';
    for (let x = Math.ceil((v.x - w / 2 / v.s) / st) * st; X(x) < w; x += st)
      if (Math.abs(x) > st / 9) c.fillText(tidy(x), X(x), ay > h - 20 ? h - 6 : Math.max(ay, 0) + 16);
    c.textAlign = 'left';
    for (let y = Math.ceil((v.y - h / 2 / v.s) / st) * st; Y(y) > 0; y += st)
      if (Math.abs(y) > st / 9) c.fillText(tidy(y), ax > w - 40 ? w - 36 : ax + 6, Y(y) + 4);
    fs.forEach((f, i) => {
      if (!f.trim()) return;
      c.strokeStyle = COLORS[i % COLORS.length];
      c.lineWidth = 2.5;
      c.lineJoin = 'round';
      c.beginPath();
      let last = NaN;
      for (let px = 0; px <= w; px++) {
        const y = value(f, v.x + (px - w / 2) / v.s);
        const py = Y(y);
        // Do not join the two sides of a gap such as 1/x.
        const jump = Math.abs(py - last) > h && (py - h / 2) * (last - h / 2) < 0;
        if (!Number.isFinite(y) || Math.abs(py) > 1e6) last = NaN;
        else {
          if (Number.isNaN(last) || jump) c.moveTo(px, py);
          else c.lineTo(px, py);
          last = py;
        }
      }
      c.stroke();
      if (cursor !== null) {
        const y = value(f, cursor);
        if (Number.isFinite(y)) {
          c.fillStyle = COLORS[i % COLORS.length];
          c.beginPath();
          c.arc(X(cursor), Y(y), 5, 0, 7);
          c.fill();
        }
      }
    });
  }, [fs, v, w, h, dpr, cursor]);
  const zoom = (k: number, px = w / 2, py = h / 2) =>
    setV((o) => {
      const s = Math.min(20000, Math.max(0.5, o.s * k));
      const [mx, my] = [o.x + (px - w / 2) / o.s, o.y - (py - h / 2) / o.s];
      return { s, x: mx - (px - w / 2) / s, y: my + (py - h / 2) / s };
    });
  return (
    <div className="flex min-h-0 flex-1 flex-col @2xl:flex-row">
      <div className="grid flex-none grid-cols-1 content-start gap-2 overflow-y-auto border-line bg-sunken p-3 @max-2xl:max-h-[40%] @max-2xl:border-b @2xl:w-64 @2xl:border-r">
        {fs.map((f, i) => {
          const bad = f.trim() && !valid(f);
          const y = cursor === null || !f.trim() ? null : value(f, cursor);
          return (
            <div key={i}>
              <div className="flex items-center gap-1.5">
                <span
                  className="size-3 flex-none rounded-full"
                  style={{ background: COLORS[i % COLORS.length] }}
                />
                <span className="text-sm whitespace-nowrap">y =</span>
                <input
                  className="field min-w-0 flex-1 font-mono"
                  aria-label={`Function ${i + 1}`}
                  aria-invalid={!!bad}
                  spellCheck={false}
                  autoCapitalize="none"
                  value={f}
                  placeholder={EXAMPLES[i % EXAMPLES.length]}
                  onChange={(e) => setFs(fs.map((o, k) => (k === i ? e.target.value : o)))}
                />
                <Button
                  tone="ghost"
                  icon={<X size={15} />}
                  aria-label={`Remove function ${i + 1}`}
                  onClick={() => setFs(fs.filter((_, k) => k !== i))}
                />
              </div>
              {bad ? (
                <p className="mt-1 ml-5 text-xs text-danger">
                  Not a formula yet. Try {EXAMPLES[i % EXAMPLES.length]}
                </p>
              ) : (
                y !== null && (
                  <p className="mt-1 ml-5 text-xs text-muted tabular-nums">
                    {Number.isFinite(y) ? `x ${tidy(cursor!)}, y ${tidy(y)}` : 'No value here'}
                  </p>
                )
              )}
            </div>
          );
        })}
        {fs.length < 6 && (
          <Button icon={<Plus size={15} />} onClick={() => setFs([...fs, ''])}>
            Add a function
          </Button>
        )}
        <p className="text-xs text-muted">Use x, + − * / ^, sqrt, sin, cos, tan, ln, log, abs, pi and e.</p>
      </div>
      <div className="relative min-h-0 min-w-0 flex-1 overflow-hidden">
        <canvas
          ref={cv}
          role="img"
          aria-label={`Graph of ${fs.filter((f) => f.trim()).join(', ') || 'nothing yet'}`}
          className="absolute inset-0 size-full cursor-grab touch-none"
          onWheel={(e) => {
            const r = e.currentTarget.getBoundingClientRect();
            zoom(Math.exp(-e.deltaY * 0.0015), e.clientX - r.left, e.clientY - r.top);
          }}
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            pts.current.set(e.pointerId, [e.clientX, e.clientY]);
          }}
          onPointerMove={(e) => {
            const r = e.currentTarget.getBoundingClientRect();
            const m = pts.current;
            const old = m.get(e.pointerId);
            if (!old) return setCursor(v.x + (e.clientX - r.left - w / 2) / v.s);
            const other = [...m].find(([id]) => id !== e.pointerId)?.[1];
            if (other) {
              const d = (p: number[]) => Math.hypot(p[0] - other[0], p[1] - other[1]) || 1;
              zoom(
                d([e.clientX, e.clientY]) / d(old),
                (e.clientX + other[0]) / 2 - r.left,
                (e.clientY + other[1]) / 2 - r.top,
              );
            } else
              setV((o) => ({
                ...o,
                x: o.x - (e.clientX - old[0]) / o.s,
                y: o.y + (e.clientY - old[1]) / o.s,
              }));
            m.set(e.pointerId, [e.clientX, e.clientY]);
          }}
          onPointerUp={(e) => pts.current.delete(e.pointerId)}
          onPointerCancel={(e) => pts.current.delete(e.pointerId)}
          onPointerLeave={() => setCursor(null)}
        />
        <div className="absolute right-3 bottom-3 flex gap-1 rounded-ui border border-line bg-surface p-1">
          <Button tone="ghost" icon={<Minus size={16} />} aria-label="Zoom out" onClick={() => zoom(0.7)} />
          <Button tone="ghost" icon={<Plus size={16} />} aria-label="Zoom in" onClick={() => zoom(1.4)} />
          <Button
            tone="ghost"
            icon={<Crosshair size={16} />}
            aria-label="Back to the centre"
            onClick={() => setV({ x: 0, y: 0, s: 48 })}
          />
          <Button
            tone="ghost"
            icon={<ImageDown size={16} />}
            aria-label="Save as a picture"
            title="Save as a picture"
            onClick={async () => {
              const n = await saveAs(await canvasBlob(cv.current!), 'Graph.png', 'pictures');
              if (n) toast('Saved to Pictures');
            }}
          />
        </div>
      </div>
    </div>
  );
}

const TIME = 60;
function Practice() {
  const [topics, setTopics] = useAppData<Topic[]>('math.topics', ['Add', 'Subtract', 'Multiply']);
  const [level, setLevel] = useAppData<Level>('math.level', 'Easy');
  const best = useAppData<Record<string, number>>('scores', {})[0][`math-${level}`];
  const [task, setTask] = useState<Task | null>(null);
  const [end, setEnd] = useState(0);
  const [input, setInput] = useState('');
  const [right, setRight] = useState(0);
  const [missed, setMissed] = useState<Task[]>([]);
  const [flash, setFlash] = useState<'ok' | 'no' | null>(null);
  const now = useNow(task ? 200 : 60000).getTime();
  const left = Math.max(0, Math.ceil((end - now) / 1000));
  const done = !!task && left === 0;
  useEffect(() => {
    if (!done) return;
    submitScore(`math-${level}`, right);
    play('win');
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when the time is up
  }, [done]);
  const start = () => {
    setRight(0);
    setMissed([]);
    setInput('');
    setEnd(Date.now() + TIME * 1000);
    setTask(makeTask(topics, level));
  };
  const answer = (e: React.FormEvent) => {
    e.preventDefault();
    const n = Number(input.replace('−', '-').replace(',', '.'));
    if (!task || !input.trim() || Number.isNaN(n)) return;
    const ok = n === task.answer;
    play(ok ? 'tap' : 'error');
    if (ok) setRight(right + 1);
    else setMissed([...missed, task]);
    setFlash(ok ? 'ok' : 'no');
    setInput('');
    setTask(makeTask(topics, level));
  };
  if (task && !done)
    return (
      <form onSubmit={answer} className="m-auto grid w-full max-w-sm justify-items-center gap-6 p-6">
        <p className="flex w-full justify-between text-muted tabular-nums">
          <span>{left} s left</span>
          <span>{right} right</span>
        </p>
        <p className="text-center text-4xl font-bold tabular-nums" aria-live="assertive">
          {task.ask} = ?
        </p>
        <input
          autoFocus
          className="field h-14! w-48 text-center text-2xl! tabular-nums"
          aria-label="Your answer"
          inputMode={level === 'Easy' ? 'numeric' : 'text'}
          autoComplete="off"
          value={input}
          onChange={(e) => {
            setInput(e.target.value);
            setFlash(null);
          }}
        />
        <p role="status" className={cx('h-5 text-sm', flash === 'no' && 'text-danger')}>
          {flash === 'ok' ? 'Right' : flash === 'no' ? `It was ${missed[missed.length - 1].answer}` : ''}
        </p>
        <Button tone="primary" type="submit" className="min-h-11! px-6">
          Check
        </Button>
      </form>
    );
  return (
    <div className="mx-auto grid w-full max-w-md content-center-safe gap-5 overflow-y-auto p-6">
      {done ? (
        <div role="status">
          <h2 className="text-3xl font-bold">{right} right</h2>
          <p className="text-muted">Your best at this level is {Math.max(best ?? 0, right)}.</p>
          {missed.length > 0 && (
            <ul className="mt-3 grid grid-cols-2 gap-2 text-sm">
              {missed.slice(0, 8).map((m, i) => (
                <li key={i} className="rounded-ui bg-sunken px-3 py-2 tabular-nums">
                  {m.ask} = <b>{m.answer}</b>
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : (
        <div>
          <h2 className="text-2xl font-bold">One minute of maths</h2>
          <p className="text-muted">Answer as many as you can{best ? `. Your best is ${best}.` : '.'}</p>
        </div>
      )}
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Topics">
        {TOPICS.map((t) => (
          <Button
            key={t}
            pressed={topics.includes(t)}
            onClick={() => setTopics(topics.includes(t) ? topics.filter((x) => x !== t) : [...topics, t])}
          >
            {t}
          </Button>
        ))}
      </div>
      <Segmented
        label="Level"
        value={level}
        options={LEVELS}
        onChange={setLevel}
        className="justify-self-start"
      />
      <Button
        tone="primary"
        className="min-h-11! justify-self-start px-6"
        disabled={!topics.length}
        onClick={start}
      >
        {done ? 'Go again' : 'Start'}
      </Button>
    </div>
  );
}
export default function MathLab() {
  const [tab, setTab] = useState<'graph' | 'practice'>('graph');
  return (
    <div className="flex h-full flex-col">
      <Toolbar>
        <Segmented
          label="Mode"
          value={tab}
          onChange={setTab}
          options={[
            { value: 'graph', label: 'Graphs' },
            { value: 'practice', label: 'Practice' },
          ]}
        />
      </Toolbar>
      {tab === 'graph' ? <Graph /> : <Practice />}
    </div>
  );
}
