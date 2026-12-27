// i18n: list
import { tr } from '@/i18n';
import { ArrowLeft, ArrowRight, CalendarDays, ListChecks, MoreHorizontal, Plus } from 'lucide-react';
import { useRef, useState } from 'react';
import {
  askConfirm,
  askText,
  cx,
  dayKey,
  deleteWithUndo,
  fromDayKey,
  openMenu,
  uid,
  useAppData,
  useNow,
} from '@/os/sdk';
import { Button, Field, Sheet, Toolbar } from '@/ui';
import { StepsField, type Step } from '@/ui/Steps';

interface Card {
  id: string;
  title: string;
  note: string;
  color: string;
  due?: string;
  steps?: Step[];
}
interface Column {
  id: string;
  name: string;
  cards: Card[];
}
interface Board {
  id: string;
  name: string;
  columns: Column[];
}
const COLORS = ['', '#e8613c', '#f2b33d', '#4c9a6a', '#4f9fc4', '#7c5c9c'];
const COLOR_NAMES = ['No label', 'Orange', 'Yellow', 'Green', 'Blue', 'Purple'];
const card = (title: string, color = ''): Card => ({ id: uid(), title, note: '', color });
const board = (name: string, cards: Card[] = []): Board => ({
  id: uid(),
  name,
  columns: [
    { id: uid(), name: tr('To do'), cards },
    { id: uid(), name: tr('Doing'), cards: [] },
    { id: uid(), name: tr('Done'), cards: [] },
  ],
});

