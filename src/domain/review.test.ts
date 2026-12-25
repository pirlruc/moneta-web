import assert from "node:assert/strict";
import { test } from "node:test";

import fc from "fast-check";

import {
  applyProposal,
  batchPending,
  canConfirm,
  chosenCards,
  codeLabel,
  dropIds,
  groupIds,
  heads,
  selectHigh,
  selectionReady,
  toggleIds,
  isReviewPath,
  proposalOf,
  readReviewPage,
  reduceReview,
  reviewBatch,
  reviewCommand,
  sameDraft,
  type ReviewCard,
  type ReviewState,
} from "./review.ts";

const hash = "a".repeat(64);

function card(id: string, groupId: string | null, scope = "conjunta"): ReviewCard {
  return {
    id,
    groupId,
    description: id === "fee" ? "TAXA TESTE" : "COMPRA LOJA CASA",
    valueDate: "2024-01-02",
    amountMinor: -1000,
    currency: "EUR",
    hash,
    band: "high",
    defaultScope: false,
    duplicateOf: null,
    parts: [{
      scopeCode: scope,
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

function state(cards: readonly ReviewCard[]): ReviewState {
  return { cards, index: 0 };
}

void test("the queue keeps every id and never splits a group", () => {
  const grouped = state([card("line", "g1"), card("fee", "g1"), card("other", null)]);
  assert.deepEqual(heads(grouped.cards).map((item) => item.id), ["line", "other"]);
  assert.deepEqual(groupIds(grouped.cards, "fee"), ["line", "fee"]);
  assert.deepEqual(groupIds(grouped.cards, "missing"), []);
  const picked = toggleIds(grouped.cards, new Set(), "fee");
  assert.deepEqual([...picked], ["line", "fee"]);
  assert.equal(toggleIds(grouped.cards, picked, "line").size, 0);
  const high = selectHigh([card("line", "g1"), { ...card("fee", "g1"), band: "medium" }, card("other", null, "pessoal")]);
  assert.deepEqual([...high], ["line", "fee", "other"]);
  assert.equal(selectionReady(grouped.cards, picked), true);
  assert.equal(selectionReady(grouped.cards, new Set(["line"])), false);
  assert.equal(selectionReady(grouped.cards, new Set()), false);
  assert.equal(toggleIds(grouped.cards, new Set(), "missing").size, 0);
  const many = Array.from({ length: 201 }, (_, index) => card(String(index), null));
  assert.equal(selectionReady(many, new Set(many.map((item) => item.id))), false);
  assert.deepEqual(chosenCards(grouped.cards, picked).map((item) => item.id), ["line", "fee"]);
  assert.deepEqual(dropIds(grouped, picked).cards.map((item) => item.id), ["other"]);
  const feeEdited = reduceReview(grouped, { type: "scope", index: 0, scopeCode: "pessoal", id: "fee" });
  assert.equal(feeEdited.cards.find((item) => item.id === "fee")?.parts[0]?.scopeCode, "pessoal");
  const dropped = reduceReview(grouped, { type: "drop" });
  assert.deepEqual(dropped.cards.map((item) => item.id), ["other"]);
  assert.equal(dropped.index, 0);
  const moved = reduceReview(grouped, { type: "next" });
  assert.equal(moved.index, 1);
  assert.equal(reduceReview(moved, { type: "next" }).index, 1);
  assert.equal(reduceReview(state([]), { type: "prev" }).index, 0);
  const replaced = reduceReview(grouped, { type: "replace", card: card("line", "g1", "pessoal") });
  assert.equal(heads(replaced.cards)[0]?.parts[0]?.scopeCode, "pessoal");
  const edited = reduceReview(replaced, { type: "category", index: 0, categoryCode: "casa" });
  assert.equal(heads(edited.cards)[0]?.parts[0]?.categoryCode, "casa");
  fc.assert(fc.property(
    fc.array(fc.integer({ min: 0, max: 2 }), { maxLength: 16 }),
    (steps) => {
      let current = grouped;
      for (const step of steps) {
        const type = step === 0 ? "next" : step === 1 ? "prev" : "drop";
        current = reduceReview(current, { type });
        const total = heads(current.cards).length;
        const bounded = current.index >= 0 && (total === 0 ? current.index === 0 : current.index < total);
        const ids = current.cards.map((item) => item.id);
        if (!bounded || new Set(ids).size !== ids.length) {
          return false;
        }
      }
      return true;
    },
  ));
});

void test("confirm waits for a hash, a scope, and a matching sum", () => {
  const ready = card("line", null);
  assert.equal(canConfirm(ready), true);
  assert.equal(canConfirm({ ...ready, hash: "short" }), false);
  assert.equal(canConfirm({ ...ready, parts: [] }), false);
  const open = ready.parts[0];
  assert.ok(open !== undefined);
  assert.equal(canConfirm({ ...ready, parts: [{ ...open, scopeCode: "" }] }), false);
  assert.equal(canConfirm({ ...ready, parts: [{ ...open, amountMinor: -400 }] }), false);
  assert.equal(sameDraft(ready, ready), true);
  assert.equal(sameDraft(ready, { ...ready, hash: "b".repeat(64) }), false);
  assert.equal(reviewCommand("ArrowRight", "SECTION"), "next");
  assert.equal(reviewCommand("ArrowLeft", "SELECT"), null);
  assert.equal(reviewCommand("Enter", "SELECT"), null);
  assert.equal(reviewCommand("d", "INPUT"), null);
  assert.equal(reviewCommand("Enter", "BUTTON"), null);
  assert.equal(reviewCommand("Enter", "A"), null);
  assert.equal(reviewCommand("Enter", "SECTION"), "confirm");
  assert.equal(reviewCommand("d", "BUTTON"), "duplicate");
  assert.equal(reviewCommand("X", "SECTION"), "not_ours");
  assert.equal(reviewCommand("a", "SECTION"), null);
  assert.equal(reviewBatch("/review?batch=b1"), "b1");
  assert.equal(reviewBatch("/review"), "");
  assert.equal(isReviewPath("/review?batch=b1"), true);
  assert.equal(isReviewPath("/transactions"), false);
});

void test("a page keeps rows with an id and a changed proposal replaces the parts", () => {
  const page = readReviewPage({
    items: [{
      id: "line",
      group_id: "",
      confidence_band: "high",
      proposal_hash: hash,
      parsed: { description: "COMPRA LOJA CASA", value_date: "2024-01-02", amount_minor: -1000, currency: "EUR" },
      proposal: {
        default_scope: true,
        possible_duplicate_of: "row-9",
        allocations: [{ scope_code: "conjunta", category_code: "varias", amount_minor: -1000, source: "rule", tags: ["viagemteste", 4] }],
      },
    }, {
      id: "other",
      confidence_band: "nope",
      proposal_hash: hash,
      parsed: { description: "TAXA TESTE", value_date: "2024-01-02", amount_minor: -1000, currency: "EUR" },
      proposal: { allocations: [{ scope_code: "conjunta", category_code: "varias", amount_minor: -1000, source: "rule", tags: [] }] },
    }, { name: "skip" }],
  });
  const loaded = page[0];
  assert.ok(loaded !== undefined);
  assert.equal(loaded.description, "COMPRA LOJA CASA");
  assert.equal(loaded.band, "high");
  assert.equal(page[1]?.band, "");
  assert.equal(loaded.defaultScope, true);
  assert.equal(loaded.duplicateOf, "row-9");
  assert.equal(loaded.parts[0]?.tags[0], "viagemteste");
  assert.equal(readReviewPage(null).length, 0);
  const next = applyProposal(loaded, {
    hash: "b".repeat(64),
    band: "low",
    default_scope: false,
    possible_duplicate_of: "",
    allocations: [{ scope_code: "pessoal", category_code: "varias", amount_minor: -1000, source: "manual" }],
  });
  assert.ok(next !== null);
  assert.equal(next.band, "low");
  assert.equal(applyProposal(next, { hash: "d".repeat(64), allocations: [] })?.band, "low");
  assert.equal(reduceReview(state([card("line", "g1"), card("fee", "g1"), card("other", null)]), { type: "category", index: 0, categoryCode: "casa", id: "missing" }).cards.length, 3);
  assert.equal(next.parts[0]?.scopeCode, "pessoal");
  assert.equal(next.duplicateOf, null);
  assert.equal(applyProposal(loaded, { hash: "short" }), null);
  assert.equal(batchPending({ batches: [{ batch_id: "b1", count: 2 }, { batch_id: "b2", count: 1 }] }, "b1"), 2);
  assert.equal(batchPending({ batches: [{ batch_id: "b1", count: 2 }] }, ""), 2);
  assert.equal(batchPending(null, ""), 0);
  assert.equal(codeLabel([{ id: "s1", code: "conjunta", label: { pt: "Conjunta", en: "Joint" } }], "conjunta", "en"), "Joint");
  assert.equal(codeLabel([], "conjunta", "pt-PT"), "conjunta");
});

void test("a missing proposal and a fractional amount stay out of the page", () => {
  assert.equal(proposalOf(null), null);
  assert.equal(proposalOf({}), null);
  assert.equal(batchPending({ batches: [null, { count: 1.5 }] }, ""), 0);
  const page = readReviewPage({
    items: [{
      id: "line",
      proposal_hash: hash,
      parsed: { description: "TAXA TESTE", value_date: "2024-01-02", amount_minor: 1.5, currency: "EUR" },
      proposal: { allocations: ["no", null] },
    }],
  });
  assert.equal(page.length, 1);
  const row = page[0];
  assert.ok(row !== undefined);
  assert.equal(row.parts.length, 0);
  assert.equal(row.amountMinor, 0);
});

void test("a hole in the parts does not match the draft", () => {
  const left = card("line", null);
  const right = { ...left, parts: [undefined] as unknown as ReviewCard["parts"] };
  assert.equal(sameDraft(left, right), false);
});
