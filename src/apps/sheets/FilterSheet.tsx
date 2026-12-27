import { matches } from '@/os/util';
import { useMemo, useState } from 'react';
import { tr } from '@/i18n';
import { cleanFilter, entriesOf, type Filter } from '@/lib/filter';
import { colName, type CellStyle, type Result } from '@/lib/sheet';
import { Button, Field, Sheet } from '@/ui';

const MOST = 300;

/** Asks which entries of a column to show. */
export function FilterSheet({
  area,
  filter,
  column,
  titles,
  get,
  styles,
  onDone,
  onClose,
}: {
  area: Filter['area'];
  filter?: Filter;
  column: number;
  titles: string[];
  get: (id: string) => Result;
  styles: Record<string, CellStyle>;
  onDone: (f: Filter | undefined) => void;
  onClose: () => void;
}) {
  const [c, setC] = useState(column);
  const [off, setOff] = useState<Filter['off']>(filter?.off ?? {});
  const [word, setWord] = useState('');
  const entries = useMemo(() => entriesOf(get, styles, area, c), [get, styles, area, c]);
  const hidden = new Set(off[c]);
  const seen = entries.filter(([t]) => matches(t, word.trim()));
  const put = (texts: string[], show: boolean) => {
    const next = new Set(hidden);
    for (const t of texts)
      if (show) next.delete(t);
      else next.add(t);
    setOff({ ...off, [c]: [...next] });
  };
  const nothing = entries.every(([t]) => hidden.has(t));
  return (
    <Sheet
      title="Show only some rows"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button tone="primary" disabled={nothing} onClick={() => onDone(cleanFilter({ area, off }))}>
            Done
          </Button>
        </>
      }
    >
      <div className="grid gap-3">
        <Field label="Column">
          <select className="field" value={c} onChange={(e) => (setC(Number(e.target.value)), setWord(''))}>
            {titles.map((t, i) => (
              <option key={i} value={area[0] + i}>
                {t || colName(area[0] + i)}
              </option>
            ))}
          </select>
        </Field>
        <input
          type="search"
          className="field"
          aria-label="Search the entries"
          placeholder={tr('Search')}
          value={word}
          onChange={(e) => setWord(e.target.value)}
        />
        <div className="flex gap-2">
          <Button
            onClick={() =>
              put(
                seen.map(([t]) => t),
                true,
              )
            }
          >
            Tick all
          </Button>
          <Button
            onClick={() =>
              put(
                seen.map(([t]) => t),
                false,
              )
            }
          >
            Untick all
          </Button>
        </div>
        <ul aria-label="Entries" className="max-h-56 overflow-y-auto rounded-lg border border-line p-1">
          {seen.slice(0, MOST).map(([t, n]) => (
            <li key={t}>
              <label className="row flex items-center gap-2">
                <input
                  type="checkbox"
                  className="size-4 flex-none accent-accent"
                  checked={!hidden.has(t)}
                  onChange={(e) => put([t], e.target.checked)}
                />
                <span className="min-w-0 flex-1 truncate" dir="auto">
                  {t || tr('Empty cells')}
                </span>
                <span className="text-muted tabular-nums">{n}</span>
              </label>
            </li>
          ))}
        </ul>
        {seen.length > MOST && (
          <p className="text-sm text-muted">{seen.length - MOST} more. Search to find them.</p>
        )}
        {nothing && <p className="text-sm text-danger">Tick at least one entry.</p>}
      </div>
    </Sheet>
  );
}
