// Builds src/data/elements.json from the PubChem periodic table (public domain, NCBI).
// Run: node scripts/elements.mjs file.csv   (https://pubchem.ncbi.nlm.nih.gov/rest/pug/periodictable/CSV)
import { readFileSync, writeFileSync } from 'node:fs';

const [, ...rows] = readFileSync(process.argv[2], 'utf8').trim().split('\n');
const n = (s) => (s === '' ? null : Number(s));
const out = rows.map((r) => {
  const c = [...r.matchAll(/"([^"]*)"|([^,]+)/g)].map((m) => (m[1] ?? m[2]).trim());
  return {
    n: +c[0],
    s: c[1],
    name: c[2],
    mass: n(c[3]),
    shells: c[5].replace(/\s*\(.*\)/, ''),
    en: n(c[6]),
    state: c[11].replace('Expected to be a ', ''),
    melt: n(c[12]),
    boil: n(c[13]),
    density: n(c[14]),
    group: c[15],
    year: c[16],
  };
});
writeFileSync('src/data/elements.json', `[\n${out.map((e) => JSON.stringify(e)).join(',\n')}\n]\n`);
console.log(out.length);
