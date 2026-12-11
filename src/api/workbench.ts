import type { Client } from "openapi-fetch";

import { problemCode } from "./errors.ts";
import {
  readAlias,
  readAliases,
  readCursor,
  readDocument,
  readFindings,
  readPlan,
  readRevisions,
  readSuggestions,
  type Alias,
  type Finding,
  type ImportPlan,
  type Revision,
  type RuleFile,
  type Suggestion,
} from "../domain/workbench.ts";
import type { components, paths } from "../generated/schema.ts";

type AliasDraft = components["schemas"]["AliasDraft"];
type Conflict = "skip" | "replace" | "rename";

export interface BenchActions {
  readonly suggestions: () => Promise<{ readonly items: readonly Suggestion[]; readonly complete: boolean } | { readonly code: string }>;
  readonly accept: (id: string) => Promise<{ readonly draft: unknown } | { readonly code: string }>;
  readonly dismiss: (id: string, snooze: boolean) => Promise<{ readonly status: string } | { readonly code: string }>;
  readonly findings: () => Promise<{ readonly items: readonly Finding[]; readonly complete: boolean } | { readonly code: string }>;
  readonly lint: () => Promise<{ readonly jobId: string } | { readonly code: string }>;
  readonly aliases: () => Promise<{ readonly items: readonly Alias[]; readonly complete: boolean } | { readonly code: string }>;
  readonly createAlias: (body: AliasDraft) => Promise<Alias | { readonly code: string }>;
  readonly deleteAlias: (id: string) => Promise<{ readonly ok: true } | { readonly code: string }>;
  readonly exportRules: () => Promise<RuleFile | { readonly code: string }>;
  readonly importRules: (mode: "preview" | "apply", conflict: Conflict, document: RuleFile) => Promise<ImportPlan | { readonly code: string }>;
  readonly revisions: (id: string) => Promise<{ readonly items: readonly Revision[] } | { readonly code: string }>;
  readonly restore: (id: string, version: number) => Promise<{ readonly ok: true } | { readonly code: string }>;
}

const CAP = 5;

/** History, suggestions, diagnostics, aliases, and portability. None register a line. */
export function benchActions(api: Client<paths>): BenchActions {
  return {
    suggestions: () => loadSuggestions(api),
    accept: (id) => acceptSuggestion(api, id),
    dismiss: (id, snooze) => dismissSuggestion(api, id, snooze),
    findings: () => loadFindings(api),
    lint: () => lintNow(api),
    aliases: () => loadAliases(api),
    createAlias: (body) => createAlias(api, body),
    deleteAlias: (id) => deleteAlias(api, id),
    exportRules: () => exportRules(api),
    importRules: (mode, conflict, document) => importRules(api, mode, conflict, document),
    revisions: (id) => loadRevisions(api, id),
    restore: (id, version) => restoreRevision(api, id, version),
  };
}

async function loadSuggestions(api: Client<paths>): Promise<{ readonly items: readonly Suggestion[]; readonly complete: boolean } | { readonly code: string }> {
  return collect(api, "/api/v1/rule-suggestions", readSuggestions);
}

async function loadFindings(api: Client<paths>): Promise<{ readonly items: readonly Finding[]; readonly complete: boolean } | { readonly code: string }> {
  return collect(api, "/api/v1/rules:lint", readFindings);
}

async function loadAliases(api: Client<paths>): Promise<{ readonly items: readonly Alias[]; readonly complete: boolean } | { readonly code: string }> {
  return collect(api, "/api/v1/merchant-aliases", readAliases);
}

async function collect<T>(
  api: Client<paths>,
  path: "/api/v1/rule-suggestions" | "/api/v1/rules:lint" | "/api/v1/merchant-aliases",
  read: (value: unknown) => readonly T[],
): Promise<{ readonly items: readonly T[]; readonly complete: boolean } | { readonly code: string }> {
  const items: T[] = [];
  let cursor = "";
  let page = 0;
  let complete = false;
  while (page < CAP) {
    const sent = await api.GET(path, { params: { query: pageQuery(cursor) } });
    if (!sent.response.ok) {
      return { code: problemCode(payload(sent)) };
    }
    items.push(...read(payload(sent)));
    const next = readCursor(payload(sent));
    page += 1;
    if (next === null) {
      complete = true;
      break;
    }
    cursor = next;
  }
  return { items, complete };
}

async function acceptSuggestion(api: Client<paths>, id: string): Promise<{ readonly draft: unknown } | { readonly code: string }> {
  const sent = await api.POST("/api/v1/rule-suggestions/{suggestion_id}:accept", { params: { path: { suggestion_id: id } } });
  if (!sent.response.ok) {
    return { code: problemCode(payload(sent)) };
  }
  return { draft: payload(sent) };
}

async function dismissSuggestion(api: Client<paths>, id: string, snooze: boolean): Promise<{ readonly status: string } | { readonly code: string }> {
  const sent = await api.POST("/api/v1/rule-suggestions/{suggestion_id}:dismiss", {
    params: { path: { suggestion_id: id } },
    body: snooze ? { snooze_days: 90 } : {},
  });
  if (!sent.response.ok) {
    return { code: problemCode(payload(sent)) };
  }
  return readStatus(payload(sent));
}

