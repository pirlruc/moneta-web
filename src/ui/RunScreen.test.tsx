import assert from "node:assert/strict";
import { test } from "node:test";

import { act, createElement, useState } from "react";

import { refused } from "../api/outcome.ts";
import type { RunActions, RunPage } from "../api/reclassify.ts";
import type { DiffRow } from "../domain/reclassify.ts";
import { renderWithLocale, textByTestId } from "../test/render.tsx";
import { RunScreen } from "./RunScreen.tsx";
import { TxnScreen } from "./TxnScreen.tsx";
import type { LedgerActions } from "../api/ledger.ts";
import type { TxnCatalog, TxnPage } from "../domain/txnRead.ts";

const SCOPE = "11111111-1111-1111-1111-111111111111";
const LABEL = "22222222-2222-2222-2222-222222222222";

const scope: DiffRow = {
  txnId: SCOPE,
  before: [{ scope: "conjunta", category: "varias", amount: -100 }],
  after: [{ scope: "isolada", category: "varias", amount: -100 }],
  scopeChange: true,
  applied: false,
};

const label: DiffRow = {
  txnId: LABEL,
  before: [{ scope: "conjunta", category: "casa", amount: -50 }],
  after: [{ scope: "conjunta", category: "varias", amount: -50 }],
  scopeChange: false,
  applied: false,
};

function page(status = "previewed"): RunPage {
  return {
    run: { id: "r1", status, hash: "abc", wouldChange: 2, scopeChanges: 1, unchanged: 0, skippedManual: 0, skippedLinked: 0 },
    rows: [scope, label],
    scopes: [{ id: "s1", code: "conjunta" }, { id: "s2", code: "isolada" }],
    accounts: [{ id: "a1", name: "Caixa teste" }],
    complete: true,
  };
}

function actions(over: Partial<RunActions> = {}): RunActions {
  return {
    preview: () => Promise.resolve({ id: "r2" }),
    load: () => Promise.resolve(page()),
    apply: () => Promise.resolve({ status: "applying", written: 1, jobId: "j1" }),
    revert: () => Promise.resolve({ reverted: 1, skipped: 0 }),
    ...over,
  };
}

async function settle(): Promise<void> {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
}

function hashOf(value: unknown): string {
  if (typeof value !== "object" || value === null || !("hash" in value)) {
    return "";
  }
  return typeof value.hash === "string" ? value.hash : "";
}

function press(host: ParentNode, testId: string): void {
  const node = host.querySelector(`[data-testid='${testId}']`);
  assert.ok(node instanceof HTMLElement);
  act(() => { node.click(); });
}

function typeText(host: ParentNode, testId: string, value: string): void {
  const field = host.querySelector(`[data-testid='${testId}']`);
  assert.ok(field instanceof HTMLInputElement);
  act(() => {
    Reflect.set(HTMLInputElement.prototype, "value", value, field);
    field.dispatchEvent(new Event("input", { bubbles: true }));
    field.dispatchEvent(new Event("change", { bubbles: true }));
  });
}

void test("a scope change is confirmed and a category change is applied", async () => {
  const sent: unknown[] = [];
  const view = await renderWithLocale(createElement(RunScreen, {
    path: "/rules/runs/r1?from=2099-01-01&to=2099-03-31&manual=0",
    onNavigate: () => undefined,
    actions: actions({
      apply: (_id, hash, body) => {
        sent.push({ hash, body });
        return Promise.resolve({ status: "applied", written: 1, jobId: "" });
      },
    }),
  }), "pt-PT");
  await settle();
  assert.equal(textByTestId(view.host, "run-would").includes("2"), true);
  press(view.host, `run-tick-${SCOPE}`);
  press(view.host, "run-apply");
  await settle();
  assert.equal(textByTestId(view.host, "run-attest").length > 0, true);
  press(view.host, "run-confirm");
  await settle();
  assert.equal(hashOf(sent[0]), "abc");
  press(view.host, `run-tick-${SCOPE}`);
  press(view.host, "run-labels");
  press(view.host, "run-apply");
  await settle();
  assert.equal(sent.length, 2);
  view.unmount();
});

