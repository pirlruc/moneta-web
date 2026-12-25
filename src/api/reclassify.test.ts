import assert from "node:assert/strict";
import { test } from "node:test";

import { applyRun, loadRun, previewRun, revertRun } from "./reclassify.ts";
import { answer, apiReturning, codeOf, fakeApi, record, type Seen } from "../test/api.ts";

function client(status: number, data: unknown, seen: Seen[]) {
  return record(apiReturning(status, data), seen);
}

/** Answer each route from its path. */
function routed(reply: (path: string) => readonly [number, unknown]) {
  return fakeApi((request) => answer(...reply(new URL(request.url).pathname)));
}

const run = {
  id: "r1",
  status: "previewed",
  result_hash: "abc",
  counts: { would_change: 1, scope_changes: 1, unchanged: 0, skipped_manual: 0, skipped_linked: 0 },
};

void test("a preview omits an empty account and apply sends the hash", async () => {
  const seen: Seen[] = [];
  const opened = await previewRun(client(201, run, seen), { from: "2099-01-01", to: "2099-03-31", accountId: "", includeManual: false });
  assert.deepEqual(opened, { id: "r1" });
  const body = seen[0]?.body;
  assert.ok(body !== undefined && typeof body === "object" && body !== null && "filter" in body);
  const filter = body.filter;
  assert.ok(filter !== undefined && typeof filter === "object" && filter !== null);
  assert.equal("account_ids" in filter, false);
  const scoped = await previewRun(client(201, run, []), { from: "2099-01-01", to: "2099-03-31", accountId: "a1", includeManual: true });
  assert.equal("id" in scoped, true);
  const refused = await previewRun(client(422, { code: "rule_invalid" }, []), { from: "2099-01-01", to: "2099-03-31", accountId: "", includeManual: false });
  assert.equal(codeOf(refused), "rule_invalid");
  const applied = await applyRun(client(202, { status: "applying", written: 1, job_id: "j1" }, seen), "r1", "abc", {
    accept_label_changes: false,
    accepted_scope_change_ids: ["11111111-1111-1111-1111-111111111111"],
    attestation: null,
  });
  assert.deepEqual(applied, { status: "applying", written: 1, jobId: "j1" });
  assert.deepEqual(seen.at(-1)?.header, { "if-match": "abc" });
  const stale = await applyRun(client(409, { code: "preview_stale" }, []), "r1", "abc", { accept_label_changes: false });
  assert.equal(codeOf(stale), "preview_stale");
  const blank = await applyRun(client(200, {}, []), "r1", "abc", { accept_label_changes: true });
  assert.equal(codeOf(blank), "invalid_body");
});

void test("a run page reads the lines and undo reads both counts", async () => {
  const catalog = { items: [{ id: "a1", code: "conjunta", name: "Caixa teste" }] };
  const first = { items: [{ txn_id: "t1", before: { parts: [] }, after: { parts: [] }, scope_change: false, applied: false }], next_cursor: "t1" };
  const last = { items: [], next_cursor: null };
  let call = 0;
  const api = routed((path) => {
    if (path.includes("items")) {
      call += 1;
      return [200, call === 1 ? first : last];
    }
    return [200, path.includes("scopes") || path.includes("accounts") ? catalog : run];
  });
  const page = await loadRun(api, "r1");
  assert.ok(!("code" in page));
  assert.equal(page.rows.length >= 1, true);
  assert.equal(page.accounts[0]?.name, "Caixa teste");
  const missing = await loadRun(client(404, { code: "not_found" }, []), "r1");
  assert.equal(codeOf(missing), "not_found");
  const undone = await revertRun(client(200, { reverted: 1, skipped_modified: 2 }, []), "r1");
  assert.deepEqual(undone, { reverted: 1, skipped: 2 });
  const broken = await revertRun(client(200, {}, []), "r1");
  assert.equal(codeOf(broken), "invalid_body");
  const denied = await revertRun(client(409, { code: "preview_stale" }, []), "r1");
  assert.equal(codeOf(denied), "preview_stale");
  const unread = await loadRun(client(200, { id: "r1" }, []), "r1");
  assert.equal(codeOf(unread), "invalid_body");
  const empty = await applyRun(client(200, [], []), "r1", "abc", { accept_label_changes: false });
  assert.equal(codeOf(empty), "invalid_body");
  const quiet = await applyRun(client(202, { status: "applying", written: 0 }, []), "r1", "abc", { accept_label_changes: false });
  assert.deepEqual(quiet, { status: "applying", written: 0, jobId: "" });
  const refusedPreview = await previewRun(client(201, {}, []), { from: "2099-01-01", to: "2099-03-31", accountId: "", includeManual: false });
  assert.equal(codeOf(refusedPreview), "invalid_body");
});

void test("a refused catalog or item page is returned as a problem", async () => {
  const scopes = routed((path) => path.includes("scopes") ? [404, { code: "not_found" }] : [200, run]);
  assert.equal(codeOf(await loadRun(scopes, "r1")), "not_found");
  const items = routed((path) => path.includes("items") ? [400, { code: "invalid_cursor" }] : [200, run]);
  assert.equal(codeOf(await loadRun(items, "r1")), "invalid_cursor");
  const accounts = routed((path) => [200, path.includes("accounts") ? { items: [{ id: "" }, { id: "a1" }] } : run]);
  const named = await loadRun(accounts, "r1");
  assert.ok(!("code" in named));
  assert.equal(named.accounts[0]?.name, "a1");
  const blank = routed((path) => [200, path.includes("accounts") ? null : run]);
  const emptyAccounts = await loadRun(blank, "r1");
  assert.ok(!("code" in emptyAccounts));
  assert.equal(emptyAccounts.accounts.length, 0);
});
