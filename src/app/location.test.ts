import assert from "node:assert/strict";
import { test } from "node:test";

import { arrive, currentPath, go, subscribePath } from "./location.ts";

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

void test("Back and Forward report, and sign-in leaves no login entry", () => {
  let seen = 0;
  const stop = subscribePath(() => {
    seen += 1;
  });
  window.dispatchEvent(new window.PopStateEvent("popstate"));
  assert.equal(seen, 1);
  stop();
  window.dispatchEvent(new window.PopStateEvent("popstate"));
  assert.equal(seen, 1);
  window.history.replaceState(null, "", "/login");
  const entries = window.history.length;
  assert.equal(arrive(), "/dashboard");
  assert.equal(window.history.length, entries);
  window.history.replaceState(null, "", "/transactions?q=a");
  assert.equal(arrive(), "/transactions?q=a");
});