void test("a stale preview can be opened again and an applied one can be undone", async () => {
  const visited: string[] = [];
  const stale = await renderWithLocale(createElement(RunScreen, {
    path: "/rules/runs/r1?from=2099-01-01&to=2099-03-31&manual=1",
    onNavigate: (path) => { visited.push(path); },
    actions: actions({ apply: () => Promise.resolve(refused(409, "preview_stale")) }),
  }), "pt-PT");
  await settle();
  typeText(stale.host, "run-typed", "2");
  press(stale.host, "run-labels");
  press(stale.host, "run-apply");
  await settle();
  assert.equal(textByTestId(stale.host, "run-stale").length > 0, true);
  press(stale.host, "run-again");
  await settle();
  assert.equal(visited[0]?.includes("/rules/runs/r2"), true);
  stale.unmount();
  const applied = await renderWithLocale(createElement(RunScreen, {
    path: "/rules/runs/r1",
    onNavigate: () => undefined,
    actions: actions({ load: () => Promise.resolve(page("applied")) }),
  }), "pt-PT");
  await settle();
  press(applied.host, "run-revert");
  await settle();
  assert.equal(textByTestId(applied.host, "run-reverted").includes("1"), true);
  applied.unmount();
});

void test("applying reloads and a missing preview can be retried", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  let loads = 0;
  const view = await renderWithLocale(createElement(RunScreen, {
    path: "/rules/runs/r1",
    onNavigate: () => undefined,
    actions: actions({
      load: () => {
        loads += 1;
        return Promise.resolve(page(loads === 1 ? "applying" : "applied"));
      },
    }),
  }), "pt-PT");
  await settle();
  assert.equal(textByTestId(view.host, "run-status").length > 0, true);
  await act(async () => { t.mock.timers.tick(2000); await Promise.resolve(); });
  await settle();
  assert.equal(loads >= 2, true);
  view.unmount();
  let fail = true;
  const missing = await renderWithLocale(createElement(RunScreen, {
    path: "/rules/runs/r1",
    onNavigate: () => undefined,
    actions: actions({
      load: () => Promise.resolve(fail ? refused(409, "not_found") : page()),
    }),
  }), "pt-PT");
  await settle();
  assert.equal(textByTestId(missing.host, "run-error").length > 0, true);
  fail = false;
  press(missing.host, "run-retry");
  await settle();
  assert.equal(textByTestId(missing.host, "run-page").length > 0, true);
  missing.unmount();
});

const catalog: TxnCatalog = {
  accounts: [{ id: "a1", name: "Caixa teste" }],
  scopes: [],
  categories: [],
  tags: [],
};

const ledger: TxnPage = { items: [], nextCursor: null };

function ledgerActions(): LedgerActions {
  return {
    load: () => Promise.resolve({ catalog, page: ledger }),
    detail: () => Promise.resolve(refused(409, "not_found")),
    save: () => Promise.resolve(refused(409, "not_found")),
    explain: () => Promise.resolve(refused(409, "not_found")),
    prefill: () => Promise.resolve(refused(409, "not_found")),
  };
}

void test("an unknown scope blocks apply and a refused undo stays on the page", async () => {
  const blocked = await renderWithLocale(createElement(RunScreen, {
    path: "/rules/runs/r1?from=2099-01-01&to=2099-03-31&manual=0",
    onNavigate: () => undefined,
    actions: actions({ load: () => Promise.resolve({ ...page(), scopes: [] }) }),
  }), "pt-PT");
  await settle();
  press(blocked.host, `run-tick-${SCOPE}`);
  press(blocked.host, "run-apply");
  await settle();
  assert.equal(textByTestId(blocked.host, "run-error").length > 0, true);
  blocked.unmount();
  const undone = await renderWithLocale(createElement(RunScreen, {
    path: "/rules/runs/r1",
    onNavigate: () => undefined,
    actions: actions({ load: () => Promise.resolve(page("applied")), revert: () => Promise.resolve(refused(409, "preview_stale")) }),
  }), "pt-PT");
  await settle();
  press(undone.host, "run-revert");
  await settle();
  assert.equal(textByTestId(undone.host, "run-error").length > 0, true);
  undone.unmount();
});

