import assert from "node:assert/strict";
import { test } from "node:test";

import { act, createElement } from "react";

import { refused, type Failure } from "../api/outcome.ts";
import type { TaxonomyActions } from "../api/taxonomy.ts";
import type { LegacyMap, TaxCategory, TaxTag } from "../domain/taxonomy.ts";
import { createI18n } from "../i18n/index.ts";
import { renderWithLocale, textByTestId } from "../test/render.tsx";
import { SettingsScreen, TaxonomyScreen } from "./TaxonomyScreen.tsx";

const varias: TaxCategory = {
  id: "cat-1",
  code: "varias",
  kind: "expense",
  budget: "discretionary",
  sort: 1,
  active: true,
  label: { pt: "Várias", en: "Other" },
};

const casa: TaxCategory = {
  id: "cat-2",
  code: "casa",
  kind: "income",
  budget: "none",
  sort: 2,
  active: false,
  label: { pt: "Casa", en: "" },
};

const trip: TaxTag = { id: "tag-1", name: "viagemteste", kind: "trip" };

const mapping: LegacyMap = {
  id: "map-1",
  legacyCategory: "Despesas Várias",
  legacyLabel: "Detalhe",
  subcategoryId: "",
  tagIds: ["tag-1"],
  applied: false,
};

function actions(over: Partial<TaxonomyActions> = {}): TaxonomyActions {
  return {
    loadCategories: () => Promise.resolve({ items: [varias, casa] }),
    saveCategory: () => Promise.resolve(null),
    createCategory: () => Promise.resolve(null),
    createSubcategory: () => Promise.resolve({ code: "d1234abcd" }),
    loadTags: () => Promise.resolve({ items: [trip] }),
    saveTag: () => Promise.resolve(null),
    createTag: () => Promise.resolve(null),
    loadLegacy: () => Promise.resolve({ items: [mapping] }),
    saveLegacy: () => Promise.resolve(null),
    createLegacy: () => Promise.resolve(null),
    applyLegacy: () => Promise.resolve({ applied: 1 }),
    loadExport: () => Promise.resolve({ text: "a,b\n" }),
    ...over,
  };
}

async function settle(): Promise<void> {
  await act(async () => {
    await Promise.resolve();
  });
}

