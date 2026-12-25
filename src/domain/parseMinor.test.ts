import assert from "node:assert/strict";
import { test } from "node:test";

import * as fc from "fast-check";

import { formatMinor, parseMinor } from "./format.ts";

const NBSP = "\u00a0";

void test("pinned money strings parse back to minor units", () => {
  assert.deepEqual(parseMinor(`-1234,50${NBSP}€`, "pt-PT"), { ok: true, minor: -123450 });
  assert.deepEqual(parseMinor(`12${NBSP}345,50${NBSP}€`, "pt-PT"), { ok: true, minor: 1234550 });
  assert.deepEqual(parseMinor("-€1,234.50", "en"), { ok: true, minor: -123450 });
  assert.deepEqual(parseMinor("€12,345.50", "en"), { ok: true, minor: 1234550 });
  assert.deepEqual(parseMinor("12.34", "pt-PT"), { ok: true, minor: 1234 });
  assert.deepEqual(parseMinor("12,34", "en"), { ok: true, minor: 1234 });
});

void test("grouped integers and explicit cents stay exact", () => {
  assert.deepEqual(parseMinor("1,234", "en"), { ok: true, minor: 123400 });
  assert.deepEqual(parseMinor(`10${NBSP}000,5`, "pt-PT"), { ok: true, minor: 1000050 });
  assert.deepEqual(parseMinor(",50", "pt-PT"), { ok: true, minor: 50 });
  assert.deepEqual(parseMinor("€ -1.5", "en"), { ok: true, minor: -150 });
  assert.deepEqual(parseMinor("\u22121,00 €", "pt-PT"), { ok: true, minor: -100 });
  assert.deepEqual(parseMinor("1\u202f234,00", "pt-PT"), { ok: true, minor: 123400 });
});

void test("a field error stays a result", () => {
  assert.deepEqual(parseMinor("", "pt-PT"), { ok: false });
  assert.deepEqual(parseMinor("1,234", "pt-PT"), { ok: false });
  assert.deepEqual(parseMinor("1.234", "en"), { ok: false });
  assert.deepEqual(parseMinor("--1", "en"), { ok: false });
  assert.deepEqual(parseMinor("1€2", "en"), { ok: false });
  assert.deepEqual(parseMinor("12 34", "pt-PT"), { ok: false });
  assert.deepEqual(parseMinor("00", "en"), { ok: false });
  assert.deepEqual(parseMinor("1 234\u00a0567", "pt-PT"), { ok: false });
  assert.deepEqual(parseMinor("99999999999999999", "en"), { ok: false });
  assert.deepEqual(parseMinor("12345,678", "en"), { ok: false });
});

void test("parse reverses format for every amount in range", async () => {
  await fc.assert(
    fc.property(
      fc.integer({ min: -1_000_000_000_000, max: 1_000_000_000_000 }),
      fc.constantFrom("pt-PT" as const, "en" as const),
      (amount, locale) => {
        const parsed = parseMinor(formatMinor(amount, locale), locale);
        return parsed.ok && parsed.minor === amount;
      },
    ),
  );
});
