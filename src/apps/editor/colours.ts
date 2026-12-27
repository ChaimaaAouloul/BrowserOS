/** Colours for code: comments, texts, numbers, words of the language and names of tags. */
export type Lang = 'c' | 'script' | 'hash' | 'markup' | 'css' | 'json' | 'md' | 'sql';
const BY_EXT: Record<string, Lang> = {
  js: 'script',
  mjs: 'script',
  jsx: 'script',
  ts: 'script',
  tsx: 'script',
  c: 'c',
  h: 'c',
  cpp: 'c',
  cs: 'c',
  java: 'c',
  kt: 'c',
  go: 'c',
  rs: 'c',
  php: 'c',
  swift: 'c',
  py: 'hash',
  rb: 'hash',
  sh: 'hash',
  yml: 'hash',
  yaml: 'hash',
  toml: 'hash',
  ini: 'hash',
  html: 'markup',
  htm: 'markup',
  xml: 'markup',
  svg: 'markup',
  css: 'css',
  json: 'json',
  md: 'md',
  markdown: 'md',
  sql: 'sql',
};
export const langOf = (name = ''): Lang | null =>
  BY_EXT[/\.(\w+)$/.exec(name)?.[1].toLowerCase() ?? ''] ?? null;

const words = (s: string) => `\\b(?:${s.split(' ').join('|')})\\b`;
const SCRIPT =
  'abstract as async await break case catch class const continue debugger default delete do else enum export extends false finally for from function get if implements import in instanceof interface let new null of private protected public readonly return set static super switch this throw true try type typeof undefined var void while yield';
const C =
  'auto bool break case catch char class const continue default defer delete do double else enum extends extern false final float fn for foreach fun func function go if impl implements import in include int interface let long match mut namespace new nil null nullptr override package private protected pub public return self short signed static string struct super switch template this throw throws trait true try type typedef union unsigned use using val var virtual void while';
const HASH =
  'and as assert async await begin break case class continue def del do done elif else elsif end esac except false False fi finally for from function global if import in is lambda local module nil None nonlocal not null or pass raise require rescue return self then true True try unless until while with yield';
const SQL =
  'add all alter and as asc between by case constraint create cross default delete desc distinct drop else end exists foreign from full group having if in index inner insert into is join key left like limit not null offset on or order outer primary references right select set table then union unique update values view when where with';
const STR = `"(?:\\\\.|[^"\\\\\\n])*"?|'(?:\\\\.|[^'\\\\\\n])*'?`;
const NUM = '\\b(?:0[xX][\\da-fA-F]+|\\d[\\d_]*(?:\\.\\d+)?(?:[eE][+-]?\\d+)?)\\w*';
const BLOCK = '/\\*[\\s\\S]*?(?:\\*/|$)';

/** Each rule: comments, texts, numbers, key words, names. A missing one is empty. */
const rule = (com: string, str: string, num = '', key = '', name = '', flags = 'g') =>
  new RegExp([com, str, num, key, name].map((x) => `(${x || '(?!)'})`).join('|'), flags);
const RULES: Record<Lang, RegExp> = {
  script: rule(
    `//.*|${BLOCK}`,
    `${STR}|\`(?:\\\\[\\s\\S]|[^\`\\\\])*\`?`,
    NUM,
    words(SCRIPT),
    '[A-Za-z_$][\\w$]*(?=\\()',
  ),
  c: rule(`//.*|${BLOCK}`, STR, NUM, `${words(C)}|^\\s*#\\w+`, '[A-Za-z_]\\w*(?=\\()', 'gm'),
  hash: rule(
    '(?<![\\w$&])#.*',
    `"""[\\s\\S]*?(?:"""|$)|${STR}`,
    NUM,
    words(HASH),
    '^\\s*[\\w.-]+(?=\\s*:)|[A-Za-z_]\\w*(?=\\()',
    'gm',
  ),
  markup: rule(
    '<!--[\\s\\S]*?(?:-->|$)',
    '(?<==\\s*)(?:"[^"]*"?|\'[^\']*\'?)',
    '&#?\\w+;',
    '</?[\\w:-]+|/?>|<!\\w+',
    '[\\w:-]+(?=\\s*=\\s*["\'])',
  ),
  css: rule(
    BLOCK,
    STR,
    '#[\\da-fA-F]{3,8}\\b|-?\\b\\d+(?:\\.\\d+)?(?:%|\\w+)?',
    '@[\\w-]+|![a-z]+',
    '--[\\w-]+|[\\w-]+(?=\\s*:[^:{]*[;}])',
  ),
  json: rule(
    '(?!)',
    '"(?:\\\\.|[^"\\\\\\n])*"(?!\\s*:)',
    '-?\\b\\d+(?:\\.\\d+)?(?:[eE][+-]?\\d+)?',
    words('true false null'),
    '"(?:\\\\.|[^"\\\\\\n])*"(?=\\s*:)',
  ),
  md: rule(
    '^>.*',
    '`[^`\\n]+`|^```[\\s\\S]*?(?:^```|$(?![\\s\\S]))',
    '^\\s*(?:[-*+]|\\d+[.)])(?=\\s)',
    '^#{1,6}\\s.*',
    '\\*\\*[^*\\n]+\\*\\*|\\[[^\\]\\n]*\\]\\([^)\\n]*\\)',
    'gm',
  ),
  sql: rule(`--.*|${BLOCK}`, STR, NUM, words(SQL), '[A-Za-z_]\\w*(?=\\()', 'gi'),
};
const NAMES = ['com', 'str', 'num', 'key', 'name'];
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');

/** HTML with a <span class="t-…"> around each coloured part. Everything else is escaped as it is. */
export function colour(text: string, lang: Lang): string {
  let out = '';
  let at = 0;
  for (const m of text.matchAll(RULES[lang])) {
    if (!m[0]) continue;
    const kind = NAMES[m.slice(1, 6).findIndex((x) => x !== undefined)];
    out += `${esc(text.slice(at, m.index))}<span class="t-${kind}">${esc(m[0])}</span>`;
    at = m.index + m[0].length;
  }
  return out + esc(text.slice(at));
}

/** The same in blocks of some lines, each complete in itself, so that only the block that changed is drawn. */
export function colourBlocks(text: string, lang: Lang, lines = 60): string[] {
  let open = '';
  const all = colour(text, lang)
    .split('\n')
    .map((l) => {
      const line = open + l;
      const from = l.lastIndexOf('<span');
      const to = l.lastIndexOf('</span>');
      // A comment or a text may run over several lines.
      if (from > to) open = l.slice(from, l.indexOf('>', from) + 1);
      else if (to >= 0) open = '';
      return `${line}${open && '</span>'}\n`;
    });
  return Array.from({ length: Math.ceil(all.length / lines) }, (_, i) =>
    all.slice(i * lines, (i + 1) * lines).join(''),
  );
}

/** Tab and Shift+Tab move whole lines when several are chosen. Gives the new text of those lines. */
export function indent(lines: string, back: boolean): string {
  return lines
    .split('\n')
    .map((l) => (back ? l.replace(/^(?: {1,2}|\t)/, '') : l && `  ${l}`))
    .join('\n');
}
/** What follows Enter: the spaces of the line above, and two more after an opening bracket or a colon. */
export function nextLine(before: string, lang: Lang | null): string {
  const line = before.slice(before.lastIndexOf('\n') + 1);
  const deeper = lang && lang !== 'md' && (/[{[(]\s*$/.test(line) || (lang === 'hash' && /:\s*$/.test(line)));
  return `\n${/^[ \t]*/.exec(line)![0]}${deeper ? '  ' : ''}`;
}
