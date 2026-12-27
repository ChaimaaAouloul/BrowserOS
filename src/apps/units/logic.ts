// i18n: list
/** Factors to the base unit of each group (first one listed as 1). Exact where the definition is exact. */
export const UNITS: Record<string, Record<string, number>> = {
  Length: {
    millimetre: 0.001,
    centimetre: 0.01,
    metre: 1,
    kilometre: 1000,
    inch: 0.0254,
    foot: 0.3048,
    yard: 0.9144,
    mile: 1609.344,
    'nautical mile': 1852,
    'light-year': 9.4607304725808e15,
  },
  Weight: {
    milligram: 1e-6,
    gram: 0.001,
    kilogram: 1,
    tonne: 1000,
    ounce: 0.028349523125,
    pound: 0.45359237,
    stone: 6.35029318,
  },
  Temperature: { Celsius: 1, Fahrenheit: 1, Kelvin: 1 },
  Volume: {
    millilitre: 0.001,
    centilitre: 0.01,
    litre: 1,
    'cubic metre': 1000,
    'teaspoon (US)': 0.00492892159375,
    'tablespoon (US)': 0.01478676478125,
    'fluid ounce (US)': 0.0295735295625,
    'cup (US)': 0.2365882365,
    'pint (US)': 0.473176473,
    'gallon (US)': 3.785411784,
    'fluid ounce (UK)': 0.0284130625,
    'pint (UK)': 0.56826125,
    'gallon (UK)': 4.54609,
  },
  Area: {
    'square centimetre': 0.0001,
    'square metre': 1,
    hectare: 10000,
    'square kilometre': 1e6,
    'square foot': 0.09290304,
    acre: 4046.8564224,
    'square mile': 2589988.110336,
  },
  Speed: {
    'metre per second': 1,
    'kilometre per hour': 1 / 3.6,
    'mile per hour': 0.44704,
    knot: 1852 / 3600,
    'foot per second': 0.3048,
  },
  Time: {
    millisecond: 0.001,
    second: 1,
    minute: 60,
    hour: 3600,
    day: 86400,
    week: 604800,
    'year (365.25 days)': 31557600,
  },
  Data: {
    bit: 0.125,
    byte: 1,
    kilobyte: 1e3,
    megabyte: 1e6,
    gigabyte: 1e9,
    terabyte: 1e12,
    kibibyte: 1024,
    mebibyte: 1024 ** 2,
    gibibyte: 1024 ** 3,
    tebibyte: 1024 ** 4,
  },
  Energy: {
    joule: 1,
    kilojoule: 1000,
    calorie: 4.184,
    kilocalorie: 4184,
    'watt-hour': 3600,
    'kilowatt-hour': 3.6e6,
  },
  Pressure: {
    pascal: 1,
    hectopascal: 100,
    bar: 1e5,
    atmosphere: 101325,
    psi: 6894.757293168,
    'millimetre of mercury': 133.322387415,
  },
  Angle: { degree: 1, radian: 180 / Math.PI, turn: 360, 'minute of arc': 1 / 60 },
};
export function convert(group: string, v: number, from: string, to: string): number {
  if (group === 'Temperature') {
    const c = from === 'Celsius' ? v : from === 'Kelvin' ? v - 273.15 : ((v - 32) * 5) / 9;
    return to === 'Celsius' ? c : to === 'Kelvin' ? c + 273.15 : (c * 9) / 5 + 32;
  }
  return (v * UNITS[group][from]) / UNITS[group][to];
}
export function pretty(n: number): string {
  if (!Number.isFinite(n)) return '';
  if (n !== 0 && (Math.abs(n) >= 1e15 || Math.abs(n) < 1e-6)) return n.toExponential(5);
  return parseFloat(n.toPrecision(10)).toLocaleString(undefined, { maximumFractionDigits: 10 });
}
