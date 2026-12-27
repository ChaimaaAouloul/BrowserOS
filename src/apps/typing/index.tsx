// i18n: values
import { lang, tr } from '@/i18n';
import { RotateCcw } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { submitScore } from '@/os/achievements';
import { cx, play, shuffle, useAppData, useWindow } from '@/os/sdk';
import { Button, Segmented, Spacer, Toolbar } from '@/ui';
import { useBest } from '@/ui/game';
import { WORDS } from '../words/words';
import { LESSONS, TEXTS } from './texts';

const TIMES = [30, 60, 120];
const build = (lesson: string) => {
  const l = LESSONS[lesson];
  if (!l) return shuffle(TEXTS).join(' ');
  if (l.words) return shuffle(PRACTICE).slice(0, 80).join(' ');
  const keys = tr(l.keys);
  return Array.from({ length: 60 }, () =>
    Array.from(
      { length: 3 + Math.floor(Math.random() * 3) },
      () => keys[Math.floor(Math.random() * keys.length)],
    ).join(''),
  ).join(' ');
};
const ROWS =
  lang === 'fr'
    ? ['1234567890', 'azertyuiop', 'qsdfghjklm', 'wxcvbn,;:']
    : lang === 'ar'
      ? ['1234567890', 'ضصثقفغعهخحجد', 'شسيبلاتنمكط', 'ئءؤرﻻىةوزظ']
      : ['1234567890', 'qwertyuiop', lang === 'es' ? 'asdfghjklñ' : 'asdfghjkl;', 'zxcvbnm,.'];
/** Other languages practise with the words of their own texts. */
const PRACTICE =
  lang === 'en'
    ? WORDS
    : [
        ...new Set(
          TEXTS.join(' ')
            .toLowerCase()
            .match(/\p{L}{3,}/gu),
        ),
      ];
