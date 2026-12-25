import assert from "node:assert/strict";
import { test } from "node:test";

import { act, createElement } from "react";

import { refused } from "../api/outcome.ts";
import type { EditorActions, EditorCatalog, TestReport } from "../api/ruleEditor.ts";
import { renderWithLocale, textByTestId } from "../test/render.tsx";
import { RuleEditor } from "./RuleEditor.tsx";

const ACCOUNT = "11111111-1111-1111-1111-111111111111";

const catalog: EditorCatalog = {
  categories: [{ id: "varias", label: "Várias" }],
  scopes: [{ id: "conjunta", label: "Conjunta" }],
  tags: [{ id: "viagemteste", label: "viagemteste" }],
  templates: [{ id: "tpl", label: "Modelo" }],
  accounts: [{ id: ACCOUNT, label: "Caixa teste" }],
  groups: [{ id: "g1", label: "Grupo teste" }],
};

const report: TestReport = {
  matched: 2,
  changes: 1,
  pending: 1,
  sample: [{ id: "s1", description: "LOJA TESTE", amountMinor: 10, manual: false, scopeChange: false, linked: false }],
  adHocMatched: null,
};

const stored = {
  id: "r1",
  name: "Regra teste",
  version: 2,
  enabled: true,
  match: { all: [{ field: "description", op: "contains", value: "LOJA TESTE" }] },
  action: { type: "classify", category_code: "varias", tags: ["viagemteste"] },
};

