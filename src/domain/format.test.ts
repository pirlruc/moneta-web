import assert from "node:assert/strict";
import { test } from "node:test";

import { formatMinor } from "./format.ts";

const NBSP = "\u00a0";

void test("pt-PT money uses a comma, a nbsp, and groups from five digits", () => {
  assert.equal(formatMinor(-123450, "pt-PT"), `-1234,50${NBSP}€`);
  assert.equal(formatMinor(1234550, "pt-PT"), `12${NBSP}345,50${NBSP}€`);
  assert.equal(formatMinor(50, "pt-PT"), `0,50${NBSP}€`);
});

void test("en money uses a symbol prefix and groups from four digits", () => {
  assert.equal(formatMinor(-123450, "en"), "-€1,234.50");
  assert.equal(formatMinor(1234550, "en"), "€12,345.50");
  assert.equal(formatMinor(0, "en"), "€0.00");
});
