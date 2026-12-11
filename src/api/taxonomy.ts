import type { Client } from "openapi-fetch";

import {
  readApplied,
  readCategories,
  readLegacy,
  readTags,
  ruleNames,
  type ExportQuery,
  type LabelBody,
  type LegacyMap,
  type TaxCategory,
  type TaxTag,
} from "../domain/taxonomy.ts";
import { problemCode } from "./errors.ts";
import type { paths } from "../generated/schema.ts";

export interface CategorySave {
  readonly id: string;
  readonly label: LabelBody;
  readonly budget: "fixed" | "discretionary" | "none";
  readonly sort: number;
  readonly active: boolean;
  readonly disableRules: boolean;
}

export interface CategoryCreate {
  readonly code: string;
  readonly label: LabelBody;
  readonly kind: "expense" | "income" | "transfer" | "investment" | "settlement" | "withdrawal";
  readonly budget: "fixed" | "discretionary" | "none";
  readonly sort: number;
}

export interface SubcategoryCreate {
  readonly categoryId: string;
  readonly code: string;
  readonly label: LabelBody;
}

export interface TagSave {
  readonly id: string;
  readonly name: string;
  readonly kind: "trip" | "event" | "project" | "person" | "other";
}

export interface LegacySave {
  readonly id: string;
  readonly subcategoryId: string;
  readonly tagIds: readonly string[];
}

export interface LegacyCreate {
  readonly legacyCategory: string;
  readonly legacyLabel: string;
}

/** Refusal, with the rule names when the engine listed them. */
export interface TaxRefusal {
  readonly code: string;
  readonly rules: readonly string[];
}

/** Reads and edits for Categorias. None of these register a ledger line. */
export interface TaxonomyActions {
  readonly loadCategories: () => Promise<{ readonly items: readonly TaxCategory[] } | TaxRefusal>;
  readonly saveCategory: (body: CategorySave) => Promise<TaxRefusal | null>;
  readonly createCategory: (body: CategoryCreate) => Promise<TaxRefusal | null>;
  readonly createSubcategory: (body: SubcategoryCreate) => Promise<{ readonly code: string } | TaxRefusal>;
  readonly loadTags: () => Promise<{ readonly items: readonly TaxTag[] } | TaxRefusal>;
  readonly saveTag: (body: TagSave) => Promise<TaxRefusal | null>;
  readonly createTag: (body: TagSave) => Promise<TaxRefusal | null>;
  readonly loadLegacy: () => Promise<{ readonly items: readonly LegacyMap[] } | TaxRefusal>;
  readonly saveLegacy: (body: LegacySave) => Promise<TaxRefusal | null>;
  readonly createLegacy: (body: LegacyCreate) => Promise<TaxRefusal | null>;
  readonly applyLegacy: () => Promise<{ readonly applied: number } | TaxRefusal>;
  readonly loadExport: (query: ExportQuery) => Promise<{ readonly text: string } | TaxRefusal>;
}

/** Engine calls for Categorias and the CSV export. */
export function taxonomyActions(api: Client<paths>): TaxonomyActions {
  return {
    loadCategories: () => loadCategories(api),
    saveCategory: (body) => saveCategory(api, body),
    createCategory: (body) => createCategory(api, body),
    createSubcategory: (body) => createSubcategory(api, body),
    loadTags: () => loadTags(api),
    saveTag: (body) => saveTag(api, body),
    createTag: (body) => createTag(api, body),
    loadLegacy: () => loadLegacy(api),
    saveLegacy: (body) => saveLegacy(api, body),
    createLegacy: (body) => createLegacy(api, body),
    applyLegacy: () => applyLegacy(api),
    loadExport: (query) => loadExport(api, query),
  };
}

/** One page of categories. */
export async function loadCategories(api: Client<paths>): Promise<{ readonly items: readonly TaxCategory[] } | TaxRefusal> {
  const page = await api.GET("/api/v1/categories", { params: { query: { limit: 200 } } });
  return readPage(page, readCategories);
}

/** Edit one category. `disableRules` retires rules that still name it. */
export async function saveCategory(api: Client<paths>, body: CategorySave): Promise<TaxRefusal | null> {
  const sent = await api.PATCH("/api/v1/categories/{category_id}", {
    params: { path: { category_id: body.id }, query: { disable_rules: body.disableRules } },
    body: { label: body.label, budget_class: body.budget, sort: body.sort, active: body.active },
  });
  return refusal(sent);
}

/** Add a category. */
export async function createCategory(api: Client<paths>, body: CategoryCreate): Promise<TaxRefusal | null> {
  const sent = await api.POST("/api/v1/categories", {
    body: { code: body.code, label: body.label, kind: body.kind, budget_class: body.budget, sort: body.sort },
  });
  return refusal(sent);
}

