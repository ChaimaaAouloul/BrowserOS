// i18n: list
import { tr } from '@/i18n';
import { Pause, Play, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import type { Alarm, Countdown } from '@/shell/services';
import { cx, uid, useAppData, useFrame, useNow, useSettings } from '@/os/sdk';
import { Button, Empty, Segmented } from '@/ui';

const pad = (n: number, l = 2) => String(Math.floor(n)).padStart(l, '0');
const askNotify = () =>
  'Notification' in window && Notification.permission === 'default' && void Notification.requestPermission();

export function Dial({ date, size = 120 }: { date: { h: number; m: number; s: number }; size?: number }) {
  const hand = (deg: number, len: number, w: number, color: string) => (
    <line
      x1="50"
      y1="50"
      x2={50 + len * Math.sin((deg * Math.PI) / 180)}
      y2={50 - len * Math.cos((deg * Math.PI) / 180)}
      stroke={color}
      strokeWidth={w}
      strokeLinecap="round"
    />
  );
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} aria-hidden>
      <circle cx="50" cy="50" r="48" fill="var(--sunken)" stroke="var(--line)" strokeWidth="1.5" />
      {Array.from({ length: 60 }, (_, i) => (
        <line
          key={i}
          x1="50"
          y1={4.5}
          x2="50"
          y2={i % 5 ? 7 : 11}
          stroke={i % 5 ? 'var(--muted)' : 'var(--fg)'}
          strokeWidth={i % 5 ? 0.6 : 1.8}
          transform={`rotate(${i * 6} 50 50)`}
        />
      ))}
      {hand(((date.h % 12) + date.m / 60) * 30, 25, 4, 'var(--fg)')}
      {hand((date.m + date.s / 60) * 6, 37, 2.8, 'var(--fg)')}
      {hand(date.s * 6, 41, 1, 'var(--accent)')}
      <circle cx="50" cy="50" r="2.6" fill="var(--accent)" />
    </svg>
  );
}
function parts(d: Date, timeZone?: string) {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-GB', {
      timeZone,
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    })
      .formatToParts(d)
      .map((x) => [x.type, x.value]),
  );
  return { h: +p.hour % 24, m: +p.minute, s: +p.second };
}

