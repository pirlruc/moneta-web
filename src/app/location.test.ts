import assert from "node:assert/strict";
import { test } from "node:test";

import { arrive, currentPath, go, replace, subscribePath } from "./location.ts";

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

void test("typed text stays in the history state through a reload and Back", () => {
  go("/transactions?q=Pessoa%20Exemplo");
  assert.equal(window.location.search, "");
  assert.deepEqual(window.history.state, { q: "Pessoa Exemplo" });
  assert.equal(currentPath(), "/transactions?q=Pessoa+Exemplo");
});

void test("an old address is rewritten in place, so Back skips it", () => {
  window.history.replaceState(null, "", "/taxonomy/tags");
  const entries = window.history.length;
  assert.equal(currentPath(), "/categories/tags");
  assert.equal(window.location.pathname, "/categories/tags");
  window.history.replaceState(null, "", "/transactions?q=cafe");
  assert.equal(currentPath(), "/transactions?q=cafe");
  assert.equal(window.location.search, "");
  assert.equal(window.history.length, entries);
});

void test("replace shows a path in place of the current entry", () => {
  go("/members");
  const entries = window.history.length;
  let seen = 0;
  const stop = subscribePath(() => {
    seen += 1;
  });
  replace("/members/a1");
  stop();
  assert.equal(currentPath(), "/members/a1");
  assert.equal(window.history.length, entries);
  assert.equal(seen, 1);
});