const FINGER = ['#e29a8d', '#e9be7a', '#a9c98b', '#8fc0cf'];
const finger = (c: number) => FINGER[c < 4 ? c : c > 5 ? Math.max(0, 9 - c) : 3];
export default function Typing() {
  const [secs, setSecs] = useAppData('typing.secs', 60);
  const [lesson, setLesson] = useAppData('typing.lesson', '');
  const [text, setText] = useState(() => build(lesson));
  const [typed, setTyped] = useState('');
  const [strokes, setStrokes] = useState({ all: 0, bad: 0 });
  const [left, setLeft] = useState(secs);
  const [state, setState] = useState<'ready' | 'run' | 'done'>('ready');
  const input = useRef<HTMLTextAreaElement>(null);
  const line = useRef<HTMLSpanElement>(null);
  const win = useWindow();
  const best = useBest(`Typing (${secs} s, words per minute)`);
  const good = useMemo(() => [...typed].filter((c, i) => c === text[i]).length, [typed, text]);
  const wpm = Math.round(good / 5 / (Math.max(1, secs - left) / 60));
  const acc = strokes.all ? Math.round(((strokes.all - strokes.bad) / strokes.all) * 100) : 100;
  const reset = (s = secs, l = lesson) => {
    setSecs(s);
    setLesson(l);
    setText(build(l));
    setTyped('');
    setStrokes({ all: 0, bad: 0 });
    setLeft(s);
    setState('ready');
    input.current?.focus();
  };
  useEffect(() => {
    if (state !== 'run' || !win.active) return;
    const h = setInterval(() => setLeft((x) => x - 1), 1000);
    return () => clearInterval(h);
  }, [state, win.active]);
  useEffect(() => {
    if (state === 'run' && left <= 0) {
      setState('done');
      play('win');
      if (!lesson) submitScore(`Typing (${secs} s, words per minute)`, wpm);
    }
  }, [left, state, lesson, secs, wpm]);
  useEffect(() => {
    if (win.active) input.current?.focus();
  }, [win.active]);
  useEffect(() => void line.current?.scrollIntoView({ block: 'center' }), [typed]);
  const next = text[typed.length]?.toLowerCase();
  return (
    <div className="flex h-full flex-col">
      <Toolbar>
        <Segmented
          label="Length"
          value={secs}
          onChange={(s) => reset(s)}
          options={TIMES.map((v) => ({ value: v, label: tr('{0} s').replace('{0}', String(v)) }))}
        />
        <select
          aria-label="Exercise"
          className="field shrink-0"
          value={lesson}
          onChange={(e) => reset(secs, e.target.value)}
        >
          <option value="">Speed test</option>
          {Object.keys(LESSONS).map((l) => (
            <option key={l} value={l}>
              {l}
            </option>
          ))}
        </select>
        <Spacer />
        <Button icon={<RotateCcw size={15} />} onClick={() => reset()}>
          Restart
        </Button>
      </Toolbar>
      <dl className="flex flex-none gap-8 px-6 pt-4">
        {[
          ['Time', Math.max(0, left)],
          ['Words per minute', state === 'ready' ? 0 : wpm],
          ['Accuracy', `${acc}%`],
          ['Best', best ?? '–'],
        ].map(([k, v]) => (
          <div key={k}>
            <dt className="text-xs text-muted">{k}</dt>
            <dd className="text-2xl font-bold tabular-nums">{v}</dd>
          </div>
        ))}
      </dl>
      <div
        className="relative min-h-0 flex-1 overflow-hidden px-6 py-4"
        onPointerDown={(e) => (e.preventDefault(), input.current?.focus())}
      >
        <textarea
          ref={input}
          aria-label="Type the text here"
          className="absolute inset-0 size-full cursor-text resize-none opacity-0"
          autoCapitalize="off"
          autoCorrect="off"
          autoComplete="off"
          spellCheck={false}
          value={typed}
          readOnly={state === 'done'}
          onPaste={(e) => e.preventDefault()}
          onChange={(e) => {
            const v = e.target.value.replaceAll('\n', ' ').replaceAll('’', "'").slice(0, text.length);
            if (state === 'done') return;
            if (state === 'ready' && v) setState('run');
            if (v.length > typed.length)
              setStrokes((s) => ({
                all: s.all + v.length - typed.length,
                bad: s.bad + [...v.slice(typed.length)].filter((c, i) => c !== text[typed.length + i]).length,
              }));
            setTyped(v);
          }}
        />
        <p
          aria-hidden
          className="pointer-events-none h-full overflow-hidden text-2xl leading-relaxed select-none"
        >
          {[...text.slice(0, typed.length + 420)].map((c, i) => (
            <span
              key={i}
              ref={i === typed.length ? line : null}
              className={cx(
                i < typed.length
                  ? typed[i] === c
                    ? 'text-fg'
                    : 'bg-danger/15 text-danger underline'
                  : 'text-muted',
                i === typed.length &&
                  // A border would cut an Arabic word at the cursor.
                  (lang === 'ar' ? 'bg-accent/30 text-fg!' : 'border-s-2 border-accent bg-tint text-fg!'),
              )}
            >
              {c}
            </span>
          ))}
        </p>
        {state === 'done' && (
          <div className="anim-fade absolute inset-0 grid place-items-center">
            <div
              role="status"
              className="anim-pop grid justify-items-center gap-2 rounded-[calc(var(--radius)*2)] border border-line bg-surface px-8 py-6 text-center shadow-pop"
            >
              <h2 className="text-2xl font-bold">{wpm} words per minute</h2>
              <p className="text-muted">
                {acc}% accuracy{!lesson && wpm === best && wpm > 0 ? ', your best so far' : ''}
              </p>
              <Button tone="primary" onClick={() => reset()}>
                Again
              </Button>
            </div>
          </div>
        )}
      </div>
      <div
        aria-hidden
        dir="ltr"
        className="hidden flex-none gap-1 border-t border-line bg-sunken p-3 @xl:grid pointer-coarse:hidden"
      >
        {ROWS.map((r, y) => (
          <div key={r} className="flex justify-center gap-1" style={{ paddingLeft: y * 18 }}>
            {[...r].map((k, x) => (
              <span
                key={k}
                className={cx(
                  'grid h-8 w-10 place-items-center rounded-md border-b-2 text-sm font-medium uppercase',
                  k === next
                    ? 'scale-110 border-fg bg-accent text-on-accent'
                    : 'border-black/15 text-[#22282c]',
                )}
                style={k === next ? undefined : { background: finger(x) }}
              >
                {k}
              </span>
            ))}
          </div>
        ))}
        <span className={cx('mx-auto h-7 w-64 rounded-md', next === ' ' ? 'bg-accent' : 'bg-raised')} />
      </div>
    </div>
  );
}
