import { useCallback, useState } from "react";

import type { Failure } from "../api/outcome.ts";
import { useAction, useLoad } from "./remote.ts";

/** One page of a list, and the cursor of the next one. */
export interface Page<Row> {
  readonly rows: readonly Row[];
  readonly next: string | null;
}

export interface Pages<Row> {
  /** Every row that is loaded, or null before the first page. */
  readonly rows: readonly Row[] | null;
  /** Why the first page failed. */
  readonly failure: Failure | null;
  readonly reload: () => void;
  /** Read the next page. */
  readonly more: () => void;
  readonly moreBusy: boolean;
  readonly moreFailure: Failure | null;
  /** There is no page after this one. */
  readonly end: boolean;
  /** The index of the first row of the last page that was added, for the focus. Null before that. */
  readonly added: number | null;
}

interface Tail<Row> {
  readonly first: Page<Row> | null;
  readonly pages: readonly Page<Row>[];
  readonly used: readonly string[];
}

/**
 * A list that grows by one page at a time. A new `read` identity means new
 * filters, so wrap it in `useCallback`. The list ends when the server gives no
 * cursor, or one that was used before (APP-PAGE-001). A page that arrives for
 * earlier filters is dropped (APP-PAGE-003).
 */
export function usePages<Row>(read: (cursor: string | null) => Promise<Page<Row> | Failure>): Pages<Row> {
  const load = useLoad(useCallback(() => read(null), [read]));
  const first = load.value;
  const [held, setHeld] = useState<Tail<Row>>({ first: null, pages: [], used: [] });
  const tail = held.first === first ? held : { first, pages: [], used: [] };
  const action = useAction(String(load.revision));
  const next = nextOf(tail);
  const more = () => {
    if (next !== null) {
      action.run(() => read(next), (page) => {
        setHeld({ first, pages: [...tail.pages, page], used: [...tail.used, next] });
      });
    }
  };
  return {
    ...rowsOf(tail),
    failure: load.failure,
    reload: load.reload,
    more,
    moreBusy: action.busy,
    moreFailure: action.failure,
    end: next === null,
  };
}

/** The cursor of the next page, or null at the end. */
function nextOf<Row>({ first, pages, used }: Tail<Row>): string | null {
  const next = (pages.at(-1) ?? first)?.next ?? null;
  return next === null || used.includes(next) ? null : next;
}

function rowsOf<Row>({ first, pages }: Tail<Row>): Pick<Pages<Row>, "rows" | "added"> {
  if (first === null) {
    return { rows: null, added: null };
  }
  const rows = [first, ...pages].flatMap((page) => page.rows);
  const last = pages.at(-1);
  return { rows, added: last === undefined ? null : rows.length - last.rows.length };
}
