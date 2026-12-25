import assert from "node:assert/strict";
import { test } from "node:test";

import { act, createElement } from "react";

import { refused } from "../api/outcome.ts";
import type { DashboardActions, DashboardBundle } from "../api/dashboard.ts";
import type { Dashboard } from "../domain/dashboard.ts";
import { formatMinor } from "../domain/format.ts";
import { createI18n } from "../i18n/index.ts";
import { renderWithLocale, textByTestId } from "../test/render.tsx";
import { byRole, click } from "../test/roles.ts";
import { DashboardScreen } from "./DashboardScreen.tsx";

const dashboard: Dashboard = {
  month: "2099-04",
  incomeMinor: 5000,
  expensesMinor: -2000,
  savingsMinor: 3000,
  savingsRateBp: 6000,
  investedMinor: 400,
  cashbackMinor: 10,
  pendingCount: 2,
  pendingMinor: -300,
  categories: [{ code: "varias", label: { pt: "Várias", en: "Other" }, amountMinor: 2000, averageMinor: 100 }],
  months: [{ period: "2099-04", incomeMinor: 5000, categories: [{ code: "varias", amountMinor: 2000 }] }],
  transferMinor: 0,
  unexplainedMinor: 50,
  imports: [
    { id: "batch-1", status: "open", createdAt: "2099-04-02T00:00:00" },
    { id: "batch-2", status: "held", createdAt: "2099-04-03T00:00:00" },
    { id: "batch-3", status: "done", createdAt: "2099-04-04T00:00:00" },
    { id: "batch-4", status: "reverted", createdAt: "2099-04-05T00:00:00" },
  ],
  merchants: [{ merchantKey: "LOJA CASA", amountMinor: 2000 }],
};

function actions(load: DashboardActions["load"]): DashboardActions {
  return { load };
}

async function settle(): Promise<void> {
  await act(async () => {
    await Promise.resolve();
  });
}

void test("the dashboard shows the month and opens a category", async () => {
  const visited: string[] = [];
  let calls = 0;
  const view = await renderWithLocale(
    createElement(DashboardScreen, {
      path: "/dashboard",
      now: new Date(2099, 3, 2),
      actions: actions(() => {
        calls += 1;
        return Promise.resolve(calls === 1 ? refused(409, "not_found") : { dashboard, categoryIds: { varias: "c1" } });
      }),
      onNavigate: (path) => { visited.push(path); },
    }),
    "pt-PT",
  );
  await settle();
  const instance = await createI18n("pt-PT");
  assert.equal(textByTestId(view.host, "dash-error"), instance.t("errors:not_found"));
  const retry = view.host.querySelector("[data-testid='dash-retry']");
  assert.ok(retry instanceof HTMLButtonElement);
  act(() => { retry.click(); });
  await settle();
  await settle();
  assert.equal(textByTestId(view.host, "dash-income"), formatMinor(5000, "pt-PT"));
  assert.equal(textByTestId(view.host, "dash-transfer"), instance.t("dash.transfer_none"));
  assert.equal(textByTestId(view.host, "dash-pending").includes(instance.t("nav.review")), true);
  assert.equal(textByTestId(view.host, "dash-import-batch-2").includes("held"), true);
  const bars = byRole(view.host, "figure", instance.t("dash.categories"));
  await click(byRole(bars, "link"));
  const review = view.host.querySelector("[data-testid='dash-review']");
  assert.ok(review instanceof HTMLButtonElement);
  act(() => { review.click(); });
  const previous = view.host.querySelector("[data-testid='dash-prev']");
  assert.ok(previous instanceof HTMLButtonElement);
  act(() => { previous.click(); });
  assert.deepEqual(visited, ["/transactions?category=c1", "/review", "/dashboard?month=2099-03"]);
  view.unmount();
});

void test("a missing pair and an empty month stay on the page", async () => {
  const view = await renderWithLocale(
    createElement(DashboardScreen, {
      path: "/dashboard?month=2099-05",
      actions: actions(() => Promise.resolve({
        dashboard: { ...dashboard, month: "2099-05", pendingCount: 0, transferMinor: 150, categories: [], months: [], imports: [], merchants: [] },
        categoryIds: {},
      })),
      onNavigate: () => undefined,
    }),
    "en",
  );
  await settle();
  const english = await createI18n("en");
  assert.equal(textByTestId(view.host, "dash-transfer").includes(formatMinor(150, "en")), true);
  assert.equal(textByTestId(view.host, "dash-categories-empty"), english.t("dash.none"));
  assert.equal(textByTestId(view.host, "dash-months-empty"), english.t("dash.none"));
  const missing = await renderWithLocale(
    createElement(DashboardScreen, {
      path: "/dashboard?month=2099-05",
      actions: actions(() => Promise.resolve({
        dashboard: { ...dashboard, transferMinor: null, pendingCount: 0 },
        categoryIds: {},
      })),
      onNavigate: () => undefined,
    }),
    "en",
  );
  await settle();
  assert.equal(textByTestId(missing.host, "dash-transfer"), english.t("dash.transfer_missing"));
  const unknown = byRole(byRole(missing.host, "figure", english.t("dash.categories")), "link");
  assert.equal(unknown.getAttribute("href"), "/transactions");
  missing.unmount();
  view.unmount();
});

void test("a load that finishes after the screen leaves does not update it", async () => {
  let finish: (value: DashboardBundle) => void = () => undefined;
  const pending = new Promise<DashboardBundle>((resolve) => {
    finish = resolve;
  });
  const view = await renderWithLocale(
    createElement(DashboardScreen, {
      path: "/dashboard?month=2099-04",
      actions: actions(() => pending),
      onNavigate: () => undefined,
    }),
    "en",
  );
  view.unmount();
  finish({ dashboard, categoryIds: {} });
  await settle();
  assert.equal(view.host.isConnected, false);
});
