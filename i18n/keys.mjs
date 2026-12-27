// Lists the texts of the interface. Used by the translation check and to write a new dictionary.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { CONTEXT } from './context.mjs';
import { transform } from './transform.mjs';

export function allKeys(dir = 'src') {
  const out = new Map();
  for (const f of readdirSync(dir, { recursive: true }).sort()) {
    const path = join(dir, f).replaceAll('\\', '/');
    if (!/\.tsx?$/.test(path)) continue;
    for (const k of transform(readFileSync(path, 'utf8'), `/${path}`)?.keys ?? [])
      if (!out.has(k)) out.set(k, path);
  }
  for (const [app, words] of Object.entries(CONTEXT))
    for (const w of words) out.set(`${w}\u0004${app}`, `src/apps/${app}/index.tsx`);
  const json = (f) => JSON.parse(readFileSync(join(dir, 'data', f), 'utf8'));
  for (const e of json('elements.json'))
    for (const k of [e.name, e.group, e.state]) if (k) out.set(k, 'elements');
  for (const c of json('countries.json'))
    for (const k of [c.capital, c.region, c.sub, c.money, ...c.langs.split(', ')])
      if (k && !out.has(k)) out.set(k, 'countries');
  return out;
}
