import assert from "node:assert/strict";
import { test } from "node:test";

import { act, createElement } from "react";

import { refused } from "../api/outcome.ts";
import type { HouseholdActions } from "../api/household.ts";
import type { JointReport } from "../domain/household.ts";
import { formatMinor } from "../domain/format.ts";
import { createI18n } from "../i18n/index.ts";
import { renderWithLocale, textByTestId } from "../test/render.tsx";
import { JointScreen } from "./JointScreen.tsx";

const report: JointReport = {
  mode: "corrected",
  group: "month",
  pendingCount: 2,
  pendingMinor: -300,
  periods: [{
    period: "2099-04",
    totalMinor: 2000,
    categories: [{ code: "varias", label: { pt: "Várias", en: "Other" }, amountMinor: 2000 }],
  }],
};

function actions(loadJoint: HouseholdActions["loadJoint"]): HouseholdActions {
  return {
    loadJoint,
    loadAdults: () => Promise.resolve({ adults: [] }),
    loadMember: () => Promise.resolve(refused(409, "not_found")),
  };
}

async function settle(): Promise<void> {
  await act(async () => {
    await Promise.resolve();
  });
}

void test("the joint page shows category totals and leaves the year", async () => {
  const visited: string[] = [];
  let calls = 0;
  const view = await renderWithLocale(
    createElement(JointScreen, {
      path: "/joint",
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
  assert.equal(textByTestId(view.host, "joint-error"), instance.t("errors:not_found"));
  const retry = view.host.querySelector("[data-testid='joint-retry']");
  assert.ok(retry instanceof HTMLButtonElement);
  act(() => { retry.click(); });
  await settle();
  await settle();
  assert.equal(textByTestId(view.host, "joint-cat-2099-04-varias").includes("Várias"), true);
  assert.equal(textByTestId(view.host, "joint-total-2099-04").includes(formatMinor(2000, "pt-PT")), true);
  assert.equal(textByTestId(view.host, "joint-pending").includes(instance.t("nav.review")), true);
  const semester = view.host.querySelector("[data-testid='joint-group-semester']");
  assert.ok(semester instanceof HTMLButtonElement);
  act(() => { semester.click(); });
  const review = view.host.querySelector("[data-testid='joint-review']");
  assert.ok(review instanceof HTMLButtonElement);
  act(() => { review.click(); });
  const previous = view.host.querySelector("[data-testid='joint-prev']");
  assert.ok(previous instanceof HTMLButtonElement);
  act(() => { previous.click(); });
  assert.deepEqual(visited, [
    "/joint?from=2099-01-01&to=2099-12-31&group=semester",
    "/review",
    "/joint?from=2098-01-01&to=2098-12-31&group=month",
  ]);
  view.unmount();
});

void test("an empty joint year stays on the page", async () => {
  let finish: (value: JointReport) => void = () => undefined;
  const pending = new Promise<JointReport>((resolve) => {
    finish = resolve;
  });
  const view = await renderWithLocale(
    createElement(JointScreen, {
      path: "/joint?from=2099-01-01&to=2099-12-31&group=year",
      actions: actions(() => Promise.resolve({ ...report, pendingCount: 0, periods: [] })),
      onNavigate: () => undefined,
    }),
    "en",
  );
  await settle();
  const english = await createI18n("en");
  assert.equal(textByTestId(view.host, "joint-empty"), english.t("report.none"));
  const leaving = await renderWithLocale(
    createElement(JointScreen, {
      path: "/joint",
      now: new Date(2099, 3, 2),
      actions: actions(() => pending),
      onNavigate: () => undefined,
    }),
    "en",
  );
  leaving.unmount();
  finish(report);
  await settle();
  assert.equal(leaving.host.isConnected, false);
  view.unmount();
});
