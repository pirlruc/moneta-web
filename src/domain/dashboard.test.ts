import assert from "node:assert/strict";
import { test } from "node:test";

import { categoryIds, dashboardMonth, dashboardMonthFrom, isDashboardPath, readDashboard, shiftMonth } from "./dashboard.ts";

const document = {
  month: "2099-04",
  income_minor: 5000,
  expenses_minor: -2000,
  savings_minor: 3000,
  savings_rate_bp: 6000,
  invested_minor: 400,
  cashback_minor: 10,
  pending: { count: 2, total_minor: -300 },
  categories: [{
    code: "varias",
    label: { "pt-PT": "Várias", en: "Other" },
    amount_minor: 2000,
    average_minor: 100,
  }, { name: "skip" }],
  months: [{
    period: "2099-04",
    income_minor: 5000,
    categories: [{ code: "varias", amount_minor: 2000 }, { amount_minor: 1 }],
  }],
  transfer_minor: 0,
  unexplained_cash_minor: 50,
  imports: [{ id: "batch-1", status: "open", created_at: "2099-04-02T00:00:00" }, { status: "open" }],
  merchants: [{ merchant_key: "LOJA CASA", amount_minor: 2000 }],
};

void test("a dashboard month is read and a bad body is refused", () => {
  assert.equal(isDashboardPath("/dashboard?month=2099-04"), true);
  assert.equal(isDashboardPath("/transactions"), false);
  assert.equal(dashboardMonthFrom("/dashboard?month=2099-04", new Date(2026, 0, 2)), "2099-04");
  assert.equal(dashboardMonthFrom("/dashboard?month=2099-13", new Date(2026, 11, 10)), "2026-12");
  assert.equal(dashboardMonth(new Date(2026, 0, 2)), "2026-01");
  assert.equal(shiftMonth("2099-01", -1), "2098-12");
  assert.equal(shiftMonth("0001-01", -1), "0001-01");
  assert.equal(shiftMonth("nope", 1), "nope");
  const loaded = readDashboard(document);
  assert.ok(loaded !== null);
  assert.equal(loaded.incomeMinor, 5000);
  assert.equal(loaded.pendingCount, 2);
  assert.equal(loaded.categories[0]?.label.pt, "Várias");
  assert.equal(loaded.transferMinor, 0);
  assert.equal(loaded.imports.length, 1);
  assert.equal(loaded.merchants[0]?.merchantKey, "LOJA CASA");
  assert.equal(readDashboard({ month: "2099-04", transfer_minor: null })?.transferMinor, null);
  assert.equal(readDashboard({}), null);
  assert.equal(readDashboard(null), null);
  assert.deepEqual(categoryIds({ items: [{ id: "c1", code: "varias" }, { id: "", code: "casa" }, { code: "x" }] }), { varias: "c1" });
  assert.deepEqual(categoryIds(null), {});
  assert.deepEqual(categoryIds({ items: "no" }), {});
  const thin = readDashboard({
    month: "2099-04",
    months: [{ period: "2099-04", categories: "no" }, { income_minor: 1 }],
  });
  const month = thin?.months[0];
  assert.equal(thin?.months.length, 1);
  assert.equal(month?.categories.length, 0);
});
