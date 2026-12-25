/** One part of a registered line. Amounts are minor units. */
export interface SplitRow {
  readonly key: string;
  readonly amountMinor: number;
  readonly scopeId: string;
  readonly categoryId: string;
  readonly subcategoryId: string | null;
  readonly tagNames: readonly string[];
  readonly tagsKnown: boolean;
  readonly note: string;
  readonly source: string;
  readonly percent: number;
}

/** The editor's rows and the line total they must match. */
export interface SplitState {
  readonly total: number;
  readonly rows: readonly SplitRow[];
  readonly nextKey: number;
  readonly mode: "amount" | "percent";
}

/** What the editor can do. Saving stays outside this reducer. */
export type SplitEvent =
  | { readonly type: "amount"; readonly key: string; readonly amountMinor: number }
  | { readonly type: "scope"; readonly key: string; readonly scopeId: string }
  | { readonly type: "category"; readonly key: string; readonly categoryId: string }
  | { readonly type: "note"; readonly key: string; readonly note: string }
  | { readonly type: "percent"; readonly key: string; readonly percent: number }
  | { readonly type: "add" }
  | { readonly type: "remove"; readonly key: string }
  | { readonly type: "equal" }
  | { readonly type: "percentMode" }
  | { readonly type: "applyPercent" };

export interface ScopeTotal {
  readonly scopeId: string;
  readonly count: number;
  readonly totalMinor: number;
}

/** An integer percent from 0 to 100, or null. */
export function parsePercent(text: string): number | null {
  if (!/^\d{1,3}$/.test(text)) {
    return null;
  }
  const value = Number(text);
  if (value > 100) {
    return null;
  }
  return value;
}

/** Shares of `total` across `count` parts. The first parts take the remainder. */
export function equalShares(total: number, count: number): readonly number[] {
  if (count <= 0) {
    return [];
  }
  const base = Math.trunc(total / count);
  const extra = total - base * count;
  const step = extra < 0 ? -1 : 1;
  const heads = Math.abs(extra);
  const shares: number[] = [];
  for (let index = 0; index < count; index += 1) {
    shares.push(base + (index < heads ? step : 0));
  }
  return shares;
}

/** Turn percents that sum to 100 into minor units. Anything else is refused. */
export function percentShares(total: number, percents: readonly number[]): readonly number[] | null {
  if (sum(percents) !== 100 || percents.length === 0) {
    return null;
  }
  const base = percents.map((percent) => Math.trunc((total * percent) / 100));
  const order = percents.map((percent, index) => ({
    index,
    rest: Math.abs((total * percent) % 100),
  }));
  order.sort((leftRow, rightRow) => rightRow.rest - leftRow.rest || leftRow.index - rightRow.index);
  return spreadRemainder([...base], order, total - sum(base));
}

function spreadRemainder(
  shares: number[],
  order: readonly { readonly index: number }[],
  left: number,
): number[] {
  const step = left < 0 ? -1 : 1;
  let remaining = left;
  for (const entry of order) {
    if (remaining === 0) {
      return shares;
    }
    const at = entry.index;
    const current = shares[at];
    if (current === undefined) {
      return shares;
    }
    shares[at] = current + step;
    remaining -= step;
  }
  return shares;
}

/** Signed gap between the line and its parts. Zero is a complete split. */
export function remainder(total: number, amounts: readonly number[]): number {
  return total - sum(amounts);
}

/** True when each scope holds the same minor-unit total. */
export function sameScopes(
  before: readonly { readonly scopeId: string; readonly amountMinor: number }[],
  after: readonly { readonly scopeId: string; readonly amountMinor: number }[],
): boolean {
  return scopeKey(before) === scopeKey(after);
}

/** The summary sent when a save moves money between scopes. */
export function scopeSummary(
  rows: readonly { readonly scopeId: string; readonly amountMinor: number }[],
  total: number,
): { readonly byScope: readonly ScopeTotal[]; readonly totalCount: number; readonly totalMinor: number } {
  const buckets = new Map<string, { count: number; totalMinor: number }>();
  const seen = new Set<string>();
  for (const row of rows) {
    const current = buckets.get(row.scopeId) ?? { count: 0, totalMinor: 0 };
    current.totalMinor += row.amountMinor;
    if (!seen.has(row.scopeId)) {
      current.count += 1;
      seen.add(row.scopeId);
    }
    buckets.set(row.scopeId, current);
  }
  const byScope: ScopeTotal[] = [];
  for (const [scopeId, found] of buckets) {
    byScope.push({ scopeId, count: found.count, totalMinor: found.totalMinor });
  }
  return { byScope, totalCount: 1, totalMinor: total };
}

