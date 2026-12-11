import assert from "node:assert/strict";
import { test } from "node:test";

import type { Client } from "openapi-fetch";

import type { paths } from "../generated/schema.ts";
import {
  createRule,
  issuesOf,
  loadCatalog,
  loadRule,
  readChoices,
  readReport,
  saveRule,
  testRule,
  validateRule,
  type RuleSave,
} from "./ruleEditor.ts";

interface Seen {
  readonly path: string;
  readonly header: unknown;
  readonly body: unknown;
}

function hasGroup(value: unknown): boolean {
  return typeof value === "object" && value !== null && "group_id" in value;
}

function client(status: number, data: unknown, seen: Seen[]): Client<paths> {
  const response = new Response(null, { status });
  const call = (path: string, init?: { params?: { header?: unknown }; body?: unknown }) => {
    seen.push({ path, header: init?.params?.header, body: init?.body });
    return Promise.resolve({ data, response });
  };
  return { GET: call, POST: call, PATCH: call } as unknown as Client<paths>;
}

const save: RuleSave = {
  name: "Regra teste",
  description: "",
  groupId: "",
  enabled: true,
  note: "",
  match: { all: [{ field: "description", op: "contains", value: "LOJA TESTE" }] },
  action: { type: "classify", category_code: "varias", tags: [] },
  version: 2,
  ruleId: "r1",
};

void test("the catalog reads codes and an empty page is no choices", async () => {
  const seen: Seen[] = [];
  const page = {
    items: [
      { code: "varias", label: { "pt-PT": "Várias" } },
      { name: "viagemteste" },
      { id: "g1", name: "Grupo teste" },
      { code: "" },
    ],
  };
  const catalog = await loadCatalog(client(200, page, seen));
  assert.ok(!("code" in catalog));
  assert.equal(catalog.categories[0]?.id, "varias");
  assert.equal(catalog.groups[0]?.label, "Grupo teste");
  assert.equal(seen.length, 6);
  const refused = await loadCatalog(client(401, { code: "unauthenticated" }, []));
  assert.deepEqual(refused, { code: "unauthenticated" });
  assert.deepEqual(readChoices({}, "code"), []);
  assert.deepEqual(readChoices({ items: [null, { id: "a" }] }, "id"), [{ id: "a", label: "a" }]);
});

void test("create omits an empty group and patch sends the version", async () => {
  const seen: Seen[] = [];
  const created = await createRule(client(200, { id: "r1", version: 1 }, seen), save);
  assert.deepEqual(created, { id: "r1", version: 1 });
  assert.equal(hasGroup(seen[0]?.body), false);
  const patched = await saveRule(client(200, { id: "r1", version: 3 }, []), { ...save, groupId: "g1", description: "Nota teste", note: "Nota teste" });
  assert.deepEqual(patched, { id: "r1", version: 3 });
  const conflict = await saveRule(client(412, { code: "rule_version_conflict", rule: { id: "r1", version: 4 } }, []), save);
  assert.ok("code" in conflict);
  assert.equal(conflict.code, "rule_version_conflict");
  const broken = await createRule(client(200, {}, []), save);
  assert.ok("code" in broken);
  assert.equal(broken.code, "invalid_body");
});

void test("validate and test read the engine documents", async () => {
  const issues = await validateRule(client(422, { errors: [{ pointer: "/match" }, { pointer: 1 }, null] }, []), save.match, save.action);
  assert.deepEqual(issues, { issues: ["/match"] });
  assert.equal(await validateRule(client(200, { valid: true }, []), save.match, save.action), null);
  assert.deepEqual(issuesOf({}), []);
  const scan = await testRule(client(200, {
    matched_count: 2,
    changes_count: 1,
    pending_matched_count: 1,
    sample: [
      { id: "s1", description_norm: "LOJA TESTE", amount_minor: 10, manual: true, scope_change: false, linked: false },
      { id: 1 },
      { id: "s2", description_norm: "LOJA TESTE", amount_minor: null },
    ],
  }, []), { match: save.match, action: save.action, period: "12m", limit: 20 });
  assert.ok(!("code" in scan));
  assert.equal(scan.matched, 2);
  assert.equal(scan.sample[0]?.description, "LOJA TESTE");
  const adhoc = await testRule(client(200, { ad_hoc: { matched: true } }, []), { match: save.match, action: save.action, limit: 1 });
  assert.ok(!("code" in adhoc));
  assert.equal(adhoc.adHocMatched, true);
  const refused = await testRule(client(422, { code: "rule_invalid" }, []), { match: save.match, action: save.action, limit: 1 });
  assert.deepEqual(refused, { code: "rule_invalid" });
  const blank = await testRule(client(200, {}, []), { match: save.match, action: save.action, limit: 1 });
  assert.deepEqual(blank, { code: "invalid_body" });
  assert.equal(readReport(null), null);
  const loaded = await loadRule(client(200, { id: "r1", version: 1 }, []), "r1");
  assert.ok("rule" in loaded);
  const missing = await loadRule(client(404, { code: "not_found" }, []), "r1");
  assert.deepEqual(missing, { code: "not_found" });
});
