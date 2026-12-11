import assert from "node:assert/strict";
import { test } from "node:test";

import {
  budgetsFor,
  categoryKind,
  exportDialect,
  exportHref,
  exportQuery,
  labelBody,
  missingEnglish,
  readApplied,
  readCategories,
  readLegacy,
  readTags,
  ruleNames,
  settingsTab,
  tagKind,
  taxonomyTab,
  isSettingsPath,
  isTaxonomyPath,
} from "./taxonomy.ts";

void test("taxonomy and settings paths pick a tab", () => {
  assert.equal(isTaxonomyPath("/taxonomy?x=1"), true);
  assert.equal(isTaxonomyPath("/taxonomy/tags"), true);
  assert.equal(isTaxonomyPath("/settings"), false);
  assert.equal(taxonomyTab("/taxonomy/tags"), "tags");
  assert.equal(taxonomyTab("/taxonomy/legacy"), "legacy");
  assert.equal(taxonomyTab("/taxonomy"), "categories");
  assert.equal(isSettingsPath("/settings/export"), true);
  assert.equal(isSettingsPath("/taxonomy"), false);
  assert.equal(settingsTab("/settings/export"), "export");
  assert.equal(settingsTab("/settings"), "language");
});

void test("kinds and budgets stay inside the engine sets", () => {
  assert.equal(categoryKind("income"), "income");
  assert.equal(categoryKind("nope"), "expense");
  assert.equal(tagKind("person"), "person");
  assert.equal(tagKind("nope"), "other");
  assert.deepEqual(budgetsFor("expense"), ["fixed", "discretionary"]);
  assert.deepEqual(budgetsFor("income"), ["none"]);
  assert.equal(missingEnglish({ pt: "Várias", en: "  " }), true);
  assert.equal(missingEnglish({ pt: "Várias", en: "Other" }), false);
});

void test("a label omits blank English and a blank Portuguese is refused", () => {
  assert.equal(labelBody("  ", "Other"), null);
  assert.deepEqual(labelBody(" Várias ", "  "), { "pt-PT": "Várias" });
  assert.deepEqual(labelBody("Várias", "Other"), { "pt-PT": "Várias", en: "Other" });
});

void test("the export query follows the span and the dialect", () => {
  const now = new Date(2099, 0, 2);
  const query = exportQuery("/settings/export?from=2099-01-01&to=2099-06-30", now, "en", "excel-pt");
  assert.deepEqual(query, { from: "2099-01-01", to: "2099-06-30", lang: "en", dialect: "excel-pt" });
  assert.equal(exportDialect("/settings/export?dialect=excel-pt"), "excel-pt");
  assert.equal(exportDialect("/settings"), "rfc4180");
  assert.equal(
    exportHref({ from: "2099-01-01", to: "2099-12-31", group: "month" }, "rfc4180"),
    "/settings/export?from=2099-01-01&to=2099-12-31&dialect=rfc4180",
  );
});

void test("a category page keeps a complete row", () => {
  const categories = readCategories({
    items: [
      "no",
      { id: "cat-1", code: "varias", kind: "expense", budget_class: "discretionary", sort: 1, active: true, label: { "pt-PT": "Várias" } },
      { code: "casa" },
      { id: "cat-2", code: "casa", sort: 1.5 },
      { id: "cat-3", code: "casa", sort: 2, label: "no" },
    ],
  });
  assert.ok(categories !== null);
  const first = categories[0];
  assert.ok(first !== undefined);
  assert.equal(first.label.en, "");
  assert.equal(first.active, true);
  assert.equal(categories.length, 2);
  assert.equal(readCategories({}), null);
  assert.equal(readCategories(null), null);
  assert.equal(readCategories([]), null);
});

void test("a tag page drops a blank name", () => {
  const tags = readTags({ items: [{ id: "tag-1", name: "viagemteste", kind: "trip" }, { id: "tag-2", name: "" }, { id: 1 }] });
  assert.ok(tags !== null);
  assert.equal(tags.length, 1);
  assert.equal(readTags({ items: "no" }), null);
});

void test("a legacy page keeps string tag ids", () => {
  const legacy = readLegacy({
    items: [
      { id: "map-1", legacy_category: "Despesas Várias", legacy_label: "Detalhe", subcategory_id: null, tag_ids: ["tag-1", 2], applied: false },
      { id: "map-2" },
    ],
  });
  assert.ok(legacy !== null);
  const first = legacy[0];
  assert.ok(first !== undefined);
  assert.equal(first.subcategoryId, "");
  assert.deepEqual(first.tagIds, ["tag-1"]);
  assert.equal(first.applied, false);
  assert.equal(readLegacy({ items: null }), null);
});

void test("an apply count and rule names come off the problem body", () => {
  assert.equal(readApplied({ applied: 2 }), 2);
  assert.equal(readApplied({ applied: 1.5 }), null);
  assert.equal(readApplied(null), null);
  assert.equal(readApplied([]), null);
  assert.deepEqual(ruleNames({ rules: [{ name: "Regra teste" }, { name: "" }, "no", null] }), ["Regra teste"]);
  assert.deepEqual(ruleNames({}), []);
  assert.deepEqual(ruleNames(null), []);
});
