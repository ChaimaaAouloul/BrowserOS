/**
 * Makes the interface translatable at build time. English stays in the source, written as usual; every
 * text the interface shows is wrapped in a lookup, and what people type or save never is.
 *
 * - Text and labels in JSX:      <b>Hello {name}</b>          becomes  __x("Hello {0}", [name])
 * - Labels in objects and calls: { label: 'Open' }, toast('Saved'), new Error('No room left')
 * - Whole sentences, wherever they are
 * - A file starting with "// i18n: all" holds texts only: every phrase in it is looked up.
 * - A file starting with "// i18n: values" shows its own words through variables, never what people wrote:
 *   those are looked up when they are shown. String(x) is left alone.
 * - A file starting with "// i18n: lines" holds long texts: each of their lines is looked up with tr().
 * - For the rest, call tr() on the word where it is shown, and add "// i18n: list" to have the words listed.
 */
import MagicString from 'magic-string';
import ts from 'typescript';
import { CONTEXT } from './context.mjs';

const ATTRS = new Set(
  'title placeholder alt aria-label aria-description aria-roledescription aria-valuetext label hint name what blurb empty'.split(
    ' ',
  ),
);
const PROPS = new Set(
  'title body ok cancel label hint blurb placeholder description desc name text tip help sub note message say'.split(
    ' ',
  ),
);
const CALLS = new Set(
  'toast say setBusy setWrong setError setMsg setMessage setStatus setTitle setNote askText alertUser'.split(
    ' ',
  ),
);
/** Their content has to be one string. */
const FLAT = new Set(['option', 'title', 'textarea', 'Head']);
const hasWords = (s) => /\p{L}{2}|\b[aI]\b/u.test(s.replace(/\{\d+\}/g, ''));
/** Clearly written for people: starts like a sentence and has at least three words. Not CSS, HTML or a file. */
const sentence = (s) =>
  /^\p{Lu}/u.test(s) &&
  /\p{L}{2}/u.test(s) &&
  (s.match(/\s+\S/g)?.length ?? 0) >= 2 &&
  !/[<;]|var\(|serif|\bpx\b/.test(s);
const ENT = { nbsp: '\u00a0', amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", times: '×', middot: '·' };

/** Same rules as JSX itself: line breaks and the spaces around them disappear. */
function jsxText(raw) {
  const lines = raw.split(/\r?\n/);
  return lines
    .map((l, i) => {
      let s = l.replace(/\t/g, ' ');
      if (i > 0) s = s.replace(/^ +/, '');
      if (i < lines.length - 1) s = s.replace(/ +$/, '');
      return s;
    })
    .filter(Boolean)
    .join(' ')
    .replace(/&(\w+);/g, (m, k) => ENT[k] ?? m);
}

export function transform(code, id) {
  if (!/\.tsx?$/.test(id) || id.endsWith('.d.ts') || id.includes('/src/i18n/')) return null;
  const all = /^\/\/ i18n: all/m.test(code);
  const values = /^\/\/ i18n: values/m.test(code);
  const lines = /^\/\/ i18n: lines/m.test(code);
  const list = values || /^\/\/ i18n: list/m.test(code);
  const sf = ts.createSourceFile(
    id,
    code,
    ts.ScriptTarget.Latest,
    true,
    id.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
  );
  const ms = new MagicString(code);
  const keys = new Set();
  const used = new Set();
  const app = /\/apps\/([\w-]+)/.exec(id)?.[1] ?? '';
  const words = CONTEXT[app];
  const q = (s) => {
    const key = words?.includes(s) ? `${s}\u0004${app}` : s;
    keys.add(key);
    return JSON.stringify(key);
  };
  const start = (n) => n.getStart(sf);

  const isStr = (n) => ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n);
  /** `n` ends up on screen: wrap the text it can produce. */
  const show = (n) => {
    if (isStr(n)) {
      if (!hasWords(n.text)) return;
      used.add('__t');
      const attr = ts.isJsxAttribute(n.parent);
      ms.update(start(n), n.end, `${attr ? '{' : ''}__t(${q(n.text)})${attr ? '}' : ''}`);
    } else if (ts.isTemplateExpression(n)) {
      const pattern = n.head.text + n.templateSpans.map((s, i) => `{${i}}${s.literal.text}`).join('');
      if (!hasWords(pattern)) return n.templateSpans.forEach((s) => show(s.expression));
      used.add('__t');
      ms.update(start(n.head), n.head.end, `__t(${q(pattern)}, `);
      n.templateSpans.forEach((s, i) => {
        show(s.expression);
        const last = i === n.templateSpans.length - 1;
        ms.update(start(s.literal), s.literal.end, last ? ')' : ', ');
      });
    } else if (ts.isConditionalExpression(n)) {
      visit(n.condition);
      show(n.whenTrue);
      show(n.whenFalse);
    } else if (ts.isBinaryExpression(n)) {
      const op = n.operatorToken.kind;
      const K = ts.SyntaxKind;
      if ([K.BarBarToken, K.QuestionQuestionToken, K.PlusToken].includes(op)) show(n.left);
      else visit(n.left);
      if ([K.BarBarToken, K.QuestionQuestionToken, K.PlusToken, K.AmpersandAmpersandToken].includes(op))
        show(n.right);
      else visit(n.right);
    } else if (ts.isParenthesizedExpression(n) || ts.isAsExpression(n) || ts.isNonNullExpression(n))
      show(n.expression);
    else if (ts.isElementAccessExpression(n) && ts.isObjectLiteralExpression(unwrap(n.expression))) {
      for (const p of unwrap(n.expression).properties) if (ts.isPropertyAssignment(p)) show(p.initializer);
      visit(n.argumentExpression);
    } else if (values && dynamic(n)) {
      used.add('__d');
      ms.appendRight(start(n), '__d(');
      visit(n);
      ms.appendLeft(n.end, words ? `, "${app}")` : ')');
    } else visit(n);
  };
  const dynamic = (n) =>
    ts.isIdentifier(n) ||
    ts.isPropertyAccessExpression(n) ||
    ts.isElementAccessExpression(n) ||
    (ts.isCallExpression(n) && !/^String\(|\.map\(|toLocale|\brender/.test(n.getText(sf)));
  const unwrap = (n) => (ts.isParenthesizedExpression(n) || ts.isAsExpression(n) ? unwrap(n.expression) : n);

  const children = (el) => {
    const items = [];
    for (const c of el.children) {
      if (ts.isJsxText(c)) {
        const text = jsxText(c.text);
        items.push({ c, text });
      } else if (ts.isJsxExpression(c)) items.push({ c, expr: c.expression });
      else items.push({ c, el: true });
    }
    const words = items.some((i) => i.text && hasWords(i.text));
    const real = items.filter((i) => i.text || i.expr || i.el);
    if (!words || items.some((i) => i.c.dotDotDotToken)) {
      for (const i of items)
        if (i.expr) show(i.expr);
        else if (i.el) visit(i.c);
      return;
    }
    let n = 0;
    const pattern = real
      .map((i) => (i.text ? i.text : isStr(i.expr ?? i.c) ? i.expr.text : `{${n++}}`))
      .join('');
    const lead = /^\s*/.exec(pattern)[0];
    const trail = pattern.trim() ? /\s*$/.exec(pattern)[0] : '';
    const key = pattern.trim();
    const from = el.openingElement ? el.openingElement.end : el.openingFragment.end;
    const to = start(el.closingElement ?? el.closingFragment);
    const tag = el.openingElement?.tagName.getText(sf) ?? '';
    const flat = FLAT.has(tag) || n === 0;
    used.add(flat ? '__t' : '__x');
    ms.appendRight(
      from,
      `{${lead ? `${JSON.stringify(lead)}}{` : ''}${flat ? '__t' : '__x'}(${q(key)}, ${flat ? '' : '['}`,
    );
    for (const i of items) {
      if (i.expr && isStr(i.expr)) ms.update(start(i.c), i.c.end, ' ');
      else if (i.expr) {
        show(i.expr);
        ms.update(start(i.c), start(i.expr), ' ');
        ms.update(i.expr.end, i.c.end, ', ');
      } else if (i.el) {
        visit(i.c);
        ms.appendLeft(i.c.end, ', ');
      } else if (i.c.end > i.c.pos) ms.update(i.c.pos, i.c.end, i.text === undefined ? ' ' : ' ');
    }
    ms.appendLeft(to, `${flat ? '' : ']'})${trail ? `}{${JSON.stringify(trail)}` : ''}}`);
  };

  const isKey = (n) =>
    (ts.isPropertyAssignment(n.parent) && n.parent.name === n) ||
    ts.isElementAccessExpression(n.parent) ||
    (ts.isBinaryExpression(n.parent) && /^[!=]==?$/.test(n.parent.operatorToken.getText(sf))) ||
    ts.isCaseClause(n.parent);
  const propName = (n) => (ts.isIdentifier(n) || ts.isStringLiteral(n) ? n.text : '');
  const visit = (n) => {
    if (
      ts.isImportDeclaration(n) ||
      ts.isTypeNode(n) ||
      ts.isInterfaceDeclaration(n) ||
      ts.isTypeAliasDeclaration(n)
    )
      return;
    if (ts.isJsxElement(n) || ts.isJsxFragment(n)) {
      if (n.openingElement) visit(n.openingElement.attributes);
      return children(n);
    }
    if (ts.isJsxAttribute(n)) {
      const v = n.initializer;
      if (!v || /^(className|style|d|viewBox|transform|key|id|type|role|accept)$/.test(n.name.getText(sf)))
        return;
      // <input name="title"> is a field for the code; <Card name="Title"> is a text.
      const field = n.name.getText(sf) === 'name' && /^[a-z]/.test(n.parent.parent.tagName.getText(sf));
      if (ATTRS.has(n.name.getText(sf)) && !field)
        return show(ts.isJsxExpression(v) && v.expression ? v.expression : v);
      return visit(v);
    }
    if (ts.isPropertyAssignment(n)) {
      // { 'Home row': … }: names like these are shown too.
      if ((list || all) && /^\p{Lu}/u.test(propName(n.name)) && hasWords(propName(n.name)))
        keys.add(propName(n.name));
      if (PROPS.has(propName(n.name))) return show(n.initializer);
      const id = isStr(n.initializer) && !/^\p{Lu}| /u.test(n.initializer.text);
      return all && !id ? show(n.initializer) : visit(n.initializer);
    }
    if (ts.isCallExpression(n) || ts.isNewExpression(n)) {
      const f = n.expression;
      const name = ts.isIdentifier(f) ? f.text : ts.isPropertyAccessExpression(f) ? f.name.text : '';
      const locale =
        /^toLocale(Date|Time)?String$/.test(name) ||
        /^(DateTimeFormat|NumberFormat|RelativeTimeFormat)$/.test(name);
      if (words && name === 'tr' && n.arguments.length === 1) {
        used.add('__d');
        ms.update(start(f), f.end, '__d');
        ms.appendLeft(n.end - 1, `, "${app}"`);
      }
      if (locale) {
        const a = n.arguments?.[0];
        const text = a?.getText(sf);
        if (!a && ts.isCallExpression(n)) {
          used.add('__loc');
          ms.appendLeft(n.end - 1, '__loc()');
        } else if (text === 'undefined' || text === "'en'") {
          used.add('__loc');
          ms.update(start(a), a.end, text === 'undefined' ? '__loc()' : "(__loc() ?? 'en')");
        }
        visit(f);
        return n.arguments?.slice(1).forEach(visit);
      }
      // Records are saved under the English name, so they survive a change of language.
      if (name === 'submitScore' || name === 'useBest') return;
      const err = /Error$/.test(name) || f.kind === ts.SyntaxKind.SuperKeyword;
      if ((CALLS.has(name) || err) && n.arguments?.length) {
        visit(f);
        show(n.arguments[0]);
        return n.arguments.slice(1).forEach(visit);
      }
    }
    if (ts.isJsxExpression(n) || ts.isTaggedTemplateExpression(n)) return ts.forEachChild(n, visit);
    if (lines && isStr(n) && n.text.includes('\n')) for (const l of n.text.split('\n')) keys.add(l);
    if (isStr(n) && !isKey(n) && !lines) {
      const phrase = /^\p{Lu}| /u.test(n.text) && hasWords(n.text);
      if (phrase && (all || sentence(n.text))) return show(n);
      if (phrase && list) keys.add(n.text);
    }
    if (ts.isTemplateExpression(n)) {
      const text = n.head.text + n.templateSpans.map((x) => `{}${x.literal.text}`).join('');
      if (/^(\p{Lu}|\{\}[ ,])/u.test(text) && sentence(`X ${text}`)) return show(n);
    }
    ts.forEachChild(n, visit);
  };
  visit(sf);
  if (!used.size) return { code: null, keys };
  ms.prepend(`import { ${[...used].join(', ')} } from '@/i18n';\n`);
  return { code: ms.toString(), map: ms.generateMap({ hires: 'boundary', source: id }), keys };
}

export const i18n = () => ({
  name: 'browseros-i18n',
  enforce: 'pre',
  transform(code, id) {
    const path = id.split('?')[0];
    if (!path.includes('/src/') || path.includes('node_modules')) return null;
    const r = transform(code, path);
    return r?.code ? { code: r.code, map: r.map } : null;
  },
});
