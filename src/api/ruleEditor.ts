import type { Client } from "openapi-fetch";

import { dataOf, firstFailure, outcome, parsed, type Failure } from "./outcome.ts";
import type { components, paths } from "../generated/schema.ts";

type TestBody = components["schemas"]["TestBody"];

export interface Choice {
  readonly id: string;
  readonly label: string;
}

export interface EditorCatalog {
  readonly categories: readonly Choice[];
  readonly scopes: readonly Choice[];
  readonly tags: readonly Choice[];
  readonly templates: readonly Choice[];
  readonly accounts: readonly Choice[];
  readonly groups: readonly Choice[];
}

export interface SavedRule {
  readonly id: string;
  readonly version: number;
}

interface TestSample {
  readonly id: string;
  readonly description: string;
  readonly amountMinor: number;
  readonly manual: boolean;
  readonly scopeChange: boolean;
  readonly linked: boolean;
}

export interface TestReport {
  readonly matched: number;
  readonly changes: number;
  readonly pending: number;
  readonly sample: readonly TestSample[];
  readonly adHocMatched: boolean | null;
}

export interface RuleSave {
  readonly name: string;
  readonly description: string;
  readonly groupId: string;
  readonly enabled: boolean;
  readonly note: string;
  readonly match: Record<string, unknown>;
  readonly action: Record<string, unknown>;
  readonly version: number | null;
  readonly ruleId: string | null;
}

/** Reads and writes for the editor. None of these register a line. */
export interface EditorActions {
  readonly loadCatalog: () => Promise<EditorCatalog | Failure>;
  readonly loadRule: (id: string) => Promise<{ readonly rule: unknown } | Failure>;
  readonly createRule: (body: RuleSave) => Promise<SavedRule | Failure>;
  readonly saveRule: (body: RuleSave) => Promise<SavedRule | Failure>;
  readonly validateRule: (match: Record<string, unknown>, action: Record<string, unknown>) => Promise<{ readonly issues: readonly string[] } | Failure | null>;
  readonly testRule: (body: TestBody) => Promise<TestReport | Failure>;
}

/** Engine calls for the rule editor. */
export function editorActions(api: Client<paths>): EditorActions {
  return {
    loadCatalog: () => loadCatalog(api),
    loadRule: (id) => loadRule(api, id),
    createRule: (body) => createRule(api, body),
    saveRule: (body) => saveRule(api, body),
    validateRule: (match, action) => validateRule(api, match, action),
    testRule: (body) => testRule(api, body),
  };
}

/** Categories, scopes, tags, templates, and accounts for the form. */
export async function loadCatalog(api: Client<paths>): Promise<EditorCatalog | Failure> {
  const categories = await outcome(api.GET("/api/v1/categories", { params: { query: { limit: 200 } } }));
  const scopes = await outcome(api.GET("/api/v1/scopes", { params: { query: { limit: 200 } } }));
  const tags = await outcome(api.GET("/api/v1/tags", { params: { query: { limit: 200 } } }));
  const templates = await outcome(api.GET("/api/v1/split-templates", { params: { query: { limit: 200 } } }));
  const accounts = await outcome(api.GET("/api/v1/accounts", { params: { query: { limit: 200 } } }));
  const groups = await outcome(api.GET("/api/v1/rule-groups", { params: { query: { limit: 200 } } }));
  const failed = firstFailure(categories, scopes, tags, templates, accounts, groups);
  if (failed !== null) {
    return failed;
  }
  return {
    categories: readChoices(dataOf(categories), "code"),
    scopes: readChoices(dataOf(scopes), "code"),
    tags: readChoices(dataOf(tags), "name"),
    templates: readChoices(dataOf(templates), "id"),
    accounts: readChoices(dataOf(accounts), "id"),
    groups: readChoices(dataOf(groups), "id"),
  };
}

/** One stored rule. */
export async function loadRule(api: Client<paths>, id: string): Promise<{ readonly rule: unknown } | Failure> {
  const sent = await outcome(api.GET("/api/v1/rules/{rule_id}", { params: { path: { rule_id: id } } }));
  return sent.kind === "ok" ? { rule: sent.data } : sent;
}

/** Save a new rule. */
export async function createRule(api: Client<paths>, body: RuleSave): Promise<SavedRule | Failure> {
  return parsed(await outcome(api.POST("/api/v1/rules", { body: createBody(body) })), readSaved);
}

