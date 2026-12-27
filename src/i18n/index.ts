import { createElement, Fragment, type ReactNode } from 'react';

/** Interface languages. English is the source; the others are dictionaries in this folder. */
export const LANGUAGES = { en: 'English', es: 'Español', fr: 'Français' } as const;
export type Language = keyof typeof LANGUAGES | 'ar'; // Arabic is being written, so it is not offered yet.

function chosen(): Language {
  try {
    const s = JSON.parse(localStorage.getItem('browseros.settings') ?? '{}') as { lang?: string };
    if (s.lang && s.lang in LANGUAGES) return s.lang as Language;
  } catch {
    /* Unreadable settings: fall back to the language of the browser. */
  }
  const first = typeof navigator === 'undefined' ? 'en' : (navigator.language ?? 'en').slice(0, 2);
  return first in LANGUAGES ? (first as Language) : 'en';
}
export const lang = chosen();
// Loaded before any other module runs, so texts in constants are translated too.
const SECOND = '\u0004'; // Between a word and the app where it has another meaning, see i18n/context.mjs.
const FILES: Record<Exclude<Language, 'en'>, () => Promise<{ default: unknown }>> = {
  ar: () => import('./ar.json'),
  es: () => import('./es.json'),
  fr: () => import('./fr.json'),
};
const dict = lang === 'en' ? {} : ((await FILES[lang]()).default as Record<string, string>);
/** Arabic runs from right to left. Boards, maps, music and drawings keep dir="ltr": their left is a real left. */
export const dir = lang === 'ar' ? 'rtl' : 'ltr';
/** 1 when the next thing is on the right, -1 when it is on the left. */
export const ahead = lang === 'ar' ? -1 : 1;
if (typeof document !== 'undefined') Object.assign(document.documentElement, { lang, dir });

/** For a text held in a variable. Use it for the app's own words only, never for what people wrote. */
export const tr = (text: string): string =>
  Object.hasOwn(dict, text) ? dict[text] : text.includes(SECOND) ? text.split(SECOND)[0] : text;
/** Locale for dates and numbers; undefined leaves it to the browser. */
export const __loc = (): string | undefined =>
  lang === 'en' ? undefined : lang === 'ar' ? 'ar-u-nu-latn' : lang;

// Those below are written by the build, see i18n/transform.mjs.
export function __t(key: string, ...v: unknown[]): string {
  const s = tr(key);
  return v.length ? s.replace(/\{(\d+)\}/g, (_, i: string) => String(v[+i] ?? '')) : s;
}
export function __x(key: string, v: ReactNode[]): ReactNode {
  const parts = tr(key).split(/\{(\d+)\}/);
  return createElement(Fragment, null, ...parts.map((p, i) => (i % 2 ? v[+p] : p)));
}
export const __d = <T>(v: T, app?: string): T => {
  if (typeof v !== 'string') return v;
  const own = v + SECOND + app;
  return tr(app && Object.hasOwn(dict, own) ? own : v) as T;
};