/** Add a subcategory. The engine has no list, so the caller keeps the returned code. */
export async function createSubcategory(
  api: Client<paths>,
  body: SubcategoryCreate,
): Promise<{ readonly code: string } | TaxRefusal> {
  const sent = await api.POST("/api/v1/categories/{category_id}/subcategories", {
    params: { path: { category_id: body.categoryId } },
    body: { code: body.code, label: body.label },
  });
  if (!sent.response.ok) {
    return refused(sent.data);
  }
  const code = codeOf(sent.data);
  if (code === "") {
    return { code: "invalid_body", rules: [] };
  }
  return { code };
}

/** One page of tags. */
export async function loadTags(api: Client<paths>): Promise<{ readonly items: readonly TaxTag[] } | TaxRefusal> {
  const page = await api.GET("/api/v1/tags", { params: { query: { limit: 200 } } });
  return readPage(page, readTags);
}

/** Replace a tag. */
export async function saveTag(api: Client<paths>, body: TagSave): Promise<TaxRefusal | null> {
  const sent = await api.PATCH("/api/v1/tags/{tag_id}", {
    params: { path: { tag_id: body.id } },
    body: { name: body.name, kind: body.kind },
  });
  return refusal(sent);
}

/** Add a tag. The id is ignored. */
export async function createTag(api: Client<paths>, body: TagSave): Promise<TaxRefusal | null> {
  const sent = await api.POST("/api/v1/tags", { body: { name: body.name, kind: body.kind } });
  return refusal(sent);
}

/** One page of legacy mappings. */
export async function loadLegacy(api: Client<paths>): Promise<{ readonly items: readonly LegacyMap[] } | TaxRefusal> {
  const page = await api.GET("/api/v1/legacy-label-map", { params: { query: { limit: 200 } } });
  return readPage(page, readLegacy);
}

/** Point a mapping at a subcategory and tags. */
export async function saveLegacy(api: Client<paths>, body: LegacySave): Promise<TaxRefusal | null> {
  const sent = await api.PATCH("/api/v1/legacy-label-map/{mapping_id}", {
    params: { path: { mapping_id: body.id } },
    body: { subcategory_id: body.subcategoryId === "" ? null : body.subcategoryId, tag_ids: [...body.tagIds] },
  });
  return refusal(sent);
}

/** Add a mapping that is not applied yet. */
export async function createLegacy(api: Client<paths>, body: LegacyCreate): Promise<TaxRefusal | null> {
  const sent = await api.POST("/api/v1/legacy-label-map", {
    body: { legacy_category: body.legacyCategory, legacy_label: body.legacyLabel, tag_ids: [] },
  });
  return refusal(sent);
}

/** Mark mapped rows as applied. This does not register a line. */
export async function applyLegacy(api: Client<paths>): Promise<{ readonly applied: number } | TaxRefusal> {
  const sent = await api.POST("/api/v1/legacy-label-map:apply");
  if (!sent.response.ok) {
    return refused(sent.data);
  }
  const applied = readApplied(sent.data);
  if (applied === null) {
    return { code: "invalid_body", rules: [] };
  }
  return { applied };
}

/** Download confirmed allocations as CSV. */
export async function loadExport(
  api: Client<paths>,
  query: ExportQuery,
): Promise<{ readonly text: string } | TaxRefusal> {
  const sent = await api.GET("/api/v1/exports/transactions.csv", { params: { query } });
  if (!sent.response.ok) {
    return refused(sent.data);
  }
  const text = await csvText(sent.data, sent.response);
  return { text };
}

function readPage<T>(
  page: { readonly response: Response; readonly data?: unknown },
  read: (value: unknown) => readonly T[] | null,
): { readonly items: readonly T[] } | TaxRefusal {
  if (!page.response.ok) {
    return refused(page.data);
  }
  const items = read(page.data);
  if (items === null) {
    return { code: "invalid_body", rules: [] };
  }
  return { items };
}

function refusal(sent: { readonly response: Response; readonly data?: unknown }): TaxRefusal | null {
  if (!sent.response.ok) {
    return refused(sent.data);
  }
  return null;
}

function refused(value: unknown): TaxRefusal {
  return { code: problemCode(value), rules: ruleNames(value) };
}

function codeOf(value: unknown): string {
  if (typeof value !== "object" || value === null || !("code" in value)) {
    return "";
  }
  return typeof value.code === "string" ? value.code : "";
}

async function csvText(data: unknown, response: Response): Promise<string> {
  if (typeof data === "string") {
    return data;
  }
  return response.text();
}
