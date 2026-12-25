import assert from "node:assert/strict";
import { test } from "node:test";

import * as fc from "fast-check";

import { sameSummary, summarize } from "./attestation.ts";
import type { ReviewCard, ReviewPart } from "./review.ts";
import type { CodedChoice } from "./txnRead.ts";

const scopes: readonly CodedChoice[] = [
  { id: "s1", code: "conjunta", label: { pt: "Conjunta", en: "Joint" } },
  { id: "s2", code: "pessoal", label: { pt: "Pessoal", en: "Personal" } },
];

function part(scopeCode: string, amountMinor: number): ReviewPart {
  return {
    scopeCode,
    categoryCode: "varias",
    subcategoryCode: null,
    beneficiaryId: null,
    tags: [],
    amountMinor,
    note: null,
    source: "rule",
  };
}

function line(id: string, amountMinor: number, parts: readonly ReviewPart[]): ReviewCard {
  return {
    id,
    groupId: null,
    description: "COMPRA LOJA CASA",
    valueDate: "2024-01-02",
    amountMinor,
    currency: "EUR",
    hash: "a".repeat(64),
    band: "high",
    defaultScope: false,
    duplicateOf: null,
    parts,
  };
}

void test("the summary equals the selected lines and changes when a scope changes", async () => {
  const one = line("line", -1000, [part("conjunta", -400), part("conjunta", -600)]);
  const summary = summarize([one], scopes);
  assert.ok(summary !== null);
  assert.equal(summary.totalCount, 1);
  assert.equal(summary.totalMinor, -1000);
  const scopeRow = summary.byScope[0];
  assert.ok(scopeRow !== undefined);
  assert.equal(scopeRow.count, 1);
  assert.equal(scopeRow.totalMinor, -1000);
  assert.equal(summarize([line("line", -1000, [part("outra", -1000)])], scopes), null);
  const flipped = line("line", -1000, [part("pessoal", -1000)]);
  const before = summarize([line("line", -1000, [part("conjunta", -1000)])], scopes);
  const after = summarize([flipped], scopes);
  assert.ok(before !== null && after !== null);
  assert.equal(sameSummary(before, after), false);
  assert.equal(sameSummary(before, { ...before, byScope: [...before.byScope].reverse() }), true);
  await fc.assert(fc.property(
    fc.array(fc.record({
      amount: fc.integer({ min: -5000, max: -1 }),
      split: fc.boolean(),
      first: fc.constantFrom("conjunta", "pessoal"),
    }), { minLength: 1, maxLength: 8 }),
    (rows) => {
      const cards = rows.map((row, index) => {
        if (!row.split) {
          return line(String(index), row.amount, [part(row.first, row.amount)]);
        }
        const left = Math.trunc(row.amount / 2);
        return line(String(index), row.amount, [part("conjunta", left), part("pessoal", row.amount - left)]);
      });
      const found = summarize(cards, scopes);
      if (found === null || found.totalCount !== cards.length) {
        return false;
      }
      const signed = cards.reduce((total, card) => total + card.amountMinor, 0);
      if (found.totalMinor !== signed) {
        return false;
      }
      return scopes.every((scope) => {
        const touching = cards.filter((card) => card.parts.some((item) => item.scopeCode === scope.code));
        const row = found.byScope.find((item) => item.scopeId === scope.id);
        const counted = row?.count ?? 0;
        const summed = row?.totalMinor ?? 0;
        const parts = touching.flatMap((card) => card.parts.filter((item) => item.scopeCode === scope.code));
        const expected = parts.reduce((total, item) => total + item.amountMinor, 0);
        return counted === touching.length && summed === expected;
      });
    },
  ));
});