/** Replace a rule when If-Match is its version. A conflict carries the current rule on the body. */
export async function saveRule(api: Client<paths>, body: RuleSave): Promise<SavedRule | Failure> {
  const sent = await outcome(api.PATCH("/api/v1/rules/{rule_id}", {
    params: { path: { rule_id: body.ruleId ?? "" }, header: { "if-match": String(body.version ?? "") } },
    body: {
      name: body.name,
      description: body.description === "" ? null : body.description,
      group_id: body.groupId === "" ? null : body.groupId,
      clear_group: body.groupId === "",
      match: body.match,
      action: body.action,
      enabled: body.enabled,
      change_note: body.note === "" ? null : body.note,
    },
  }));
  return parsed(sent, readSaved);
}

/** Check a draft. Null means the engine accepted it. */
export async function validateRule(
  api: Client<paths>,
  match: Record<string, unknown>,
  action: Record<string, unknown>,
): Promise<{ readonly issues: readonly string[] } | Failure | null> {
  const sent = await outcome(api.POST("/api/v1/rules:validate", { body: { match, action } }));
  if (sent.kind === "ok") {
    return null;
  }
  return sent.fields.length > 0 ? { issues: sent.fields.map((field) => field.pointer) } : sent;
}

/** Score a draft against history, or one synthetic line. */
export async function testRule(api: Client<paths>, body: TestBody): Promise<TestReport | Failure> {
  return parsed(await outcome(api.POST("/api/v1/rules:test", { body })), readReport);
}

/** Choice rows. A missing page is an empty list. */
export function readChoices(value: unknown, key: "code" | "name" | "id"): readonly Choice[] {
  const body = record(value);
  if (body === null || !Array.isArray(body.items)) {
    return [];
  }
  const found: Choice[] = [];
  for (const item of body.items) {
    const row = record(item);
    const choice = row === null ? null : choiceOf(row, key);
    if (choice !== null) {
      found.push(choice);
    }
  }
  return found;
}

/** Counts and the sample. An ad-hoc body is the trace instead. */
export function readReport(value: unknown): TestReport | null {
  const body = record(value);
  if (body === null) {
    return null;
  }
  const adHoc = record(body.ad_hoc);
  if (adHoc !== null) {
    return { matched: 0, changes: 0, pending: 0, sample: [], adHocMatched: adHoc.matched === true };
  }
  const matched = whole(body.matched_count);
  const changes = whole(body.changes_count);
  const pending = whole(body.pending_matched_count);
  if (matched === null || changes === null || pending === null || !Array.isArray(body.sample)) {
    return null;
  }
  return { matched, changes, pending, sample: body.sample.flatMap(readSample), adHocMatched: null };
}

function readSaved(value: unknown): SavedRule | null {
  const body = record(value);
  const version = whole(body?.version);
  if (body === null || typeof body.id !== "string" || version === null) {
    return null;
  }
  return { id: body.id, version };
}

function readSample(value: unknown): TestSample[] {
  const body = record(value);
  if (body === null || typeof body.id !== "string" || typeof body.description_norm !== "string") {
    return [];
  }
  const amount = whole(body.amount_minor);
  if (amount === null) {
    return [];
  }
  return [{
    id: body.id,
    description: body.description_norm,
    amountMinor: amount,
    manual: body.manual === true,
    scopeChange: body.scope_change === true,
    linked: body.linked === true,
  }];
}

function choiceOf(row: Record<string, unknown>, key: "code" | "name" | "id"): Choice | null {
  const id = text(row[key]);
  if (id === "") {
    return null;
  }
  const label = key === "id" ? text(row.name) : labelOf(row);
  return { id, label: label === "" ? id : label };
}

function labelOf(row: Record<string, unknown>): string {
  const label = record(row.label);
  if (label !== null && typeof label["pt-PT"] === "string") {
    return label["pt-PT"];
  }
  return text(row.name);
}

function createBody(body: RuleSave): {
  name: string;
  description: string | null;
  group_id?: string;
  match: Record<string, unknown>;
  action: Record<string, unknown>;
  enabled: boolean;
  change_note: string | null;
} {
  const draft = {
    name: body.name,
    description: body.description === "" ? null : body.description,
    match: body.match,
    action: body.action,
    enabled: body.enabled,
    change_note: body.note === "" ? null : body.note,
  };
  if (body.groupId === "") {
    return draft;
  }
  return { ...draft, group_id: body.groupId };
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
