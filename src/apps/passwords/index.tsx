// i18n: values
import { Copy, RefreshCw } from 'lucide-react';
import { useEffect, useState } from 'react';
import { cx, toast, useAppData } from '@/os/sdk';
import { Button, Field, Segmented, Slider, Switch } from '@/ui';
import { bits, passphrase, password, rate, sets, WORDS, type Options } from './logic';

type Mode = 'random' | 'words' | 'pin';
export default function Passwords() {
  // Only the options are remembered. Passwords themselves are never stored.
  const [mode, setMode] = useAppData<Mode>('passwords.mode', 'random');
  const [o, setO] = useAppData<Options>('passwords.options', {
    length: 18,
    upper: true,
    lower: true,
    digits: true,
    symbols: true,
    clear: true,
  });
  const [w, setW] = useAppData('passwords.words', { count: 6, sep: '-', caps: false, digit: true });
  const [pin, setPin] = useAppData('passwords.pin', 6);
  const make = () =>
    mode === 'random'
      ? password(o)
      : mode === 'words'
        ? passphrase(w.count, w.sep, w.caps, w.digit)
        : password({ length: pin, digits: true, upper: false, lower: false, symbols: false, clear: false });
  const [value, setValue] = useState('');
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => setValue(make()), [mode, o, w, pin]);
  const strength =
    mode === 'random'
      ? bits(sets(o).join('').length, o.length)
      : mode === 'words'
        ? bits(WORDS.length, w.count) + (w.digit ? Math.log2(10 * w.count) : 0)
        : bits(10, pin);
  const [label, level] = rate(strength);
  const kinds = (['upper', 'lower', 'digits', 'symbols'] as const).filter((k) => o[k]);
  const toggle = (k: 'upper' | 'lower' | 'digits' | 'symbols', name: string) => (
    <Switch
      key={k}
      label={name}
      checked={o[k]}
      onChange={(v) =>
        v || kinds.length > 1 ? setO({ ...o, [k]: v }) : toast('Keep at least one kind of character')
      }
    />
  );
  return (
    <div className="grid h-full content-start gap-5 overflow-y-auto p-5">
      <Segmented<Mode>
        label="Kind"
        value={mode}
        onChange={setMode}
        options={[
          { value: 'random', label: 'Random' },
          { value: 'words', label: 'Words' },
          { value: 'pin', label: 'PIN' },
        ]}
      />
      <output
        aria-label="Generated password"
        className="grid min-h-24 place-items-center rounded-[calc(var(--radius)*1.4)] border border-line bg-sunken p-4 text-center font-mono text-xl break-all select-all"
      >
        {value}
      </output>
      <div>
        <div aria-hidden className="grid grid-cols-4 gap-1.5">
          {[1, 2, 3, 4].map((i) => (
            <span
              key={i}
              className="h-1.5 rounded-full"
              style={{
                background:
                  i <= level ? ['#c5382b', '#c98a1d', '#4c9a6a', '#2f8558'][level - 1] : 'var(--raised)',
              }}
            />
          ))}
        </div>
        <p className="mt-1.5 text-sm text-muted">
          {label}, about {Math.round(strength)} bits of randomness
        </p>
      </div>
      <div className="flex gap-2">
        <Button
          tone="primary"
          className="min-h-10! flex-1"
          icon={<Copy size={16} />}
          onClick={() =>
            void navigator.clipboard.writeText(value).then(
              () => toast('Password copied'),
              () => toast('This browser blocked the clipboard. Select the password and copy it.'),
            )
          }
        >
          Copy
        </Button>
        <Button className="min-h-10! flex-1" icon={<RefreshCw size={16} />} onClick={() => setValue(make())}>
          New one
        </Button>
      </div>
      <div className={cx('grid gap-1 border-t border-line pt-4')}>
        {mode === 'random' && (
          <>
            <Slider
              label="Length"
              min={6}
              max={64}
              value={o.length}
              onChange={(length) => setO({ ...o, length })}
            />
            {toggle('upper', 'Capital letters')}
            {toggle('lower', 'Small letters')}
            {toggle('digits', 'Digits')}
            {toggle('symbols', 'Symbols')}
            <Switch
              label="Avoid look-alikes"
              hint="Leaves out l, 1, O, 0"
              checked={o.clear}
              onChange={(clear) => setO({ ...o, clear })}
            />
          </>
        )}
        {mode === 'words' && (
          <>
            <Slider
              label="Words"
              min={3}
              max={12}
              value={w.count}
              onChange={(count) => setW({ ...w, count })}
            />
            <Field label="Between words">
              <select className="field" value={w.sep} onChange={(e) => setW({ ...w, sep: e.target.value })}>
                <option value="-">Hyphen</option>
                <option value=" ">Space</option>
                <option value=".">Dot</option>
                <option value="_">Underscore</option>
              </select>
            </Field>
            <Switch label="Capital letters" checked={w.caps} onChange={(caps) => setW({ ...w, caps })} />
            <Switch label="Add a digit" checked={w.digit} onChange={(digit) => setW({ ...w, digit })} />
          </>
        )}
        {mode === 'pin' && <Slider label="Digits" min={4} max={12} value={pin} onChange={setPin} />}
      </div>
      <p className="text-sm text-muted">
        Made on this device with its secure generator. Nothing is saved or sent.
      </p>
    </div>
  );
}
