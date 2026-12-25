import assert from "node:assert/strict";
import { test } from "node:test";

import { act, createElement } from "react";

import { refused, type Failure } from "../api/outcome.ts";
import type { LedgerActions } from "../api/ledger.ts";
import type { AllocationSave } from "../domain/txnDraft.ts";
import { formatMinor } from "../domain/format.ts";
import { takeProposal } from "../domain/workbench.ts";
import type { TxnCatalog, TxnDetail, TxnPage } from "../domain/txnRead.ts";
import { createI18n } from "../i18n/index.ts";
import { renderWithLocale, textByTestId } from "../test/render.tsx";
import { allByRole, byRole } from "../test/roles.ts";
import { TxnScreen } from "./TxnScreen.tsx";

const catalog: TxnCatalog = {
  accounts: [{ id: "acc", name: "Conta" }],
  scopes: [
    { id: "s1", code: "conjunta", label: { pt: "Conjunta", en: "Joint" } },
    { id: "s2", code: "pessoal", label: { pt: "Pessoal", en: "Personal" } },
  ],
  categories: [{ id: "c1", code: "varias", label: { pt: "Várias", en: "Other" } }],
  tags: [{ id: "t1", name: "viagemteste" }],
};

const page: TxnPage = {
  items: [{
    id: "line-1",
    accountId: "acc",
    valueDate: "2024-01-02",
    merchantKey: "LOJA CASA",
    txnType: "expense",
    amountMinor: -1000,
    currency: "EUR",
    confirmedAt: "2024-01-03T00:00:00",
  }],
  nextCursor: null,
};

function detail(subcategoryId: string | null = null): TxnDetail {
  return {
    id: "line-1",
    accountId: "acc",
    valueDate: "2024-01-02",
    merchantKey: "LOJA CASA",
    txnType: "expense",
    amountMinor: -1000,
    currency: "EUR",
    confirmedAt: "2024-01-03T00:00:00",
    bookingDate: "2024-01-02",
    description: "COMPRA LOJA CASA",
    confirmedBy: "user-1",
    allocations: [{
      id: "part-1",
      amountMinor: -1000,
      scopeId: "s1",
      categoryId: "c1",
      subcategoryId,
      note: "",
      source: "rule",
      tagIds: [],
    }],
    links: [{ id: "link-1", linkType: "fx_fee" }],
    audit: [{ id: "1", at: "2024-01-03T00:00:00", action: "confirm" }],
  };
}

function actions(overrides: Partial<LedgerActions> = {}): LedgerActions {
  return {
    load: () => Promise.resolve({ catalog, page }),
    detail: () => Promise.resolve(detail()),
    save: () => Promise.resolve(detail()),
    explain: () => Promise.resolve({
      trace: {
        step: "none",
        linker: "",
        ruleId: null,
        version: null,
        tagRuleIds: [],
        tags: [],
        matched: 0,
        failed: [],
        inactive: [],
        historyCount: null,
        historyShare: null,
        scopes: [],
        labels: [],
        stale: false,
        actionType: "",
      },
      override: false,
    }),
    prefill: () => Promise.resolve(refused(409, "not_found")),
    ...overrides,
  };
}

async function settle(): Promise<void> {
  await act(async () => {
    await Promise.resolve();
  });
}

function press(host: ParentNode, testId: string): void {
  const node = host.querySelector(`[data-testid='${testId}']`);
  assert.ok(node instanceof HTMLButtonElement);
  act(() => {
    node.click();
  });
}

function submit(host: ParentNode): void {
  const form = host.querySelector("[data-testid='txn-split']");
  assert.ok(form instanceof HTMLFormElement);
  act(() => {
    form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
  });
}

