import type { Client } from "openapi-fetch";

import { problemCode } from "./errors.ts";
import {
  readCursor,
  readRows,
  readRun,
  readScopes,
  type DiffRow,
  type RunView,
  type RunWindow,
  type ScopeChoice,
} from "../domain/reclassify.ts";
import type { components, paths } from "../generated/schema.ts";

type ApplyBody = components["schemas"]["ApplyBody"];

interface AccountChoice {
  readonly id: string;
  readonly name: string;
}

export interface RunPage {
  readonly run: RunView;
  readonly rows: readonly DiffRow[];
  readonly scopes: readonly ScopeChoice[];
  readonly accounts: readonly AccountChoice[];
  readonly complete: boolean;
}

export interface ApplyOutcome {
  readonly status: string;
  readonly written: number;
  readonly jobId: string;
}

/** Preview, read, apply, and undo. Applying queues a job. It does not register an import. */
export interface RunActions {
  readonly preview: (value: RunWindow) => Promise<{ readonly id: string } | { readonly code: string }>;
  readonly load: (id: string) => Promise<RunPage | { readonly code: string }>;
  readonly apply: (id: string, hash: string, body: ApplyBody) => Promise<ApplyOutcome | { readonly code: string }>;
  readonly revert: (id: string) => Promise<{ readonly reverted: number; readonly skipped: number } | { readonly code: string }>;
}

const CAP = 5;

/** Engine calls for a reclassify preview. */
export function runActions(api: Client<paths>): RunActions {
  return {
    preview: (value) => previewRun(api, value),
    load: (id) => loadRun(api, id),
    apply: (id, hash, body) => applyRun(api, id, hash, body),
    revert: (id) => revertRun(api, id),
  };
}

/** Store a preview of the current rules. Registered lines stay as they are. */
export async function previewRun(api: Client<paths>, value: RunWindow): Promise<{ readonly id: string } | { readonly code: string }> {
  const sent = await api.POST("/api/v1/reclassify-runs", { body: { kind: "ruleset", filter: filterOf(value) } });
  if (!sent.response.ok) {
    return { code: problemCode(payload(sent)) };
  }
  const run = readRun(payload(sent));
  return run === null ? { code: "invalid_body" } : { id: run.id };
}

/** One preview, its lines, and the scope codes those lines name. */
export async function loadRun(api: Client<paths>, id: string): Promise<RunPage | { readonly code: string }> {
  const sent = await api.GET("/api/v1/reclassify-runs/{run_id}", { params: { path: { run_id: id } } });
  const scopes = await api.GET("/api/v1/scopes", { params: { query: { limit: 200 } } });
  const accounts = await api.GET("/api/v1/accounts", { params: { query: { limit: 200 } } });
  if (!sent.response.ok) {
    return { code: problemCode(payload(sent)) };
  }
  const run = readRun(payload(sent));
  if (run === null || !scopes.response.ok) {
    return { code: run === null ? "invalid_body" : problemCode(payload(scopes)) };
  }
  const page = await loadRows(api, id);
  if ("code" in page) {
    return page;
  }
  return { run, rows: page.rows, scopes: readScopes(scopes.data), accounts: readAccounts(accounts.data), complete: page.complete };
}

/** Queue the accepted lines when the preview hash still matches. */
export async function applyRun(
  api: Client<paths>,
  id: string,
  hash: string,
  body: ApplyBody,
): Promise<ApplyOutcome | { readonly code: string }> {
  const sent = await api.POST("/api/v1/reclassify-runs/{run_id}:apply", {
    params: { path: { run_id: id }, header: { "if-match": hash } },
    body,
  });
  if (!sent.response.ok) {
    return { code: problemCode(payload(sent)) };
  }
  return readApply(payload(sent));
}

/** Restore lines that still match the applied preview. */
export async function revertRun(
  api: Client<paths>,
  id: string,
): Promise<{ readonly reverted: number; readonly skipped: number } | { readonly code: string }> {
  const sent = await api.POST("/api/v1/reclassify-runs/{run_id}:revert", { params: { path: { run_id: id } } });
  if (!sent.response.ok) {
    return { code: problemCode(payload(sent)) };
  }
  return readRevert(payload(sent));
}

async function loadRows(api: Client<paths>, id: string): Promise<{ readonly rows: readonly DiffRow[]; readonly complete: boolean } | { readonly code: string }> {
  const rows: DiffRow[] = [];
  let cursor = "";
  let page = 0;
  let complete = false;
  while (page < CAP) {
    const sent = await api.GET("/api/v1/reclassify-runs/{run_id}/items", {
      params: { path: { run_id: id }, query: itemQuery(cursor) },
    });
    if (!sent.response.ok) {
      return { code: problemCode(payload(sent)) };
    }
    rows.push(...readRows(payload(sent)));
    const next = readCursor(payload(sent));
    page += 1;
    if (next === null) {
      complete = true;
      break;
    }
    cursor = next;
  }
  return { rows, complete };
}

function itemQuery(cursor: string): never {
  const query: { limit: number; cursor?: string } = { limit: 200 };
  if (cursor !== "") {
    query.cursor = cursor;
  }
  return query as never;
}

function filterOf(value: RunWindow): { from: string; to: string; include_manual: boolean; account_ids?: string[] } {
  const filter = { from: value.from, to: value.to, include_manual: value.includeManual };
  if (value.accountId === "") {
    return filter;
  }
  return { ...filter, account_ids: [value.accountId] };
}

function readApply(value: unknown): ApplyOutcome | { readonly code: string } {
  const body = record(value);
  const written = whole(body?.written);
  if (body === null || typeof body.status !== "string" || written === null) {
    return { code: "invalid_body" };
  }
  return { status: body.status, written, jobId: typeof body.job_id === "string" ? body.job_id : "" };
}

function readRevert(value: unknown): { readonly reverted: number; readonly skipped: number } | { readonly code: string } {
  const body = record(value);
  const reverted = whole(body?.reverted);
  const skipped = whole(body?.skipped_modified);
  if (reverted === null || skipped === null) {
    return { code: "invalid_body" };
  }
  return { reverted, skipped };
}

function readAccounts(value: unknown): readonly AccountChoice[] {
  const body = record(value);
  if (body === null || !Array.isArray(body.items)) {
    return [];
  }
  return body.items.flatMap(readAccount);
}

function readAccount(value: unknown): AccountChoice[] {
  const body = record(value);
  if (body === null || typeof body.id !== "string" || body.id === "") {
    return [];
  }
  const name = typeof body.name === "string" && body.name !== "" ? body.name : body.id;
  return [{ id: body.id, name }];
}

function payload(sent: { readonly data?: unknown; readonly error?: unknown }): unknown {
  return sent.error ?? sent.data;
}

function record(value: unknown): Record<string, unknown> | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return null;
  }
  return Object.fromEntries(Object.entries(value));
}

function whole(value: unknown): number | null {
  if (typeof value !== "number" || !Number.isInteger(value)) {
    return null;
  }
  return value;
}
