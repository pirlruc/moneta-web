import assert from "node:assert/strict";
import { test } from "node:test";

import { dashboardActions, loadDashboard } from "./dashboard.ts";
import { answer, fakeApi } from "../test/api.ts";

const document = {
  month: "2099-04",
  income_minor: 5000,
  expenses_minor: -2000,
  savings_minor: 3000,
  savings_rate_bp: 6000,
  pending: { count: 1, total_minor: -100 },
  categories: [{ code: "varias", label: { "pt-PT": "Várias", en: "Other" }, amount_minor: 2000, average_minor: 100 }],
  months: [],
  transfer_minor: null,
  unexplained_cash_minor: 0,
  imports: [],
  merchants: [],
};

function client(status: number, data: unknown) {
  return fakeApi((request) => answer(status, request.url.includes("categories") && status === 200
    ? { items: [{ id: "c1", code: "varias" }] }
    : data));
}

void test("a dashboard follows the first problem", async () => {
  const loaded = await loadDashboard(client(200, document), "2099-04");
  assert.equal("dashboard" in loaded ? loaded.dashboard.incomeMinor : 0, 5000);
  assert.equal("categoryIds" in loaded ? loaded.categoryIds.varias : "", "c1");
  const blank = await loadDashboard(client(200, {}), "2099-04");
  assert.equal("code" in blank ? blank.code : "", "invalid_body");
  const refused = await loadDashboard(client(401, { code: "unauthenticated" }), "2099-04");
  assert.equal("code" in refused ? refused.code : "", "unauthenticated");
  const wired = dashboardActions(client(200, document));
  const page = await wired.load("2099-04");
  assert.equal("dashboard" in page ? page.dashboard.month : "", "2099-04");
});
