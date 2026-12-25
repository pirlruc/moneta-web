import assert from "node:assert/strict";
import { test } from "node:test";

import { readExplain } from "./explain.ts";
import { draftFromProposal } from "./ruleDraft.ts";
import { applyTheme } from "./theme.ts";

void test("an explanation with broken parts keeps the parts that can be read", () => {
  const trace = readExplain({
    step: "rule",
    linker: 4,
    rule: { id: "r1", version: 1.5, trace: "none", tag_rules: 3 },
    inactive_higher: "none",
    history: { count: "two" },
    model: { scopes: [["conjunta", "0.500"], ["pessoal", 0.5], "no", [3, "0.1"]], labels: "none" },
    current: null,
  });
  assert.ok(trace !== null);
  assert.equal(trace.linker, "");
  assert.equal(trace.version, null);
  assert.deepEqual([trace.matched, trace.failed, trace.inactive, trace.labels], [0, [], [], []]);
  assert.deepEqual(trace.scopes, [{ code: "conjunta", percent: 50 }]);
});

void test("a proposed rule without a known action does not open", () => {
  const match = { all: [{ field: "description", op: "contains", value: "LOJA TESTE" }] };
  assert.ok(draftFromProposal({ match, action: { type: "tag", tags: ["viagemteste"] } }) !== null);
  for (const action of [null, { type: "split" }, { type: "classify" }, { type: "other" }]) {
    assert.equal(draftFromProposal({ match, action }), null);
  }
});

void test("a chosen theme is on the document", () => {
  applyTheme("dark");
  assert.equal(document.documentElement.dataset.theme, "dark");
  delete document.documentElement.dataset.theme;
});
