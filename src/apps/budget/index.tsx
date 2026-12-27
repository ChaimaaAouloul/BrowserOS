// i18n: list
import { tr } from '@/i18n';
import { ChevronLeft, ChevronRight, Download, Plus } from 'lucide-react';
import { useState } from 'react';
import { askConfirm, cx, dayKey, deleteWithUndo, saveAs, toast, uid, useAppData } from '@/os/sdk';
import { changeFrom, inCurrency, inMonth, stopFrom, toCents, type Entry } from '@/lib/budget';
import { Button, Empty, Field, Segmented, Sheet, Toolbar } from '@/ui';
import { Year } from './Year';

const CATS = ['Home', 'Food', 'Transport', 'Health', 'Fun', 'Clothes', 'Bills', 'Other'];
const INCOME = ['Salary', 'Gift', 'Other income'];
const CURRENCIES = ['MAD', 'EUR', 'USD', 'GBP', 'CAD', 'CHF', 'JPY', 'INR', 'BRL', 'XOF'];
const csv = (s: string) => {
  // A leading = + - @ would run as a formula in spreadsheet programs.
  const t = /^[=+\-@]/.test(s) ? `'${s}` : s;
  return /[",\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
};
interface Draft extends Omit<Entry, 'cents'> {
  amount: string;
}
export default function Budget() {
  const [list, setList] = useAppData<Entry[]>('budget.entries', []);
  const [limits, setLimits] = useAppData<Record<string, number>>('budget.limits', {});
  const [currency, setCurrency] = useAppData('budget.currency', 'MAD');
  const [month, setMonth] = useState(() => dayKey(new Date()).slice(0, 7));
  const [view, setView] = useState<'month' | 'year'>('month');
  const [edit, setEdit] = useState<Draft | null>(null);
  const [plan, setPlan] = useState<Record<string, string> | null>(null);
  const money = (c: number) => inCurrency(c, currency);
  const now = inMonth(list, month);
  const sum = (k: Entry['kind']) => now.filter((e) => e.kind === k).reduce((a, e) => a + e.cents, 0);
  const [income, spent] = [sum('in'), sum('out')];
  const cats = [
    ...new Set([...now.filter((e) => e.kind === 'out').map((e) => e.cat), ...Object.keys(limits)]),
  ]
    .map((c) => ({
      c,
      used: now.filter((e) => e.kind === 'out' && e.cat === c).reduce((a, e) => a + e.cents, 0),
    }))
    .sort((a, b) => b.used - a.used);
  const top = Math.max(1, ...cats.map((c) => c.used));
  const move = (d: number) => {
    const t = new Date(+month.slice(0, 4), +month.slice(5) - 1 + d, 1);
    setMonth(dayKey(t).slice(0, 7));
  };
  const add = () => {
    const t = dayKey(new Date());
    setEdit({
      id: uid(),
      date: t.startsWith(month) ? t : `${month}-01`,
      amount: '',
      kind: 'out',
      cat: 'Food',
      note: '',
    });
  };
  const cents = edit ? toCents(edit.amount) : 0;
  const monthName = new Date(`${month}-15`).toLocaleDateString('en', { month: 'long', year: 'numeric' });
  /** One that repeats and has months before this one: they should not change without asking. */
  const hasPast = (e: Entry | undefined) => !!e?.monthly && e.date.slice(0, 7) < month;
  const save = async () => {
    if (!edit) return;
    const { amount: _, ...rest } = edit;
    const e: Entry = { ...rest, cents, note: edit.note.trim() };
    const old = list.find((x) => x.id === e.id);
    const same = old && (['cents', 'kind', 'cat', 'note', 'date'] as const).every((k) => old[k] === e[k]);
    if (hasPast(old) && !e.monthly) setList(stopFrom(list, e.id, month));
    else {
      const answer =
        hasPast(old) && !same
          ? await askConfirm({
              title: 'This entry repeats every month',
              body: `Change it from ${monthName} on, or in every month?`,
              ok: 'From this month',
              extra: 'Every month',
            })
          : 'extra';
      if (!answer) return;
      if (answer === true) setList(changeFrom(list, e, month, uid()));
      else setList(old ? list.map((x) => (x.id === e.id ? e : x)) : [...list, e]);
    }
    setMonth(e.monthly || hasPast(old) ? month : e.date.slice(0, 7));
    setEdit(null);
  };
  const remove = async () => {
    if (!edit) return;
    const answer = hasPast(list.find((x) => x.id === edit.id))
      ? await askConfirm({
          title: 'This entry repeats every month',
          body: `Stop it from ${monthName} on and keep the months before, or delete it everywhere?`,
          ok: 'Stop it',
          extra: 'Delete everywhere',
        })
      : 'extra';
    if (!answer) return;
    deleteWithUndo('budget.entries', edit.note || tr(edit.cat), () =>
      setList(answer === true ? stopFrom(list, edit.id, month) : list.filter((e) => e.id !== edit.id)),
    );
    setEdit(null);
  };
  return (
    <div className="flex h-full flex-col">
      <Toolbar>
        <Button
          icon={<ChevronLeft size={16} />}
          aria-label={view === 'year' ? 'Previous year' : 'Previous month'}
          onClick={() => move(view === 'year' ? -12 : -1)}
        />
        <h2 className="min-w-32 text-center font-semibold">
          {view === 'year' ? month.slice(0, 4) : monthName}
        </h2>
        <Button
          icon={<ChevronRight size={16} />}
          aria-label={view === 'year' ? 'Next year' : 'Next month'}
          onClick={() => move(view === 'year' ? 12 : 1)}
        />
        <Segmented
          label="View"
          value={view}
          onChange={setView}
          options={[
            { value: 'month', label: 'Month' },
            { value: 'year', label: 'Year' },
          ]}
        />
        <span className="flex-1" />
        <Button tone="primary" icon={<Plus size={16} />} onClick={add}>
          Add
        </Button>
        <select
          className="field w-auto!"
          aria-label="Currency"
          value={currency}
          onChange={(e) => setCurrency(e.target.value)}
        >
          {CURRENCIES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
        <Button
          tone="ghost"
          icon={<Download size={16} />}
          aria-label="Save this month as CSV"
          title="Save this month as CSV"
          disabled={!now.length || view === 'year'}
          onClick={async () => {
            const rows = now.map((e) =>
              [
                e.date,
                e.kind === 'in' ? 'Income' : 'Expense',
                e.cat,
                (e.cents / 100).toFixed(2),
                currency,
                e.note,
              ]
                .map(csv)
                .join(','),
            );
            if (
              await saveAs(
                `Date,Type,Category,Amount,Currency,Note\n${rows.join('\n')}\n`,
                `Budget ${month}.csv`,
                'documents',
              )
            )
              toast('Saved to Documents');
          }}
        />
      </Toolbar>
      {view === 'year' && (
        <Year
          list={list}
          year={+month.slice(0, 4)}
          thisMonth={dayKey(new Date()).slice(0, 7)}
          money={money}
          onOpen={(m) => (setMonth(m), setView('month'))}
        />
      )}
      <div
        hidden={view === 'year'}
        className="grid min-h-0 flex-1 auto-rows-min gap-6 overflow-y-auto p-5 @2xl:grid-cols-[1fr_19rem]"
      >
        <dl className="grid grid-cols-3 gap-2 @2xl:col-span-2">
          {[
            ['Came in', income],
            ['Went out', spent],
            ['Left', income - spent],
          ].map(([k, v]) => (
            <div key={k} className="rounded-ui bg-sunken p-3 @md:p-4">
              <dt className="text-sm text-muted">{tr(String(k))}</dt>
              <dd
                className={cx(
                  'text-sm font-bold tabular-nums wrap-anywhere @md:text-xl @2xl:text-3xl',
                  k === 'Left' && (v as number) < 0 && 'text-danger',
                )}
              >
                {money(v as number)}
              </dd>
            </div>
          ))}
        </dl>
        <section aria-label="Entries">
          {!now.length && (
            <Empty title="Nothing this month">Add what you spend or earn. It stays on this device.</Empty>
          )}
          <ul>
            {now.map((e, i) => (
              <li key={e.id}>
                {now[i - 1]?.date !== e.date && (
                  <h3 className="mt-3 mb-1 text-sm text-muted first:mt-0">
                    {new Date(`${e.date}T12:00`).toLocaleDateString('en', {
                      weekday: 'long',
                      day: 'numeric',
                      month: 'long',
                    })}
                  </h3>
                )}
                <button
                  className="flex min-h-12 w-full items-center gap-3 rounded-ui px-3 text-start hover:bg-tint"
                  onClick={() =>
                    setEdit({ ...list.find((x) => x.id === e.id)!, amount: String(e.cents / 100) })
                  }
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{e.note || tr(e.cat)}</span>
                    <span className="block text-xs text-muted">
                      {tr(e.cat)}
                      {e.monthly && ', every month'}
                    </span>
                  </span>
                  <span
                    className={cx(
                      'font-semibold tabular-nums',
                      e.kind === 'in' && 'text-[#2c8157] dark:text-[#6fc495]',
                    )}
                  >
                    {e.kind === 'in' ? '+' : '−'}
                    {money(e.cents)}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
        <section>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-lg font-bold">Where it goes</h2>
            <Button
              onClick={() =>
                setPlan(Object.fromEntries(CATS.map((c) => [c, limits[c] ? String(limits[c] / 100) : ''])))
              }
            >
              Set limits
            </Button>
          </div>
          <ul className="grid gap-4">
            {cats.map(({ c, used }) => {
              const max = limits[c];
              const over = !!max && used > max;
              return (
                <li key={c}>
                  <div className="flex justify-between text-sm">
                    <span>{tr(c)}</span>
                    <span className={cx('tabular-nums', over && 'font-semibold text-danger')}>
                      {money(used)}
                      {max ? ` of ${money(max)}` : ''}
                    </span>
                  </div>
                  <div className="mt-1 h-2 overflow-hidden rounded-full bg-sunken">
                    <div
                      className={cx('h-full rounded-full', over ? 'bg-danger' : 'bg-accent')}
                      style={{ width: `${Math.min(100, (used / (max || top)) * 100)}%` }}
                    />
                  </div>
                  {over && <p className="mt-1 text-xs text-danger">{money(used - max)} over the limit</p>}
                </li>
              );
            })}
          </ul>
          {!cats.length && <p className="text-sm text-muted">Spending per category appears here.</p>}
        </section>
      </div>
      {edit && (
        <Sheet
          title={list.some((e) => e.id === edit.id) ? 'Edit entry' : 'New entry'}
          onClose={() => setEdit(null)}
          footer={
            <>
              {list.some((e) => e.id === edit.id) && <Button onClick={() => void remove()}>Delete</Button>}
              <Button tone="primary" disabled={!cents || !edit.date} onClick={() => void save()}>
                Save
              </Button>
            </>
          }
        >
          <div className="grid gap-3">
            <Segmented
              label="Type"
              value={edit.kind}
              onChange={(kind: Entry['kind']) =>
                setEdit({ ...edit, kind, cat: kind === 'in' ? 'Salary' : 'Food' })
              }
              options={[
                { value: 'out', label: 'Spent' },
                { value: 'in', label: 'Received' },
              ]}
            />
            <Field label={`Amount in ${currency}`}>
              <input
                className="field text-xl!"
                inputMode="decimal"
                autoFocus
                value={edit.amount}
                onChange={(e) => setEdit({ ...edit, amount: e.target.value })}
              />
            </Field>
            <Field label="Category">
              <select
                className="field"
                value={edit.cat}
                onChange={(e) => setEdit({ ...edit, cat: e.target.value })}
              >
                {(edit.kind === 'in' ? INCOME : CATS).map((c) => (
                  <option key={c} value={c}>
                    {tr(c)}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Note">
              <input
                className="field"
                value={edit.note}
                onChange={(e) => setEdit({ ...edit, note: e.target.value })}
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
                checked={!!edit.monthly}
                onChange={(e) => setEdit({ ...edit, monthly: e.target.checked })}
              />
              Repeats every month
            </label>
          </div>
        </Sheet>
      )}
      {plan && (
        <Sheet
          title="Monthly limits"
          onClose={() => setPlan(null)}
          footer={
            <Button
              tone="primary"
              onClick={() => {
                setLimits(
                  Object.fromEntries(
                    Object.entries(plan).flatMap(([c, v]) => (toCents(v) ? [[c, toCents(v)]] : [])),
                  ),
                );
                setPlan(null);
              }}
            >
              Save
            </Button>
          }
        >
          <div className="grid grid-cols-2 gap-3">
            {CATS.map((c) => (
              <Field key={c} label={tr(c)}>
                <input
                  className="field"
                  inputMode="decimal"
                  placeholder="No limit"
                  value={plan[c]}
                  onChange={(e) => setPlan({ ...plan, [c]: e.target.value })}
                />
              </Field>
            ))}
          </div>
        </Sheet>
      )}
    </div>
  );
}
