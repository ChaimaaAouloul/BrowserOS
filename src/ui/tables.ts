/** Edits a table inside a rich text. Joined cells count as one. */
export type TableEdit = 'row' | 'column' | 'delete-row' | 'delete-column' | 'delete-table';

const make = (like: Element) => {
  const c = document.createElement(like.tagName);
  c.innerHTML = '<br>';
  return c;
};
/** Returns the cell that should have the caret next. */
export function editTable(cell: HTMLTableCellElement, what: TableEdit): HTMLTableCellElement | null {
  const table = cell.closest('table');
  const row = cell.closest('tr');
  if (!table || !row) return null;
  const at = [...row.cells].indexOf(cell);
  if (what === 'row') {
    const added = document.createElement('tr');
    for (const c of row.cells) for (let i = 0; i < c.colSpan; i++) added.append(make(c));
    row.after(added);
    return added.cells[at] ?? added.cells[0];
  }
  if (what === 'column') {
    for (const r of table.rows) {
      const c = r.cells[Math.min(at, r.cells.length - 1)];
      if (c) c.after(make(c));
    }
    return row.cells[at + 1];
  }
  if (what === 'delete-row') {
    const next = (row.nextElementSibling ?? row.previousElementSibling) as HTMLTableRowElement | null;
    row.remove();
    if (next?.cells.length) return next.cells[Math.min(at, next.cells.length - 1)];
  } else if (what === 'delete-column') {
    for (const r of table.rows) r.cells[at]?.remove();
    const left = row.cells[Math.min(at, row.cells.length - 1)];
    if (left) return left;
  }
  table.remove();
  return null;
}
/** The cell after or before this one, or null at the edge of the table. */
export function nextCell(cell: HTMLTableCellElement, step: 1 | -1): HTMLTableCellElement | null {
  const all = [...(cell.closest('table')?.querySelectorAll<HTMLTableCellElement>('td, th') ?? [])];
  return all[all.indexOf(cell) + step] ?? null;
}
