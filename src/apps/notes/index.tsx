// i18n: list
import { tr } from '@/i18n';
import { ArrowLeft, FileDown, FolderPlus, Pin, Plus, Search, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  fold,
  matches,
  askConfirm,
  askText,
  cx,
  deleteWithUndo,
  saveAs,
  uid,
  useAppData,
  useItem,
} from '@/os/sdk';
import { Button, Empty, Split } from '@/ui';
import { textOf, type Note } from '@/lib/notes';
import { useMore } from '@/ui/more';
import { RichText, sanitizeHtml } from '@/ui/RichText';

const titleOf = (n: Note) =>
  textOf(n)
    .split('\n')
    .find((l) => l.trim())
    ?.slice(0, 80) || tr('New note');

export default function Notes() {
  const [notes, setNotes] = useAppData<Note[]>('notes.items', []);
  const [folders, setFolders] = useAppData<string[]>('notes.folders', ['Personal', 'Work']);
  const [folder, setFolder] = useState('All');
  const [q, setQ] = useState('');
  const [id, setId] = useState<string | null>(notes[0]?.id ?? null);
  const [open, setOpen] = useState(false);
  useItem((x) => (setFolder('All'), setQ(''), setId(x), setOpen(true)));
  const note = notes.find((n) => n.id === id);
  const list = useMemo(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    return notes
      .filter((n) => folder === 'All' || n.folder === folder)
      .filter((n) =>
        words.every((w) =>
          w[0] === '#'
            ? n.tags.some((t) => fold(t).startsWith(fold(w.slice(1))))
            : matches(`${textOf(n)} ${n.tags.join(' ')}`, w),
        ),
      )
      .sort((a, b) => +b.pinned - +a.pinned || b.updated - a.updated);
  }, [notes, folder, q]);
  const more = useMore(list.length, `${folder} ${q}`, 60);
  /** Only a change of the words gives the note a new date. */
  const patch = (p: Partial<Note>) =>
    setNotes((l) =>
      l.map((n) => (n.id === id ? { ...n, ...p, updated: 'html' in p ? Date.now() : n.updated } : n)),
    );
  const editFolder = async (f: string) => {
    if (f === 'All') return;
    const a = await askConfirm({
      title: `Folder “${tr(f)}”`,
      body: 'Deleting a folder keeps its notes; they move to the first remaining folder.',
      ok: 'Rename',
      extra: folders.length > 1 ? 'Delete folder' : undefined,
    });
    if (a === 'extra') {
      const rest = folders.filter((x) => x !== f);
      setFolders(rest);
      setNotes((l) => l.map((n) => (n.folder === f ? { ...n, folder: rest[0] } : n)));
      setFolder('All');
    } else if (a) {
      const name = await askText({ title: 'Rename folder', value: f });
      if (!name || folders.includes(name) || name === 'All') return;
      setFolders((l) => l.map((x) => (x === f ? name : x)));
      setNotes((l) => l.map((n) => (n.folder === f ? { ...n, folder: name } : n)));
      setFolder(name);
    }
  };
  const add = () => {
    const n: Note = {
      id: uid(),
      html: '',
      folder: folder === 'All' ? folders[0] : folder,
      tags: [],
      pinned: false,
      updated: Date.now(),
    };
    setNotes((l) => [n, ...l]);
    setId(n.id);
    setQ('');
    setOpen(true);
    setTimeout(() => document.querySelector<HTMLElement>('[data-app=notes] [contenteditable]')?.focus(), 60);
  };
  const remove = () => {
    if (!note) return;
    const go = () => setNotes((l) => l.filter((n) => n.id !== note.id));
    if (textOf(note)) deleteWithUndo('notes.items', titleOf(note), go);
    else go();
    setId(list.find((n) => n.id !== note.id)?.id ?? null);
    setOpen(false);
  };
  return (
    <Split
      showMain={open}
      width={264}
      side={
        <>
          <div className="flex gap-1.5 p-2">
            <label className="relative min-w-0 flex-1">
              <Search size={15} className="absolute top-1/2 start-2.5 -translate-y-1/2 text-muted" />
              <input
                aria-label="Search notes"
                placeholder="Search or #tag"
                className="field w-full ps-8"
                value={q}
                onChange={(e) => setQ(e.target.value)}
              />
            </label>
            <Button tone="primary" aria-label="New note" icon={<Plus size={17} />} onClick={add} />
          </div>
          <div className="flex shrink-0 gap-1 overflow-x-auto px-2 pb-2 [scrollbar-width:none]">
            {['All', ...folders].map((f) => (
              <button
                type="button"
                key={f}
                aria-pressed={folder === f}
                className={cx(
                  'min-h-7 rounded-full px-2.5 text-[0.8125rem] whitespace-nowrap pointer-coarse:min-h-10',
                  folder === f ? 'bg-fg text-surface' : 'hover:bg-raised',
                )}
                onClick={() => (folder === f ? void editFolder(f) : setFolder(f))}
                title={f === 'All' ? undefined : 'Press the chosen folder again to rename or delete it'}
                onContextMenu={(e) => (e.preventDefault(), e.stopPropagation(), void editFolder(f))}
              >
                {tr(f)}
              </button>
            ))}
            <button
              type="button"
              aria-label="New folder"
              title="New folder"
              className="grid size-7 shrink-0 place-items-center rounded-full hover:bg-raised"
              onClick={() =>
                void askText({ title: 'New folder', ok: 'Create' }).then(
                  (n) =>
                    n && n !== 'All' && !folders.includes(n) && (setFolders((l) => [...l, n]), setFolder(n)),
                )
              }
            >
              <FolderPlus size={15} />
            </button>
          </div>
          <ul className={cx('min-h-0 overflow-y-auto px-2 pb-2', list.length > 0 && 'flex-1')}>
            {list.slice(0, more.shown).map((n) => {
              const text = textOf(n)
                .split('\n')
                .filter((l) => l.trim());
              return (
                <li key={n.id}>
                  <button
                    type="button"
                    className="row block!"
                    aria-current={n.id === id}
                    onClick={() => (setId(n.id), setOpen(true))}
                  >
                    <span className="flex items-center gap-1 font-medium">
                      {n.pinned && <Pin size={12} className="shrink-0 fill-current" />}
                      <span className="truncate">{titleOf(n)}</span>
                    </span>
                    <span className="flex gap-2 text-xs text-muted">
                      <time className="shrink-0">
                        {new Date(n.updated).toLocaleDateString(undefined, {
                          day: 'numeric',
                          month: 'short',
                        })}
                      </time>
                      <span className="truncate">{text[1] ?? tr(n.folder)}</span>
                    </span>
                  </button>
                </li>
              );
            })}
            {more.end}
          </ul>
          {!list.length && (
            <Empty title={q ? 'No matching notes' : 'No notes here yet'}>
              {!q && (
                <Button tone="primary" onClick={add}>
                  Write the first one
                </Button>
              )}
            </Empty>
          )}
        </>
      }
    >
      {note ? (
        <>
          <RichText
            docKey={note.id}
            html={note.html}
            label="Note"
            className="px-5 py-4"
            onChange={(html) => patch({ html: sanitizeHtml(html) })}
            extra={
              <Button
                className="@xl:hidden"
                tone="ghost"
                aria-label="All notes"
                icon={<ArrowLeft size={17} />}
                onClick={() => setOpen(false)}
              />
            }
          />
          <footer className="flex flex-wrap items-center gap-1.5 border-t border-line bg-sunken px-2 py-1.5 text-sm">
            <select
              aria-label="Folder"
              className="field py-0!"
              value={note.folder}
              onChange={(e) => patch({ folder: e.target.value })}
            >
              {folders.map((f) => (
                <option key={f} value={f}>
                  {tr(f)}
                </option>
              ))}
            </select>
            <input
              key={note.id}
              aria-label="Tags, separated by spaces"
              placeholder="Add tags"
              className="field min-w-24 flex-1"
              defaultValue={note.tags.map((t) => `#${t}`).join(' ')}
              onBlur={(e) =>
                patch({
                  tags: [
                    ...new Set(
                      e.target.value
                        .toLowerCase()
                        .split(/[\s,#]+/)
                        .filter(Boolean),
                    ),
                  ].slice(0, 12),
                })
              }
            />
            <Button
              tone="ghost"
              aria-label="Pin note"
              pressed={note.pinned}
              icon={<Pin size={16} />}
              onClick={() => patch({ pinned: !note.pinned })}
            />
            <Button
              tone="ghost"
              aria-label="Export as Markdown"
              icon={<FileDown size={16} />}
              onClick={() => void saveAs(toMarkdown(note.html), `${titleOf(note).slice(0, 40)}.md`)}
            />
            <Button
              tone="ghost"
              aria-label="Delete note"
              icon={<Trash2 size={16} />}
              onClick={() => void remove()}
            />
          </footer>
        </>
      ) : (
        <Empty title="Select a note">
          <Button tone="primary" icon={<Plus size={16} />} onClick={add}>
            New note
          </Button>
        </Empty>
      )}
    </Split>
  );
}

const box = (li: Element) => {
  const done = (li as HTMLElement).dataset.done;
  return done === undefined ? '' : done === '1' ? '[x] ' : '[ ] ';
};
export function toMarkdown(html: string): string {
  const walk = (n: Node): string => {
    if (n.nodeType === 3) return n.textContent ?? '';
    const el = n as HTMLElement;
    const inner = () => [...el.childNodes].map(walk).join('');
    switch (el.tagName) {
      case 'H1':
        return `\n# ${inner()}\n`;
      case 'H2':
        return `\n## ${inner()}\n`;
      case 'H3':
        return `\n### ${inner()}\n`;
      case 'B':
      case 'STRONG':
        return `**${inner()}**`;
      case 'I':
      case 'EM':
        return `*${inner()}*`;
      case 'S':
      case 'STRIKE':
        return `~~${inner()}~~`;
      case 'BR':
        return '\n';
      case 'P':
      case 'DIV':
        return `\n${inner()}\n`;
      case 'BLOCKQUOTE':
        return `\n> ${inner().trim().replace(/\n/g, '\n> ')}\n`;
      case 'UL':
      case 'OL':
        return `\n${[...el.children].map((li, i) => `${el.tagName === 'UL' ? '-' : `${i + 1}.`} ${box(li)}${walk(li).trim()}`).join('\n')}\n`;
      case 'A':
        return `[${inner()}](${el.getAttribute('href')})`;
      case 'IMG':
        return '';
      default: {
        const s = el.style;
        let t = inner();
        if (s?.fontWeight === 'bold' || +s?.fontWeight >= 600) t = `**${t}**`;
        if (s?.fontStyle === 'italic') t = `*${t}*`;
        return t;
      }
    }
  };
  return (
    walk(new DOMParser().parseFromString(sanitizeHtml(html), 'text/html').body)
      .replace(/\n{3,}/g, '\n\n')
      .trim() + '\n'
  );
}
