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
