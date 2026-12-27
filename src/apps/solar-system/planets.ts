// i18n: all
/** Mean orbital elements at J2000 and their change per century (Standish, JPL, valid 1800 to 2050). */
export interface Planet {
  id: string;
  name: string;
  color: string;
  /** a (AU), e, inclination, mean longitude, longitude of perihelion, ascending node (degrees). */
  el: [number, number, number, number, number, number];
  rate: [number, number, number, number, number, number];
  radius: number;
  day: string;
  year: string;
  moons: number;
  temp: string;
  gravity: number;
  text: string;
}
export const PLANETS: Planet[] = [
  {
    id: 'mercury',
    name: 'Mercury',
    color: '#a89a8c',
    el: [0.38709927, 0.20563593, 7.00497902, 252.2503235, 77.45779628, 48.33076593],
    rate: [0.00000037, 0.00001906, -0.00594749, 149472.67411175, 0.16047689, -0.12534081],
    radius: 2440,
    day: '176 Earth days',
    year: '88 days',
    moons: 0,
    temp: '-180 to 430 °C',
    gravity: 3.7,
    text: 'The smallest planet and the fastest. One day, from sunrise to sunrise, lasts two of its years.',
  },
  {
    id: 'venus',
    name: 'Venus',
    color: '#e6c07b',
    el: [0.72333566, 0.00677672, 3.39467605, 181.9790995, 131.60246718, 76.67984255],
    rate: [0.0000039, -0.00004107, -0.0007889, 58517.81538729, 0.00268329, -0.27769418],
    radius: 6052,
    day: '117 Earth days',
    year: '225 days',
    moons: 0,
    temp: 'about 465 °C',
    gravity: 8.9,
    text: 'The hottest planet, wrapped in thick clouds of sulfuric acid. It spins backwards, so the Sun rises in the west.',
  },
  {
    id: 'earth',
    name: 'Earth',
    color: '#4a8fc4',
    el: [1.00000261, 0.01671123, -0.00001531, 100.46457166, 102.93768193, 0],
    rate: [0.00000562, -0.00004392, -0.01294668, 35999.37244981, 0.32327364, 0],
    radius: 6371,
    day: '24 hours',
    year: '365.25 days',
    moons: 1,
    temp: '15 °C on average',
    gravity: 9.8,
    text: 'The only place where we know life exists. Water covers about 71 percent of its surface.',
  },
  {
    id: 'mars',
    name: 'Mars',
    color: '#cf6140',
    el: [1.52371034, 0.0933941, 1.84969142, -4.55343205, -23.94362959, 49.55953891],
    rate: [0.00001847, 0.00007882, -0.00813131, 19140.30268499, 0.44441088, -0.29257343],
    radius: 3390,
    day: '24 h 40 min',
    year: '687 days',
    moons: 2,
    temp: 'about -63 °C',
    gravity: 3.7,
    text: 'Home of Olympus Mons, the tallest volcano known, about two and a half times as high as Everest.',
  },
  {
    id: 'jupiter',
    name: 'Jupiter',
    color: '#d5a679',
    el: [5.202887, 0.04838624, 1.30439695, 34.39644051, 14.72847983, 100.47390909],
    rate: [-0.00011607, -0.00013253, -0.00183714, 3034.74612775, 0.21252668, 0.20469106],
    radius: 69911,
    day: '9 h 56 min',
    year: '11.9 years',
    moons: 95,
    temp: 'about -110 °C',
    gravity: 24.8,
    text: 'Heavier than all the other planets together, twice over. Its Great Red Spot is a storm wider than Earth.',
  },
  {
    id: 'saturn',
    name: 'Saturn',
    color: '#e2c98f',
    el: [9.53667594, 0.05386179, 2.48599187, 49.95424423, 92.59887831, 113.66242448],
    rate: [-0.0012506, -0.00050991, 0.00193609, 1222.49362201, -0.41897216, -0.28867794],
    radius: 58232,
    day: '10 h 42 min',
    year: '29.4 years',
    moons: 274,
    temp: 'about -140 °C',
    gravity: 10.4,
    text: 'Its rings are mostly water ice and usually only some tens of metres thick. Saturn is less dense than water.',
  },
  {
    id: 'uranus',
    name: 'Uranus',
    color: '#9fd3d6',
    el: [19.18916464, 0.04725744, 0.77263783, 313.23810451, 170.9542763, 74.01692503],
    rate: [-0.00196176, -0.00004397, -0.00242939, 428.48202785, 0.40805281, 0.04240589],
    radius: 25362,
    day: '17 h 14 min',
    year: '84 years',
    moons: 28,
    temp: 'about -195 °C',
    gravity: 8.9,
    text: 'It rolls around the Sun on its side. Each pole gets some 42 years of light, then 42 years of darkness.',
  },
  {
    id: 'neptune',
    name: 'Neptune',
    color: '#4766c4',
    el: [30.06992276, 0.00859048, 1.77004347, -55.12002969, 44.96476227, 131.78422574],
    rate: [0.00026291, 0.00005105, 0.00035372, 218.45945325, -0.32241464, -0.00508664],
    radius: 24622,
    day: '16 h 6 min',
    year: '165 years',
    moons: 16,
    temp: 'about -200 °C',
    gravity: 11.2,
    text: 'Found in 1846 by calculation before anyone saw it. Its winds are the fastest in the solar system.',
  },
];
const rad = Math.PI / 180;
/** Heliocentric ecliptic position in AU at a date (milliseconds since 1970). `turn` overrides the anomaly to trace the orbit. */
export function position(p: Planet, ms: number, turn?: number): [number, number, number] {
  const T = (ms / 864e5 + 2440587.5 - 2451545) / 36525;
  const [a, e, I, L, w, O] = p.el.map((v, i) => v + p.rate[i] * T);
  let M = ((((L - w) % 360) + 540) % 360) - 180;
  if (turn !== undefined) M = turn * 360;
  let E = M * rad + e * Math.sin(M * rad);
  for (let i = 0; i < 8; i++) E -= (E - e * Math.sin(E) - M * rad) / (1 - e * Math.cos(E));
  const x = a * (Math.cos(E) - e);
  const y = a * Math.sqrt(1 - e * e) * Math.sin(E);
  const [cw, sw] = [Math.cos((w - O) * rad), Math.sin((w - O) * rad)];
  const [cO, sO] = [Math.cos(O * rad), Math.sin(O * rad)];
  const [cI, sI] = [Math.cos(I * rad), Math.sin(I * rad)];
  return [
    (cw * cO - sw * sO * cI) * x + (-sw * cO - cw * sO * cI) * y,
    (cw * sO + sw * cO * cI) * x + (-sw * sO + cw * cO * cI) * y,
    sw * sI * x + cw * sI * y,
  ];
}
