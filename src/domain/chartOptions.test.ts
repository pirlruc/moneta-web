import assert from "node:assert/strict";
import { test } from "node:test";

import * as fc from "fast-check";

import { categoryBars, monthColumns } from "./chartOptions.ts";
import type { DashCategory, DashMonth } from "./dashboard.ts";

function category(amount: number, average: number): DashCategory {
  return { code: "varias", label: { pt: "Várias", en: "Other" }, amountMinor: amount, averageMinor: average };
}

void test("bar widths stay inside the scale and the largest fills it", async () => {
  const bars = categoryBars([category(2000, 100), category(0, 0)]);
  const primary = bars[0];
  const rest = bars[1];
  assert.ok(primary !== undefined && rest !== undefined);
  assert.equal(primary.amountPct, 100);
  assert.equal(primary.averagePct, 5);
  assert.equal(rest.amountPct, 0);
  const zero = categoryBars([category(0, 0)])[0];
  assert.ok(zero !== undefined);
  assert.equal(zero.amountPct, 0);
  const columns = monthColumns([{
    period: "2099-04",
    incomeMinor: 5000,
    categories: [{ code: "varias", amountMinor: 2000 }, { code: "casa", amountMinor: 0 }],
  }]);
  const column = columns[0];
  assert.ok(column !== undefined);
  assert.equal(column.incomePct, 100);
  assert.equal(column.segments[0]?.pct, 40);
  assert.equal(column.segments[1]?.pct, 0);
  await fc.assert(fc.property(fc.array(fc.integer({ min: 0, max: 5000 }), { minLength: 1, maxLength: 6 }), withinScale));
});

function withinScale(amounts: readonly number[]): boolean {
  const rows: DashMonth[] = amounts.map((amount, index) => ({
    period: `2099-${String(index + 1).padStart(2, "0")}`,
    incomeMinor: amount,
    categories: [{ code: "varias", amountMinor: amount }],
  }));
  return monthColumns(rows).every((item) => item.incomePct <= 100 && item.segments.every((segment) => segment.pct <= 100));
}
