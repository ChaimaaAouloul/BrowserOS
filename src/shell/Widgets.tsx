// i18n: list
import { ahead, tr } from '@/i18n';
import { Pause, Play, Plus, SkipForward, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { nextEvent, occursOn } from '@/lib/calendar';
import { scoreName } from '@/os/achievements';
import { launch } from '@/os/registry';
import { useAppData, useFilesOf, useFileUrl, useNow } from '@/os/sdk';
import { setSettings, useSettings, type WidgetPlacement } from '@/os/settings';
import { openMenu } from '@/os/ui-state';
import { addDays, clamp, cx, dayKey, fromDayKey, uid } from '@/os/util';
import { POMO_KEY, POMO_START, pomoLeft, pomoSkip, pomoToggle, type PomoState } from '@/lib/pomodoro';
import type { CalEvent, Task } from '@/lib/data-types';
import { tick } from '@/lib/tasks';
import { MIXES, setAmbience, useAmbiencePlayer } from '@/lib/ambience';
import { daysTo, type Count } from '@/lib/countdown';
import type { Habit } from '@/apps/habits/logic';
import { BudgetWidget, Head, PetWidget, ProgressWidget, RecentWidget, ShoppingWidget } from './MoreWidgets';

function ClockWidget() {
  const now = useNow(1000);
  const { hour12, userName } = useSettings();
  const h = now.getHours();
  const greet = tr(
    h < 5 ? 'Good night' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening',
  );
  return (
    <div className="w-56 p-4">
      <p className="text-5xl leading-none font-light tracking-tight tabular-nums">
        {now
          .toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', hour12 })
          .replace(/\s?[AP]M/i, '')}
      </p>
      <p className="mt-2 text-sm">
        {now.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}
      </p>
      <p className="text-sm opacity-75">{userName ? `${greet}, ${userName}` : greet}</p>
    </div>
  );
}
function CalendarWidget() {
  const now = useNow(60_000);
  const start = useSettings((s) => s.weekStart);
  const [events] = useAppData<CalEvent[]>('calendar.events', []);
  const first = new Date(now.getFullYear(), now.getMonth(), 1);
  const from = addDays(first, -((first.getDay() - start + 7) % 7));
  const today = dayKey(now);
  const upcoming = useMemo(
    () => nextEvent(events, today, now.toTimeString().slice(0, 5)),
    [events, today, now],
  );
  return (
    <button
      type="button"
      className="block w-56 p-3 text-start"
      onClick={() => launch('calendar')}
      aria-label="Open calendar"
    >
      <span className="block px-1 pb-1 text-sm font-semibold">
        {now.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}
      </span>
      <span className="grid grid-cols-7 text-center text-xs">
        {Array.from({ length: 7 }, (_, i) => (
          <span key={i} className="py-1 opacity-65">
            {addDays(from, i).toLocaleDateString(undefined, { weekday: 'narrow' })}
          </span>
        ))}
        {Array.from({ length: 42 }, (_, i) => {
          const d = addDays(from, i);
          const k = dayKey(d);
          return (
            <span
              key={k}
              className={cx('grid h-6.5 place-items-center', d.getMonth() !== now.getMonth() && 'opacity-35')}
            >
              <span
                className={cx(
                  'grid size-6 place-items-center rounded-full tabular-nums',
                  k === today && 'bg-accent font-bold text-on-accent',
                  k !== today && events.some((e) => occursOn(e, k)) && 'font-bold underline',
                )}
              >
                {d.getDate()}
              </span>
            </span>
          );
        })}
      </span>
      {upcoming && (
        <span className="mt-1 block truncate border-t border-current/15 px-1 pt-2 text-xs">
          {upcoming.day === today
            ? tr('Today')
            : fromDayKey(upcoming.day).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}
          {upcoming.event.start && ` ${upcoming.event.start}`} · {upcoming.event.title}
        </span>
      )}
    </button>
  );
}
function PomodoroWidget() {
  const [p, setP] = useAppData<PomoState>(POMO_KEY, POMO_START);
  useNow(1000);
  const left = pomoLeft(p);
  return (
    <div className="flex w-56 items-center gap-3 p-4">
      <button
        type="button"
        aria-label={p.endsAt ? 'Pause timer' : 'Start timer'}
        className="grid size-11 place-items-center rounded-full bg-accent text-on-accent"
        onClick={() => setP(pomoToggle)}
      >
        {p.endsAt ? (
          <Pause size={18} fill="currentColor" />
        ) : (
          <Play size={18} fill="currentColor" className="ms-0.5" />
        )}
      </button>
      <div className="flex-1">
        <p className="text-2xl leading-none font-semibold tabular-nums">
          {Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}
        </p>
        <p className="mt-1 text-xs capitalize opacity-75">
          {p.phase === 'focus' ? 'Focus' : `${p.phase} break`}
        </p>
      </div>
      <button
        type="button"
        aria-label="Skip"
        className="grid size-8 place-items-center rounded-ui hover:bg-current/10"
        onClick={() => setP(pomoSkip)}
      >
        <SkipForward size={16} />
      </button>
    </div>
  );
}
function TasksWidget() {
  const [tasks, setTasks] = useAppData<Task[]>('tasks.items', []);
  const [text, setText] = useState('');
  const open = tasks.filter((t) => !t.done).slice(0, 5);
  return (
    <div className="w-60 p-3 text-sm">
      <button
        type="button"
        className="px-1 pb-1 font-semibold hover:underline"
        onClick={() => launch('tasks')}
      >
        Tasks
      </button>
      {open.map((t) => (
        <label key={t.id} className="flex min-h-7 items-center gap-2 px-1">
          <input
            type="checkbox"
            className="size-4 accent-accent"
            checked={false}
            onChange={() => setTasks((l) => tick(l, t.id, true, dayKey(), uid()))}
          />
          <span className="truncate">{t.title}</span>
        </label>
      ))}
      {!open.length && <p className="px-1 py-1 opacity-75">Nothing left to do.</p>}
      <form
        className="mt-1 flex gap-1"
        onSubmit={(e) => {
          e.preventDefault();
          if (text.trim())
            setTasks((l) => [
              {
                id: uid(),
                title: text.trim(),
                done: false,
                priority: 0,
                list: 'Inbox',
                due: null,
                note: '',
                created: Date.now(),
              },
              ...l,
            ]);
          setText('');
        }}
      >
        <input
          aria-label="New task"
          placeholder="Add a task"
          className="min-w-0 flex-1 rounded-ui bg-current/8 px-2 py-1 placeholder:text-current/70"
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        <button
          type="submit"
          aria-label="Add"
          className="grid size-7 place-items-center rounded-ui bg-current/10"
        >
          <Plus size={14} />
        </button>
      </form>
    </div>
  );
}
function StickyWidget() {
  const [text, setText] = useAppData('widget.sticky', '');
  return (
    <div className="w-52 bg-[#f7dc80] p-3 text-[#33290a]" style={{ borderRadius: 'inherit' }}>
      <textarea
        aria-label="Sticky note"
        placeholder="Write something to remember"
        className="block h-32 w-full resize-none bg-transparent text-sm leading-relaxed outline-none placeholder:text-[#6b5a22]"
        value={text}
        onChange={(e) => setText(e.target.value)}
      />
    </div>
  );
}
// Public-domain proverbs, attributed by origin rather than to a person.
const PROVERBS: [string, string][] = [
  ['Fall seven times, stand up eight.', 'Japanese proverb'],
  ['Little by little, the bird builds its nest.', 'French proverb'],
  ['Smooth seas do not make skilful sailors.', 'African proverb'],
  ['Drop by drop, the river forms.', 'Moroccan proverb'],
  ['A journey of a thousand miles begins with a single step.', 'Chinese proverb'],
  ['Who begins too much accomplishes little.', 'German proverb'],
  ['The best time to plant a tree was twenty years ago. The second best time is now.', 'Proverb'],
  ['Measure seven times, cut once.', 'Russian proverb'],
  ['Turn your face to the sun and the shadows fall behind you.', 'Māori proverb'],
  ['Slowly, slowly, you go far.', 'Italian proverb'],
];
function QuoteWidget() {
  const now = useNow(600_000);
  const [q, who] = PROVERBS[Math.floor(now.getTime() / 86_400_000) % PROVERBS.length];
  return (
    <figure className="w-60 p-4">
      <blockquote className="leading-snug font-medium text-pretty">{tr(q)}</blockquote>
      <figcaption className="mt-2 text-xs opacity-75">{tr(who)}</figcaption>
    </figure>
  );
}
function ScoresWidget() {
  const [scores] = useAppData<Record<string, number>>('scores', {});
  const list = Object.entries(scores)
    .flatMap(([k, v]) => {
      const name = scoreName(k);
      return name ? [[name, v] as const] : [];
    })
    .slice(-6);
  return (
    <div className="w-56 p-3 text-sm">
      <p className="px-1 pb-1 font-semibold">Best scores</p>
      {list.map(([k, v]) => (
        <p key={k} className="flex justify-between gap-2 px-1 py-0.5">
          <span className="truncate">{k}</span>
          <span className="font-semibold tabular-nums">{v}</span>
        </p>
      ))}
      {!list.length && <p className="px-1 opacity-75">Play a game and your records will appear here.</p>}
    </div>
  );
}
function PhotoWidget() {
  const files = useFilesOf(['image/']);
  const now = useNow(20_000);
  const f = files.length ? files[Math.floor(now.getTime() / 20_000) % files.length] : undefined;
  const url = useFileUrl(f?.id);
  return (
    <button
      type="button"
      className="block h-40 w-56 overflow-hidden"
      style={{ borderRadius: 'inherit' }}
      onClick={() => launch('gallery', f ? { fileId: f.id } : {})}
      aria-label={f ? `Open ${f.name}` : 'Open the photo gallery'}
    >
      {url ? (
        <img src={url} alt="" className="size-full object-cover" />
      ) : (
        <span className="grid h-full place-items-center p-4 text-sm">
          Photos and drawings you save will appear here.
        </span>
      )}
    </button>
  );
}
function WorldClockWidget() {
  const now = useNow(1000);
  const [zones] = useAppData<string[]>('clock.zones', ['Europe/Paris', 'America/New_York', 'Asia/Tokyo']);
  return (
    <div className="w-56 p-3 text-sm">
      {zones.slice(0, 5).map((z) => (
        <p key={z} className="flex justify-between px-1 py-1">
          <span>{tr(z.split('/').pop()!.replace(/_/g, ' '))}</span>
          <span className="font-semibold tabular-nums">
            {now.toLocaleTimeString(undefined, { timeZone: z, hour: '2-digit', minute: '2-digit' })}
          </span>
        </p>
      ))}
    </div>
  );
}

function CountdownWidget() {
  const [list] = useAppData<Count[]>('countdowns', []);
  const today = dayKey(useNow(60_000));
  const next = list
    .map((c) => ({ ...c, d: daysTo(c, today) }))
    .filter((c) => c.d >= 0)
    .sort((a, b) => a.d - b.d)
    .slice(0, 4);
  return (
    <div className="w-56 p-3 text-sm">
      <Head app="countdowns">Countdowns</Head>
      {next.map((c) => (
        <p key={c.id} className="flex items-baseline justify-between gap-3 px-1 py-1">
          <span className="truncate">{c.name}</span>
          <span className="shrink-0 font-semibold tabular-nums">
            {c.d === 0 ? 'Today' : c.d === 1 ? 'Tomorrow' : `${c.d} days`}
          </span>
        </p>
      ))}
      {!next.length && <p className="px-1 opacity-75">Add a day to look forward to.</p>}
    </div>
  );
}
function HabitsWidget() {
  const [habits, setHabits] = useAppData<Habit[]>('habits.items', []);
  const now = useNow(60_000);
  const today = dayKey(now);
  const due = habits.filter((h) => h.days.includes(now.getDay()));
  const done = due.filter((h) => h.done[today]).length;
  return (
    <div className="w-56 p-3 text-sm">
      <Head app="habits">{due.length ? `Habits, ${done} of ${due.length}` : 'Habits'}</Head>
      {due.slice(0, 6).map((h) => (
        <label key={h.id} className="flex min-h-7 items-center gap-2 px-1">
          <input
            type="checkbox"
            className="size-4"
            style={{ accentColor: h.color }}
            checked={!!h.done[today]}
            onChange={() =>
              setHabits((l) =>
                l.map((x) => {
                  if (x.id !== h.id) return x;
                  const { [today]: was, ...rest } = x.done;
                  return { ...x, done: was ? rest : { ...rest, [today]: 1 as const } };
                }),
              )
            }
          />
          <span className="truncate">{h.name}</span>
        </label>
      ))}
      {!due.length && (
        <p className="px-1 opacity-75">
          {habits.length ? 'Nothing planned for today.' : 'Start one small habit.'}
        </p>
      )}
    </div>
  );
}
function SoundsWidget() {
  const s = useAmbiencePlayer();
  const is = (v: object) => JSON.stringify(v) === JSON.stringify(s.levels);
  return (
    <div className="w-56 p-3 text-sm">
      <Head app="ambient">Ambient sounds</Head>
      <div className="flex flex-wrap gap-1.5 px-1 pt-1">
        {Object.entries(MIXES).map(([k, v]) => {
          const on = s.playing && is(v);
          return (
            <button
              key={k}
              type="button"
              aria-pressed={on}
              className={cx(
                'min-h-7 rounded-full px-2.5 text-xs font-medium',
                on ? 'bg-accent text-on-accent' : 'bg-current/10 hover:bg-current/20',
              )}
              onClick={() => setAmbience(on ? { playing: false } : { levels: v, playing: true })}
            >
              <span className={on ? '' : 'text-panel-fg'}>{tr(k)}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
export const WIDGETS: Record<string, { name: string; blurb: string; view: () => React.ReactNode }> = {
  clock: { name: 'Clock', blurb: 'Time, date and a greeting', view: ClockWidget },
  calendar: { name: 'Calendar', blurb: 'This month and your next event', view: CalendarWidget },
  tasks: { name: 'Tasks', blurb: 'Tick things off without opening the app', view: TasksWidget },
  pomodoro: { name: 'Focus timer', blurb: 'Start a session from the desktop', view: PomodoroWidget },
  sticky: { name: 'Sticky note', blurb: 'One note that stays in sight', view: StickyWidget },
  'world-clock': { name: 'World clock', blurb: 'The cities from your Clock app', view: WorldClockWidget },
  photo: { name: 'Photo frame', blurb: 'Rotates through your pictures', view: PhotoWidget },
  quote: { name: 'Daily proverb', blurb: 'A new one each day', view: QuoteWidget },
  countdown: { name: 'Countdowns', blurb: 'The next days that matter', view: CountdownWidget },
  habits: { name: 'Habits', blurb: 'Tick off what you planned for today', view: HabitsWidget },
  sounds: { name: 'Ambient sounds', blurb: 'Rain, forest or a train while you work', view: SoundsWidget },
  shopping: { name: 'Shopping list', blurb: 'Add and tick off what to buy', view: ShoppingWidget },
  budget: { name: 'Budget', blurb: 'What you spent this month, and what is left', view: BudgetWidget },
  pet: { name: 'Virtual Pet', blurb: 'Feed it and play without opening the app', view: PetWidget },
  files: { name: 'Recent files', blurb: 'The last five you worked on', view: RecentWidget },
  progress: { name: 'Time gone by', blurb: 'How far the day, month and year are', view: ProgressWidget },
  scores: { name: 'Best scores', blurb: 'Your records in every game', view: ScoresWidget },
};
export function addWidget(type: string): void {
  const s = useSettings.getState();
  const n = s.widgets.length;
  setSettings({
    widgets: [...s.widgets, { id: `w-${uid()}`, type, x: 40 + (n % 5) * 34, y: 50 + (n % 6) * 40 }],
  });
}
export const removeWidget = (id: string) =>
  setSettings({ widgets: useSettings.getState().widgets.filter((w) => w.id !== id) });

function WidgetBox({ w }: { w: WidgetPlacement }) {
  const def = WIDGETS[w.type];
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 224, h: 120, vw: innerWidth, vh: innerHeight });
  useEffect(() => {
    const el = ref.current!;
    const f = () => setSize({ w: el.offsetWidth, h: el.offsetHeight, vw: innerWidth, vh: innerHeight });
    const o = new ResizeObserver(f);
    o.observe(el);
    addEventListener('resize', f);
    return () => {
      o.disconnect();
      removeEventListener('resize', f);
    };
  }, []);
  // Negative x means "from the far edge", so layouts survive a change of screen size.
  const at = w.x < 0 ? size.vw + w.x - size.w : w.x;
  const left = clamp(ahead < 0 ? size.vw - size.w - at : at, 0, Math.max(0, size.vw - size.w));
  const top = clamp(w.y + 30, 34, Math.max(34, size.vh - size.h - 8));
  const drag = (e: React.PointerEvent) => {
    if (e.button !== 0 || (e.target as HTMLElement).closest('input, textarea')) return;
    const el = ref.current!;
    const sx = e.clientX;
    const sy = e.clientY;
    let x = left;
    let y = top;
    let moved = false;
    const move = (ev: PointerEvent) => {
      if (!moved && Math.hypot(ev.clientX - sx, ev.clientY - sy) < 5) return;
      moved = true;
      x = clamp(left + ev.clientX - sx, 0, innerWidth - size.w);
      y = clamp(top + ev.clientY - sy, 34, innerHeight - 60);
      el.style.left = `${x}px`;
      el.style.top = `${y}px`;
    };
    const up = () => {
      removeEventListener('pointermove', move);
      removeEventListener('pointerup', up);
      if (!moved) return;
      addEventListener('click', (ev) => ev.stopPropagation(), { capture: true, once: true });
      if (ahead < 0) x = innerWidth - size.w - x;
      const right = x + size.w / 2 > innerWidth / 2;
      setSettings({
        widgets: useSettings.getState().widgets.map((o) =>
          o.id === w.id
            ? {
                ...o,
                x: Math.round(right ? Math.min(-1, x + size.w - innerWidth) : x),
                y: Math.round(y - 30),
              }
            : o,
        ),
      });
    };
    addEventListener('pointermove', move);
    addEventListener('pointerup', up);
  };
  return (
    <div
      ref={ref}
      data-widget={w.type}
      role="group"
      aria-label={`${def.name} widget`}
      className="panel group absolute touch-none rounded-[calc(var(--win-radius)*1.3)] shadow-[0_8px_24px_-14px_rgb(0_0_0/.5)]"
      style={{ left, top }}
      onPointerDown={drag}
      onContextMenu={(e) => {
        e.preventDefault();
        e.stopPropagation();
        openMenu(e.clientX, e.clientY, [
          { label: 'Remove widget', icon: <X size={14} />, onClick: () => removeWidget(w.id) },
          {
            label: 'Add widgets',
            icon: <Plus size={14} />,
            onClick: () => void launch('themes', { tab: 'widgets' }),
          },
        ]);
      }}
    >
      <def.view />
    </div>
  );
}
export function WidgetLayer() {
  const widgets = useSettings((s) => s.widgets);
  return widgets.filter((w) => WIDGETS[w.type]).map((w) => <WidgetBox key={w.id} w={w} />);
}
