import assert from "node:assert/strict";
import { test } from "node:test";

import type { ProfileDraft } from "../domain/importWizard.ts";
import { importActions, loadCatalog, revertBatch, saveProfile, uploadFile } from "./imports.ts";
import { answer, apiReturning, codeOf, fakeApi } from "../test/api.ts";

const draft: ProfileDraft = {
  code: "pacc00000",
  name: "mov.csv",
  parser: "generic_csv",
  options: { date: "date", description: "description", amount: "amount", decimal: "comma", sign: "signed" },
  account_id: "acc",
};

void test("catalog, profile, and revert results follow the response", async () => {
  const listed = await loadCatalog(apiReturning(200, { items: [{ id: "a", name: "Conta" }] }));
  assert.ok(!("code" in listed));
  assert.equal(listed.accounts[0]?.name, "Conta");
  assert.equal(codeOf(await loadCatalog(apiReturning(401, { code: "unauthenticated" }))), "unauthenticated");
  const saved = await saveProfile(apiReturning(201, { id: "p1" }), draft);
  assert.equal("id" in saved ? saved.id : "", "p1");
  assert.equal(codeOf(await saveProfile(apiReturning(201, { id: "" }), draft)), "invalid_body");
  assert.equal(codeOf(await saveProfile(apiReturning(422, { code: "conflict" }), draft)), "conflict");
  assert.deepEqual(await revertBatch(apiReturning(204), "b1"), { unlinked: 0, reopened: 0 });
  const blocked = await revertBatch(apiReturning(409, { code: "edited_after_confirm" }), "b1");
  assert.equal(codeOf(blocked), "edited_after_confirm");
});

void test("the upload posts the form with the token and keeps the counts", async () => {
  const sent: Request[] = [];
  const api = fakeApi((request) => {
    sent.push(request);
    return answer(201, { id: "b", pending: 1, skipped: 0, possible_duplicates: 2 });
  }, { cookie: () => "__Host-moneta_csrf=abc" });
  const created = await uploadFile(api, "acc", new File(["a"], "mov.csv"));
  assert.ok("batchId" in created);
  assert.deepEqual([created.batchId, created.pending, created.possibleDuplicates], ["b", 1, 2]);
  const [posted] = sent;
  assert.ok(posted !== undefined);
  assert.equal(posted.headers.get("X-CSRF-Token"), "abc");
  assert.match(posted.headers.get("content-type") ?? "", /^multipart\/form-data; boundary=/u);
  const form = await posted.formData();
  assert.equal(form.get("account_id"), "acc");
  assert.equal((form.get("file") as File).name, "mov.csv");
});

void test("a refused upload, an expired session, and an odd answer are failures", async () => {
  const file = new File(["a"], "mov.csv");
  assert.equal(codeOf(await uploadFile(apiReturning(422, { code: "bad_date" }), "acc", file)), "bad_date");
  assert.equal(codeOf(await uploadFile(apiReturning(201, { pending: 1 }), "acc", file)), "invalid_body");
  let expired = 0;
  const lost = fakeApi(() => answer(401, { code: "unauthenticated" }), { onUnauthorized: () => { expired += 1; } });
  assert.equal(codeOf(await uploadFile(lost, "acc", file)), "unauthenticated");
  assert.equal(expired, 1);
});

void test("the action bundle calls each engine method", async () => {
  const actions = importActions(apiReturning(201, { id: "p1", items: [], pending: 0, skipped: 0, possible_duplicates: 0 }));
  const catalog = await actions.load();
  assert.equal("history" in catalog ? catalog.history.length : -1, 0);
  const saved = await actions.saveProfile(draft);
  assert.equal("id" in saved ? saved.id : "", "p1");
  assert.deepEqual(await actions.revert("b1"), { unlinked: 0, reopened: 0 });
  const uploaded = await actions.upload("acc", new File(["a"], "mov.csv"));
  assert.equal("batchId" in uploaded ? uploaded.batchId : "", "p1");
});

void test("a revert reports what it changed elsewhere, and nothing on an engine that does not say", async () => {
  const counted = await revertBatch(apiReturning(200, { id: "b1", status: "reverted", unlinked_count: 2, reopened_count: 1 }), "b1");
  assert.deepEqual(counted, { unlinked: 2, reopened: 1 });
  assert.deepEqual(await revertBatch(apiReturning(200, { id: "b1", status: "reverted" }), "b1"), { unlinked: 0, reopened: 0 });
});
