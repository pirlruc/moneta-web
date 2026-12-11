import { reportWindow, type ReportWindow } from "./household.ts";

/** Category kinds the engine accepts. */
export const CATEGORY_KINDS = ["expense", "income", "transfer", "investment", "settlement", "withdrawal"] as const;

export type CategoryKind = (typeof CATEGORY_KINDS)[number];

/** Budget classes. An expense is fixed or discretionary. */
export type BudgetClass = "fixed" | "discretionary" | "none";

/** Tag kinds the engine accepts. */
export const TAG_KINDS = ["trip", "event", "project", "person", "other"] as const;

export type TagKind = (typeof TAG_KINDS)[number];

export const TAXONOMY_TABS = ["categories", "tags", "legacy"] as const;

export type TaxonomyTab = (typeof TAXONOMY_TABS)[number];

export const SETTINGS_TABS = ["language", "export"] as const;

export type SettingsTab = (typeof SETTINGS_TABS)[number];

export interface Bilingual {
  readonly pt: string;
  readonly en: string;
}

export interface TaxCategory {
  readonly id: string;
  readonly code: string;
  readonly kind: string;
  readonly budget: string;
  readonly sort: number;
  readonly active: boolean;
  readonly label: Bilingual;
}

export interface TaxTag {
  readonly id: string;
  readonly name: string;
  readonly kind: string;
}

export interface LegacyMap {
  readonly id: string;
  readonly legacyCategory: string;
  readonly legacyLabel: string;
  readonly subcategoryId: string;
  readonly tagIds: readonly string[];
  readonly applied: boolean;
}

export interface LabelBody {
  readonly "pt-PT": string;
  readonly en?: string;
}

export interface ExportQuery {
  readonly from: string;
  readonly to: string;
  readonly lang: "pt-PT" | "en";
  readonly dialect: "rfc4180" | "excel-pt";
}

/** True for `/taxonomy` and its tabs. */
export function isTaxonomyPath(path: string): boolean {
  const value = bare(path);
  return value === "/taxonomy" || value.startsWith("/taxonomy/");
}

/** True for `/settings` and its tabs. */
export function isSettingsPath(path: string): boolean {
  const value = bare(path);
  return value === "/settings" || value.startsWith("/settings/");
}

/** Categories, tags, or the legacy map. `/taxonomy` is categories. */
export function taxonomyTab(path: string): TaxonomyTab {
  const value = bare(path);
  if (value === "/taxonomy/tags") {
    return "tags";
  }
  if (value === "/taxonomy/legacy") {
    return "legacy";
  }
  return "categories";
}

/** Language, or the CSV export. `/settings` is language. */
export function settingsTab(path: string): SettingsTab {
  return bare(path) === "/settings/export" ? "export" : "language";
}

/** A known kind, or expense when the value is not one. */
export function categoryKind(value: string): CategoryKind {
  for (const item of CATEGORY_KINDS) {
    if (item === value) {
      return item;
    }
  }
  return "expense";
}

/** A known tag kind, or other. */
export function tagKind(value: string): TagKind {
  for (const item of TAG_KINDS) {
    if (item === value) {
      return item;
    }
  }
  return "other";
}

/** Budgets the kind may use. */
export function budgetsFor(kind: string): readonly BudgetClass[] {
  if (kind === "expense") {
    return ["fixed", "discretionary"];
  }
  return ["none"];
}

/** English is missing when it was omitted or blank. */
export function missingEnglish(label: Bilingual): boolean {
  return label.en.trim() === "";
}

/** A label body. Blank English is omitted. Blank Portuguese is refused. */
export function labelBody(pt: string, en: string): LabelBody | null {
  const portuguese = pt.trim();
  if (portuguese === "") {
    return null;
  }
  const english = en.trim();
  if (english === "") {
    return { "pt-PT": portuguese };
  }
  return { "pt-PT": portuguese, en: english };
}

