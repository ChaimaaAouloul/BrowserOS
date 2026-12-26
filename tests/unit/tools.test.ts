import { describe, expect, it } from 'vitest';
import { modules, qrSvg, vcard, wifi } from '@/apps/qr/logic';
import { convert, UNITS } from '@/apps/units/logic';
import { OPS, stats } from '@/apps/text-tools/logic';
import { bits, passphrase, password, secureInt, sets, WORDS } from '@/apps/passwords/logic';
import { contrast, hslToRgb, palette, rgbToCmyk, rgbToHsl, toHex, toRgb } from '@/lib/color';

describe('qr', () => {
  it('escapes Wi-Fi and contact fields', () => {
    expect(wifi('My;Net', 'a:b"c', 'WPA', false)).toBe('WIFI:T:WPA;S:My\\;Net;P:a\\:b\\"c;;');
    expect(wifi('Open', 'x', 'nopass', true)).toBe('WIFI:T:nopass;S:Open;H:true;;');
    const v = vcard({ first: 'Ada', last: 'Love;lace', phone: '', email: 'a@b.c', org: '', url: '' });
    expect(v).toContain('N:Love\\;lace;Ada;;;');
    expect(v).not.toContain('TEL');
  });
  it('builds a square matrix with its three corner marks, and refuses too much text', () => {
    const m = modules('https://example.org/é', 'M');
    expect(m.every((r) => r.length === m.length)).toBe(true);
    for (const [x, y] of [
      [0, 0],
      [m.length - 7, 0],
      [0, m.length - 7],
    ])
      expect(m[y].slice(x, x + 7).every(Boolean)).toBe(true);
    expect(qrSvg(m, 'round', '#000', '#fff')).not.toContain('NaN');
    expect(() => modules('x'.repeat(5000), 'H')).toThrow(/Too much/);
  });
});
describe('units', () => {
  it('converts known values', () => {
    expect(convert('Length', 1, 'mile', 'kilometre')).toBeCloseTo(1.609344, 9);
    expect(convert('Temperature', 100, 'Celsius', 'Fahrenheit')).toBe(212);
    expect(convert('Temperature', 0, 'Kelvin', 'Celsius')).toBe(-273.15);
    expect(convert('Volume', 1, 'gallon (US)', 'cup (US)')).toBeCloseTo(16, 9);
    expect(convert('Speed', 36, 'kilometre per hour', 'metre per second')).toBeCloseTo(10, 9);
  });
  it('round-trips every unit', () => {
    for (const [g, us] of Object.entries(UNITS))
      for (const a of Object.keys(us))
        for (const b of Object.keys(us)) expect(convert(g, convert(g, 7, a, b), b, a)).toBeCloseTo(7, 6);
  });
});
describe('text tools', () => {
  it('changes case and cleans', async () => {
    expect(OPS.Case.camelCase('Été à la mer')).toBe('eteALaMer');
    expect(OPS.Case['Sentence case']('HELLO THERE. HOW ARE YOU?')).toBe('Hello there. How are you?');
    expect(OPS.Lines['Sort A to Z']('b10\nb2\na')).toBe('a\nb2\nb10');
    expect(await OPS.Convert['From Base64'](await OPS.Convert['To Base64']('héllo 👋'))).toBe('héllo 👋');
    expect(await OPS.Convert['SHA-256 fingerprint']('abc')).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    );
    expect(() => OPS.Convert['Format JSON']('{')).toThrow(/Not valid JSON/);
    expect(stats('One two. Three!')).toMatchObject({ Words: 3, Sentences: 2, Lines: 1 });
  });
});
describe('passwords', () => {
  it('respects the options', () => {
    const o = { length: 20, upper: true, lower: true, digits: true, symbols: false, clear: true };
    for (let i = 0; i < 200; i++) {
      const p = password(o);
      expect(p).toMatch(/^[A-Za-z0-9]{20}$/);
      expect(p).toMatch(/[A-Z]/);
      expect(p).toMatch(/\d/);
      expect(p).not.toMatch(/[Il1O0o]/);
    }
    expect(sets({ ...o, upper: false, lower: false, digits: false })).toEqual([]);
    expect(passphrase(5, '-', true, false).split('-')).toHaveLength(5);
  });
  it('uses a list without repeats and an even generator', () => {
    expect(new Set(WORDS).size).toBe(WORDS.length);
    expect(bits(WORDS.length, 6)).toBeGreaterThan(48);
    const n = [0, 0, 0];
    for (let i = 0; i < 9000; i++) n[secureInt(3)]++;
    for (const v of n) expect(Math.abs(v - 3000)).toBeLessThan(350);
  });
});
describe('colour', () => {
  it('converts both ways', () => {
    for (const h of ['#0f6b6f', '#ffffff', '#000000', '#c5382b', '#123456'])
      expect(toHex(hslToRgb(rgbToHsl(toRgb(h))))).toBe(h);
    expect(rgbToCmyk([255, 0, 0])).toEqual([0, 100, 100, 0]);
    expect(contrast('#000', '#fff')).toBeCloseTo(21, 5);
  });
  it('finds the main colours of a picture', () => {
    const px = new Uint8ClampedArray(400);
    for (let i = 0; i < 100; i++) px.set(i < 60 ? [200, 0, 0, 255] : [0, 0, 200, 255], i * 4);
    expect(palette(px, 2)).toEqual(['#c80000', '#0000c8']);
  });
});
