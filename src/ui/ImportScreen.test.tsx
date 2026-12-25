import assert from "node:assert/strict";
import { test } from "node:test";

import { act, createElement } from "react";

import { refused } from "../api/outcome.ts";
import { MAX_UPLOAD_BYTES, type ImportCatalog } from "../domain/importWizard.ts";
import { createI18n } from "../i18n/index.ts";
import { renderWithLocale, textByTestId } from "../test/render.tsx";
import { ImportScreen, type ImportActions } from "./ImportScreen.tsx";

const accountCatalog: ImportCatalog = {
  accounts: [{ id: "acc", name: "Conta" }],
  profiles: [],
  history: [],
};

function actions(overrides: Partial<ImportActions> = {}): ImportActions {
  return {
    load: () => Promise.resolve(accountCatalog),
    upload: () => Promise.resolve(refused(409, "not_found")),
    saveProfile: () => Promise.resolve(refused(409, "conflict")),
    revert: () => Promise.resolve({ unlinked: 0, reopened: 0 }),
    ...overrides,
  };
}

async function settle(): Promise<void> {
  await act(async () => {
    await Promise.resolve();
  });
}

async function shown(path: string, catalogActions: ImportActions) {
  const view = await renderWithLocale(
    createElement(ImportScreen, {
      path,
      actions: catalogActions,
      onNavigate() { return undefined; },
    }),
    "pt-PT",
  );
  await settle();
  return view;
}

function inputOf(host: ParentNode, testId: string): HTMLInputElement {
  const node = host.querySelector(`[data-testid='${testId}']`);
  assert.ok(node instanceof HTMLInputElement);
  return node;
}

function pick(host: ParentNode, name: string, size: number): void {
  const input = inputOf(host, "import-file");
  const file = new File([new Uint8Array(size)], name);
  Object.defineProperty(input, "files", {
    configurable: true,
    value: { length: 1, item: (index: number) => (index === 0 ? file : null) },
  });
  act(() => {
    input.dispatchEvent(new Event("change", { bubbles: true }));
  });
}

function clearFile(host: ParentNode): void {
  const input = inputOf(host, "import-file");
  Object.defineProperty(input, "files", {
    configurable: true,
    value: { length: 0, item: () => null },
  });
  act(() => {
    input.dispatchEvent(new Event("change", { bubbles: true }));
  });
}

function choose(host: ParentNode, testId: string, value: string): void {
  const node = host.querySelector(`[data-testid='${testId}']`);
  assert.ok(node instanceof HTMLSelectElement);
  act(() => {
    node.value = value;
    node.dispatchEvent(new Event("change", { bubbles: true }));
  });
}

function press(host: ParentNode, testId: string): void {
  const node = host.querySelector(`[data-testid='${testId}']`);
  assert.ok(node instanceof HTMLButtonElement);
  act(() => {
    node.click();
  });
}

void test("the form waits for the catalog and names its fields", async () => {
  let release: (value: ImportCatalog) => void = () => undefined;
  const pending = await renderWithLocale(
    createElement(ImportScreen, {
      path: "/import",
      actions: actions({ load: () => new Promise((done) => { release = done; }) }),
      onNavigate() { return undefined; },
    }),
    "en",
  );
  assert.equal(textByTestId(pending.host, "import-loading").length > 0, true);
  pending.unmount();
  act(() => { release(accountCatalog); });
  for (const locale of ["pt-PT", "en"] as const) {
    const instance = await createI18n(locale);
    const view = await renderWithLocale(
      createElement(ImportScreen, {
        path: "/import",
        actions: actions(),
        onNavigate(path) { assert.equal(path, "/import/history"); },
      }),
      locale,
    );
    await settle();
    assert.equal(textByTestId(view.host, "import-file").length, 0);
    const label = view.host.querySelector("label span");
    assert.equal(label?.textContent, instance.t("import.file"));
    const link = view.host.querySelector("[data-testid='import-history-link']");
    assert.ok(link instanceof HTMLAnchorElement);
    act(() => { link.click(); });
    view.unmount();
  }
});

