// i18n: values
import { Copy, CornerDownLeft, Delete } from 'lucide-react';
import { useState } from 'react';
import { cx, dayKey, play, toast, useAppData, useKeys } from '@/os/sdk';
import { Button } from '@/ui';
import { Game } from '@/ui/game';
import { check, daily, type Mark } from './logic';
import { WORDS } from './words';

const BG: Record<Mark, string> = { hit: '#3a8a59', near: '#b7791f', miss: '#69767b' };
type Mode = 'Daily' | 'Endless';
interface Round {
  answer: string;
  guesses: string[];
  day?: string;
}
const random = () => WORDS[Math.floor(Math.random() * WORDS.length)];
export default function Words() {
  const today = dayKey(new Date());
  const [mode, setMode] = useAppData<Mode>('words.mode', 'Daily');
  const [saved, setSaved] = useAppData<Partial<Record<Mode, Round>>>('words.rounds', {});
  const [stats, setStats] = useAppData<number[]>('words.stats', [0, 0, 0, 0, 0, 0, 0]);
  const [draft, setDraft] = useState('');
  const [shake, setShake] = useState(false);
  const stored = saved[mode];
  const [fallback] = useState(random);
  const round: Round =
    mode === 'Daily'
      ? stored?.day === today
        ? stored
        : { answer: WORDS[daily(today, WORDS.length)], guesses: [], day: today }
      : (stored ?? { answer: fallback, guesses: [] });
  const { answer, guesses } = round;
  const won = guesses.at(-1) === answer;
  const over = won || guesses.length === 6;
  const save = (r: Round) => setSaved((s) => ({ ...s, [mode]: r }));
  const type = (k: string) => {
    if (over) return;
    if (k === 'Backspace') return setDraft((d) => d.slice(0, -1));
    if (k !== 'Enter') return setDraft((d) => (d.length < 5 ? d + k.toLowerCase() : d));
    if (draft.length < 5 || guesses.includes(draft)) {
      setShake(true);
      setTimeout(() => setShake(false), 350);
      return toast(draft.length < 5 ? 'Type five letters' : 'You already tried this word');
    }
    const g = [...guesses, draft];
    save({ ...round, guesses: g });
    setDraft('');
    const ok = draft === answer;
    if (ok || g.length === 6) setStats((s) => s.map((v, i) => v + +(i === (ok ? g.length - 1 : 6))));
    play(ok ? 'win' : g.length === 6 ? 'error' : 'tap');
  };
  useKeys((e) => {
    if (e.key === 'Enter' && e.target instanceof HTMLButtonElement) return;
    if (!/^([a-z]|Enter|Backspace)$/i.test(e.key)) return;
    e.preventDefault();
    type(e.key);
  });
  const known: Record<string, Mark> = {};
  for (const g of guesses)
    check(g, answer).forEach((m, i) => {
      if (known[g[i]] !== 'hit' && !(known[g[i]] === 'near' && m === 'miss')) known[g[i]] = m;
    });
  const played = stats.reduce((a, b) => a + b, 0);
  const share = () => {
    const rows = guesses.map((g) =>
      check(g, answer)
        .map((m) => ({ hit: '🟩', near: '🟨', miss: '⬜' })[m])
        .join(''),
    );
    void navigator.clipboard
      .writeText(
        `BrowserOS Words ${mode === 'Daily' ? today : ''} ${won ? guesses.length : 'X'}/6\n${rows.join('\n')}`,
      )
      .then(() => toast('Copied, without the answer', { tone: 'success' }));
  };
  return (
    <Game
      stats={[
        ['Played', played],
        ['Solved', played ? `${Math.round(((played - stats[6]) / played) * 100)}%` : '–'],
      ]}
      level={mode}
      levels={['Daily', 'Endless'] as const}
      onLevel={(m) => (setMode(m), setDraft(''))}
      onNew={() => {
        setDraft('');
        setMode('Endless');
        setSaved((s) => ({ ...s, Endless: { answer: random(), guesses: [] } }));
      }}
    >
      <div className="grid size-full grid-rows-[1fr_auto_auto] justify-items-center gap-3">
        <div className="grid min-h-0 w-full place-items-center" style={{ containerType: 'size' }}>
          <div
            role="table"
            aria-label="Guesses"
            className="grid gap-1.5"
            style={{ width: 'min(100cqw, 82cqh, 340px)' }}
          >
            {Array.from({ length: 6 }, (_, r) => {
              const g = guesses[r] ?? (r === guesses.length ? draft : '');
              const m = guesses[r] ? check(g, answer) : null;
              return (
                <div
                  key={r}
                  role="row"
                  className={cx(
                    'grid grid-cols-5 gap-1.5',
                    shake && r === guesses.length && 'animate-[shake_.35s]',
                  )}
                >
                  {Array.from({ length: 5 }, (_, i) => (
                    <div
                      key={i}
                      role="cell"
                      aria-label={
                        g[i]
                          ? `${g[i]}${m ? `, ${{ hit: 'right place', near: 'wrong place', miss: 'not in the word' }[m[i]]}` : ''}`
                          : 'empty'
                      }
                      className={cx(
                        'grid aspect-square place-items-center rounded-ui border-2 text-2xl font-bold uppercase transition-colors duration-300',
                        m
                          ? 'border-transparent text-white'
                          : g[i]
                            ? 'border-muted'
                            : 'border-line bg-surface',
                      )}
                      style={m ? { background: BG[m[i]], transitionDelay: `${i * 90}ms` } : undefined}
                    >
                      {g[i]}
                    </div>
                  ))}
                </div>
              );
            })}
          </div>
        </div>
        <p role="status" className="flex min-h-9 items-center gap-3 text-center">
          {over ? (
            <>
              <span>
                {won
                  ? ['Incredible!', 'Brilliant!', 'Great!', 'Well done!', 'Got it!', 'Just in time!'][
                      guesses.length - 1
                    ]
                  : 'The word was'}{' '}
                {!won && <strong className="uppercase">{answer}</strong>}
              </span>
              <Button icon={<Copy size={15} />} onClick={share}>
                Copy result
              </Button>
            </>
          ) : (
            <span className="text-sm text-muted">Guess the five-letter word in six tries</span>
          )}
        </p>
        <div className="grid w-full max-w-lg gap-1.5">
          {['qwertyuiop', 'asdfghjkl', '>zxcvbnm<'].map((row) => (
            <div key={row} className="flex justify-center gap-1">
              {[...row].map((k) => (
                <button
                  key={k}
                  type="button"
                  aria-label={k === '>' ? 'Enter word' : k === '<' ? 'Delete letter' : k}
                  className={cx(
                    'grid h-11 min-w-0 flex-1 place-items-center rounded-ui font-semibold uppercase',
                    !known[k] && 'bg-raised',
                    /[<>]/.test(k) ? 'max-w-16 grow-[1.500]' : 'max-w-11',
                    known[k] && 'text-white',
                  )}
                  style={known[k] && { background: BG[known[k]], opacity: known[k] === 'miss' ? 0.55 : 1 }}
                  onClick={() => type(k === '>' ? 'Enter' : k === '<' ? 'Backspace' : k)}
                >
                  {k === '>' ? <CornerDownLeft size={18} /> : k === '<' ? <Delete size={18} /> : k}
                </button>
              ))}
            </div>
          ))}
        </div>
      </div>
    </Game>
  );
}
