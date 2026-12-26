// Builds src/data/countries.json, a small extract of the world-countries package (ODbL 1.0).
import { mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const all = createRequire(import.meta.url)('world-countries');
const out = all
  .filter((c) => c.ccn3 || c.cca3 === 'UNK')
  .map((c) => ({
    id: c.ccn3 || 'Kosovo',
    code: c.cca2,
    name: c.name.common,
    capital: c.capital.join(', '),
    region: c.region,
    sub: c.subregion,
    area: Math.max(0, c.area),
    money: Object.values(c.currencies)
      .map((m) => m.name)
      .join(', '),
    langs: Object.values(c.languages).join(', '),
    at: c.latlng,
    near: c.borders,
    c3: c.cca3,
    un: c.unMember ? 1 : 0,
  }))
  .sort((a, b) => a.name.localeCompare(b.name));
mkdirSync('src/data', { recursive: true });
writeFileSync('src/data/countries.json', `[\n${out.map((c) => JSON.stringify(c)).join(',\n')}\n]\n`);
console.log(out.length, 'countries');
