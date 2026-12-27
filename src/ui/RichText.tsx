// i18n: list
import { tr } from '@/i18n';
import DOMPurify from 'dompurify';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Bold,
  Heading1,
  Heading2,
  Highlighter,
  Image as ImageIcon,
  Italic,
  Link2,
  MessageSquareText,
  List,
  ListChecks,
  ListOrdered,
  Quote,
  RemoveFormatting,
  Search,
  Strikethrough,
  Underline,
} from 'lucide-react';
import { useEffect, useImperativeHandle, useRef, useState } from 'react';
import {
  askText,
  canvasBlob,
  cx,
  fs,
  loadImage,
  openMenu,
  pickOne,
  toast,
  toastError,
  useShortcut,
} from '@/os/sdk';
import { Button, Divider, Toolbar } from '@/ui';
import { rangesOf } from '@/lib/find';
import {
  addComment,
  CommentList,
  commentsOf,
  rangesOfComment,
  removeComment,
  writeComment,
  type Comment,
} from './Comments';
import { FindBar } from './FindBar';
import { editTable, nextCell, type TableEdit } from './tables';

export interface RichTextApi {
  /** Adds HTML where the caret is. */
  insert: (html: string) => void;
  inTable: () => boolean;
  table: (what: TableEdit) => void;
}

/** Strip scripts, styles that could escape the page, event handlers and remote content. */
export function sanitizeHtml(html: string): string {
  return DOMPurify.sanitize(html, {
    ALLOWED_TAGS: [
      'p',
      'div',
      'br',
      'b',
      'strong',
      'i',
      'em',
      'u',
      's',
      'strike',
      'mark',
      'h1',
      'h2',
      'h3',
      'ul',
      'ol',
      'li',
      'blockquote',
      'a',
      'img',
      'span',
      'font',
      'pre',
      'code',
      'hr',
      'table',
      'thead',
      'tbody',
      'tr',
      'td',
      'th',
      'sub',
      'sup',
    ],
    ALLOWED_ATTR: ['href', 'src', 'alt', 'style', 'align', 'size', 'colspan', 'rowspan', 'width', 'dir'],
    // The rule for addresses below would otherwise remove these.
    ADD_URI_SAFE_ATTR: ['align', 'size', 'colspan', 'rowspan', 'width', 'dir'],
    ALLOWED_URI_REGEXP: /^(?:https?:|mailto:|data:image\/(?:png|jpeg|gif|webp);)/i,
  });
}
if (DOMPurify.isSupported)
  DOMPurify.addHook('afterSanitizeAttributes', (n) => {
    const el = n as HTMLElement;
    // Remote images would tell their server that the note was opened.
    if (el.tagName === 'IMG' && !el.getAttribute('src')?.startsWith('data:')) el.remove();
    if (el.tagName === 'A') {
      el.setAttribute('rel', 'noopener noreferrer');
      el.setAttribute('target', '_blank');
    }
    if (el.hasAttribute?.('style')) {
      const keep = [
        'text-align',
        'background-color',
        'color',
        'font-size',
        'font-weight',
        'font-style',
        'text-decoration',
        'break-after',
      ]
        .map((p) => [p, el.style.getPropertyValue(p)])
        .filter(([, v]) => v && !/url|expression/i.test(v));
      keep.length
        ? el.setAttribute('style', keep.map(([p, v]) => `${p}:${v}`).join(';'))
        : el.removeAttribute('style');
    }
  });
export const htmlToText = (html: string) => {
  const d = new DOMParser().parseFromString(
    html.replace(/<(br|\/p|\/div|\/li|\/h\d)>/gi, '$&\n'),
    'text/html',
  );
  return (d.body.textContent ?? '').replace(/\n{3,}/g, '\n\n').trim();
};

/** For files that have no check boxes of their own: the box becomes a character. */
export function writtenChecks(html: string): string {
  if (!html.includes('data-done')) return html;
  const { body } = new DOMParser().parseFromString(html, 'text/html');
  for (const li of body.querySelectorAll<HTMLElement>('li[data-done]')) {
    li.prepend(li.dataset.done === '1' ? '☑ ' : '☐ ');
    li.removeAttribute('data-done');
  }
  return body.innerHTML;
}
/** What becomes a list or a heading when it starts a paragraph and a space follows. */
const STARTS: Record<string, 'ul' | 'ol' | 'check' | 'h1' | 'h2' | 'blockquote'> = {
  '-': 'ul',
  '*': 'ul',
  '1.': 'ol',
  '[]': 'check',
  '[ ]': 'check',
  '#': 'h1',
  '##': 'h2',
  '>': 'blockquote',
};