function World() {
  const now = useNow(1000);
  const { hour12 } = useSettings();
  const [zones, setZones] = useAppData<string[]>('clock.zones', [
    'Europe/Paris',
    'America/New_York',
    'Asia/Tokyo',
  ]);
  const all = useMemo(() => Intl.supportedValuesOf('timeZone'), []);
  const [q, setQ] = useState('');
  const local = parts(now);
  const add = (z: string) => {
    const hit =
      all.find((x) => x.toLowerCase() === z.toLowerCase()) ??
      all.find((x) => x.toLowerCase().replace(/_/g, ' ').includes(z.toLowerCase().trim()) && z.trim());
    if (hit && !zones.includes(hit)) setZones([...zones, hit]);
    setQ('');
  };
  const offset = (z: string) => {
    const at = (tz?: string) => new Date(now.toLocaleString('en-US', { timeZone: tz })).getTime();
    const h = Math.round((at(z) - at()) / 900_000) / 4;
    return h === 0
      ? 'Same time as here'
      : `${tr('{0} h').replace('{0}', String(Math.abs(h)))} ${tr(h > 0 ? 'ahead' : 'behind')}`;
  };
  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-center gap-6 py-2">
        <Dial date={local} size={150} />
        <div>
          <p className="text-5xl font-light tabular-nums">{now.toLocaleTimeString(undefined, { hour12 })}</p>
          <p className="mt-1 text-muted">{now.toLocaleDateString(undefined, { dateStyle: 'full' })}</p>
        </div>
      </div>
      <form className="flex gap-2" onSubmit={(e) => (e.preventDefault(), add(q))}>
        <input
          list="tz"
          aria-label="Add a city"
          placeholder="Add a city, e.g. Casablanca"
          className="field min-w-0 flex-1"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <datalist id="tz">
          {all.map((z) => (
            <option key={z} value={z} />
          ))}
        </datalist>
        <Button type="submit" icon={<Plus size={16} />}>
          Add
        </Button>
      </form>
      <ul className="divide-y divide-line">
        {zones.map((z) => (
          <li key={z} className="flex items-center gap-4 py-2">
            <Dial date={parts(now, z)} size={46} />
            <div className="min-w-0 flex-1">
              <p className="truncate font-medium">{tr(z.split('/').pop()!.replace(/_/g, ' '))}</p>
              <p className="text-[0.8125rem] text-muted">
                {now.toLocaleDateString(undefined, { timeZone: z, weekday: 'long' })} · {offset(z)}
              </p>
            </div>
            <p className="text-2xl font-light tabular-nums">
              {now.toLocaleTimeString(undefined, { timeZone: z, hour: '2-digit', minute: '2-digit', hour12 })}
            </p>
            <Button
              tone="ghost"
              aria-label={`Remove ${tr(z.split('/').pop()!.replace(/_/g, ' '))}`}
              icon={<Trash2 size={15} />}
              onClick={() => setZones(zones.filter((x) => x !== z))}
            />
          </li>
        ))}
      </ul>
    </div>
  );
}

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
function Alarms() {
  const [alarms, setAlarms] = useAppData<Alarm[]>('clock.alarms', []);
  const [time, setTime] = useState('07:30');
  const [label, setLabel] = useState('');
  const patch = (id: string, p: Partial<Alarm>) =>
    setAlarms((l) => l.map((a) => (a.id === id ? { ...a, ...p } : a)));
  return (
    <div className="grid gap-4">
      <form
        className="flex flex-wrap gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          askNotify();
          setAlarms((l) =>
            [...l, { id: uid(), time, label: label.trim(), days: [], on: true }].sort((a, b) =>
              a.time.localeCompare(b.time),
            ),
          );
          setLabel('');
        }}
      >
        <input
          type="time"
          required
          aria-label="Alarm time"
          className="field text-lg"
          value={time}
          onChange={(e) => setTime(e.target.value)}
        />
        <input
          aria-label="Label"
          placeholder="Label (optional)"
          className="field min-w-32 flex-1"
          maxLength={60}
          value={label}
          onChange={(e) => setLabel(e.target.value)}
        />
        <Button type="submit" tone="primary">
          Add alarm
        </Button>
      </form>
      <p className="text-[0.8125rem] text-muted">
        Alarms ring while BrowserOS is open in a tab. A closed tab cannot wake your device.
      </p>
      {alarms.map((a) => (
        <div key={a.id} className={cx('grid gap-2 border-b border-line pb-3', !a.on && 'text-muted')}>
          <div className="flex items-center gap-3">
            <p className="text-3xl font-light tabular-nums">{a.time}</p>
            <p className="min-w-0 flex-1 truncate">{a.label || (a.days.length ? 'Repeats' : 'Once')}</p>
            <input
              type="checkbox"
              role="switch"
              aria-label={`Alarm ${a.time} on`}
              className="size-5 accent-accent"
              checked={a.on}
              onChange={(e) => patch(a.id, { on: e.target.checked })}
            />
            <Button
              tone="ghost"
              aria-label="Delete alarm"
              icon={<Trash2 size={15} />}
              onClick={() => setAlarms((l) => l.filter((x) => x.id !== a.id))}
            />
          </div>
          <div className="flex gap-1" role="group" aria-label="Repeat on">
            {[1, 2, 3, 4, 5, 6, 0].map((d) => (
              <button
                type="button"
                key={d}
                aria-pressed={a.days.includes(d)}
                className={cx(
                  'min-h-8 flex-1 rounded-ui text-xs',
                  a.days.includes(d) ? 'bg-accent text-on-accent' : 'bg-raised text-fg',
                )}
                onClick={() =>
                  patch(a.id, { days: a.days.includes(d) ? a.days.filter((x) => x !== d) : [...a.days, d] })
                }
              >
                {tr(DAYS[d])}
              </button>
            ))}
          </div>
        </div>
      ))}
      {!alarms.length && <Empty title="No alarms">Set a time above to add one.</Empty>}
    </div>
  );
}

const fmtMs = (ms: number) =>
  `${ms >= 3_600_000 ? `${Math.floor(ms / 3_600_000)}:` : ''}${pad((ms / 60_000) % 60)}:${pad((ms / 1000) % 60)}.${pad((ms % 1000) / 10)}`;
