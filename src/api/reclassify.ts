import type { Client } from "openapi-fetch";

import { dataOf, firstFailure, isFailure, outcome, parsed, type Failure } from "./outcome.ts";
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
  readonly preview: (value: RunWindow) => Promise<{ readonly id: string } | Failure>;
  readonly load: (id: string) => Promise<RunPage | Failure>;
  readonly apply: (id: string, hash: string, body: ApplyBody) => Promise<ApplyOutcome | Failure>;
  readonly revert: (id: string) => Promise<{ readonly reverted: number; readonly skipped: number } | Failure>;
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
export async function previewRun(api: Client<paths>, value: RunWindow): Promise<{ readonly id: string } | Failure> {
  const sent = await outcome(api.POST("/api/v1/reclassify-runs", { body: { kind: "ruleset", filter: filterOf(value) } }));
  return parsed(sent, (data) => {
    const run = readRun(data);
    return run === null ? null : { id: run.id };
  });
}

/** One preview, its lines, and the scope codes those lines name. */
export async function loadRun(api: Client<paths>, id: string): Promise<RunPage | Failure> {
  const sent = await outcome(api.GET("/api/v1/reclassify-runs/{run_id}", { params: { path: { run_id: id } } }));
  const scopes = await outcome(api.GET("/api/v1/scopes", { params: { query: { limit: 200 } } }));
  const accounts = await outcome(api.GET("/api/v1/accounts", { params: { query: { limit: 200 } } }));
  const failed = firstFailure(sent, scopes, accounts);
  if (failed !== null) {
    return failed;
  }
  const run = parsed(sent, readRun);
  if (isFailure(run)) {
    return run;
  }
  const page = await loadRows(api, id);
  if (isFailure(page)) {
    return page;
  }
  return {
    run,
    rows: page.rows,
    scopes: readScopes(dataOf(scopes)),
    accounts: readAccounts(dataOf(accounts)),
    complete: page.complete,
  };
}

/** Queue the accepted lines when the preview hash still matches. */
export async function applyRun(
  api: Client<paths>,
  id: string,
  hash: string,
  body: ApplyBody,
): Promise<ApplyOutcome | Failure> {
  const sent = await outcome(api.POST("/api/v1/reclassify-runs/{run_id}:apply", {
    params: { path: { run_id: id }, header: { "if-match": hash } },
    body,
  }));
  return parsed(sent, readApply);
}

/** Restore lines that still match the applied preview. */
export async function revertRun(
  api: Client<paths>,
  id: string,
): Promise<{ readonly reverted: number; readonly skipped: number } | Failure> {
  const sent = await outcome(api.POST("/api/v1/reclassify-runs/{run_id}:revert", { params: { path: { run_id: id } } }));
  return parsed(sent, readRevert);
}

async function loadRows(api: Client<paths>, id: string): Promise<{ readonly rows: readonly DiffRow[]; readonly complete: boolean } | Failure> {
  const rows: DiffRow[] = [];
  let cursor = "";
  let page = 0;
  let complete = false;
  while (page < CAP) {
    const sent = await outcome(api.GET("/api/v1/reclassify-runs/{run_id}/items", {
      params: { path: { run_id: id }, query: itemQuery(cursor) },
    }));
    if (sent.kind !== "ok") {
      return sent;
    }
    rows.push(...readRows(sent.data));
    const next = readCursor(sent.data);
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

function readApply(value: unknown): ApplyOutcome | null {
  const body = record(value);
  const written = whole(body?.written);
  if (body === null || typeof body.status !== "string" || written === null) {
    return null;
  }
  return { status: body.status, written, jobId: typeof body.job_id === "string" ? body.job_id : "" };
}

function readRevert(value: unknown): { readonly reverted: number; readonly skipped: number } | null {
  const body = record(value);
  const reverted = whole(body?.reverted);
  const skipped = whole(body?.skipped_modified);
  if (reverted === null || skipped === null) {
    return null;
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