/** CSV query for one span. The language follows the signed-in user. */
export function exportQuery(path: string, now: Date, lang: "pt-PT" | "en", dialect: ExportQuery["dialect"]): ExportQuery {
  const window = reportWindow(path, now);
  return { from: window.from, to: window.to, lang, dialect };
}

/** `excel-pt` when the query asks for it. */
export function exportDialect(path: string): ExportQuery["dialect"] {
  const query = path.split("?")[1] ?? "";
  return new URLSearchParams(query).get("dialect") === "excel-pt" ? "excel-pt" : "rfc4180";
}

/** Keep the export span and replace one field. */
export function exportHref(window: ReportWindow, dialect: ExportQuery["dialect"]): string {
  const params = new URLSearchParams();
  params.set("from", window.from);
  params.set("to", window.to);
  params.set("dialect", dialect);
  return `/settings/export?${params.toString()}`;
}

/** Categories. A page without `items` is refused. */
export function readCategories(value: unknown): readonly TaxCategory[] | null {
  return rows(value, readCategory);
}

/** Tags. */
export function readTags(value: unknown): readonly TaxTag[] | null {
  return rows(value, readTag);
}

/** Legacy mappings. */
export function readLegacy(value: unknown): readonly LegacyMap[] | null {
  return rows(value, readLegacyRow);
}

/** How many mappings an apply marked. */
export function readApplied(value: unknown): number | null {
  const body = record(value);
  if (body === null) {
    return null;
  }
  return num(body.applied);
}

/** Rule names on a `referenced_by_rules` problem. */
export function ruleNames(value: unknown): readonly string[] {
  const body = record(value);
  if (body === null || !Array.isArray(body.rules)) {
    return [];
  }
  return body.rules.flatMap(ruleName);
}

function rows<T>(value: unknown, read: (row: Record<string, unknown>) => T | null): readonly T[] | null {
  const body = record(value);
  if (body === null || !Array.isArray(body.items)) {
    return null;
  }
  const found: T[] = [];
  for (const item of body.items) {
    const row = record(item);
    const parsed = row === null ? null : read(row);
    if (parsed !== null) {
      found.push(parsed);
    }
  }
  return found;
}

function readCategory(row: Record<string, unknown>): TaxCategory | null {
  const sort = num(row.sort);
  if (typeof row.id !== "string" || typeof row.code !== "string" || sort === null) {
    return null;
  }
  return {
    id: row.id,
    code: row.code,
    kind: text(row.kind),
    budget: text(row.budget_class),
    sort,
    active: row.active === true,
    label: labelOf(row.label),
  };
}

function readTag(row: Record<string, unknown>): TaxTag | null {
  if (typeof row.id !== "string" || typeof row.name !== "string" || row.name === "") {
    return null;
  }
  return { id: row.id, name: row.name, kind: text(row.kind) };
}

function readLegacyRow(row: Record<string, unknown>): LegacyMap | null {
  if (typeof row.id !== "string" || typeof row.legacy_category !== "string" || typeof row.legacy_label !== "string") {
    return null;
  }
  return {
    id: row.id,
    legacyCategory: row.legacy_category,
    legacyLabel: row.legacy_label,
    subcategoryId: text(row.subcategory_id),
    tagIds: strings(row.tag_ids),
    applied: row.applied === true,
  };
}

function ruleName(value: unknown): string[] {
  const body = record(value);
  if (body === null || typeof body.name !== "string" || body.name === "") {
    return [];
  }
  return [body.name];
}

function labelOf(value: unknown): Bilingual {
  const body = record(value);
  if (body === null) {
    return { pt: "", en: "" };
  }
  return { pt: text(body["pt-PT"]), en: text(body.en) };
}

function strings(value: unknown): readonly string[] {
  if (!Array.isArray(value)) {
    return [];
  }
  const found: string[] = [];
  for (const item of value) {
    if (typeof item === "string") {
      found.push(item);
    }
  }
  return found;
}

function bare(path: string): string {
  return path.split("?")[0] ?? path;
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

function num(value: unknown): number | null {
  if (typeof value !== "number" || !Number.isInteger(value)) {
    return null;
  }
  return value;
}
