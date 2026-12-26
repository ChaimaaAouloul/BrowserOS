export type Mark = 'hit' | 'near' | 'miss';
/** Exact places first, then misplaced letters, each counted only as often as the answer has it. */
export function check(guess: string, answer: string): Mark[] {
  const left = [...answer];
  const out = [...guess].map((c, i): Mark => (c === answer[i] ? ((left[i] = ''), 'hit') : 'miss'));
  [...guess].forEach((c, i) => {
    const k = out[i] === 'hit' ? -1 : left.indexOf(c);
    if (k >= 0) ((out[i] = 'near'), (left[k] = ''));
  });
  return out;
}
/** The same word for everyone on a given day. */
export const daily = (day: string, n: number) => {
  const d = Math.floor(Date.parse(`${day}T00:00:00Z`) / 864e5);
  return (d * 367) % n;
};
