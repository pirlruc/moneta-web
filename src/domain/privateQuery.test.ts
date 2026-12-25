import assert from "node:assert/strict";
import { test } from "node:test";

import { joinPath, splitPath } from "./privateQuery.ts";

void test("typed text leaves the address and comes back from the state", () => {
  const search = splitPath("/transactions?q=Pessoa+Exemplo&category=c1");
  assert.deepEqual(search, { url: "/transactions?category=c1", state: { q: "Pessoa Exemplo" } });
  assert.equal(joinPath(search.url, search.state), "/transactions?category=c1&q=Pessoa+Exemplo");
  assert.deepEqual(splitPath("/rules?q=cafe"), { url: "/rules", state: { q: "cafe" } });
  assert.deepEqual(splitPath("/transactions?merchant=LOJA"), { url: "/transactions", state: { merchant: "LOJA" } });
});

void test("the trend series key is a typed name, so it is private there only", () => {
  assert.deepEqual(splitPath("/reports/trends?dimension=merchant&key=LOJA%20CASA"), {
    url: "/reports/trends?dimension=merchant",
    state: { key: "LOJA CASA" },
  });
  assert.deepEqual(splitPath("/cashback?key=x"), { url: "/cashback?key=x", state: null });
});

void test("a path with nothing private, or a state that is not ours, is unchanged", () => {
  assert.deepEqual(splitPath("/dashboard"), { url: "/dashboard", state: null });
  assert.deepEqual(splitPath("/review?batch=b1"), { url: "/review?batch=b1", state: null });
  assert.equal(joinPath("/dashboard", null), "/dashboard");
  assert.equal(joinPath("/dashboard", "text"), "/dashboard");
  assert.equal(joinPath("/dashboard", { q: 3 }), "/dashboard");
});
