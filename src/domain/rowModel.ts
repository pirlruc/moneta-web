/** Rows that follow each other and share a label, such as the lines of one day. */
export interface RowGroup<Row> {
  readonly label: string;
  readonly rows: readonly Row[];
}

/** Cut a list into groups. The order stays, so a label can come back later. */
export function groupRows<Row>(rows: readonly Row[], labelOf: (row: Row) => string): readonly RowGroup<Row>[] {
  const groups: { label: string; rows: Row[] }[] = [];
  for (const row of rows) {
    const label = labelOf(row);
    const last = groups.at(-1);
    if (last?.label === label) {
      last.rows.push(row);
    } else {
      groups.push({ label, rows: [row] });
    }
  }
  return groups;
}

/** Select or clear every row between two, both included. An unknown start means one row. */
export function selectRange(
  ids: readonly string[],
  selected: ReadonlySet<string>,
  from: string | null,
  to: string,
  on: boolean,
): ReadonlySet<string> {
  const end = ids.indexOf(to);
  const start = from === null ? end : ids.indexOf(from);
  const known = start < 0 ? end : start;
  const next = new Set(selected);
  for (const id of ids.slice(Math.min(known, end), Math.max(known, end) + 1)) {
    if (on) {
      next.add(id);
    } else {
      next.delete(id);
    }
  }
  return next;
}
