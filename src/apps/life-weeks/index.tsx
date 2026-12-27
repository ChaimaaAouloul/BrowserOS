// i18n: list
import { Plus, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  addDays,
  canvasBlob,
  clamp,
  cx,
  dayKey,
  fromDayKey,
  saveAs,
  toast,
  uid,
  useAppData,
  useCanvasSize,
} from '@/os/sdk';
import { Button, Field, Sheet } from '@/ui';

interface Stage {
  id: string;
  name: string;
  from: string;
  to: string;
  color: string;
}
interface Data {
  birth: string;
  years: number;
  stages: Stage[];
}
const COLORS = ['#e8613c', '#f2b33d', '#4c9a6a', '#4f9fc4', '#7c5c9c', '#d98a8f'];
const DAY = 86400000;
/** Week cell of a date: the row is the age in years, the column the week since that birthday. */
export function cell(birth: string, day: string): [number, number] {
  const b = fromDayKey(birth);
  const d = fromDayKey(day);
  let age = d.getFullYear() - b.getFullYear();
  const at = (y: number) => new Date(b.getFullYear() + y, b.getMonth(), b.getDate());
  if (d < at(age)) age--;
  // Rounded, because a day is an hour shorter or longer when the clocks change.
  return [age, Math.min(51, Math.floor(Math.round((d.getTime() - at(age).getTime()) / DAY) / 7))];
}
export default function LifeWeeks() {
  const [data, setData] = useAppData<Data | null>('life.weeks', null);
  const [birth, setBirth] = useState('');
  const [edit, setEdit] = useState<Stage | null>(null);
  const [tip, setTip] = useState('');
  const cv = useRef<HTMLCanvasElement>(null);
  const { w, dpr } = useCanvasSize(cv);
  const today = dayKey(new Date());
  const now = data ? cell(data.birth, today) : [0, 0];
  const left = 28;
  const step = (w - left) / 52;
  const h = Math.ceil(step * (data?.years ?? 0)) + 2;
  const stages = useMemo(
    () =>
      (data?.stages ?? []).map((s) => {
        const [a, b] = [cell(data!.birth, s.from), cell(data!.birth, s.to || today)];
        return { ...s, a: a[0] * 52 + a[1], b: b[0] * 52 + b[1] };
      }),
    [data, today],
  );
  useEffect(() => {
    const c = cv.current?.getContext('2d');
    if (!c || !data || !w) return;
    const css = getComputedStyle(cv.current!);
    c.canvas.width = w * dpr;
    c.canvas.height = h * dpr;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.fillStyle = css.getPropertyValue('--color-surface');
    c.fillRect(0, 0, w, h);
    const ink = css.color;
    c.font = '11px Onest Variable, sans-serif';
    c.textAlign = 'right';
    c.textBaseline = 'middle';
    const at = now[0] * 52 + now[1];
    for (let y = 0; y < data.years; y++) {
      if (y % 5 === 0) {
        c.fillStyle = ink;
        c.fillText(String(y), left - 8, y * step + step / 2 + 1);
      }
      for (let x = 0; x < 52; x++) {
        const i = y * 52 + x;
        const st = stages.findLast((s) => i >= s.a && i <= s.b);
        const s = step * 0.76;
        c.globalAlpha = i > at ? (st ? 0.45 : 0.16) : st ? 1 : 0.62;
        c.fillStyle = st ? st.color : ink;
        c.fillRect(left + x * step, y * step + 1, s, s);
        if (i === at) {
          c.globalAlpha = 1;
          c.strokeStyle = '#d9542f';
          c.lineWidth = 2;
          c.strokeRect(left + x * step - 1, y * step, s + 2, s + 2);
        }
      }
    }
    c.globalAlpha = 1;
  });
  if (!data)
    return (
      <form
        className="grid h-full max-w-md content-center gap-4 p-8"
        onSubmit={(e) => {
          e.preventDefault();
          if (birth && birth <= today) setData({ birth, years: 90, stages: [] });
        }}
      >
        <h2 className="text-3xl font-bold text-balance">Your life, one square per week</h2>
        <p className="text-muted">
          Colour in school, jobs, places and people. Everything stays on this device.
        </p>
        <Field label="Your date of birth">
          <input
            className="field"
            type="date"
            required
            min="1900-01-01"
            max={today}
            value={birth}
            onChange={(e) => setBirth(e.target.value)}
          />
        </Field>
        <Button tone="primary" type="submit" className="justify-self-start">
          Draw my weeks
        </Button>
      </form>
    );
  const lived = now[0] * 52 + now[1];
  const nextBirthday = (() => {
    const b = fromDayKey(data.birth);
    const d = new Date(b.getFullYear() + now[0] + 1, b.getMonth(), b.getDate());
    return Math.round((d.getTime() - fromDayKey(today).getTime()) / DAY);
  })();
  return (
    <div className="flex h-full flex-col @2xl:flex-row-reverse">
      <aside className="flex-none overflow-y-auto border-line bg-sunken p-4 @max-2xl:max-h-[45%] @max-2xl:border-b @2xl:w-64 @2xl:border-s">
        <p className="text-3xl font-bold tabular-nums">{lived.toLocaleString('en')}</p>
        <p className="text-sm text-muted">
          weeks so far.{' '}
          {nextBirthday === 1 ? 'Your birthday is tomorrow.' : `Your birthday is in ${nextBirthday} days.`}
        </p>
        <h3 className="mt-5 mb-2 font-semibold">Chapters</h3>
        <ul className="grid gap-1">
          {data.stages.map((s) => (
            <li key={s.id}>
              <button
                onClick={() => setEdit(s)}
                className="flex w-full items-center gap-2 rounded-ui px-2 py-1.5 text-start hover:bg-tint"
              >
                <span className="size-3.5 flex-none rounded-[3px]" style={{ background: s.color }} />
                <span className="min-w-0 flex-1 truncate">{s.name}</span>
              </button>
            </li>
          ))}
        </ul>
        <Button
          className="mt-2"
          icon={<Plus size={15} />}
          onClick={() =>
            setEdit({
              id: uid(),
              name: '',
              from: data.birth,
              to: today,
              color: COLORS[data.stages.length % COLORS.length],
            })
          }
        >
          Add a chapter
        </Button>
        <div className="mt-6 grid gap-2">
          <Field label="Born">
            <input
              className="field"
              type="date"
              min="1900-01-01"
              max={today}
              value={data.birth}
              onChange={(e) =>
                e.target.value && e.target.value <= today && setData({ ...data, birth: e.target.value })
              }
            />
          </Field>
          <Field label="Years to draw">
            <input
              className="field"
              type="number"
              min={Math.max(10, now[0] + 1)}
              max={120}
              value={data.years}
              onChange={(e) =>
                setData({ ...data, years: clamp(Number(e.target.value) || 90, now[0] + 1, 120) })
              }
            />
          </Field>
          <Button
            onClick={async () => {
              const n = await saveAs(await canvasBlob(cv.current!), 'My weeks.png', 'pictures');
              if (n) toast('Saved to Pictures');
            }}
          >
            Save as a picture
          </Button>
        </div>
      </aside>
      <div className="min-h-0 min-w-0 flex-1 overflow-y-auto p-4">
        <p className="mb-2 h-5 text-sm text-muted" aria-hidden>
          {tip || 'One row is one year of age'}
        </p>
        <div style={{ height: h }}>
          <canvas
            ref={cv}
            role="img"
            aria-label={`${lived} of ${data.years * 52} weeks lived, ${data.stages.length} chapters`}
            className={cx('block w-full')}
            style={{ height: h }}
            onPointerMove={(e) => {
              const r = e.currentTarget.getBoundingClientRect();
              const k = w / r.width;
              const x = Math.floor(((e.clientX - r.left) * k - left) / step);
              const y = Math.floor(((e.clientY - r.top) * k) / step);
              if (x < 0 || x > 51 || y >= data.years) return setTip('');
              const b = fromDayKey(data.birth);
              const d = addDays(new Date(b.getFullYear() + y, b.getMonth(), b.getDate()), x * 7);
              const st = stages.findLast((s) => y * 52 + x >= s.a && y * 52 + x <= s.b);
              setTip(
                `Age ${y}, week of ${d.toLocaleDateString('en', { day: 'numeric', month: 'long', year: 'numeric' })}${st ? `, ${st.name}` : ''}`,
              );
            }}
            onPointerLeave={() => setTip('')}
          />
        </div>
      </div>
      {edit && (
        <Sheet
          title={data.stages.some((s) => s.id === edit.id) ? 'Edit chapter' : 'New chapter'}
          onClose={() => setEdit(null)}
          footer={
            <>
              {data.stages.some((s) => s.id === edit.id) && (
                <Button
                  icon={<Trash2 size={15} />}
                  onClick={() => {
                    setData({ ...data, stages: data.stages.filter((s) => s.id !== edit.id) });
                    setEdit(null);
                  }}
                >
                  Delete
                </Button>
              )}
              <Button
                tone="primary"
                disabled={
                  !edit.name.trim() ||
                  !edit.from ||
                  edit.from < data.birth ||
                  (!!edit.to && edit.to < edit.from)
                }
                onClick={() => {
                  const has = data.stages.some((s) => s.id === edit.id);
                  setData({
                    ...data,
                    stages: has
                      ? data.stages.map((s) => (s.id === edit.id ? edit : s))
                      : [...data.stages, edit],
                  });
                  setEdit(null);
                }}
              >
                Save
              </Button>
            </>
          }
        >
          <div className="grid gap-3">
            <Field label="Name">
              <input
                className="field"
                placeholder="School, first job, living in Fez"
                value={edit.name}
                onChange={(e) => setEdit({ ...edit, name: e.target.value })}
              />
            </Field>
            <Field label="From">
              <input
                className="field"
                type="date"
                min={data.birth}
                value={edit.from}
                onChange={(e) => setEdit({ ...edit, from: e.target.value })}
              />
            </Field>
            <Field label="To">
              <input
                className="field"
                type="date"
                min={edit.from}
                value={edit.to}
                onChange={(e) => setEdit({ ...edit, to: e.target.value })}
              />
            </Field>
            <div className="flex gap-2" role="radiogroup" aria-label="Colour">
              {COLORS.map((c, i) => (
                <button
                  key={c}
                  role="radio"
                  aria-checked={edit.color === c}
                  aria-label={`Colour ${i + 1}`}
                  onClick={() => setEdit({ ...edit, color: c })}
                  className={cx(
                    'size-9 rounded-ui',
                    edit.color === c && 'outline-3 outline-offset-2 outline-accent',
                  )}
                  style={{ background: c }}
                />
              ))}
            </div>
          </div>
        </Sheet>
      )}
    </div>
  );
}
