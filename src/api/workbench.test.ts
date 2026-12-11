import assert from "node:assert/strict";
import { test } from "node:test";

import type { Client } from "openapi-fetch";

import type { paths } from "../generated/schema.ts";
import { benchActions } from "./workbench.ts";

function client(status: number, data: unknown): Client<paths> {
  const response = new Response(null, { status });
  const call = () => Promise.resolve({ data, response });
  return { GET: call, POST: call, DELETE: call } as unknown as Client<paths>;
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
  assert.deepEqual(blank, { code: "invalid_body" });
  const queued = await api.lint();
  assert.deepEqual(queued, { jobId: "j1" });
  const quiet = await benchActions(client(202, {})).lint();
  assert.deepEqual(quiet, { code: "invalid_body" });
  const created = await api.createAlias({ pattern: "LOJA CASA*", canonical: "LOJA CASA", priority: 1, is_regex: false });
  assert.ok(!("code" in created));
  const removed = await api.deleteAlias("a1");
  assert.deepEqual(removed, { ok: true });
  const refused = await benchActions(client(404, { code: "not_found" })).deleteAlias("a1");
  assert.deepEqual(refused, { code: "not_found" });
  const exported = await benchActions(client(200, file)).exportRules();
  assert.equal("format" in exported, true);
  const broken = await benchActions(client(200, {})).exportRules();
  assert.deepEqual(broken, { code: "invalid_body" });
  const plan = { summary: { groups: [{ op: "create", name: "Grupo teste", source: "Grupo teste" }], rules: [], templates: [], aliases: [] }, errors: [] };
  const preview = await benchActions(client(200, plan)).importRules("preview", "skip", file);
  assert.ok(!("code" in preview));
  assert.equal(preview.groups[0]?.op, "create");
  const denied = await benchActions(client(422, { code: "rule_invalid" })).importRules("apply", "replace", file);
  assert.deepEqual(denied, { code: "rule_invalid" });
  const closed = benchActions(client(409, { code: "conflict" }));
  assert.deepEqual(await closed.accept("s1"), { code: "conflict" });
  assert.deepEqual(await closed.dismiss("s1", false), { code: "conflict" });
  assert.deepEqual(await closed.lint(), { code: "conflict" });
  assert.deepEqual(await closed.createAlias({ pattern: "LOJA CASA*", canonical: "LOJA CASA", priority: 1, is_regex: true }), { code: "conflict" });
  assert.deepEqual(await closed.exportRules(), { code: "conflict" });
  assert.deepEqual(await closed.restore("r1", 1), { code: "conflict" });
  const unreadable = await benchActions(client(200, {})).createAlias({ pattern: "LOJA CASA*", canonical: "LOJA CASA", priority: 0, is_regex: false });
  assert.deepEqual(unreadable, { code: "invalid_body" });
  const restored = await api.restore("r1", 2);
  assert.deepEqual(restored, { ok: true });
  const missing = await benchActions(client(404, { code: "not_found" })).revisions("r1");
  assert.deepEqual(missing, { code: "not_found" });
});

void test("a suggestion page stops on the last cursor", async () => {
  let call = 0;
  const api = client(200, {});
  api.GET = ((path: string) => {
    call += 1;
    const data = path.includes("suggestions") && call === 1
      ? { items: [{ id: "s1", merchant_key: "LOJA CASA", sign: "debit", support: 5, share_bp: 10000 }], next_cursor: "s1" }
      : { items: [], next_cursor: null };
    return Promise.resolve({ data, response: new Response(null, { status: 200 }) });
  }) as typeof api.GET;
  const page = await benchActions(api).suggestions();
  assert.ok(!("code" in page));
  assert.equal(page.items.length, 1);
  assert.equal(page.complete, true);
  const failed = await benchActions(client(500, { code: "unknown" })).findings();
  assert.deepEqual(failed, { code: "unknown" });
  const erred = client(404, null);
  erred.GET = (() => Promise.resolve({ error: { code: "not_found" }, response: new Response(null, { status: 404 }) })) as typeof erred.GET;
  assert.deepEqual(await benchActions(erred).aliases(), { code: "not_found" });
  const odd = {
    ...file,
    rules: [{ name: "Regra teste" }],
    split_templates: [{ name: "Modelo", parts: [null, { part: "remainder" }] }, { name: "Sem partes" }],
  };
  const imported = await benchActions(client(200, { summary: { groups: [], rules: [], templates: [], aliases: [] }, errors: [] })).importRules("preview", "rename", odd);
  assert.ok(!("code" in imported));
});
