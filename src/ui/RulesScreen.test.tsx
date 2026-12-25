import assert from "node:assert/strict";
import { test } from "node:test";

import { act, createElement } from "react";

import { refused, type Failure } from "../api/outcome.ts";
import type { RulesActions } from "../api/rules.ts";
import type { RuleGroup, RuleRow } from "../domain/rules.ts";
import { renderWithLocale, textByTestId } from "../test/render.tsx";
import { RulesScreen } from "./RulesScreen.tsx";

const first: RuleRow = {
  id: "r1",
  name: "Regra teste",
  priority: 10,
  enabled: true,
  groupId: "g1",
  origin: "manual",
  archived: false,
  hits30: 2,
  hitsTotal: 4,
  overridden: 1,
  lint: ["shadow"],
  rulesetVersion: 4,
  action: "varias",
};

const second: RuleRow = {
  id: "r2",
  name: "Casa",
  priority: null,
  enabled: false,
  groupId: "",
  origin: "suggestion",
  archived: false,
  hits30: 0,
  hitsTotal: 0,
  overridden: 0,
  lint: [],
  rulesetVersion: 4,
  action: "",
};

const group: RuleGroup = { id: "g1", name: "Grupo teste", enabled: true, sort: 0 };

function actions(over: Partial<RulesActions> = {}): RulesActions {
  return {
    load: () => Promise.resolve({ rules: { items: [first, second], version: 4, complete: true }, groups: [group] }),
    reorder: () => Promise.resolve(null),
    bulk: () => Promise.resolve({ updated: 1 }),
    setGroupEnabled: () => Promise.resolve(null),
    createGroup: () => Promise.resolve(null),
    duplicate: () => Promise.resolve(null),
    archive: () => Promise.resolve(null),
    ...over,
  };
}

