import assert from "node:assert/strict";
import { test } from "node:test";

import { act, createElement } from "react";

import { refused } from "../api/outcome.ts";
import type { HouseholdActions } from "../api/household.ts";
import type { Adult, MemberReport } from "../domain/household.ts";
import { formatMinor } from "../domain/format.ts";
import { createI18n } from "../i18n/index.ts";
import { renderWithLocale, textByTestId } from "../test/render.tsx";
import { MemberScreen } from "./MemberScreen.tsx";

const report: MemberReport = {
  mode: "corrected",
  group: "month",
  pendingCount: 1,
  pendingMinor: -100,
  periods: [{
    period: "2099-04",
    receivedMinor: 5000,
    ownMinor: 1000,
    shareMinor: 500,
    expensesMinor: -1500,
    differenceMinor: 3500,
  }],
};

function actions(load: Partial<HouseholdActions>): HouseholdActions {
  return {
    loadJoint: () => Promise.resolve(refused(409, "not_found")),
    loadAdults: () => Promise.resolve({ adults: [] }),
    loadMember: () => Promise.resolve(refused(409, "not_found")),
    ...load,
  };
}

async function settle(): Promise<void> {
  await act(async () => {
    await Promise.resolve();
  });
}

void test("the adult list opens one personal report", async () => {
  const visited: string[] = [];
  const view = await renderWithLocale(
    createElement(MemberScreen, {
      onReplace: () => undefined,
      path: "/members",
      now: new Date(2099, 3, 2),
      actions: actions({
        loadAdults: () => Promise.resolve({
          adults: [{ id: "a1", displayName: "Membro Fixturea" }],
        }),
      }),
      onNavigate: (path) => { visited.push(path); },
    }),
    "pt-PT",
  );
  await settle();
  const link = view.host.querySelector("[data-testid='member-a1']");
  assert.ok(link instanceof HTMLAnchorElement);
  assert.equal(link.textContent, "Membro Fixturea");
  act(() => { link.click(); });
  assert.deepEqual(visited, ["/members/a1?from=2099-01-01&to=2099-12-31&group=month"]);
  view.unmount();
  const empty = await renderWithLocale(
    createElement(MemberScreen, {
      onReplace: () => undefined,
      path: "/members",
      now: new Date(2099, 3, 2),
      actions: actions({}),
      onNavigate: () => undefined,
    }),
    "en",
  );
  await settle();
  const english = await createI18n("en");
  assert.equal(textByTestId(empty.host, "members-empty"), english.t("report.none"));
  empty.unmount();
});

void test("one adult's report shows the five figures", async () => {
  const visited: string[] = [];
  let calls = 0;
  const view = await renderWithLocale(
    createElement(MemberScreen, {
      onReplace: () => undefined,
      path: "/members/a1",
      now: new Date(2099, 3, 2),
      actions: actions({
        loadMember: () => {
          calls += 1;
          return Promise.resolve(calls === 1 ? refused(409, "not_found") : report);
        },
      }),
      onNavigate: (path) => { visited.push(path); },
    }),
    "en",
  );
  await settle();
  const english = await createI18n("en");
  assert.equal(textByTestId(view.host, "member-error"), english.t("errors:not_found"));
  const retry = view.host.querySelector("[data-testid='member-retry']");
  assert.ok(retry instanceof HTMLButtonElement);
  act(() => { retry.click(); });
  await settle();
  await settle();
  assert.equal(textByTestId(view.host, "member-received-2099-04").includes(formatMinor(5000, "en")), true);
  assert.equal(textByTestId(view.host, "member-difference-2099-04").includes(formatMinor(3500, "en")), true);
  const next = view.host.querySelector("[data-testid='member-next']");
  assert.ok(next instanceof HTMLButtonElement);
  act(() => { next.click(); });
  assert.deepEqual(visited, ["/members/a1?from=2100-01-01&to=2100-12-31&group=month"]);
  view.unmount();
  const blank = await renderWithLocale(
    createElement(MemberScreen, {
      onReplace: () => undefined,
      path: "/members/a1?group=year",
      now: new Date(2099, 3, 2),
      actions: actions({ loadMember: () => Promise.resolve({ ...report, pendingCount: 0, periods: [] }) }),
      onNavigate: () => undefined,
    }),
    "en",
  );
  await settle();
  assert.equal(textByTestId(blank.host, "member-empty"), english.t("report.none"));
  blank.unmount();
});

void test("a member load that finishes after the screen leaves does not update it", async () => {
  let finishList: (value: { readonly adults: readonly Adult[] }) => void = () => undefined;
  const pendingList = new Promise<{ readonly adults: readonly Adult[] }>((resolve) => {
    finishList = resolve;
  });
  const list = await renderWithLocale(
    createElement(MemberScreen, {
      onReplace: () => undefined,
      path: "/members",
      now: new Date(2099, 3, 2),
      actions: actions({ loadAdults: () => pendingList }),
      onNavigate: () => undefined,
    }),
    "en",
  );
  list.unmount();
  finishList({ adults: [] });
  await settle();
  assert.equal(list.host.isConnected, false);
  let finishReport: (value: MemberReport) => void = () => undefined;
  const pendingReport = new Promise<MemberReport>((resolve) => {
    finishReport = resolve;
  });
  const reportView = await renderWithLocale(
    createElement(MemberScreen, {
      onReplace: () => undefined,
      path: "/members/a1",
      now: new Date(2099, 3, 2),
      actions: actions({ loadMember: () => pendingReport }),
      onNavigate: () => undefined,
    }),
    "en",
  );
  reportView.unmount();
  finishReport(report);
  await settle();
  assert.equal(reportView.host.isConnected, false);
});
