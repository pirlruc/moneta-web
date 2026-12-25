import assert from "node:assert/strict";
import { test } from "node:test";

import type { ReviewCard } from "../domain/review.ts";
import { changedCard, confirmCard, confirmMany, loadReview, reviewActions, saveCard, skipCards } from "./review.ts";
import { answer, apiReturning, fakeApi, record, type Seen } from "../test/api.ts";

const hash = "a".repeat(64);

const line = {
  id: "line",
  proposal_hash: hash,
  parsed: { description: "COMPRA LOJA CASA", value_date: "2024-01-02", amount_minor: -1000, currency: "EUR" },
  proposal: {
    allocations: [{ scope_code: "conjunta", category_code: "varias", amount_minor: -1000, source: "rule", tags: [] }],
  },
};

function card(): ReviewCard {
  return {
    id: "line",
    groupId: null,
    description: "COMPRA LOJA CASA",
    valueDate: "2024-01-02",
    amountMinor: -1000,
    currency: "EUR",
    hash,
    band: "high",
    defaultScope: false,
    duplicateOf: null,
    parts: [{
      scopeCode: "conjunta",
      categoryCode: "varias",
      subcategoryCode: null,
      beneficiaryId: null,
      tags: [],
      amountMinor: -1000,
      note: null,
      source: "rule",
    }],
  };
}

function client(status: number, data: unknown) {
  return apiReturning(status, data);
}

void test("a review page follows the first problem", async () => {
  const loaded = await loadReview(client(200, { items: [line], batches: [{ batch_id: "b1", count: 1 }], next_cursor: null }), "");
  assert.equal("cards" in loaded ? loaded.cards[0]?.description : "", "COMPRA LOJA CASA");
  assert.equal("pending" in loaded ? loaded.pending : -1, 1);
  const filtered = await loadReview(client(200, { items: [], batches: [{ batch_id: "b1", count: 4 }] }), "b1");
  assert.equal("pending" in filtered ? filtered.pending : -1, 4);
  const refused = await loadReview(client(401, { code: "unauthenticated" }), "");
  assert.equal("code" in refused ? refused.code : "", "unauthenticated");
});

void test("confirm, skip, and save follow the response", async () => {
  const confirmed = await confirmCard(client(200, { status: "confirmed", txn_ids: ["t1"] }), card());
  assert.deepEqual(confirmed, { ok: true });
  const moved = await confirmCard(client(409, { code: "proposal_changed", proposal: { hash: "b".repeat(64), allocations: [] } }), card());
  assert.ok(!("ok" in moved));
  assert.equal(moved.code, "proposal_changed");
  assert.equal(changedCard(card(), moved)?.hash, "b".repeat(64));
  const bare = await confirmCard(client(409, { code: "conflict" }), card());
  assert.ok(!("ok" in bare));
  assert.equal(changedCard(card(), bare), null);
  const skipped = await skipCards(client(200, { status: "skipped", count: 2 }), ["line", "fee"], "duplicate");
  assert.equal("ok" in skipped ? skipped.ok : false, true);
  const blocked = await skipCards(client(409, { code: "group_incomplete" }), ["line"], "not_ours");
  assert.equal("code" in blocked ? blocked.code : "", "group_incomplete");
  const saved = await saveCard(client(200, { ...line, proposal_hash: "c".repeat(64) }), card());
  assert.equal("hash" in saved ? saved.hash : "", "c".repeat(64));
  const blank = await saveCard(client(200, {}), card());
  assert.equal("code" in blank ? blank.code : "", "invalid_body");
  const refused = await saveCard(client(422, { code: "invalid_body" }), card());
  assert.equal("code" in refused ? refused.code : "", "invalid_body");
  const wired = reviewActions(client(200, { items: [], batches: [] }));
  const page = await wired.load("");
  assert.equal("cards" in page ? page.cards.length : -1, 0);
});

void test("a bulk confirm sends the summary the dialog showed", async () => {
  const summary = {
    byScope: [{ scopeId: "s1", count: 1, totalMinor: -1000 }],
    totalCount: 1,
    totalMinor: -1000,
  };
  const seen: Seen[] = [];
  const posted = await confirmMany(record(client(409, { code: "attestation_mismatch" }), seen), [card()], summary);
  assert.equal("code" in posted ? posted.code : "", "attestation_mismatch");
  const body = seen[0]?.body as { items?: { row_id: string }[]; attestation?: { total_count: number } };
  assert.equal(body.items?.[0]?.row_id, "line");
  assert.equal(body.attestation?.total_count, 1);
  const registered = await confirmMany(client(200, { status: "confirmed", txn_ids: [] }), [card()], summary);
  assert.deepEqual(registered, { ok: true });
});

void test("a grouped confirm names every other member with its own hash", async () => {
  const sent: Request[] = [];
  const api = fakeApi((request) => {
    sent.push(request);
    return answer(200, { status: "confirmed", txn_ids: ["t1"] });
  });
  const fee = { ...card(), id: "fee", groupId: "g1", hash: "d".repeat(64) };
  await confirmCard(api, { ...card(), groupId: "g1" }, [fee]);
  await confirmCard(api, card(), []);
  const bodies = await Promise.all(sent.map(async (request) => await request.json() as Record<string, unknown>));
  assert.deepEqual(bodies[0]?.members, [{ row_id: "fee", proposal_hash: "d".repeat(64) }]);
  assert.equal("members" in (bodies[1] ?? {}), false);
});

void test("a member that is no longer pending is not in the queue", async () => {
  const items = [{ ...line, status: "pending", group_id: "g1" }, { ...line, id: "old", status: "confirmed", group_id: "g1" }];
  const loaded = await loadReview(client(200, { items, batches: [] }), "");
  assert.deepEqual("cards" in loaded ? loaded.cards.map((item) => item.id) : [], ["line"]);
});
