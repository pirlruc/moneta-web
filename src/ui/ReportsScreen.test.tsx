import assert from "node:assert/strict";
import { test } from "node:test";

import { act, createElement } from "react";

import { refused } from "../api/outcome.ts";
import type { ExtraActions } from "../api/extra.ts";
import type { ReportBundle } from "../domain/extra.ts";
import { formatMinor } from "../domain/format.ts";
import { createI18n } from "../i18n/index.ts";
import { renderWithLocale, textByTestId } from "../test/render.tsx";
import { byRole, nameOf } from "../test/roles.ts";
import { ReportsScreen } from "./ReportsScreen.tsx";

const annual: ReportBundle = {
  tab: "annual",
  report: {
    pendingCount: 1,
    pendingMinor: -50,
    years: [{
      year: 2099,
      totalMinor: 2000,
      categories: [{ code: "varias", label: { pt: "Várias", en: "Other" }, amountMinor: 2000 }],
    }],
  },
};

function actions(loadReport: ExtraActions["loadReport"]): ExtraActions {
  return {
    loadReport,
    loadCashback: () => Promise.resolve(refused(409, "not_found")),
    loadCashPage: () => Promise.resolve(refused(409, "not_found")),
    saveCash: () => Promise.resolve(null),
  };
}

async function settle(): Promise<void> {
  await act(async () => {
    await Promise.resolve();
  });
}

void test("annual history shows the year and opens another tab", async () => {
  const visited: string[] = [];
  const view = await renderWithLocale(
    createElement(ReportsScreen, {
      path: "/reports",
      now: new Date(2099, 3, 2),
      actions: actions(() => Promise.resolve(annual)),
      onNavigate: (path) => { visited.push(path); },
    }),
    "pt-PT",
  );
  await settle();
  assert.equal(textByTestId(view.host, "reports-cat-2099-varias").includes("Várias"), true);
  assert.equal(textByTestId(view.host, "reports-total-2099").includes(formatMinor(2000, "pt-PT")), true);
  const trends = view.host.querySelector("[data-testid='reports-tab-trends']");
  assert.ok(trends instanceof HTMLButtonElement);
  act(() => { trends.click(); });
  assert.equal(visited[0], "/reports/trends?from=2099-01-01&to=2099-12-31&dimension=category&key=");
  view.unmount();
});

void test("a trend waits for a key and then keeps the span", async () => {
  const visited: string[] = [];
  let calls = 0;
  const view = await renderWithLocale(
    createElement(ReportsScreen, {
      path: "/reports/trends",
      now: new Date(2099, 3, 2),
      actions: actions(() => {
        calls += 1;
        return Promise.resolve({
          tab: "trends",
          report: { pendingCount: 2, pendingMinor: -100, points: [{ period: "2099-04", amountMinor: -100 }] },
        });
      }),
      onNavigate: (path) => { visited.push(path); },
    }),
    "en",
  );
  await settle();
  assert.equal(calls, 0);
  const key = view.host.querySelector("[data-testid='reports-key']");
  assert.ok(key instanceof HTMLInputElement);
  act(() => {
    Reflect.set(HTMLInputElement.prototype, "value", "varias", key);
    key.dispatchEvent(new Event("input", { bubbles: true }));
  });
  const form = view.host.querySelector("[data-testid='reports-trend-form']");
  assert.ok(form instanceof HTMLFormElement);
  act(() => { form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })); });
  const previous = view.host.querySelector("[data-testid='reports-prev']");
  assert.ok(previous instanceof HTMLButtonElement);
  act(() => { previous.click(); });
  const review = view.host.querySelector("[data-testid='reports-review']");
  assert.equal(review, null);
  assert.deepEqual(visited, [
    "/reports/trends?from=2099-01-01&to=2099-12-31&dimension=category&key=varias",
    "/reports/trends?from=2098-01-01&to=2098-12-31&dimension=category&key=",
  ]);
  view.unmount();
});

