import assert from "node:assert/strict";
import { test } from "node:test";

import { dashSeries } from "./dashSeries.ts";
import { readDashboard } from "./dashboard.ts";

void test("the categories follow the catalog, and one that it lacks comes last", () => {
  const dashboard = readDashboard({
    month: "2099-04",
    categories: [{ code: "lazer", label: { "pt-PT": "Lazer", en: "Leisure" }, amount_minor: 100, average_minor: 50 }],
    months: [{ period: "2099-04", income_minor: 0, categories: [{ code: "antiga", amount_minor: 5 }, { code: "casa", amount_minor: 7 }] }],
  });
  assert.ok(dashboard !== null);
  assert.deepEqual(dashSeries(dashboard, ["salario", "casa", "lazer"], "en"), [
    { code: "casa", label: "casa", slot: 1 },
    { code: "lazer", label: "Leisure", slot: 2 },
    { code: "antiga", label: "antiga", slot: 3 },
  ]);
});
