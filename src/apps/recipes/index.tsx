import { tr } from '@/i18n';
import { ArrowLeft, Clock, Heart, Minus, Plus, Search, ShoppingBasket, Users } from 'lucide-react';
import { useEffect, useState } from 'react';
import { fold, askConfirm, clamp, cx, launch, toast, uid, useAppData, useItem, useWindow } from '@/os/sdk';
import { addAmounts, firstList, type List } from '@/lib/shopping';
import { scale, starters, stepMinutes, type Recipe } from '@/lib/recipes';
import { Button, Empty, Field, Sheet } from '@/ui';
import { StepTimer } from './StepTimer';

const TINT = ['#ecd9c4', '#cfe3dd', '#d9e6c6', '#eee1b8', '#ecd0d3', '#d6dcec'];
const tint = (r: Recipe) => TINT[[...r.name].reduce((a, c) => a + c.charCodeAt(0), 0) % TINT.length];
interface Draft extends Omit<Recipe, 'tags' | 'ingredients' | 'steps'> {
  tags: string;
  ingredients: string;
  steps: string;
}
const lines = (s: string) =>
  s
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
const draft = (r: Recipe): Draft => ({
  ...r,
  tags: r.tags.join(', '),
  ingredients: r.ingredients.join('\n'),
  steps: r.steps.join('\n'),
});

