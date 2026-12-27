// i18n: list
import { tr } from '@/i18n';
import { uid } from '@/os/sdk';
import { latinDigits } from '@/os/util';

export interface Recipe {
  id: string;
  name: string;
  minutes: number;
  serves: number;
  tags: string[];
  /** One ingredient per line, amount first: "200 g flour". */
  ingredients: string[];
  steps: string[];
  fav?: boolean;
}
const FRACTIONS: Record<string, number> = { '½': 0.5, '¼': 0.25, '¾': 0.75, '⅓': 1 / 3, '⅔': 2 / 3 };
const pretty = (n: number) => {
  const whole = Math.floor(n + 1e-6);
  const rest = n - whole;
  const f = Object.entries(FRACTIONS).find(([, v]) => Math.abs(v - rest) < 0.04)?.[0];
  if (n < 10 && f) return `${whole || ''}${f}`;
  return String(n >= 10 ? Math.round(n) : Number(n.toFixed(n < 0.1 ? 2 : 1)));
};
const NUMBER = String.raw`(?:\d+\s+\d+\s*\/\s*\d+|\d+\s*\/\s*\d+|\d+(?:[.,]\d+)?\s*[½¼¾⅓⅔]?|[½¼¾⅓⅔])`;
const LEAD = new RegExp(`^(${NUMBER})\\s*(.*)$`);
const RANGE = new RegExp(`^(${NUMBER})\\s*(-|–|to|à|a|إلى|أو|or|ou|o)\\s*(${NUMBER})\\s*(.*)$`);
/** "1 1/2", "1½", "0,5" and "1/2" as numbers. */
const amount = (t: string) =>
  t
    .replace(/[½¼¾⅓⅔]/g, (f) => ` ${FRACTIONS[f]}`)
    .replace(/\s*\/\s*/g, '/')
    .trim()
    .split(/\s+/)
    .reduce((sum, x) => {
      const [a, b] = x.split('/').map((y) => Number(y.replace(',', '.')));
      return sum + (b ? a / b : a);
    }, 0);
/** Leading amount of an ingredient line and the text after it. */
export function parseAmount(line: string): [number | null, string] {
  const t = latinDigits(line.trim());
  // "2-3 eggs" is not one amount, and cannot be added to another.
  if (RANGE.test(t)) return [null, line.trim()];
  const m = LEAD.exec(t);
  return m ? [amount(m[1]), m[2]] : [null, line.trim()];
}
/** "2 eggs" for twice the people becomes "4 eggs", and "2-3 eggs" becomes "4-6 eggs". */
export function scale(line: string, k: number): string {
  const m = RANGE.exec(latinDigits(line.trim()));
  if (m) {
    const gap = /[-–]/.test(m[2]) ? '' : ' ';
    return `${pretty(amount(m[1]) * k)}${gap}${m[2]}${gap}${pretty(amount(m[3]) * k)} ${m[4]}`.trim();
  }
  const [n, rest] = parseAmount(line);
  return n === null ? rest : `${pretty(n * k)} ${rest}`;
}

