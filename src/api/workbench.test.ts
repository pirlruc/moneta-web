import assert from "node:assert/strict";
import { test } from "node:test";

import { benchActions } from "./workbench.ts";
import { answer, apiReturning, codeOf, fakeApi, record, type Seen } from "../test/api.ts";

function client(status: number, data: unknown) {
  return apiReturning(status, data);
}

const file = {
  format: "moneta-rules" as const,
  schema_version: 1 as const,
  exported_at: "2099-01-01",
  groups: [],
  rules: [{ name: "Regra teste", match: { all: [] }, action: { type: "classify" } }],
  split_templates: [{ name: "Modelo", parts: [{ part: "remainder" }] }],
  merchant_aliases: [{ pattern: "LOJA CASA*", canonical: "LOJA CASA", priority: 1 }],
};

void test("accept, dismiss, lint, and a document round trip", async () => {
  const api = benchActions(client(200, { status: "dismissed", job_id: "j1", id: "a1", pattern: "LOJA CASA*", canonical: "LOJA CASA", priority: 1, is_regex: false }));
  const draft = { match: { all: [] }, action: { type: "classify", category_code: "varias" } };
  const accepted = await benchActions(client(200, draft)).accept("s1");
  assert.ok("draft" in accepted);
  const dismissed = await api.dismiss("s1", true);
  assert.deepEqual(dismissed, { status: "dismissed" });
  const blank = await benchActions(client(200, {})).dismiss("s1", false);
  assert.equal(codeOf(blank), "invalid_body");
  const queued = await api.lint();
  assert.deepEqual(queued, { jobId: "j1" });
  const quiet = await benchActions(client(202, {})).lint();
  assert.equal(codeOf(quiet), "invalid_body");
  const created = await api.createAlias({ pattern: "LOJA CASA*", canonical: "LOJA CASA", priority: 1, is_regex: false });
  assert.ok(!("code" in created));
  const removed = await api.deleteAlias("a1");
  assert.deepEqual(removed, { ok: true });
  const refused = await benchActions(client(404, { code: "not_found" })).deleteAlias("a1");
  assert.equal(codeOf(refused), "not_found");
  const exported = await benchActions(client(200, file)).exportRules();
  assert.equal("format" in exported, true);
  const broken = await benchActions(client(200, {})).exportRules();
  assert.equal(codeOf(broken), "invalid_body");
  const plan = { summary: { groups: [{ op: "create", name: "Grupo teste", source: "Grupo teste" }], rules: [], templates: [], aliases: [] }, errors: [] };
  const preview = await benchActions(client(200, plan)).importRules("preview", "skip", file);
  assert.ok(!("code" in preview));
  assert.equal(preview.groups[0]?.op, "create");
  const denied = await benchActions(client(422, { code: "rule_invalid" })).importRules("apply", "replace", file);
  assert.equal(codeOf(denied), "rule_invalid");
  const closed = benchActions(client(409, { code: "conflict" }));
  assert.equal(codeOf(await closed.accept("s1")), "conflict");
  assert.equal(codeOf(await closed.dismiss("s1", false)), "conflict");
  assert.equal(codeOf(await closed.lint()), "conflict");
  assert.equal(codeOf(await closed.createAlias({ pattern: "LOJA CASA*", canonical: "LOJA CASA", priority: 1, is_regex: true })), "conflict");
  assert.equal(codeOf(await closed.exportRules()), "conflict");
  assert.equal(codeOf(await closed.restore("r1", 1)), "conflict");
  const unreadable = await benchActions(client(200, {})).createAlias({ pattern: "LOJA CASA*", canonical: "LOJA CASA", priority: 0, is_regex: false });
  assert.equal(codeOf(unreadable), "invalid_body");
  const restored = await api.restore("r1", 2);
  assert.deepEqual(restored, { ok: true });
  const missing = await benchActions(client(404, { code: "not_found" })).revisions("r1");
  assert.equal(codeOf(missing), "not_found");
});

void test("a suggestion page stops on the last cursor", async () => {
  let call = 0;
  const api = fakeApi((request) => {
    call += 1;
    return answer(200, request.url.includes("suggestions") && call === 1
      ? { items: [{ id: "s1", merchant_key: "LOJA CASA", sign: "debit", support: 5, share_bp: 10000 }], next_cursor: "s1" }
      : { items: [], next_cursor: null });
  });
  const page = await benchActions(api).suggestions();
  assert.ok(!("code" in page));
  assert.equal(page.items.length, 1);
  assert.equal(page.complete, true);
  const failed = await benchActions(client(500, { code: "unknown" })).findings();
  assert.equal(codeOf(failed), "unknown");
  assert.equal(codeOf(await benchActions(client(404, { code: "not_found" })).aliases()), "not_found");
  const odd = {
    ...file,
    rules: [{ name: "Regra teste" }],
    split_templates: [{ name: "Modelo", parts: [null, { part: "remainder" }] }, { name: "Sem partes" }],
  };
  const imported = await benchActions(client(200, { summary: { groups: [], rules: [], templates: [], aliases: [] }, errors: [] })).importRules("preview", "rename", odd);
  assert.ok(!("code" in imported));
});

void test("an imported rule file keeps its groups and fills what they omit", async () => {
  const seen: Seen[] = [];
  const api = record(apiReturning(409, { code: "rule_invalid" }), seen);
  const file = {
    format: "moneta-rules" as const,
    schema_version: 1 as const,
    exported_at: "2099-01-01T00:00:00Z",
    groups: [{ name: "Grupo teste", sort: 2, description: "nota" }, { name: "Parado", enabled: false }],
    rules: [],
    split_templates: [],
    merchant_aliases: [],
  };
  const refused = await benchActions(api).importRules("preview", "skip", file);
  assert.equal(codeOf(refused), "rule_invalid");
  const body = seen[0]?.body as { document?: { groups?: { name: string; sort: number; enabled: boolean }[] } };
  assert.deepEqual(body.document?.groups?.map((group) => [group.name, group.sort, group.enabled]), [
    ["Grupo teste", 2, true],
    ["Parado", 0, false],
  ]);
});
