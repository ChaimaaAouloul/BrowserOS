// i18n: list
import { tr } from '@/i18n';
import { Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { askConfirm, shuffle, uid, useAppData } from '@/os/sdk';
import { COUNTRIES } from '@/data/countries';
import { Button, Field, Sheet } from '@/ui';
import { QuizRound, type Question } from '@/ui/quiz';
import { BANK, type Item } from './bank';

interface Own {
  id: string;
  name: string;
  items: Item[];
}
const TILE = ['#cfe3dd', '#d6dcec', '#ecd9c4', '#d9e6c6', '#ecd0d3', '#cfe2ee', '#eee1b8'];
const asQuestions = (items: Item[]): Question[] =>
  shuffle(items)
    .slice(0, 10)
    .map((i) => ({ ask: i.ask, answer: i.answer, options: shuffle([i.answer, ...i.wrong]), note: i.note }));
function countries(): Question[] {
  const pool = shuffle(COUNTRIES.filter((c) => c.un && c.capital));
  return pool.slice(0, 10).map((c) => ({
    ask: `What is the capital of ${c.name}?`,
    answer: c.capital,
    options: shuffle([
      c.capital,
      ...pool
        .filter((x) => x !== c && x.region === c.region)
        .slice(-3)
        .map((x) => x.capital),
    ]),
    note: `It is in ${tr(c.region)}.`,
  }));
}
const blank = (): Item => ({ ask: '', answer: '', wrong: ['', '', ''], note: '' });
/** Complete questions only: text, an answer, and at least one different wrong answer. */
const clean = (l: Item[]) =>
  l
    .map((i) => ({
      ...i,
      ask: i.ask.trim(),
      answer: i.answer.trim(),
      wrong: [...new Set(i.wrong.map((w) => w.trim()))].filter((w) => w && w !== i.answer.trim()),
    }))
    .filter((i) => i.ask && i.answer && i.wrong.length);

export default function Quiz() {
  const [own, setOwn] = useAppData<Own[]>('quiz.own', []);
  const scores = useAppData<Record<string, number>>('scores', {})[0];
  const [play, setPlay] = useState<{ key: string; round: number; q: Question[] } | null>(null);
  const [edit, setEdit] = useState<Own | null>(null);
  const make = (key: string): Question[] =>
    key === 'Capitals'
      ? countries()
      : key === 'Everything'
        ? asQuestions(Object.values(BANK).flat())
        : asQuestions(BANK[key] ?? clean(own.find((o) => o.id === key)?.items ?? []));
  const start = (key: string) => setPlay((p) => ({ key, round: (p?.round ?? 0) + 1, q: make(key) }));
  if (play)
    return (
      <QuizRound
        key={play.round}
        questions={play.q}
        game={`quiz-${play.key}`}
        onAgain={() => start(play.key)}
        onQuit={() => setPlay(null)}
      />
    );
  const patch = (i: number, p: Partial<Item>) =>
    setEdit((e) => e && { ...e, items: e.items.map((x, k) => (k === i ? { ...x, ...p } : x)) });
  const ready = edit ? clean(edit.items).length : 0;
  return (
    <div className="h-full overflow-y-auto p-5">
      <h2 className="mb-3 text-2xl font-bold">Pick a subject</h2>
      <ul className="grid grid-cols-2 gap-2 @2xl:grid-cols-3">
        {['Everything', ...Object.keys(BANK), 'Capitals'].map((k, i) => (
          <li key={k}>
            <button
              onClick={() => start(k)}
              className="grid min-h-24 w-full content-between rounded-ui p-4 text-start text-[#1c2f36] transition-[translate] hover:-translate-y-0.5"
              style={{ background: TILE[i % TILE.length] }}
            >
              <span className="text-lg font-bold">{tr(k)}</span>
              <span className="text-sm">
                {scores[`quiz-${k}`] === undefined ? '10 questions' : `Best ${scores[`quiz-${k}`]}%`}
              </span>
            </button>
          </li>
        ))}
      </ul>
      <div className="mt-7 mb-3 flex items-center justify-between">
        <h2 className="text-xl font-bold">Your own quizzes</h2>
        <Button icon={<Plus size={15} />} onClick={() => setEdit({ id: uid(), name: '', items: [blank()] })}>
          New quiz
        </Button>
      </div>
      {own.length === 0 && <p className="text-muted">Write questions for a class, a party or an exam.</p>}
      <ul className="grid gap-1">
        {own.map((o) => (
          <li key={o.id} className="flex items-center gap-2 rounded-ui bg-sunken p-2 ps-4">
            <span className="min-w-0 flex-1 truncate font-semibold">{o.name}</span>
            <span className="text-sm text-muted">
              {o.items.length === 1 ? '1 question' : `${o.items.length} questions`}
            </span>
            <Button
              onClick={() =>
                setEdit({
                  ...o,
                  items: o.items.map((i) => ({ ...i, wrong: [...i.wrong, '', '', ''].slice(0, 3) })),
                })
              }
            >
              Edit
            </Button>
            <Button tone="primary" onClick={() => start(o.id)}>
              Play
            </Button>
          </li>
        ))}
      </ul>
      {edit && (
        <Sheet
          title={own.some((o) => o.id === edit.id) ? 'Edit quiz' : 'New quiz'}
          onClose={() => setEdit(null)}
          footer={
            <>
              {own.some((o) => o.id === edit.id) && (
                <Button
                  tone="danger"
                  onClick={async () => {
                    if (!(await askConfirm({ title: `Delete “${edit.name}”?`, ok: 'Delete', danger: true })))
                      return;
                    setOwn(own.filter((o) => o.id !== edit.id));
                    setEdit(null);
                  }}
                >
                  Delete
                </Button>
              )}
              <Button
                tone="primary"
                disabled={!edit.name.trim() || !ready}
                onClick={() => {
                  const o = { ...edit, name: edit.name.trim(), items: clean(edit.items) };
                  setOwn(
                    own.some((x) => x.id === o.id) ? own.map((x) => (x.id === o.id ? o : x)) : [...own, o],
                  );
                  setEdit(null);
                }}
              >
                Save {ready === 1 ? '1 question' : `${ready} questions`}
              </Button>
            </>
          }
        >
          <div className="grid gap-4">
            <Field label="Name">
              <input
                className="field"
                value={edit.name}
                onChange={(e) => setEdit({ ...edit, name: e.target.value })}
              />
            </Field>
            {edit.items.map((it, i) => (
              <fieldset key={i} className="grid gap-2 rounded-ui border border-line p-3">
                <legend className="px-1 text-sm font-semibold">Question {i + 1}</legend>
                <input
                  className="field"
                  aria-label="Question"
                  placeholder="Question"
                  value={it.ask}
                  onChange={(e) => patch(i, { ask: e.target.value })}
                />
                <input
                  className="field"
                  aria-label="Right answer"
                  placeholder="Right answer"
                  value={it.answer}
                  onChange={(e) => patch(i, { answer: e.target.value })}
                />
                {it.wrong.map((w, k) => (
                  <input
                    key={k}
                    className="field"
                    aria-label={`Wrong answer ${k + 1}`}
                    placeholder={`Wrong answer${k ? ' (optional)' : ''}`}
                    value={w}
                    onChange={(e) =>
                      patch(i, { wrong: it.wrong.map((x, m) => (m === k ? e.target.value : x)) })
                    }
                  />
                ))}
                {edit.items.length > 1 && (
                  <Button
                    tone="ghost"
                    className="justify-self-start"
                    icon={<Trash2 size={15} />}
                    onClick={() => setEdit({ ...edit, items: edit.items.filter((_, k) => k !== i) })}
                  >
                    Remove
                  </Button>
                )}
              </fieldset>
            ))}
            <Button
              icon={<Plus size={15} />}
              onClick={() => setEdit({ ...edit, items: [...edit.items, blank()] })}
            >
              Add a question
            </Button>
          </div>
        </Sheet>
      )}
    </div>
  );
}
