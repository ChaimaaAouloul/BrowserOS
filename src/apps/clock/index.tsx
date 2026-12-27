// i18n: list
import { tr } from '@/i18n';
import { Pause, Play, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { clockText, leftOf, newTimer, useTimers, type Countdown } from '@/lib/timers';
import { nextRing, type Alarm } from '@/shell/services';
import { CITIES } from './cities';
import { deleteWithUndo, fold, cx, uid, useAppData, useFrame, useNow, useSettings } from '@/os/sdk';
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

/** Without accents and capitals: "Fès" and "fes" are the same. */
const plain = (s: string) => fold(s).replace(/_/g, ' ').trim();
const last = (z: string) => z.split('/').pop()!.replace(/_/g, ' ');
/** A clock is kept as "Africa/Casablanca", or "Africa/Casablanca#Fez" for a city without a zone of its own. */
const zoneOf = (key: string) => key.split('#')[0];
const cityOf = (key: string) => tr(key.split('#')[1] ?? last(key));
function findPlaces(): { key: string; words: string[] }[] {
  const keys = CITIES.flatMap(([zone, cities]) =>
    cities.map((c) => (c === last(zone) ? zone : `${zone}#${c}`)),
  );
  const more = Intl.supportedValuesOf('timeZone').filter((z) => !keys.includes(z));
  return [...keys, ...more].map((key) => ({
    key,
    words: [cityOf(key), key.split('#')[1] ?? last(key), key].map(plain),
  }));
}

function World() {
  const now = useNow(1000);
  const { hour12 } = useSettings();
  const [zones, setZones] = useAppData<string[]>('clock.zones', [
    'Europe/Paris',
    'America/New_York',
    'Asia/Tokyo',
  ]);
  const places = useMemo(findPlaces, []);
  const [q, setQ] = useState('');
  const local = parts(now);
  const [lost, setLost] = useState(false);
  const add = (text: string) => {
    const want = plain(text);
    if (!want) return;
    const hit =
      places.find((p) => p.words.includes(want)) ??
      places.find((p) => p.words.some((w) => w.startsWith(want))) ??
      places.find((p) => p.words.some((w) => w.includes(want)));
    setLost(!hit);
    if (!hit) return;
    if (!zones.includes(hit.key)) setZones([hit.key, ...zones]);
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
          onChange={(e) => (setQ(e.target.value), setLost(false))}
          onKeyDown={(e) => {
            // Safari only closes its suggestions with this key.
            if (e.key === 'Enter' && !e.nativeEvent.isComposing)
              (e.preventDefault(), add(e.currentTarget.value));
          }}
        />
        <datalist id="tz">
          {places.map((p) => (
            <option key={p.key} value={cityOf(p.key)} />
          ))}
        </datalist>
        <Button type="submit" icon={<Plus size={16} />}>
          Add
        </Button>
      </form>
      {lost && (
        <p role="alert" className="-mt-2 text-sm text-danger">
          No city found. Try a large city nearby.
        </p>
      )}
      <ul className="divide-y divide-line">
        {zones
          .map((key) => [key, zoneOf(key)])
          .map(([key, z]) => (
            <li key={key} className="flex items-center gap-4 py-2">
              <Dial date={parts(now, z)} size={46} />
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{cityOf(key)}</p>
                <p className="text-[0.8125rem] text-muted">
                  {now.toLocaleDateString(undefined, { timeZone: z, weekday: 'long' })} · {offset(z)}
                </p>
              </div>
              <p className="text-2xl font-light tabular-nums">
                {now.toLocaleTimeString(undefined, {
                  timeZone: z,
                  hour: '2-digit',
                  minute: '2-digit',
                  hour12,
                })}
              </p>
              <Button
                tone="ghost"
                aria-label={`Remove ${cityOf(key)}`}
                icon={<Trash2 size={15} />}
                onClick={() => setZones(zones.filter((x) => x !== key))}
              />
            </li>
          ))}
      </ul>
    </div>
  );
}

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
function until(a: Alarm, now: Date): string {
  const min = Math.ceil(((nextRing(a, now)?.getTime() ?? 0) - now.getTime()) / 60_000);
  const fill = (text: string, ...v: number[]) =>
    tr(text).replace(/\{(\d)\}/g, (_, i: string) => String(v[+i]));
  if (min >= 2880) return fill('{0} days', Math.floor(min / 1440));
  return min >= 60 ? fill('{0} h {1} min', Math.floor(min / 60), min % 60) : fill('{0} min', min);
}
function Alarms() {
  const now = useNow(10_000);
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
            <div className="min-w-0 flex-1">
              <p className="truncate">{a.label || (a.days.length ? 'Repeats' : 'Once')}</p>
              {a.on && <p className="text-[0.8125rem] text-muted">{`Rings in ${until(a, now)}`}</p>}
            </div>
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
              onClick={() =>
                deleteWithUndo('clock.alarms', a.label || a.time, () =>
                  setAlarms((l) => l.filter((x) => x.id !== a.id)),
                )
              }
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
  const [timers, setTimers] = useTimers();
  const [h, setH] = useState(0);
  const [m, setM] = useState(5);
  const [sec, setSec] = useState(0);
  const [label, setLabel] = useState('');
  useNow(200);
  const start = (total: number) => {
    if (total <= 0) return;
    askNotify();
    setTimers((l) => [newTimer(total, label.trim()), ...l]);
    setLabel('');
  };
  const patch = (id: string, p: Partial<Countdown>) =>
    setTimers((l) => l.map((t) => (t.id === id ? { ...t, ...p } : t)));
  return (
    <div className="grid justify-items-center gap-5 pt-2">
      {timers.length > 0 && (
        <ul aria-label="Running timers" className="grid w-full max-w-md gap-2">
          {timers.map((t) => {
            const left = leftOf(t);
            const go = () =>
              t.endsAt
                ? patch(t.id, { left, endsAt: null })
                : patch(t.id, { endsAt: Date.now() + (t.left || t.total) * 1000 });
            return (
              <li key={t.id} className="flex items-center gap-3 rounded-ui bg-sunken p-3">
                <svg viewBox="0 0 100 100" className="size-16 flex-none -rotate-90" aria-hidden>
                  <circle cx="50" cy="50" r="43" fill="none" stroke="var(--raised)" strokeWidth="10" />
                  <circle
                    cx="50"
                    cy="50"
                    r="43"
                    fill="none"
                    stroke="var(--accent)"
                    strokeWidth="10"
                    pathLength={1}
                    strokeDasharray={`${left / t.total} 1`}
                  />
                </svg>
                <div className="min-w-0 flex-1">
                  <p role="timer" className="text-3xl font-light tabular-nums">
                    {clockText(left)}
                  </p>
                  <p className="truncate text-sm text-muted">
                    {t.label || `${Math.round(t.total / 6) / 10} min`}
                  </p>
                </div>
                <Button
                  tone={t.endsAt ? 'plain' : 'primary'}
                  className="size-11!"
                  aria-label={t.endsAt ? 'Pause' : left ? 'Resume' : 'Start again'}
                  icon={t.endsAt ? <Pause size={17} /> : left ? <Play size={17} /> : <RotateCcw size={17} />}
                  onClick={go}
                />
                <Button
                  tone="ghost"
                  className="size-11!"
                  aria-label="Remove the timer"
                  icon={<Trash2 size={16} />}
                  onClick={() => setTimers((l) => l.filter((x) => x.id !== t.id))}
                />
              </li>
            );
          })}
        </ul>
      )}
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