function Stopwatch() {
  const [s, setS] = useAppData<{ start: number | null; acc: number; laps: number[] }>('clock.stopwatch', {
    start: null,
    acc: 0,
    laps: [],
  });
  const out = useRef<HTMLParagraphElement>(null);
  const total = () => s.acc + (s.start ? Date.now() - s.start : 0);
  useFrame(() => out.current && (out.current.textContent = fmtMs(total())), !!s.start);
  const splits = s.laps.map((l, i) => l - (s.laps[i - 1] ?? 0));
  const best = Math.min(...splits);
  const worst = Math.max(...splits);
  return (
    <div className="grid justify-items-center gap-5 pt-6">
      <p ref={out} className="text-6xl font-light tabular-nums @md:text-7xl">
        {fmtMs(total())}
      </p>
      <div className="flex gap-2">
        <Button
          className="min-h-11! min-w-28"
          tone="primary"
          icon={s.start ? <Pause size={16} /> : <Play size={16} />}
          onClick={() => setS(s.start ? { ...s, acc: total(), start: null } : { ...s, start: Date.now() })}
        >
          {s.start ? 'Pause' : s.acc ? 'Resume' : 'Start'}
        </Button>
        <Button
          className="min-h-11! min-w-28"
          disabled={!s.start && !s.acc}
          onClick={() =>
            s.start ? setS({ ...s, laps: [...s.laps, total()] }) : setS({ start: null, acc: 0, laps: [] })
          }
        >
          {s.start ? 'Lap' : 'Reset'}
        </Button>
      </div>
      <ol className="w-full max-w-sm divide-y divide-line text-sm tabular-nums">
        {splits
          .map((v, i) => (
            <li key={i} className="flex justify-between py-1.5">
              <span className="text-muted">Lap {i + 1}</span>
              <span className={cx(splits.length > 1 && v === best && 'font-bold text-accent')}>
                {fmtMs(v)}
                {splits.length > 1 && v === best
                  ? ' fastest'
                  : splits.length > 2 && v === worst
                    ? ' slowest'
                    : ''}
              </span>
              <span className="text-muted">{fmtMs(s.laps[i])}</span>
            </li>
          ))
          .reverse()}
      </ol>
    </div>
  );
}
function Timer() {
  const [t, setT] = useAppData<Countdown | null>('clock.timer', null);
  const [h, setH] = useState(0);
  const [m, setM] = useState(5);
  const [sec, setSec] = useState(0);
  const [label, setLabel] = useState('');
  useNow(200);
  const start = (total: number) => {
    if (total <= 0) return;
    askNotify();
    setT({ total, left: total, endsAt: Date.now() + total * 1000, label });
  };
  if (!t)
    return (
      <div className="grid justify-items-center gap-5 pt-4">
        <div className="flex items-center gap-2">
          {(
            [
              [h, setH, 23, 'Hours'],
              [m, setM, 59, 'Minutes'],
              [sec, setSec, 59, 'Seconds'],
            ] as const
          ).map(([v, set, max, name]) => (
            <label key={name} className="grid justify-items-center gap-1 text-[0.8125rem] text-muted">
              <input
                type="number"
                min={0}
                max={max}
                className="field w-20 text-center text-3xl! font-light text-fg"
                value={v}
                onChange={(e) => set(Math.max(0, Math.min(max, +e.target.value || 0)))}
              />
              {tr(name)}
            </label>
          ))}
        </div>
        <input
          aria-label="Label"
          placeholder="What is it for? (optional)"
          className="field w-full max-w-64"
          value={label}
          maxLength={60}
          onChange={(e) => setLabel(e.target.value)}
        />
        <Button
          tone="primary"
          className="min-h-11! min-w-32"
          icon={<Play size={16} />}
          disabled={!(h + m + sec)}
          onClick={() => start(h * 3600 + m * 60 + sec)}
        >
          Start
        </Button>
        <div className="flex flex-wrap justify-center gap-1.5">
          {[1, 3, 5, 10, 15, 30, 60].map((x) => (
            <Button key={x} onClick={() => start(x * 60)}>
              {x} min
            </Button>
          ))}
        </div>
      </div>
    );
  const left = t.endsAt ? Math.max(0, (t.endsAt - Date.now()) / 1000) : t.left;
  const c = Math.ceil(left);
  return (
    <div className="grid justify-items-center gap-5 pt-2">
      <div className="relative grid size-60 place-items-center">
        <svg viewBox="0 0 100 100" className="absolute inset-0 -rotate-90" aria-hidden>
          <circle cx="50" cy="50" r="46" fill="none" stroke="var(--raised)" strokeWidth="4" />
          <circle
            cx="50"
            cy="50"
            r="46"
            fill="none"
            stroke="var(--accent)"
            strokeWidth="4"
            strokeLinecap="round"
            pathLength={1}
            strokeDasharray={`${left / t.total} 1`}
          />
        </svg>
        <div className="text-center">
          <p className="text-5xl font-light tabular-nums">
            {c >= 3600 && `${Math.floor(c / 3600)}:`}
            {pad((c / 60) % 60)}:{pad(c % 60)}
          </p>
          <p className="text-sm text-muted">{t.label}</p>
        </div>
      </div>
      <div className="flex gap-2">
        <Button
          className="min-h-11! min-w-28"
          tone="primary"
          icon={t.endsAt ? <Pause size={16} /> : <Play size={16} />}
          onClick={() =>
            setT(t.endsAt ? { ...t, left, endsAt: null } : { ...t, endsAt: Date.now() + t.left * 1000 })
          }
        >
          {t.endsAt ? 'Pause' : 'Start'}
        </Button>
        <Button className="min-h-11! min-w-28" icon={<RotateCcw size={16} />} onClick={() => setT(null)}>
          New timer
        </Button>
      </div>
    </div>
  );
}

export default function Clock() {
  const [tab, setTab] = useAppData<'world' | 'alarm' | 'stopwatch' | 'timer'>('clock.tab', 'world');
  return (
    <div className="flex h-full flex-col">
      <div className="p-3">
        <Segmented
          label="Section"
          value={tab}
          onChange={setTab}
          options={[
            { value: 'world', label: 'World' },
            { value: 'alarm', label: 'Alarms' },
            { value: 'stopwatch', label: 'Stopwatch' },
            { value: 'timer', label: 'Timer' },
          ]}
        />
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4">
        {tab === 'world' ? (
          <World />
        ) : tab === 'alarm' ? (
          <Alarms />
        ) : tab === 'stopwatch' ? (
          <Stopwatch />
        ) : (
          <Timer />
        )}
      </div>
    </div>
  );
}
