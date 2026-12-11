import assert from "node:assert/strict";
import { test } from "node:test";

import type { Client } from "openapi-fetch";

import type { paths } from "../generated/schema.ts";
import { applyRun, loadRun, previewRun, revertRun } from "./reclassify.ts";

interface Seen {
  readonly path: string;
  readonly header: unknown;
  readonly body: unknown;
}

function itemPage(path: string, call: number, catalog: unknown, first: unknown, last: unknown, run: unknown): unknown {
  if (path.includes("items")) {
    return call === 0 ? first : last;
  }
  if (path.includes("scopes") || path.includes("accounts")) {
    return catalog;
  }
  return run;
}

function client(status: number, data: unknown, seen: Seen[]): Client<paths> {
  const response = new Response(null, { status });
  const call = (path: string, init?: { params?: { header?: unknown }; body?: unknown }) => {
    seen.push({ path, header: init?.params?.header, body: init?.body });
    return Promise.resolve({ data, response });
  };
  return { GET: call, POST: call } as unknown as Client<paths>;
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
  assert.deepEqual(refused, { code: "rule_invalid" });
  const applied = await applyRun(client(202, { status: "applying", written: 1, job_id: "j1" }, seen), "r1", "abc", {
    accept_label_changes: false,
    accepted_scope_change_ids: ["11111111-1111-1111-1111-111111111111"],
    attestation: null,
  });
  assert.deepEqual(applied, { status: "applying", written: 1, jobId: "j1" });
  assert.equal(seen.at(-1)?.header !== undefined, true);
  const stale = await applyRun(client(409, { code: "preview_stale" }, []), "r1", "abc", { accept_label_changes: false });
  assert.deepEqual(stale, { code: "preview_stale" });
  const blank = await applyRun(client(200, {}, []), "r1", "abc", { accept_label_changes: true });
  assert.deepEqual(blank, { code: "invalid_body" });
});

void test("a run page reads the lines and undo reads both counts", async () => {
  const seen: Seen[] = [];
  const catalog = { items: [{ id: "a1", code: "conjunta", name: "Caixa teste" }] };
  const first = { items: [{ txn_id: "t1", before: { parts: [] }, after: { parts: [] }, scope_change: false, applied: false }], next_cursor: "t1" };
  const last = { items: [], next_cursor: null };
  let call = 0;
  const api = client(200, run, seen);
  api.GET = ((path: string, init?: { params?: { header?: unknown } }) => {
    const data = itemPage(path, call, catalog, first, last, run);
    if (path.includes("items")) {
      call += 1;
    }
    seen.push({ path, header: init?.params?.header, body: null });
    return Promise.resolve({ data, response: new Response(null, { status: 200 }) });
  }) as typeof api.GET;
  const page = await loadRun(api, "r1");
  assert.ok(!("code" in page));
  assert.equal(page.rows.length >= 1, true);
  assert.equal(page.accounts[0]?.name, "Caixa teste");
  const missing = await loadRun(client(404, { code: "not_found" }, []), "r1");
  assert.deepEqual(missing, { code: "not_found" });
  const undone = await revertRun(client(200, { reverted: 1, skipped_modified: 2 }, []), "r1");
  assert.deepEqual(undone, { reverted: 1, skipped: 2 });
  const broken = await revertRun(client(200, {}, []), "r1");
  assert.deepEqual(broken, { code: "invalid_body" });
  const denied = await revertRun(client(409, { code: "preview_stale" }, []), "r1");
  assert.deepEqual(denied, { code: "preview_stale" });
  const unread = await loadRun(client(200, { id: "r1" }, []), "r1");
  assert.deepEqual(unread, { code: "invalid_body" });
  const empty = await applyRun(client(200, [], []), "r1", "abc", { accept_label_changes: false });
  assert.deepEqual(empty, { code: "invalid_body" });
  const quiet = await applyRun(client(202, { status: "applying", written: 0 }, []), "r1", "abc", { accept_label_changes: false });
  assert.deepEqual(quiet, { status: "applying", written: 0, jobId: "" });
  const refusedPreview = await previewRun(client(201, {}, []), { from: "2099-01-01", to: "2099-03-31", accountId: "", includeManual: false });
  assert.deepEqual(refusedPreview, { code: "invalid_body" });
});

void test("a refused catalog or item page is returned as a problem", async () => {
  const scopes = client(200, run, []);
  scopes.GET = ((path: string) => {
    const runPath = path.includes("reclassify-runs") && !path.includes("items");
    return Promise.resolve({ data: runPath ? run : { code: "not_found" }, response: new Response(null, { status: runPath ? 200 : 404 }) });
  }) as typeof scopes.GET;
  assert.deepEqual(await loadRun(scopes, "r1"), { code: "not_found" });
  const items = client(200, run, []);
  items.GET = ((path: string) => {
    const bad = path.includes("items");
    return Promise.resolve({ data: bad ? { code: "invalid_cursor" } : run, response: new Response(null, { status: bad ? 400 : 200 }) });
  }) as typeof items.GET;
  assert.deepEqual(await loadRun(items, "r1"), { code: "invalid_cursor" });
  const accounts = client(200, run, []);
  accounts.GET = ((path: string) => Promise.resolve({
    data: path.includes("accounts") ? { items: [{ id: "" }, { id: "a1" }] } : run,
    response: new Response(null, { status: 200 }),
  })) as typeof accounts.GET;
  const named = await loadRun(accounts, "r1");
  assert.ok(!("code" in named));
  assert.equal(named.accounts[0]?.name, "a1");
  const blank = client(200, run, []);
  blank.GET = ((path: string) => Promise.resolve({
    data: path.includes("accounts") ? null : run,
    response: new Response(null, { status: 200 }),
  })) as typeof blank.GET;
  const emptyAccounts = await loadRun(blank, "r1");
  assert.ok(!("code" in emptyAccounts));
  assert.equal(emptyAccounts.accounts.length, 0);
});