void test("tags and cards show the engine rows", async () => {
  const tags = await renderWithLocale(
    createElement(ReportsScreen, {
      path: "/reports/tags?from=2099-01-01&to=2099-12-31",
      actions: actions(() => Promise.resolve({
        tab: "tags",
        report: {
          pendingCount: 0,
          pendingMinor: 0,
          tags: [{ name: "viagemteste", kind: "trip", totalMinor: 100, first: "2099-04-01", last: "2099-04-02" }],
        },
      })),
      onNavigate: () => undefined,
    }),
    "pt-PT",
  );
  await settle();
  assert.equal(textByTestId(tags.host, "reports-tag-viagemteste").includes("viagemteste"), true);
  tags.unmount();
  const cards = await renderWithLocale(
    createElement(ReportsScreen, {
      path: "/statements",
      actions: actions(() => Promise.resolve({
        tab: "cards",
        report: {
          pendingCount: 0,
          pendingMinor: 0,
          statements: [
            { id: "stmt-1", status: "reconciled", differenceMinor: 0, debitedMinor: 100 },
            { id: "stmt-2", status: "open", differenceMinor: 5, debitedMinor: 5 },
            { id: "stmt-3", status: "missing_statement", differenceMinor: 100, debitedMinor: 100 },
            { id: "stmt-4", status: "amount_mismatch", differenceMinor: 20, debitedMinor: 80 },
          ],
        },
      })),
      onNavigate: () => undefined,
    }),
    "en",
  );
  await settle();
  const english = await createI18n("en");
  assert.equal(textByTestId(cards.host, "reports-card-stmt-1").includes(english.t("reports.status_reconciled")), true);
  assert.equal(textByTestId(cards.host, "reports-card-stmt-2").includes("open"), true);
  assert.equal(textByTestId(cards.host, "reports-card-stmt-3").includes(english.t("reports.status_missing")), true);
  assert.equal(textByTestId(cards.host, "reports-card-stmt-4").includes(english.t("reports.status_mismatch")), true);
  cards.unmount();
  const emptyTags = await renderWithLocale(
    createElement(ReportsScreen, {
      path: "/reports/tags",
      actions: actions(() => Promise.resolve({ tab: "tags", report: { pendingCount: 0, pendingMinor: 0, tags: [] } })),
      onNavigate: () => undefined,
    }),
    "en",
  );
  await settle();
  assert.equal(textByTestId(emptyTags.host, "reports-empty"), english.t("report.none"));
  emptyTags.unmount();
  const emptyCards = await renderWithLocale(
    createElement(ReportsScreen, {
      path: "/statements",
      actions: actions(() => Promise.resolve({ tab: "cards", report: { pendingCount: 0, pendingMinor: 0, statements: [] } })),
      onNavigate: () => undefined,
    }),
    "en",
  );
  await settle();
  assert.equal(textByTestId(emptyCards.host, "reports-empty"), english.t("report.none"));
  emptyCards.unmount();
});

void test("a keyed trend draws the monthly series", async () => {
  const view = await renderWithLocale(
    createElement(ReportsScreen, {
      path: "/reports/trends?from=2099-01-01&to=2099-12-31&dimension=tag&key=viagemteste",
      actions: actions(() => Promise.resolve({
        tab: "trends",
        report: { pendingCount: 0, pendingMinor: 0, points: [{ period: "2099-04", amountMinor: -100 }] },
      })),
      onNavigate: () => undefined,
    }),
    "pt-PT",
  );
  await settle();
  assert.equal(nameOf(byRole(view.host, "img")), `abril de 2099, Total: ${formatMinor(-100, "pt-PT")}`);
  const dimension = view.host.querySelector("[data-testid='reports-dimension']");
  assert.ok(dimension instanceof HTMLSelectElement);
  act(() => {
    Reflect.set(HTMLSelectElement.prototype, "value", "merchant", dimension);
    dimension.dispatchEvent(new Event("change", { bubbles: true }));
  });
  view.unmount();
});

void test("a refused report can be retried and a late load is ignored", async () => {
  let calls = 0;
  let finish: (value: ReportBundle) => void = () => undefined;
  const pending = new Promise<ReportBundle>((resolve) => { finish = resolve; });
  const view = await renderWithLocale(
    createElement(ReportsScreen, {
      path: "/reports/annual",
      actions: actions(() => {
        calls += 1;
        return calls === 1 ? Promise.resolve(refused(409, "not_found")) : Promise.resolve(annual);
      }),
      onNavigate: () => undefined,
    }),
    "pt-PT",
  );
  await settle();
  const retry = view.host.querySelector("[data-testid='reports-retry']");
  assert.ok(retry instanceof HTMLButtonElement);
  act(() => { retry.click(); });
  await settle();
  await settle();
  assert.ok(view.host.querySelector("[data-testid='reports-year-2099']") !== null);
  const leaving = await renderWithLocale(
    createElement(ReportsScreen, {
      path: "/reports/annual",
      actions: actions(() => pending),
      onNavigate: () => undefined,
    }),
    "pt-PT",
  );
  leaving.unmount();
  finish(annual);
  await settle();
  assert.equal(leaving.host.isConnected, false);
  view.unmount();
});
