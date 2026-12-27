import { uid } from '@/os/util';
import { daysBetween, nthOf, shiftDay, startsOn } from './calendar';
import type { CalEvent } from './data-types';

const DAYS = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
const OURS = '@browseros';
const esc = (s: string) => s.replace(/([\\;,])/g, '\\$1').replace(/\n/g, '\\n');
const unesc = (s: string) => s.replace(/\\([\\;,nN])/g, (_, c: string) => (/n/i.test(c) ? '\n' : c));
const plain = (date: string) => date.replace(/-/g, '');
const stamp = (date: string, time: string) => `${plain(date)}T${time.replace(':', '')}00`;
/** Lines hold 75 bytes at most; longer ones go on after a space. */
function fold(line: string): string {
  let out = '';
  let n = 0;
  for (const c of line) {
    const size = new TextEncoder().encode(c).length;
    if (n + size > 74) {
      out += '\r\n ';
      n = 1;
    }
    out += c;
    n += size;
  }
  return out;
}
function rule(e: CalEvent): string {
  const parts = [`FREQ=${e.repeat.toUpperCase()}`];
  if ((e.every ?? 1) > 1) parts.push(`INTERVAL=${e.every}`);
  if (e.repeat === 'weekly' && e.weekdays) parts.push(`BYDAY=${e.weekdays.map((d) => DAYS[d]).join(',')}`);
  if (e.repeat === 'monthly' && e.nth)
    parts.push(`BYDAY=${e.nth}${DAYS[new Date(`${e.date}T12:00`).getDay()]}`);
  if (e.until) parts.push(`UNTIL=${e.start ? stamp(e.until, '23:59') : plain(e.until)}`);
  return `RRULE:${parts.join(';')}`;
}

export function toIcs(events: CalEvent[]): string {
  const body = events.map((e) => {
    const last = shiftDay(e.date, (e.days ?? 1) - 1);
    return [
      'BEGIN:VEVENT',
      `UID:${e.id}${/@/.test(e.id) ? '' : OURS}`,
      `DTSTAMP:${new Date().toISOString().replace(/[-:]|\.\d+/g, '')}`,
      e.start ? `DTSTART:${stamp(e.date, e.start)}` : `DTSTART;VALUE=DATE:${plain(e.date)}`,
      ...(e.start && e.end ? [`DTEND:${stamp(last, e.end)}`] : []),
      // The end of whole days is the day after.
      ...(e.start ? [] : [`DTEND;VALUE=DATE:${plain(shiftDay(last, 1))}`]),
      `SUMMARY:${esc(e.title)}`,
      ...(e.note ? [`DESCRIPTION:${esc(e.note)}`] : []),
      ...(e.repeat !== 'none' ? [rule(e)] : []),
      ...(e.skip ?? []).map((d) =>
        e.start ? `EXDATE:${stamp(d, e.start)}` : `EXDATE;VALUE=DATE:${plain(d)}`,
      ),
      `COLOR:${e.color}`,
      ...(e.remind !== null
        ? [
            'BEGIN:VALARM',
            'ACTION:DISPLAY',
            `DESCRIPTION:${esc(e.title)}`,
            `TRIGGER:-PT${e.remind}M`,
            'END:VALARM',
          ]
        : []),
      'END:VEVENT',
    ]
      .map(fold)
      .join('\r\n');
  });
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//BrowserOS//Calendar//EN',
    ...body,
    'END:VCALENDAR',
    '',
  ].join('\r\n');
}

/** Name, zone and value of one line. */
type Line = { name: string; zone?: string; value: string };
const at = (l?: Line) => (l ? when(l.value, l.zone) : null);

