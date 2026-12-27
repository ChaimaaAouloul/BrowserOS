import { useMemo, useState } from 'react';
import { tr } from '@/i18n';
import { groupsOf, hasDates, MAX_GROUPS, summary, type Table, type Way } from '@/lib/pivot';
import { cellId, colName, display, evaluator, type Cells, type CellStyle, type Result } from '@/lib/sheet';
import { Button, Field, Segmented, Sheet } from '@/ui';

/** Asks what to add up and by what, and shows the first rows of the answer. */
export function Pivot({
  table: t,
  sheet,
  get,
  onDone,
  onClose,
}: {
  table: Table & { titles: number | null };
  sheet: string;
  get: (id: string) => Result;
  onDone: (s: { cells: Cells; styles: Record<string, CellStyle> }) => void;
  onClose: () => void;
}) {
  const cols = useMemo(
    () =>
      Array.from({ length: t.c - t.a + 1 }, (_, i) => {
        const c = t.a + i;
        let numbers = 0;
        for (let r = t.first; r <= t.d; r++) if (typeof get(cellId(c, r)).value === 'number') numbers++;
        return {
          c,
          name: (t.titles !== null && display(get(cellId(c, t.titles)))) || colName(c),
          number: numbers * 2 > t.d - t.first,
        };
      }),
    [t, get],
  );
  const words = cols.filter((c) => !c.number);
  const [rows, setRows] = useState((words[0] ?? cols[0]).c);
  const [by, setBy] = useState<number | null>(null);
  const [values, setValues] = useState((cols.findLast((c) => c.number) ?? cols[cols.length - 1]).c);
  const [way, setWay] = useState<Way>(cols.some((c) => c.number) ? 'sum' : 'count');
  const [months, setMonths] = useState(true);
  const dated = (c: number | null) => c !== null && hasDates(get, t, c);
  const rowsByMonth = months && dated(rows);
  const colsByMonth = months && dated(by);
  const nameOf = (c: number) => cols.find((x) => x.c === c)!.name;
  const wide = by !== null && groupsOf(get, t, by, colsByMonth).length > MAX_GROUPS;
  const made = summary(
    get,
    t,
    { rows, cols: by === rows ? null : by, values, way, rowsByMonth, colsByMonth },
    {
      sheet,
      corner: nameOf(rows),
      total: tr('Total'),
      value: way === 'count' ? tr('Rows') : nameOf(values),
    },
  );
  const seen = useMemo(() => {
    const all: Cells = {};
    for (let r = t.first; r <= t.d; r++)
      for (let c = t.a; c <= t.c; c++) {
        const { value } = get(cellId(c, r));
        if (value !== null) all[cellId(c, r)] = `${value}`;
      }
    return all;
  }, [t, get]);
  const answer = evaluator(made.cells, { [sheet]: seen });
  const width = by !== null && by !== rows ? Math.min(5, groupsOf(get, t, by, colsByMonth).length + 2) : 2;
  const height = Math.min(6, groupsOf(get, t, rows, rowsByMonth).length + 2);
  const pick = (label: string, value: number, set: (n: number) => void) => (
    <Field label={label}>
      <select className="field" value={value} onChange={(e) => set(Number(e.target.value))}>
        {cols.map((c) => (
          <option key={c.c} value={c.c}>
            {c.name}
          </option>
        ))}
      </select>
    </Field>
  );
  return (
    <Sheet
      title="Summary table"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button tone="primary" disabled={wide} onClick={() => onDone(made)}>
            Add as a new sheet
          </Button>
        </>
      }
    >
      <div className="grid gap-3">
        <Segmented
          label="What to work out"
          value={way}
          onChange={setWay}
          options={[
            { value: 'sum', label: 'Total' },
            { value: 'average', label: 'Average' },
            { value: 'count', label: 'Number of rows' },
          ]}
        />
        {way !== 'count' && pick(tr('Of'), values, setValues)}
        {pick(tr('For each'), rows, setRows)}
        <Field label="Side by side for each">
          <select
            className="field"
            value={by ?? ''}
            onChange={(e) => setBy(e.target.value === '' ? null : Number(e.target.value))}
          >
            <option value="">Nothing</option>
            {cols
              .filter((c) => c.c !== rows)
              .map((c) => (
                <option key={c.c} value={c.c}>
                  {c.name}
                </option>
              ))}
          </select>
        </Field>
        {(dated(rows) || dated(by)) && (
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              className="size-4 accent-accent"
              checked={months}
              onChange={(e) => setMonths(e.target.checked)}
            />
            <span>Put the days of a month together</span>
          </label>
        )}
        {wide ? (
          <p className="text-sm text-danger">
            This column has too many different entries to go side by side.
          </p>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-line">
            <table aria-label="Preview" className="w-full text-sm">
              <tbody>
                {Array.from({ length: height }, (_, r) => (
                  <tr key={r} className="border-b border-line last:border-0">
                    {Array.from({ length: width }, (_, c) => {
                      const id = cellId(c, r);
                      return (
                        <td
                          key={c}
                          className={`max-w-40 truncate px-2 py-1 ${c && r ? 'text-end tabular-nums' : ''} ${made.styles[id]?.bold ? 'font-semibold' : ''} ${c && !r ? 'text-end' : ''}`}
                        >
                          {display(answer(id), made.styles[id]?.format)}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="text-sm text-muted">
          The numbers follow your table. After new names in it, make the summary again.
        </p>
      </div>
    </Sheet>
  );
}