/** Shrink a picture so an embedded data URL stays reasonable. */
async function embed(blob: Blob): Promise<string> {
  const img = await loadImage(blob);
  const k = Math.min(1, 1200 / Math.max(img.naturalWidth, img.naturalHeight));
  const c = document.createElement('canvas');
  c.width = Math.max(1, img.naturalWidth * k);
  c.height = Math.max(1, img.naturalHeight * k);
  c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
  const b = await canvasBlob(c, blob.type === 'image/png' ? 'image/png' : 'image/jpeg', 0.86);
  return new Promise((ok) => {
    const r = new FileReader();
    r.onload = () => ok(String(r.result));
    r.readAsDataURL(b);
  });
}

/** Is the marker on where the caret is? */
const marked = () => /251, 227, 138/.test(document.queryCommandValue('hiliteColor'));
const INLINE = ['bold', 'italic', 'underline', 'strikeThrough'];
const STATES = [
  ...INLINE,
  'insertUnorderedList',
  'insertOrderedList',
  'justifyLeft',
  'justifyCenter',
  'justifyRight',
];

export function RichText({
  docKey,
  html,
  onChange,
  label,
  className,
  extra,
  paper,
  api,
}: {
  /** Changing this loads `html` into the editor again. */
  docKey: string;
  html: string;
  onChange: (html: string) => void;
  label: string;
  className?: string;
  extra?: React.ReactNode;
  paper?: boolean;
  api?: React.RefObject<RichTextApi | null>;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const range = useRef<Range | null>(null);
  const [on, setOn] = useState<Record<string, boolean>>({});
  useEffect(() => {
    ref.current!.innerHTML = sanitizeHtml(html);
    // Only reload when switching documents: typing must not reset the caret.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [docKey]);
  /** The item of a check list where the caret is. */
  const checkAt = () => {
    const n = getSelection()?.anchorNode;
    const li = (n instanceof Element ? n : n?.parentElement)?.closest<HTMLElement>('li');
    return li && ref.current?.contains(li) && li.dataset.done !== undefined ? li : null;
  };
  const look = () =>
    setOn({
      ...Object.fromEntries(STATES.map((c) => [c, document.queryCommandState(c)])),
      highlight: marked(),
      check: !!checkAt(),
    });
  useEffect(() => {
    const f = () => {
      const s = getSelection();
      if (!s?.rangeCount || !ref.current?.contains(s.anchorNode)) return;
      range.current = s.getRangeAt(0).cloneRange();
      look();
    };
    document.addEventListener('selectionchange', f);
    return () => document.removeEventListener('selectionchange', f);
  }, []);
  const [comments, setComments] = useState<Comment[]>([]);
  const [said, setSaid] = useState<string | null>(null);
  const [panel, setPanel] = useState(false);
  const readComments = () => {
    if (!paper) return;
    const list = commentsOf(ref.current!);
    setComments((was) => (JSON.stringify(was) === JSON.stringify(list) ? was : list));
    return list;
  };
  useEffect(() => {
    setSaid(null);
    setPanel(!!readComments()?.length);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [docKey]);
  const emit = () => {
    readComments();
    onChange(ref.current!.innerHTML);
  };
  const comment = () => {
    const r = range.current;
    const id =
      r && !r.collapsed && ref.current!.contains(r.startContainer) ? addComment(ref.current!, r) : null;
    if (!id) return setPanel(!panel);
    range.current = null;
    getSelection()?.removeAllRanges();
    setSaid(id);
    setPanel(true);
    emit();
  };
  useEffect(() => {
    if (!said || !panel || !('highlights' in CSS)) return;
    CSS.highlights.set('comment-now', new Highlight(...rangesOfComment(ref.current!, said)));
    return () => void CSS.highlights.delete('comment-now');
  }, [said, panel, comments]);
  const cmd = (c: string, v?: string) => {
    const typing = document.activeElement === ref.current;
    ref.current!.focus();
    if (range.current && !typing) {
      const s = getSelection()!;
      s.removeAllRanges();
      s.addRange(range.current);
    }
    document.execCommand('styleWithCSS', false, 'true');
    // Bold chosen before the first letter is lost when the paragraph changes, so it is chosen again.
    const chosen = getSelection()?.isCollapsed
      ? INLINE.map((x) => [x, document.queryCommandState(x)] as const)
      : [];
    document.execCommand(c, false, v);
    if (/^(justify|formatBlock)/.test(c))
      for (const [x, was] of chosen) if (document.queryCommandState(x) !== was) document.execCommand(x);
    emit();
    look();
  };
  const [find, setFind] = useState<string | null>(null);
  const [hits, setHits] = useState<Range[]>([]);
  const [hit, setHit] = useState(-1);
  const search = (q: string | null) => {
    const list = q ? rangesOf(ref.current!, q) : [];
    setFind(q);
    setHits(list);
    return list;
  };
  const show = (list: Range[], n: number) => {
    setHit(n);
    const box = list[n]?.getBoundingClientRect();
    const view = ref.current!.parentElement!;
    const v = view.getBoundingClientRect();
    if (box && (box.top < v.top + 20 || box.bottom > v.bottom - 20))
      view.scrollBy({ top: box.top - v.top - v.height / 3 });
  };
  const step = (d: 1 | -1) => {
    // The text may have changed since.
    const list = search(find);
    if (list.length) show(list, hit < 0 && d < 0 ? list.length - 1 : (hit + d + list.length) % list.length);
  };
  const swapText = (r: Range, by: string) => {
    ref.current!.focus({ preventScroll: true });
    const s = getSelection()!;
    s.removeAllRanges();
    s.addRange(r);
    // Through the browser's own editing, so that undo works.
    document.execCommand(by ? 'insertText' : 'delete', false, by);
  };
  const replace = (by: string, all: boolean) => {
    const from = document.activeElement as HTMLElement | null;
    const list = search(find);
    if (!list.length) return;
    if (!all && hit < 0) return show(list, 0);
    const n = Math.min(hit, list.length - 1);
    if (all) for (const r of [...list].reverse()) swapText(r, by);
    else swapText(list[n], by);
    emit();
    from?.focus();
    const rest = search(find);
    if (all) {
      setHit(-1);
      toast(`${list.length} replaced`);
    } else show(rest, rest.length ? n % rest.length : -1);
  };
  const closeFind = () => {
    const r = hits[hit];
    search(null);
    setHit(-1);
    ref.current!.focus({ preventScroll: true });
    if (r) {
      getSelection()!.removeAllRanges();
      getSelection()!.addRange(r);
    }
  };
  useShortcut('f', () => (find === null ? search('') : closeFind()));
  useEffect(() => {
    if (!('highlights' in CSS)) return;
    if (hits.length) CSS.highlights.set('find', new Highlight(...hits));
    if (hits[hit]) CSS.highlights.set('find-now', new Highlight(hits[hit]));
    return () => {
      CSS.highlights.delete('find');
      CSS.highlights.delete('find-now');
    };
  }, [hits, hit]);
  const caretIn = (el: Node) => {
    const s = getSelection()!;
    s.selectAllChildren(el);
    s.collapseToStart();
  };
  const cell = () => {
    // The event that fills `range` comes a little late when someone types fast.
    const now = getSelection()?.anchorNode;
    const n = now && ref.current?.contains(now) ? now : range.current?.startContainer;
    const el = (n instanceof Element ? n : n?.parentElement)?.closest('td, th');
    return el && ref.current?.contains(el) ? (el as HTMLTableCellElement) : null;
  };
  const table = (what: TableEdit) => {
    const c = cell();
    if (!c) return;
    const next = editTable(c, what);
    ref.current!.focus();
    if (next) caretIn(next);
    emit();
  };
  const tick = (li: HTMLElement) => {
    li.dataset.done = li.dataset.done === '1' ? '0' : '1';
    emit();
  };
  /** Turns the chosen lines into items to tick, or back into plain lines. */
  const checks = () => {
    const was = !!checkAt();
    if (was || !document.queryCommandState('insertUnorderedList')) cmd('insertUnorderedList');
    if (was) return;
    const r = getSelection()?.rangeCount ? getSelection()!.getRangeAt(0) : null;
    if (!r) return;
    for (const li of ref.current!.querySelectorAll<HTMLElement>('ul > li'))
      if (r.intersectsNode(li)) li.dataset.done = '0';
    emit();
    look();
  };
  /** "- " starts a list, "[] " a list to tick, "# " a heading. */
  const autoStart = (): boolean => {
    const s = getSelection();
    if (!s?.isCollapsed || !s.anchorNode || !(s.anchorNode instanceof Text)) return false;
    const el = s.anchorNode.parentElement!.closest('li, td, th, h1, h2, h3, blockquote, pre, p, div')!;
    if (el !== ref.current && !/^(P|DIV|TD|TH)$/.test(el.tagName)) return false;
    const before = s.anchorNode.data.slice(0, s.anchorOffset);
    const what = Object.hasOwn(STARTS, before) ? STARTS[before] : null;
    const prev = s.anchorNode.previousSibling;
    if (!what || (prev && prev.nodeName !== 'BR')) return false;
    for (let i = 0; i < before.length; i++) document.execCommand('delete');
    if (what === 'ul') cmd('insertUnorderedList');
    else if (what === 'ol') cmd('insertOrderedList');
    else if (what === 'check') checks();
    else cmd('formatBlock', what);
    return true;
  };
  const link = async (a: HTMLAnchorElement) => {
    const u = await askText({ title: 'Link address', value: a.href, ok: 'Change' });
    if (!u) return;
    if (!/^(https?:\/\/|mailto:)\S+$/i.test(u))
      return toastError(new Error('Links must start with https://, http:// or mailto:'));
    a.setAttribute('href', u);
    emit();
  };
  useImperativeHandle(api, () => ({ insert: (h) => cmd('insertHTML', h), inTable: () => !!cell(), table }));
  const block = (tag: string) =>
    cmd('formatBlock', document.queryCommandValue('formatBlock').toLowerCase() === tag ? 'p' : tag);
  const b = (c: string, name: string, Icon: typeof Bold) => (
    <Button
      key={c}
      tone="ghost"
      aria-label={tr(name)}
      pressed={!!on[c]}
      icon={<Icon size={16} />}
      onMouseDown={(e) => e.preventDefault()}
      onClick={() => cmd(c)}
    />
  );
  const act = (name: string, Icon: typeof Bold, run: () => void, pressed?: boolean) => (
    <Button
      tone="ghost"
      pressed={pressed}
      aria-label={tr(name)}
      icon={<Icon size={16} />}
      onMouseDown={(e) => e.preventDefault()}
      onClick={run}
    />
  );
  const addImage = async () => {
    const f = await pickOne(['image/'], 'Insert a picture');
    if (!f) return;
    try {
      cmd('insertHTML', `<img src="${await embed(await fs.readBlob(f.id))}" alt="">`);
    } catch (e) {
      toastError(e);
    }
  };
  return (
    <>
      <Toolbar label="Formatting">
        {extra}
        {act('Large heading', Heading1, () => block('h1'))}
        {act('Heading', Heading2, () => block('h2'))}
        <Divider />
        {b('bold', 'Bold', Bold)}
        {b('italic', 'Italic', Italic)}
        {b('underline', 'Underline', Underline)}
        {b('strikeThrough', 'Strikethrough', Strikethrough)}
        {act(
          'Highlight',
          Highlighter,
          () => cmd('hiliteColor', marked() ? 'transparent' : '#fbe38a'),
          !!on.highlight,
        )}
        <Divider />
        {paper && b('justifyLeft', 'Align left', AlignLeft)}
        {paper && b('justifyCenter', 'Centre', AlignCenter)}
        {paper && b('justifyRight', 'Align right', AlignRight)}
        {paper && <Divider />}
        {b('insertUnorderedList', 'Bulleted list', List)}
        {b('insertOrderedList', 'Numbered list', ListOrdered)}
        {act('Check list', ListChecks, checks, !!on.check)}
        {act('Quote', Quote, () => block('blockquote'))}
        <Divider />
        {act('Link', Link2, async () => {
          const u = await askText({ title: 'Link address', value: 'https://', ok: 'Add link' });
          if (u && /^(https?:\/\/|mailto:)\S+$/i.test(u)) cmd('createLink', u);
          else if (u) toastError(new Error('Links must start with https://, http:// or mailto:'));
        })}
        {act('Insert picture', ImageIcon, () => void addImage())}
        {act('Clear formatting', RemoveFormatting, () => (cmd('removeFormat'), cmd('formatBlock', 'p')))}
        {paper && (
          <Button
            tone="ghost"
            aria-label={tr('Comment')}
            pressed={panel}
            icon={<MessageSquareText size={16} />}
            onMouseDown={(e) => e.preventDefault()}
            onClick={comment}
          />
        )}
        {act('Find and replace', Search, () => (find === null ? search('') : closeFind()))}
      </Toolbar>
      {find !== null && (
        <FindBar
          query={find}
          count={hits.length}
          at={hit}
          onQuery={(q) => (search(q), setHit(-1))}
          onStep={step}
          onReplace={(by) => replace(by, false)}
          onReplaceAll={(by) => replace(by, true)}
          onClose={closeFind}
        />
      )}
      <div className="flex min-h-0 flex-1 flex-col @2xl:flex-row">
        <div
          tabIndex={-1}
          className={cx('min-h-0 min-w-0 flex-1 overflow-y-auto outline-none', paper && 'bg-raised @2xl:p-6')}
        >
          <div
            ref={ref}
            role="textbox"
            aria-multiline="true"
            aria-label={label}
            tabIndex={0}
            contentEditable
            suppressContentEditableWarning
            spellCheck
            className={cx(
              'prose-os min-h-full outline-none [&_mark]:text-[#222] [&_span[style*=background]]:text-[#222]',
              className,
            )}
            onInput={(e) => {
              // A new line after a ticked item is a new thing to do.
              const li = (e.nativeEvent as InputEvent).inputType === 'insertParagraph' ? checkAt() : null;
              if (li && !li.textContent!.trim()) li.dataset.done = '0';
              emit();
            }}
            onKeyDown={(e) => {
              if (e.key === ' ' && !e.nativeEvent.isComposing && autoStart()) return e.preventDefault();
              const item = e.key === 'Enter' && (e.ctrlKey || e.metaKey) ? checkAt() : null;
              if (item) {
                e.preventDefault();
                return tick(item);
              }
              if (e.key === 'Tab') {
                e.preventDefault();
                const c = cell();
                if (c) {
                  const next = nextCell(c, e.shiftKey ? -1 : 1);
                  if (next) caretIn(next);
                  else if (!e.shiftKey) {
                    table('row');
                    const first = cell()?.closest('tr')?.cells[0];
                    if (first) caretIn(first);
                  }
                  return;
                }
                cmd(e.shiftKey ? 'outdent' : 'indent');
              }
            }}
            onClick={(e) => {
              const c = paper && (e.target as HTMLElement).closest<HTMLElement>('[data-comment]');
              if (c) (setSaid(c.dataset.comment!), setPanel(true));
              const li = (e.target as HTMLElement).closest<HTMLElement>('li[data-done]');
              if (li && li === e.target) {
                // The box is drawn beside the text.
                const r = li.getBoundingClientRect();
                if (getComputedStyle(li).direction === 'rtl' ? e.clientX > r.right : e.clientX < r.left)
                  tick(li);
              }
              const a = (e.target as HTMLElement).closest('a');
              if (!a) return;
              const go = () => void window.open(a.href, '_blank', 'noopener');
              if (e.ctrlKey || e.metaKey) go();
              else if ((e.nativeEvent as PointerEvent).pointerType === 'touch')
                openMenu(e.clientX, e.clientY + 12, [
                  { label: 'Open link', onClick: go },
                  { label: 'Change the address', onClick: () => void link(a) },
                  { label: 'Remove link', onClick: () => (a.replaceWith(...a.childNodes), emit()) },
                ]);
            }}
            onPaste={(e) => {
              const pic = [...e.clipboardData.files].find((f) => f.type.startsWith('image/'));
              e.preventDefault();
              if (pic)
                return void embed(pic).then((u) => cmd('insertHTML', `<img src="${u}" alt="">`), toastError);
              const h = e.clipboardData.getData('text/html');
              if (h) document.execCommand('insertHTML', false, sanitizeHtml(h));
              else document.execCommand('insertText', false, e.clipboardData.getData('text/plain'));
            }}
          />
        </div>
        {panel && (
          <CommentList
            list={comments}
            current={said}
            onPick={(id) => {
              setSaid(id);
              const first = rangesOfComment(ref.current!, id)[0]?.startContainer as Element | undefined;
              first?.scrollIntoView({ block: 'nearest' });
            }}
            onWrite={(id, note) => (writeComment(ref.current!, id, note), emit())}
            onRemove={(id) => (removeComment(ref.current!, id), emit())}
            onClose={() => setPanel(false)}
          />
        )}
      </div>
    </>
  );
}
