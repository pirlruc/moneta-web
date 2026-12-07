import assert from "node:assert/strict";
import { test } from "node:test";

import { fetchAllPages, PageCapError } from "./pagination.ts";

void test("a null cursor ends the walk", async () => {
  const seen: Array<string | null> = [];
  const items = await fetchAllPages((cursor) => {
    seen.push(cursor);
    if (cursor === null) {
      return Promise.resolve({ items: [1], next_cursor: "a" });
    }
    return Promise.resolve({ items: [2], next_cursor: null });
  });
  assert.deepEqual(items, [1, 2]);
  assert.deepEqual(seen, [null, "a"]);
});

void test("a repeated cursor ends the walk", async () => {
  let calls = 0;
  const items = await fetchAllPages((cursor) => {
    calls += 1;
    if (cursor === null) {
      return Promise.resolve({ items: ["one"], next_cursor: "same" });
    }
    return Promise.resolve({ items: ["two"], next_cursor: "same" });
  });
  assert.deepEqual(items, ["one", "two"]);
  assert.equal(calls, 2);
});

void test("the walk stops at the page cap", async () => {
  let calls = 0;
  await assert.rejects(
    fetchAllPages(() => {
      calls += 1;
      return Promise.resolve({ items: [calls], next_cursor: String(calls) });
    }, 3),
    PageCapError,
  );
  assert.equal(calls, 3);
});
