// i18n: list
import { tr } from '@/i18n';
import { inYear, type Entry } from '@/lib/budget';
import { cx } from '@/os/sdk';

/** Twelve months side by side. A click opens one of them. */
export function Year({
  list,
  year,
  thisMonth,
  money,
  onOpen,
}: {
  list: Entry[];
  year: number;
  thisMonth: string;
  money: (cents: number) => string;
  onOpen: (month: string) => void;
}) {
  const { months, cats } = inYear(list, year, thisMonth);
  const top = Math.max(1, ...months.flatMap((m) => [m.in, m.out]));
  const [came, went] = [months.reduce((a, m) => a + m.in, 0), months.reduce((a, m) => a + m.out, 0)];
  const name = (month: string, style: 'long' | 'short') =>
    new Date(`${month}-15`).toLocaleDateString('en', { month: style });
  return (
    <div className="grid min-h-0 flex-1 auto-rows-min gap-6 overflow-y-auto p-5 @2xl:grid-cols-[1fr_19rem]">
      <dl className="grid grid-cols-3 gap-2 @2xl:col-span-2">
        {[
          [tr('Came in'), came],
          [tr('Went out'), went],
          [tr('Left'), came - went],
        ].map(([k, v], i) => (
          <div key={k} className="rounded-ui bg-sunken p-3 @md:p-4">
            <dt className="text-sm text-muted">{k}</dt>
            <dd
              className={cx(
                'text-sm font-bold tabular-nums wrap-anywhere @md:text-xl @2xl:text-3xl',
                i === 2 && (v as number) < 0 && 'text-danger',
              )}
            >
              {money(v as number)}
            </dd>
          </div>
        ))}
      </dl>
      <section>
        <h2 className="mb-3 text-lg font-bold">Month by month</h2>
        <ul className="grid h-56 grid-cols-12 gap-1">
          {months.map((m) => (
            <li key={m.month} className="min-w-0">
              <button
                type="button"
                className="flex h-full w-full flex-col rounded-ui px-0.5 pt-2 hover:bg-tint"
                aria-label={`${name(m.month, 'long')}: ${money(m.in)} in, ${money(m.out)} out`}
                title={`${name(m.month, 'long')}: ${money(m.in)} in, ${money(m.out)} out`}
                onClick={() => onOpen(m.month)}
              >
                <span className="flex min-h-0 w-full flex-1 items-end justify-center gap-0.5 border-b border-line">
                  <span
                    className="w-2/5 max-w-4 rounded-t-sm bg-[#2c8157] dark:bg-[#6fc495]"
                    style={{ height: `${(m.in / top) * 100}%` }}
                  />
                  <span
                    className="w-2/5 max-w-4 rounded-t-sm bg-[#d9822b]"
                    style={{ height: `${(m.out / top) * 100}%` }}
                  />
                </span>
                <span className="w-full truncate py-1 text-center text-xs text-muted">
                  <span className="hidden @xl:inline">{name(m.month, 'short')}</span>
                  <span className="@xl:hidden">{+m.month.slice(5)}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
        <p className="mt-2 flex gap-4 text-sm text-muted">
          <span className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-sm bg-[#2c8157] dark:bg-[#6fc495]" />
            <span>Came in</span>
          </span>
          <span className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-sm bg-[#d9822b]" />
            <span>Went out</span>
          </span>
        </p>
      </section>
      <section>
        <h2 className="mb-3 text-lg font-bold">Where it goes</h2>
        <ul className="grid gap-4">
          {cats.map(([c, used]) => (
            <li key={c}>
              <div className="flex justify-between text-sm">
                <span>{tr(c)}</span>
                <span className="tabular-nums">{money(used)}</span>
              </div>
              <div className="mt-1 h-2 overflow-hidden rounded-full bg-sunken">
                <div
                  className="h-full rounded-full bg-accent"
                  style={{ width: `${(used / cats[0][1]) * 100}%` }}
                />
              </div>
            </li>
          ))}
        </ul>
        {!cats.length && <p className="text-sm text-muted">Spending per category appears here.</p>}
      </section>
    </div>
  );
}
