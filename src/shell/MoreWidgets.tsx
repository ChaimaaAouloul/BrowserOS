// i18n: list
import { tr } from '@/i18n';
import { Bone, Hand, Plus, ToyBrick } from 'lucide-react';
import { useState } from 'react';
import { Body } from '@/apps/pet/Body';
import { care, mood, passTime, type Act, type Pet } from '@/apps/pet/logic';
import { inCurrency, inMonth, type Entry } from '@/lib/budget';
import { addTo, firstList, split, type List } from '@/lib/shopping';
import { kindLabel } from '@/os/mime';
import { launch, openFile } from '@/os/registry';
import { useAppData, useFilesOf, useNow } from '@/os/sdk';
import { cx, dayKey } from '@/os/util';

export const Head = ({ app, children }: { app: string; children: string }) => (
  <button type="button" className="px-1 pb-1 font-semibold hover:underline" onClick={() => launch(app)}>
    {children}
  </button>
);

export function BudgetWidget() {
  const [list] = useAppData<Entry[]>('budget.entries', []);
  const [limits] = useAppData<Record<string, number>>('budget.limits', {});
  const [currency] = useAppData('budget.currency', 'MAD');
  const now = inMonth(list, dayKey(useNow(60_000)).slice(0, 7));
  const sum = (k: Entry['kind']) => now.filter((e) => e.kind === k).reduce((a, e) => a + e.cents, 0);
  const [income, spent] = [sum('in'), sum('out')];
  // Compared with what came in, or with the limits when no income was written down.
  const most = income || Object.values(limits).reduce((a, b) => a + b, 0);
  const left = most - spent;
  return (
    <div className="w-56 p-3 text-sm">
      <Head app="budget">Budget this month</Head>
      {now.length ? (
        <div className="px-1">
          <p className="text-2xl leading-tight font-semibold tabular-nums">{inCurrency(spent, currency)}</p>
          <p className="opacity-75">
            {!most
              ? 'spent so far'
              : left < 0
                ? `spent, ${inCurrency(-left, currency)} too much`
                : `spent, ${inCurrency(left, currency)} left`}
          </p>
          {most > 0 && (
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-current/15">
              <div
                className={cx('h-full rounded-full', left < 0 ? 'bg-danger' : 'bg-accent')}
                style={{ width: `${Math.min(100, (spent / most) * 100)}%` }}
              />
            </div>
          )}
        </div>
      ) : (
        <p className="px-1 opacity-75">Write down a first expense to see your month.</p>
      )}
    </div>
  );
}

export function ShoppingWidget() {
  const [stored, setLists] = useAppData<List[]>('shopping.lists', firstList());
  const [text, setText] = useState('');
  const list = (stored.length ? stored : firstList())[0];
  const open = list.items.filter((i) => !i.done);
  return (
    <div className="w-56 p-3 text-sm">
      <Head app="shopping">Shopping list</Head>
      {open.slice(0, 6).map((i) => (
        <label key={i.id} className="flex min-h-7 items-center gap-2 px-1">
          <input
            type="checkbox"
            className="size-4 accent-accent"
            checked={false}
            onChange={() =>
              setLists((ls) =>
                ls.map((l) => ({
                  ...l,
                  items: l.items.map((x) => (x.id === i.id ? { ...x, done: true } : x)),
                })),
              )
            }
          />
          <span className="truncate">{i.text}</span>
        </label>
      ))}
      {open.length > 6 && <p className="px-1 opacity-75">{`and ${open.length - 6} more`}</p>}
      {!open.length && <p className="px-1 py-1 opacity-75">Nothing to buy.</p>}
      <form
        className="mt-1 flex gap-1"
        onSubmit={(e) => {
          e.preventDefault();
          if (text.trim()) setLists((ls) => addTo(ls, list.id, split(text)));
          setText('');
        }}
      >
        <input
          aria-label="Something to buy"
          placeholder="Milk, bread"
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

export function PetWidget() {
  const [stored, setPet] = useAppData<Pet | null>('pet.pet', null);
  const [say, setSay] = useState('');
  const now = useNow(30_000);
  if (!stored)
    return (
      <div className="w-56 p-3 text-sm">
        <Head app="pet">Virtual Pet</Head>
        <p className="px-1 opacity-75">Adopt a cat, a dog, a bunny or a dragon and it will live here.</p>
      </div>
    );
  const pet = passTime(stored, now.getTime());
  const act = (a: Act) => {
    const r = care(passTime(stored, Date.now()), a);
    setPet(r.pet);
    setSay(r.say);
  };
  const face = mood(pet);
  return (
    <div className="flex w-56 items-center gap-2 p-3 text-sm">
      <button
        type="button"
        className="shrink-0"
        aria-label={`Open ${pet.name}`}
        onClick={() => launch('pet')}
      >
        <svg viewBox="30 0 150 200" className="h-28 w-21" aria-hidden>
          <Body kind={pet.kind} color={pet.color} face={face} look={[0, 0]} busy={null} />
        </svg>
      </button>
      <div className="min-w-0 flex-1">
        <p className="truncate font-semibold">{pet.name}</p>
        <p className="mb-2 opacity-75" aria-live="polite">
          {say ? tr(say) : tr(face)}
        </p>
        <div className="flex gap-1">
          {(
            [
              ['feed', 'Feed', Bone],
              ['play', 'Play', ToyBrick],
              ['pet', 'Stroke', Hand],
            ] as const
          ).map(([a, label, Icon]) => (
            <button
              key={a}
              type="button"
              aria-label={tr(label)}
              title={tr(label)}
              className="grid size-8 place-items-center rounded-ui bg-current/10 hover:bg-current/20"
              onClick={() => act(a)}
            >
              <Icon size={15} />
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

export function RecentWidget() {
  // Every type of file: the empty pattern fits them all.
  const files = useFilesOf(['']).slice(0, 5);
  return (
    <div className="w-60 p-3 text-sm">
      <Head app="files">Recent files</Head>
      {files.map((f) => (
        <button
          key={f.id}
          type="button"
          className="block w-full rounded-ui px-1 py-1 text-start hover:bg-current/10"
          onClick={() => openFile(f.id)}
        >
          <span className="block truncate">{f.name}</span>
          <span className="block truncate text-xs opacity-70">{kindLabel(f.name, f.mime)}</span>
        </button>
      ))}
      {!files.length && <p className="px-1 opacity-75">Files you save will appear here.</p>}
    </div>
  );
}

/** How much of the day, the month and the year is behind us. */
export function ProgressWidget() {
  const now = useNow(60_000);
  const [y, m, d] = [now.getFullYear(), now.getMonth(), now.getDate()];
  const part = (from: Date, to: Date) => (now.getTime() - from.getTime()) / (to.getTime() - from.getTime());
  const rows: [string, number][] = [
    [tr('Today'), part(new Date(y, m, d), new Date(y, m, d + 1))],
    [now.toLocaleDateString(undefined, { month: 'long' }), part(new Date(y, m, 1), new Date(y, m + 1, 1))],
    [`${y}`, part(new Date(y, 0, 1), new Date(y + 1, 0, 1))],
  ];
  return (
    <div className="grid w-56 gap-2.5 p-4 text-sm">
      {rows.map(([name, v]) => (
        <div key={name}>
          <p className="flex justify-between">
            <span className="first-letter:uppercase">{name}</span>
            <span className="font-semibold tabular-nums">{Math.floor(v * 100)}%</span>
          </p>
          <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-current/15">
            <div className="h-full rounded-full bg-accent" style={{ width: `${v * 100}%` }} />
          </div>
        </div>
      ))}
    </div>
  );
}
