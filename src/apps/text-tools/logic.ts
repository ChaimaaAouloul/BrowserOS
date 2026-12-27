// i18n: list
import { shuffle } from '@/os/util';

const words = (s: string) => s.match(/[\p{L}\p{N}]+/gu) ?? [];
const lines = (f: (l: string[]) => string[]) => (s: string) => f(s.split('\n')).join('\n');
const cap = (w: string) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase();
const plain = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '');
const LOREM =
  'Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod tempor incididunt ut labore et dolore magna aliqua. Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat. Duis aute irure dolor in reprehenderit in voluptate velit esse cillum dolore eu fugiat nulla pariatur. Excepteur sint occaecat cupidatat non proident, sunt in culpa qui officia deserunt mollit anim id est laborum.';
const b64 = {
  to: (s: string) => btoa(Array.from(new TextEncoder().encode(s), (b) => String.fromCharCode(b)).join('')),
  from: (s: string) => {
    try {
      return new TextDecoder('utf-8', { fatal: true }).decode(
        Uint8Array.from(atob(s.trim()), (c) => c.charCodeAt(0)),
      );
    } catch {
      throw new Error('This is not valid Base64 text.');
    }
  },
};
const json = (space?: number) => (s: string) => {
  try {
    return JSON.stringify(JSON.parse(s), null, space);
  } catch (e) {
    throw new Error(`Not valid JSON: ${(e as Error).message}`, { cause: e });
  }
};
export type Op = (s: string) => string | Promise<string>;
export const OPS: Record<string, Record<string, Op>> = {
  Case: {
    UPPERCASE: (s) => s.toUpperCase(),
    lowercase: (s) => s.toLowerCase(),
    'Title Case': (s) => s.replace(/[\p{L}\p{N}’']+/gu, cap),
    'Sentence case': (s) =>
      s.toLowerCase().replace(/(^|[.!?]\s+|\n)(\p{L})/gu, (_, a: string, b: string) => a + b.toUpperCase()),
    camelCase: (s) =>
      words(plain(s))
        .map((w, i) => (i ? cap(w) : w.toLowerCase()))
        .join(''),
    snake_case: (s) => words(plain(s)).join('_').toLowerCase(),
    'kebab-case': (s) => words(plain(s)).join('-').toLowerCase(),
  },
  Lines: {
    'Sort A to Z': lines((l) => [...l].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))),
    'Sort Z to A': lines((l) => [...l].sort((a, b) => b.localeCompare(a, undefined, { numeric: true }))),
    'Remove duplicates': lines((l) => [...new Set(l)]),
    'Remove empty lines': lines((l) => l.filter((x) => x.trim())),
    'Reverse order': lines((l) => [...l].reverse()),
    Shuffle: lines((l) => shuffle(l)),
    'Add numbers': lines((l) => l.map((x, i) => `${i + 1}. ${x}`)),
    'Join into one line': (s) =>
      s
        .split(/\s*\n\s*/)
        .filter(Boolean)
        .join(' '),
  },
  Clean: {
    'Trim spaces': (s) =>
      s
        .split('\n')
        .map((l) => l.trim().replace(/[ \t]+/g, ' '))
        .join('\n'),
    'Remove accents': plain,
    'Straight quotes': (s) => s.replace(/[“”„«»]/g, '"').replace(/[‘’‚]/g, "'"),
    'Remove HTML tags': (s) => s.replace(/<[^>]*>/g, ''),
    'Keep e-mails only': (s) => [...new Set(s.match(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g) ?? [])].join('\n'),
    'Keep links only': (s) => [...new Set(s.match(/https?:\/\/[^\s<>"')\]]+/g) ?? [])].join('\n'),
  },
  Convert: {
    'Format JSON': json(2),
    'Shrink JSON': json(),
    'To Base64': b64.to,
    'From Base64': b64.from,
    'Encode for URL': encodeURIComponent,
    'Decode URL': (s) => {
      try {
        return decodeURIComponent(s.replace(/\+/g, ' '));
      } catch {
        throw new Error('This text is not a valid encoded URL.');
      }
    },
    'SHA-256 fingerprint': async (s) =>
      Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))), (b) =>
        b.toString(16).padStart(2, '0'),
      ).join(''),
    'Reverse text': (s) => [...s].reverse().join(''),
    'Add sample text': (s) => (s ? `${s}\n\n${LOREM}` : LOREM),
  },
};
export function stats(s: string) {
  const w = s.trim() ? s.trim().split(/\s+/).length : 0;
  return {
    Characters: [...s].length,
    'Without spaces': [...s.replace(/\s/g, '')].length,
    Words: w,
    Sentences: (s.match(/[^.!?\s][^.!?]*(?:[.!?]+|$)/g) ?? []).length,
    Lines: s ? s.split('\n').length : 0,
    'Reading time': w ? `${Math.max(1, Math.round(w / 220))} min` : '0 min',
  };
}
