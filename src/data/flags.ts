/** Address of every flag. Loaded on demand: import('@/data/flags'). */
const files = import.meta.glob<string>('/node_modules/country-flag-icons/3x2/??.svg', {
  eager: true,
  query: '?url',
  import: 'default',
});
export const FLAGS: Record<string, string> = Object.fromEntries(
  Object.entries(files).map(([p, u]) => [p.slice(-6, -4), u]),
);
