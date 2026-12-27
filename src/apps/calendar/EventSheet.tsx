// i18n: list
import { useState } from 'react';
import { daysBetween, nthOf, shiftDay, type Scope } from '@/lib/calendar';
import type { CalEvent } from '@/lib/data-types';
import { cx } from '@/os/sdk';
import { Button, Field, Sheet } from '@/ui';

export const COLORS = ['#0d6a6e', '#b3392f', '#a06000', '#3f6b34', '#2b5fa8', '#7b4a9e'];
export const mins = (t: string) => +t.slice(0, 2) * 60 + +t.slice(3);
export const hhmm = (m: number) =>
  `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

/** The ways to repeat that the menu offers, and those that only come from a file. */
function choiceOf(e: CalEvent): string {
  const every = e.every ?? 1;
  if (e.repeat === 'weekly' && e.weekdays && [...e.weekdays].sort().join() === '1,2,3,4,5' && every === 1)
    return 'workdays';
  if (e.repeat === 'weekly' && (e.weekdays?.length ?? 1) === 1 && every <= 2)
    return every === 2 ? 'fortnight' : 'weekly';
  if (e.repeat === 'monthly' && every === 1) return e.nth ? 'nth' : 'monthly';
  return every === 1 && !e.weekdays ? e.repeat : 'other';
}
function repeatAs(choice: string, date: string): Partial<CalEvent> {
  const none = { every: undefined, weekdays: undefined, nth: undefined };
  if (choice === 'workdays') return { ...none, repeat: 'weekly', weekdays: [1, 2, 3, 4, 5] };
  if (choice === 'fortnight') return { ...none, repeat: 'weekly', every: 2 };
  if (choice === 'nth') return { ...none, repeat: 'monthly', nth: nthOf(date) };
  return { ...none, repeat: choice as CalEvent['repeat'] };
}

export function EventSheet({
  event,
  onClose,
  onSave,
  onDelete,
}: {
  event: CalEvent;
  onClose: () => void;
  onSave: (e: CalEvent, scope: Scope) => void;
  onDelete: (scope: Scope) => void;
}) {
  const [e, setE] = useState(event);
  const [scope, setScope] = useState<Scope>('one');
  const p = (x: Partial<CalEvent>) => setE((v) => ({ ...v, ...x }));
  const series = !!event.id && event.repeat !== 'none';
  const days = e.days ?? 1;
  const last = e.date && shiftDay(e.date, days - 1);
  const lateEnd = !!e.start && !!e.end && days === 1 && e.end <= e.start;
  const bad = !e.title.trim() || !e.date || lateEnd || (!!e.until && e.until < e.date);
  const save = () => onSave({ ...e, title: e.title.trim() }, scope);
  return (
    <Sheet
      title={event.id ? 'Edit event' : 'New event'}
      onClose={onClose}
      footer={
        <>
          {event.id && (
            <Button className="me-auto" onClick={() => onDelete(scope)}>
              Delete
            </Button>
          )}
          <Button onClick={onClose}>Cancel</Button>
          <Button tone="primary" disabled={bad} onClick={save}>
            Save
          </Button>
        </>
      }
    >
      {series && (
        <Field label="Change or delete">
          <select className="field" value={scope} onChange={(x) => setScope(x.target.value as Scope)}>
            <option value="one">Only this one</option>
            <option value="on">This one and those after it</option>
            <option value="all">All of them</option>
          </select>
        </Field>
      )}
      <Field label="Title">
        <input
          className="field"
          value={e.title}
          maxLength={120}
          onChange={(x) => p({ title: x.target.value })}
          onKeyDown={(x) => x.key === 'Enter' && !bad && save()}
        />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label={!e.start || days > 1 ? 'First day' : 'Date'}>
          <input
            type="date"
            className="field"
            value={e.date}
            onChange={(x) =>
              p({ date: x.target.value, ...(e.nth && x.target.value && { nth: nthOf(x.target.value) }) })
            }
          />
        </Field>
        {(!e.start || days > 1) && (
          <Field label="Last day">
            <input
              type="date"
              className="field"
              value={last}
              min={e.date}
              onChange={(x) => {
                if (!x.target.value || !e.date) return;
                const n = Math.min(366, daysBetween(e.date, x.target.value) + 1);
                p({ days: n > 1 ? n : undefined });
              }}
            />
          </Field>
        )}
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          className="size-4 accent-accent"
          checked={!e.start}
          onChange={(x) =>
            p(
              x.target.checked
                ? { start: '', end: '', remind: null }
                : { start: '09:00', end: '10:00', remind: 10, days: undefined },
            )
          }
        />{' '}
        All day
      </label>
      {e.start && (
        <div className="grid grid-cols-2 gap-3">
          <Field label="Starts">
            <input
              type="time"
              className="field"
              value={e.start}
              onChange={(x) =>
                x.target.value &&
                p({
                  start: x.target.value,
                  end:
                    days > 1
                      ? e.end
                      : hhmm(
                          Math.min(
                            1439,
                            mins(x.target.value) +
                              Math.max(15, mins(e.end || '01:00') - mins(e.start || '00:00')),
                          ),
                        ),
                })
              }
            />
          </Field>
          <Field label="Ends">
            <input type="time" className="field" value={e.end} onChange={(x) => p({ end: x.target.value })} />
          </Field>
        </div>
      )}
      {lateEnd && <p className="text-sm text-danger">The end must be after the start.</p>}
      <div className="grid grid-cols-2 gap-3">
        {!(series && scope === 'one') && (
          <Field label="Repeat">
            <select
              className="field"
              value={choiceOf(e)}
              onChange={(x) => p(repeatAs(x.target.value, e.date))}
            >
              <option value="none">Never</option>
              <option value="daily">Every day</option>
              <option value="workdays">Monday to Friday</option>
              <option value="weekly">Every week</option>
              <option value="fortnight">Every two weeks</option>
              <option value="monthly">Every month, same date</option>
              <option value="nth">Every month, same weekday</option>
              <option value="yearly">Every year</option>
              {choiceOf(e) === 'other' && <option value="other">As in the file it came from</option>}
            </select>
          </Field>
        )}
        {!(series && scope === 'one') && e.repeat !== 'none' && (
          <Field label="Until (optional)">
            <input
              type="date"
              className="field"
              value={e.until ?? ''}
              min={e.date}
              onChange={(x) => p({ until: x.target.value || undefined })}
            />
          </Field>
        )}
        {e.start && (
          <Field label="Reminder">
            <select
              className="field"
              value={e.remind ?? ''}
              onChange={(x) => p({ remind: x.target.value === '' ? null : +x.target.value })}
            >
              <option value="">None</option>
              <option value="0">At the start</option>
              {[...new Set([5, 10, 30, 60, ...(event.remind ? [event.remind] : [])])]
                .sort((a, b) => a - b)
                .map((m) => (
                  <option key={m} value={m}>
                    {m} minutes before
                  </option>
                ))}
            </select>
          </Field>
        )}
      </div>
      <div role="group" aria-label="Colour" className="flex gap-2">
        {COLORS.map((c, i) => (
          <button
            type="button"
            key={c}
            aria-label={`Colour ${i + 1}`}
            aria-pressed={e.color === c}
            className={cx('size-7 rounded-full', e.color === c && 'outline-2 outline-offset-2 outline-fg')}
            style={{ background: c }}
            onClick={() => p({ color: c })}
          />
        ))}
      </div>
      <Field label="Notes">
        <textarea className="field" rows={3} value={e.note} onChange={(x) => p({ note: x.target.value })} />
      </Field>
    </Sheet>
  );
}
