// i18n: list
import { tr } from '@/i18n';
import { ChevronLeft, ChevronRight, ShoppingBasket, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { addDays, dayKey, launch, openMenu, toast, useAppData } from '@/os/sdk';
import { addAmounts, firstList, type List } from '@/lib/shopping';
import { starters, type Recipe } from '@/lib/recipes';
import { Button, Toolbar } from '@/ui';

const MEALS = ['Breakfast', 'Lunch', 'Dinner'] as const;
/** A recipe id, or free text such as "Leftovers". */
type Plan = Record<string, string>;
const monday = (d: Date) => addDays(d, -((d.getDay() + 6) % 7));

export default function MealPlanner() {
  const [stored, setRecipes] = useAppData<Recipe[] | null>('recipes', null);
  const [plan, setPlan] = useAppData<Plan>('meals', {});
  const [lists, setLists] = useAppData<List[]>('shopping.lists', firstList());
  const [week, setWeek] = useState(() => monday(new Date()));
  useEffect(() => {
    if (!stored) setRecipes(starters());
  }, [stored, setRecipes]);
  const recipes = stored ?? [];
  const days = Array.from({ length: 7 }, (_, i) => addDays(week, i));
  const today = dayKey(new Date());
  const put = (key: string, v: string) => {
    const p = { ...plan };
    if (v.trim()) p[key] = v.trim();
    else delete p[key];
    setPlan(p);
  };
  const name = (v: string) => recipes.find((r) => r.id === v)?.name ?? v;
  const planned = days.flatMap((d) => MEALS.map((m) => plan[`${dayKey(d)} ${m}`]).filter(Boolean));
  const cook = planned.flatMap((v) => recipes.find((r) => r.id === v) ?? []);
  return (
    <div className="flex h-full flex-col">
      <Toolbar>
        <Button
          icon={<ChevronLeft size={16} />}
          aria-label="Previous week"
          onClick={() => setWeek(addDays(week, -7))}
        />
        <Button onClick={() => setWeek(monday(new Date()))}>This week</Button>
        <Button
          icon={<ChevronRight size={16} />}
          aria-label="Next week"
          onClick={() => setWeek(addDays(week, 7))}
        />
        <h2 className="px-2 font-semibold whitespace-nowrap">
          {week.toLocaleDateString('en', { day: 'numeric', month: 'short' })} to{' '}
          {days[6].toLocaleDateString('en', { day: 'numeric', month: 'short' })}
        </h2>
        <span className="flex-1" />
        <Button
          icon={<ShoppingBasket size={16} />}
          disabled={!cook.length}
          onClick={() => {
            setLists(
              addAmounts(
                lists,
                lists[0]?.id ?? 'main',
                cook.flatMap((r) => r.ingredients),
              ),
            );
            toast(`Ingredients for ${cook.length === 1 ? 'one meal' : `${cook.length} meals`} added`, {
              action: { label: 'Open list', run: () => launch('shopping') },
            });
          }}
        >
          Shop for this week
        </Button>
      </Toolbar>
      <datalist id="meal-names">
        {recipes.map((r) => (
          <option key={r.id} value={r.name} />
        ))}
      </datalist>
      <div className="grid min-h-0 flex-1 auto-rows-min gap-2 overflow-y-auto p-3">
        {days.map((d) => {
          const k = dayKey(d);
          return (
            <section
              key={k}
              aria-label={d.toLocaleDateString('en', { weekday: 'long' })}
              className="grid gap-2 rounded-ui bg-sunken p-3 @2xl:grid-cols-[7rem_1fr_1fr_1fr] @2xl:items-center"
            >
              <h3 className={k === today ? 'font-bold text-accent' : 'font-semibold'}>
                {d.toLocaleDateString('en', { weekday: 'long' })}
                <span className="ms-2 text-sm font-normal text-muted @2xl:ms-0 @2xl:block">
                  {d.toLocaleDateString('en', { day: 'numeric', month: 'short' })}
                </span>
              </h3>
              {MEALS.map((m) => {
                const key = `${k} ${m}`;
                const v = plan[key];
                const r = recipes.find((x) => x.id === v);
                return v ? (
                  <div
                    key={m}
                    className="flex min-h-11 items-center rounded-ui bg-accent ps-3 text-on-accent"
                  >
                    <button
                      className="min-w-0 flex-1 text-start leading-tight"
                      disabled={!r}
                      title={r ? 'Open the recipe' : undefined}
                      onClick={() => r && launch('recipes', { item: r.id })}
                    >
                      <span className="block text-xs">{tr(m)}</span>
                      <span className="block truncate font-semibold">{name(v)}</span>
                    </button>
                    <button
                      className="grid size-10 flex-none place-items-center"
                      aria-label={`Clear ${tr(m).toLowerCase()}`}
                      onClick={() => put(key, '')}
                    >
                      <X size={15} />
                    </button>
                  </div>
                ) : (
                  <input
                    key={m}
                    className="field h-11!"
                    aria-label={`${tr(m)}, ${d.toLocaleDateString('en', { weekday: 'long' })}`}
                    placeholder={tr(m)}
                    list="meal-names"
                    onContextMenu={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      openMenu(
                        e.clientX,
                        e.clientY,
                        recipes.map((x) => ({ label: x.name, onClick: () => put(key, x.id) })),
                      );
                    }}
                    onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
                    onBlur={(e) => {
                      const t = e.target.value.trim();
                      if (t) put(key, recipes.find((x) => x.name.toLowerCase() === t.toLowerCase())?.id ?? t);
                    }}
                  />
                );
              })}
            </section>
          );
        })}
      </div>
    </div>
  );
}
