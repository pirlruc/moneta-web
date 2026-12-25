import assert from "node:assert/strict";
import { test } from "node:test";

import { act, createElement } from "react";

import { refused } from "../api/outcome.ts";
import type { ExtraActions } from "../api/extra.ts";
import type { CashBody, CashPage } from "../domain/extra.ts";
import { formatMinor } from "../domain/format.ts";
import { createI18n } from "../i18n/index.ts";
import { renderWithLocale, textByTestId } from "../test/render.tsx";
import { CashScreen } from "./CashScreen.tsx";

const page: CashPage = {
  report: {
    pendingCount: 1,
    pendingMinor: -20,
    months: [{ period: "2099-04", withdrawalsMinor: 500, recordedMinor: 400, unexplainedMinor: 100 }],
    lines: [{ valueDate: "2099-04-02", merchantKey: "LOJA CASA", amountMinor: -400 }],
  },
  catalog: {
    accounts: [{ id: "cash-1", name: "Caixa teste", currency: "EUR" }],
    scopes: [{ code: "conjunta", label: { pt: "Conjunta", en: "Joint" } }],
    categories: [{ code: "varias", label: { pt: "Várias", en: "Other" } }],
  },
};

function actions(
  loadCashPage: ExtraActions["loadCashPage"],
  saveCash: ExtraActions["saveCash"] = () => Promise.resolve(null),
): ExtraActions {
  return {
    loadReport: () => Promise.resolve(refused(409, "not_found")),
    loadCashback: () => Promise.resolve(refused(409, "not_found")),
    loadCashPage,
    saveCash,
  };
}

async function settle(): Promise<void> {
  await act(async () => {
    await Promise.resolve();
  });
}

function choose(host: ParentNode, testId: string, value: string): void {
  const field = host.querySelector(`[data-testid='${testId}']`);
  assert.ok(field instanceof HTMLSelectElement);
  act(() => {
    Reflect.set(HTMLSelectElement.prototype, "value", value, field);
    field.dispatchEvent(new Event("change", { bubbles: true }));
  });
}

function typeText(host: ParentNode, testId: string, value: string): void {
  const field = host.querySelector(`[data-testid='${testId}']`);
  assert.ok(field instanceof HTMLInputElement);
  act(() => {
    Reflect.set(HTMLInputElement.prototype, "value", value, field);
    field.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

void test("cash shows the month and registers a typed line", async () => {
  const saved: CashBody[] = [];
  const visited: string[] = [];
  localStorage.removeItem("moneta.cash.scope");
  const view = await renderWithLocale(
    createElement(CashScreen, {
      path: "/cash",
      now: new Date(2099, 3, 2),
      actions: actions(
        () => Promise.resolve(page),
        (body) => {
          saved.push(body);
          return Promise.resolve(null);
        },
      ),
      onNavigate: (path) => { visited.push(path); },
    }),
    "pt-PT",
  );
  await settle();
  assert.equal(textByTestId(view.host, "cash-month-2099-04").includes(formatMinor(100, "pt-PT")), true);
  assert.equal(textByTestId(view.host, "cash-line-0").includes("LOJA CASA"), true);
  choose(view.host, "cash-account", "cash-1");
  choose(view.host, "cash-scope", "conjunta");
  choose(view.host, "cash-category", "varias");
  typeText(view.host, "cash-description", "COMPRA LOJA CASA");
  typeText(view.host, "cash-amount", "5,00");
  const form = view.host.querySelector("[data-testid='cash-form']");
  assert.ok(form instanceof HTMLFormElement);
  act(() => { form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })); });
  await settle();
  await settle();
  const posted = saved[0];
  assert.ok(posted !== undefined);
  assert.equal(posted.description, "COMPRA LOJA CASA");
  assert.equal(posted.amount_minor, -500);
  assert.equal(localStorage.getItem("moneta.cash.scope"), "conjunta");
  const review = view.host.querySelector("[data-testid='cash-review']");
  assert.ok(review instanceof HTMLButtonElement);
  act(() => { review.click(); });
  const previous = view.host.querySelector("[data-testid='cash-prev']");
  assert.ok(previous instanceof HTMLButtonElement);
  act(() => { previous.click(); });
  assert.deepEqual(visited, ["/review", "/cash?from=2098-01-01&to=2098-12-31"]);
  view.unmount();
});

void test("a refused cash save stays on the form", async () => {
  const view = await renderWithLocale(
    createElement(CashScreen, {
      path: "/cash?from=2099-01-01&to=2099-12-31",
      now: new Date(2099, 3, 2),
      actions: actions(
        () => Promise.resolve({ ...page, report: { ...page.report, months: [], lines: [] } }),
        () => Promise.resolve(refused(409, "cash_account_required")),
      ),
      onNavigate: () => undefined,
    }),
    "en",
  );
  await settle();
  const english = await createI18n("en");
  assert.equal(textByTestId(view.host, "cash-empty"), english.t("report.none"));
  choose(view.host, "cash-account", "cash-1");
  choose(view.host, "cash-scope", "conjunta");
  choose(view.host, "cash-category", "varias");
  typeText(view.host, "cash-description", "TAXA TESTE");
  typeText(view.host, "cash-amount", "1.00");
  const form = view.host.querySelector("[data-testid='cash-form']");
  assert.ok(form instanceof HTMLFormElement);
  act(() => { form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })); });
  await settle();
  assert.equal(textByTestId(view.host, "cash-save-error"), english.t("errors:cash_account_required"));
  view.unmount();
});

void test("an incomplete cash form does not post and a late load is ignored", async () => {
  let posts = 0;
  let finish: (value: CashPage) => void = () => undefined;
  const pending = new Promise<CashPage>((resolve) => { finish = resolve; });
  const view = await renderWithLocale(
    createElement(CashScreen, {
      path: "/cash",
      now: new Date(2099, 3, 2),
      actions: actions(
        () => Promise.resolve(page),
        () => {
          posts += 1;
          return Promise.resolve(null);
        },
      ),
      onNavigate: () => undefined,
    }),
    "pt-PT",
  );
  await settle();
  const form = view.host.querySelector("[data-testid='cash-form']");
  assert.ok(form instanceof HTMLFormElement);
  act(() => { form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })); });
  await settle();
  assert.equal(posts, 0);
  view.unmount();
  const leaving = await renderWithLocale(
    createElement(CashScreen, {
      path: "/cash",
      now: new Date(2099, 3, 2),
      actions: actions(() => pending),
      onNavigate: () => undefined,
    }),
    "pt-PT",
  );
  leaving.unmount();
  finish(page);
  await settle();
  assert.equal(leaving.host.isConnected, false);
});
