import assert from "node:assert/strict";
import { test } from "node:test";

import type { Client } from "openapi-fetch";

import type { paths } from "../generated/schema.ts";
import { ledgerActions, loadDetail, loadExplain, loadLedger, prefillRule, saveAllocations } from "./ledger.ts";

const line = {
  id: "line-1",
  account_id: "acc",
  value_date: "2024-01-02",
  merchant_key: "LOJA CASA",
  txn_type: "expense",
  amount_minor: -1000,
  currency: "EUR",
  confirmed_at: "2024-01-03T00:00:00",
  booking_date: "2024-01-02",
  description: "COMPRA LOJA CASA",
  confirmed_by: "user-1",
  allocations: [],
  links: [],
  audit: [],
};

function client(status: number, data: unknown, error?: unknown): Client<paths> {
  const response = new Response(null, { status });
  const sent = Promise.resolve({ data, error, response });
  return {
    GET: () => sent,
    PUT: () => sent,
    POST: () => sent,
  } as unknown as Client<paths>;
}

const body = {
  ok: true as const,
  allocations: [{
    scope_code: "conjunta",
    category_code: "varias",
    subcategory_code: null,
    beneficiary_id: null,
    tags: ["viagemteste"],
    amount_minor: -1000,
    note: null,
    source: "manual" as const,
  }],
  attestation: {
    by_scope: [{ scope_id: "s1", count: 1, total_minor: -1000 }],
    total_count: 1,
    total_minor: -1000,
  },
};

void test("a ledger page follows the first problem", async () => {
  const loaded = await loadLedger(client(200, { items: [line], next_cursor: null }), "");
  assert.equal("page" in loaded ? loaded.page.items.length : 0, 1);
  const queried = await loadLedger(client(200, { items: [] }), "loja");
  assert.equal("page" in queried ? queried.page.items.length : -1, 0);
  const refused = await loadLedger(client(401, { code: "unauthenticated" }), "");
  assert.equal("code" in refused ? refused.code : "", "unauthenticated");
  const seen: { query?: unknown } = {};
  await loadLedger(capturing(seen), "loja", "c1");
  const query = seen.query as { q?: string; category_ids?: string[] };
  assert.equal(query.q, "loja");
  assert.deepEqual(query.category_ids, ["c1"]);
});

function capturing(seen: { query?: unknown }): Client<paths> {
  const response = new Response(null, { status: 200 });
  const sent = Promise.resolve({ data: { items: [] }, response });
  return {
    GET: (_path: string, init?: { params?: { query?: unknown } }) => {
      seen.query = init?.params?.query;
      return sent;
    },
    PUT: () => sent,
  } as unknown as Client<paths>;
}

void test("a detail and a save follow the response status", async () => {
  const detail = await loadDetail(client(200, line), "line-1");
  assert.equal("description" in detail ? detail.description : "", "COMPRA LOJA CASA");
  const missing = await loadDetail(client(404, { code: "not_found" }), "line-1");
  assert.equal("code" in missing ? missing.code : "", "not_found");
  const blank = await loadDetail(client(200, {}), "line-1");
  assert.equal("code" in blank ? blank.code : "", "invalid_body");
  const saved = await saveAllocations(client(200, line), "line-1", body);
  assert.equal("id" in saved ? saved.id : "", "line-1");
  const blocked = await saveAllocations(client(409, { code: "attestation_mismatch" }), "line-1", { ...body, attestation: null });
  assert.equal("code" in blocked ? blocked.code : "", "attestation_mismatch");
  const empty = await saveAllocations(client(200, null), "line-1", { ...body, attestation: null });
  assert.equal("code" in empty ? empty.code : "", "invalid_body");
});

void test("ledger actions reuse the page loader", async () => {
  const wired = ledgerActions(client(200, { items: [], next_cursor: null }));
  const page = await wired.load("loja");
  assert.equal("page" in page ? page.page.items.length : -1, 0);
  const detail = await wired.detail("line-1");
  assert.equal("code" in detail ? detail.code : "", "invalid_body");
  const saved = await wired.save("line-1", { ...body, attestation: null });
  assert.equal("code" in saved ? saved.code : "", "invalid_body");
  const explained = await wired.explain("line-1");
  assert.equal("code" in explained ? explained.code : "", "invalid_body");
});

void test("an explanation names the rule and a prefill is not saved", async () => {
  const document = {
    step: "linker",
    linker: "refund",
    rule: { id: "r1", version: 1, tag_rules: [], tags: [], trace: [] },
    inactive_higher: "no",
    history: null,
    model: null,
    stale_rule_version: false,
    current: null,
    items: [{ id: "f1", rule_id: "r1", code: "high_override" }],
  };
  const explained = await loadExplain(client(200, document), "line-1");
  assert.equal("trace" in explained ? explained.trace.linker : "", "refund");
  assert.equal("override" in explained ? explained.override : false, true);
  const missing = await loadExplain(client(404, null, { code: "not_found" }), "line-1");
  assert.equal("code" in missing ? missing.code : "", "not_found");
  const draft = await prefillRule(client(200, { match: { all: [] }, action: { type: "classify" } }), "line-1");
  assert.equal("draft" in draft, true);
  const refused = await prefillRule(client(404, null, { code: "not_found" }), "line-1");
  assert.equal("code" in refused ? refused.code : "", "not_found");
});
