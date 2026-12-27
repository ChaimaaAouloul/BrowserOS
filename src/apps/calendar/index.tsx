// i18n: list
import { ChevronLeft, ChevronRight, Download, Plus, Upload } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { occursOn } from '@/lib/calendar';
import { fromIcs, toIcs } from '@/lib/ics';
import type { CalEvent } from '@/lib/data-types';
import {
  addDays,
  cx,
  dayKey,
  downloadBlob,
  fromDayKey,
  openMenu,
  toast,
  toastError,
  uid,
  useAppData,
  useNow,
  useSettings,
} from '@/os/sdk';
import { Button, Field, Segmented, Sheet, Spacer, Toolbar } from '@/ui';

const COLORS = ['#0d6a6e', '#b3392f', '#a06000', '#3f6b34', '#2b5fa8', '#7b4a9e'];
const mins = (t: string) => +t.slice(0, 2) * 60 + +t.slice(3);
const hhmm = (m: number) =>
  `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

export default function Calendar() {
  const { weekStart, hour12 } = useSettings();
  const [events, setEvents] = useAppData<CalEvent[]>('calendar.events', []);
  const [view, setView] = useAppData<'month' | 'week' | 'day'>('calendar.view', 'month');
  const [cur, setCur] = useState(() => new Date());
  const [edit, setEdit] = useState<CalEvent | null>(null);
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
  const on = (k: string) =>
    events.filter((e) => occursOn(e, k)).sort((a, b) => a.start.localeCompare(b.start));
  const step = (d: number) =>
    setCur(
      view === 'month'
        ? new Date(cur.getFullYear(), cur.getMonth() + d, 1)
        : addDays(cur, d * (view === 'week' ? 7 : 1)),
    );
  const create = (date: string, start = '') =>
    setEdit({
      id: '',
      title: '',
      date,
      start,
      end: start ? hhmm(Math.min(1439, mins(start) + 60)) : '',
      color: COLORS[0],
      note: '',
      repeat: 'none',
      remind: start ? 10 : null,
    });
  const save = (e: CalEvent) => {
    setEvents((l) => (e.id ? l.map((x) => (x.id === e.id ? e : x)) : [...l, { ...e, id: uid() }]));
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
  const chip = (e: CalEvent, k: string) => (
    <button
      type="button"
      key={e.id + k}
      className="block w-full truncate rounded-[4px] px-1.5 py-0.5 text-left text-xs font-medium text-white"
      style={{ background: e.color }}
      onClick={(x) => (x.stopPropagation(), setEdit(e))}
    >
      {e.start && <span className="mr-1 tabular-nums opacity-85">{e.start}</span>}
      {e.title}
    </button>
  );
  return (
    <div className="flex h-full flex-col">
      <Toolbar>
        <Button aria-label="Previous" icon={<ChevronLeft size={17} />} onClick={() => step(-1)} />
        <Button onClick={() => setCur(new Date())}>Today</Button>
        <Button aria-label="Next" icon={<ChevronRight size={17} />} onClick={() => step(1)} />
        <h1 className="ml-1 truncate text-base font-semibold first-letter:uppercase">{label}</h1>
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
          className="hidden @xl:inline-flex"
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
              setEvents((l) => [...l, ...got]);
              toast(`${got.length} event${got.length === 1 ? '' : 's'} imported`);
            } catch (err) {
              toastError(err);
            }
          }}
        />
      </Toolbar>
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
          {days.map((d) => {
            const k = dayKey(d);
            const list = on(k);
            return (
              <div
                key={k}
                data-day={k}
                className={cx(
                  'min-w-0 cursor-default space-y-0.5 border-r border-b border-line p-1',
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
                {list.slice(0, 3).map((e) => chip(e, k))}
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
            {days.map((d) => {
              const k = dayKey(d);
              return (
                <div
                  key={k}
                  className="sticky top-0 z-20 min-w-0 space-y-0.5 border-b border-l border-line bg-surface p-1 text-center text-xs"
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
                    .filter((e) => !e.start)
                    .map((e) => chip(e, k))}
                </div>
              );
            })}
            <div className="relative" style={{ height: 24 * 48 }}>
              {Array.from({ length: 23 }, (_, i) => (
                <span
                  key={i}
                  className="absolute right-1.5 -translate-y-1/2 text-[11px] text-muted tabular-nums"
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
              const timed = on(k).filter((e) => e.start);
              return (
                <div
                  key={k}
                  className="relative border-l border-line"
                  style={{
                    height: 24 * 48,
                    backgroundImage: 'linear-gradient(var(--line) 1px, transparent 1px)',
                    backgroundSize: '100% 48px',
                  }}
                  onClick={(e) =>
                    e.target === e.currentTarget &&
                    create(k, hhmm(Math.floor((e.nativeEvent.offsetY / 48) * 2) * 30))
                  }
                >
                  {timed.map((e) => {
                    const a = mins(e.start);
                    const b = Math.max(a + 25, mins(e.end || e.start));
                    const clash = timed.filter(
                      (o) => mins(o.start) < b && Math.max(mins(o.start) + 25, mins(o.end || o.start)) > a,
                    );
                    const i = clash.indexOf(e);
                    return (
                      <button
                        type="button"
                        key={e.id}
                        className="absolute overflow-hidden rounded-[5px] border border-surface px-1.5 py-0.5 text-left text-xs leading-tight text-white"
                        style={{
                          top: (a / 60) * 48,
                          height: ((b - a) / 60) * 48,
                          left: `${(i / clash.length) * 100}%`,
                          width: `${100 / clash.length}%`,
                          background: e.color,
                        }}
                        onClick={() => setEdit(e)}
                      >
                        <b className="block truncate font-semibold">{e.title}</b>
                        {e.start} to {e.end}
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
          event={edit}
          onClose={() => setEdit(null)}
          onSave={save}
          onDelete={() => (setEvents((l) => l.filter((x) => x.id !== edit.id)), setEdit(null))}
        />
      )}
    </div>
  );
}

function EventSheet({
  event,
  onClose,
  onSave,
  onDelete,
}: {
  event: CalEvent;
  onClose: () => void;
  onSave: (e: CalEvent) => void;
  onDelete: () => void;
}) {
  const [e, setE] = useState(event);
  const p = (x: Partial<CalEvent>) => setE((v) => ({ ...v, ...x }));
  const bad = !e.title.trim() || !e.date || (!!e.start && !!e.end && e.end <= e.start);
  return (
    <Sheet
      title={event.id ? 'Edit event' : 'New event'}
      onClose={onClose}
      footer={
        <>
          {event.id && (
            <Button className="mr-auto" onClick={onDelete}>
              Delete
            </Button>
          )}
          <Button onClick={onClose}>Cancel</Button>
          <Button tone="primary" disabled={bad} onClick={() => onSave({ ...e, title: e.title.trim() })}>
            Save
          </Button>
        </>
      }
    >
      <Field label="Title">
        <input
          className="field"
          value={e.title}
          maxLength={120}
          onChange={(x) => p({ title: x.target.value })}
          onKeyDown={(x) => x.key === 'Enter' && !bad && onSave({ ...e, title: e.title.trim() })}
        />
      </Field>
      <Field label="Date">
        <input type="date" className="field" value={e.date} onChange={(x) => p({ date: x.target.value })} />
      </Field>
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          className="size-4 accent-accent"
          checked={!e.start}
          onChange={(x) =>
            p(
              x.target.checked
                ? { start: '', end: '', remind: null }
                : { start: '09:00', end: '10:00', remind: 10 },
            )
          }
        />{' '}
        All day
      </label>
      {e.start && (
        <div className="grid grid-cols-2 gap-3">
          <Field label="Starts">
            <input
              type="time"
              className="field"
              value={e.start}
              onChange={(x) =>
                x.target.value &&
                p({
                  start: x.target.value,
                  end: hhmm(
                    Math.min(
                      1439,
                      mins(x.target.value) + Math.max(15, mins(e.end || '01:00') - mins(e.start || '00:00')),
                    ),
                  ),
                })
              }
            />
          </Field>
          <Field label="Ends">
            <input type="time" className="field" value={e.end} onChange={(x) => p({ end: x.target.value })} />
          </Field>
        </div>
      )}
      {e.start && e.end && e.end <= e.start && (
        <p className="text-sm text-danger">The end must be after the start.</p>
      )}
      <div className="grid grid-cols-2 gap-3">
        <Field label="Repeat">
          <select
            className="field"
            value={e.repeat}
            onChange={(x) => p({ repeat: x.target.value as CalEvent['repeat'] })}
          >
            {fromDayKey(e.date || '2026-01-01') &&
              (['none', 'daily', 'weekly', 'monthly', 'yearly'] as const).map((r) => (
                <option key={r} value={r}>
                  {r === 'none' ? 'Never' : r[0].toUpperCase() + r.slice(1)}
                </option>
              ))}
          </select>
        </Field>
        {e.start && (
          <Field label="Reminder">
            <select
              className="field"
              value={e.remind ?? ''}
              onChange={(x) => p({ remind: x.target.value === '' ? null : +x.target.value })}
            >
              <option value="">None</option>
              <option value="0">At the start</option>
              {[5, 10, 30, 60].map((m) => (
                <option key={m} value={m}>
                  {m} minutes before
                </option>
              ))}
            </select>
          </Field>
        )}
      </div>
      <div role="group" aria-label="Colour" className="flex gap-2">
        {COLORS.map((c, i) => (
          <button
            type="button"
            key={c}
            aria-label={`Colour ${i + 1}`}
            aria-pressed={e.color === c}
            className={cx('size-7 rounded-full', e.color === c && 'outline-2 outline-offset-2 outline-fg')}
            style={{ background: c }}
            onClick={() => p({ color: c })}
          />
        ))}
      </div>
      <Field label="Notes">
        <textarea className="field" rows={3} value={e.note} onChange={(x) => p({ note: x.target.value })} />
      </Field>
    </Sheet>
  );
}
