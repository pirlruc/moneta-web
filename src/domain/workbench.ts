/** Rules workbench pages. None of these register a line. */

const PAGES = ["suggestions", "diagnostics", "merchants", "exchange"] as const;

export type BenchPage = (typeof PAGES)[number];

export interface Suggestion {
  readonly id: string;
  readonly merchant: string;
  readonly sign: string;
  readonly support: number;
  readonly shareBp: number;
}

export interface Finding {
  readonly id: string;
  readonly ruleId: string;
  readonly code: string;
}

export interface Alias {
  readonly id: string;
  readonly pattern: string;
  readonly regex: boolean;
  readonly canonical: string;
  readonly priority: number;
}

export interface Revision {
  readonly version: number;
  readonly note: string;
  readonly at: string;
  readonly fields: readonly string[];
}

interface Step {
  readonly op: string;
  readonly name: string;
  readonly source: string;
}

interface PlanError {
  readonly pointer: string;
  readonly code: string;
}

export interface ImportPlan {
  readonly groups: readonly Step[];
  readonly rules: readonly Step[];
  readonly templates: readonly Step[];
  readonly aliases: readonly Step[];
  readonly errors: readonly PlanError[];
}

export interface RuleFile {
  readonly format: "moneta-rules";
  readonly schema_version: 1;
  readonly exported_at: string;
  readonly groups: readonly Record<string, unknown>[];
  readonly rules: readonly Record<string, unknown>[];
  readonly split_templates: readonly Record<string, unknown>[];
  readonly merchant_aliases: readonly Record<string, unknown>[];
}

const FIX = {
  unreachable: "bench.unreachable",
  conflict: "bench.conflict_code",
  never_matched: "bench.never_matched",
  high_override: "bench.high_override",
  stale_reference: "bench.stale_reference",
  broad_match: "bench.broad_match",
} as const;

type FixKey = (typeof FIX)[keyof typeof FIX] | "bench.finding";

let held: unknown = null;

/** Keep an accepted draft until the editor opens. A reload drops it. */
export function holdProposal(value: unknown): void {
  held = value;
}

/** Read the accepted draft once. */
export function takeProposal(): unknown {
  const value = held;
  held = null;
  return value;
}

/** `/rules/suggestions` and the other workbench tabs. */
export function workbenchOf(path: string): BenchPage | null {
  const id = segment(path);
  const found = PAGES.find((page) => page === id);
  return found ?? null;
}

/** `/rules/:id/history`. */
export function historyId(path: string): string | null {
  const bare = address(path);
  const parts = bare.split("/");
  if (parts.length !== 4 || parts[1] !== "rules" || parts[3] !== "history") {
    return null;
  }
  const id = parts[2];
  if (id === undefined || id === "" || id === "runs") {
    return null;
  }
  return id;
}

/** The suggested fix for a known lint code. */
export function findingKey(code: string): FixKey {
  if (code === "unreachable" || code === "conflict" || code === "never_matched" || code === "high_override" || code === "stale_reference" || code === "broad_match") {
    return FIX[code];
  }
  return "bench.finding";
}

/** Debit, credit, or an unknown sign. */
export function signKey(sign: string): "bench.sign_debit" | "bench.sign_credit" | "bench.sign_unknown" {
  if (sign === "debit") {
    return "bench.sign_debit";
  }
  if (sign === "credit") {
    return "bench.sign_credit";
  }
  return "bench.sign_unknown";
}

/** Share in whole percent. Basis points stay an integer. */
export function sharePercent(shareBp: number): number {
  return Math.trunc(shareBp / 100);
}

/** `moneta-rules-YYYY-MM-DD.moneta-rules.json`. */
export function exportName(day: string): string {
  return `moneta-rules-${day}.moneta-rules.json`;
}