void test("a stale status and a refused new preview stay visible", async () => {
  const named = await renderWithLocale(createElement(RunScreen, {
    path: "/rules/runs/r1",
    onNavigate: () => undefined,
    actions: actions({ load: () => Promise.resolve(page("stale")) }),
  }), "pt-PT");
  await settle();
  assert.equal(textByTestId(named.host, "run-status").length > 0, true);
  named.unmount();
  const stale = await renderWithLocale(createElement(RunScreen, {
    path: "/rules/runs/r1?from=2099-01-01&to=2099-03-31&manual=0",
    onNavigate: () => undefined,
    actions: actions({
      apply: () => Promise.resolve(refused(409, "preview_stale")),
      preview: () => Promise.resolve(refused(409, "rule_invalid")),
    }),
  }), "pt-PT");
  await settle();
  press(stale.host, "run-labels");
  press(stale.host, "run-apply");
  await settle();
  press(stale.host, "run-again");
  await settle();
  assert.equal(textByTestId(stale.host, "run-again-error").length > 0, true);
  stale.unmount();
  const reverted = await renderWithLocale(createElement(RunScreen, {
    path: "/rules/runs/r1",
    onNavigate: () => undefined,
    actions: actions({ load: () => Promise.resolve(page("reverted")) }),
  }), "pt-PT");
  await settle();
  assert.equal(textByTestId(reverted.host, "run-status").length > 0, true);
  reverted.unmount();
});

void test("a list path is not a preview and a late page is ignored", async () => {
  const list = await renderWithLocale(createElement(RunScreen, {
    path: "/rules",
    onNavigate: () => undefined,
    actions: actions(),
  }), "pt-PT");
  assert.ok(list.host.querySelector("[data-testid='run-page']") === null);
  list.unmount();
  let release: (value: RunPage) => void = () => undefined;
  const pending = new Promise<RunPage>((resolve) => { release = resolve; });
  const late = await renderWithLocale(createElement(RunScreen, {
    path: "/rules/runs/r1",
    onNavigate: () => undefined,
    actions: actions({ load: () => pending }),
  }), "pt-PT");
  late.unmount();
  await act(async () => { release(page()); await Promise.resolve(); });
});

void test("movimentos opens a ruleset preview", async () => {
  const visited: string[] = [];
  const view = await renderWithLocale(createElement(TxnScreen, {
    path: "/transactions",
    actions: ledgerActions(),
    runs: actions(),
    onNavigate: (path) => { visited.push(path); },
  }), "pt-PT");
  await settle();
  press(view.host, "txn-reapply");
  typeText(view.host, "run-from", "2099-01-01");
  typeText(view.host, "run-to", "2099-03-31");
  press(view.host, "run-manual");
  press(view.host, "txn-reapply-go");
  await settle();
  assert.equal(visited[0]?.includes("manual=1"), true);
  view.unmount();
});

function Addressed({ start }: { readonly start: string }) {
  const [path, setPath] = useState(start);
  return createElement(RunScreen, {
    path,
    onNavigate: setPath,
    actions: actions({
      load: (id) => Promise.resolve({ ...page(), run: { ...page().run, id } }),
      apply: () => Promise.resolve(refused(409, "preview_stale")),
    }),
  });
}

void test("a replaced preview starts unticked, and the new-preview form lists the accounts", async () => {
  const view = await renderWithLocale(createElement(Addressed, { start: "/rules/runs/r1?from=2099-01-01&to=2099-03-31&manual=0&account=a1" }), "pt-PT");
  await settle();
  press(view.host, "run-labels");
  press(view.host, "run-apply");
  await settle();
  const account = view.host.querySelector<HTMLSelectElement>("[data-testid='run-account']");
  assert.equal(account?.value, "a1");
  assert.equal(account.selectedOptions[0]?.textContent, "Caixa teste");
  press(view.host, "run-again");
  await settle();
  await settle();
  assert.equal(view.host.querySelector<HTMLInputElement>("[data-testid='run-labels']")?.checked, false);
  view.unmount();
});
