import assert from "node:assert/strict";
import { test } from "node:test";

import { summaryDocument } from "./summary.ts";

void test("partial lcov rounds lines and branches to two decimals", () => {
  const lcov = "DA:1,1\nDA:2,0\nDA:9\nBRDA:3,0,0,1\nBRDA:3,0,1,-\nBRDA:3,0,2,0\n";
  const summary = summaryDocument(lcov);
  assert.equal(summary.total.lines.pct, 33.33);
  assert.equal(summary.total.statements.pct, 33.33);
  assert.equal(summary.total.branches.pct, 33.33);
});

void test("an empty report is fully covered", () => {
  const summary = summaryDocument("");
  assert.equal(summary.total.lines.pct, 100);
  assert.equal(summary.total.branches.pct, 100);
});
