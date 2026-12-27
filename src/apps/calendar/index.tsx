// i18n: list
import { ChevronLeft, ChevronRight, Download, Plus, Upload } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { changeAt, daysBetween, occurrence, removeAt, shiftDay, type Scope } from '@/lib/calendar';
import { fromIcs, toIcs } from '@/lib/ics';
import type { CalEvent } from '@/lib/data-types';
import {
  addDays,
  cx,
  dayKey,
  fromDayKey,
  deleteWithUndo,
  downloadBlob,
  openMenu,
  toast,
  toastError,
  uid,
  useAppData,
  useItem,
  useNow,
  useSettings,
} from '@/os/sdk';
import { Button, Segmented, Spacer, Toolbar } from '@/ui';
import { COLORS, EventSheet, hhmm, mins } from './EventSheet';

/** One event on one of its days: `at` is the day that one starts on. */
interface Shown {
  e: CalEvent;
  at: string;
}
const HOUR = 48;

export default function Calendar() {
  const { weekStart, hour12 } = useSettings();
  const [events, setEvents] = useAppData<CalEvent[]>('calendar.events', []);
  const [view, setView] = useAppData<'month' | 'week' | 'day'>('calendar.view', 'month');
  const [cur, setCur] = useState(() => new Date());
  const [edit, setEdit] = useState<{ event: CalEvent; at: string } | null>(null);
  useItem((x) => {
    const [id, at] = x.split(' ');
    const event = events.find((e) => e.id === id);
    if (!event) return;
    setCur(fromDayKey(at));
    setEdit({ event, at });
  });
  const [drag, setDrag] = useState<{ list: CalEvent[]; key: string } | null>(null);
  const dragged = useRef(false);
  const now = useNow(60_000);
  const today = dayKey(now);
  const file = useRef<HTMLInputElement>(null);

  const days = useMemo(() => {
    if (view === 'day') return [cur];
    const base = view === 'month' ? new Date(cur.getFullYear(), cur.getMonth(), 1) : cur;
    const start = addDays(base, -((base.getDay() - weekStart + 7) % 7));
    const n =
      view === 'week'
        ? 7
        : Math.ceil(
            (((base.getDay() - weekStart + 7) % 7) +
              new Date(cur.getFullYear(), cur.getMonth() + 1, 0).getDate()) /
              7,
          ) * 7;
    return Array.from({ length: n }, (_, i) => addDays(start, i));
  }, [cur, view, weekStart]);
  const shown = drag?.list ?? events;
  /** Those that last longest come first, so that they stay on one line from day to day. */
  const on = (k: string): Shown[] =>
    shown
      .flatMap((e) => {
        const at = occurrence(e, k);
        return at ? [{ e, at }] : [];
      })
      .sort(
        (a, b) =>
          (b.e.days ?? 1) - (a.e.days ?? 1) || a.at.localeCompare(b.at) || a.e.start.localeCompare(b.e.start),
      );
  const step = (d: number) =>
    setCur(
      view === 'month'
        ? new Date(cur.getFullYear(), cur.getMonth() + d, 1)
        : addDays(cur, d * (view === 'week' ? 7 : 1)),
    );
  const create = (date: string, start = '') =>
    setEdit({
      at: date,
      event: {
        id: '',
        title: '',
        date,
        start,
        end: start ? hhmm(Math.min(1439, mins(start) + 60)) : '',
        color: COLORS[0],
        note: '',
        repeat: 'none',
        remind: start ? 10 : null,
      },
    });
  /** The sheet shows the one that was pressed, with its own date. */
  const show = ({ e, at }: Shown) => {
    if (!dragged.current) setEdit({ at, event: { ...e, date: at } });
  };
  /** Moves an event to another day or time, or pulls its end. Fingers scroll instead. */
  const grab = (ev: React.PointerEvent, { e, at }: Shown, day: string, pullEnd = false) => {
    if (ev.button || ev.pointerType === 'touch') return;
    ev.stopPropagation();
    dragged.current = false;
    const [x0, y0] = [ev.clientX, ev.clientY];
    const scroller = ev.currentTarget.closest('[data-hours]');
    const top = scroller?.scrollTop ?? 0;
    const newId = uid();
    let list: CalEvent[] | null = null;
    const move = (m: PointerEvent) => {
      if (!dragged.current && Math.hypot(m.clientX - x0, m.clientY - y0) < 5) return;
      dragged.current = true;
      const over = document
        .elementsFromPoint(m.clientX, m.clientY)
        .find((el) => el instanceof HTMLElement && el.dataset.day) as HTMLElement | undefined;
      const by = Math.round((m.clientY - y0 + (scroller?.scrollTop ?? 0) - top) / (HOUR / 4)) * 15;
      const next = { ...e, date: at };
      if (!pullEnd && over) next.date = shiftDay(at, daysBetween(day, over.dataset.day!));
      if (scroller && e.start && (e.days ?? 1) === 1) {
        const [a, b] = [mins(e.start), mins(e.end || e.start)];
        if (pullEnd) next.end = hhmm(Math.min(1439, Math.max(a + 15, b + by)));
        else {
          const start = Math.max(0, Math.min(1439 - (b - a), a + by));
          next.start = hhmm(start);
          if (e.end) next.end = hhmm(start + b - a);
        }
      }
      list = changeAt(events, next, at, 'one', newId);
      setDrag({ list, key: e.repeat === 'none' ? e.id : newId });
    };
    const end = (m: Event) => {
      removeEventListener('pointermove', move);
      removeEventListener('pointerup', end);
      removeEventListener('pointercancel', end);
      removeEventListener('keydown', key, true);
      setDrag(null);
      if (m.type === 'pointerup' && list) {
        const next = list;
        setEvents(next);
        if (e.repeat !== 'none') toast('Only this one was changed. The others stay as they are.');
      }
      // The click that follows is not meant to open anything.
      setTimeout(() => (dragged.current = false));
    };
    const key = (k: KeyboardEvent) => {
      if (k.key !== 'Escape') return;
      k.stopPropagation();
      list = null;
      end(k);
    };
    addEventListener('pointermove', move);
    addEventListener('pointerup', end);
    addEventListener('pointercancel', end);
    addEventListener('keydown', key, true);
  };
  const save = (e: CalEvent, scope: Scope) => {
    if (e.id) setEvents((l) => changeAt(l, e, edit!.at, scope, uid()));
    else setEvents((l) => [...l, { ...e, id: uid() }]);
    if (e.remind !== null && 'Notification' in window && Notification.permission === 'default')
      void Notification.requestPermission();
    setEdit(null);
  };
  const label =
    view === 'month'
      ? cur.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })
      : view === 'day'
        ? cur.toLocaleDateString(undefined, { dateStyle: 'full' })
        : `${days[0].toLocaleDateString(undefined, { day: 'numeric', month: 'short' })} to ${days[6].toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}`;
  const chip = (s: Shown, k: string, first: boolean) => {
    const { e, at } = s;
    const last = shiftDay(at, (e.days ?? 1) - 1);
    return (
      <button
        type="button"
        key={e.id + k}
        aria-label={at === k ? undefined : e.title}
        className={cx(
          'block truncate rounded-[4px] px-1.5 py-0.5 text-start text-xs font-medium text-white',
          at < k && '-ms-[5px] rounded-s-none',
          last > k && '-me-1 rounded-e-none',
          drag?.key === e.id && 'opacity-75',
        )}
        style={{
          background: e.color,
          width: `calc(100% + ${(at < k ? 5 : 0) + (last > k ? 4 : 0)}px)`,
        }}
        onPointerDown={(x) => grab(x, s, k)}
        onClick={(x) => (x.stopPropagation(), show(s))}
      >
        {at === k || first ? (
          <>
            {e.start && at === k && (
              <span className="hidden tabular-nums opacity-85 @xl:inline">{`${e.start} `}</span>
            )}
            {e.title}
          </>
        ) : (
          '\u00a0'
        )}
      </button>
    );
  };
  return (
    <div className="flex h-full flex-col">
      <Toolbar>
        <Button aria-label="Previous" icon={<ChevronLeft size={17} />} onClick={() => step(-1)} />
        <Button onClick={() => setCur(new Date())}>Today</Button>
        <Button aria-label="Next" icon={<ChevronRight size={17} />} onClick={() => step(1)} />
        <h1 className="ms-1 hidden truncate text-base font-semibold first-letter:uppercase @2xl:block">
          {label}
        </h1>
        <Spacer />
        <Segmented
          label="View"
          value={view}
          onChange={setView}
          options={[
            { value: 'month', label: 'Month' },
            { value: 'week', label: 'Week' },
            { value: 'day', label: 'Day' },
          ]}
        />
        <Button
          onClick={(e) => {
            const r = e.currentTarget.getBoundingClientRect();
            openMenu(r.left, r.bottom + 4, [
              { label: 'Import .ics', icon: <Upload size={14} />, onClick: () => file.current?.click() },
              {
                label: 'Export .ics',
                icon: <Download size={14} />,
                disabled: !events.length,
                onClick: () =>
                  downloadBlob(
                    new Blob([toIcs(events)], { type: 'text/calendar' }),
                    'BrowserOS calendar.ics',
                  ),
              },
            ]);
          }}
        >
          Share
        </Button>
        <Button
          tone="primary"
          icon={<Plus size={16} />}
          aria-label="New event"
          onClick={() => create(dayKey(view === 'month' ? new Date() : cur), '09:00')}
        >
          <span className="hidden @lg:inline">Event</span>
        </Button>
        <input
          ref={file}
          type="file"
          accept=".ics,text/calendar"
          hidden
          onChange={async (e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (!f) return;
            try {
              const got = fromIcs(await f.text());
              // A file that is opened again brings changes, not second copies.
              const ids = new Set(got.map((x) => x.id));
              setEvents((l) => [...l.filter((x) => !ids.has(x.id)), ...got]);
              toast(`${got.length} event${got.length === 1 ? '' : 's'} imported`);
            } catch (err) {
              toastError(err);
            }
          }}
        />
      </Toolbar>
      <h1 className="border-b border-line px-3 py-2 text-base font-semibold first-letter:uppercase @2xl:hidden">
        {label}
      </h1>
      {view === 'month' ? (
        <div
          className="grid min-h-0 flex-1 grid-cols-7 overflow-y-auto"
          style={{ gridTemplateRows: `auto repeat(${days.length / 7}, minmax(4.5rem, 1fr))` }}
        >
          {days.slice(0, 7).map((d) => (
            <div
              key={d.getDay()}
              className="border-b border-line py-1.5 text-center text-xs font-medium text-muted"
            >
              {d.toLocaleDateString(undefined, { weekday: 'short' })}
            </div>
          ))}
          {days.map((d, col) => {
            const k = dayKey(d);
            const list = on(k);
            return (
              <div
                key={k}
                data-day={k}
                className={cx(
                  'min-w-0 cursor-default space-y-0.5 border-e border-b border-line p-1',
                  d.getMonth() !== cur.getMonth() && 'bg-sunken text-muted',
                )}
                onDoubleClick={() => create(k, '09:00')}
                onClick={(e) =>
                  e.detail === 1 && matchMedia('(pointer: coarse)').matches && (setCur(d), setView('day'))
                }
              >
                <button
                  type="button"
                  aria-label={d.toLocaleDateString(undefined, { dateStyle: 'full' })}
                  className={cx(
                    'grid size-6 place-items-center rounded-full text-xs tabular-nums hover:bg-raised',
                    k === today && 'bg-accent font-bold text-on-accent hover:bg-accent',
                  )}
                  onClick={() => (setCur(d), setView('day'))}
                >
                  {d.getDate()}
                </button>
                {list.slice(0, 3).map((x) => chip(x, k, col % 7 === 0))}
                {list.length > 3 && (
                  <button
                    type="button"
                    className="px-1 text-xs text-muted hover:underline"
                    onClick={() => (setCur(d), setView('day'))}
                  >
                    {list.length - 3} more
                  </button>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <div
          className="min-h-0 flex-1 overflow-auto"
          data-hours
          ref={(el) => {
            if (el && !el.dataset.s) {
              el.dataset.s = '1';
              el.scrollTop = 7.5 * 48;
            }
          }}
        >
          <div
            className={cx('grid', view === 'week' && 'min-w-[620px]')}
            style={{ gridTemplateColumns: `3.2rem repeat(${days.length}, 1fr)` }}
          >
            <div className="sticky top-0 z-20 border-b border-line bg-surface" />
            {days.map((d, col) => {
              const k = dayKey(d);
              return (
                <div
                  key={k}
                  data-day={k}
                  className="sticky top-0 z-20 min-w-0 space-y-0.5 border-b border-s border-line bg-surface p-1 text-center text-xs"
                >
                  <span
                    className={cx(
                      'inline-block rounded-full px-2 py-0.5 font-medium',
                      k === today && 'bg-accent text-on-accent',
                    )}
                  >
                    {d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric' })}
                  </span>
                  {on(k)
                    .filter(({ e }) => !e.start || (e.days ?? 1) > 1)
                    .map((x) => chip(x, k, !col))}
                </div>
              );
            })}
            <div className="relative" style={{ height: 24 * 48 }}>
              {Array.from({ length: 23 }, (_, i) => (
                <span
                  key={i}
                  className="absolute end-1.5 -translate-y-1/2 text-[11px] text-muted tabular-nums"
                  style={{ top: (i + 1) * 48 }}
                >
                  {hour12
                    ? `${(i + 1) % 12 || 12} ${i + 1 < 12 ? 'AM' : 'PM'}`
                    : `${String(i + 1).padStart(2, '0')}:00`}
                </span>
              ))}
            </div>
            {days.map((d) => {
              const k = dayKey(d);
              const timed = on(k).filter(({ e }) => e.start && (e.days ?? 1) === 1);
              return (
                <div
                  key={k}
                  data-day={k}
                  className="relative border-s border-line"
                  style={{
                    height: 24 * 48,
                    backgroundImage: 'linear-gradient(var(--line) 1px, transparent 1px)',
                    backgroundSize: '100% 48px',
                  }}
                  onClick={(e) =>
                    e.target === e.currentTarget &&
                    !dragged.current &&
                    create(k, hhmm(Math.floor((e.nativeEvent.offsetY / 48) * 2) * 30))
                  }
                >
                  {timed.map((s) => {
                    const { e } = s;
                    const a = mins(e.start);
                    const b = Math.max(a + 25, mins(e.end || e.start));
                    const clash = timed.filter(
                      ({ e: o }) =>
                        mins(o.start) < b && Math.max(mins(o.start) + 25, mins(o.end || o.start)) > a,
                    );
                    const i = clash.indexOf(s);
                    return (
                      <button
                        type="button"
                        key={e.id}
                        className={cx(
                          'absolute overflow-hidden rounded-[5px] border border-surface px-1.5 py-0.5 text-start text-xs leading-tight text-white',
                          drag?.key === e.id && 'z-10 opacity-75 shadow-lg',
                        )}
                        style={{
                          top: (a / 60) * 48,
                          height: ((b - a) / 60) * 48,
                          left: `${(i / clash.length) * 100}%`,
                          width: `${100 / clash.length}%`,
                          background: e.color,
                        }}
                        onPointerDown={(x) => grab(x, s, k)}
                        onClick={() => show(s)}
                      >
                        <b className="block truncate font-semibold">{e.title}</b>
                        {e.end ? `${e.start} to ${e.end}` : e.start}
                        <span
                          aria-hidden
                          className="absolute inset-x-0 bottom-0 h-1.5 cursor-ns-resize"
                          onPointerDown={(x) => grab(x, s, k, true)}
                        />
                      </button>
                    );
                  })}
                  {k === today && (
                    <div
                      aria-hidden
                      className="pointer-events-none absolute inset-x-0 z-10 border-t-2 border-danger"
                      style={{ top: ((now.getHours() * 60 + now.getMinutes()) / 60) * 48 }}
                    />
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
      {edit && (
        <EventSheet
          event={edit.event}
          onClose={() => setEdit(null)}
          onSave={save}
          onDelete={(scope) => (
            deleteWithUndo('calendar.events', edit.event.title, () =>
              setEvents((l) => removeAt(l, edit.event.id, edit.at, scope)),
            ),
            setEdit(null)
          )}
        />
      )}
    </div>
  );
}
