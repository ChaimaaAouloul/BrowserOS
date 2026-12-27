// i18n: list
import { tr } from '@/i18n';
import { ArrowLeft, CalendarDays, Flag, Inbox, ListPlus, Repeat2, Star, Trash2, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { Task } from '@/lib/data-types';
import { readRepeat, tick, type Repeat } from '@/lib/tasks';
import {
  addDays,
  askConfirm,
  askText,
  cx,
  dayKey,
  deleteWithUndo,
  fromDayKey,
  play,
  uid,
  useAppData,
} from '@/os/sdk';
import { Button, Empty, Field, Sheet, Split } from '@/ui';

const PRIO = ['None', 'Low', 'Medium', 'High'] as const;
const REPEATS: { id: Repeat | ''; name: string }[] = [
  { id: '', name: 'Never' },
  { id: 'day', name: 'Every day' },
  { id: 'workdays', name: 'Monday to Friday' },
  { id: 'week', name: 'Every week' },
  { id: 'month', name: 'Every month' },
  { id: 'year', name: 'Every year' },
];
const PCOL = ['var(--muted)', '#2f7fb0', '#b87400', '#c5382b'];
const SMART = [
  { id: '@today', name: 'Today', icon: Star },
  { id: '@soon', name: 'Next 7 days', icon: CalendarDays },
  { id: '@all', name: 'All tasks', icon: Inbox },
];

export default function Tasks() {
  const [tasks, setTasks] = useAppData<Task[]>('tasks.items', []);
  const [lists, setLists] = useAppData<string[]>('tasks.lists', ['Inbox', 'Home', 'Work']);
  const [view, setView] = useState('@all');
  const [text, setText] = useState('');
  const [edit, setEdit] = useState<Task | null>(null);
  const [open, setOpen] = useState(true);
  const [showDone, setShowDone] = useState(false);
  const today = dayKey();
  const week = dayKey(addDays(new Date(), 7));
  const match = (t: Task, v: string) =>
    v === '@all'
      ? true
      : v === '@today'
        ? !!t.due && t.due <= today
        : v === '@soon'
          ? !!t.due && t.due <= week
          : t.list === v;
  const shown = useMemo(
    () =>
      tasks
        .filter((t) => match(t, view))
        .sort(
          (a, b) =>
            +a.done - +b.done ||
            b.priority - a.priority ||
            (a.due ?? '9').localeCompare(b.due ?? '9') ||
            b.created - a.created,
        ),
    [tasks, view],
  );
  const active = shown.filter((t) => !t.done);
  const done = shown.filter((t) => t.done);
  const patch = (id: string, p: Partial<Task>) =>
    setTasks((l) => l.map((t) => (t.id === id ? { ...t, ...p } : t)));
  const add = (e: React.FormEvent) => {
    e.preventDefault();
    let title = text.trim();
    if (!title) return;
    // "Call mum !!! tomorrow" works too, in every language of the interface.
    const bang = /(?:^|\s)(!{1,3})(?=\s|$)/.exec(title);
    if (bang) title = title.replace(bang[0], ' ').trim();
    const [short, repeat] = readRepeat(title);
    title = short;
    let due: string | null = view === '@today' ? today : null;
    const day = /\s(today|tomorrow|aujourd['’]hui|demain|hoy|(?<!la )mañana|اليوم|غد[ًا]+)$/i
      .exec(` ${title}`)?.[1]
      .toLowerCase();
    if (day && title.toLowerCase() !== day) {
      due = /^(today|auj|hoy|اليوم)/.test(day) ? today : dayKey(addDays(new Date(), 1));
      title = title.slice(0, -day.length).trim();
    }
    setTasks((l) => [
      {
        id: uid(),
        title: title || text.trim(),
        done: false,
        priority: (bang?.[1].length ?? 0) as Task['priority'],
        list: view[0] === '@' ? lists[0] : view,
        // Something that repeats has to start on a day.
        due: due ?? (repeat ? today : null),
        repeat,
        note: '',
        created: Date.now(),
      },
      ...l,
    ]);
    setText('');
  };
  const dueLabel = (d: string) =>
    d === today
      ? 'Today'
      : d === dayKey(addDays(new Date(), 1))
        ? 'Tomorrow'
        : fromDayKey(d).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
  const row = (t: Task) => (
    <li key={t.id}>
      <div className="flex items-center gap-1 rounded-ui pe-1 hover:bg-sunken">
        <label className="grid size-10 shrink-0 place-items-center">
          <input
            type="checkbox"
            aria-label={`Complete ${t.title}`}
            className="size-[1.15rem] accent-accent"
            checked={t.done}
            onChange={(e) => (
              setTasks((l) => tick(l, t.id, e.target.checked, today, uid())),
              e.target.checked && play('tap')
            )}
          />
        </label>
        <button
          type="button"
          className="flex min-h-10 min-w-0 flex-1 items-center gap-2 text-start text-sm"
          onClick={() => setEdit(t)}
        >
          <span className={cx('min-w-0 flex-1 truncate', t.done && 'text-muted line-through')}>
            {t.title}
            {t.note && <span className="ms-2 text-xs text-muted">{t.note.split('\n')[0]}</span>}
          </span>
          {t.priority > 0 && !t.done && (
            <Flag
              size={14}
              fill={PCOL[t.priority]}
              color={PCOL[t.priority]}
              aria-label={`${PRIO[t.priority]} priority`}
            />
          )}
          {t.due && (
            <span
              className={cx(
                'shrink-0 text-xs',
                !t.done && t.due < today ? 'font-semibold text-danger' : 'text-muted',
              )}
            >
              {!t.done && t.due < today && 'Late: '}
              {dueLabel(t.due)}
            </span>
          )}
          {t.repeat && !t.done && (
            <Repeat2
              size={14}
              className="shrink-0 text-muted"
              aria-label={tr(REPEATS.find((r) => r.id === t.repeat)!.name)}
            />
          )}
        </button>
      </div>
      {!t.done && !!t.steps?.length && (
        <ul aria-label={`Steps of ${t.title}`} className="ms-9 mb-1">
          {t.steps.map((s, i) => (
            <li key={i}>
              <label className="flex min-h-8 items-center gap-2 text-[0.8125rem] pointer-coarse:min-h-10">
                <input
                  type="checkbox"
                  className="size-4 flex-none accent-accent"
                  checked={s.done}
                  onChange={(e) =>
                    patch(t.id, {
                      steps: t.steps!.map((x, k) => (k === i ? { ...x, done: e.target.checked } : x)),
                    })
                  }
                />
                <span className={cx('min-w-0', s.done && 'text-muted line-through')}>{s.text}</span>
              </label>
            </li>
          ))}
        </ul>
      )}
    </li>
  );
  const name = SMART.find((s) => s.id === view)?.name ?? view;
  return (
    <Split
      showMain={open}
      width={200}
      side={
        <div className="grid gap-0.5 overflow-y-auto p-2">
          {[...SMART, ...lists.map((l) => ({ id: l, name: l, icon: null }))].map((s, i) => (
            <button
              type="button"
              key={s.id}
              className={cx('row', i === SMART.length && 'mt-3')}
              aria-current={view === s.id}
              onClick={() => (setView(s.id), setOpen(true))}
            >
              {s.icon ? <s.icon size={16} /> : <span className="mx-1 size-2 rounded-full bg-accent" />}
              <span className="flex-1 truncate">{tr(s.name)}</span>
              <span className="text-xs text-muted tabular-nums">
                {tasks.filter((t) => !t.done && match(t, s.id)).length || ''}
              </span>
            </button>
          ))}
          <button
            type="button"
            className="row text-muted"
            onClick={() =>
              void askText({ title: 'New list', ok: 'Create' }).then(
                (n) => n && !lists.includes(n) && n[0] !== '@' && (setLists((l) => [...l, n]), setView(n)),
              )
            }
          >
            <ListPlus size={16} /> New list
          </button>
        </div>
      }
    >
      <header className="flex items-center gap-2 px-3 pt-3">
        <Button
          className="@xl:hidden"
          tone="ghost"
          aria-label="Lists"
          icon={<ArrowLeft size={17} />}
          onClick={() => setOpen(false)}
        />
        <h1 className="flex-1 truncate text-xl font-bold">{tr(name)}</h1>
        {view[0] !== '@' && lists.length > 1 && (
          <Button
            tone="ghost"
            aria-label="Delete list"
            icon={<Trash2 size={15} />}
            onClick={async () => {
              const n = tasks.filter((t) => t.list === view).length;
              if (
                !(await askConfirm({
                  title: `Delete the list “${tr(view)}”?`,
                  body: n
                    ? `Its ${n} task${n > 1 ? 's' : ''} will move to ${tr(lists.find((l) => l !== view)!)}.`
                    : undefined,
                  ok: 'Delete list',
                  danger: true,
                }))
              )
                return;
              const to = lists.find((l) => l !== view)!;
              setTasks((l) => l.map((t) => (t.list === view ? { ...t, list: to } : t)));
              setLists((l) => l.filter((x) => x !== view));
              setView('@all');
            }}
          />
        )}
      </header>
      <form onSubmit={add} className="flex gap-2 p-3">
        <input
          aria-label="New task"
          placeholder="Add a task. Try “Buy bread tomorrow !!”"
          className="field min-w-0 flex-1"
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        <Button type="submit" tone="primary">
          Add
        </Button>
      </form>
      <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-3">
        <ul>{active.map(row)}</ul>
        {!active.length && (
          <Empty title={done.length ? 'All done' : 'Nothing here yet'}>
            {done.length ? 'Enjoy the quiet.' : 'Type above to add your first task.'}
          </Empty>
        )}
        {done.length > 0 && (
          <>
            <button
              type="button"
              aria-expanded={showDone}
              className="mt-2 px-2 py-1 text-[0.8125rem] font-medium text-muted hover:text-fg"
              onClick={() => setShowDone(!showDone)}
            >
              {showDone ? 'Hide' : 'Show'} {done.length} completed
            </button>
            {showDone && <ul>{done.map(row)}</ul>}
          </>
        )}
      </div>
      {edit && (
        <Sheet
          title="Task"
          onClose={() => setEdit(null)}
          footer={
            <>
              <Button
                className="me-auto"
                onClick={() => {
                  deleteWithUndo('tasks.items', edit.title, () =>
                    setTasks((l) => l.filter((t) => t.id !== edit.id)),
                  );
                  setEdit(null);
                }}
              >
                Delete
              </Button>
              <Button onClick={() => setEdit(null)}>Cancel</Button>
              <Button
                tone="primary"
                disabled={!edit.title.trim()}
                onClick={() => {
                  const was = tasks.find((t) => t.id === edit.id);
                  patch(edit.id, {
                    ...edit,
                    due: edit.due ?? (edit.repeat ? today : null),
                    monthDay: was?.due === edit.due ? edit.monthDay : undefined,
                    steps: edit.steps?.filter((s) => s.text.trim()),
                  });
                  setEdit(null);
                }}
              >
                Save
              </Button>
            </>
          }
        >
          <Field label="Title">
            <input
              className="field"
              value={edit.title}
              onChange={(e) => setEdit({ ...edit, title: e.target.value })}
            />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Due">
              <input
                type="date"
                className="field"
                value={edit.due ?? ''}
                onChange={(e) => setEdit({ ...edit, due: e.target.value || null })}
              />
            </Field>
            <Field label="Priority">
              <select
                className="field"
                value={edit.priority}
                onChange={(e) => setEdit({ ...edit, priority: +e.target.value as Task['priority'] })}
              >
                {PRIO.map((p, i) => (
                  <option key={p} value={i}>
                    {tr(p)}
                  </option>
                ))}
              </select>
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Repeat">
              <select
                className="field"
                value={edit.repeat ?? ''}
                onChange={(e) => setEdit({ ...edit, repeat: (e.target.value as Repeat) || undefined })}
              >
                {REPEATS.map((r) => (
                  <option key={r.id} value={r.id}>
                    {tr(r.name)}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="List">
              <select
                className="field"
                value={edit.list}
                onChange={(e) => setEdit({ ...edit, list: e.target.value })}
              >
                {lists.map((l) => (
                  <option key={l} value={l}>
                    {tr(l)}
                  </option>
                ))}
              </select>
            </Field>
          </div>
          <div className="grid gap-1 text-sm">
            <span className="text-muted">Smaller steps</span>
            {(edit.steps ?? []).map((s, i) => (
              <div key={i} className="flex gap-1">
                <input
                  className="field min-w-0 flex-1"
                  aria-label={`Step ${i + 1}`}
                  autoFocus={!s.text}
                  value={s.text}
                  onChange={(e) =>
                    setEdit({
                      ...edit,
                      steps: edit.steps!.map((x, k) => (k === i ? { ...x, text: e.target.value } : x)),
                    })
                  }
                  onKeyDown={(e) => {
                    if (e.key !== 'Enter' || !s.text.trim()) return;
                    e.preventDefault();
                    const steps = [...edit.steps!];
                    steps.splice(i + 1, 0, { text: '', done: false });
                    setEdit({ ...edit, steps });
                  }}
                />
                <Button
                  tone="ghost"
                  aria-label={`Delete step ${i + 1}`}
                  icon={<X size={15} />}
                  onClick={() => setEdit({ ...edit, steps: edit.steps!.filter((_, k) => k !== i) })}
                />
              </div>
            ))}
            <Button
              className="justify-self-start"
              onClick={() => setEdit({ ...edit, steps: [...(edit.steps ?? []), { text: '', done: false }] })}
            >
              Add a step
            </Button>
          </div>
          <Field label="Notes">
            <textarea
              className="field"
              rows={4}
              value={edit.note}
              onChange={(e) => setEdit({ ...edit, note: e.target.value })}
            />
          </Field>
        </Sheet>
      )}
    </Split>
  );
}