void test("a refused file shows a local notice and a csv without a profile opens mapping", async () => {
  const view = await shown("/import", actions());
  pick(view.host, "notes.txt", 4);
  const kind = await createI18n("pt-PT");
  assert.equal(textByTestId(view.host, "import-notice"), kind.t("import.kind"));
  pick(view.host, "mov.csv", MAX_UPLOAD_BYTES + 1);
  assert.equal(textByTestId(view.host, "import-notice"), kind.t("import.too_large"));
  clearFile(view.host);
  assert.equal(textByTestId(view.host, "import-notice"), kind.t("import.kind"));
  pick(view.host, "mov.csv", 8);
  press(view.host, "import-map");
  assert.equal(textByTestId(view.host, "import-save-profile"), kind.t("import.save_profile"));
  press(view.host, "import-back");
  assert.ok(view.host.querySelector("[data-testid='import-file']"));
  view.unmount();
});

void test("saving a mapping returns to upload and a failure stays visible", async () => {
  const view = await shown("/import", actions({
    saveProfile: () => Promise.resolve({ id: "p1" }),
  }));
  pick(view.host, "mov.csv", 8);
  choose(view.host, "import-account", "acc");
  press(view.host, "import-map");
  const date = inputOf(view.host, "import-date");
  act(() => {
    date.value = "data";
    date.dispatchEvent(new window.Event("change", { bubbles: true }));
  });
  choose(view.host, "import-decimal", "dot");
  press(view.host, "import-save-profile");
  await settle();
  assert.equal(textByTestId(view.host, "import-upload").length > 0, true);
  view.unmount();
  const failed = await shown("/import", actions());
  pick(failed.host, "mov.csv", 8);
  press(failed.host, "import-map");
  press(failed.host, "import-save-profile");
  await settle();
  const instance = await createI18n("pt-PT");
  assert.equal(textByTestId(failed.host, "import-failure"), instance.t("errors:conflict"));
  failed.unmount();
});

void test("upload shows the staged counts and review does not register", async () => {
  const paths: string[] = [];
  const view = await shown("/import", actions({
    load: () => Promise.resolve({
      accounts: accountCatalog.accounts,
      profiles: [{ id: "p1", name: "CSV" }],
      history: [],
    }),
    upload: () => Promise.resolve({ batchId: "b1", pending: 2, skipped: 1, possibleDuplicates: 0 }),
  }));
  choose(view.host, "import-profile", "p1");
  pick(view.host, "mov.pdf", 8);
  choose(view.host, "import-account", "acc");
  press(view.host, "import-upload");
  await settle();
  const instance = await createI18n("pt-PT");
  assert.equal(textByTestId(view.host, "import-not-registered"), instance.t("import.not_registered"));
  assert.equal(textByTestId(view.host, "import-pending"), instance.t("import.pending", { count: 2 }));
  view.unmount();
  const again = await shown("/import", actions({
    load: () => Promise.resolve({
      accounts: accountCatalog.accounts,
      profiles: [{ id: "p1", name: "CSV" }],
      history: [],
    }),
    upload: () => Promise.resolve(refused(409, "not_found")),
  }));
  pick(again.host, "mov.pdf", 8);
  choose(again.host, "import-account", "acc");
  press(again.host, "import-upload");
  await settle();
  assert.equal(textByTestId(again.host, "import-failure"), instance.t("errors:not_found"));
  again.unmount();
  const navigating = await renderWithLocale(
    createElement(ImportScreen, {
      path: "/import",
      actions: actions({
        load: () => Promise.resolve({
          accounts: accountCatalog.accounts,
          profiles: [{ id: "p1", name: "CSV" }],
          history: [],
        }),
        upload: () => Promise.resolve({ batchId: "b1", pending: 1, skipped: 0, possibleDuplicates: 3 }),
      }),
      onNavigate(path) { paths.push(path); },
    }),
    "pt-PT",
  );
  await settle();
  pick(navigating.host, "mov.pdf", 8);
  choose(navigating.host, "import-account", "acc");
  press(navigating.host, "import-upload");
  await settle();
  press(navigating.host, "import-review");
  press(navigating.host, "import-later");
  assert.deepEqual(paths, ["/review?batch=b1", "/import/history"]);
  navigating.unmount();
});

