import assert from "node:assert/strict";
import { test } from "node:test";

import * as fc from "fast-check";

import {
  attestChosen,
  labelRows,
  readCursor,
  readRows,
  readRun,
  readScopes,
  runHref,
  runId,
  scopeRows,
  windowOf,
  windowReady,
  type DiffRow,
} from "./reclassify.ts";

const scope: DiffRow = {
  txnId: "11111111-1111-1111-1111-111111111111",
  before: [{ scope: "conjunta", category: "varias", amount: -100 }],
  after: [{ scope: "isolada", category: "varias", amount: -100 }],
  scopeChange: true,
  applied: false,
};

const label: DiffRow = {
  txnId: "22222222-2222-2222-2222-222222222222",
  before: [{ scope: "conjunta", category: "casa", amount: -50 }],
  after: [{ scope: "conjunta", category: "varias", amount: -50 }],
  scopeChange: false,
  applied: false,
};

void test("a preview address keeps the window", () => {
  assert.equal(runId("/rules/runs/r1"), "r1");
  assert.equal(runId("/rules"), null);
  assert.equal(runId("/rules/runs/r1/items"), null);
  const href = runHref("r1", { from: "2099-01-01", to: "2099-03-31", accountId: "a1", includeManual: true });
  assert.equal(windowOf(href).includeManual, true);
  assert.equal(windowOf(href).accountId, "a1");
  assert.equal(windowReady({ from: "2099-04-01", to: "2099-01-01", accountId: "", includeManual: false }), false);
  assert.equal(windowReady({ from: "", to: "2099-01-01", accountId: "", includeManual: false }), false);
});

void test("rows split and the scope summary uses the after parts", () => {
  assert.deepEqual(scopeRows([scope, label]).map((row) => row.txnId), [scope.txnId]);
  assert.deepEqual(labelRows([scope, label]).map((row) => row.txnId), [label.txnId]);
  const ready = attestChosen([scope, label], [{ id: "s1", code: "conjunta" }, { id: "s2", code: "isolada" }], true, [scope.txnId]);
  assert.equal(ready.kind, "ready");
  assert.equal(ready.body.total_count, 2);
  assert.equal(ready.body.total_minor, -150);
  assert.equal(attestChosen([label], [], false, []).kind, "none");
  assert.equal(attestChosen([scope], [], false, [scope.txnId]).kind, "missing");
  const run = readRun({
    id: "r1",
    status: "previewed",
    result_hash: "abc",
    counts: { would_change: 2, scope_changes: 1, unchanged: 3, skipped_manual: 0, skipped_linked: 1 },
  });
  assert.equal(run?.wouldChange, 2);
  assert.equal(readRun({ id: "r1" }), null);
  assert.equal(readRows({ items: [{ txn_id: scope.txnId, before: { parts: scope.before.map(stored) }, after: { parts: [{ amount_minor: "x" }] }, scope_change: true }] })[0]?.after.length, 0);
  assert.equal(readCursor({ next_cursor: "c1" }), "c1");
  assert.equal(readCursor({}), null);
  assert.equal(readScopes({ items: [{ id: "s1", code: "conjunta" }, { id: "s2", code: "" }] }).length, 1);
});

void test("a broken preview document is ignored", () => {
  const head = { id: "r1", status: "previewed", result_hash: "abc" };
  assert.equal(readRun(null), null);
  assert.equal(readRun(head), null);
  assert.equal(readRun({ ...head, counts: { would_change: 1, scope_changes: "x", unchanged: 0, skipped_manual: 0, skipped_linked: 0 } }), null);
  assert.equal(readRun({ ...head, counts: { would_change: 1, scope_changes: 0, unchanged: 1.5, skipped_manual: 0, skipped_linked: 0 } }), null);
  assert.equal(readRows(null).length, 0);
  assert.equal(readRows({}).length, 0);
  assert.equal(readRows({ items: [null, { txn_id: "t1" }] }).length, 1);
  assert.equal(readScopes(null).length, 0);
  assert.equal(readScopes({ items: [null] }).length, 0);
});

void test("every row is either a scope change or a category change", async () => {
  await fc.assert(fc.property(fc.array(fc.boolean(), { maxLength: 12 }), (flags) => {
    const rows = flags.map((moved, index) => ({ ...label, txnId: `t${String(index)}`, scopeChange: moved }));
    assert.equal(scopeRows(rows).length + labelRows(rows).length, rows.length);
    assert.ok(scopeRows(rows).every((row) => row.scopeChange));
    assert.ok(labelRows(rows).every((row) => !row.scopeChange));
  }));
});

function stored(part: { readonly scope: string; readonly category: string; readonly amount: number }) {
  return { scope_code: part.scope, category_code: part.category, amount_minor: part.amount };
}
