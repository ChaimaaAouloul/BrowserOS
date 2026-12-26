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
export const COUNTRIES: Country[] = raw;
