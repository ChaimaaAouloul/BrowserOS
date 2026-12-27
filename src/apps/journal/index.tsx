// i18n: list
import { tr } from '@/i18n';
import { ArrowLeft, ChevronLeft, ChevronRight, Download, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { addDays, cx, dayKey, fromDayKey, matches, saveAs, useAppData, useSettings } from '@/os/sdk';
import { Button, Split } from '@/ui';

interface Entry {
  text: string;
  mood: number;
}
const MOODS = ['Awful', 'Low', 'Okay', 'Good', 'Great'];
const MOOD_COLORS = ['#b3392f', '#dd7a4a', '#d8b04a', '#7fae6b', '#3f8f6d'];
const PROMPTS = [
  'What made you smile today?',
  'What is one thing you learned?',
  'Who are you grateful for, and why?',
  'What would you like to remember about today?',
  'What felt difficult, and what helped?',
  'Describe today in three words, then explain one of them.',
  'What are you looking forward to?',
  'What would you tell a friend who had your day?',
  'What did you do just for yourself?',
  'Where did your time go today?',
];
function Face({ mood, size = 24 }: { mood: number; size?: number }) {
  const bend = [-5, -2.5, 0, 3, 5][mood];
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden>
      <circle cx="12" cy="12" r="11" fill={MOOD_COLORS[mood]} />
      <circle cx="8.3" cy="9.6" r="1.4" fill="#1c1c1c" />
      <circle cx="15.7" cy="9.6" r="1.4" fill="#1c1c1c" />
      <path
        d={`M7.5 ${15 - bend / 3} Q12 ${15 + bend} 16.5 ${15 - bend / 3}`}
        stroke="#1c1c1c"
        strokeWidth="1.6"
        strokeLinecap="round"
        fill="none"
      />
    </svg>
  );
}
export default function Journal() {
  const [all, setAll] = useAppData<Record<string, Entry>>('journal.entries', {});
  const start = useSettings((s) => s.weekStart);
  const [day, setDay] = useState(dayKey());
  const [month, setMonth] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  const [open, setOpen] = useState(true);
  const [q, setQ] = useState('');
  const today = dayKey();
  const e = all[day] ?? { text: '', mood: -1 };
  const set = (p: Partial<Entry>) =>
    setAll((a) => {
      const n = { ...(a[day] ?? { text: '', mood: -1 }), ...p };
      const out = { ...a, [day]: n };
      if (!n.text.trim() && n.mood < 0) delete out[day];
      return out;
    });
  const from = addDays(month, -((month.getDay() - start + 7) % 7));
  const streak = useMemo(() => {
    let n = 0;
    for (let d = all[today] ? new Date() : addDays(new Date(), -1); all[dayKey(d)]; d = addDays(d, -1)) n++;
    return n;
  }, [all, today]);
  const found = q.trim()
    ? Object.entries(all)
        .filter(([, x]) => matches(x.text, q.trim()))
        .sort((a, b) => b[0].localeCompare(a[0]))
    : null;
  const show = (k: string) => {
    setDay(k);
    const d = fromDayKey(k);
    setMonth(new Date(d.getFullYear(), d.getMonth(), 1));
  };
  const pick = (k: string) => (show(k), setOpen(true));
  /** The same day of other years. */
  const memories = Object.keys(all)
    .filter((k) => k !== day && k.slice(4) === day.slice(4) && all[k].text.trim())
    .sort()
    .reverse();
  const moods = Object.entries(all).flatMap(([k, x]) =>
    x.mood >= 0 && k.startsWith(dayKey(month).slice(0, 7)) ? x.mood : [],
  );
  const words = e.text.trim() ? e.text.trim().split(/\s+/).length : 0;
  const long = (k: string) =>
    fromDayKey(k).toLocaleDateString(undefined, {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
  const prompt = PROMPTS[Math.floor(+fromDayKey(day) / 86_400_000) % PROMPTS.length];
  return (
    <Split
      showMain={open}
      width={264}
      side={
        <div className="flex h-full flex-col gap-3 p-3">
          <label className="relative">
            <Search size={15} className="absolute top-1/2 start-2.5 -translate-y-1/2 text-muted" />
            <input
              type="search"
              aria-label="Search journal"
              placeholder="Search"
              className="field w-full ps-8!"
              value={q}
              onChange={(x) => setQ(x.target.value)}
            />
          </label>
          {found ? (
            <div className="min-h-0 flex-1 overflow-y-auto">
              {found.map(([k, x]) => (
                <button
                  type="button"
                  key={k}
                  className="row"
                  aria-current={k === day}
                  onClick={() => pick(k)}
                >
                  <span className="min-w-0">
                    <span className="block text-xs text-muted">{fromDayKey(k).toLocaleDateString()}</span>
                    <span className="block truncate">{x.text}</span>
                  </span>
                </button>
              ))}
              {!found.length && <p className="p-2 text-sm text-muted">No entry contains “{q.trim()}”.</p>}
            </div>
          ) : (
            <>
              <div className="flex items-center">
                <Button
                  tone="ghost"
                  aria-label="Previous month"
                  icon={<ChevronLeft size={16} />}
                  onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))}
                />
                <h2 className="flex-1 text-center text-sm font-semibold">
                  {month.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}
                </h2>
                <Button
                  tone="ghost"
                  aria-label="Next month"
                  icon={<ChevronRight size={16} />}
                  onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))}
                />
              </div>
              <div className="grid grid-cols-7 gap-1 text-center text-xs">
                {Array.from({ length: 7 }, (_, i) => (
                  <span key={i} className="text-muted">
                    {addDays(from, i).toLocaleDateString(undefined, { weekday: 'narrow' })}
                  </span>
                ))}
                {Array.from({ length: 42 }, (_, i) => {
                  const d = addDays(from, i);
                  const k = dayKey(d);
                  const x = all[k];
                  if (d.getMonth() !== month.getMonth()) return <span key={k} />;
                  return (
                    <button
                      type="button"
                      key={k}
                      disabled={k > today}
                      aria-label={`${long(k)}${x ? `, ${x.mood >= 0 ? tr(MOODS[x.mood]) : tr('written')}` : ''}`}
                      aria-current={k === day ? 'date' : undefined}
                      className={cx(
                        'grid aspect-square place-items-center rounded-full tabular-nums disabled:text-muted',
                        !x && k <= today && 'hover:bg-raised',
                        k === day && 'outline-2 outline-offset-1 outline-accent',
                        x && x.mood < 0 && 'bg-raised font-bold',
                      )}
                      style={
                        x && x.mood >= 0 ? { background: MOOD_COLORS[x.mood], color: '#111' } : undefined
                      }
                      onClick={() => pick(k)}
                    >
                      {d.getDate()}
                    </button>
                  );
                })}
              </div>
              {moods.length > 0 && (
                <div
                  role="img"
                  aria-label={`Moods of the month: ${MOODS.map(
                    (m, i) => [tr(m), moods.filter((x) => x === i).length] as const,
                  )
                    .filter(([, n]) => n)
                    .map(([m, n]) => `${m} ${n}`)
                    .join(', ')}`}
                  className="flex h-2.5 gap-0.5 overflow-hidden rounded-full"
                >
                  {MOODS.map((m, i) => {
                    const n = moods.filter((x) => x === i).length;
                    return n > 0 && <span key={m} style={{ flex: n, background: MOOD_COLORS[i] }} />;
                  })}
                </div>
              )}
              <p className="text-sm text-muted">
                {streak > 1 ? `${streak} days in a row. ` : ''}
                {Object.keys(all).length} {Object.keys(all).length === 1 ? 'entry' : 'entries'}, private to
                this device.
              </p>
              <Button
                className="mt-auto"
                icon={<Download size={15} />}
                disabled={!Object.keys(all).length}
                onClick={() =>
                  void saveAs(
                    Object.entries(all)
                      .sort()
                      .map(
                        ([k, x]) =>
                          `# ${long(k)}\n\n${x.mood >= 0 ? `${tr('Mood')}: ${tr(MOODS[x.mood])}\n\n` : ''}${x.text}\n`,
                      )
                      .join('\n'),
                    'Journal.md',
                  )
                }
              >
                Export
              </Button>
            </>
          )}
        </div>
      }
    >
      <header className="flex items-center gap-1 px-4 pt-4">
        <Button
          className="@xl:hidden"
          tone="ghost"
          aria-label="Calendar"
          icon={<ArrowLeft size={17} />}
          onClick={() => setOpen(false)}
        />
        <h1 className="min-w-0 flex-1 text-xl font-bold">{long(day)}</h1>
        <Button
          tone="ghost"
          aria-label="Day before"
          icon={<ChevronLeft size={17} />}
          onClick={() => show(dayKey(addDays(fromDayKey(day), -1)))}
        />
        <Button
          tone="ghost"
          aria-label="Day after"
          disabled={day >= today}
          icon={<ChevronRight size={17} />}
          onClick={() => show(dayKey(addDays(fromDayKey(day), 1)))}
        />
      </header>
      <div role="group" aria-label="Mood" className="flex gap-1.5 px-4 py-3">
        {MOODS.map((m, i) => (
          <button
            key={m}
            type="button"
            aria-label={tr(m)}
            title={tr(m)}
            aria-pressed={e.mood === i}
            className={cx(
              'rounded-full p-1 transition-opacity',
              e.mood === i
                ? 'bg-raised outline-2 outline-accent'
                : e.mood >= 0 && 'opacity-45 hover:opacity-100',
            )}
            onClick={() => set({ mood: e.mood === i ? -1 : i })}
          >
            <Face mood={i} size={30} />
          </button>
        ))}
      </div>
      <textarea
        aria-label="Journal entry"
        className="min-h-0 w-full flex-1 resize-none bg-transparent px-4 text-base leading-relaxed outline-none"
        placeholder={prompt}
        value={e.text}
        onChange={(x) => set({ text: x.target.value })}
      />
      {memories.length > 0 && (
        <section className="mx-4 grid max-h-40 gap-1 overflow-y-auto border-t border-line py-2">
          <h2 className="text-sm font-semibold">On this day</h2>
          {memories.map((k) => (
            <button
              type="button"
              key={k}
              className="flex gap-3 rounded-ui px-1 py-1 text-start text-sm hover:bg-sunken"
              onClick={() => show(k)}
            >
              <span className="flex-none font-medium tabular-nums">{k.slice(0, 4)}</span>
              <span className="truncate text-muted">{all[k].text}</span>
            </button>
          ))}
        </section>
      )}
      <p className="px-4 py-2 text-xs text-muted">
        {words} {words === 1 ? 'word' : 'words'}, saved automatically
      </p>
    </Split>
  );
}