/** Reads the events of a calendar file. The same event always gets the same id. */
export function fromIcs(text: string): CalEvent[] {
  if (!/BEGIN:VCALENDAR/i.test(text)) throw new Error('This is not a calendar file.');
  const lines = text.replace(/\r?\n[ \t]/g, '').split(/\r?\n/);
  const out: CalEvent[] = [];
  /** Single days of a repeating event that were moved or called off. */
  const moved: { id: string; day: string }[] = [];
  let cur: Line[] | null = null;
  let inner = '';
  let remind: number | null = null;
  for (const l of lines) {
    if (/^BEGIN:VEVENT/i.test(l)) {
      cur = [];
      remind = null;
    } else if (/^END:VEVENT/i.test(l) && cur) {
      const get = (name: string) => cur!.find((x) => x.name === name);
      const a = at(get('DTSTART'));
      const master = get('UID')?.value.trim() ?? '';
      let id = master.endsWith(OURS) ? master.slice(0, -OURS.length) : master || uid();
      const instead = at(get('RECURRENCE-ID'));
      if (instead) {
        moved.push({ id, day: instead.date });
        id += `/${instead.date}`;
      }
      if (a && !/CANCELLED/i.test(get('STATUS')?.value ?? '')) {
        const b = at(get('DTEND')) ?? lasting(a, get('DURATION')?.value);
        let last = b && b.date > a.date ? b.date : a.date;
        // Whole days end on the day after; so does an evening that ends at midnight.
        const midnight = !!a.time && b?.time === '00:00' && last > a.date;
        if (last > a.date && (!a.time || midnight)) last = shiftDay(last, -1);
        const days = daysBetween(a.date, last) + 1;
        const color = get('COLOR')?.value ?? '';
        const e: CalEvent = {
          id,
          title: unesc(get('SUMMARY')?.value || 'Untitled').slice(0, 120),
          date: a.date,
          start: a.time,
          end: !a.time ? '' : midnight ? '23:59' : b && b.time !== a.time ? b.time : days > 1 ? a.time : '',
          color: /^#[\da-f]{6}$/i.test(color) ? color : '#0d6a6e',
          note: unesc(get('DESCRIPTION')?.value ?? '').slice(0, 2000),
          repeat: 'none',
          remind: a.time ? remind : null,
          ...(days > 1 && { days: Math.min(366, days) }),
        };
        // In another time zone the same moment may be on another day of the week.
        const raw = when(get('DTSTART')!.value.slice(0, 8))!.date;
        readRule(e, get('RRULE')?.value, daysBetween(raw, a.date));
        const skip = cur
          .filter((x) => x.name === 'EXDATE')
          .flatMap((x) => x.value.split(',').map((v) => when(v, x.zone)?.date ?? ''))
          .filter(Boolean);
        if (skip.length) e.skip = skip;
        out.push(e);
      }
      cur = null;
    } else if (cur) {
      const m = /^([A-Z-]+)((?:;[^:;="]+=(?:"[^"]*"|[^:;]*))*):(.*)$/i.exec(l);
      if (!m) continue;
      const name = m[1].toUpperCase();
      if (name === 'BEGIN') inner = m[3].toUpperCase();
      else if (name === 'END') inner = '';
      else if (inner === 'VALARM' && name === 'TRIGGER') remind ??= before(m[3]);
      else if (!inner) cur.push({ name, zone: /TZID="?([^";:]+)/i.exec(m[2])?.[1], value: m[3] });
    }
  }
  for (const { id, day } of moved) {
    const e = out.find((x) => x.id === id);
    if (e) e.skip = [...(e.skip ?? []), day];
  }
  return out;
}
/** Minutes before the start: "-PT1H" is 60. */
function before(v: string): number | null {
  const m = /^(-?)P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?)?/.exec(v);
  if (!m) return null;
  const n = +(m[2] ?? 0) * 10080 + +(m[3] ?? 0) * 1440 + +(m[4] ?? 0) * 60 + +(m[5] ?? 0);
  return n && !m[1] ? null : n;
}
function lasting(a: { date: string; time: string }, v?: string) {
  const n = v ? before(`-${v}`) : null;
  if (!n) return null;
  if (!a.time) return { date: shiftDay(a.date, Math.round(n / 1440)), time: '' };
  const t = +a.time.slice(0, 2) * 60 + +a.time.slice(3) + n;
  const p = (x: number) => String(x).padStart(2, '0');
  return {
    date: shiftDay(a.date, Math.floor(t / 1440)),
    time: `${p(Math.floor((t % 1440) / 60))}:${p(t % 60)}`,
  };
}
function readRule(e: CalEvent, value: string | undefined, move: number) {
  const get = (k: string) => new RegExp(`(?:^|;)${k}=([^;]+)`, 'i').exec(value ?? '')?.[1];
  const freq = get('FREQ')?.toLowerCase();
  if (freq !== 'daily' && freq !== 'weekly' && freq !== 'monthly' && freq !== 'yearly') return;
  e.repeat = freq;
  const every = Number(get('INTERVAL'));
  if (every > 1) e.every = every;
  const by = get('BYDAY')?.toUpperCase().split(',') ?? [];
  const days = by
    .map((d) => DAYS.indexOf(d.slice(-2)))
    .filter((d) => d >= 0)
    .map((d) => (d + move + 7) % 7);
  if (days.length && freq === 'weekly') e.weekdays = days;
  else if (days.length && freq === 'daily') {
    e.repeat = 'weekly';
    e.weekdays = days;
  } else if (days.length && freq === 'monthly') {
    const n = parseInt(by[0], 10) || Number(get('BYSETPOS'));
    e.nth = n < 0 || n > 4 ? -1 : n || nthOf(e.date);
  }
  const until = when(get('UNTIL'));
  if (until) e.until = until.date;
  const count = Number(get('COUNT'));
  if (count > 0) {
    let [day, left] = [e.date, count - 1];
    for (let i = 0; left > 0 && i < 40_000; i++) {
      day = shiftDay(day, 1);
      if (startsOn(e, day)) left--;
    }
    e.until = day;
  }
}
function when(v?: string, zone?: string): { date: string; time: string } | null {
  const m = /^(\d{4})(\d\d)(\d\d)(?:T(\d\d)(\d\d)(\d\d)?(Z)?)?/.exec(v ?? '');
  if (!m) return null;
  if (!m[4]) return { date: `${m[1]}-${m[2]}-${m[3]}`, time: '' };
  const utc = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]);
  const d = m[7] ? new Date(utc) : (inZone(utc, zone) ?? new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]));
  const p = (n: number) => String(n).padStart(2, '0');
  return {
    date: `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`,
    time: `${p(d.getHours())}:${p(d.getMinutes())}`,
  };
}
/** Outlook has its own names for time zones. */
const OUTLOOK: Record<string, string> = {
  'GMT Standard Time': 'Europe/London',
  'Greenwich Standard Time': 'Atlantic/Reykjavik',
  'W. Europe Standard Time': 'Europe/Berlin',
  'Romance Standard Time': 'Europe/Paris',
  'Central Europe Standard Time': 'Europe/Budapest',
  'Central European Standard Time': 'Europe/Warsaw',
  'E. Europe Standard Time': 'Europe/Chisinau',
  'FLE Standard Time': 'Europe/Kiev',
  'GTB Standard Time': 'Europe/Bucharest',
  'Turkey Standard Time': 'Europe/Istanbul',
  'Russian Standard Time': 'Europe/Moscow',
  'Morocco Standard Time': 'Africa/Casablanca',
  'W. Central Africa Standard Time': 'Africa/Lagos',
  'Egypt Standard Time': 'Africa/Cairo',
  'South Africa Standard Time': 'Africa/Johannesburg',
  'E. Africa Standard Time': 'Africa/Nairobi',
  'Israel Standard Time': 'Asia/Jerusalem',
  'Arab Standard Time': 'Asia/Riyadh',
  'Arabian Standard Time': 'Asia/Dubai',
  'Pakistan Standard Time': 'Asia/Karachi',
  'India Standard Time': 'Asia/Kolkata',
  'Bangladesh Standard Time': 'Asia/Dhaka',
  'SE Asia Standard Time': 'Asia/Bangkok',
  'China Standard Time': 'Asia/Shanghai',
  'Singapore Standard Time': 'Asia/Singapore',
  'Tokyo Standard Time': 'Asia/Tokyo',
  'Korea Standard Time': 'Asia/Seoul',
  'W. Australia Standard Time': 'Australia/Perth',
  'AUS Eastern Standard Time': 'Australia/Sydney',
  'New Zealand Standard Time': 'Pacific/Auckland',
  'Newfoundland Standard Time': 'America/St_Johns',
  'Atlantic Standard Time': 'America/Halifax',
  'Eastern Standard Time': 'America/New_York',
  'Central Standard Time': 'America/Chicago',
  'Central Standard Time (Mexico)': 'America/Mexico_City',
  'Mountain Standard Time': 'America/Denver',
  'US Mountain Standard Time': 'America/Phoenix',
  'Pacific Standard Time': 'America/Los_Angeles',
  'Alaskan Standard Time': 'America/Anchorage',
  'Hawaiian Standard Time': 'Pacific/Honolulu',
  'SA Pacific Standard Time': 'America/Bogota',
  'E. South America Standard Time': 'America/Sao_Paulo',
  'Argentina Standard Time': 'America/Buenos_Aires',
};
/** A clock time in another zone as a moment, or null when the browser does not know the zone. */
function inZone(clock: number, zone?: string): Date | null {
  if (!zone) return null;
  try {
    const f = new Intl.DateTimeFormat('en-US', {
      timeZone: OUTLOOK[zone] ?? zone,
      hourCycle: 'h23',
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      minute: 'numeric',
    });
    const shown = (t: number) => {
      const g = Object.fromEntries(f.formatToParts(t).map((x) => [x.type, +x.value]));
      return Date.UTC(g.year, g.month - 1, g.day, g.hour, g.minute);
    };
    // Twice, because the first guess may sit on the other side of a clock change.
    let t = clock;
    for (let i = 0; i < 2; i++) t += clock - shown(t);
    return new Date(t);
  } catch {
    return null;
  }
}
