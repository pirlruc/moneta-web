/** One category of a stack or one line. A slot belongs to the category, so a filter never changes its colour. */
export interface Series {
  readonly code: string;
  readonly label: string;
  /** 1 to 12, or null for a series that has no colour of its own. */
  readonly slot: number | null;
}

/** One part of a column, from the bottom up. */
export interface Segment {
  readonly code: string;
  readonly label: string;
  readonly slot: number | null;
  readonly minor: number;
  /** Where it starts, in cents from the bottom of the stack. */
  readonly from: number;
}

const SLOTS = 12;

/** The slot of a category: its place in the fixed order. The thirteenth has none. */
export function slotOf(order: readonly string[], code: string): number | null {
  const at = order.indexOf(code);
  return at >= 0 && at < SLOTS ? at + 1 : null;
}

/**
 * Stack the amounts of one column in the order of the series. A series without a
 * slot goes into one last part named `other`. A refund cannot be drawn in a
 * stack, so only an amount above zero is.
 */
export function stackOf(amounts: Readonly<Record<string, number>>, series: readonly Series[], other: string): readonly Segment[] {
  const rest = series.filter((item) => item.slot === null).reduce((sum, item) => sum + (amounts[item.code] ?? 0), 0);
  const parts = [
    ...series.filter((item) => item.slot !== null).map((item) => ({ ...item, minor: amounts[item.code] ?? 0 })),
    { code: "", label: other, slot: null, minor: rest },
  ].filter((part) => part.minor > 0);
  let from = 0;
  return parts.map((part) => {
    const segment = { ...part, from };
    from += part.minor;
    return segment;
  });
}

/** A mark: its group, and its place in the group. */
export interface MarkPlace {
  readonly group: number;
  readonly item: number;
}

/**
 * The mark after an arrow key. Left and right change the group. Up and down
 * change the place in the group, or the group when each one has a single mark.
 * Null for another key, and at an end.
 */
export function moveMark(sizes: readonly number[], at: MarkPlace, key: string): MarkPlace | null {
  const single = sizes.every((size) => size === 1);
  const step = ALONG[key];
  if (step !== undefined && !single) {
    return existing(sizes, at, { group: at.group, item: at.item + step });
  }
  const across: Readonly<Record<string, number>> = {
    ArrowLeft: at.group - 1,
    ArrowUp: at.group - 1,
    ArrowRight: at.group + 1,
    ArrowDown: at.group + 1,
    Home: 0,
    End: sizes.length - 1,
  };
  const group = across[key] ?? at.group;
  return existing(sizes, at, { group, item: Math.min(at.item, (sizes[group] ?? 1) - 1) });
}

const ALONG: Readonly<Record<string, number>> = { ArrowUp: 1, ArrowDown: -1 };

function existing(sizes: readonly number[], at: MarkPlace, next: MarkPlace): MarkPlace | null {
  const known = next.item >= 0 && next.item < (sizes[next.group] ?? 0);
  return known && (next.group !== at.group || next.item !== at.item) ? next : null;
}
