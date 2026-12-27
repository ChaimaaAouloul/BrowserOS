import { lang, tr } from '@/i18n';
import raw from './countries.json';

export interface Country {
  id: string;
  code: string;
  name: string;
  capital: string;
  region: string;
  sub: string;
  area: number;
  money: string;
  langs: string;
  at: number[];
  near: string[];
  c3: string;
  un: number;
}
/** Country names come from the browser itself, the rest from the dictionary. */
const names = lang === 'en' ? null : new Intl.DisplayNames(lang, { type: 'region' });
export const COUNTRIES: Country[] = !names
  ? raw
  : raw
      .map((c) => ({
        ...c,
        name: names.of(c.code.toUpperCase()) ?? c.name,
        capital: tr(c.capital),
        sub: tr(c.sub),
        money: tr(c.money),
        langs: c.langs.split(', ').map(tr).join(', '),
      }))
      .sort((a, b) => a.name.localeCompare(b.name, lang));
