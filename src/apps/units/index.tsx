// i18n: values
import { lang, tr } from '@/i18n';
import { ArrowDownUp } from 'lucide-react';
import { commaDecimals, cx, readNumber, toast, useAppData } from '@/os/sdk';
import { Button, Field } from '@/ui';
import { convert, pretty, UNITS } from './logic';

const START: Record<string, [string, string]> = {
  Length: ['kilometre', 'mile'],
  Weight: ['kilogram', 'pound'],
  Temperature: ['Celsius', 'Fahrenheit'],
  Volume: ['litre', 'gallon (US)'],
  Area: ['square metre', 'square foot'],
  Speed: ['kilometre per hour', 'mile per hour'],
  Time: ['hour', 'minute'],
  Data: ['gigabyte', 'gibibyte'],
  Energy: ['kilocalorie', 'kilojoule'],
  Pressure: ['bar', 'psi'],
  Angle: ['degree', 'radian'],
};
export default function Units() {
  const [group, setGroup] = useAppData('units.group', 'Length');
  const [pairs, setPairs] = useAppData('units.pairs', START);
  const [text, setText] = useAppData('units.value', '1');
  const [from, to] = pairs[group] ?? START[group];
  const n = readNumber(text, commaDecimals(lang === 'en' ? undefined : lang));
  const set = (a: string, b: string) => setPairs((p) => ({ ...p, [group]: [a, b] }));
  const names = Object.keys(UNITS[group]);
  const out = Number.isNaN(n) ? '' : pretty(convert(group, n, from, to));
  const select = (label: string, value: string, f: (v: string) => void) => (
    <Field label={label}>
      <select className="field min-h-10!" value={value} onChange={(e) => f(e.target.value)}>
        {names.map((u) => (
          <option key={u} value={u}>
            {tr(u)}
          </option>
        ))}
      </select>
    </Field>
  );
  return (
    <div className="flex h-full flex-col @lg:flex-row">
      <nav
        aria-label="Kinds of units"
        className="flex flex-none gap-1 overflow-x-auto border-line bg-sunken p-2 @max-lg:border-b @lg:w-40 @lg:flex-col @lg:border-e"
      >
        {Object.keys(UNITS).map((g) => (
          <button
            key={g}
            type="button"
            className="row w-auto! @lg:w-full!"
            aria-current={g === group}
            onClick={() => setGroup(g)}
          >
            {g}
          </button>
        ))}
      </nav>
      <div className="min-h-0 min-w-0 flex-1 overflow-y-auto p-5">
        <div className="grid items-end gap-3 @xl:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]">
          <div className="grid min-w-0 gap-3 [&_select]:min-w-0">
            <input
              aria-label="Value"
              inputMode="decimal"
              className="field h-14 min-w-0 text-2xl! font-semibold tabular-nums"
              value={text}
              onChange={(e) => setText(e.target.value)}
            />
            {select('From', from, (v) => set(v, v === to ? from : to))}
          </div>
          <Button
            aria-label="Swap units"
            className="mb-0.5"
            icon={<ArrowDownUp size={16} className="@xl:rotate-90" />}
            onClick={() => set(to, from)}
          />
          <div className="grid min-w-0 gap-3 [&_select]:min-w-0">
            <button
              type="button"
              aria-live="polite"
              title="Copy"
              className="h-14 truncate rounded-ui bg-tint px-3 text-start text-2xl font-semibold tabular-nums"
              onClick={() =>
                out &&
                void navigator.clipboard.writeText(out).then(
                  () => toast('Result copied'),
                  () => {},
                )
              }
            >
              {out || '…'}
            </button>
            {select('To', to, (v) => set(v === from ? to : from, v))}
          </div>
        </div>
        <h2 className="mt-7 mb-1 text-sm font-semibold text-muted">
          {Number.isNaN(n) ? 'Enter a number' : `${pretty(n)} ${tr(from)} in other units`}
        </h2>
        <ul className="divide-y divide-line">
          {names
            .filter((u) => u !== from)
            .map((u) => (
              <li
                key={u}
                className={cx('flex justify-between gap-4 py-1.5 text-sm', u === to && 'font-semibold')}
              >
                <span>{tr(u)}</span>
                <span className="tabular-nums">
                  {Number.isNaN(n) ? '' : pretty(convert(group, n, from, u))}
                </span>
              </li>
            ))}
        </ul>
      </div>
    </div>
  );
}
