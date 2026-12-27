import { Delete, History } from 'lucide-react';
import { useState } from 'react';
import { calculate, type Angle } from '@/lib/calc';
import { cx, toast, useAppData, useKeys } from '@/os/sdk';
import { Button, Segmented } from '@/ui';

const BASIC = [
  'AC',
  '(',
  ')',
  '÷',
  '7',
  '8',
  '9',
  '×',
  '4',
  '5',
  '6',
  '−',
  '1',
  '2',
  '3',
  '+',
  '%',
  '0',
  '.',
  '=',
];
const SCI = [
  'sin(',
  'cos(',
  'tan(',
  'π',
  'asin(',
  'acos(',
  'atan(',
  'ℯ',
  'ln(',
  'log(',
  '√(',
  '^',
  'x²',
  'x!',
  '1/x',
  'Ans',
];
const fmt = (v: number) =>
  Number.isFinite(v)
    ? Math.abs(v) >= 1e15 || (v !== 0 && Math.abs(v) < 1e-9)
      ? v.toExponential(8).replace(/\.?0+e/, 'e')
      : v.toLocaleString('en-US', { maximumFractionDigits: 12 })
    : v > 0
      ? '∞'
      : '−∞';

export default function Calculator() {
  const [exp, setExp] = useState('');
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);
  const [mode, setMode] = useAppData<'basic' | 'scientific'>('calculator.mode', 'basic');
  const [angle, setAngle] = useAppData<Angle>('calculator.angle', 'deg');
  const [hist, setHist] = useAppData<{ e: string; v: number }[]>('calculator.history', []);
  const [showHist, setShowHist] = useState(false);
  const ans = hist[0]?.v ?? 0;
  const vars = { Ans: ans };
  let live: string | null = null;
  try {
    if (exp && !done) live = fmt(calculate(exp, angle, vars));
  } catch {
    /* Incomplete expression. */
  }
  const press = (k: string) => {
    setError('');
    if (k === 'AC') return void (setExp(''), setDone(false));
    if (k === '⌫')
      return void (setExp((e) => (done ? '' : e.replace(/(Ans|[a-z]+\(|√\(|.)$/, ''))), setDone(false));
    if (k === '=') {
      if (!exp) return;
      try {
        const v = calculate(exp, angle, vars);
        setHist((h) => [{ e: exp, v }, ...h].slice(0, 60));
        setExp(String(v).replace('-', '−'));
        setDone(true);
      } catch (e) {
        setError((e as Error).message);
      }
      return;
    }
    const add = { 'x²': '^2', 'x!': '!', '1/x': '^(−1)' }[k] ?? k;
    const joins = /^[+−×÷^%!]/.test(add);
    setExp((e) => (done && !joins ? add : e + add));
    setDone(false);
  };
  useKeys((e) => {
    const m: Record<string, string> = {
      Enter: '=',
      '=': '=',
      '*': '×',
      '/': '÷',
      '-': '−',
      Backspace: '⌫',
      Delete: 'AC',
      Escape: 'AC',
      ',': '.',
      p: 'π',
      e: 'ℯ',
    };
    const k = m[e.key] ?? (/^[0-9+().%^!]$/.test(e.key) ? e.key : '');
    if (!k) return;
    e.preventDefault();
    press(k);
  });
  return (
    <div className="flex h-full flex-col gap-2 p-3">
      <div className="flex items-center justify-between gap-2">
        <Segmented
          label="Mode"
          value={mode}
          onChange={setMode}
          options={[
            { value: 'basic', label: 'Basic' },
            { value: 'scientific', label: 'Scientific' },
          ]}
        />
        <span className="flex gap-1">
          {mode === 'scientific' && (
            <Button
              onClick={() => setAngle(angle === 'deg' ? 'rad' : 'deg')}
              aria-label={`Angles in ${angle === 'deg' ? 'degrees' : 'radians'}`}
            >
              {angle}
            </Button>
          )}
          <Button
            aria-label="History"
            pressed={showHist}
            icon={<History size={16} />}
            onClick={() => setShowHist(!showHist)}
          />
        </span>
      </div>
      <button
        type="button"
        dir="ltr"
        className="flex min-h-24 flex-col items-end justify-end rounded-ui px-2 text-end hover:bg-sunken"
        title="Copy"
        onClick={() =>
          exp &&
          void navigator.clipboard?.writeText(exp.replace('−', '-')).then(
            () => toast('Copied'),
            () => {},
          )
        }
      >
        <span className="h-6 text-muted" aria-live="polite">
          {error || (live !== null && live !== exp ? `= ${live}` : '')}
        </span>
        <output
          className={cx(
            'w-full leading-tight font-light tracking-tight tabular-nums [overflow-wrap:anywhere]',
            exp.length > 22 ? 'text-2xl' : exp.length > 12 ? 'text-3xl' : 'text-5xl',
          )}
        >
          {done ? fmt(Number(exp.replace('−', '-'))) : exp || '0'}
        </output>
      </button>
      {showHist ? (
        <div dir="ltr" className="min-h-0 flex-1 overflow-y-auto">
          {hist.map((h, i) => (
            <button
              type="button"
              key={i}
              className="row block! text-end!"
              onClick={() => (setExp(h.e), setDone(false), setShowHist(false))}
            >
              <span className="block text-muted">{h.e}</span>
              <span className="text-lg tabular-nums">{fmt(h.v)}</span>
            </button>
          ))}
          {hist.length ? (
            <Button className="mt-2 w-full" onClick={() => setHist([])}>
              Clear history
            </Button>
          ) : (
            <p className="p-6 text-center text-sm text-muted">Your calculations will appear here.</p>
          )}
        </div>
      ) : (
        <div dir="ltr" className="flex min-h-0 flex-1 flex-col gap-1.5">
          {mode === 'scientific' && (
            <div className="grid grid-cols-4 gap-1.5 @xl:grid-cols-8">
              {SCI.map((k) => (
                <Button key={k} aria-label={k === 'ℯ' ? 'e' : undefined} onClick={() => press(k)}>
                  {k.replace('(', '')}
                </Button>
              ))}
            </div>
          )}
          <div className="grid min-h-0 flex-1 grid-cols-4 gap-1.5" style={{ gridAutoRows: '1fr' }}>
            {BASIC.map((k) => (
              <Button
                key={k}
                aria-label={
                  {
                    '÷': 'divide',
                    '×': 'multiply',
                    '−': 'minus',
                    '+': 'plus',
                    '=': 'equals',
                    AC: 'AC, clear',
                  }[k]
                }
                tone={k === '=' ? 'primary' : 'plain'}
                title=""
                className={cx('h-full text-xl!', /[\d.]/.test(k) && 'bg-sunken')}
                onClick={() => press(k)}
              >
                {k}
              </Button>
            ))}
          </div>
          <Button icon={<Delete size={17} />} onClick={() => press('⌫')}>
            Delete last
          </Button>
        </div>
      )}
    </div>
  );
}
