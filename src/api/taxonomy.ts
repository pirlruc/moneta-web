import type { Client } from "openapi-fetch";

import {
  readApplied,
  readCategories,
  readLegacy,
  readTags,
  type ExportQuery,
  type LabelBody,
  type LegacyMap,
  type TaxCategory,
  type TaxTag,
} from "../domain/taxonomy.ts";
import { failureOf, outcome, parsed, type Failure } from "./outcome.ts";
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

/** Reads and edits for Categorias. None of these register a ledger line. */
export interface TaxonomyActions {
  readonly loadCategories: () => Promise<{ readonly items: readonly TaxCategory[] } | Failure>;
  readonly saveCategory: (body: CategorySave) => Promise<Failure | null>;
  readonly createCategory: (body: CategoryCreate) => Promise<Failure | null>;
  readonly createSubcategory: (body: SubcategoryCreate) => Promise<{ readonly code: string } | Failure>;
  readonly loadTags: () => Promise<{ readonly items: readonly TaxTag[] } | Failure>;
  readonly saveTag: (body: TagSave) => Promise<Failure | null>;
  readonly createTag: (body: TagSave) => Promise<Failure | null>;
  readonly loadLegacy: () => Promise<{ readonly items: readonly LegacyMap[] } | Failure>;
  readonly saveLegacy: (body: LegacySave) => Promise<Failure | null>;
  readonly createLegacy: (body: LegacyCreate) => Promise<Failure | null>;
  readonly applyLegacy: () => Promise<{ readonly applied: number } | Failure>;
  readonly loadExport: (query: ExportQuery) => Promise<{ readonly text: string } | Failure>;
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
export async function loadCategories(api: Client<paths>): Promise<{ readonly items: readonly TaxCategory[] } | Failure> {
  const page = await outcome(api.GET("/api/v1/categories", { params: { query: { limit: 200 } } }));
  return parsed(page, itemsOf(readCategories));
}

/** Edit one category. `disableRules` retires rules that still name it. */
export async function saveCategory(api: Client<paths>, body: CategorySave): Promise<Failure | null> {
  return failureOf(await outcome(api.PATCH("/api/v1/categories/{category_id}", {
    params: { path: { category_id: body.id }, query: { disable_rules: body.disableRules } },
    body: { label: body.label, budget_class: body.budget, sort: body.sort, active: body.active },
  })));
}

/** Add a category. */
export async function createCategory(api: Client<paths>, body: CategoryCreate): Promise<Failure | null> {
  return failureOf(await outcome(api.POST("/api/v1/categories", {
    body: { code: body.code, label: body.label, kind: body.kind, budget_class: body.budget, sort: body.sort },
  })));
}

/** Add a subcategory. The engine has no list, so the caller keeps the returned code. */
export async function createSubcategory(
  api: Client<paths>,
  body: SubcategoryCreate,
): Promise<{ readonly code: string } | Failure> {
  const sent = await outcome(api.POST("/api/v1/categories/{category_id}/subcategories", {
    params: { path: { category_id: body.categoryId } },
    body: { code: body.code, label: body.label },
  }));
  return parsed(sent, (data) => {
    const code = codeOf(data);
    return code === "" ? null : { code };
  });
}

/** One page of tags. */
export async function loadTags(api: Client<paths>): Promise<{ readonly items: readonly TaxTag[] } | Failure> {
  const page = await outcome(api.GET("/api/v1/tags", { params: { query: { limit: 200 } } }));
  return parsed(page, itemsOf(readTags));
}

/** Replace a tag. */
export async function saveTag(api: Client<paths>, body: TagSave): Promise<Failure | null> {
  return failureOf(await outcome(api.PATCH("/api/v1/tags/{tag_id}", {
    params: { path: { tag_id: body.id } },
    body: { name: body.name, kind: body.kind },
  })));
}

/** Add a tag. The id is ignored. */
export async function createTag(api: Client<paths>, body: TagSave): Promise<Failure | null> {
  return failureOf(await outcome(api.POST("/api/v1/tags", { body: { name: body.name, kind: body.kind } })));
}

/** One page of legacy mappings. */
export async function loadLegacy(api: Client<paths>): Promise<{ readonly items: readonly LegacyMap[] } | Failure> {
  const page = await outcome(api.GET("/api/v1/legacy-label-map", { params: { query: { limit: 200 } } }));
  return parsed(page, itemsOf(readLegacy));
}

/** Point a mapping at a subcategory and tags. */
export async function saveLegacy(api: Client<paths>, body: LegacySave): Promise<Failure | null> {
  return failureOf(await outcome(api.PATCH("/api/v1/legacy-label-map/{mapping_id}", {
    params: { path: { mapping_id: body.id } },
    body: { subcategory_id: body.subcategoryId === "" ? null : body.subcategoryId, tag_ids: [...body.tagIds] },
  })));
}

/** Add a mapping that is not applied yet. */
export async function createLegacy(api: Client<paths>, body: LegacyCreate): Promise<Failure | null> {
  return failureOf(await outcome(api.POST("/api/v1/legacy-label-map", {
    body: { legacy_category: body.legacyCategory, legacy_label: body.legacyLabel, tag_ids: [] },
  })));
}

/** Mark mapped rows as applied. This does not register a line. */
export async function applyLegacy(api: Client<paths>): Promise<{ readonly applied: number } | Failure> {
  return parsed(await outcome(api.POST("/api/v1/legacy-label-map:apply")), (data) => {
    const applied = readApplied(data);
    return applied === null ? null : { applied };
  });
}

/** Download confirmed allocations as CSV. The body is read as text. */
export async function loadExport(
  api: Client<paths>,
  query: ExportQuery,
): Promise<{ readonly text: string } | Failure> {
  const sent = await outcome(api.GET("/api/v1/exports/transactions.csv", { params: { query }, parseAs: "text" }));
  return sent.kind === "ok" ? { text: typeof sent.data === "string" ? sent.data : "" } : sent;
}

function itemsOf<T>(read: (value: unknown) => readonly T[] | null) {
  return (value: unknown): { readonly items: readonly T[] } | null => {
    const items = read(value);
    return items === null ? null : { items };
  };
}

function codeOf(value: unknown): string {
  if (typeof value !== "object" || value === null || !("code" in value)) {
    return "";
  }
  return typeof value.code === "string" ? value.code : "";
}
