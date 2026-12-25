import assert from "node:assert/strict";
import { test } from "node:test";

import { act, createElement } from "react";

import { refused } from "../api/outcome.ts";
import type { ExtraActions } from "../api/extra.ts";
import type { CashbackReport } from "../domain/extra.ts";
import { formatMinor } from "../domain/format.ts";
import { createI18n } from "../i18n/index.ts";
import { renderWithLocale, textByTestId } from "../test/render.tsx";
import { CashbackScreen } from "./CashbackScreen.tsx";

const report: CashbackReport = {
  program: "cetelem",
  year: 2099,
  pendingCount: 0,
  pendingMinor: 0,
  cumulativeMinor: 10,
  statements: [{ id: "cb-1", period: "2099-04", eligibleMinor: 1000, reportedMinor: 10, estimatedMinor: 10, differenceMinor: 0 }],
  months: [{ period: "2099-04", reportedMinor: 10, estimatedMinor: 10 }],
};

function actions(loadCashback: ExtraActions["loadCashback"]): ExtraActions {
  return {
    loadReport: () => Promise.resolve(refused(409, "not_found")),
    loadCashback,
    loadCashPage: () => Promise.resolve(refused(409, "not_found")),
    saveCash: () => Promise.resolve(null),
  };
}

async function settle(): Promise<void> {
  await act(async () => {
    await Promise.resolve();
  });
}

void test("cashback shows one programme and can ask for another year", async () => {
  const visited: string[] = [];
  let calls = 0;
  const view = await renderWithLocale(
    createElement(CashbackScreen, {
      path: "/cashback",
      now: new Date(2099, 3, 2),
      actions: actions(() => {
        calls += 1;
        return Promise.resolve(calls === 1 ? refused(409, "not_found") : report);
      }),
      onNavigate: (path) => { visited.push(path); },
    }),
    "pt-PT",
  );
  await settle();
  const instance = await createI18n("pt-PT");
  assert.equal(textByTestId(view.host, "cashback-error"), instance.t("errors:not_found"));
  const retry = view.host.querySelector("[data-testid='cashback-retry']");
  assert.ok(retry instanceof HTMLButtonElement);
  act(() => { retry.click(); });
  await settle();
  await settle();
  assert.equal(textByTestId(view.host, "cashback-cumulative").includes(formatMinor(10, "pt-PT")), true);
  assert.equal(textByTestId(view.host, "cashback-statement-2099-04").includes("2099-04"), true);
  const next = view.host.querySelector("[data-testid='cashback-next']");
  assert.ok(next instanceof HTMLButtonElement);
  act(() => { next.click(); });
  const inactive = view.host.querySelector("[data-testid='cashback-inactive']");
  assert.ok(inactive instanceof HTMLInputElement);
  act(() => { inactive.click(); });
  assert.deepEqual(visited, [
    "/cashback?year=2100&program=cetelem",
    "/cashback?year=2099&program=cetelem&inactive=1",
  ]);
  const previous = view.host.querySelector("[data-testid='cashback-prev']");
  assert.ok(previous instanceof HTMLButtonElement);
  act(() => { previous.click(); });
  assert.equal(visited[2], "/cashback?year=2098&program=cetelem");
  view.unmount();
});

void test("an empty cashback year stays on the page", async () => {
  const view = await renderWithLocale(
    createElement(CashbackScreen, {
      path: "/cashback?year=2099&program=Outro",
      actions: actions(() => Promise.resolve({ ...report, program: "Outro", statements: [], months: [] })),
      onNavigate: () => undefined,
    }),
    "en",
  );
  await settle();
  const english = await createI18n("en");
  assert.equal(textByTestId(view.host, "cashback-empty"), english.t("report.none"));
  const program = view.host.querySelector("[data-testid='cashback-program']");
  assert.ok(program instanceof HTMLInputElement);
  act(() => {
    Reflect.set(HTMLInputElement.prototype, "value", "a1", program);
    program.dispatchEvent(new Event("input", { bubbles: true }));
  });
  const form = view.host.querySelector("[data-testid='cashback-form']");
  assert.ok(form instanceof HTMLFormElement);
  const visited: string[] = [];
  view.unmount();
  const again = await renderWithLocale(
    createElement(CashbackScreen, {
      path: "/cashback?year=2099&program=Outro",
      actions: actions(() => Promise.resolve({ ...report, program: "Outro", statements: [], months: [] })),
      onNavigate: (path) => { visited.push(path); },
    }),
    "en",
  );
  await settle();
  const field = again.host.querySelector("[data-testid='cashback-program']");
  const shown = again.host.querySelector("[data-testid='cashback-form']");
  assert.ok(field instanceof HTMLInputElement && shown instanceof HTMLFormElement);
  act(() => {
    Reflect.set(HTMLInputElement.prototype, "value", "a1", field);
    field.dispatchEvent(new Event("input", { bubbles: true }));
    shown.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
  });
  assert.equal(visited[0], "/cashback?year=2099&program=a1");
  again.unmount();
});

void test("a cashback load that finishes after unmount is ignored", async () => {
  let finish: (value: CashbackReport) => void = () => undefined;
  const pending = new Promise<CashbackReport>((resolve) => { finish = resolve; });
  const view = await renderWithLocale(
    createElement(CashbackScreen, {
      path: "/cashback",
      now: new Date(2099, 3, 2),
      actions: actions(() => pending),
      onNavigate: () => undefined,
    }),
    "en",
  );
  view.unmount();
  finish(report);
  await settle();
  assert.equal(view.host.isConnected, false);
});