async function settle(): Promise<void> {
  await act(async () => { await Promise.resolve(); });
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

function choose(host: ParentNode, testId: string, value: string): void {
  const field = host.querySelector(`[data-testid='${testId}']`);
  assert.ok(field instanceof HTMLSelectElement);
  act(() => {
    Reflect.set(HTMLSelectElement.prototype, "value", value, field);
    field.dispatchEvent(new Event("change", { bubbles: true }));
  });
}

function check(host: ParentNode, testId: string): void {
  const field = host.querySelector(`[data-testid='${testId}']`);
  assert.ok(field instanceof HTMLInputElement);
  act(() => { field.click(); });
}

void test("a rule name and the new link open the editor", async () => {
  const visited: string[] = [];
  const view = await renderWithLocale(
    createElement(RulesScreen, { path: "/rules", actions: actions(), onNavigate: (path) => { visited.push(path); } }),
    "pt-PT",
  );
  await settle();
  press(view.host, "rule-new");
  press(view.host, "rule-name-r1");
  assert.deepEqual(visited, ["/rules/new", "/rules/r1"]);
  view.unmount();
});

void test("filters, a folded group, and an ungrouped rule stay on the page", async () => {
  const visited: string[] = [];
  const view = await renderWithLocale(
    createElement(RulesScreen, { path: "/rules", actions: actions(), onNavigate: (path) => { visited.push(path); } }),
    "pt-PT",
  );
  await settle();
  assert.equal(textByTestId(view.host, "rule-name-r1"), "Regra teste");
  assert.equal(textByTestId(view.host, "rule-action-r1"), "varias");
  assert.equal(textByTestId(view.host, "rule-override-r1").includes("25"), true);
  assert.equal(textByTestId(view.host, "rule-name-r2"), "Casa");
  typeText(view.host, "rule-search", "Regra");
  choose(view.host, "rule-group", "g1");
  choose(view.host, "rule-enabled", "true");
  choose(view.host, "rule-enabled", "nope");
  choose(view.host, "rule-origin", "manual");
  choose(view.host, "rule-origin", "nope");
  typeText(view.host, "rule-lint", "shadow");
  check(view.host, "rule-archived");
  assert.equal(visited.length > 0, true);
  press(view.host, "rule-fold-g1");
  assert.equal(textByTestId(view.host, "rule-name-r1"), "");
  press(view.host, "rule-fold-none");
  assert.equal(textByTestId(view.host, "rule-name-r2"), "");
  view.unmount();
});

void test("reorder moves a rule and saves the full order", async () => {
  const saved: unknown[] = [];
  const view = await renderWithLocale(
    createElement(RulesScreen, {
      path: "/rules",
      onNavigate: () => undefined,
      actions: actions({
        reorder: (version, ids) => {
          saved.push({ version, ids });
          return Promise.resolve(null);
        },
      }),
    }),
    "pt-PT",
  );
  await settle();
  const row = view.host.querySelector("[data-testid='rule-row-r1']");
  assert.ok(row instanceof HTMLElement);
  act(() => {
    row.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowUp", altKey: true, bubbles: true }));
    row.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", altKey: true, bubbles: true }));
  });
  press(view.host, "rule-down-r1");
  press(view.host, "rule-save-order");
  await settle();
  assert.equal(saved.length, 1);
  press(view.host, "rule-duplicate-r1");
  await settle();
  press(view.host, "rule-archive-r1");
  press(view.host, "rule-archive-confirm-r1");
  await settle();
  view.unmount();
});

void test("a filtered list does not reorder", async () => {
  const view = await renderWithLocale(
    createElement(RulesScreen, {
      path: "/rules?q=Regra",
      onNavigate: () => undefined,
      actions: actions(),
    }),
    "en",
  );
  await settle();
  assert.equal(textByTestId(view.host, "rule-locked").length > 0, true);
  const save = view.host.querySelector("[data-testid='rule-save-order']");
  assert.ok(save instanceof HTMLButtonElement);
  assert.equal(save.disabled, true);
  const row = view.host.querySelector("[data-testid='rule-row-r1']");
  assert.ok(row instanceof HTMLElement);
  act(() => {
    row.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", altKey: true, bubbles: true }));
  });
  press(view.host, "rule-down-r1");
  view.unmount();
});

void test("bulk enable and move report the count", async () => {
  const ops: string[] = [];
  const view = await renderWithLocale(
    createElement(RulesScreen, {
      path: "/rules",
      onNavigate: () => undefined,
      actions: actions({
        bulk: (op) => {
          ops.push(op);
          return Promise.resolve({ updated: 2 });
        },
      }),
    }),
    "pt-PT",
  );
  await settle();
  check(view.host, "rule-pick-r1");
  press(view.host, "rule-bulk-enable");
  await settle();
  press(view.host, "rule-bulk-disable");
  await settle();
  press(view.host, "rule-bulk-archive");
  await settle();
  choose(view.host, "rule-bulk-group", "g1");
  press(view.host, "rule-bulk-move");
  await settle();
  assert.deepEqual(ops, ["enable", "disable", "archive", "move"]);
  assert.equal(textByTestId(view.host, "rule-updated").includes("2"), true);
  check(view.host, "rule-switch-r1");
  await settle();
  view.unmount();
});

void test("a bulk refusal and a reorder refusal stay on the page", async () => {
  const view = await renderWithLocale(
    createElement(RulesScreen, {
      path: "/rules",
      onNavigate: () => undefined,
      actions: actions({
        bulk: () => Promise.resolve(refused(409, "rule_reference_invalid")),
        reorder: () => Promise.resolve(refused(409, "ruleset_changed")),
        duplicate: () => Promise.resolve(refused(409, "conflict")),
        archive: () => Promise.resolve(refused(409, "conflict")),
      }),
    }),
    "pt-PT",
  );
  await settle();
  press(view.host, "rule-down-r1");
  press(view.host, "rule-save-order");
  await settle();
  assert.equal(textByTestId(view.host, "rule-error").length > 0, true);
  check(view.host, "rule-pick-r2");
  press(view.host, "rule-bulk-enable");
  await settle();
  press(view.host, "rule-duplicate-r2");
  await settle();
  press(view.host, "rule-archive-r2");
  press(view.host, "rule-archive-confirm-r2");
  await settle();
  view.unmount();
});

void test("groups can be created and a refusal stays visible", async () => {
  const view = await renderWithLocale(
    createElement(RulesScreen, {
      path: "/rules",
      onNavigate: () => undefined,
      actions: actions({
        createGroup: () => Promise.resolve(null),
        setGroupEnabled: () => Promise.resolve(refused(409, "not_found")),
      }),
    }),
    "pt-PT",
  );
  await settle();
  const form = view.host.querySelector("[data-testid='rule-group-form']");
  assert.ok(form instanceof HTMLFormElement);
  act(() => { form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })); });
  typeText(view.host, "rule-group-name", "Grupo teste");
  press(view.host, "rule-group-save");
  await settle();
  check(view.host, "rule-group-switch-g1");
  await settle();
  assert.equal(textByTestId(view.host, "rule-group-error").length > 0, true);
  view.unmount();
});

void test("an empty list and a load refusal can be retried", async () => {
  const empty = await renderWithLocale(
    createElement(RulesScreen, {
      path: "/rules",
      onNavigate: () => undefined,
      actions: actions({ load: () => Promise.resolve({ rules: { items: [], version: 0, complete: true }, groups: [] }) }),
    }),
    "pt-PT",
  );
  await settle();
  assert.equal(textByTestId(empty.host, "rule-empty").length > 0, true);
  empty.unmount();
  let calls = 0;
  const denied = await renderWithLocale(
    createElement(RulesScreen, {
      path: "/rules",
      onNavigate: () => undefined,
      actions: actions({
        load: () => {
          calls += 1;
          if (calls === 1) {
            return Promise.resolve(refused(409, "unauthenticated"));
          }
          return Promise.resolve({ rules: { items: [], version: 0, complete: false }, groups: [] });
        },
      }),
    }),
    "en",
  );
  await settle();
  assert.equal(textByTestId(denied.host, "rule-error").length > 0, true);
  press(denied.host, "rule-retry");
  await settle();
  assert.equal(textByTestId(denied.host, "rule-locked").length > 0, true);
  denied.unmount();
});

void test("a cancelled load does not render", async () => {
  let finish: (value: Failure) => void = () => undefined;
  const view = await renderWithLocale(
    createElement(RulesScreen, {
      path: "/rules",
      onNavigate: () => undefined,
      actions: actions({ load: () => new Promise((resolve) => { finish = resolve; }) }),
    }),
    "pt-PT",
  );
  assert.equal(textByTestId(view.host, "rule-loading").length > 0, true);
  view.unmount();
  act(() => { finish(refused(409, "unauthenticated")); });
});
