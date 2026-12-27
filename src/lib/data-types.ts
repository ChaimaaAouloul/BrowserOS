/** Shapes shared by several apps and widgets. */
export interface CalEvent {
  id: string;
  title: string;
  date: string;
  /** "HH:MM", or "" for all day. */
  start: string;
  end: string;
  color: string;
  note: string;
  repeat: 'none' | 'daily' | 'weekly' | 'monthly' | 'yearly';
  /** Every second week, every third month. 1 when missing. */
  every?: number;
  /** For one that repeats each week: the days it falls on, 0 = Sunday. */
  weekdays?: number[];
  /** For one that repeats each month: the first to fourth of its weekday, or -1 for the last. */
  nth?: number;
  /** The last day it may start on. */
  until?: string;
  /** The days it does not start on after all. */
  skip?: string[];
  /** How many days it lasts, 1 when missing. */
  days?: number;
  /** Minutes before the start; null = no reminder. */
  remind: number | null;
}
export interface Task {
  id: string;
  title: string;
  done: boolean;
  priority: 0 | 1 | 2 | 3;
  list: string;
  due: string | null;
  note: string;
  created: number;
  doneAt?: number;
  repeat?: 'day' | 'workdays' | 'week' | 'month' | 'year';
  /** The day of the month it is meant for, when a shorter month moved it. */
  monthDay?: number;
  /** The finished task that this one comes after. */
  after?: string;
  steps?: { text: string; done: boolean }[];
}
export interface Capsule {
  id: string;
  title: string;
  text: string;
  /** Files kept with the letter, by id. */
  files: string[];
  sealed: string;
  opens: string;
  told?: boolean;
  read?: boolean;
}