export default function Kanban() {
  const [boards, setBoards] = useAppData<Board[]>('kanban.boards', [
    board(tr('My board'), [card('Drag this card to “Doing”', '#4f9fc4'), card('Click a card to add notes')]),
  ]);
  const [current, setCurrent] = useAppData('kanban.current', '');
  const [edit, setEdit] = useState<{ col: string; card: Card } | null>(null);
  const [adding, setAdding] = useState<string | null>(null);
  const [drag, setDrag] = useState<{
    id: string;
    x: number;
    y: number;
    w: number;
    over: string;
    at: number;
  } | null>(null);
  const start = useRef<{ id: string; x: number; y: number; w: number; ox: number; oy: number } | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const b = boards.find((x) => x.id === current) ?? boards[0];
  const today = dayKey(useNow(60_000));
  const setCols = (f: (c: Column[]) => Column[]) =>
    setBoards((l) => l.map((x) => (x.id === b.id ? { ...x, columns: f(x.columns) } : x)));
  const patchCol = (id: string, p: Partial<Column>) =>
    setCols((l) => l.map((c) => (c.id === id ? { ...c, ...p } : c)));

  /** Moves a card to position `at` of a column (counted without the card itself). */
  const moveCard = (id: string, to: string, at: number) =>
    setCols((l) => {
      const c = l.flatMap((x) => x.cards).find((x) => x.id === id);
      if (!c) return l;
      return l.map((col) => {
        const cards = col.cards.filter((x) => x.id !== id);
        if (col.id === to) cards.splice(at, 0, c);
        return { ...col, cards };
      });
    });

  const target = (x: number, y: number, id: string) => {
    const cols = [...(root.current?.querySelectorAll<HTMLElement>('[data-col]') ?? [])];
    const col = cols.find((c) => {
      const r = c.getBoundingClientRect();
      return x >= r.left - 6 && x <= r.right + 6;
    });
    if (!col) return null;
    const cards = [...col.querySelectorAll<HTMLElement>('[data-card]')].filter((c) => c.dataset.card !== id);
    const at = cards.findIndex((c) => {
      const r = c.getBoundingClientRect();
      return y < r.top + r.height / 2;
    });
    return { over: col.dataset.col!, at: at < 0 ? cards.length : at };
  };
  const colMenu = (e: React.MouseEvent, c: Column, i: number) => {
    const shift = (d: number) =>
      setCols((l) => {
        const n = [...l];
        [n[i], n[i + d]] = [n[i + d], n[i]];
        return n;
      });
    openMenu(e.clientX, e.clientY, [
      {
        label: 'Rename',
        onClick: () =>
          void askText({ title: 'Rename column', value: c.name, ok: 'Rename' }).then(
            (n) => n && patchCol(c.id, { name: n }),
          ),
      },
      { label: 'Move left', disabled: i === 0, onClick: () => shift(-1) },
      { label: 'Move right', disabled: i === b.columns.length - 1, onClick: () => shift(1) },
      {
        label: 'Delete column',
        danger: true,
        disabled: b.columns.length === 1,
        onClick: async () => {
          if (
            !c.cards.length ||
            (await askConfirm({
              title: `Delete “${c.name}”?`,
              body: `Its ${c.cards.length} card${c.cards.length > 1 ? 's' : ''} will be deleted too.`,
              ok: 'Delete',
              danger: true,
            }))
          )
            setCols((l) => l.filter((x) => x.id !== c.id));
        },
      },
    ]);
  };
  const dragged = drag && b.columns.flatMap((c) => c.cards).find((c) => c.id === drag.id);

  return (
    <div className="flex h-full flex-col">
      <Toolbar>
        <select
          aria-label="Board"
          className="field max-w-52 font-semibold"
          value={b.id}
          onChange={(e) => setCurrent(e.target.value)}
        >
          {boards.map((x) => (
            <option key={x.id} value={x.id}>
              {x.name}
            </option>
          ))}
        </select>
        <Button
          icon={<Plus size={15} />}
          onClick={() =>
            void askText({ title: 'New board', ok: 'Create' }).then((n) => {
              if (!n) return;
              const x = board(n);
              setBoards((l) => [...l, x]);
              setCurrent(x.id);
            })
          }
        >
          Board
        </Button>
        <Button
          tone="ghost"
          onClick={() =>
            void askText({ title: 'Rename board', value: b.name, ok: 'Rename' }).then(
              (n) => n && setBoards((l) => l.map((x) => (x.id === b.id ? { ...x, name: n } : x))),
            )
          }
        >
          Rename
        </Button>
        <Button
          tone="ghost"
          disabled={boards.length < 2}
          onClick={async () => {
            if (
              await askConfirm({
                title: `Delete the board “${b.name}”?`,
                body: 'All its cards will be deleted.',
                ok: 'Delete',
                danger: true,
              })
            )
              setBoards((l) => l.filter((x) => x.id !== b.id));
          }}
        >
          Delete
        </Button>
      </Toolbar>
      <div ref={root} className="flex min-h-0 flex-1 items-start gap-3 overflow-x-auto p-3">
        {b.columns.map((c, i) => (
          <section
            key={c.id}
            data-col={c.id}
            aria-label={c.name}
            className={cx(
              'flex max-h-full w-64 shrink-0 flex-col rounded-[calc(var(--radius)*1.3)] bg-sunken',
              drag?.over === c.id && 'outline-2 outline-accent',
            )}
          >
            <header className="flex items-center gap-2 py-1.5 pe-1.5 ps-3">
              <h2 className="min-w-0 flex-1 truncate text-sm font-semibold">{c.name}</h2>
              <span className="text-xs text-muted tabular-nums">{c.cards.length}</span>
              <Button
                tone="ghost"
                aria-label={`${c.name} options`}
                icon={<MoreHorizontal size={16} />}
                onClick={(e) => colMenu(e, c, i)}
              />
            </header>
            <ul className="min-h-0 overflow-y-auto px-2" tabIndex={-1}>
              {c.cards.map((k) => {
                const rest = c.cards.filter((x) => x.id !== drag?.id);
                const mark = drag?.over === c.id && rest[drag.at]?.id === k.id;
                return (
                  <li key={k.id} data-card={k.id} className={cx('pb-2', drag?.id === k.id && 'opacity-30')}>
                    {mark && <span className="mb-2 block h-1 rounded-full bg-accent" />}
                    <button
                      type="button"
                      className="block w-full touch-pan-y rounded-ui border border-line bg-surface p-2.5 text-start text-sm shadow-sm hover:border-muted"
                      style={k.color ? { borderInlineStart: `5px solid ${k.color}` } : undefined}
                      onClick={() => !start.current && setEdit({ col: c.id, card: k })}
                      onPointerDown={(e) => {
                        if (e.button) return;
                        const r = e.currentTarget.getBoundingClientRect();
                        start.current = null;
                        const s = {
                          id: k.id,
                          x: e.clientX,
                          y: e.clientY,
                          w: r.width,
                          ox: e.clientX - r.left,
                          oy: e.clientY - r.top,
                        };
                        const el = e.currentTarget;
                        const pid = e.pointerId;
                        let live: { over: string; at: number } | null = null;
                        const mv = (m: PointerEvent) => {
                          if (!start.current) {
                            if (Math.hypot(m.clientX - s.x, m.clientY - s.y) < 6) return;
                            start.current = s;
                            el.setPointerCapture(pid);
                          }
                          live = target(m.clientX, m.clientY, k.id);
                          setDrag({
                            id: k.id,
                            x: m.clientX - s.ox,
                            y: m.clientY - s.oy,
                            w: s.w,
                            over: live?.over ?? '',
                            at: live?.at ?? 0,
                          });
                        };
                        const up = (ev: PointerEvent) => {
                          removeEventListener('pointermove', mv);
                          removeEventListener('pointerup', up);
                          removeEventListener('pointercancel', up);
                          if (start.current && live && ev.type === 'pointerup')
                            moveCard(k.id, live.over, live.at);
                          setDrag(null);
                          // Let the click that follows a drag pass unnoticed.
                          setTimeout(() => (start.current = null));
                        };
                        addEventListener('pointermove', mv);
                        addEventListener('pointerup', up);
                        addEventListener('pointercancel', up);
                      }}
                    >
                      <span className="block break-words">{k.title}</span>
                      {k.note && <span className="mt-1 line-clamp-2 block text-xs text-muted">{k.note}</span>}
                      {(k.due || !!k.steps?.length) && (
                        <span className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted">
                          {k.due && (
                            <span
                              className={cx(
                                'flex items-center gap-1',
                                // Cards in the last column are finished.
                                k.due < today && i < b.columns.length - 1 && 'font-semibold text-danger',
                              )}
                            >
                              <CalendarDays size={13} />
                              {k.due === today
                                ? tr('Today')
                                : fromDayKey(k.due).toLocaleDateString(undefined, {
                                    day: 'numeric',
                                    month: 'short',
                                  })}
                            </span>
                          )}
                          {!!k.steps?.length && (
                            <span className="flex items-center gap-1 tabular-nums">
                              <ListChecks size={13} />
                              {`${k.steps.filter((x) => x.done).length}/${k.steps.length}`}
                            </span>
                          )}
                        </span>
                      )}
                    </button>
                  </li>
                );
              })}
              {drag?.over === c.id && drag.at >= c.cards.filter((x) => x.id !== drag.id).length && (
                <li aria-hidden className="mb-2 h-1 rounded-full bg-accent" />
              )}
            </ul>
            {adding === c.id ? (
              <form
                className="grid gap-2 p-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  const input = e.currentTarget.elements.namedItem('title') as HTMLInputElement;
                  if (input.value.trim()) patchCol(c.id, { cards: [...c.cards, card(input.value.trim())] });
                  input.value = '';
                }}
              >
                <input
                  name="title"
                  autoFocus
                  aria-label={`New card in ${c.name}`}
                  placeholder="What needs doing?"
                  className="field"
                  onKeyDown={(e) => e.key === 'Escape' && setAdding(null)}
                />
                <div className="flex gap-2">
                  <Button type="submit" tone="primary">
                    Add
                  </Button>
                  <Button tone="ghost" onClick={() => setAdding(null)}>
                    Close
                  </Button>
                </div>
              </form>
            ) : (
              <button type="button" className="row m-1 w-auto! text-muted" onClick={() => setAdding(c.id)}>
                <Plus size={15} /> Add a card
              </button>
            )}
          </section>
        ))}
        <Button
          icon={<Plus size={15} />}
          onClick={() =>
            void askText({ title: 'New column', ok: 'Add' }).then(
              (n) => n && setCols((l) => [...l, { id: uid(), name: n, cards: [] }]),
            )
          }
        >
          Column
        </Button>
      </div>
      {drag && dragged && root.current && (
        <div
          aria-hidden
          className="pointer-events-none absolute z-20 rotate-2 rounded-ui border border-line bg-surface p-2.5 text-sm shadow-pop"
          style={{
            left: drag.x - root.current.parentElement!.getBoundingClientRect().left,
            top: drag.y - root.current.parentElement!.getBoundingClientRect().top,
            width: drag.w,
            borderInlineStart: dragged.color ? `5px solid ${dragged.color}` : undefined,
          }}
        >
          {dragged.title}
        </div>
      )}
      {edit && (
        <Sheet
          title="Card"
          onClose={() => setEdit(null)}
          footer={
            <>
              <Button
                className="me-auto"
                onClick={() => {
                  deleteWithUndo('kanban.boards', edit.card.title, () =>
                    setCols((l) =>
                      l.map((c) => ({ ...c, cards: c.cards.filter((x) => x.id !== edit.card.id) })),
                    ),
                  );
                  setEdit(null);
                }}
              >
                Delete
              </Button>
              <Button onClick={() => setEdit(null)}>Cancel</Button>
              <Button
                tone="primary"
                disabled={!edit.card.title.trim()}
                onClick={() => {
                  const next = { ...edit.card, steps: edit.card.steps?.filter((x) => x.text.trim()) };
                  setCols((l) =>
                    l.map((c) => ({
                      ...c,
                      cards: c.cards.map((x) => (x.id === next.id ? next : x)),
                    })),
                  );
                  const from = b.columns.find((c) => c.cards.some((x) => x.id === edit.card.id))!;
                  if (from.id !== edit.col) moveCard(edit.card.id, edit.col, 999);
                  setEdit(null);
                }}
              >
                Save
              </Button>
            </>
          }
        >
          <Field label="Title">
            <input
              className="field"
              value={edit.card.title}
              onChange={(e) => setEdit({ ...edit, card: { ...edit.card, title: e.target.value } })}
            />
          </Field>
          <Field label="Due">
            <input
              type="date"
              className="field"
              value={edit.card.due ?? ''}
              onChange={(e) => setEdit({ ...edit, card: { ...edit.card, due: e.target.value || undefined } })}
            />
          </Field>
          <StepsField
            ticks
            steps={edit.card.steps}
            onChange={(steps) => setEdit({ ...edit, card: { ...edit.card, steps } })}
          />
          <Field label="Notes">
            <textarea
              className="field"
              rows={5}
              value={edit.card.note}
              onChange={(e) => setEdit({ ...edit, card: { ...edit.card, note: e.target.value } })}
            />
          </Field>
          <div role="group" aria-label="Label colour" className="flex gap-2">
            {COLORS.map((c, i) => (
              <button
                key={c}
                type="button"
                aria-label={tr(COLOR_NAMES[i])}
                title={tr(COLOR_NAMES[i])}
                aria-pressed={edit.card.color === c}
                className="size-8 rounded-full border border-muted aria-pressed:outline-3 aria-pressed:outline-offset-2 aria-pressed:outline-accent"
                style={{ background: c || 'var(--surface)' }}
                onClick={() => setEdit({ ...edit, card: { ...edit.card, color: c } })}
              />
            ))}
          </div>
          <div className="grid gap-1 text-sm">
            <span className="text-muted">Column</span>
            <div className="flex items-center gap-2">
              {([-1, 1] as const).map((d) => {
                const i = b.columns.findIndex((c) => c.id === edit.col);
                const to = b.columns[i + d];
                return (
                  <Button
                    key={d}
                    className={d > 0 ? 'order-3' : ''}
                    aria-label={d < 0 ? 'Previous column' : 'Next column'}
                    disabled={!to}
                    icon={d < 0 ? <ArrowLeft size={15} /> : <ArrowRight size={15} />}
                    onClick={() => setEdit({ ...edit, col: to.id })}
                  />
                );
              })}
              <span className="order-2 min-w-20 text-center font-medium">
                {b.columns.find((c) => c.id === edit.col)?.name}
              </span>
            </div>
          </div>
        </Sheet>
      )}
    </div>
  );
}