export default function Recipes() {
  const win = useWindow();
  const [stored, setStored] = useAppData<Recipe[] | null>('recipes', null);
  const [lists, setLists] = useAppData<List[]>('shopping.lists', firstList());
  const [open, setOpen] = useState<string | null>(
    typeof win.params.item === 'string' ? win.params.item : null,
  );
  useItem((x) => (setOpen(x), setEdit(null)));
  const [q, setQ] = useState('');
  const [tag, setTag] = useState('');
  const [people, setPeople] = useState(0);
  const [step, setStep] = useState(-1);
  const [edit, setEdit] = useState<Draft | null>(null);
  useEffect(() => {
    if (!stored) setStored(starters());
  }, [stored, setStored]);
  // Wet or floury hands cannot wake the screen again.
  const cooking = step >= 0;
  useEffect(() => {
    if (!cooking || !navigator.wakeLock) return;
    let lock: WakeLockSentinel | undefined;
    let over = false;
    const keep = () => {
      if (document.visibilityState === 'visible')
        navigator.wakeLock.request('screen').then(
          (l) => (over ? void l.release() : (lock = l)),
          () => {},
        );
    };
    keep();
    document.addEventListener('visibilitychange', keep);
    return () => {
      over = true;
      document.removeEventListener('visibilitychange', keep);
      void lock?.release();
    };
  }, [cooking]);
  const all = stored ?? [];
  const r = all.find((x) => x.id === open);
  const save = (x: Recipe) =>
    setStored(all.some((o) => o.id === x.id) ? all.map((o) => (o.id === x.id ? x : o)) : [...all, x]);
  const show = (id: string | null) => {
    setOpen(id);
    setPeople(0);
    setStep(-1);
  };
  const form = edit && (
    <Sheet
      title={all.some((x) => x.id === edit.id) ? 'Edit recipe' : 'New recipe'}
      onClose={() => setEdit(null)}
      footer={
        <>
          {all.some((x) => x.id === edit.id) && (
            <Button
              tone="danger"
              onClick={async () => {
                if (!(await askConfirm({ title: `Delete “${edit.name}”?`, ok: 'Delete', danger: true })))
                  return;
                setStored(all.filter((x) => x.id !== edit.id));
                setEdit(null);
                show(null);
              }}
            >
              Delete
            </Button>
          )}
          <Button
            tone="primary"
            disabled={!edit.name.trim() || !lines(edit.ingredients).length}
            onClick={() => {
              save({
                ...edit,
                name: edit.name.trim(),
                tags: edit.tags
                  .split(',')
                  .map((t) => t.trim())
                  .filter(Boolean),
                ingredients: lines(edit.ingredients),
                steps: lines(edit.steps),
              });
              show(edit.id);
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
            value={edit.name}
            onChange={(e) => setEdit({ ...edit, name: e.target.value })}
          />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Minutes">
            <input
              className="field"
              type="number"
              min={1}
              value={edit.minutes}
              onChange={(e) => setEdit({ ...edit, minutes: clamp(Number(e.target.value), 0, 9999) })}
            />
          </Field>
          <Field label="Serves">
            <input
              className="field"
              type="number"
              min={1}
              value={edit.serves}
              onChange={(e) => setEdit({ ...edit, serves: clamp(Number(e.target.value), 1, 99) })}
            />
          </Field>
        </div>
        <Field label="Tags, separated by commas">
          <input
            className="field"
            value={edit.tags}
            onChange={(e) => setEdit({ ...edit, tags: e.target.value })}
          />
        </Field>
        <Field label="Ingredients, one per line">
          <textarea
            className="field"
            rows={6}
            placeholder={'200 g flour\n2 eggs'}
            value={edit.ingredients}
            onChange={(e) => setEdit({ ...edit, ingredients: e.target.value })}
          />
        </Field>
        <Field label="Steps, one per line">
          <textarea
            className="field"
            rows={6}
            value={edit.steps}
            onChange={(e) => setEdit({ ...edit, steps: e.target.value })}
          />
        </Field>
      </div>
    </Sheet>
  );
  if (r && step >= 0)
    return (
      <div className="flex h-full flex-col p-6">
        <div className="flex items-center justify-between gap-3">
          <p className="text-muted tabular-nums">
            {r.name}, step {step + 1} of {r.steps.length}
          </p>
          <Button onClick={() => setStep(-1)}>Stop cooking</Button>
        </div>
        <p
          aria-live="polite"
          className="m-auto max-w-2xl text-2xl leading-snug font-semibold text-balance @2xl:text-4xl"
        >
          {tr(r.steps[step])}
        </p>
        <div className="mb-6 flex min-h-12 justify-center">
          <StepTimer minutes={stepMinutes(tr(r.steps[step]))} label={r.name} />
        </div>
        <div className="flex justify-between">
          <Button className="min-h-12! px-6" disabled={!step} onClick={() => setStep(step - 1)}>
            Back
          </Button>
          <Button
            tone="primary"
            className="min-h-12! px-6"
            onClick={() => setStep(step + 1 < r.steps.length ? step + 1 : -1)}
          >
            {step + 1 < r.steps.length ? 'Next step' : 'Done'}
          </Button>
        </div>
      </div>
    );
  if (r) {
    const n = people || r.serves;
    return (
      <div className="h-full overflow-y-auto">
        <header className="px-6 pt-4 pb-6 text-[#1c2f36]" style={{ background: tint(r) }}>
          <button
            className="mb-6 flex items-center gap-1.5 rounded-ui py-1 pe-2 text-sm font-medium hover:underline"
            onClick={() => show(null)}
          >
            <ArrowLeft size={16} /> All recipes
          </button>
          <h2 className="text-3xl font-bold text-balance">{r.name}</h2>
          <p className="mt-2 flex flex-wrap gap-x-5 gap-y-1">
            <span className="flex items-center gap-1.5">
              <Clock size={16} /> {r.minutes} min
            </span>
            {r.tags.map((t) => tr(t)).join(', ')}
          </p>
        </header>
        <div className="grid gap-8 p-6 @2xl:grid-cols-[17rem_1fr]">
          <section>
            <div className="mb-3 flex items-center gap-1">
              <h3 className="flex-1 text-lg font-bold">Ingredients</h3>
              <Button
                tone="ghost"
                icon={<Minus size={15} />}
                aria-label="Fewer people"
                disabled={n <= 1}
                onClick={() => setPeople(n - 1)}
              />
              <span
                className="flex items-center gap-1 tabular-nums"
                role="status"
                aria-label={`For ${n} people`}
              >
                <Users size={15} /> {n}
              </span>
              <Button
                tone="ghost"
                icon={<Plus size={15} />}
                aria-label="More people"
                onClick={() => setPeople(n + 1)}
              />
            </div>
            <ul className="grid gap-1.5">
              {r.ingredients.map((i, k) => (
                <li key={k} className="border-b border-line pb-1.5">
                  {scale(i, n / r.serves)}
                </li>
              ))}
            </ul>
            <Button
              className="mt-4"
              icon={<ShoppingBasket size={16} />}
              onClick={() => {
                setLists(
                  addAmounts(
                    lists,
                    lists[0]?.id ?? 'main',
                    r.ingredients.map((i) => scale(i, n / r.serves)),
                  ),
                );
                toast('Added to your shopping list', {
                  action: { label: 'Open', run: () => launch('shopping') },
                });
              }}
            >
              Add to shopping list
            </Button>
          </section>
          <section>
            <h3 className="mb-3 text-lg font-bold">Method</h3>
            <ol className="grid max-w-prose gap-4">
              {r.steps.map((s, i) => (
                <li key={i} className="flex gap-3 leading-relaxed">
                  <b className="w-5 shrink-0 text-accent tabular-nums">{i + 1}</b>
                  {tr(s)}
                </li>
              ))}
            </ol>
            <div className="mt-6 flex flex-wrap gap-2">
              {r.steps.length > 0 && (
                <Button tone="primary" onClick={() => setStep(0)}>
                  Cook step by step
                </Button>
              )}
              <Button
                icon={<Heart size={16} className={r.fav ? 'fill-current text-danger' : ''} />}
                pressed={!!r.fav}
                onClick={() => save({ ...r, fav: !r.fav })}
              >
                Favourite
              </Button>
              <Button onClick={() => setEdit(draft(r))}>Edit</Button>
            </div>
          </section>
        </div>
        {form}
      </div>
    );
  }
  const tags = [...new Set(all.flatMap((x) => x.tags))].sort();
  const s = fold(q.trim());
  const list = all
    .filter(
      (x) =>
        (!tag || (tag === '*' ? x.fav : x.tags.includes(tag))) &&
        (!s || fold(x.name).includes(s) || x.ingredients.some((i) => fold(i).includes(s))),
    )
    .sort((a, b) => Number(!!b.fav) - Number(!!a.fav) || a.name.localeCompare(b.name));
  return (
    <div className="flex h-full flex-col">
      <div className="flex flex-none flex-wrap items-center gap-2 border-b border-line bg-sunken p-2">
        <span className="relative min-w-40 flex-1">
          <Search size={15} className="absolute top-1/2 start-2.5 -translate-y-1/2 text-muted" />
          <input
            className="field w-full ps-8!"
            type="search"
            aria-label="Search recipes"
            placeholder="Dish or ingredient"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </span>
        <select
          className="field w-auto!"
          aria-label="Show"
          value={tag}
          onChange={(e) => setTag(e.target.value)}
        >
          <option value="">All</option>
          <option value="*">Favourites</option>
          {tags.map((t) => (
            <option key={t} value={t}>
              {tr(t)}
            </option>
          ))}
        </select>
        <Button
          tone="primary"
          icon={<Plus size={15} />}
          onClick={() =>
            setEdit({ id: uid(), name: '', minutes: 30, serves: 2, tags: '', ingredients: '', steps: '' })
          }
        >
          New
        </Button>
      </div>
      {list.length === 0 ? (
        <Empty title="No recipe matches">Try another word, or write your own.</Empty>
      ) : (
        <ul className="grid min-h-0 flex-1 auto-rows-min grid-cols-2 gap-3 overflow-y-auto p-4 @2xl:grid-cols-3">
          {list.map((x) => (
            <li key={x.id}>
              <button
                onClick={() => show(x.id)}
                className="grid h-32 w-full content-between rounded-ui p-4 text-start text-[#1c2f36] transition-[translate] hover:-translate-y-0.5"
                style={{ background: tint(x) }}
              >
                <span className="text-lg leading-tight font-bold text-balance">{x.name}</span>
                <span className="flex items-center gap-1.5 text-sm">
                  {x.minutes} min
                  {x.fav && <Heart size={14} className={cx('ms-auto fill-current')} aria-label="Favourite" />}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {form}
    </div>
  );
}
