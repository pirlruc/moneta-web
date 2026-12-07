import assert from "node:assert/strict";
import { test } from "node:test";

import { apiError } from "./errors.ts";

void test("a problem body keeps its code", async () => {
  const error = await apiError(Response.json({ code: "locked" }, { status: 429 }));
  assert.deepEqual(error, { status: 429, code: "locked" });
});

void test("a body without a code becomes unknown", async () => {
  const empty = await apiError(new Response("nope", { status: 500 }));
  assert.equal(empty.code, "unknown");
  const blank = await apiError(Response.json({ code: "" }, { status: 400 }));
  assert.equal(blank.code, "unknown");
  const number = await apiError(Response.json({ code: 1 }, { status: 400 }));
  assert.equal(number.code, "unknown");
  const missing = await apiError(Response.json({}, { status: 400 }));
  assert.equal(missing.code, "unknown");
});
