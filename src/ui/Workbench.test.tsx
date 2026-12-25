import assert from "node:assert/strict";
import { test } from "node:test";

import { act, createElement } from "react";

import { refused, type Failure } from "../api/outcome.ts";
import type { BenchActions } from "../api/workbench.ts";
import { holdProposal } from "../domain/workbench.ts";
import type { EditorActions, EditorCatalog, TestReport } from "../api/ruleEditor.ts";
import { renderWithLocale, textByTestId } from "../test/render.tsx";
import { HistoryScreen } from "./HistoryScreen.tsx";
import { RuleEditor } from "./RuleEditor.tsx";
import { Workbench } from "./Workbench.tsx";

const catalog: EditorCatalog = {
  categories: [{ id: "varias", label: "Várias" }],
  scopes: [{ id: "conjunta", label: "Conjunta" }],
  tags: [],
  templates: [],
  accounts: [],
  groups: [],
};

const report: TestReport = { matched: 0, changes: 0, pending: 0, sample: [], adHocMatched: null };

function editorActions(): EditorActions {
  return {
    loadCatalog: () => Promise.resolve(catalog),
    loadRule: () => Promise.resolve(refused(409, "not_found")),
    createRule: () => Promise.resolve({ id: "r1", version: 1 }),
    saveRule: () => Promise.resolve({ id: "r1", version: 1 }),
    validateRule: () => Promise.resolve(null),
    testRule: () => Promise.resolve(report),
  };
}

function actions(over: Partial<BenchActions> = {}): BenchActions {
  return {
    suggestions: () => Promise.resolve({ items: [{ id: "s1", merchant: "LOJA CASA", sign: "debit", support: 12, shareBp: 9500 }], complete: true }),
    accept: () => Promise.resolve({ draft: { match: { all: [{ field: "merchant", op: "equals", value: "LOJA CASA" }, { field: "sign", op: "is", value: "debit" }] }, action: { type: "classify", scope_code: "conjunta", category_code: "varias", tags: [] } } }),
    dismiss: () => Promise.resolve({ status: "dismissed" }),
    findings: () => Promise.resolve({ items: [{ id: "f1", ruleId: "r1", code: "broad_match" }], complete: true }),
    lint: () => Promise.resolve({ jobId: "j1" }),
    aliases: () => Promise.resolve({ items: [{ id: "a1", pattern: "LOJA CASA*", regex: false, canonical: "LOJA CASA", priority: 1 }], complete: true }),
    createAlias: () => Promise.resolve({ id: "a2", pattern: "LOJA CASA*", regex: false, canonical: "LOJA CASA", priority: 1 }),
    deleteAlias: () => Promise.resolve({ ok: true }),
    exportRules: () => Promise.resolve({ format: "moneta-rules", schema_version: 1, exported_at: "2099-01-01", groups: [], rules: [], split_templates: [], merchant_aliases: [] }),
    importRules: () => Promise.resolve({ groups: [{ op: "create", name: "Grupo teste", source: "Grupo teste" }], rules: [], templates: [], aliases: [], errors: [] }),
    revisions: () => Promise.resolve({ items: [{ version: 1, note: "Nota teste", at: "2099-01-01", fields: ["name"] }] }),
    restore: () => Promise.resolve({ ok: true }),
    ...over,
  };
}

