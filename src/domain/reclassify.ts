/** A reclassify preview. Opening it does not change a registered line. */

export interface Part {
  readonly scope: string;
  readonly category: string;
  readonly amount: number;
}

export interface DiffRow {
  readonly txnId: string;
  readonly before: readonly Part[];
  readonly after: readonly Part[];
  readonly scopeChange: boolean;
  readonly applied: boolean;
}

export interface RunView {
  readonly id: string;
  readonly status: string;
  readonly hash: string;
  readonly wouldChange: number;
  readonly scopeChanges: number;
  readonly unchanged: number;
  readonly skippedManual: number;
  readonly skippedLinked: number;
}

export interface RunWindow {
  readonly from: string;
  readonly to: string;
  readonly accountId: string;
  readonly includeManual: boolean;
}

export interface ScopeChoice {
  readonly id: string;
  readonly code: string;
}

interface AttestationBody {
  readonly by_scope: readonly { readonly scope_id: string; readonly count: number; readonly total_minor: number }[];
  readonly total_count: number;
  readonly total_minor: number;
}

export type AttestResult =
  | { readonly kind: "none" }
  | { readonly kind: "missing" }
  | { readonly kind: "ready"; readonly body: AttestationBody };

const PREFIX = "/rules/runs/";

/** The preview id on `/rules/runs/:id`. */
export function runId(path: string): string | null {
  const bare = path.split("?")[0] ?? path;
  if (!bare.startsWith(PREFIX)) {
    return null;
  }
  const id = bare.slice(PREFIX.length);
  if (id === "" || id.includes("/")) {
    return null;
  }
  return id;
}

/** Whether the window has two ordered dates. */
export function windowReady(value: RunWindow): boolean {
  return value.from !== "" && value.to !== "" && value.from <= value.to;
}

/** Address of a stored preview, keeping the window that produced it. */
export function runHref(id: string, value: RunWindow): string {
  const params = new URLSearchParams();
  params.set("from", value.from);
  params.set("to", value.to);
  params.set("manual", value.includeManual ? "1" : "0");
  if (value.accountId !== "") {
    params.set("account", value.accountId);
  }
  return `${PREFIX}${id}?${params.toString()}`;
}

/** The window carried on the preview address. */
export function windowOf(path: string): RunWindow {
  const params = new URLSearchParams(path.split("?")[1] ?? "");
  return {
    from: params.get("from") ?? "",
    to: params.get("to") ?? "",
    accountId: params.get("account") ?? "",
    includeManual: params.get("manual") === "1",
  };
}

/** Scope moves. Each one is accepted on its own. */
export function scopeRows(rows: readonly DiffRow[]): readonly DiffRow[] {
  return rows.filter((row) => row.scopeChange);
}

/** Category moves. One toggle accepts every row. */
export function labelRows(rows: readonly DiffRow[]): readonly DiffRow[] {
  return rows.filter((row) => !row.scopeChange);
}

/** The preview document. A missing hash or count is not a preview. */
export function readRun(value: unknown): RunView | null {
  const body = record(value);
  if (body === null) {
    return null;
  }
  const counts = countsOf(body);
  if (counts === null || typeof body.id !== "string" || typeof body.status !== "string" || typeof body.result_hash !== "string") {
    return null;
  }
  return {
    id: body.id,
    status: body.status,
    hash: body.result_hash,
    wouldChange: counts.would,
    scopeChanges: counts.scopes,
    unchanged: counts.same,
    skippedManual: counts.manuals,
    skippedLinked: counts.linked,
  };
}

/** One page of previewed lines. A bad row is dropped. */
export function readRows(value: unknown): readonly DiffRow[] {
  const body = record(value);
  if (body === null || !Array.isArray(body.items)) {
    return [];
  }
  return body.items.flatMap(readRow);
}

/** The next page, or null on the last page. */
export function readCursor(value: unknown): string | null {
  const body = record(value);
  return body !== null && typeof body.next_cursor === "string" ? body.next_cursor : null;
}

/** Scope choices. A row without a code is skipped. */
export function readScopes(value: unknown): readonly ScopeChoice[] {
  const body = record(value);
  if (body === null || !Array.isArray(body.items)) {
    return [];
  }
  return body.items.flatMap(readScope);
}

