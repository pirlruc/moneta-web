import { useEffect, useId, useRef, type MouseEvent, type ReactNode } from "react";
import { useTranslation } from "react-i18next";

import { groupRows, selectRange } from "../../domain/rowModel.ts";
import { isPlain, openLink } from "./links.ts";
import type { Column, Selection } from "./look.ts";

/**
 * Lines of data on a wide page. A phone gets a `RowList` instead, except for a
 * report with `scroll`, which moves inside its own box.
 */
export function DataTable<Row>(props: {
  readonly caption: string;
  /** Show the caption. Without it, only a screen reader says it. */
  readonly titled?: boolean | undefined;
  readonly columns: readonly Column<Row>[];
  readonly rows: readonly Row[];
  readonly rowId: (row: Row) => string;
  /** The page of a row. The `main` column gets the link, and a click anywhere in the row follows it. */
  readonly rowHref?: ((row: Row) => string) | undefined;
  readonly onNavigate?: ((path: string) => void) | undefined;
  readonly selection?: Selection<Row> | undefined;
  /** A line above the rows that share this label. */
  readonly groupBy?: ((row: Row) => string) | undefined;
  /** For a report with many columns: a box that scrolls, with the first column in place. */
  readonly scroll?: boolean | undefined;
  /** Give `added` of `usePages`, and the focus goes to the first new row. */
  readonly focusRow?: number | null | undefined;
  readonly testId?: string | undefined;
}) {
  const { caption, columns, rows, scroll } = props;
  const id = useId();
  const table = useRef<HTMLTableElement>(null);
  useFocusRow(table, props.focusRow ?? null);
  const groups = props.groupBy === undefined ? [{ label: "", rows }] : groupRows(rows, props.groupBy);
  const width = columns.length + (props.selection === undefined ? 0 : 1);
  const body = (
    <table ref={table} className="table" data-testid={props.testId}>
      <caption id={id} className={props.titled === true ? undefined : "sr-only"}>{caption}</caption>
      <Head columns={columns} rows={rows} rowId={props.rowId} selection={props.selection} />
      {groups.map((group, index) => (
        <tbody key={`${group.label}-${String(index)}`}>
          {group.label === "" ? null : <tr className="table-group"><th scope="rowgroup" colSpan={width}>{group.label}</th></tr>}
          {group.rows.map((row) => <Line key={props.rowId(row)} row={row} {...props} />)}
        </tbody>
      ))}
      <Foot columns={columns} first={props.selection !== undefined} />
    </table>
  );
  return scroll === true ? <div className="table-box" role="region" aria-labelledby={id} tabIndex={0}>{body}</div> : body;
}

function useFocusRow(table: { readonly current: HTMLTableElement | null }, index: number | null): void {
  useEffect(() => {
    if (index !== null) {
      const row = table.current?.querySelectorAll("[data-row]")[index];
      (row?.querySelector<HTMLElement>("a") ?? row?.querySelector<HTMLElement>("input, button, select"))?.focus();
    }
  }, [table, index]);
}

function Head<Row>({ columns, rows, rowId, selection }: {
  readonly columns: readonly Column<Row>[];
  readonly rows: readonly Row[];
  readonly rowId: (row: Row) => string;
  readonly selection: Selection<Row> | undefined;
}) {
  return (
    <thead>
      <tr>
        {selection === undefined ? null : <th scope="col" className="cell-check"><CheckAll ids={rows.map(rowId)} selection={selection} /></th>}
        {columns.map((column) => (
          <th key={column.id} scope="col" className={lookOf(column)} aria-sort={column.sort}>
            {column.onSort === undefined ? column.header : <button type="button" onClick={column.onSort}>{column.header}</button>}
          </th>
        ))}
      </tr>
    </thead>
  );
}