/** UTC day, which is what the filename uses. */
export function dayOf(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/** Group findings by code, in first-seen order. */
export function grouped(items: readonly Finding[]): readonly { readonly code: string; readonly items: readonly Finding[] }[] {
  const order: string[] = [];
  const map = new Map<string, Finding[]>();
  for (const item of items) {
    place(order, map, item);
  }
  return order.map((code) => ({ code, items: map.get(code) ?? [] }));
}

/** Open suggestions. A bad row is dropped. */
export function readSuggestions(value: unknown): readonly Suggestion[] {
  return rows(value).flatMap(readSuggestion);
}

/** Stored findings. A bad row is dropped. */
export function readFindings(value: unknown): readonly Finding[] {
  return rows(value).flatMap(readFinding);
}

/** Merchant aliases. A bad row is dropped. */
export function readAliases(value: unknown): readonly Alias[] {
  return rows(value).flatMap(aliasOf);
}

/** The next page, or null on the last page. */
export function readCursor(value: unknown): string | null {
  const body = record(value);
  return body !== null && typeof body.next_cursor === "string" ? body.next_cursor : null;
}

/** Revisions in the order the engine returned. A bad row is dropped. */
export function readRevisions(value: unknown): readonly Revision[] {
  return rows(value).flatMap(readRevision);
}

/** One alias from a create or replace. */
export function readAlias(value: unknown): Alias | null {
  const found = aliasOf(value);
  return found[0] ?? null;
}

/** A preview or an apply report. */
export function readPlan(value: unknown): ImportPlan | null {
  const body = record(value);
  const summary = record(body?.summary);
  if (summary === null) {
    return null;
  }
  return {
    groups: steps(summary.groups),
    rules: steps(summary.rules),
    templates: steps(summary.templates),
    aliases: steps(summary.aliases),
    errors: errorRows(body?.errors),
  };
}

/** A portable document. Extra keys are dropped. */
export function readDocument(value: unknown): RuleFile | null {
  const body = record(value);
  if (body === null || body.format !== "moneta-rules" || body.schema_version !== 1 || typeof body.exported_at !== "string") {
    return null;
  }
  return {
    format: "moneta-rules",
    schema_version: 1,
    exported_at: body.exported_at,
    groups: objects(body.groups),
    rules: objects(body.rules),
    split_templates: objects(body.split_templates),
    merchant_aliases: objects(body.merchant_aliases),
  };
}

function place(order: string[], map: Map<string, Finding[]>, item: Finding): void {
  const list = map.get(item.code);
  if (list === undefined) {
    order.push(item.code);
    map.set(item.code, [item]);
    return;
  }
  list.push(item);
}

function segment(path: string): string {
  const bare = address(path);
  if (!bare.startsWith("/rules/")) {
    return "";
  }
  const id = bare.slice("/rules/".length);
  return id.includes("/") ? "" : id;
}

function address(path: string): string {
  return path.split("?")[0] ?? path;
}

function rows(value: unknown): readonly unknown[] {
  const body = record(value);
  return body !== null && Array.isArray(body.items) ? body.items : [];
}

function readSuggestion(value: unknown): Suggestion[] {
  const body = record(value);
  const support = whole(body?.support);
  const share = whole(body?.share_bp);
  if (body === null || typeof body.id !== "string" || typeof body.merchant_key !== "string" || support === null || share === null) {
    return [];
  }
  return [{ id: body.id, merchant: body.merchant_key, sign: text(body.sign), support, shareBp: share }];
}

function readFinding(value: unknown): Finding[] {
  const body = record(value);
  if (body === null || typeof body.id !== "string" || typeof body.rule_id !== "string" || typeof body.code !== "string") {
    return [];
  }
  return [{ id: body.id, ruleId: body.rule_id, code: body.code }];
}

function aliasOf(value: unknown): Alias[] {
  const body = record(value);
  const priority = whole(body?.priority);
  if (body === null || typeof body.id !== "string" || body.id === "" || typeof body.pattern !== "string" || typeof body.canonical !== "string" || priority === null) {
    return [];
  }
  return [{ id: body.id, pattern: body.pattern, regex: body.is_regex === true, canonical: body.canonical, priority }];
}

function readRevision(value: unknown): Revision[] {
  const body = record(value);
  const version = whole(body?.version);
  if (body === null || version === null) {
    return [];
  }
  return [{ version, note: text(body.change_note), at: text(body.changed_at), fields: names(body.changed_fields) }];
}

function steps(value: unknown): readonly Step[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.flatMap(readStep);
}

function readStep(value: unknown): Step[] {
  const body = record(value);
  if (body === null || typeof body.op !== "string" || typeof body.name !== "string") {
    return [];
  }
  return [{ op: body.op, name: body.name, source: text(body.source) }];
}

function errorRows(value: unknown): readonly PlanError[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.flatMap(readError);
}

function readError(value: unknown): PlanError[] {
  const body = record(value);
  if (body === null || typeof body.pointer !== "string" || typeof body.code !== "string") {
    return [];
  }
  return [{ pointer: body.pointer, code: body.code }];
}

function objects(value: unknown): readonly Record<string, unknown>[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.flatMap(objectRow);
}

function objectRow(value: unknown): Record<string, unknown>[] {
  const body = record(value);
  return body === null ? [] : [body];
}

function names(value: unknown): readonly string[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.filter((item) => typeof item === "string");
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
