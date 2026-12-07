/** One cursor page. A repeated or missing cursor ends the walk. */
export interface Page<T> {
  readonly items: readonly T[];
  readonly next_cursor: string | null;
}

/** The walk stopped after the hard page cap. */
export class PageCapError extends Error {
  constructor() {
    super("page cap");
    this.name = "PageCapError";
  }
}

/**
 * Load every page. Stop when `next_cursor` is null or equals the cursor
 * just sent. Never request more than `cap` pages (APP-PAGE-001).
 */
export async function fetchAllPages<T>(
  load: (cursor: string | null) => Promise<Page<T>>,
  cap = 100,
): Promise<T[]> {
  const out: T[] = [];
  let cursor: string | null = null;
  for (let page = 0; page < cap; page += 1) {
    const body = await load(cursor);
    out.push(...body.items);
    const next = body.next_cursor;
    if (next === null || next === cursor) {
      return out;
    }
    cursor = next;
  }
  throw new PageCapError();
}