/** Selects every loaded row. It shows a line when only some are. */
function CheckAll<Row>({ ids, selection }: { readonly ids: readonly string[]; readonly selection: Selection<Row> }) {
  const { t } = useTranslation();
  const box = useRef<HTMLInputElement>(null);
  const count = ids.filter((id) => selection.selected.has(id)).length;
  const all = count > 0 && count === ids.length;
  useEffect(() => {
    if (box.current !== null) {
      box.current.indeterminate = count > 0 && !all;
    }
  }, [count, all]);
  return (
    <input
      ref={box}
      type="checkbox"
      aria-label={t("kit.rows.all")}
      checked={all}
      onChange={() => { selection.onChange(all ? new Set() : new Set(ids)); }}
    />
  );
}

function Line<Row>({ row, columns, rows, rowId, rowHref, onNavigate, selection }: {
  readonly row: Row;
  readonly columns: readonly Column<Row>[];
  readonly rows: readonly Row[];
  readonly rowId: (row: Row) => string;
  readonly rowHref?: ((row: Row) => string) | undefined;
  readonly onNavigate?: ((path: string) => void) | undefined;
  readonly selection?: Selection<Row> | undefined;
}) {
  const href = rowHref?.(row);
  const go = onNavigate ?? (() => undefined);
  const follow = (event: MouseEvent) => {
    if (href !== undefined && isPlain(event) && isEmptySpace(event)) {
      go(href);
    }
  };
  return (
    <tr data-row={rowId(row)} className={href === undefined ? undefined : "row-link"} onClick={follow}>
      {selection === undefined ? null : <td className="cell-check"><CheckRow row={row} rows={rows} rowId={rowId} selection={selection} /></td>}
      {columns.map((column) => (
        <Cell key={column.id} column={column}>
          {column.main === true && href !== undefined ? <a href={href} onClick={openLink(go)}>{column.cell(row)}</a> : column.cell(row)}
        </Cell>
      ))}
    </tr>
  );
}

/** Not on a control, and not at the end of a text that was just marked. */
function isEmptySpace(event: MouseEvent): boolean {
  const onControl = event.target instanceof Element && event.target.closest("a, button, input, select, label") !== null;
  return !onControl && (window.getSelection()?.toString() ?? "") === "";
}

function Cell<Row>({ column, children }: { readonly column: Column<Row>; readonly children: ReactNode }) {
  return column.main === true
    ? <th scope="row" className={lookOf(column)}>{children}</th>
    : <td className={lookOf(column)}>{children}</td>;
}

/** Shift and a click select every row from the last one that was clicked. */
function CheckRow<Row>({ row, rows, rowId, selection }: {
  readonly row: Row;
  readonly rows: readonly Row[];
  readonly rowId: (row: Row) => string;
  readonly selection: Selection<Row>;
}) {
  const id = rowId(row);
  return (
    <input
      type="checkbox"
      aria-label={selection.label(row)}
      checked={selection.selected.has(id)}
      onChange={(event) => {
        const { nativeEvent, currentTarget } = event;
        const from = "shiftKey" in nativeEvent && nativeEvent.shiftKey === true ? lastOf(currentTarget) : null;
        remember(currentTarget, id);
        selection.onChange(selectRange(rows.map(rowId), selection.selected, from, id, currentTarget.checked));
      }}
    />
  );
}

/** The row that was clicked last stays on the table itself, because nothing on screen depends on it. */
const LAST = new WeakMap<Element, string>();

function lastOf(box: Element): string | null {
  const table = box.closest("table");
  return table === null ? null : LAST.get(table) ?? null;
}

function remember(box: Element, id: string): void {
  const table = box.closest("table");
  if (table !== null) {
    LAST.set(table, id);
  }
}

function Foot<Row>({ columns, first }: { readonly columns: readonly Column<Row>[]; readonly first: boolean }) {
  if (columns.every((column) => column.foot === undefined)) {
    return null;
  }
  return (
    <tfoot>
      <tr>
        {first ? <td /> : null}
        {columns.map((column) => <Cell key={column.id} column={column}>{column.foot}</Cell>)}
      </tr>
    </tfoot>
  );
}

function lookOf<Row>(column: Column<Row>): string | undefined {
  const names = [column.align === "end" ? "cell-end" : "", column.wide === true ? "cell-wide" : "", column.spare === true ? "cell-spare" : ""];
  return names.filter((name) => name !== "").join(" ") || undefined;
}
