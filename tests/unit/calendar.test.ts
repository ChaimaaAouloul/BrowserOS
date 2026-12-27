import { describe, expect, it } from 'vitest';
import { changeAt, nextEvent, occurrence, occursOn, removeAt } from '@/lib/calendar';
import type { CalEvent } from '@/lib/data-types';
import { fromIcs, toIcs } from '@/lib/ics';

const event = (x: Partial<CalEvent>): CalEvent => ({
  id: 'a',
  title: 'Class',
  date: '2026-12-01',
  start: '10:00',
  end: '11:00',
  color: '#0d6a6e',
  note: '',
  repeat: 'none',
  remind: null,
  ...x,
});
const days = (l: CalEvent[], month = '2026-12') =>
  Array.from({ length: 31 }, (_, i) => i + 1).filter((d) =>
    l.some((e) => occursOn(e, `${month}-${String(d).padStart(2, '0')}`)),
  );

describe('events that repeat', () => {
  it('follows the rule', () => {
    expect(days([event({ repeat: 'weekly' })])).toEqual([1, 8, 15, 22, 29]);
    expect(days([event({ repeat: 'weekly', every: 2 })])).toEqual([1, 15, 29]);
    expect(days([event({ repeat: 'weekly', weekdays: [1, 2, 3, 4, 5], until: '2026-12-08' })])).toEqual([
      1, 2, 3, 4, 7, 8,
    ]);
    expect(days([event({ repeat: 'daily', every: 10 })])).toEqual([1, 11, 21, 31]);
    expect(days([event({ date: '2026-10-13', repeat: 'monthly', nth: 2 })])).toEqual([8]);
    expect(days([event({ date: '2026-10-30', repeat: 'monthly', nth: -1 })])).toEqual([25]);
    expect(days([event({ date: '2026-10-05', repeat: 'monthly', every: 2 })])).toEqual([5]);
    expect(days([event({ date: '2026-11-05', repeat: 'monthly', every: 2 })])).toEqual([]);
  });
  it('covers several days', () => {
    const e = event({ date: '2026-11-29', days: 4, repeat: 'monthly' });
    expect(days([e])).toEqual([1, 2, 29, 30, 31]);
    expect(occurrence(e, '2026-12-02')).toBe('2026-11-29');
    expect(occurrence(e, '2027-01-01')).toBe('2026-12-29');
  });
  it('changes one, those after it, or all', () => {
    const l = [event({ repeat: 'weekly' })];
    expect(days(removeAt(l, 'a', '2026-12-15', 'one'))).toEqual([1, 8, 22, 29]);
    expect(days(removeAt(l, 'a', '2026-12-15', 'on'))).toEqual([1, 8]);
    expect(removeAt(l, 'a', '2026-12-01', 'on')).toEqual([]);
    expect(removeAt(l, 'a', '2026-12-15', 'all')).toEqual([]);
    const next = { ...l[0], date: '2026-12-17' };
    const skipped = removeAt(l, 'a', '2026-12-22', 'one');
    expect(days(changeAt(skipped, next, '2026-12-15', 'one', 'b'))).toEqual([1, 8, 17, 29]);
    expect(days(changeAt(skipped, next, '2026-12-15', 'on', 'b'))).toEqual([1, 8, 17, 31]);
    expect(days(changeAt(skipped, next, '2026-12-15', 'all', 'b'))).toEqual([3, 10, 17, 31]);
  });
  it('finds the next one, also of those that began long ago', () => {
    const l = [event({ date: '2025-01-07', repeat: 'weekly' }), event({ id: 'b', date: '2026-12-31' })];
    expect(nextEvent(l, '2026-12-27', '12:00')?.day).toBe('2026-12-29');
    expect(nextEvent(l, '2026-12-29', '10:30')?.day).toBe('2026-12-29');
    expect(nextEvent(l, '2026-12-29', '11:30')?.day).toBe('2026-12-31');
  });
});

describe('calendar files', () => {
  it('keeps everything on the way out and back', () => {
    const l = [
      event({
        repeat: 'weekly',
        weekdays: [2, 4],
        every: 2,
        until: '2027-03-01',
        skip: ['2026-12-03'],
        remind: 30,
      }),
      event({ id: 'b', start: '', end: '', days: 5, title: 'Holiday, é'.repeat(9), color: '#7b4a9e' }),
      event({ id: 'c', date: '2026-12-25', repeat: 'monthly', nth: -1 }),
    ];
    const text = toIcs(l);
    expect(Math.max(...text.split('\r\n').map((x) => new TextEncoder().encode(x).length))).toBeLessThan(76);
    expect(fromIcs(text)).toEqual(l);
  });
  it('reads what other calendars write', () => {
    const file = (...x: string[]) =>
      fromIcs(['BEGIN:VCALENDAR', 'BEGIN:VEVENT', ...x, 'END:VEVENT', 'END:VCALENDAR'].join('\r\n'));
    expect(
      file(
        'UID:x@google.com',
        'DTSTART:20261201T100000',
        'DURATION:PT1H30M',
        'RRULE:FREQ=WEEKLY;COUNT=6;BYDAY=TU,TH',
        'DESCRIPTION:Bring a pen',
        'BEGIN:VALARM',
        'DESCRIPTION:This is an event reminder',
        'TRIGGER:-P0DT0H15M0S',
        'END:VALARM',
        'END:VEVENT',
        'BEGIN:VEVENT',
        'UID:x@google.com',
        'RECURRENCE-ID:20261203T100000',
        'DTSTART:20261204T120000',
        'SUMMARY:Moved',
      ),
    ).toMatchObject([
      { end: '11:30', note: 'Bring a pen', remind: 15, until: '2026-12-17', skip: ['2026-12-03'] },
      { title: 'Moved', date: '2026-12-04', start: '12:00', repeat: 'none' },
    ]);
    expect(file('DTSTART;VALUE=DATE:20261224', 'DTEND;VALUE=DATE:20261227')[0].days).toBe(3);
    expect(file('DTSTART;VALUE=DATE:20261224', 'DTEND;VALUE=DATE:20261225')[0].days).toBeUndefined();
    expect(file('DTSTART:20261224T220000', 'DTEND:20261225T000000')[0]).toMatchObject({ end: '23:59' });
  });
  it('turns the time of another zone into the one here', () => {
    const [a, b, c] = [
      'DTSTART;TZID=America/New_York:20260702T090000',
      'DTSTART:20260702T130000Z',
      'DTSTART;TZID="Eastern Standard Time":20260702T090000',
    ].map((x) => fromIcs(`BEGIN:VCALENDAR\nBEGIN:VEVENT\n${x}\nEND:VEVENT`)[0]);
    expect([a.date, a.start]).toEqual([b.date, b.start]);
    expect([c.date, c.start]).toEqual([b.date, b.start]);
  });
});