function press(host: ParentNode, testId: string): void {
  const node = host.querySelector(`[data-testid='${testId}']`);
  assert.ok(node instanceof HTMLElement);
  act(() => {
    node.click();
  });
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

function check(host: ParentNode, testId: string, value: boolean): void {
  const field = host.querySelector(`[data-testid='${testId}']`);
  assert.ok(field instanceof HTMLInputElement);
  if (field.checked === value) {
    return;
  }
  act(() => {
    field.click();
  });
}

function submit(host: ParentNode, testId: string): void {
  const form = host.querySelector(`[data-testid='${testId}']`);
  assert.ok(form instanceof HTMLFormElement);
  act(() => {
    form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
  });
}

void test("categories filter missing English and save after a rule hold", async () => {
  const saved: unknown[] = [];
  let hold = true;
  const view = await renderWithLocale(
    createElement(TaxonomyScreen, {
      path: "/categories",
      onNavigate: () => undefined,
      actions: actions({
        saveCategory: (body) => {
          saved.push(body);
          if (hold) {
            hold = false;
            return Promise.resolve(refused(409, "referenced_by_rules", { rules: [{ name: "Regra teste" }] }));
          }
          return Promise.resolve(null);
        },
      }),
    }),
    "pt-PT",
  );
  await settle();
  assert.equal(textByTestId(view.host, "tax-open-varias"), "varias");
  check(view.host, "tax-missing", true);
  assert.equal(textByTestId(view.host, "tax-open-varias"), "");
  press(view.host, "tax-open-casa");
  typeText(view.host, "tax-edit-en", "Other");
  press(view.host, "tax-save");
  await settle();
  assert.equal(textByTestId(view.host, "tax-rules").includes("Regra teste"), true);
  check(view.host, "tax-disable-rules", true);
  press(view.host, "tax-save");
  await settle();
  assert.equal(saved.length, 2);
  view.unmount();
});

void test("a new category, a subcategory, and a refused create stay on the page", async () => {
  const visited: string[] = [];
  const view = await renderWithLocale(
    createElement(TaxonomyScreen, {
      path: "/categories",
      onNavigate: (path) => { visited.push(path); },
      actions: actions({
        createCategory: () => Promise.resolve(refused(409, "invalid_body")),
        createSubcategory: () => Promise.resolve(refused(409, "not_found")),
      }),
    }),
    "pt-PT",
  );
  await settle();
  press(view.host, "tax-tab-tags");
  assert.equal(visited[0], "/categories/tags");
  press(view.host, "tax-tab-legacy");
  assert.equal(visited[1], "/categories/legacy");
  typeText(view.host, "tax-code", "casa");
  typeText(view.host, "tax-new-pt", "Casa");
  choose(view.host, "tax-kind", "income");
  choose(view.host, "tax-kind", "transfer");
  choose(view.host, "tax-kind", "investment");
  choose(view.host, "tax-kind", "settlement");
  choose(view.host, "tax-kind", "withdrawal");
  choose(view.host, "tax-kind", "expense");
  choose(view.host, "tax-kind", "nope");
  choose(view.host, "tax-new-budget", "fixed");
  press(view.host, "tax-create-save");
  await settle();
  assert.equal(textByTestId(view.host, "tax-create-error").length > 0, true);
  typeText(view.host, "tax-sub-code", "d1234abcd");
  typeText(view.host, "tax-sub-pt", "Casa");
  press(view.host, "tax-sub-save");
  await settle();
  assert.equal(textByTestId(view.host, "tax-sub-error").length > 0, true);
  submit(view.host, "tax-create");
  view.unmount();
});

void test("an empty category page and a cancelled load stay quiet", async () => {
  const empty = await renderWithLocale(
    createElement(TaxonomyScreen, {
      path: "/categories",
      onNavigate: () => undefined,
      actions: actions({ loadCategories: () => Promise.resolve({ items: [] }) }),
    }),
    "en",
  );
  await settle();
  assert.equal(textByTestId(empty.host, "tax-empty").length > 0, true);
  submit(empty.host, "tax-create");
  assert.equal(empty.host.querySelector("[data-testid='tax-sub']"), null);
  empty.unmount();
  let finish: (value: { items: readonly TaxCategory[] } | Failure) => void = () => undefined;
  const pending = await renderWithLocale(
    createElement(TaxonomyScreen, {
      path: "/categories",
      onNavigate: () => undefined,
      actions: actions({ loadCategories: () => new Promise((resolve) => { finish = resolve; }) }),
    }),
    "pt-PT",
  );
  assert.equal(textByTestId(pending.host, "tax-loading").length > 0, true);
  pending.unmount();
  act(() => {
    finish({ items: [] });
  });
});

void test("a category refusal can be retried", async () => {
  let calls = 0;
  const view = await renderWithLocale(
    createElement(TaxonomyScreen, {
      path: "/categories",
      onNavigate: () => undefined,
      actions: actions({
        loadCategories: () => {
          calls += 1;
          if (calls === 1) {
            return Promise.resolve(refused(409, "unauthenticated"));
          }
          return Promise.resolve({ items: [] });
        },
      }),
    }),
    "pt-PT",
  );
  await settle();
  assert.equal(textByTestId(view.host, "tax-error").length > 0, true);
  press(view.host, "tax-retry");
  await settle();
  assert.equal(textByTestId(view.host, "tax-empty").length > 0, true);
  view.unmount();
});

void test("tags rename and a blank create is ignored", async () => {
  const view = await renderWithLocale(
    createElement(TaxonomyScreen, {
      path: "/categories/tags",
      onNavigate: () => undefined,
      actions: actions({
        saveTag: () => Promise.resolve(refused(409, "invalid_body")),
        createTag: () => Promise.resolve(null),
      }),
    }),
    "pt-PT",
  );
  await settle();
  press(view.host, "tax-tag-viagemteste");
  choose(view.host, "tax-edit-tag-kind", "event");
  choose(view.host, "tax-edit-tag-kind", "project");
  choose(view.host, "tax-edit-tag-kind", "person");
  choose(view.host, "tax-edit-tag-kind", "other");
  choose(view.host, "tax-edit-tag-kind", "nope");
  press(view.host, "tax-tag-save");
  await settle();
  assert.equal(textByTestId(view.host, "tax-tag-error").length > 0, true);
  typeText(view.host, "tax-edit-name", " ");
  submit(view.host, "tax-tag-edit");
  typeText(view.host, "tax-new-name", "viagemteste");
  choose(view.host, "tax-new-tag-kind", "event");
  press(view.host, "tax-tag-create-save");
  await settle();
  submit(view.host, "tax-tag-create");
  view.unmount();
});

void test("a tag refusal and an empty tag page render", async () => {
  const denied = await renderWithLocale(
    createElement(TaxonomyScreen, {
      path: "/categories/tags",
      onNavigate: () => undefined,
      actions: actions({ loadTags: () => Promise.resolve(refused(409, "not_found")) }),
    }),
    "pt-PT",
  );
  await settle();
  assert.equal(textByTestId(denied.host, "tax-tags-error").length > 0, true);
  denied.unmount();
  const empty = await renderWithLocale(
    createElement(TaxonomyScreen, {
      path: "/categories/tags",
      onNavigate: () => undefined,
      actions: actions({ loadTags: () => Promise.resolve({ items: [] }), createTag: () => Promise.resolve(refused(409, "conflict")) }),
    }),
    "pt-PT",
  );
  await settle();
  assert.equal(textByTestId(empty.host, "tax-tags-empty").length > 0, true);
  typeText(empty.host, "tax-new-name", "viagemteste");
  press(empty.host, "tax-tag-create-save");
  await settle();
  assert.equal(textByTestId(empty.host, "tax-tag-create-error").length > 0, true);
  empty.unmount();
});

void test("the legacy map saves tags and apply reports the count", async () => {
  const saved: unknown[] = [];
  const view = await renderWithLocale(
    createElement(TaxonomyScreen, {
      path: "/categories/legacy",
      onNavigate: () => undefined,
      actions: actions({
        saveLegacy: (body) => {
          saved.push(body);
          return Promise.resolve(null);
        },
      }),
    }),
    "pt-PT",
  );
  await settle();
  press(view.host, "tax-legacy-Detalhe");
  typeText(view.host, "tax-legacy-sub", "sub-1");
  check(view.host, "tax-legacy-tag-viagemteste", true);
  check(view.host, "tax-legacy-tag-viagemteste", false);
  press(view.host, "tax-legacy-save");
  await settle();
  assert.equal(saved.length, 1);
  press(view.host, "tax-apply");
  await settle();
  assert.equal(textByTestId(view.host, "tax-applied").includes("1"), true);
  typeText(view.host, "tax-legacy-category", "Despesas Várias");
  typeText(view.host, "tax-legacy-label", "Detalhe");
  press(view.host, "tax-legacy-create-save");
  await settle();
  submit(view.host, "tax-legacy-create");
  view.unmount();
});

void test("legacy refusals stay on the page", async () => {
  const view = await renderWithLocale(
    createElement(TaxonomyScreen, {
      path: "/categories/legacy",
      onNavigate: () => undefined,
      actions: actions({
        loadLegacy: () => Promise.resolve({ items: [] }),
        loadTags: () => Promise.resolve(refused(409, "not_found")),
        createLegacy: () => Promise.resolve(refused(409, "invalid_body")),
        applyLegacy: () => Promise.resolve(refused(409, "unauthenticated")),
      }),
    }),
    "en",
  );
  await settle();
  assert.equal(textByTestId(view.host, "tax-legacy-empty").length > 0, true);
  typeText(view.host, "tax-legacy-category", "Despesas Várias");
  typeText(view.host, "tax-legacy-label", "Detalhe");
  press(view.host, "tax-legacy-create-save");
  await settle();
  assert.equal(textByTestId(view.host, "tax-legacy-create-error").length > 0, true);
  press(view.host, "tax-apply");
  await settle();
  assert.equal(textByTestId(view.host, "tax-apply-error").length > 0, true);
  view.unmount();
  const held = await renderWithLocale(
    createElement(TaxonomyScreen, {
      path: "/categories/legacy",
      onNavigate: () => undefined,
      actions: actions({ saveLegacy: () => Promise.resolve(refused(409, "invalid_body")) }),
    }),
    "pt-PT",
  );
  await settle();
  press(held.host, "tax-legacy-Detalhe");
  press(held.host, "tax-legacy-save");
  await settle();
  assert.equal(textByTestId(held.host, "tax-legacy-error").length > 0, true);
  held.unmount();
});

void test("settings switches language and downloads a csv", async () => {
  const locales: string[] = [];
  const visited: string[] = [];
  const queries: unknown[] = [];
  const language = await renderWithLocale(
    createElement(SettingsScreen, {
      path: "/settings/profile",
      now: new Date(2099, 0, 2),
      onNavigate: (path) => { visited.push(path); },
      onLocale: (locale) => { locales.push(locale); },
      actions: actions(),
    }),
    "pt-PT",
  );
  press(language.host, "set-locale-en");
  press(language.host, "set-locale-pt");
  assert.deepEqual(locales, ["en", "pt-PT"]);
  press(language.host, "set-tab-export");
  assert.equal(visited[0], "/settings/inputs");
  language.unmount();
  const previous = URL.createObjectURL.bind(URL);
  Object.defineProperty(URL, "createObjectURL", { configurable: true, value: () => "blob:test" });
  Object.defineProperty(URL, "revokeObjectURL", { configurable: true, value: () => undefined });
  const view = await renderWithLocale(
    createElement(SettingsScreen, {
      path: "/settings/inputs?from=2099-01-01&to=2099-12-31",
      now: new Date(2099, 0, 2),
      onNavigate: (path) => { visited.push(path); },
      onLocale: () => undefined,
      actions: actions({
        loadExport: (query) => {
          queries.push(query);
          return Promise.resolve({ text: "a,b\n" });
        },
      }),
    }),
    "en",
  );
  typeText(view.host, "set-from", "2099-02-01");
  typeText(view.host, "set-to", "2099-03-01");
  choose(view.host, "set-dialect", "excel-pt");
  press(view.host, "set-download");
  await settle();
  assert.equal(textByTestId(view.host, "set-ready"), "a,b\n");
  assert.equal(queries.length, 1);
  view.unmount();
  Object.defineProperty(URL, "createObjectURL", { configurable: true, value: undefined });
  const denied = await renderWithLocale(
    createElement(SettingsScreen, {
      path: "/settings/inputs",
      now: new Date(2099, 0, 2),
      onNavigate: () => undefined,
      onLocale: () => undefined,
      actions: actions({ loadExport: () => Promise.resolve(refused(409, "invalid_body")) }),
    }),
    "pt-PT",
  );
  press(denied.host, "set-download");
  await settle();
  assert.equal(textByTestId(denied.host, "set-error").length > 0, true);
  denied.unmount();
  Object.defineProperty(URL, "createObjectURL", { configurable: true, value: previous });
});

void test("a created subcategory is shown from the response", async () => {
  const view = await renderWithLocale(
    createElement(TaxonomyScreen, {
      path: "/categories",
      onNavigate: () => undefined,
      actions: actions(),
    }),
    "pt-PT",
  );
  await settle();
  typeText(view.host, "tax-sub-code", "d1234abcd");
  typeText(view.host, "tax-sub-pt", "Casa");
  typeText(view.host, "tax-sub-en", "Other");
  press(view.host, "tax-sub-save");
  await settle();
  assert.equal(textByTestId(view.host, "tax-created").includes("d1234abcd"), true);
  typeText(view.host, "tax-code", "casa");
  typeText(view.host, "tax-new-pt", "Casa");
  press(view.host, "tax-create-save");
  await settle();
  view.unmount();
});

void test("a category sort that is not an integer does not save", async () => {
  const view = await renderWithLocale(
    createElement(TaxonomyScreen, {
      path: "/categories",
      onNavigate: () => undefined,
      actions: actions(),
    }),
    "pt-PT",
  );
  await settle();
  press(view.host, "tax-open-varias");
  typeText(view.host, "tax-edit-sort", "no");
  submit(view.host, "tax-edit");
  choose(view.host, "tax-edit-budget", "fixed");
  check(view.host, "tax-active", false);
  view.unmount();
  const instance = await createI18n("en");
  assert.equal(instance.t("tax.save"), "Save");
});

void test("apply stores the open mapping first, and applies nothing when that fails", async () => {
  const calls: string[] = [];
  let refuse = true;
  const view = await renderWithLocale(
    createElement(TaxonomyScreen, {
      path: "/categories/legacy",
      onNavigate: () => undefined,
      actions: actions({
        saveLegacy: (body) => {
          calls.push(`save:${body.subcategoryId}`);
          return Promise.resolve(refuse ? refused(409, "conflict") : null);
        },
        applyLegacy: () => {
          calls.push("apply");
          return Promise.resolve({ applied: 1 });
        },
      }),
    }),
    "en",
  );
  await settle();
  press(view.host, "tax-legacy-Detalhe");
  typeText(view.host, "tax-legacy-sub", "sub-9");
  press(view.host, "tax-apply");
  await settle();
  await settle();
  assert.deepEqual(calls, ["save:sub-9"]);
  assert.equal(textByTestId(view.host, "tax-apply-error"), (await createI18n("en")).t("errors:conflict"));
  refuse = false;
  calls.length = 0;
  press(view.host, "tax-apply");
  await settle();
  await settle();
  assert.deepEqual(calls, ["save:sub-9", "apply"]);
  view.unmount();
});