/** The summary for the lines that will be written. Null when a scope code is unknown. */
export function attestChosen(
  rows: readonly DiffRow[],
  scopes: readonly ScopeChoice[],
  acceptLabels: boolean,
  scopeIds: readonly string[],
): AttestResult {
  const chosen = picked(rows, acceptLabels, scopeIds);
  const moving = chosen.some((row) => row.scopeChange);
  if (!moving) {
    return { kind: "none" };
  }
  const body = summarize(chosen, new Map(scopes.map((scope) => [scope.code, scope.id])));
  return body === null ? { kind: "missing" } : { kind: "ready", body };
}

function countsOf(body: Record<string, unknown>): { readonly would: number; readonly scopes: number; readonly same: number; readonly manuals: number; readonly linked: number } | null {
  return countsFrom(record(body.counts));
}

function countsFrom(counts: Record<string, unknown> | null): { readonly would: number; readonly scopes: number; readonly same: number; readonly manuals: number; readonly linked: number } | null {
  if (counts === null) {
    return null;
  }
  const head = pair(whole(counts.would_change), whole(counts.scope_changes));
  const tail = triple(whole(counts.unchanged), whole(counts.skipped_manual), whole(counts.skipped_linked));
  if (head === null || tail === null) {
    return null;
  }
  return { would: head.left, scopes: head.right, same: tail.same, manuals: tail.manuals, linked: tail.linked };
}

function pair(left: number | null, right: number | null): { readonly left: number; readonly right: number } | null {
  if (left === null || right === null) {
    return null;
  }
  return { left, right };
}

function triple(same: number | null, manuals: number | null, linked: number | null): { readonly same: number; readonly manuals: number; readonly linked: number } | null {
  if (same === null || manuals === null || linked === null) {
    return null;
  }
  return { same, manuals, linked };
}

function readRow(value: unknown): DiffRow[] {
  const body = record(value);
  if (body === null || typeof body.txn_id !== "string") {
    return [];
  }
  const before = record(body.before);
  const after = record(body.after);
  return [{
    txnId: body.txn_id,
    before: partsOf(before?.parts),
    after: partsOf(after?.parts),
    scopeChange: body.scope_change === true,
    applied: body.applied === true,
  }];
}

function readScope(value: unknown): ScopeChoice[] {
  const body = record(value);
  if (body === null || typeof body.id !== "string" || typeof body.code !== "string" || body.code === "") {
    return [];
  }
  return [{ id: body.id, code: body.code }];
}

function partsOf(value: unknown): readonly Part[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.flatMap(readPart);
}

function readPart(value: unknown): Part[] {
  const body = record(value);
  const amount = whole(body?.amount_minor);
  if (body === null || amount === null) {
    return [];
  }
  return [{ scope: text(body.scope_code), category: text(body.category_code), amount }];
}

function picked(rows: readonly DiffRow[], acceptLabels: boolean, scopeIds: readonly string[]): readonly DiffRow[] {
  const wanted = new Set(scopeIds);
  return rows.filter((row) => (row.scopeChange ? wanted.has(row.txnId) : acceptLabels));
}

function summarize(rows: readonly DiffRow[], ids: ReadonlyMap<string, string>): AttestationBody | null {
  const buckets = new Map<string, { count: number; total: number }>();
  let total = 0;
  for (const row of rows) {
    total += amountOf(row.after);
    if (!addParts(row.after, buckets, ids)) {
      return null;
    }
  }
  return {
    by_scope: [...buckets.entries()].map(([scopeId, bucket]) => ({
      scope_id: scopeId,
      count: bucket.count,
      total_minor: bucket.total,
    })),
    total_count: rows.length,
    total_minor: total,
  };
}

function amountOf(parts: readonly Part[]): number {
  return parts.reduce((sum, part) => sum + part.amount, 0);
}

function addParts(parts: readonly Part[], buckets: Map<string, { count: number; total: number }>, ids: ReadonlyMap<string, string>): boolean {
  const seen = new Set<string>();
  for (const part of parts) {
    const id = ids.get(part.scope);
    if (id === undefined || id === "") {
      return false;
    }
    const bucket = buckets.get(id) ?? { count: 0, total: 0 };
    bucket.total += part.amount;
    if (!seen.has(id)) {
      bucket.count += 1;
      seen.add(id);
    }
    buckets.set(id, bucket);
  }
  return true;
}

function record(value: unknown): Record<string, unknown> | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return null;
  }
  return Object.fromEntries(Object.entries(value));
}

function text(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function whole(value: unknown): number | null {
  if (typeof value !== "number" || !Number.isInteger(value)) {
    return null;
  }
  return value;
}
