import assert from "node:assert/strict";
import { test } from "node:test";

import { formatMinor, formatMonth, formatRate } from "./format.ts";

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
  assert.equal(formatRate(6000, "pt-PT"), `60,00${NBSP}%`);
  assert.equal(formatRate(-250, "en"), "-2.50%");
  assert.equal(formatRate(0, "en"), "0.00%");
  assert.equal(formatMonth("2099-04", "en"), "April 2099");
  assert.equal(formatMonth("2099-04", "pt-PT").includes("2099"), true);
  assert.equal(formatMonth("2099-13", "en"), "2099-13");
  assert.equal(formatMonth("nope", "en"), "nope");
});
