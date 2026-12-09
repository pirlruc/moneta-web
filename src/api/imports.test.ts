import assert from "node:assert/strict";
import { test } from "node:test";

import type { Client } from "openapi-fetch";

import type { paths } from "../generated/schema.ts";
import type { ProfileDraft } from "../domain/importWizard.ts";
import { importActions, loadCatalog, revertBatch, saveProfile, uploadBody, uploadFile } from "./imports.ts";

const draft: ProfileDraft = {
  code: "pacc00000",
  name: "mov.csv",
  parser: "generic_csv",
  options: { date: "date", description: "description", amount: "amount", decimal: "comma", sign: "signed" },
  account_id: "acc",
};

function client(status: number, data: unknown): Client<paths> {
  const response = new Response(null, { status });
  return {
    GET: () => Promise.resolve({ data, response }),
    POST: () => Promise.resolve({ data, response }),
  } as unknown as Client<paths>;
}

void test("catalog, profile, and revert results follow the response", async () => {
  const listed = await loadCatalog(client(200, { items: [{ id: "a", name: "Conta" }] }));
  assert.equal(listed.accounts[0]?.name, "Conta");
  const saved = await saveProfile(client(201, { id: "p1" }), draft);
  assert.equal("id" in saved ? saved.id : "", "p1");
  const blank = await saveProfile(client(201, { id: "" }), draft);
  assert.equal("code" in blank ? blank.code : "", "unknown");
  const refused = await saveProfile(client(422, { code: "conflict" }), draft);
  assert.equal("code" in refused ? refused.code : "", "conflict");
  assert.equal(await revertBatch(client(204, null), "b1"), null);
  const blocked = await revertBatch(client(409, { code: "conflict" }), "b1");
  assert.equal(blocked?.code, "conflict");
});

void test("an upload body keeps counts only for a created batch", () => {
  const created = uploadBody(201, { id: "b", pending: 1, skipped: 0, possible_duplicates: 2 }, "mov.csv");
  assert.equal("batchId" in created ? created.pending : -1, 1);
  assert.equal("batchId" in created ? created.possibleDuplicates : -1, 2);
  const missing = uploadBody(201, { pending: 1 }, "mov.csv");
  assert.equal("code" in missing ? missing.code : "", "unknown");
  const refused = uploadBody(422, { code: "conflict" }, "mov.csv");
  assert.equal("code" in refused ? refused.code : "", "conflict");
});

void test("the upload posts the file and reads a missing token", async () => {
  const original = globalThis.fetch;
  const file = new File(["a"], "mov.csv");
  try {
    globalThis.fetch = (_input, init) => {
      const headers = new Headers(init?.headers);
      assert.equal(headers.get("X-CSRF-Token"), "abc");
      return Promise.resolve(new Response(JSON.stringify({
        id: "b",
        pending: 1,
        skipped: 0,
        possible_duplicates: 0,
      }), { status: 201, headers: { "content-type": "application/json" } }));
    };
    const created = await uploadFile("__Host-moneta_csrf=abc", "acc", file);
    assert.equal("batchId" in created ? created.batchId : "", "b");
    globalThis.fetch = (_input, init) => {
      const headers = new Headers(init?.headers);
      assert.equal(headers.get("X-CSRF-Token"), null);
      return Promise.resolve(new Response("nope", { status: 500 }));
    };
    const failed = await uploadFile("", "acc", file);
    assert.equal("code" in failed ? failed.code : "", "unknown");
  } finally {
    globalThis.fetch = original;
  }
});

void test("the action bundle calls each engine method", async () => {
  const original = globalThis.fetch;
  globalThis.fetch = () => Promise.resolve(new Response(JSON.stringify({ id: "b", pending: 0, skipped: 0, possible_duplicates: 0 }), {
    status: 201,
    headers: { "content-type": "application/json" },
  }));
  try {
    const actions = importActions(client(201, { id: "p1", items: [] }));
    const catalog = await actions.load();
    assert.equal(catalog.history.length, 0);
    const saved = await actions.saveProfile(draft);
    assert.equal("id" in saved ? saved.id : "", "p1");
    assert.equal(await actions.revert("b1"), null);
    const uploaded = await actions.upload("acc", new File(["a"], "mov.csv"));
    assert.equal("batchId" in uploaded ? uploaded.batchId : "", "b");
  } finally {
    globalThis.fetch = original;
  }
});
