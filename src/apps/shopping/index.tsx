// i18n: list
import { Copy, Pencil, Plus, Printer, Trash2, X } from 'lucide-react';
import { useState } from 'react';
import { askText, cx, deleteWithUndo, play, toast, uid, useAppData } from '@/os/sdk';
import { addTo, firstList, remember, split, suggest, type List, type Usual } from '@/lib/shopping';
import { Button, Empty, Toolbar } from '@/ui';

export default function Shopping() {
  const [stored, setLists] = useAppData<List[]>('shopping.lists', firstList());
  const lists = stored.length ? stored : firstList();
  const [at, setAt] = useState(lists[0].id);
  const [text, setText] = useState('');
  const list = lists.find((l) => l.id === at) ?? lists[0];
  const patch = (items: List['items']) =>
    setLists(lists.map((l) => (l.id === list.id ? { ...l, items } : l)));
  const open = list.items.filter((i) => !i.done);
  const done = list.items.filter((i) => i.done);
  const [usual, setUsual] = useAppData<Usual>('shopping.usual', {});
  const often = suggest(usual, list.items);
  const row = (i: List['items'][number]) => (
    <li key={i.id} className="flex items-center gap-1 border-b border-line">
      <label className="flex min-h-12 min-w-0 flex-1 cursor-pointer items-center gap-3">
        <input
          type="checkbox"
          className="size-5 flex-none accent-(--color-accent)"
          checked={i.done}
          onChange={() => {
            play('tap');
            patch(list.items.map((x) => (x.id === i.id ? { ...x, done: !x.done } : x)));
          }}
        />
        <span className={cx('min-w-0 wrap-anywhere', i.done && 'text-muted line-through')}>{i.text}</span>
      </label>
      <Button
        tone="ghost"
        icon={<Pencil size={15} />}
        aria-label={`Change ${i.text}`}
        onClick={async () => {
          const now = (await askText({ title: 'Change this item', value: i.text, ok: 'Save' }))?.trim();
          if (now) patch(list.items.map((x) => (x.id === i.id ? { ...x, text: now } : x)));
        }}
      />
      <Button
        tone="ghost"
        icon={<X size={15} />}
        aria-label={`Remove ${i.text}`}
        onClick={() =>
          deleteWithUndo('shopping.lists', i.text, () => patch(list.items.filter((x) => x.id !== i.id)))
        }
      />
    </li>
  );
  return (
    <div className="flex h-full flex-col">
      <Toolbar>
        <select
          className="field w-auto!"
          aria-label="List"
          value={list.id}
          onChange={(e) => setAt(e.target.value)}
        >
          {lists.map((l) => (
            <option key={l.id} value={l.id}>
              {l.name}
            </option>
          ))}
        </select>
        <Button
          icon={<Plus size={15} />}
          aria-label="New list"
          title="New list"
          onClick={async () => {
            const name = (await askText({ title: 'Name of the new list', ok: 'Create' }))?.trim();
            if (!name) return;
            const id = uid();
            setLists([...lists, { id, name, items: [] }]);
            setAt(id);
          }}
        />
        <Button
          tone="ghost"
          icon={<Pencil size={15} />}
          aria-label="Rename this list"
          title="Rename this list"
          onClick={async () => {
            const name = (
              await askText({ title: 'Rename this list', value: list.name, ok: 'Rename' })
            )?.trim();
            if (name) setLists(lists.map((l) => (l.id === list.id ? { ...l, name } : l)));
          }}
        />
        <span className="flex-1" />
        <Button
          tone="ghost"
          icon={<Copy size={16} />}
          aria-label="Copy as text"
          title="Copy as text"
          disabled={!open.length}
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(open.map((i) => `- ${i.text}`).join('\n'));
              toast('List copied');
            } catch {
              toast('The browser did not allow copying');
            }
          }}
        />
        <Button
          tone="ghost"
          icon={<Printer size={16} />}
          aria-label="Print"
          title="Print"
          disabled={!open.length}
          onClick={() => print(list)}
        />
        {lists.length > 1 && (
          <Button
            tone="ghost"
            icon={<Trash2 size={16} />}
            aria-label="Delete this list"
            title="Delete this list"
            onClick={() => {
              const rest = lists.filter((l) => l.id !== list.id);
              deleteWithUndo('shopping.lists', list.name, () => setLists(rest));
              setAt(rest[0].id);
            }}
          />
        )}
      </Toolbar>
      <form
        className="flex flex-none gap-2 p-3"
        onSubmit={(e) => {
          e.preventDefault();
          // Pasting "milk, eggs" adds two things; a comma inside a number stays.
          setLists(addTo(lists, list.id, split(text)));
          setText('');
        }}
      >
        <input
          className="field h-11! min-w-0 flex-1"
          aria-label="Add an item"
          placeholder="Milk, eggs, bread"
          list="usual-items"
          autoComplete="off"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            // Safari only closes its suggestions with this key.
            if (e.key !== 'Enter' || e.nativeEvent.isComposing) return;
            e.preventDefault();
            e.currentTarget.form!.requestSubmit();
          }}
        />
        <datalist id="usual-items">
          {often.map((u) => (
            <option key={u} value={u} />
          ))}
        </datalist>
        <Button tone="primary" type="submit" className="min-h-11!" disabled={!text.trim()}>
          Add
        </Button>
      </form>
      <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4">
        {often.length > 0 && (
          <section className="mb-3">
            <h2 className="mb-1.5 text-sm text-muted">You often buy</h2>
            <div className="flex flex-wrap gap-1.5">
              {often.slice(0, 8).map((t) => (
                <button
                  type="button"
                  key={t}
                  className="flex min-h-9 max-w-full items-center gap-1 rounded-full bg-sunken px-3 text-sm hover:bg-tint pointer-coarse:min-h-11"
                  onClick={() => setLists(addTo(lists, list.id, [t]))}
                >
                  <Plus size={13} className="flex-none" />
                  <span className="truncate">{t}</span>
                </button>
              ))}
            </div>
          </section>
        )}
        {!list.items.length && (
          <Empty title="Nothing to buy">Add things here, or send them over from a recipe.</Empty>
        )}
        <ul>{open.map(row)}</ul>
        {done.length > 0 && (
          <>
            <div className="mt-6 flex items-center justify-between">
              <h2 className="font-semibold">In the basket</h2>
              <Button onClick={() => (setUsual((u) => remember(u, done)), patch(open))}>Clear</Button>
            </div>
            <ul>{done.map(row)}</ul>
          </>
        )}
      </div>
    </div>
  );
}
function print(l: List) {
  const f = document.createElement('iframe');
  f.style.cssText = 'position:fixed;width:0;height:0;border:0';
  document.body.append(f);
  const d = f.contentDocument!;
  d.title = l.name;
  d.documentElement.dir = document.documentElement.dir;
  const h = d.createElement('h1');
  h.textContent = l.name;
  d.body.style.cssText = 'font:16px/1.9 sans-serif;columns:2';
  d.body.append(h);
  for (const i of l.items.filter((x) => !x.done)) {
    const p = d.createElement('div');
    p.textContent = `☐ ${i.text}`;
    d.body.append(p);
  }
  f.contentWindow!.onafterprint = () => f.remove();
  f.contentWindow!.print();
}