const r = (
  name: string,
  minutes: number,
  serves: number,
  tags: string,
  ingredients: string,
  steps: string,
): Omit<Recipe, 'id'> => ({
  name: tr(name),
  minutes,
  serves,
  tags: tr(tags).split(','),
  ingredients: tr(ingredients)
    .split(';')
    .map((s) => s.trim()),
  steps: tr(steps)
    .split('\n')
    .map((s) => s.trim()),
});
const STARTERS = [
  r(
    'Shakshuka',
    30,
    2,
    'Breakfast,Vegetarian',
    '4 eggs; 1 onion; 1 red pepper; 2 cloves of garlic; 400 g chopped tomatoes; 1 tsp cumin; 1 tsp paprika; 2 tbsp olive oil; Salt; Fresh parsley',
    `Slice the onion and the pepper. Fry them in the oil over medium heat for 10 minutes, until soft.
    Add the chopped garlic, the cumin and the paprika. Stir for one minute.
    Pour in the tomatoes, add salt and let it simmer for 10 minutes, until thick.
    Make four small wells and break an egg into each. Cover and cook for 5 to 7 minutes.
    Scatter parsley on top and eat from the pan with bread.`,
  ),
  r(
    'Red lentil soup',
    35,
    4,
    'Dinner,Vegan',
    '250 g red lentils; 1 onion; 2 carrots; 2 cloves of garlic; 1 tbsp tomato paste; 1 tsp cumin; 1.2 l vegetable stock; 2 tbsp olive oil; 1 lemon; Salt',
    `Chop the onion and the carrots. Soften them in the oil for 8 minutes.
    Stir in the garlic, the cumin and the tomato paste for one minute.
    Rinse the lentils, add them with the stock and simmer for 20 minutes.
    Blend as smooth as you like. Season with salt and lemon juice.`,
  ),
  r(
    'Pancakes',
    25,
    4,
    'Breakfast,Vegetarian',
    '200 g flour; 2 tsp baking powder; 1 tbsp sugar; 1 pinch of salt; 250 ml milk; 1 egg; 30 g butter',
    `Mix the flour, baking powder, sugar and salt.
    Melt the butter. Whisk it with the milk and the egg, then stir into the flour until just combined.
    Let the batter rest for 5 minutes.
    Fry small ladles in a lightly oiled pan over medium heat. Turn them when bubbles open on top.`,
  ),
  r(
    'Hummus',
    10,
    4,
    'Snack,Vegan',
    '400 g cooked chickpeas; 80 g tahini; 1 lemon; 1 clove of garlic; 60 ml cold water; ½ tsp cumin; 2 tbsp olive oil; Salt',
    `Blend the tahini with the lemon juice until pale.
    Add the garlic, cumin, chickpeas and a good pinch of salt. Blend for two minutes.
    Pour in cold water little by little until it is creamy.
    Spread on a plate and finish with olive oil.`,
  ),
  r(
    'Pasta with tomato and basil',
    25,
    2,
    'Dinner,Vegetarian',
    '200 g spaghetti; 400 g canned tomatoes; 2 cloves of garlic; 3 tbsp olive oil; 1 handful of basil; 40 g parmesan; Salt',
    `Warm the oil with the sliced garlic over low heat until it smells sweet.
    Add the tomatoes and a pinch of salt. Simmer for 15 minutes.
    Boil the spaghetti in salted water one minute less than the packet says.
    Toss the pasta in the sauce with a splash of its water. Add basil and cheese.`,
  ),
  r(
    'Banana bread',
    70,
    8,
    'Baking,Vegetarian',
    '3 very ripe bananas; 200 g flour; 100 g sugar; 80 g butter; 2 eggs; 2 tsp baking powder; 1 pinch of salt; 60 g walnuts',
    `Heat the oven to 180 °C and line a loaf tin.
    Mash the bananas. Stir in the melted butter, the sugar and the eggs.
    Fold in the flour, baking powder, salt and chopped walnuts.
    Bake for 50 to 55 minutes, until a skewer comes out clean. Let it cool in the tin.`,
  ),
  r(
    'Chickpea tagine',
    45,
    4,
    'Dinner,Vegan',
    '2 tins of chickpeas; 1 onion; 3 carrots; 1 courgette; 400 g chopped tomatoes; 1 tsp ginger; 1 tsp turmeric; 1 tsp cinnamon; 80 g dried apricots; 2 tbsp olive oil; Fresh coriander; Salt',
    `Soften the sliced onion in the oil with the ginger, turmeric and cinnamon.
    Add the carrots in chunks, the tomatoes and a glass of water. Cover and simmer for 15 minutes.
    Add the courgette, the drained chickpeas and the apricots. Cook for 15 more minutes.
    Season, scatter coriander on top and serve with couscous.`,
  ),
  r(
    'Moroccan mint tea',
    10,
    4,
    'Drinks,Vegan',
    '1 tbsp gunpowder green tea; 1 large bunch of fresh mint; 40 g sugar; 1 l water',
    `Rinse the tea leaves in the pot with a little boiling water, and pour that water away.
    Add the mint and the sugar. Fill the pot with boiling water and leave for 5 minutes.
    Pour a glass and tip it back into the pot, twice, to mix.
    Serve from high up, so it foams.`,
  ),
];
export const starters = (): Recipe[] => STARTERS.map((x) => ({ ...x, id: uid() }));

/** The time a step names, in minutes: 10 for "Simmer for 10 to 12 minutes", or 0. */
export function stepMinutes(text: string): number {
  const m =
    /(\d+)(?:\s*(?:-|–|to|à|a|أو|إلى)\s*\d+)?\s*(?:(h|hours?|heures?|horas?|ساعات|ساعة)|min|mins|minutes?|minutos?|دقيقة|دقائق)(?![\p{L}\d])/iu.exec(
      text,
    );
  const n = m ? +m[1] * (m[2] ? 60 : 1) : 0;
  return n <= 1440 ? n : 0;
}