async function lintNow(api: Client<paths>): Promise<{ readonly jobId: string } | { readonly code: string }> {
  const sent = await api.POST("/api/v1/rules:lint");
  if (!sent.response.ok) {
    return { code: problemCode(payload(sent)) };
  }
  return readJob(payload(sent));
}

async function createAlias(api: Client<paths>, body: AliasDraft): Promise<Alias | { readonly code: string }> {
  const sent = await api.POST("/api/v1/merchant-aliases", { body });
  if (!sent.response.ok) {
    return { code: problemCode(payload(sent)) };
  }
  const alias = readAlias(payload(sent));
  return alias === null ? { code: "invalid_body" } : alias;
}

async function deleteAlias(api: Client<paths>, id: string): Promise<{ readonly ok: true } | { readonly code: string }> {
  const sent = await api.DELETE("/api/v1/merchant-aliases/{alias_id}", { params: { path: { alias_id: id } } });
  if (!sent.response.ok) {
    return { code: problemCode(payload(sent)) };
  }
  return { ok: true };
}

async function exportRules(api: Client<paths>): Promise<RuleFile | { readonly code: string }> {
  const sent = await api.GET("/api/v1/rules:export");
  if (!sent.response.ok) {
    return { code: problemCode(payload(sent)) };
  }
  const document = readDocument(payload(sent));
  return document === null ? { code: "invalid_body" } : document;
}

async function importRules(
  api: Client<paths>,
  mode: "preview" | "apply",
  conflict: Conflict,
  document: RuleFile,
): Promise<ImportPlan | { readonly code: string }> {
  const sent = await api.POST("/api/v1/rules:import", {
    body: {
      mode,
      on_name_conflict: conflict,
      document: {
        format: document.format,
        schema_version: document.schema_version,
        exported_at: document.exported_at,
        groups: document.groups.map(groupOf),
        rules: document.rules.map(ruleOf),
        split_templates: document.split_templates.map(templateOf),
        merchant_aliases: document.merchant_aliases.map(aliasDraftOf),
      },
    },
  });
  if (!sent.response.ok) {
    return { code: problemCode(payload(sent)) };
  }
  const plan = readPlan(payload(sent));
  return plan === null ? { code: "invalid_body" } : plan;
}

async function loadRevisions(api: Client<paths>, id: string): Promise<{ readonly items: readonly Revision[] } | { readonly code: string }> {
  const sent = await api.GET("/api/v1/rules/{rule_id}/revisions", { params: { path: { rule_id: id } } });
  if (!sent.response.ok) {
    return { code: problemCode(payload(sent)) };
  }
  return { items: readRevisions(payload(sent)) };
}

async function restoreRevision(api: Client<paths>, id: string, version: number): Promise<{ readonly ok: true } | { readonly code: string }> {
  const sent = await api.POST("/api/v1/rules/{rule_id}:restore-revision", {
    params: { path: { rule_id: id } },
    body: { version },
  });
  if (!sent.response.ok) {
    return { code: problemCode(payload(sent)) };
  }
  return { ok: true };
}

function pageQuery(cursor: string): never {
  const query: { limit: number; cursor?: string } = { limit: 200 };
  if (cursor !== "") {
    query.cursor = cursor;
  }
  return query as never;
}

function readStatus(value: unknown): { readonly status: string } | { readonly code: string } {
  if (typeof value !== "object" || value === null || !("status" in value) || typeof value.status !== "string") {
    return { code: "invalid_body" };
  }
  return { status: value.status };
}

function readJob(value: unknown): { readonly jobId: string } | { readonly code: string } {
  if (typeof value !== "object" || value === null || !("job_id" in value) || typeof value.job_id !== "string") {
    return { code: "invalid_body" };
  }
  return { jobId: value.job_id };
}

function groupOf(value: Record<string, unknown>): components["schemas"]["PortableGroup"] {
  return {
    name: text(value.name),
    sort: whole(value.sort),
    enabled: value.enabled !== false,
    description: optional(value.description),
  };
}

function ruleOf(value: Record<string, unknown>): components["schemas"]["PortableRule"] {
  return {
    name: text(value.name),
    description: optional(value.description),
    group: optional(value.group),
    priority: whole(value.priority),
    enabled: value.enabled !== false,
    match: record(value.match),
    action: record(value.action),
  };
}

function templateOf(value: Record<string, unknown>): components["schemas"]["PortableTemplate"] {
  const parts = Array.isArray(value.parts) ? value.parts.flatMap(recordRow) : [];
  return { name: text(value.name), parts };
}

function aliasDraftOf(value: Record<string, unknown>): components["schemas"]["PortableAlias"] {
  return {
    pattern: text(value.pattern),
    is_regex: value.is_regex === true,
    canonical: text(value.canonical),
    priority: whole(value.priority),
  };
}

function recordRow(value: unknown): Record<string, unknown>[] {
  return typeof value === "object" && value !== null && !Array.isArray(value) ? [Object.fromEntries(Object.entries(value))] : [];
}

function record(value: unknown): Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value) ? Object.fromEntries(Object.entries(value)) : {};
}

function optional(value: unknown): string | null {
  return typeof value === "string" && value !== "" ? value : null;
}

function text(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function whole(value: unknown): number {
  return typeof value === "number" && Number.isInteger(value) ? value : 0;
}

function payload(sent: { readonly data?: unknown; readonly error?: unknown }): unknown {
  return sent.error ?? sent.data;
}
