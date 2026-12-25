import assert from "node:assert/strict";
import { test } from "node:test";

import { redirect } from "./redirects.ts";

void test("an old address moves and keeps its query", () => {
  const moved: readonly (readonly [string, string])[] = [
    ["/taxonomy", "/categories"],
    ["/taxonomy/tags", "/categories/tags"],
    ["/taxonomy/legacy?x=1", "/categories/legacy?x=1"],
    ["/reports", "/reports/annual"],
    ["/reports/cards", "/statements"],
    ["/settings", "/settings/profile"],
    ["/settings/export?from=2099-01-01", "/settings/inputs?from=2099-01-01"],
  ];
  for (const [from, to] of moved) {
    assert.equal(redirect(from), to);
  }
});

void test("a current or unknown address is left alone", () => {
  for (const path of ["/dashboard", "/rules/merchants", "/import/history", "/reports/trends?dimension=tag", "/taxonomyx", "/nowhere"]) {
    assert.equal(redirect(path), path);
  }
});