void test("history lists a batch and revert reports a refusal", async () => {
  const row = {
    id: "b1",
    fileName: "mov.csv",
    accountName: "Conta",
    status: "open",
    pending: 1,
    lines: 1,
    createdAt: "2024-01-02",
  };
  const paths: string[] = [];
  let reverted = 0;
  const view = await renderWithLocale(
    createElement(ImportScreen, {
      path: "/import/history",
      actions: actions({
        load: () => Promise.resolve({ accounts: [], profiles: [], history: [row] }),
        revert: () => {
          reverted += 1;
          return Promise.resolve(reverted === 1 ? refused(409, "conflict") : { unlinked: 0, reopened: 0 });
        },
      }),
      onNavigate(path) { paths.push(path); },
    }),
    "pt-PT",
  );
  await settle();
  assert.equal(textByTestId(view.host, "import-history-notice"), "");
  press(view.host, "import-continue-b1");
  assert.deepEqual(paths, ["/review?batch=b1"]);
  press(view.host, "import-revert-b1");
  press(view.host, "import-revert-confirm-b1");
  await settle();
  const instance = await createI18n("pt-PT");
  assert.equal(textByTestId(view.host, "import-history-notice"), instance.t("errors:conflict"));
  press(view.host, "import-revert-b1");
  press(view.host, "import-revert-confirm-b1");
  await settle();
  assert.equal(textByTestId(view.host, "import-history-notice"), "");
  view.unmount();
  const empty = await renderWithLocale(
    createElement(ImportScreen, {
      path: "/import/history",
      actions: actions({ load: () => Promise.resolve({ accounts: [], profiles: [], history: [] }) }),
      onNavigate(path) { paths.push(path); },
    }),
    "en",
  );
  await settle();
  const english = await createI18n("en");
  assert.equal(textByTestId(empty.host, "import-empty"), english.t("import.empty"));
  empty.unmount();
});

void test("a busy upload waits for Retry-After, offers Retry, and does not repeat itself", async (t) => {
  let uploads = 0;
  const view = await shown("/import", actions({
    load: () => Promise.resolve({ accounts: accountCatalog.accounts, profiles: [{ id: "p1", name: "CSV" }], history: [] }),
    upload: () => {
      uploads += 1;
      return Promise.resolve({ ...refused(503, "busy"), retryAfter: 10 });
    },
  }));
  pick(view.host, "mov.pdf", 8);
  choose(view.host, "import-account", "acc");
  t.mock.timers.enable({ apis: ["setTimeout"] });
  press(view.host, "import-upload");
  await settle();
  const retry = () => view.host.querySelector<HTMLButtonElement>("[data-testid='import-retry']");
  assert.equal(textByTestId(view.host, "import-failure").includes("10 s"), true);
  assert.equal(retry()?.getAttribute("aria-disabled"), "true");
  press(view.host, "import-retry");
  assert.equal(uploads, 1);
  act(() => { t.mock.timers.tick(10_000); });
  assert.equal(retry()?.getAttribute("aria-disabled"), null);
  assert.equal(uploads, 1);
  press(view.host, "import-retry");
  await settle();
  assert.equal(uploads, 2);
  view.unmount();
});

void test("a revert says which links it removed and which lines it reopened", async () => {
  const row = { id: "b1", fileName: "mov.csv", accountName: "Conta", status: "staged", pending: 1, lines: 1, createdAt: "2024-01-02" };
  const answers = [{ unlinked: 2, reopened: 0 }, { unlinked: 0, reopened: 3 }];
  const view = await shown("/import/history", actions({
    load: () => Promise.resolve({ accounts: [], profiles: [], history: [row] }),
    revert: () => Promise.resolve(answers.shift() ?? { unlinked: 0, reopened: 0 }),
  }));
  const instance = await createI18n("pt-PT");
  const revert = async () => {
    press(view.host, "import-revert-b1");
    press(view.host, "import-revert-confirm-b1");
    await settle();
  };
  await revert();
  assert.equal(textByTestId(view.host, "import-unlinked"), instance.t("import.unlinked", { count: 2 }));
  assert.equal(view.host.querySelector("[data-testid='import-reopened']"), null);
  await revert();
  assert.equal(textByTestId(view.host, "import-reopened"), instance.t("import.reopened", { count: 3 }));
  assert.equal(view.host.querySelector("[data-testid='import-unlinked']"), null);
  view.unmount();
});
