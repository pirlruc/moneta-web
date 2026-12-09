import assert from "node:assert/strict";
import { test } from "node:test";

import { currentPath, go, subscribePath } from "./location.ts";

void test("navigation updates the path without a reload", () => {
  assert.equal(currentPath(), "/login");
  let seen = 0;
  const stop = subscribePath(() => {
    seen += 1;
  });
  go("/dashboard");
  assert.equal(currentPath(), "/dashboard");
  assert.equal(seen, 1);
  stop();
  go("/login");
  assert.equal(seen, 1);
  assert.equal(currentPath(), "/login");
  go("/transactions?q=cafe");
  assert.equal(currentPath(), "/transactions?q=cafe");
  go("/login?next=/transactions");
  assert.equal(currentPath(), "/login");
});
