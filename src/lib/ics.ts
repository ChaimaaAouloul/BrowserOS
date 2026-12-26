import { uid } from '@/os/util';
import type { CalEvent } from './data-types';

const esc = (s: string) => s.replace(/([\\;,])/g, '\\$1').replace(/\n/g, '\\n');
const unesc = (s: string) => s.replace(/\\n/gi, '\n').replace(/\\([\\;,])/g, '$1');
const stamp = (date: string, time: string) => `${date.replace(/-/g, '')}T${time.replace(':', '')}00`;

export function toIcs(events: CalEvent[]): string {
  const body = events.map((e) =>
    [
      'BEGIN:VEVENT',
      `UID:${e.id}@browseros`,
      `DTSTAMP:${new Date().toISOString().replace(/[-:]|\.\d+/g, '')}`,
      e.start ? `DTSTART:${stamp(e.date, e.start)}` : `DTSTART;VALUE=DATE:${e.date.replace(/-/g, '')}`,
      ...(e.start && e.end ? [`DTEND:${stamp(e.date, e.end)}`] : []),
      `SUMMARY:${esc(e.title)}`,
      ...(e.note ? [`DESCRIPTION:${esc(e.note)}`] : []),
      ...(e.repeat !== 'none' ? [`RRULE:FREQ=${e.repeat.toUpperCase()}`] : []),
      'END:VEVENT',
    ].join('\r\n'),
  );
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//BrowserOS//Calendar//EN',
    ...body,
    'END:VCALENDAR',
    '',
  ].join('\r\n');
}

export function fromIcs(text: string): CalEvent[] {
  if (!/BEGIN:VCALENDAR/i.test(text)) throw new Error('This is not a calendar file.');
  const lines = text.replace(/\r?\n[ \t]/g, '').split(/\r?\n/);
  const out: CalEvent[] = [];
  let cur: Record<string, string> | null = null;
  for (const l of lines) {
    if (/^BEGIN:VEVENT/i.test(l)) cur = {};
    else if (/^END:VEVENT/i.test(l) && cur) {
      const a = when(cur.DTSTART);
      const b = when(cur.DTEND);
      const f = /FREQ=(DAILY|WEEKLY|MONTHLY|YEARLY)/i.exec(cur.RRULE ?? '')?.[1].toLowerCase() as
        CalEvent['repeat'] | undefined;
      if (a)
        out.push({
          id: uid(),
          title: unesc(cur.SUMMARY ?? 'Untitled').slice(0, 120),
          date: a.date,
          start: a.time,
          end: a.time && b?.date === a.date ? b.time : '',
          color: '#0d6a6e',
          note: unesc(cur.DESCRIPTION ?? '').slice(0, 2000),
          repeat: f ?? 'none',
          remind: null,
        });
      cur = null;
    } else if (cur) {
      const m = /^([A-Z-]+)[^:]*:(.*)$/i.exec(l);
      if (m) cur[m[1].toUpperCase()] = m[2];
    }
  }
  return out;
}
function when(v?: string): { date: string; time: string } | null {
  const m = /^(\d{4})(\d\d)(\d\d)(?:T(\d\d)(\d\d)(\d\d)?(Z)?)?/.exec(v ?? '');
  if (!m) return null;
  if (!m[4]) return { date: `${m[1]}-${m[2]}-${m[3]}`, time: '' };
  const d = m[7]
    ? new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]))
    : new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]);
  const p = (n: number) => String(n).padStart(2, '0');
  return {
    date: `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`,
    time: `${p(d.getHours())}:${p(d.getMinutes())}`,
  };
}
