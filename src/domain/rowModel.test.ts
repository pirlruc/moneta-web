import assert from "node:assert/strict";
import { test } from "node:test";

import { groupRows, selectRange } from "./rowModel.ts";

const IDS = ["a", "b", "c", "d"];

void test("rows group by what follows each other", () => {
  assert.deepEqual(groupRows([1, 1, 2, 1], String), [
    { label: "1", rows: [1, 1] },
    { label: "2", rows: [2] },
    { label: "1", rows: [1] },
  ]);
  assert.deepEqual(groupRows([], String), []);
});

void test("a range selects and clears in both directions", () => {
  assert.deepEqual([...selectRange(IDS, new Set(["d"]), "c", "a", true)].sort(), IDS);
  assert.deepEqual([...selectRange(IDS, new Set(IDS), "b", "c", false)], ["a", "d"]);
  assert.deepEqual([...selectRange(IDS, new Set(), null, "b", true)], ["b"]);
  assert.deepEqual([...selectRange(IDS, new Set(), "gone", "b", true)], ["b"]);
});