function typeText(field: HTMLInputElement, value: string): void {
  act(() => {
    Reflect.set(HTMLInputElement.prototype, "value", value, field);
    field.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

function typeAmount(host: ParentNode, testId: string, minor: number): void {
  const field = host.querySelector(`[data-testid='${testId}']`);
  assert.ok(field instanceof HTMLInputElement);
  typeText(field, formatMinor(minor, "pt-PT"));
}

void test("the list waits, shows a line, and opens import when empty", async () => {
  let release: (value: { catalog: TxnCatalog; page: TxnPage } | Failure) => void = () => undefined;
  const pending = await renderWithLocale(
    createElement(TxnScreen, {
      path: "/transactions",
      actions: actions({ load: () => new Promise((done) => { release = done; }) }),
      onNavigate() { return undefined; },
    }),
    "pt-PT",
  );
  assert.equal(textByTestId(pending.host, "txn-loading").length > 0, true);
  pending.unmount();
  act(() => { release({ catalog, page }); });
  const paths: string[] = [];
  const view = await renderWithLocale(
    createElement(TxnScreen, {
      path: "/transactions",
      actions: actions(),
      onNavigate(path) { paths.push(path); },
    }),
    "en",
  );
  await settle();
  const english = await createI18n("en");
  assert.equal(textByTestId(view.host, "txn-open-line-1"), english.t("txn.open"));
  press(view.host, "txn-open-line-1");
  assert.deepEqual(paths, ["/transactions/line-1"]);
  view.unmount();
  const empty = await renderWithLocale(
    createElement(TxnScreen, {
      path: "/transactions?q=nada",
      actions: actions({ load: () => Promise.resolve({ catalog, page: { items: [], nextCursor: null } }) }),
      onNavigate(path) { paths.push(path); },
    }),
    "pt-PT",
  );
  await settle();
  const search = empty.host.querySelector("[data-testid='txn-search']");
  assert.ok(search instanceof HTMLInputElement);
  typeText(search, "loja");
  const form = search.form;
  assert.ok(form !== null);
  act(() => {
    form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
  });
  press(empty.host, "txn-empty");
  assert.equal(paths.at(-1), "/import");
  empty.unmount();
});

void test("a refused list can be retried and a drawer saves an equal split", async () => {
  let calls = 0;
  const saved: AllocationSave[] = [];
  const view = await renderWithLocale(
    createElement(TxnScreen, {
      path: "/transactions/line-1",
      actions: actions({
        load: () => {
          calls += 1;
          return Promise.resolve(calls === 1 ? refused(409, "not_found") : { catalog, page });
        },
        save: (id, body) => {
          assert.equal(id, "line-1");
          saved.push(body);
          return Promise.resolve(detail());
        },
      }),
      onNavigate() { return undefined; },
    }),
    "pt-PT",
  );
  await settle();
  const instance = await createI18n("pt-PT");
  assert.equal(textByTestId(view.host, "txn-error"), instance.t("errors:not_found"));
  press(view.host, "txn-retry");
  await settle();
  await settle();
  assert.equal(textByTestId(view.host, "txn-description"), "COMPRA LOJA CASA");
  assert.equal(textByTestId(view.host, "txn-links"), "1");
  press(view.host, "txn-equal");
  submit(view.host);
  await settle();
  assert.equal(saved.length, 1);
  assert.equal(saved[0]?.ok, true);
  const category = view.host.querySelector("[data-testid='txn-category-part-1']");
  assert.ok(category instanceof HTMLSelectElement);
  act(() => {
    category.value = "";
    category.dispatchEvent(new Event("change", { bubbles: true }));
  });
  assert.equal(textByTestId(view.host, "txn-catalog"), instance.t("txn.catalog"));
  act(() => {
    category.value = "c1";
    category.dispatchEvent(new Event("change", { bubbles: true }));
  });
  press(view.host, "txn-add");
  press(view.host, "txn-remove-p1");
  press(view.host, "txn-add");
  press(view.host, "txn-percent");
  const percent = view.host.querySelector("[data-testid='txn-percent-part-1']");
  assert.ok(percent instanceof HTMLInputElement);
  typeText(percent, "40");
  const rest = view.host.querySelector("[data-testid='txn-percent-p2']");
  assert.ok(rest instanceof HTMLInputElement);
  typeText(rest, "60");
  const note = view.host.querySelector("[data-testid='txn-note-part-1']");
  assert.ok(note instanceof HTMLInputElement);
  typeText(note, "Nota teste");
  press(view.host, "txn-apply-percent");
  const scope = view.host.querySelector("[data-testid='txn-scope-part-1']");
  assert.ok(scope instanceof HTMLSelectElement);
  act(() => {
    scope.value = "s2";
    scope.dispatchEvent(new Event("change", { bubbles: true }));
  });
  submit(view.host);
  assert.equal(textByTestId(view.host, "txn-confirm-scope"), instance.t("txn.confirm_scope"));
  submit(view.host);
  await settle();
  assert.equal(saved.length, 2);
  view.unmount();
});

void test("a subcategory blocks the save and a bad amount shows the sign", async () => {
  const view = await renderWithLocale(
    createElement(TxnScreen, {
      path: "/transactions/line-1",
      actions: actions({
        detail: () => Promise.resolve(detail("sub")),
        load: () => Promise.resolve(refused(409, "invalid_body")),
      }),
      onNavigate() { return undefined; },
    }),
    "en",
  );
  await settle();
  const english = await createI18n("en");
  assert.equal(textByTestId(view.host, "txn-error"), english.t("errors:invalid_body"));
  view.unmount();
  const held = await renderWithLocale(
    createElement(TxnScreen, {
      path: "/transactions/line-1",
      actions: actions({ detail: () => Promise.resolve(detail("sub")) }),
      onNavigate() { return undefined; },
    }),
    "pt-PT",
  );
  await settle();
  const instance = await createI18n("pt-PT");
  assert.equal(textByTestId(held.host, "txn-hold"), instance.t("txn.hold"));
  const save = held.host.querySelector("[data-testid='txn-save']");
  assert.ok(save instanceof HTMLButtonElement);
  assert.equal(save.disabled, true);
  held.unmount();
  const paths: string[] = [];
  const signed = await renderWithLocale(
    createElement(TxnScreen, {
      path: "/transactions/line-1",
      actions: actions({
        save: () => Promise.resolve(refused(409, "attestation_mismatch")),
      }),
      onNavigate(path) { paths.push(path); },
    }),
    "pt-PT",
  );
  await settle();
  submit(signed.host);
  await settle();
  assert.equal(textByTestId(signed.host, "txn-notice"), instance.t("errors:attestation_mismatch"));
  press(signed.host, "txn-add");
  typeAmount(signed.host, "txn-amount-part-1", -2000);
  typeAmount(signed.host, "txn-amount-p1", 1000);
  assert.equal(textByTestId(signed.host, "txn-sign"), instance.t("txn.sign"));
  press(signed.host, "txn-back");
  assert.deepEqual(paths, ["/transactions"]);
  signed.unmount();
});

void test("a detail stays loading until the line arrives", async () => {
  let release: (value: TxnDetail | Failure) => void = () => undefined;
  const view = await renderWithLocale(
    createElement(TxnScreen, {
      path: "/transactions/line-1",
      actions: actions({ detail: () => new Promise((done) => { release = done; }) }),
      onNavigate() { return undefined; },
    }),
    "pt-PT",
  );
  await settle();
  assert.equal(textByTestId(view.host, "txn-loading").length > 0, true);
  act(() => { release(refused(409, "not_found")); });
  await settle();
  const instance = await createI18n("pt-PT");
  assert.equal(textByTestId(view.host, "txn-error"), instance.t("errors:not_found"));
  view.unmount();
  const late = await renderWithLocale(
    createElement(TxnScreen, {
      path: "/transactions/line-1",
      actions: actions({ detail: () => new Promise((done) => { release = done; }) }),
      onNavigate() { return undefined; },
    }),
    "en",
  );
  await settle();
  late.unmount();
  act(() => { release(detail()); });
});

void test("the drawer explains a rule and opens a prefilled editor", async () => {
  const visited: string[] = [];
  const view = await renderWithLocale(createElement(TxnScreen, {
    path: "/transactions/line-1",
    actions: actions({
      explain: () => Promise.resolve({
        trace: {
          step: "rule",
          linker: "",
          ruleId: "r1",
          version: 2,
          tagRuleIds: ["r2"],
          tags: ["viagemteste"],
          matched: 1,
          failed: ["/match"],
          inactive: [{ id: "r3", name: "Regra teste", archived: true }],
          historyCount: 4,
          historyShare: 95,
          scopes: [{ code: "conjunta", percent: 80 }],
          labels: [{ code: "varias", percent: 20 }],
          stale: true,
          actionType: "classify",
        },
        override: true,
      }),
      prefill: () => Promise.resolve({
        draft: {
          match: { all: [{ field: "merchant", op: "equals", value: "LOJA CASA" }] },
          action: { type: "classify", scope_code: "conjunta", category_code: "varias", tags: [] },
        },
      }),
    }),
    onNavigate(path) { visited.push(path); },
  }), "pt-PT");
  await settle();
  assert.equal(textByTestId(view.host, "txn-explain-step").length > 0, true);
  assert.equal(textByTestId(view.host, "txn-explain-override").length > 0, true);
  assert.equal(textByTestId(view.host, "txn-explain-stale").length > 0, true);
  assert.equal(textByTestId(view.host, "txn-explain-history").includes("95"), true);
  press(view.host, "txn-explain-rule");
  assert.equal(visited[0], "/rules/r1");
  press(view.host, "txn-explain-tag-r2");
  assert.equal(visited[1], "/rules/r2");
  press(view.host, "txn-create-rule");
  await settle();
  const held = takeProposal();
  assert.ok(held !== null && typeof held === "object" && "match" in held);
  view.unmount();
});

void test("a refused explanation stays on the drawer", async () => {
  const view = await renderWithLocale(createElement(TxnScreen, {
    path: "/transactions/line-1",
    actions: actions({
      explain: () => Promise.resolve(refused(409, "not_found")),
      prefill: () => Promise.resolve(refused(409, "not_found")),
    }),
    onNavigate() { return undefined; },
  }), "pt-PT");
  await settle();
  const instance = await createI18n("pt-PT");
  assert.equal(textByTestId(view.host, "txn-explain-error"), instance.t("errors:not_found"));
  press(view.host, "txn-create-rule");
  await settle();
  assert.equal(textByTestId(view.host, "txn-explain-prefill"), instance.t("errors:not_found"));
  view.unmount();
});

void test("percents on the screen that were not applied are not saved as the old amounts", async () => {
  const saved: AllocationSave[] = [];
  const view = await renderWithLocale(
    createElement(TxnScreen, {
      path: "/transactions/line-1",
      actions: actions({
        save: (_id, body) => {
          saved.push(body);
          return Promise.resolve(detail());
        },
      }),
      onNavigate() { return undefined; },
    }),
    "en",
  );
  await settle();
  await settle();
  const instance = await createI18n("en");
  press(view.host, "txn-add");
  press(view.host, "txn-percent");
  const save = view.host.querySelector("[data-testid='txn-save']");
  assert.ok(save instanceof HTMLButtonElement);
  assert.equal(save.disabled, true);
  assert.equal(textByTestId(view.host, "txn-unapplied"), instance.t("txn.unapplied"));
  submit(view.host);
  await settle();
  assert.equal(saved.length, 0);
  press(view.host, "txn-apply-percent");
  submit(view.host);
  await settle();
  assert.equal(saved.length, 1);
  view.unmount();
});

void test("every field of a part has a name, and every column has a header", async () => {
  const line = await renderWithLocale(
    createElement(TxnScreen, { path: "/transactions/line-1", actions: actions(), onNavigate() { return undefined; } }),
    "en",
  );
  await settle();
  press(line.host, "txn-percent");
  assert.equal(byRole(line.host, "textbox", "Amount").getAttribute("inputmode"), "decimal");
  for (const [role, name] of [["combobox", "Scope"], ["combobox", "Category"], ["textbox", "Share, %"], ["textbox", "Note"]] as const) {
    byRole(line.host, role, name);
  }
  line.unmount();
  const list = await renderWithLocale(
    createElement(TxnScreen, { path: "/transactions", actions: actions(), onNavigate() { return undefined; } }),
    "en",
  );
  await settle();
  const [head, row] = allByRole(list.host, "row");
  assert.ok(head !== undefined && row !== undefined);
  assert.deepEqual([...head.children].map((cell) => cell.textContent), ["Value date", "Account", "Merchant", "Amount", "Details"]);
  assert.equal(row.children.length, head.children.length);
  list.unmount();
});
