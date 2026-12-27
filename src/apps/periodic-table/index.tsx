// i18n: values
import { Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { tr } from '@/i18n';
import RAW from '@/data/elements.json';
import { fold, cx, shuffle, useAppData } from '@/os/sdk';
import { Button, Segmented, Sheet, Slider, Toolbar } from '@/ui';
import { QuizRound, type Question } from '@/ui/quiz';
import { USES } from './uses';

export type Element = (typeof DATA)[number];
/** Tile colour and matching dark ink per family. */
const DATA = RAW.map((e) => ({ ...e, name: tr(e.name) }));
const FAMILY: Record<string, string> = {
  Nonmetal: '#8fc7a2',
  'Noble gas': '#b9b2dc',
  'Alkali metal': '#ef9a7f',
  'Alkaline earth metal': '#f2bf6c',
  Metalloid: '#a9cf8a',
  Halogen: '#8fcfd4',
  'Post-transition metal': '#a8bccb',
  'Transition metal': '#ecd58c',
  Lanthanide: '#e5b0c0',
  Actinide: '#d7a4d0',
};
const STATE: Record<string, string> = { Solid: '#d9d2bd', Liquid: '#7fb9dc', Gas: '#f0c98b' };

/** Column and row in the usual 18-column layout; lanthanides and actinides sit below. */
export function place(n: number): [number, number] {
  if (n === 1) return [1, 1];
  if (n === 2) return [18, 1];
  const starts = [3, 11, 19, 37, 55, 87, 119];
  const row = starts.findIndex((s) => n < s);
  const k = n - starts[row - 1];
  if (row <= 2) return [k < 2 ? k + 1 : k + 11, row + 1];
  if (row <= 4) return [k + 1, row + 1];
  if (k < 2) return [k + 1, row + 1];
  if (k < 17) return [k + 2, row + 4];
  return [k - 13, row + 1];
}
const C = (k: number | null) => (k === null ? 'Not known' : `${Math.round((k - 273.15) * 10) / 10} °C`);
const stateAt = (e: Element, t: number) =>
  e.melt === null && e.boil === null
    ? null
    : e.boil !== null && t >= e.boil
      ? 'Gas'
      : e.melt !== null && t >= e.melt
        ? 'Liquid'
        : 'Solid';

function round(): Question[] {
  const pool = DATA.filter((e) => e.n <= 88);
  return shuffle(pool)
    .slice(0, 10)
    .map((e, i) => {
      const others = shuffle(pool.filter((x) => x !== e && Math.abs(x.n - e.n) < 25)).slice(0, 3);
      const sym = i % 2 === 0;
      return {
        ask: sym ? `Which element is ${e.s}?` : `What is the symbol of ${e.name.toLowerCase()}?`,
        options: shuffle([e, ...others]).map((x) => (sym ? x.name : x.s)),
        answer: sym ? e.name : e.s,
        note: USES[e.n - 1],
      };
    });
}
export default function PeriodicTable() {
  const [mode, setMode] = useAppData<'family' | 'state'>('elements.mode', 'family');
  const [sel, setSel] = useState<Element | null>(null);
  const [q, setQ] = useState('');
  const [t, setT] = useState(293);
  const [quiz, setQuiz] = useState<Question[] | null>(null);
  const [family, setFamily] = useState<string | null>(null);
  const s = q.trim().toLowerCase();
  const hits = useMemo(
    () =>
      new Set(
        DATA.filter(
          (e) =>
            (!s || fold(e.name).includes(fold(s)) || e.s.toLowerCase() === s || String(e.n) === s) &&
            (!family || e.group === family),
        ).map((e) => e.n),
      ),
    [s, family],
  );
  if (quiz)
    return (
      <QuizRound
        key={quiz.map((x) => x.answer).join()}
        questions={quiz}
        game="elements"
        onAgain={() => setQuiz(round())}
        onQuit={() => setQuiz(null)}
      />
    );
  return (
    <div className="flex h-full flex-col">
      <Toolbar>
        <span className="relative shrink-0">
          <Search size={15} className="absolute top-1/2 start-2.5 -translate-y-1/2 text-muted" />
          <input
            className="field w-44 ps-8!"
            type="search"
            aria-label="Find an element"
            placeholder="Find an element"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && s && hits.size)
                setSel(DATA.find((x) => x.s.toLowerCase() === s) ?? DATA.find((x) => hits.has(x.n))!);
            }}
          />
        </span>
        <Segmented
          label="Colour by"
          value={mode}
          onChange={setMode}
          options={[
            { value: 'family', label: 'Families' },
            { value: 'state', label: 'Temperature' },
          ]}
        />
        <span className="flex-1" />
        <Button onClick={() => setQuiz(round())}>Quiz</Button>
      </Toolbar>
      <div className="min-h-0 flex-1 overflow-auto p-3">
        <div
          className="mx-auto grid max-w-[76rem] min-w-[46rem] grid-cols-18 gap-[3px]"
          role="group"
          dir="ltr"
          aria-label="Elements"
        >
          {DATA.map((e) => {
            const [c, r] = place(e.n);
            const st = mode === 'state' ? stateAt(e, t) : null;
            return (
              <button
                key={e.n}
                onClick={() => setSel(e)}
                className={cx(
                  'relative flex aspect-square flex-col justify-between overflow-hidden rounded-[calc(var(--radius)*0.5)] p-[8%] text-start leading-none text-[#1c2f36] transition-[opacity,translate] hover:-translate-y-0.5',
                  !hits.has(e.n) && 'opacity-15',
                )}
                style={{
                  gridColumn: c,
                  gridRow: r > 7 ? r + 1 : r,
                  background: mode === 'family' ? FAMILY[e.group] : st ? STATE[st] : '#aab4b6',
                }}
              >
                <span className="text-[0.625rem] tabular-nums">{e.n}</span>
                <span className="text-base font-bold @5xl:text-lg">{String(e.s)}</span>
                <span className="sr-only truncate text-[0.625rem] leading-tight @6xl:not-sr-only @6xl:truncate!">
                  {e.name}
                </span>
                {st && <span className="sr-only">{st}</span>}
              </button>
            );
          })}
          <div className="col-span-9 col-start-4 row-span-2 row-start-1 self-center px-2 text-sm">
            {mode === 'state' ? (
              <>
                <Slider
                  label="Temperature"
                  min={0}
                  max={6000}
                  step={1}
                  value={t}
                  onChange={setT}
                  format={(v) => `${Math.round(v - 273.15)} °C`}
                />
                <p className="mt-2 flex gap-4 text-muted">
                  {Object.entries(STATE).map(([k, v]) => (
                    <span key={k} className="flex items-center gap-1.5">
                      <span className="size-3 rounded-full" style={{ background: v }} />
                      {tr(k)}
                    </span>
                  ))}
                  <span>Grey is not known</span>
                </p>
              </>
            ) : (
              <div className="flex flex-wrap gap-1" role="group" aria-label="Families">
                {Object.entries(FAMILY).map(([k, v]) => (
                  <button
                    key={k}
                    aria-pressed={family === k}
                    onClick={() => setFamily(family === k ? null : k)}
                    className={cx(
                      'flex items-center gap-1.5 rounded-ui px-2 py-1 text-xs hover:bg-tint',
                      family === k && 'bg-tint font-semibold',
                    )}
                  >
                    <span className="size-3 rounded-full" style={{ background: v }} />
                    {tr(k)}
                  </button>
                ))}
              </div>
            )}
          </div>
          <div aria-hidden className="col-start-1 row-start-8 h-2" />
        </div>
      </div>
      {sel && (
        <Sheet title={sel.name} onClose={() => setSel(null)}>
          <div className="grid gap-4">
            <div className="flex items-center gap-4">
              <div
                className="grid size-20 shrink-0 place-items-center rounded-ui text-4xl font-bold text-[#1c2f36]"
                style={{ background: FAMILY[sel.group] }}
              >
                {String(sel.s)}
              </div>
              <p className="text-pretty">{USES[sel.n - 1]}</p>
            </div>
            <dl className="grid grid-cols-[auto_1fr] gap-x-5 gap-y-1.5 text-sm">
              {[
                ['Number', sel.n],
                ['Family', tr(sel.group)],
                ['Atomic mass', sel.mass],
                ['At room temperature', sel.state && tr(sel.state)],
                ['Melts at', C(sel.melt)],
                ['Boils at', C(sel.boil)],
                ['Density', sel.density === null ? 'Not known' : `${sel.density} g/cm³`],
                ['Electronegativity', sel.en ?? 'Not known'],
                ['Electrons', sel.shells],
                ['Discovered', sel.year === 'Ancient' ? 'Known since antiquity' : sel.year],
              ].map(([k, v]) => (
                <div key={k} className="col-span-2 grid grid-cols-subgrid">
                  <dt className="text-muted">{k}</dt>
                  <dd className="tabular-nums">{v}</dd>
                </div>
              ))}
            </dl>
            <div className="flex justify-between">
              <Button disabled={sel.n === 1} onClick={() => setSel(DATA[sel.n - 2])}>
                Previous
              </Button>
              <Button disabled={sel.n === 118} onClick={() => setSel(DATA[sel.n])}>
                Next
              </Button>
            </div>
          </div>
        </Sheet>
      )}
    </div>
  );
}
