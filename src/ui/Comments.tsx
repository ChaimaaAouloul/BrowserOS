import { Check, X } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { uid } from '@/os/sdk';
import { Button } from '.';

/**
 * Comments live in the text itself, as `<span data-comment="id" data-note="words">`, so they are saved,
 * copied and moved with it. One comment over several paragraphs is several spans with the same id.
 */
export interface Comment {
  id: string;
  note: string;
  /** Who wrote it, in a file that came from someone else. */
  by: string;
  quote: string;
}
const spans = (root: Element, id?: string) =>
  [...root.querySelectorAll<HTMLElement>('span[data-comment]')].filter(
    (s) => !id || s.dataset.comment === id,
  );
export function commentsOf(root: Element): Comment[] {
  const out = new Map<string, Comment>();
  for (const s of spans(root)) {
    const id = s.dataset.comment!;
    const had = out.get(id);
    const quote = `${had ? `${had.quote} ` : ''}${s.textContent ?? ''}`;
    out.set(id, { id, note: s.dataset.note ?? '', by: s.dataset.by ?? '', quote });
  }
  return [...out.values()];
}
/** Puts the words of a range under a new comment and gives its id. */
export function addComment(root: Element, range: Range): string | null {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const found: Text[] = [];
  for (let n = walker.nextNode(); n; n = walker.nextNode())
    if (range.intersectsNode(n) && (n as Text).data.trim()) found.push(n as Text);
  const { startContainer, startOffset, endContainer, endOffset } = range;
  const id = uid();
  let any = false;
  for (const n of found) {
    const from = n === startContainer ? startOffset : 0;
    const to = n === endContainer ? endOffset : n.length;
    if (to <= from) continue;
    const part = from ? n.splitText(from) : n;
    if (to - from < part.length) part.splitText(to - from);
    const s = document.createElement('span');
    s.dataset.comment = id;
    s.dataset.note = '';
    part.replaceWith(s);
    s.append(part);
    any = true;
  }
  return any ? id : null;
}
export const writeComment = (root: Element, id: string, note: string) =>
  spans(root, id).forEach((s) => (s.dataset.note = note));
export function removeComment(root: Element, id: string) {
  for (const s of spans(root, id)) {
    const parent = s.parentNode!;
    s.replaceWith(...s.childNodes);
    parent.normalize();
  }
}
export const rangesOfComment = (root: Element, id: string): Range[] =>
  spans(root, id).map((s) => {
    const r = document.createRange();
    r.selectNodeContents(s);
    return r;
  });
/** The text without what was said about it, for files that go to other people. */
export function withoutComments(html: string): string {
  const { body } = new DOMParser().parseFromString(html, 'text/html');
  for (const c of commentsOf(body)) removeComment(body, c.id);
  return body.innerHTML;
}

export function CommentList({
  list,
  current,
  onPick,
  onWrite,
  onRemove,
  onClose,
}: {
  list: Comment[];
  current: string | null;
  onPick: (id: string) => void;
  onWrite: (id: string, note: string) => void;
  onRemove: (id: string) => void;
  onClose: () => void;
}) {
  const box = useRef<HTMLElement>(null);
  useEffect(() => {
    if (current)
      box.current?.querySelector(`[data-id="${CSS.escape(current)}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [current]);
  return (
    <aside
      ref={box}
      aria-label="Comments"
      className="flex max-h-[40%] flex-none flex-col gap-2 overflow-y-auto border-line bg-sunken p-3 @max-2xl:border-t @2xl:max-h-none @2xl:w-64 @2xl:border-s"
    >
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold">Comments</h2>
        <Button tone="ghost" aria-label="Close comments" icon={<X size={15} />} onClick={onClose} />
      </div>
      {!list.length && (
        <p className="text-sm text-muted">
          Select some words, then press Comment to say something about them.
        </p>
      )}
      {list.map((c) => (
        <div
          key={c.id}
          data-id={c.id}
          className={`grid flex-none gap-1.5 rounded-lg border bg-surface p-2 ${c.id === current ? 'border-accent' : 'border-line'}`}
          onFocus={() => c.id !== current && onPick(c.id)}
        >
          <button
            type="button"
            className="truncate text-start text-xs text-muted hover:text-fg"
            onClick={() => onPick(c.id)}
          >
            {c.by ? <b className="text-fg">{String(c.by)} </b> : null}“{String(c.quote.trim())}”
          </button>
          <textarea
            aria-label="Comment"
            dir="auto"
            rows={Math.min(6, Math.max(2, Math.ceil(c.note.length / 28)))}
            className="field resize-none text-sm"
            placeholder="Your comment"
            autoFocus={c.id === current && !c.note}
            value={c.note}
            onChange={(e) => onWrite(c.id, e.target.value)}
          />
          <Button className="justify-self-end" icon={<Check size={14} />} onClick={() => onRemove(c.id)}>
            Done, remove
          </Button>
        </div>
      ))}
    </aside>
  );
}