async function settle(): Promise<void> {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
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

void test("accepting a suggestion opens a prefilled rule", async () => {
  const visited: string[] = [];
  const view = await renderWithLocale(createElement(Workbench, {
    path: "/rules/suggestions",
    actions: actions(),
    onNavigate: (path) => { visited.push(path); },
  }), "pt-PT");
  await settle();
  assert.equal(textByTestId(view.host, "bench-suggestion-s1").includes("LOJA CASA"), true);
  press(view.host, "bench-accept-s1");
  await settle();
  assert.equal(visited[0], "/rules/new");
  view.unmount();
  const editor = await renderWithLocale(createElement(RuleEditor, {
    path: "/rules/new",
    actions: editorActions(),
    onNavigate: () => undefined,
  }), "pt-PT");
  await settle();
  const field = editor.host.querySelector("[data-testid='editor-value-n0']");
  assert.ok(field instanceof HTMLInputElement);
  assert.equal(field.value, "LOJA CASA");
  editor.unmount();
});

void test("a suggestion can be hidden and lint queues a job", async () => {
  let open = true;
  const suggestions = await renderWithLocale(createElement(Workbench, {
    path: "/rules/suggestions",
    actions: actions({
      suggestions: () => Promise.resolve(open ? { items: [{ id: "s1", merchant: "LOJA CASA", sign: "debit", support: 1, shareBp: 10000 }], complete: true } : { items: [], complete: true }),
      dismiss: () => { open = false; return Promise.resolve({ status: "dismissed" }); },
    }),
    onNavigate: () => undefined,
  }), "pt-PT");
  await settle();
  press(suggestions.host, "bench-never-s1");
  await settle();
  assert.equal(textByTestId(suggestions.host, "bench-empty").length > 0, true);
  suggestions.unmount();
  const diagnostics = await renderWithLocale(createElement(Workbench, {
    path: "/rules/diagnostics",
    actions: actions(),
    onNavigate: () => undefined,
  }), "pt-PT");
  await settle();
  press(diagnostics.host, "bench-lint");
  await settle();
  assert.equal(textByTestId(diagnostics.host, "bench-job").includes("j1"), true);
  diagnostics.unmount();
});

void test("an alias can be added and a document can be previewed", async () => {
  const merchants = await renderWithLocale(createElement(Workbench, {
    path: "/rules/merchants",
    actions: actions(),
    onNavigate: () => undefined,
  }), "pt-PT");
  await settle();
  typeText(merchants.host, "bench-pattern", "LOJA CASA*");
  typeText(merchants.host, "bench-canonical", "LOJA CASA");
  press(merchants.host, "bench-add");
  await settle();
  assert.equal(textByTestId(merchants.host, "bench-alias-a1").includes("LOJA CASA"), true);
  press(merchants.host, "bench-remove-a1");
  await settle();
  merchants.unmount();
  const previous = URL.createObjectURL.bind(URL);
  Object.defineProperty(URL, "createObjectURL", { configurable: true, value: () => "blob:test" });
  const exchange = await renderWithLocale(createElement(Workbench, {
    path: "/rules/exchange",
    actions: actions(),
    onNavigate: () => undefined,
  }), "pt-PT");
  await settle();
  assert.equal(textByTestId(exchange.host, "bench-warning").length > 0, true);
  press(exchange.host, "bench-download");
  await settle();
  assert.equal(textByTestId(exchange.host, "bench-file").includes("moneta-rules-"), true);
  const input = exchange.host.querySelector("[data-testid='bench-upload']");
  assert.ok(input instanceof HTMLInputElement);
  const body = JSON.stringify({ format: "moneta-rules", schema_version: 1, exported_at: "2099-01-01", groups: [], rules: [], split_templates: [], merchant_aliases: [] });
  const file = new File([body], "moneta-rules-2099-01-01.moneta-rules.json", { type: "application/json" });
  const files = { length: 1, item: (index: number) => (index === 0 ? file : null) };
  await act(async () => {
    Object.defineProperty(input, "files", { configurable: true, value: files });
    input.dispatchEvent(new Event("change", { bubbles: true }));
    await Promise.resolve();
  });
  await settle();
  press(exchange.host, "bench-apply");
  await settle();
  assert.equal(textByTestId(exchange.host, "bench-plan").includes("create"), true);
  exchange.unmount();
  Object.defineProperty(URL, "createObjectURL", { configurable: true, value: previous });
  holdProposal(null);
});

void test("a refused page can be retried and a bad file stays unread", async () => {
  let fail = true;
  const suggestions = await renderWithLocale(createElement(Workbench, {
    path: "/rules/suggestions",
    actions: actions({
      suggestions: () => Promise.resolve(fail ? refused(409, "not_found") : { items: [], complete: true }),
      accept: () => Promise.resolve(refused(409, "conflict")),
    }),
    onNavigate: () => undefined,
  }), "pt-PT");
  await settle();
  assert.equal(textByTestId(suggestions.host, "bench-error").length > 0, true);
  fail = false;
  press(suggestions.host, "bench-retry");
  await settle();
  assert.equal(textByTestId(suggestions.host, "bench-empty").length > 0, true);
  suggestions.unmount();
  const history = await renderWithLocale(createElement(HistoryScreen, {
    path: "/rules/r1/history",
    actions: actions({ revisions: () => Promise.resolve(refused(409, "not_found")) }),
    onNavigate: () => undefined,
  }), "pt-PT");
  await settle();
  assert.equal(textByTestId(history.host, "bench-error").length > 0, true);
  history.unmount();
  const blank = await renderWithLocale(createElement(HistoryScreen, {
    path: "/rules",
    actions: actions(),
    onNavigate: () => undefined,
  }), "pt-PT");
  assert.ok(blank.host.querySelector("[data-testid='bench-history']") === null);
  blank.unmount();
  const exchange = await renderWithLocale(createElement(Workbench, {
    path: "/rules/exchange",
    actions: actions({
      exportRules: () => Promise.resolve(refused(409, "not_found")),
      importRules: () => Promise.resolve(refused(409, "rule_invalid")),
    }),
    onNavigate: () => undefined,
  }), "pt-PT");
  await settle();
  press(exchange.host, "bench-download");
  await settle();
  const input = exchange.host.querySelector("[data-testid='bench-upload']");
  assert.ok(input instanceof HTMLInputElement);
  await act(async () => {
    Object.defineProperty(input, "files", { configurable: true, value: { length: 1, item: () => new File(["nope"], "bad.json", { type: "application/json" }) } });
    input.dispatchEvent(new Event("change", { bubbles: true }));
    await Promise.resolve();
  });
  await settle();
  assert.equal(textByTestId(exchange.host, "bench-error").length > 0, true);
  exchange.unmount();
});

void test("a late page is ignored and a conflict select is kept", async () => {
  let release: (value: { readonly items: readonly []; readonly complete: boolean }) => void = () => undefined;
  const pending = new Promise<{ readonly items: readonly []; readonly complete: boolean }>((resolve) => { release = resolve; });
  const late = await renderWithLocale(createElement(Workbench, {
    path: "/rules/suggestions",
    actions: actions({ suggestions: () => pending }),
    onNavigate: () => undefined,
  }), "pt-PT");
  late.unmount();
  await act(async () => { release({ items: [], complete: true }); await Promise.resolve(); });
  const visited: string[] = [];
  const view = await renderWithLocale(createElement(Workbench, {
    path: "/rules/suggestions",
    actions: actions({ accept: () => Promise.resolve(refused(409, "conflict")), lint: () => Promise.resolve(refused(409, "not_found")) }),
    onNavigate: (path) => { visited.push(path); },
  }), "pt-PT");
  await settle();
  press(view.host, "bench-accept-s1");
  await settle();
  press(view.host, "bench-diagnostics");
  assert.equal(visited[0], "/rules/diagnostics");
  view.unmount();
  const merchants = await renderWithLocale(createElement(Workbench, {
    path: "/rules/merchants",
    actions: actions({ deleteAlias: () => Promise.resolve(refused(409, "conflict")) }),
    onNavigate: () => undefined,
  }), "pt-PT");
  await settle();
  press(merchants.host, "bench-add");
  press(merchants.host, "bench-remove-a1");
  await settle();
  assert.equal(textByTestId(merchants.host, "bench-alias-a1").includes("LOJA CASA"), true);
  merchants.unmount();
  let calls = 0;
  const exchange = await renderWithLocale(createElement(Workbench, {
    path: "/rules/exchange",
    actions: actions({
      importRules: () => {
        calls += 1;
        if (calls === 1) {
          return Promise.resolve({ groups: [{ op: "create", name: "Grupo teste", source: "Grupo teste" }], rules: [], templates: [], aliases: [], errors: [] });
        }
        return Promise.resolve(refused(409, "rule_invalid"));
      },
    }),
    onNavigate: () => undefined,
  }), "pt-PT");
  await settle();
  const conflict = exchange.host.querySelector("[data-testid='bench-conflict']");
  assert.ok(conflict instanceof HTMLSelectElement);
  act(() => {
    Reflect.set(HTMLSelectElement.prototype, "value", "rename", conflict);
    conflict.dispatchEvent(new Event("change", { bubbles: true }));
  });
  const input = exchange.host.querySelector("[data-testid='bench-upload']");
  assert.ok(input instanceof HTMLInputElement);
  const body = JSON.stringify({ format: "moneta-rules", schema_version: 1, exported_at: "2099-01-01", groups: [], rules: [], split_templates: [], merchant_aliases: [] });
  await act(async () => {
    Object.defineProperty(input, "files", { configurable: true, value: { length: 1, item: () => new File([body], "moneta-rules-2099-01-01.moneta-rules.json", { type: "application/json" }) } });
    input.dispatchEvent(new Event("change", { bubbles: true }));
    await Promise.resolve();
  });
  await settle();
  press(exchange.host, "bench-apply");
  await settle();
  assert.equal(textByTestId(exchange.host, "bench-error").length > 0, true);
  const previous = URL.createObjectURL.bind(URL);
  Object.defineProperty(URL, "createObjectURL", { configurable: true, value: undefined });
  press(exchange.host, "bench-download");
  await settle();
  Object.defineProperty(URL, "createObjectURL", { configurable: true, value: previous });
  exchange.unmount();
});

void test("restoring a revision opens the rule", async () => {
  let releaseHistory: (value: Failure) => void = () => undefined;
  const waiting = new Promise<Failure>((resolve) => { releaseHistory = resolve; });
  const pendingHistory = await renderWithLocale(createElement(HistoryScreen, {
    path: "/rules/r1/history",
    actions: actions({ revisions: () => waiting }),
    onNavigate: () => undefined,
  }), "pt-PT");
  pendingHistory.unmount();
  await act(async () => { releaseHistory(refused(409, "not_found")); await Promise.resolve(); });
  const visited: string[] = [];
  const view = await renderWithLocale(createElement(HistoryScreen, {
    path: "/rules/r1/history",
    actions: actions(),
    onNavigate: (path) => { visited.push(path); },
  }), "pt-PT");
  await settle();
  assert.equal(textByTestId(view.host, "bench-version-1").includes("Nota teste"), true);
  press(view.host, "bench-restore-1");
  await settle();
  assert.equal(visited[0], "/rules/r1");
  view.unmount();
});

void test("changing the conflict choice previews the chosen file again", async () => {
  const asked: string[] = [];
  const view = await renderWithLocale(createElement(Workbench, {
    path: "/rules/exchange",
    actions: actions({
      importRules: (mode, conflict) => {
        asked.push(`${mode}:${conflict}`);
        return Promise.resolve({ groups: [{ op: conflict, name: "Grupo teste", source: "Grupo teste" }], rules: [], templates: [], aliases: [], errors: [] });
      },
    }),
    onNavigate: () => undefined,
  }), "pt-PT");
  await settle();
  const input = view.host.querySelector("[data-testid='bench-upload']");
  assert.ok(input instanceof HTMLInputElement);
  const body = JSON.stringify({ format: "moneta-rules", schema_version: 1, exported_at: "2099-01-01", groups: [], rules: [], split_templates: [], merchant_aliases: [] });
  await act(async () => {
    Object.defineProperty(input, "files", { configurable: true, value: { length: 1, item: () => new File([body], "rules.json") } });
    input.dispatchEvent(new Event("change", { bubbles: true }));
    await Promise.resolve();
  });
  await settle();
  const conflict = view.host.querySelector("[data-testid='bench-conflict']");
  assert.ok(conflict instanceof HTMLSelectElement);
  act(() => {
    Reflect.set(HTMLSelectElement.prototype, "value", "rename", conflict);
    conflict.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await settle();
  assert.deepEqual(asked, ["preview:skip", "preview:rename"]);
  assert.equal(textByTestId(view.host, "bench-plan"), "rename");
  view.unmount();
});