/** Apply one editor event. */
export function reduceSplit(state: SplitState, event: SplitEvent): SplitState {
  if (event.type === "add") {
    return addRow(state);
  }
  if (event.type === "remove") {
    return removeRow(state, event.key);
  }
  if (event.type === "equal") {
    return withAmounts(state, equalShares(state.total, state.rows.length));
  }
  if (event.type === "percentMode") {
    return { ...state, mode: "percent", rows: withPercents(state.rows, equalShares(100, state.rows.length)) };
  }
  if (event.type === "applyPercent") {
    return applyPercent(state);
  }
  return editRow(state, event);
}

/** True when the percents on screen are not what the amounts would save. */
export function unappliedPercents(state: SplitState): boolean {
  if (state.mode !== "percent") {
    return false;
  }
  const shares = percentShares(state.total, state.rows.map((row) => row.percent));
  return shares === null || state.rows.some((row, index) => row.amountMinor !== shares[index]);
}

/** A part keeps the line's sign, or it is zero. */
export function signedLike(total: number, amount: number): boolean {
  if (amount === 0) {
    return true;
  }
  if (total === 0) {
    return false;
  }
  return (amount > 0) === (total > 0);
}

function applyPercent(state: SplitState): SplitState {
  const shares = percentShares(state.total, state.rows.map((row) => row.percent));
  if (shares === null) {
    return state;
  }
  return withAmounts(state, shares);
}

function addRow(state: SplitState): SplitState {
  const seed = state.rows[0];
  const row: SplitRow = {
    key: `p${String(state.nextKey)}`,
    amountMinor: 0,
    scopeId: seed?.scopeId ?? "",
    categoryId: seed?.categoryId ?? "",
    subcategoryId: null,
    tagNames: [],
    tagsKnown: true,
    note: "",
    source: "manual",
    percent: 0,
  };
  return { ...state, rows: [...state.rows, row], nextKey: state.nextKey + 1 };
}

function removeRow(state: SplitState, key: string): SplitState {
  if (state.rows.length <= 1) {
    return state;
  }
  return { ...state, rows: state.rows.filter((row) => row.key !== key) };
}

function withAmounts(state: SplitState, shares: readonly number[]): SplitState {
  return {
    ...state,
    mode: "amount",
    rows: state.rows.map((row, index) => ({ ...row, amountMinor: shares[index] ?? row.amountMinor })),
  };
}

function withPercents(rows: readonly SplitRow[], percents: readonly number[]): readonly SplitRow[] {
  return rows.map((row, index) => ({ ...row, percent: percents[index] ?? 0 }));
}

function editRow(state: SplitState, event: Exclude<SplitEvent, { type: "add" | "remove" | "equal" | "percentMode" | "applyPercent" }>): SplitState {
  return {
    ...state,
    rows: state.rows.map((row) => (row.key === event.key ? applyEdit(row, event) : row)),
  };
}

function applyEdit(
  row: SplitRow,
  event: Exclude<SplitEvent, { type: "add" | "remove" | "equal" | "percentMode" | "applyPercent" }>,
): SplitRow {
  if (event.type === "amount") {
    return { ...row, amountMinor: event.amountMinor };
  }
  if (event.type === "scope") {
    return { ...row, scopeId: event.scopeId };
  }
  if (event.type === "category") {
    return { ...row, categoryId: event.categoryId };
  }
  if (event.type === "note") {
    return { ...row, note: event.note };
  }
  return { ...row, percent: event.percent };
}

function scopeKey(rows: readonly { readonly scopeId: string; readonly amountMinor: number }[]): string {
  const totals = new Map<string, number>();
  for (const row of rows) {
    totals.set(row.scopeId, (totals.get(row.scopeId) ?? 0) + row.amountMinor);
  }
  return [...totals.entries()].sort((left, right) => (left[0] < right[0] ? -1 : 1)).map((entry) => `${entry[0]}=${String(entry[1])}`).join("|");
}

function sum(values: readonly number[]): number {
  let total = 0;
  for (const value of values) {
    total += value;
  }
  return total;
}
