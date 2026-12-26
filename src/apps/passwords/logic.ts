export const WORDS =
  'acorn actor album alley amber anchor angle ankle apple apron arch arena arrow atlas attic autumn badge bagel baker balcony bamboo banana banjo barley basil basket beach beaver bench berry bicycle bishop blanket blossom bonus border bottle boulder breeze brick bridge bronze brush bubble bucket buffalo butter button cabin cable cactus camel camera candle canoe canyon carbon carpet carrot castle cedar cellar cement chalk cherry chess chimney cinema circle citrus clever cliff clock cloud clover cobalt coconut coffee comet compass copper coral corner cotton cousin cradle crane crater cricket crystal curtain cushion dagger daisy dancer debate decade desert diary dinner dolphin domino donkey dragon drawer dream drum eagle early earth echo eclipse elbow elder ember emerald engine evening fabric falcon family feather fence ferry festival fiddle field finger flame flannel flavor flute forest fossil fountain fox frame friday frost galaxy garage garden garlic gazelle ginger giraffe glacier glass globe glove goblet golden granite grape gravel guitar hammer harbor harvest hazel hedge helmet heron hidden hockey honey horizon hotel humble hunter icicle igloo indigo insect island ivory jacket jaguar jasmine jelly jewel jigsaw jungle kayak kernel kettle kitchen kitten koala ladder lagoon lantern laptop laurel lemon leopard lettuce library lilac lizard lobster lotus lunar magnet mango maple marble market meadow melody meteor mirror mitten monday monkey morning mosaic mountain muffin museum mustard napkin nectar needle nephew nickel noodle north novel nutmeg oasis ocean octopus olive onion opera orange orbit orchard otter oyster paddle palace panda paper parade parrot pasta peach peanut pebble pelican pencil penguin pepper piano pickle picnic pigeon pilot pirate planet plaza plum pocket poem polar pony poplar potato prairie puzzle pyramid quartz quiet quilt rabbit raccoon radio raisin raven record ribbon river robin rocket rubber saddle saffron sailor salad salmon sandal sapphire saturn scarf school season shadow shelter shoulder silver singer sketch slipper smoke snail socket sofa sparrow spinach spiral spoon spring squirrel stadium station statue stone storm summer sunset swan table talent tango teapot temple tennis thunder ticket tiger timber toast tomato tower tractor train travel treasure trumpet tulip tunnel turtle umbrella uncle valley vanilla velvet village violet violin volcano voyage waffle wagon walnut walrus water whale wheat whisper willow window winter wizard wolf wool yellow yogurt zebra zipper'.split(
    ' ',
  );

/** Unbiased integer in [0, n) from the system's secure generator. */
export function secureInt(n: number): number {
  const max = Math.floor(2 ** 32 / n) * n;
  const b = new Uint32Array(1);
  do crypto.getRandomValues(b);
  while (b[0] >= max);
  return b[0] % n;
}
export interface Options {
  length: number;
  upper: boolean;
  lower: boolean;
  digits: boolean;
  symbols: boolean;
  /** Leave out characters that look alike. */
  clear: boolean;
}
const strip = (s: string) => s.replace(/[Il1O0o|]/g, '');
export function sets(o: Options): string[] {
  return [
    o.lower && 'abcdefghijklmnopqrstuvwxyz',
    o.upper && 'ABCDEFGHIJKLMNOPQRSTUVWXYZ',
    o.digits && '0123456789',
    o.symbols && '!@#$%^&*()-_=+[]{};:,.?/|',
  ]
    .filter((s): s is string => !!s)
    .map((s) => (o.clear ? strip(s) : s));
}
export function password(o: Options): string {
  const s = sets(o);
  if (!s.length) return '';
  const all = s.join('');
  // Draw again until every chosen kind is present: keeps the result uniform among valid passwords.
  for (;;) {
    const p = Array.from({ length: o.length }, () => all[secureInt(all.length)]).join('');
    if (o.length < s.length || s.every((k) => [...p].some((c) => k.includes(c)))) return p;
  }
}
export const passphrase = (count: number, sep: string, caps: boolean, digit: boolean) => {
  const w = Array.from({ length: count }, () => WORDS[secureInt(WORDS.length)]);
  const c = caps ? w.map((x) => x[0].toUpperCase() + x.slice(1)) : w;
  if (digit) c[secureInt(count)] += secureInt(10);
  return c.join(sep);
};
export const bits = (choices: number, count: number) => (choices > 1 ? count * Math.log2(choices) : 0);
export const rate = (b: number): [string, number] =>
  b < 40 ? ['Weak', 1] : b < 60 ? ['Fair', 2] : b < 80 ? ['Strong', 3] : ['Very strong', 4];