function actions(over: Partial<EditorActions> = {}): EditorActions {
  return {
    loadCatalog: () => Promise.resolve(catalog),
    loadRule: () => Promise.resolve({ rule: stored }),
    createRule: () => Promise.resolve({ id: "r1", version: 1 }),
    saveRule: () => Promise.resolve({ id: "r1", version: 3 }),
    validateRule: () => Promise.resolve(null),
    testRule: () => Promise.resolve(report),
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

function addedId(host: ParentNode): string {
  const nodes = [...host.querySelectorAll("[data-testid^='editor-remove-']")];
  const node = nodes.find((item) => item.getAttribute("data-testid") !== "editor-remove-leaf");
  const id = node?.getAttribute("data-testid")?.replace("editor-remove-", "");
  assert.ok(id !== undefined && id !== "");
  return id;
}

function choose(host: ParentNode, testId: string, value: string): void {
  const field = host.querySelector(`[data-testid='${testId}']`);
  assert.ok(field instanceof HTMLSelectElement);
  act(() => {
    Reflect.set(HTMLSelectElement.prototype, "value", value, field);
    field.dispatchEvent(new Event("change", { bubbles: true }));
  });
}

void test("a new rule is tested and saved", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const visited: string[] = [];
  const sent: unknown[] = [];
  const view = await renderWithLocale(createElement(RuleEditor, {
    path: "/rules/new",
    onNavigate: (path) => { visited.push(path); },
    actions: actions({
      testRule: (body) => {
        sent.push(body);
        return Promise.resolve("ad_hoc" in body ? { ...report, adHocMatched: true } : report);
      },
    }),
  }), "pt-PT");
  await settle();
  typeText(view.host, "editor-name", "Regra teste");
  typeText(view.host, "editor-description", "Nota teste");
  typeText(view.host, "editor-note", "Nota teste");
  typeText(view.host, "editor-value-leaf", "LOJA TESTE");
  typeText(view.host, "editor-category", "varias");
  choose(view.host, "editor-group", "g1");
  choose(view.host, "editor-period", "all");
  await act(async () => { t.mock.timers.tick(400); await Promise.resolve(); });
  assert.equal(textByTestId(view.host, "editor-matched").includes("2"), true);
  typeText(view.host, "editor-adhoc-text", "LOJA TESTE");
  press(view.host, "editor-adhoc");
  await settle();
  assert.equal(textByTestId(view.host, "editor-adhoc-matched").length > 0, true);
  press(view.host, "editor-save");
  await settle();
  assert.deepEqual(visited, ["/rules/r1"]);
  assert.equal(sent.length >= 1, true);
  view.unmount();
});

void test("a version conflict can be replaced or discarded", async () => {
  let loads = 0;
  const view = await renderWithLocale(createElement(RuleEditor, {
    path: "/rules/r1",
    onNavigate: () => undefined,
    actions: actions({
      loadRule: () => {
        loads += 1;
        return Promise.resolve({ rule: stored });
      },
      saveRule: () => Promise.resolve(refused(409, "rule_version_conflict", { rule: { ...stored, version: 9 } })),
    }),
  }), "pt-PT");
  await settle();
  press(view.host, "editor-save");
  await settle();
  assert.equal(textByTestId(view.host, "editor-conflict").length > 0, true);
  press(view.host, "editor-replace");
  await settle();
  press(view.host, "editor-discard");
  await settle();
  assert.equal(loads >= 2, true);
  view.unmount();
});

void test("an unreadable tree stays locked and a pattern is checked", async () => {
  const issues: unknown[] = [];
  const view = await renderWithLocale(createElement(RuleEditor, {
    path: "/rules/r1",
    onNavigate: () => undefined,
    actions: actions({
      loadRule: () => Promise.resolve({
        rule: { id: "r1", name: "Regra teste", version: 1, match: { field: "description" }, action: { type: "nope" } },
      }),
      validateRule: (match) => {
        issues.push(match);
        return Promise.resolve({ issues: ["/match"] });
      },
    }),
  }), "pt-PT");
  await settle();
  assert.equal(textByTestId(view.host, "editor-locked").length > 0, true);
  const save = view.host.querySelector("[data-testid='editor-save']");
  assert.ok(save instanceof HTMLButtonElement);
  assert.equal(save.disabled, true);
  view.unmount();
  const open = await renderWithLocale(createElement(RuleEditor, {
    path: "/rules/new",
    onNavigate: () => undefined,
    actions: actions({
      validateRule: () => {
        issues.push("checked");
        return Promise.resolve({ issues: ["/match"] });
      },
    }),
  }), "pt-PT");
  await settle();
  typeText(open.host, "editor-value-leaf", "LOJA TESTE");
  typeText(open.host, "editor-category", "varias");
  choose(open.host, "editor-op-leaf", "regex");
  const field = open.host.querySelector("[data-testid='editor-value-leaf']");
  assert.ok(field instanceof HTMLInputElement);
  const View = field.ownerDocument.defaultView;
  assert.ok(View !== null);
  act(() => { field.dispatchEvent(new View.FocusEvent("focusout", { bubbles: true })); });
  await settle();
  assert.equal(textByTestId(open.host, "editor-issues").includes("/match"), true);
  open.unmount();
});

void test("the tree and the action kind change without saving a line", async () => {
  const view = await renderWithLocale(createElement(RuleEditor, {
    path: "/rules/new",
    onNavigate: (path) => { assert.equal(path, "/rules"); },
    actions: actions(),
  }), "pt-PT");
  await settle();
  press(view.host, "editor-add-root");
  const added = addedId(view.host);
  choose(view.host, "editor-mode-root", "any");
  choose(view.host, "editor-field-leaf", "merchant");
  press(view.host, "editor-negate-leaf");
  press(view.host, "editor-wrap-leaf");
  press(view.host, `editor-remove-${added}`);
  choose(view.host, "editor-action", "tag");
  typeText(view.host, "editor-tags", "viagemteste");
  choose(view.host, "editor-action", "split");
  typeText(view.host, "editor-template", "tpl");
  choose(view.host, "editor-action", "classify");
  press(view.host, "editor-enabled");
  press(view.host, "editor-cancel");
  view.unmount();
});

void test("a late load and an empty submit do nothing", async () => {
  let release: (value: EditorCatalog) => void = () => undefined;
  const view = await renderWithLocale(createElement(RuleEditor, {
    path: "/rules/new",
    onNavigate: () => undefined,
    actions: actions({ loadCatalog: () => new Promise((resolve) => { release = resolve; }) }),
  }), "pt-PT");
  view.unmount();
  release(catalog);
  await settle();
  const open = await renderWithLocale(createElement(RuleEditor, {
    path: "/rules/new",
    onNavigate: () => undefined,
    actions: actions(),
  }), "pt-PT");
  await settle();
  const form = open.host.querySelector("[data-testid='editor-form']");
  assert.ok(form instanceof HTMLFormElement);
  act(() => { form.requestSubmit(); });
  press(open.host, "editor-adhoc");
  choose(open.host, "editor-op-leaf", "regex");
  const field = open.host.querySelector("[data-testid='editor-value-leaf']");
  assert.ok(field instanceof HTMLInputElement);
  const View = field.ownerDocument.defaultView;
  assert.ok(View !== null);
  act(() => { field.dispatchEvent(new View.FocusEvent("focusout", { bubbles: true })); });
  choose(open.host, "editor-period", "nope");
  open.unmount();
});

void test("a missing rule and a bad conflict stay on the error", async () => {
  const missing = await renderWithLocale(createElement(RuleEditor, {
    path: "/rules/r1",
    onNavigate: () => undefined,
    actions: actions({ loadRule: () => Promise.resolve(refused(409, "not_found")) }),
  }), "pt-PT");
  await settle();
  assert.equal(textByTestId(missing.host, "editor-error").length > 0, true);
  missing.unmount();
  const broken = await renderWithLocale(createElement(RuleEditor, {
    path: "/rules/r1",
    onNavigate: () => undefined,
    actions: actions({ loadRule: () => Promise.resolve({ rule: {} }) }),
  }), "pt-PT");
  await settle();
  assert.equal(textByTestId(broken.host, "editor-error").length > 0, true);
  broken.unmount();
  const view = await renderWithLocale(createElement(RuleEditor, {
    path: "/rules/r1",
    onNavigate: () => undefined,
      actions: actions({ saveRule: () => Promise.resolve(refused(409, "rule_version_conflict", { rule: { id: 1 } })) }),
  }), "pt-PT");
  await settle();
  press(view.host, "editor-save");
  await settle();
  press(view.host, "editor-replace");
  await settle();
  assert.equal(textByTestId(view.host, "editor-conflict").length > 0, true);
  view.unmount();
});

void test("a catalog refusal offers a retry", async () => {
  let calls = 0;
  const view = await renderWithLocale(createElement(RuleEditor, {
    path: "/rules/new",
    onNavigate: () => undefined,
    actions: actions({
      loadCatalog: () => {
        calls += 1;
        return Promise.resolve(calls === 1 ? refused(409, "not_found") : catalog);
      },
    }),
  }), "pt-PT");
  await settle();
  assert.equal(textByTestId(view.host, "editor-error").length > 0, true);
  press(view.host, "editor-retry");
  await settle();
  assert.equal(textByTestId(view.host, "editor-summary").length > 0, true);
  view.unmount();
});
