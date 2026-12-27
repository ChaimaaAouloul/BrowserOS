import type { Task } from './data-types';

export type Repeat = NonNullable<Task['repeat']>;
const DAY = 864e5;
const time = (key: string) => Date.parse(`${key}T00:00:00Z`);
const key = (t: number) => new Date(t).toISOString().slice(0, 10);

/** The next day after `due` that is not in the past. `monthDay` keeps the 31st through shorter months. */
export function nextDue(due: string, repeat: Repeat, today: string, monthDay = +due.slice(8)): string {
  const [y, m] = due.split('-').map(Number);
  for (let i = 1; ; i++) {
    let t: number;
    if (repeat === 'month' || repeat === 'year') {
      const month = m - 1 + (repeat === 'year' ? 12 * i : i);
      const last = new Date(Date.UTC(y, month + 1, 0)).getUTCDate();
      t = Date.UTC(y, month, Math.min(monthDay, last));
    } else t = time(due) + i * (repeat === 'week' ? 7 : 1) * DAY;
    const weekend = [0, 6].includes(new Date(t).getUTCDay());
    if (key(t) >= today && key(t) > due && !(repeat === 'workdays' && weekend)) return key(t);
  }
}

/** Ticks or unticks a task. One that repeats leaves the next one behind; unticking takes it back. */
export function tick(tasks: Task[], id: string, done: boolean, today: string, newId: string): Task[] {
  const t = tasks.find((x) => x.id === id);
  if (!t || t.done === done) return tasks;
  if (!done)
    return tasks
      .filter((x) => x.done || x.after !== id)
      .map((x) => (x === t ? { ...x, done, doneAt: undefined } : x));
  const all = tasks.map((x) => (x === t ? { ...x, done, doneAt: Date.now() } : x));
  if (!t.repeat) return all;
  const day = t.monthDay ?? +(t.due ?? today).slice(8);
  const next: Task = {
    ...t,
    id: newId,
    after: id,
    due: nextDue(t.due ?? today, t.repeat, today, day),
    monthDay: day,
    steps: t.steps?.map((s) => ({ ...s, done: false })),
  };
  return [next, ...all];
}

const EVERY: [RegExp, Repeat][] = [
  [/\s(every day|chaque jour|tous les jours|cada d[ií]a|todos los d[ií]as|كل يوم)$/i, 'day'],
  [/\s(every week|chaque semaine|toutes les semaines|cada semana|todas las semanas|كل أسبوع)$/i, 'week'],
  [/\s(every month|chaque mois|tous les mois|cada mes|todos los meses|كل شهر)$/i, 'month'],
  [/\s(every year|chaque année|tous les ans|cada año|todos los años|كل سنة)$/i, 'year'],
];
/** "Water the plants every week" is a title and a rhythm. */
export function readRepeat(title: string): [string, Repeat | undefined] {
  for (const [re, repeat] of EVERY) {
    const m = re.exec(title);
    if (m && m.index > 0) return [title.slice(0, m.index).trim(), repeat];
  }
  return [title, undefined];
}
