import assert from "node:assert/strict";
import { test } from "node:test";

import * as fc from "fast-check";

import {
  equalShares,
  parsePercent,
  percentShares,
  reduceSplit,
  remainder,
  sameScopes,
  scopeSummary,
  signedLike,
  type SplitState,
} from "./split.ts";

const row = {
  key: "part-1",
  amountMinor: -1000,
  scopeId: "s1",
  categoryId: "c1",
  subcategoryId: null,
  tagNames: [],
  tagsKnown: true,
  note: "",
  source: "rule",
  percent: 0,
};

function state(): SplitState {
  return { total: -1000, rows: [row], nextKey: 1, mode: "amount" };
}

void test("equal shares sum to the total and keep its sign", async () => {
  assert.deepEqual(equalShares(-1000, 0), []);
  assert.deepEqual(equalShares(-1003, 3), [-335, -334, -334]);
  assert.deepEqual(equalShares(1003, 3), [335, 334, 334]);
  assert.deepEqual(percentShares(100, [50, 50]), [50, 50]);
  assert.deepEqual(percentShares(-101, [50, 50]), [-51, -50]);
  assert.equal(percentShares(100, [40]), null);
  assert.equal(percentShares(100, []), null);
  assert.equal(parsePercent("50"), 50);
  assert.equal(parsePercent("101"), null);
  assert.equal(parsePercent("no"), null);
  assert.equal(signedLike(-10, 0), true);
  assert.equal(signedLike(0, 1), false);
  assert.equal(signedLike(-10, -1), true);
  assert.equal(signedLike(-10, 1), false);
  await fc.assert(fc.property(
    fc.integer({ min: -20000, max: 20000 }),
    fc.integer({ min: 1, max: 8 }),
    (total, count) => {
      const shares = equalShares(total, count);
      return remainder(total, shares) === 0 && shares.every((part) => signedLike(total, part));
    },
  ));
});

void test("the reducer splits, edits, and refuses an empty percent", () => {
  const added = reduceSplit(state(), { type: "add" });
  assert.equal(added.rows.length, 2);
  assert.equal(added.rows[1]?.amountMinor, 0);
  const split = reduceSplit(added, { type: "equal" });
  assert.equal(remainder(split.total, split.rows.map((item) => item.amountMinor)), 0);
  const noted = reduceSplit(split, { type: "note", key: "part-1", note: "Nota teste" });
  assert.equal(noted.rows[0]?.note, "Nota teste");
  const kept = reduceSplit(state(), { type: "remove", key: "part-1" });
  assert.equal(kept.rows.length, 1);
  const removed = reduceSplit(added, { type: "remove", key: "p1" });
  assert.equal(removed.rows.length, 1);
  const idle = reduceSplit(state(), { type: "applyPercent" });
  assert.equal(idle.rows[0]?.amountMinor, -1000);
  const percents = reduceSplit(added, { type: "percentMode" });
  assert.equal(percents.mode, "percent");
  const applied = reduceSplit(percents, { type: "applyPercent" });
  assert.equal(remainder(applied.total, applied.rows.map((item) => item.amountMinor)), 0);
  const moved = reduceSplit(state(), { type: "scope", key: "part-1", scopeId: "s2" });
  assert.equal(sameScopes(state().rows, moved.rows), false);
  assert.equal(sameScopes(state().rows, state().rows), true);
  const summary = scopeSummary(moved.rows, moved.total);
  assert.equal(summary.byScope[0]?.scopeId, "s2");
  assert.equal(summary.totalCount, 1);
  const edited = reduceSplit(moved, { type: "category", key: "part-1", categoryId: "c2" });
  assert.equal(edited.rows[0]?.categoryId, "c2");
  const rated = reduceSplit(percents, { type: "percent", key: "part-1", percent: 40 });
  assert.equal(rated.rows[0]?.percent, 40);
  const amount = reduceSplit(state(), { type: "amount", key: "part-1", amountMinor: -500 });
  assert.equal(amount.rows[0]?.amountMinor, -500);
});
