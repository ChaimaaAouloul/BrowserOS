import { Plus } from 'lucide-react';
import { useState } from 'react';
import { cx, dayKey, fromDayKey, uid, useAppData, useNow } from '@/os/sdk';
import { Button, Empty, Field, Sheet, Toolbar } from '@/ui';

export interface Count {
  id: string;
  name: string;
  date: string;
  color: string;
  yearly: boolean;
}
const COLORS = ['#ecd9c4', '#cfe3dd', '#d6dcec', '#d9e6c6', '#ecd0d3', '#eee1b8'];
/** Days from `today` to the event; yearly ones look at the next time, others may be negative. */
export function daysTo(c: Pick<Count, 'date' | 'yearly'>, today: string): number {
  const t = fromDayKey(today);
  let d = fromDayKey(c.date);
  if (c.yearly) {
    const on = (y: number) => {
      const x = new Date(y, d.getMonth(), d.getDate());
      // 29 February falls on the 28th in other years.
      return x.getMonth() === d.getMonth() ? x : new Date(y, d.getMonth() + 1, 0);
    };
    const n = on(t.getFullYear());
    d = n < t ? on(t.getFullYear() + 1) : n;
  }
  return Math.round((d.getTime() - t.getTime()) / 86400000);
}
export default function Countdowns() {
  const [list, setList] = useAppData<Count[]>('countdowns', []);
  const [edit, setEdit] = useState<Count | null>(null);
  const today = dayKey(useNow(60000));
  const sorted = list
    .map((c) => ({ ...c, d: daysTo(c, today) }))
    .sort((a, b) => Number(a.d < 0) - Number(b.d < 0) || (a.d < 0 ? b.d - a.d : a.d - b.d));
  const add = () =>
    setEdit({ id: uid(), name: '', date: today, color: COLORS[list.length % COLORS.length], yearly: false });
  return (
    <div className="flex h-full flex-col">
      <Toolbar>
        <span className="flex-1" />
        <Button tone="primary" icon={<Plus size={15} />} onClick={add}>
          New countdown
        </Button>
      </Toolbar>
      {!list.length ? (
        <Empty title="What are you looking forward to?">
          A trip, a birthday, an exam, or a day worth remembering.
        </Empty>
      ) : (
        <ul className="grid min-h-0 flex-1 auto-rows-min grid-cols-1 gap-3 overflow-y-auto p-4 @md:grid-cols-2 @3xl:grid-cols-3">
          {sorted.map((c) => (
            <li key={c.id}>
              <button
                onClick={() => setEdit(list.find((x) => x.id === c.id)!)}
                className="grid w-full gap-1 rounded-ui p-5 text-left text-[#1c2f36] transition-[translate] hover:-translate-y-0.5"
                style={{ background: c.color }}
              >
                <span className="text-lg leading-tight font-semibold wrap-anywhere">{c.name}</span>
                <span className="text-5xl font-bold tabular-nums">
                  {c.d === 0 ? 'Today' : Math.abs(c.d).toLocaleString('en')}
                </span>
                <span className="text-sm">
                  {c.d !== 0 && `${Math.abs(c.d) === 1 ? 'day' : 'days'} ${c.d > 0 ? 'to go' : 'ago'}, `}
                  {fromDayKey(c.date).toLocaleDateString('en', {
                    day: 'numeric',
                    month: 'long',
                    year: c.yearly ? undefined : 'numeric',
                  })}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {edit && (
        <Sheet
          title={list.some((c) => c.id === edit.id) ? 'Edit countdown' : 'New countdown'}
          onClose={() => setEdit(null)}
          footer={
            <>
              {list.some((c) => c.id === edit.id) && (
                <Button
                  onClick={() => {
                    setList(list.filter((c) => c.id !== edit.id));
                    setEdit(null);
                  }}
                >
                  Delete
                </Button>
              )}
              <Button
                tone="primary"
                disabled={!edit.name.trim() || !edit.date}
                onClick={() => {
                  const e = { ...edit, name: edit.name.trim() };
                  setList(
                    list.some((c) => c.id === e.id) ? list.map((c) => (c.id === e.id ? e : c)) : [...list, e],
                  );
                  setEdit(null);
                }}
              >
                Save
              </Button>
            </>
          }
        >
          <div className="grid gap-3">
            <Field label="Name">
              <input
                className="field"
                autoFocus
                value={edit.name}
                onChange={(e) => setEdit({ ...edit, name: e.target.value })}
              />
            </Field>
            <Field label="Date">
              <input
                className="field"
                type="date"
                value={edit.date}
                onChange={(e) => setEdit({ ...edit, date: e.target.value })}
              />
            </Field>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                className="size-4 accent-(--color-accent)"
                checked={edit.yearly}
                onChange={(e) => setEdit({ ...edit, yearly: e.target.checked })}
              />
              Every year
            </label>
            <div className="flex gap-2" role="radiogroup" aria-label="Colour">
              {COLORS.map((c, i) => (
                <button
                  key={c}
                  role="radio"
                  aria-checked={edit.color === c}
                  aria-label={`Colour ${i + 1}`}
                  onClick={() => setEdit({ ...edit, color: c })}
                  className={cx(
                    'size-9 rounded-ui border border-line',
                    edit.color === c && 'outline-3 outline-offset-2 outline-accent',
                  )}
                  style={{ background: c }}
                />
              ))}
            </div>
          </div>
        </Sheet>
      )}
    </div>
  );
}
