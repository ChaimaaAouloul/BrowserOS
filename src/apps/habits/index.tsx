// i18n: list
import { tr } from '@/i18n';
import { Check, Flame, Pencil, Plus } from 'lucide-react';
import { useState } from 'react';
import { addDays, askConfirm, cx, dayKey, fromDayKey, play, uid, useAppData, useSettings } from '@/os/sdk';
import { Button, Empty, Field, Segmented, Sheet } from '@/ui';
import { streaks, type Habit } from './logic';

const COLORS = ['#3f8f6d', '#2f7fb0', '#c8623a', '#a8873a', '#8a5f9e', '#b84f5f'];
const NAMES = ['Green', 'Blue', 'Orange', 'Ochre', 'Purple', 'Rose'];
const IDEAS = ['Drink water', 'Walk 20 minutes', 'Read 10 pages', 'Stretch', 'No phone in bed'];

export default function Habits() {
  const [habits, setHabits] = useAppData<Habit[]>('habits.items', []);
  const start = useSettings((s) => s.weekStart);
  const [edit, setEdit] = useState<Habit | null>(null);
  const [year, setYear] = useState<string | null>(null);
  const today = dayKey();
  const week = Array.from({ length: 7 }, (_, i) => addDays(new Date(), i - 6));
  const toggle = (id: string, k: string) =>
    setHabits((l) =>
      l.map((h) => {
        if (h.id !== id) return h;
        const done = { ...h.done };
        if (done[k]) delete done[k];
        else ((done[k] = 1), play('tap'));
        return { ...h, done };
      }),
    );
  const make = (name = ''): Habit => ({
    id: uid(),
    name,
    color: COLORS[habits.length % COLORS.length],
    days: [0, 1, 2, 3, 4, 5, 6],
    done: {},
    created: Date.now(),
  });
  const due = habits.filter((h) => h.days.includes(new Date().getDay()));
  const doneToday = due.filter((h) => h.done[today]).length;
  return (
    <div className="flex h-full flex-col">
      <header className="flex items-center gap-3 px-4 pt-4 pb-3">
        <div className="flex-1">
          <h1 className="text-xl font-bold">Habits</h1>
          <p className="text-sm text-muted">
            {due.length
              ? doneToday === due.length
                ? 'Everything done for today'
                : `${doneToday} of ${due.length} done today`
              : 'Small steps, every day'}
          </p>
        </div>
        <Button tone="primary" icon={<Plus size={16} />} onClick={() => setEdit(make())}>
          New habit
        </Button>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4">
        {!habits.length ? (
          <Empty title="Start with one small habit">
            Pick an idea or create your own.
            <span className="flex flex-wrap justify-center gap-2">
              {IDEAS.map((n) => (
                <Button key={n} onClick={() => setHabits((l) => [...l, make(tr(n))])}>
                  {tr(n)}
                </Button>
              ))}
            </span>
          </Empty>
        ) : (
          <ul className="grid gap-3">
            {habits.map((h) => {
              const s = streaks(h, today);
              return (
                <li key={h.id} className="rounded-[calc(var(--radius)*1.3)] border border-line p-3">
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
                    <div className="min-w-36 flex-1">
                      <h2 className="font-semibold">{h.name}</h2>
                      <p className="flex items-center gap-1 text-sm text-muted">
                        <Flame size={14} color={s.current ? h.color : 'currentColor'} />
                        {s.current} in a row, best {s.best}
                      </p>
                    </div>
                    <div className="flex gap-1.5">
                      {week.map((d) => {
                        const k = dayKey(d);
                        const on = !!h.done[k];
                        return (
                          <div key={k} className="grid justify-items-center gap-1 text-xs text-muted">
                            <span aria-hidden>{d.toLocaleDateString(undefined, { weekday: 'narrow' })}</span>
                            <button
                              type="button"
                              aria-pressed={on}
                              aria-label={`${h.name}, ${d.toLocaleDateString(undefined, { weekday: 'long' })}`}
                              className={cx(
                                'grid size-8 place-items-center rounded-full border-2 pointer-coarse:size-9',
                                !h.days.includes(d.getDay()) && !on && 'border-dashed',
                                k === today && !on && 'bg-raised',
                              )}
                              style={{
                                borderColor: on ? h.color : 'var(--line)',
                                background: on ? h.color : undefined,
                              }}
                              onClick={() => toggle(h.id, k)}
                            >
                              {on && <Check size={16} color="#fff" strokeWidth={3} />}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                    <div className="flex">
                      <Button
                        tone="ghost"
                        aria-expanded={year === h.id}
                        onClick={() => setYear(year === h.id ? null : h.id)}
                      >
                        Year
                      </Button>
                      <Button
                        tone="ghost"
                        aria-label={`Edit ${h.name}`}
                        icon={<Pencil size={15} />}
                        onClick={() => setEdit(h)}
                      />
                    </div>
                  </div>
                  {year === h.id && <Year habit={h} weekStart={start} />}
                </li>
              );
            })}
          </ul>
        )}
      </div>
      {edit && (
        <Sheet
          title={habits.some((h) => h.id === edit.id) ? 'Edit habit' : 'New habit'}
          onClose={() => setEdit(null)}
          footer={
            <>
              {habits.some((h) => h.id === edit.id) && (
                <Button
                  className="me-auto"
                  onClick={async () => {
                    if (
                      await askConfirm({
                        title: `Delete “${edit.name}”?`,
                        body: 'Its history will be deleted too.',
                        ok: 'Delete',
                        danger: true,
                      })
                    )
                      (setHabits((l) => l.filter((h) => h.id !== edit.id)), setEdit(null));
                  }}
                >
                  Delete
                </Button>
              )}
              <Button onClick={() => setEdit(null)}>Cancel</Button>
              <Button
                tone="primary"
                disabled={!edit.name.trim() || !edit.days.length}
                onClick={() => {
                  const h = { ...edit, name: edit.name.trim() };
                  setHabits((l) =>
                    l.some((x) => x.id === h.id) ? l.map((x) => (x.id === h.id ? h : x)) : [...l, h],
                  );
                  setEdit(null);
                }}
              >
                Save
              </Button>
            </>
          }
        >
          <Field label="Name">
            <input
              className="field"
              value={edit.name}
              placeholder="Read 10 pages"
              onChange={(e) => setEdit({ ...edit, name: e.target.value })}
            />
          </Field>
          <div role="group" aria-label="Days" className="flex gap-1.5">
            {Array.from({ length: 7 }, (_, i) => {
              const d = (i + start) % 7;
              const on = edit.days.includes(d);
              const name = (w: 'long' | 'narrow') =>
                new Date(2023, 0, 1 + d).toLocaleDateString(undefined, { weekday: w });
              return (
                <button
                  key={d}
                  type="button"
                  aria-pressed={on}
                  aria-label={name('long')}
                  className={cx(
                    'size-9 rounded-full text-sm font-medium',
                    on ? 'bg-accent text-on-accent' : 'bg-raised text-fg',
                  )}
                  onClick={() =>
                    setEdit({ ...edit, days: on ? edit.days.filter((x) => x !== d) : [...edit.days, d] })
                  }
                >
                  {name('narrow')}
                </button>
              );
            })}
          </div>
          <Segmented
            label="Colour"
            value={edit.color}
            onChange={(color) => setEdit({ ...edit, color })}
            options={COLORS.map((c, i) => ({
              value: c,
              title: tr(NAMES[i]),
              label: <span className="mx-auto block size-4 rounded-full" style={{ background: c }} />,
            }))}
          />
        </Sheet>
      )}
    </div>
  );
}
function Year({ habit, weekStart }: { habit: Habit; weekStart: number }) {
  const today = new Date();
  const from = addDays(today, -52 * 7 - ((today.getDay() - weekStart + 7) % 7));
  const total = Object.keys(habit.done).length;
  return (
    <figure className="mt-3 overflow-x-auto" tabIndex={0} aria-label={`Year of ${habit.name}`}>
      <svg width={53 * 12} height={7 * 12} role="img" aria-label={`${total} days done`}>
        {Array.from({ length: 53 * 7 }, (_, i) => {
          const d = addDays(from, i);
          if (d > today) return null;
          const k = dayKey(d);
          return (
            <rect
              key={k}
              x={Math.floor(i / 7) * 12}
              y={(i % 7) * 12}
              width="10"
              height="10"
              rx="2"
              fill={habit.done[k] ? habit.color : 'var(--raised)'}
            >
              <title>{fromDayKey(k).toLocaleDateString()}</title>
            </rect>
          );
        })}
      </svg>
      <figcaption className="mt-1 text-sm text-muted">
        {total} {total === 1 ? 'day' : 'days'} done in total
      </figcaption>
    </figure>
  );
}
