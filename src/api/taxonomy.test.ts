import assert from "node:assert/strict";
import { test } from "node:test";

import type { Client } from "openapi-fetch";

import type { paths } from "../generated/schema.ts";
import {
  applyLegacy,
  createCategory,
  createLegacy,
  createSubcategory,
  createTag,
  loadCategories,
  loadExport,
  loadLegacy,
  loadTags,
  saveCategory,
  saveLegacy,
  saveTag,
  taxonomyActions,
} from "./taxonomy.ts";

interface Seen {
  readonly method: string;
  readonly path: string;
  readonly query: unknown;
  readonly body: unknown;
}

function client(status: number, data: unknown, seen: Seen[], response = new Response(null, { status })): Client<paths> {
  const call = (method: string) => (path: string, init?: { params?: { query?: unknown }; body?: unknown }) => {
    seen.push({ method, path, query: init?.params?.query, body: init?.body });
    return Promise.resolve({ data, response });
  };
  return { GET: call("GET"), POST: call("POST"), PATCH: call("PATCH") } as unknown as Client<paths>;
}

const label = { "pt-PT": "Várias", en: "Other" };
const category = {
  id: "cat-1",
  code: "varias",
  kind: "expense",
  budget_class: "discretionary",
  sort: 1,
  active: true,
  label,
};

function codeOf(value: { readonly code: string } | object): string {
  return "code" in value ? value.code : "";
}

void test("categories read a page and refuse a bad one", async () => {
  const seen: Seen[] = [];
  const loaded = await loadCategories(client(200, { items: [category] }, seen));
  assert.equal("items" in loaded ? loaded.items.length : 0, 1);
  const row = seen[0];
  assert.ok(row !== undefined);
  assert.equal(row.path, "/api/v1/categories");
  const refused = await loadCategories(client(401, { code: "unauthenticated" }, []));
  assert.equal(codeOf(refused), "unauthenticated");
});

void test("tags and the legacy map read a page", async () => {
  const blank = await loadTags(client(200, {}, []));
  assert.equal(codeOf(blank), "invalid_body");
  const tags = await loadTags(client(200, { items: [{ id: "tag-1", name: "viagemteste", kind: "trip" }] }, []));
  assert.equal("items" in tags ? tags.items.length : 0, 1);
  const maps = await loadLegacy(client(200, { items: [] }, []));
  assert.equal("items" in maps ? maps.items.length : -1, 0);
});

void test("a category save can disable rules and a create posts the draft", async () => {
  const seen: Seen[] = [];
  const held = await saveCategory(client(409, { code: "referenced_by_rules", rules: [{ name: "Regra teste" }] }, seen), {
    id: "cat-1",
    label,
    budget: "discretionary",
    sort: 1,
    active: false,
    disableRules: false,
  });
  assert.deepEqual(held, { code: "referenced_by_rules", rules: ["Regra teste"] });
  const saved = await saveCategory(client(200, {}, seen), {
    id: "cat-1",
    label,
    budget: "discretionary",
    sort: 1,
    active: false,
    disableRules: true,
  });
  assert.equal(saved, null);
  assert.deepEqual(seen[1]?.query, { disable_rules: true });
  const created = await createCategory(client(201, {}, []), {
    code: "varias",
    label,
    kind: "expense",
    budget: "discretionary",
    sort: 0,
  });
  assert.equal(created, null);
  const denied = await createCategory(client(422, { code: "invalid_body" }, []), {
    code: "varias",
    label,
    kind: "expense",
    budget: "none",
    sort: 0,
  });
  assert.equal(denied?.code, "invalid_body");
});

void test("a subcategory returns its code and a blank body is refused", async () => {
  const made = await createSubcategory(client(201, { code: "d1234abcd" }, []), {
    categoryId: "cat-1",
    code: "d1234abcd",
    label,
  });
  assert.deepEqual(made, { code: "d1234abcd" });
  const blank = await createSubcategory(client(201, {}, []), { categoryId: "cat-1", code: "d1234abcd", label });
  assert.equal("rules" in blank ? blank.code : "", "invalid_body");
  const refused = await createSubcategory(client(404, { code: "not_found" }, []), {
    categoryId: "cat-1",
    code: "d1234abcd",
    label,
  });
  assert.equal("rules" in refused ? refused.code : "", "not_found");
  const missing = await createSubcategory(client(201, { code: 1 }, []), { categoryId: "cat-1", code: "d1234abcd", label });
  assert.equal("rules" in missing ? missing.code : "", "invalid_body");
});

void test("tags and legacy mappings save, and apply returns a count", async () => {
  const seen: Seen[] = [];
  assert.equal(await saveTag(client(200, {}, seen), { id: "tag-1", name: "viagemteste", kind: "trip" }), null);
  assert.equal(seen[0]?.path, "/api/v1/tags/{tag_id}");
  const refused = await createTag(client(422, { code: "invalid_body" }, []), { id: "", name: "viagemteste", kind: "trip" });
  assert.equal(refused?.code, "invalid_body");
  assert.equal(await createTag(client(201, {}, []), { id: "", name: "viagemteste", kind: "event" }), null);
  const cleared = await saveLegacy(client(200, {}, seen), { id: "map-1", subcategoryId: "", tagIds: [] });
  assert.equal(cleared, null);
  assert.deepEqual(seen[1]?.body, { subcategory_id: null, tag_ids: [] });
  const mapped = await createLegacy(client(201, {}, []), { legacyCategory: "Despesas Várias", legacyLabel: "Detalhe" });
  assert.equal(mapped, null);
  const applied = await applyLegacy(client(200, { applied: 1 }, []));
  assert.deepEqual(applied, { applied: 1 });
  const bad = await applyLegacy(client(200, {}, []));
  assert.equal("code" in bad ? bad.code : "", "invalid_body");
  const denied = await applyLegacy(client(401, { code: "unauthenticated" }, []));
  assert.equal("code" in denied ? denied.code : "", "unauthenticated");
});

void test("the csv export reads a string body or the response text", async () => {
  const text = await loadExport(client(200, "a,b\n", []), { from: "2099-01-01", to: "2099-12-31", lang: "pt-PT", dialect: "rfc4180" });
  assert.deepEqual(text, { text: "a,b\n" });
  const streamed = await loadExport(
    client(200, null, [], new Response("c,d\n", { status: 200 })),
    { from: "2099-01-01", to: "2099-12-31", lang: "en", dialect: "excel-pt" },
  );
  assert.deepEqual(streamed, { text: "c,d\n" });
  const refused = await loadExport(client(422, { code: "invalid_body" }, []), {
    from: "2099-01-01",
    to: "2099-12-31",
    lang: "pt-PT",
    dialect: "rfc4180",
  });
  assert.equal("code" in refused ? refused.code : "", "invalid_body");
  const wired = taxonomyActions(client(200, { items: [] }, []));
  const page = await wired.loadCategories();
  assert.equal("items" in page ? page.items.length : -1, 0);
});
