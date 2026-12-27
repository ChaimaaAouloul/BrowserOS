// i18n: list
import { tr } from '@/i18n';
import { useMemo, useState, type ReactNode } from 'react';
import { dataText, parseData, type ChartData, type ChartKind } from '@/lib/chart';
import type { Page } from '@/lib/page';
import { Button, Field, Segmented, Sheet } from '.';
import { Mini } from './page-editor';

const KINDS: [ChartKind, string][] = [
  ['columns', 'Columns'],
  ['bars', 'Bars'],
  ['lines', 'Lines'],
  ['pie', 'Pie'],
  ['ring', 'Ring'],
];
const EXAMPLE: [string, number][] = [
  ['Spring', 12],
  ['Summer', 30],
  ['Autumn', 22],
  ['Winter', 9],
];
/** Write the numbers, see the chart. */
export function ChartSheet({
  chart,
  colors,
  bg,
  ink,
  font,
  source,
  numbers,
  onDone,
  onClose,
}: {
  chart?: ChartData;
  colors: string[];
  bg: string;
  ink: string;
  font?: string;
  /** Another way to choose the numbers than writing them, and what it gives. */
  source?: ReactNode;
  numbers?: Pick<ChartData, 'names' | 'series'>;
  onDone: (c: ChartData) => void;
  onClose: () => void;
}) {
  const [kind, setKind] = useState<ChartKind>(chart?.kind ?? 'columns');
  const [title, setTitle] = useState(chart?.title ?? '');
  const [text, setText] = useState(() =>
    chart ? dataText(chart) : EXAMPLE.map(([name, n]) => `${tr(name)}; ${n}`).join('\n'),
  );
  const [stacked, setStacked] = useState(!!chart?.stacked);
  const [own, setOwn] = useState(chart?.colors ?? colors);
  const data = useMemo<ChartData>(() => {
    const d = numbers ?? parseData(text);
    // A series that was a line among columns stays one.
    const series = d.series.map((s, n) => ({
      ...s,
      as: chart?.kind === kind ? (s.as ?? chart.series[n]?.as) : undefined,
    }));
    const more = kind === 'pie' || kind === 'ring' ? d.names.length : series.length;
    return {
      kind,
      title,
      names: d.names,
      series,
      stacked,
      colors: Array.from({ length: Math.max(1, more) }, (_, n) => own[n] ?? colors[n % colors.length]),
    };
  }, [kind, title, text, stacked, chart, colors, own, numbers]);
  const page = useMemo<Page>(
    () => ({
      w: 640,
      h: 360,
      bg,
      items: [
        { id: 'c', kind: 'chart', x: 24, y: 20, w: 592, h: 320, angle: 0, color: ink, font, chart: data },
      ],
    }),
    [data, bg, ink, font],
  );
  const empty = !data.series.length;
  return (
    <Sheet
      title={chart ? 'Change the chart' : 'Add a chart'}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button tone="primary" disabled={empty} onClick={() => onDone(data)}>
            {chart ? 'Change' : 'Add'}
          </Button>
        </>
      }
    >
      <div className="grid gap-3">
        <Segmented
          label="Kind of chart"
          value={kind}
          onChange={setKind}
          options={KINDS.map(([value, name]) => ({ value, label: tr(name) }))}
        />
        <Mini page={page} size={640} />
        <Field label="Title">
          <input className="field" value={title} onChange={(e) => setTitle(e.target.value)} />
        </Field>
        {source ?? (
          <>
            <Field label="Numbers, one line each">
              <textarea
                className="field font-mono"
                rows={5}
                dir="auto"
                spellCheck={false}
                value={text}
                onChange={(e) => setText(e.target.value)}
              />
            </Field>
            <p className="text-sm text-muted">
              Name; number. More numbers on a line make more series. You can also paste cells from Sheets.
            </p>
          </>
        )}
        {data.series.length > 1 && (kind === 'columns' || kind === 'bars') && (
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              className="size-4 accent-accent"
              checked={stacked}
              onChange={(e) => setStacked(e.target.checked)}
            />
            <span>Put the series on top of each other</span>
          </label>
        )}
        <div role="group" aria-label="Colours" className="flex flex-wrap gap-2">
          {data.colors.map((c, n) => (
            <input
              key={n}
              type="color"
              aria-label={`Colour ${n + 1}`}
              className="h-9 w-11 cursor-pointer rounded-lg border border-line bg-raised p-1"
              value={c}
              onChange={(e) =>
                setOwn(
                  Array.from({ length: Math.max(own.length, n + 1) }, (_, i) =>
                    i === n ? e.target.value : (own[i] ?? colors[i % colors.length]),
                  ),
                )
              }
            />
          ))}
        </div>
      </div>
    </Sheet>
  );
}
