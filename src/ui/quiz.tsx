import { useEffect, useRef, useState, type ReactNode } from 'react';
import { submitScore } from '@/os/achievements';
import { cx, play, useAppData, useWindow } from '@/os/sdk';
import { Button } from '.';

export interface Question {
  ask: ReactNode;
  options: string[];
  answer: string;
  /** Shown once answered. */
  note?: ReactNode;
}
/** Multiple-choice round: number keys work, wrong answers are listed again at the end. */
export function QuizRound({
  questions,
  game,
  onAgain,
  onQuit,
}: {
  questions: Question[];
  /** Key under which the best result (percent) is kept. */
  game: string;
  onAgain: () => void;
  onQuit?: () => void;
}) {
  const { active } = useWindow();
  const best = useAppData<Record<string, number>>('scores', {})[0][game];
  const [at, setAt] = useState(0);
  const [picks, setPicks] = useState<string[]>([]);
  const next = useRef<HTMLButtonElement>(null);
  const q = questions[at];
  const pick = picks[at];
  const right = picks.filter((p, i) => p === questions[i].answer).length;
  const choose = (o: string) => {
    if (!q || pick !== undefined) return;
    const all = [...picks, o];
    setPicks(all);
    play(o === q.answer ? 'tap' : 'error');
    if (all.length === questions.length)
      submitScore(
        game,
        Math.round((all.filter((p, i) => p === questions[i].answer).length / all.length) * 100),
      );
  };
  useEffect(() => {
    if (pick !== undefined) next.current?.focus();
  }, [pick]);
  useEffect(() => {
    if (!active) return;
    const f = (e: KeyboardEvent) => {
      const o = q?.options[Number(e.key) - 1];
      if (o && !e.ctrlKey && !e.metaKey && !e.altKey) choose(o);
    };
    addEventListener('keydown', f);
    return () => removeEventListener('keydown', f);
  });
  if (!q) {
    const missed = questions.filter((x, i) => picks[i] !== x.answer);
    return (
      <div className="h-full overflow-y-auto">
        <div className="mx-auto grid max-w-lg gap-4 p-6">
          <div role="status">
            <h2 className="text-3xl font-bold tabular-nums">
              {right} of {questions.length}
            </h2>
            <p className="mt-1 text-muted">
              {missed.length ? 'Here is what to look at again.' : 'Every answer was right.'}
              {best !== undefined && ` Your best is ${best}%.`}
            </p>
          </div>
          <ul className="grid gap-2">
            {missed.map((m, i) => (
              <li key={i} className="rounded-ui bg-sunken p-3">
                <div className="text-sm text-muted">{m.ask}</div>
                <p className="mt-1 font-semibold">{m.answer}</p>
              </li>
            ))}
          </ul>
          <div className="flex gap-2">
            <Button tone="primary" onClick={onAgain}>
              Play again
            </Button>
            {onQuit && <Button onClick={onQuit}>Back</Button>}
          </div>
        </div>
      </div>
    );
  }
  return (
    <div className="flex h-full flex-col overflow-y-auto">
      <div className="flex items-center justify-between px-5 pt-4 text-sm text-muted tabular-nums">
        <span>
          Question {at + 1} of {questions.length}
        </span>
        <span>{right} right</span>
      </div>
      <div className="m-auto grid w-full max-w-lg gap-5 p-5">
        <div className="text-center text-2xl font-bold text-balance">{q.ask}</div>
        <div className="grid gap-2 @xl:grid-cols-2">
          {q.options.map((o, i) => (
            <button
              key={o}
              disabled={pick !== undefined && o !== pick && o !== q.answer}
              aria-pressed={pick === o}
              onClick={() => choose(o)}
              className={cx(
                'flex min-h-12 items-center gap-3 rounded-ui border px-4 py-2 text-start',
                pick === undefined
                  ? 'border-line bg-raised hover:bg-tint'
                  : o === q.answer
                    ? 'border-[#2c8157] bg-[#2c8157] text-white'
                    : o === pick
                      ? 'border-danger bg-danger text-white'
                      : 'border-line text-muted',
              )}
            >
              <span aria-hidden className="text-sm tabular-nums opacity-70">
                {i + 1}
              </span>
              {o}
            </button>
          ))}
        </div>
        <div className="flex min-h-20 items-start justify-between gap-4" aria-live="polite">
          {pick !== undefined && (
            <>
              <p className="text-sm">
                <b>{pick === q.answer ? 'Right.' : `It is ${q.answer}.`}</b>{' '}
                <span className="text-muted">{q.note}</span>
              </p>
              <button ref={next} className="btn btn-primary shrink-0" onClick={() => setAt(at + 1)}>
                {at + 1 === questions.length ? 'See the result' : 'Next'}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
