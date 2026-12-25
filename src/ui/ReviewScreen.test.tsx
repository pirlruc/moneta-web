import assert from "node:assert/strict";
import { test } from "node:test";

import { act, createElement } from "react";

import { refused } from "../api/outcome.ts";
import type { ReviewActions } from "../api/review.ts";
import type { ReviewCard } from "../domain/review.ts";
import { createI18n } from "../i18n/index.ts";
import { renderWithLocale, textByTestId } from "../test/render.tsx";
import { byRole } from "../test/roles.ts";
import { ReviewScreen } from "./ReviewScreen.tsx";

const hash = "a".repeat(64);

function card(id = "line", groupId: string | null = null, scope = "conjunta"): ReviewCard {
  return {
    id,
    groupId,
    description: id === "fee" ? "TAXA TESTE" : "COMPRA LOJA CASA",
    valueDate: "2024-01-02",
    amountMinor: -1000,
    currency: "EUR",
    hash,
    band: id === "fee" ? "medium" : "high",
    defaultScope: id === "line",
    duplicateOf: id === "line" ? "row-9" : null,
    parts: [{
      scopeCode: scope,
      categoryCode: "varias",
      subcategoryCode: null,
      beneficiaryId: null,
      tags: [],
      amountMinor: -1000,
      note: null,
      source: "rule",
    }],
  };
}

const scopes = [{ id: "s1", code: "conjunta", label: { pt: "Conjunta", en: "Joint" } }, { id: "s2", code: "pessoal", label: { pt: "Pessoal", en: "Personal" } }];
const categories = [{ id: "c1", code: "varias", label: { pt: "Várias", en: "Other" } }];

function actions(overrides: Partial<ReviewActions> = {}): ReviewActions {
  return {
    load: () => Promise.resolve({ cards: [card(), card("fee", "g1"), card("line", "g1")], pending: 2, scopes, categories }),
    confirm: () => Promise.resolve({ ok: true }),
    skip: () => Promise.resolve({ ok: true }),
    save: (row) => Promise.resolve({ ...row, hash: "b".repeat(64) }),
    bulk: () => Promise.resolve({ ok: true }),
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

void test("every picker has a name, on a card and in the table", async () => {
  const view = await renderWithLocale(createElement(ReviewScreen, { path: "/review", actions: actions({
    load: () => Promise.resolve({ cards: [card()], pending: 1, scopes, categories }),
  }) }), "en");
  await settle();
  byRole(view.host, "combobox", "Scope");
  byRole(view.host, "combobox", "Category");
  press(view.host, "review-mode-table");
  assert.deepEqual([...view.host.querySelectorAll("td time")].map((date) => date.textContent), ["2024-01-02"]);
  byRole(view.host, "combobox", "Scope, COMPRA LOJA CASA");
  byRole(view.host, "combobox", "Category, COMPRA LOJA CASA");
  view.unmount();
});

void test("the inbox waits, then shows an empty queue", async () => {
  let release: (value: Awaited<ReturnType<ReviewActions["load"]>>) => void = () => undefined;
  const pending = await renderWithLocale(
    createElement(ReviewScreen, {
      path: "/review",
      actions: actions({ load: () => new Promise((done) => { release = done; }) }),
    }),
    "pt-PT",
  );
  assert.equal(textByTestId(pending.host, "review-loading").length > 0, true);
  pending.unmount();
  act(() => { release({ cards: [], pending: 0, scopes, categories }); });
  const empty = await renderWithLocale(
    createElement(ReviewScreen, {
      path: "/review?batch=b1",
      actions: actions({ load: () => Promise.resolve({ cards: [], pending: 0, scopes, categories }) }),
    }),
    "en",
  );
  await settle();
  const english = await createI18n("en");
  assert.equal(textByTestId(empty.host, "review-empty"), english.t("review.empty"));
  empty.unmount();
});

void test("confirm registers the line and skip keeps the group together", async () => {
  const confirmed: string[] = [];
  const skipped: string[][] = [];
  const view = await renderWithLocale(
    createElement(ReviewScreen, {
      path: "/review",
      actions: actions({
        load: () => Promise.resolve({ cards: [card("line", "g1"), card("fee", "g1")], pending: 2, scopes, categories }),
        confirm: (row) => {
          confirmed.push(row.id);
          return Promise.resolve({ ok: true });
        },
        skip: (ids) => {
          skipped.push([...ids]);
          return Promise.resolve({ ok: true });
        },
      }),
    }),
    "pt-PT",
  );
  await settle();
  const instance = await createI18n("pt-PT");
  assert.equal(textByTestId(view.host, "review-description"), "COMPRA LOJA CASA");
  assert.equal(textByTestId(view.host, "review-default"), instance.t("review.default_scope"));
  assert.equal(textByTestId(view.host, "review-duplicate"), instance.t("review.duplicate"));
  assert.equal(textByTestId(view.host, "review-fees"), "TAXA TESTE");
  press(view.host, "review-confirm");
  await settle();
  assert.deepEqual(confirmed, ["line"]);
  assert.equal(textByTestId(view.host, "review-empty"), instance.t("review.empty"));
  view.unmount();
  const second = await renderWithLocale(
    createElement(ReviewScreen, {
      path: "/review",
      actions: actions({
        load: () => Promise.resolve({ cards: [card("line", "g1"), card("fee", "g1")], pending: 2, scopes, categories }),
        skip: (ids) => {
          skipped.push([...ids]);
          return Promise.resolve({ ok: true });
        },
      }),
    }),
    "pt-PT",
  );
  await settle();
  press(second.host, "review-skip-duplicate");
  await settle();
  assert.deepEqual(skipped.at(-1), ["line", "fee"]);
  second.unmount();
});

void test("an edited scope is saved before confirm and a new proposal stays on the card", async () => {
  const saved: string[] = [];
  let calls = 0;
  const view = await renderWithLocale(
    createElement(ReviewScreen, {
      path: "/review",
      actions: actions({
        load: () => {
          calls += 1;
          return Promise.resolve(calls === 1 ? refused(409, "not_found") : { cards: [card()], pending: 1, scopes, categories });
        },
        save: (row) => {
          saved.push(row.parts[0]?.scopeCode ?? "");
          return Promise.resolve({ ...row, hash: "b".repeat(64) });
        },
        confirm: () => Promise.resolve(refused(409, "proposal_changed", {
          proposal: {
            hash: "c".repeat(64),
            default_scope: false,
            allocations: [{ scope_code: "pessoal", category_code: "varias", amount_minor: -1000, source: "manual" }],
          },
        })),
      }),
    }),
    "pt-PT",
  );
  await settle();
  const instance = await createI18n("pt-PT");
  assert.equal(textByTestId(view.host, "review-error"), instance.t("errors:not_found"));
  press(view.host, "review-retry");
  await settle();
  await settle();
  const scope = view.host.querySelector("[data-testid='review-scope-0']");
  assert.ok(scope instanceof HTMLSelectElement);
  act(() => {
    scope.value = "pessoal";
    scope.dispatchEvent(new Event("change", { bubbles: true }));
  });
  press(view.host, "review-confirm");
  await settle();
  await settle();
  assert.deepEqual(saved, ["pessoal"]);
  assert.equal(textByTestId(view.host, "review-changed"), instance.t("review.changed"));
  const held = view.host.querySelector("[data-testid='review-confirm']");
  assert.ok(held instanceof HTMLButtonElement);
  view.unmount();
  const open = card();
  const part = open.parts[0];
  assert.ok(part !== undefined);
  const blocked = await renderWithLocale(
    createElement(ReviewScreen, {
      path: "/review",
      actions: actions({
        load: () => Promise.resolve({
          cards: [{ ...open, parts: [{ ...part, scopeCode: "" }] }, card("fee")],
          pending: 2,
          scopes,
          categories,
        }),
      }),
    }),
    "en",
  );
  await settle();
  assert.equal(textByTestId(blocked.host, "review-hold").length > 0, true);
  const save = blocked.host.querySelector("[data-testid='review-confirm']");
  assert.ok(save instanceof HTMLButtonElement);
  assert.equal(save.disabled, true);
  const section = blocked.host.querySelector("[data-testid='review-card']");
  assert.ok(section instanceof HTMLElement);
  act(() => {
    section.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", altKey: true, bubbles: true }));
    section.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    section.dispatchEvent(new KeyboardEvent("keydown", { key: "d", bubbles: true }));
    section.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
  });
  assert.equal(textByTestId(blocked.host, "review-description"), "TAXA TESTE");
  press(blocked.host, "review-skip-other");
  await settle();
  blocked.unmount();
});

void test("table mode confirms the selected page through the attestation dialog", async () => {
  const posted: { ids: string[]; total: number }[] = [];
  let loads = 0;
  const view = await renderWithLocale(
    createElement(ReviewScreen, {
      path: "/review",
      actions: actions({
        load: () => {
          loads += 1;
          return Promise.resolve({
            cards: [card("line", "g1"), card("fee", "g1"), { ...card("other", null, "pessoal"), band: "low" }, { ...card("blank", null), band: "" }],
            pending: 3,
            scopes,
            categories,
          });
        },
        bulk: (rows, summary) => {
          posted.push({ ids: rows.map((row) => row.id), total: summary.totalCount });
          if (posted.length === 1) {
            return Promise.resolve(refused(409, "attestation_mismatch"));
          }
          return Promise.resolve({ ok: true });
        },
      }),
    }),
    "pt-PT",
  );
  await settle();
  const instance = await createI18n("pt-PT");
  press(view.host, "review-mode-table");
  press(view.host, "review-select-high");
  const line = view.host.querySelector("[data-testid='review-check-line']");
  const fee = view.host.querySelector("[data-testid='review-check-fee']");
  const other = view.host.querySelector("[data-testid='review-check-other']");
  assert.ok(line instanceof HTMLInputElement && fee instanceof HTMLInputElement && other instanceof HTMLInputElement);
  assert.equal(line.checked, true);
  assert.equal(fee.checked, true);
  assert.equal(other.checked, false);
  assert.equal(view.host.querySelector("[data-testid='review-row-line']")?.getAttribute("data-default"), "true");
  press(view.host, "review-confirm-selected");
  assert.equal(textByTestId(view.host, "review-attest").includes(instance.t("review.attest_title")), true);
  const scope = view.host.querySelector("[data-testid='review-table-scope-line']");
  assert.ok(scope instanceof HTMLSelectElement);
  act(() => {
    scope.value = "pessoal";
    scope.dispatchEvent(new Event("change", { bubbles: true }));
  });
  assert.equal(textByTestId(view.host, "review-attest-stale"), instance.t("review.attest_stale"));
  const held = view.host.querySelector("[data-testid='review-attest-confirm']");
  assert.ok(held instanceof HTMLButtonElement);
  assert.equal(held.getAttribute("aria-disabled"), "true");
  press(view.host, "review-attest-cancel");
  const category = view.host.querySelector("[data-testid='review-table-category-line']");
  assert.ok(category instanceof HTMLSelectElement);
  act(() => {
    scope.value = "conjunta";
    scope.dispatchEvent(new Event("change", { bubbles: true }));
    category.value = "varias";
    category.dispatchEvent(new Event("change", { bubbles: true }));
  });
  press(view.host, "review-confirm-selected");
  press(view.host, "review-attest-confirm");
  await settle();
  await settle();
  assert.equal(textByTestId(view.host, "review-notice"), instance.t("errors:attestation_mismatch"));
  assert.equal(loads, 2);
  press(view.host, "review-select-high");
  press(view.host, "review-confirm-selected");
  press(view.host, "review-attest-confirm");
  await settle();
  assert.deepEqual(posted.map((item) => item.ids), [["line", "fee"], ["line", "fee"]]);
  assert.equal(posted[0]?.total, 2);
  assert.ok(view.host.querySelector("[data-testid='review-check-line']") === null);
  assert.ok(view.host.querySelector("[data-testid='review-check-other']") instanceof HTMLInputElement);
  view.unmount();
  let reloads = 0;
  const changed = await renderWithLocale(
    createElement(ReviewScreen, {
      path: "/review",
      actions: actions({
        load: () => {
          reloads += 1;
          return Promise.resolve({ cards: [card("line", "g1"), card("fee", "g1")], pending: 2, scopes, categories });
        },
        bulk: () => Promise.resolve(refused(409, "proposal_changed")),
      }),
    }),
    "en",
  );
  await settle();
  const english = await createI18n("en");
  press(changed.host, "review-mode-table");
  press(changed.host, "review-select-high");
  press(changed.host, "review-confirm-selected");
  press(changed.host, "review-attest-confirm");
  await settle();
  await settle();
  assert.equal(textByTestId(changed.host, "review-changed"), english.t("review.changed"));
  assert.equal(reloads, 2);
  changed.unmount();
  const blockedGroup = await renderWithLocale(
    createElement(ReviewScreen, {
      path: "/review",
      actions: actions({
        load: () => Promise.resolve({ cards: [card()], pending: 1, scopes, categories }),
        bulk: () => Promise.resolve(refused(409, "group_incomplete")),
      }),
    }),
    "en",
  );
  await settle();
  press(blockedGroup.host, "review-mode-table");
  press(blockedGroup.host, "review-select-high");
  press(blockedGroup.host, "review-confirm-selected");
  press(blockedGroup.host, "review-attest-confirm");
  await settle();
  assert.equal(textByTestId(blockedGroup.host, "review-notice"), english.t("errors:group_incomplete"));
  blockedGroup.unmount();
  const unknown = card();
  const part = unknown.parts[0];
  assert.ok(part !== undefined);
  const missing = await renderWithLocale(
    createElement(ReviewScreen, {
      path: "/review",
      actions: actions({
        load: () => Promise.resolve({
          cards: [{ ...unknown, parts: [{ ...part, scopeCode: "outra" }] }],
          pending: 1,
          scopes,
          categories,
        }),
      }),
    }),
    "en",
  );
  await settle();
  press(missing.host, "review-mode-table");
  press(missing.host, "review-select-high");
  press(missing.host, "review-confirm-selected");
  assert.equal(textByTestId(missing.host, "review-notice"), english.t("errors:scope_required"));
  assert.ok(missing.host.querySelector("[data-testid='review-attest']") === null);
  missing.unmount();
});

void test("a refused edit keeps the card, and a moved hash with no proposal reads again", async () => {
  let loads = 0;
  let saves = 0;
  const view = await renderWithLocale(
    createElement(ReviewScreen, {
      path: "/review",
      actions: actions({
        load: () => {
          loads += 1;
          return Promise.resolve({ cards: [card()], pending: 1, scopes, categories });
        },
        save: (row) => {
          saves += 1;
          return Promise.resolve(saves === 1 ? refused(409, "conflict") : { ...row, hash: "b".repeat(64) });
        },
        confirm: () => Promise.resolve(refused(409, "proposal_changed")),
      }),
    }),
    "en",
  );
  await settle();
  const instance = await createI18n("en");
  const scope = view.host.querySelector("[data-testid='review-scope-0']");
  assert.ok(scope instanceof HTMLSelectElement);
  act(() => {
    scope.value = "pessoal";
    scope.dispatchEvent(new Event("change", { bubbles: true }));
  });
  press(view.host, "review-confirm");
  await settle();
  await settle();
  assert.equal(textByTestId(view.host, "review-notice"), instance.t("errors:conflict"));
  assert.equal(loads, 1);
  press(view.host, "review-confirm");
  await settle();
  await settle();
  assert.equal(loads, 2);
  view.unmount();
});

void test("a split line lists every part in the table", async () => {
  const open = card();
  const part = open.parts[0];
  assert.ok(part !== undefined);
  const view = await renderWithLocale(
    createElement(ReviewScreen, {
      path: "/review",
      actions: actions({
        load: () => Promise.resolve({
          cards: [{ ...open, parts: [part, { ...part, scopeCode: "pessoal" }] }],
          pending: 1,
          scopes,
          categories,
        }),
      }),
    }),
    "en",
  );
  await settle();
  press(view.host, "review-mode-table");
  assert.ok(view.host.querySelector("[data-testid='review-table-scope-line']") === null);
  assert.ok(view.host.querySelector("[data-testid='review-table-category-line']") === null);
  assert.equal(view.host.textContent.includes(", "), true);
  view.unmount();
});

function change(host: ParentNode, testId: string, value: string): void {
  const node = host.querySelector(`[data-testid='${testId}']`);
  assert.ok(node instanceof HTMLSelectElement);
  act(() => {
    node.value = value;
    node.dispatchEvent(new Event("change", { bubbles: true }));
  });
}

/** A key as the browser sends it. False means the page took the native action. */
function key(host: ParentNode, testId: string, name: string, repeat = false): boolean {
  const node = host.querySelector(`[data-testid='${testId}']`);
  assert.ok(node instanceof HTMLElement);
  let allowed = true;
  act(() => {
    allowed = node.dispatchEvent(new KeyboardEvent("keydown", { key: name, repeat, bubbles: true, cancelable: true }));
  });
  return allowed;
}

const two = [...categories, { id: "c2", code: "lazer", label: { pt: "Lazer", en: "Leisure" } }];

/** Every write, in order, as `save:<id>:<category>` or `<call>:<id>:<hash>`. */
function recording(cards: readonly ReviewCard[], calls: string[], overrides: Partial<ReviewActions> = {}): ReviewActions {
  return actions({
    load: () => Promise.resolve({ cards, pending: cards.length, scopes, categories: two }),
    save: (row) => {
      calls.push(`save:${row.id}:${row.parts[0]?.categoryCode ?? ""}`);
      return Promise.resolve({ ...row, hash: "b".repeat(64) });
    },
    confirm: (row) => {
      calls.push(`confirm:${row.id}:${row.hash.slice(0, 1)}`);
      return Promise.resolve({ ok: true });
    },
    skip: (ids) => {
      calls.push(`skip:${ids.join(",")}`);
      return Promise.resolve({ ok: true });
    },
    bulk: (rows) => {
      calls.push(`bulk:${rows.map((row) => `${row.id}:${row.hash.slice(0, 1)}`).join(",")}`);
      return Promise.resolve({ ok: true });
    },
    ...overrides,
  });
}

async function inbox(given: ReviewActions) {
  const view = await renderWithLocale(createElement(ReviewScreen, { path: "/review", actions: given }), "en");
  await settle();
  return view;
}

async function finish(): Promise<void> {
  for (let turn = 0; turn < 8; turn += 1) {
    await settle();
  }
}

void test("a card key leaves the key of a focused control alone", async () => {
  const calls: string[] = [];
  const view = await inbox(recording([card(), card("other")], calls));
  for (const button of ["review-prev", "review-next", "review-skip-duplicate", "review-skip-other", "review-confirm"]) {
    assert.equal(key(view.host, button, "Enter"), true);
  }
  for (const name of ["Enter", "d", "x", "ArrowRight"]) {
    key(view.host, "review-scope-0", name);
    key(view.host, "review-category-0", name);
  }
  await finish();
  assert.deepEqual(calls, []);
  assert.equal(textByTestId(view.host, "review-place"), (await createI18n("en")).t("review.place", { index: 1, total: 2 }));
  view.unmount();
});

void test("card keys still work on the card, and a held key does nothing", async () => {
  const calls: string[] = [];
  const view = await inbox(recording([card(), card("other")], calls));
  const section = view.host.querySelector("[data-testid='review-card']");
  assert.ok(section instanceof HTMLElement);
  assert.equal(section.getAttribute("tabindex"), "-1");
  assert.equal(key(view.host, "review-confirm", "Enter", true), false);
  key(view.host, "review-card", "Enter", true);
  key(view.host, "review-card", "d", true);
  await finish();
  assert.deepEqual(calls, []);
  key(view.host, "review-next", "d");
  await finish();
  key(view.host, "review-card", "Enter");
  await finish();
  assert.deepEqual(calls, ["skip:line", "confirm:other:a"]);
  view.unmount();
});

void test("a category changed in the table is saved before the bulk confirm", async () => {
  const calls: string[] = [];
  const view = await inbox(recording([card("line"), card("other")], calls));
  press(view.host, "review-mode-table");
  change(view.host, "review-table-category-line", "lazer");
  press(view.host, "review-select-high");
  press(view.host, "review-confirm-selected");
  press(view.host, "review-attest-confirm");
  await finish();
  assert.deepEqual(calls, ["save:line:lazer", "bulk:line:b,other:a"]);
  view.unmount();
});

void test("one failed save stops the bulk confirm and registers nothing", async () => {
  const calls: string[] = [];
  let refuse = true;
  const view = await inbox(recording([card("line"), card("other")], calls, {
    save: (row) => {
      calls.push(`save:${row.id}`);
      const failed = row.id === "other" && refuse;
      return Promise.resolve(failed ? refused(409, "conflict") : { ...row, hash: "b".repeat(64) });
    },
  }));
  press(view.host, "review-mode-table");
  change(view.host, "review-table-category-line", "lazer");
  change(view.host, "review-table-category-other", "lazer");
  press(view.host, "review-select-high");
  press(view.host, "review-confirm-selected");
  press(view.host, "review-attest-confirm");
  await finish();
  const instance = await createI18n("en");
  assert.deepEqual(calls, ["save:line", "save:other"]);
  assert.equal(textByTestId(view.host, "review-notice"), instance.t("errors:conflict"));
  assert.equal(textByTestId(view.host, "review-unsaved"), instance.t("review.unsaved"));
  assert.ok(view.host.querySelector("[data-testid='review-attest']") === null);
  const kept = view.host.querySelector("[data-testid='review-table-category-other']");
  assert.ok(kept instanceof HTMLSelectElement);
  assert.equal(kept.value, "lazer");
  refuse = false;
  calls.length = 0;
  press(view.host, "review-confirm-selected");
  press(view.host, "review-attest-confirm");
  await finish();
  assert.deepEqual(calls, ["save:other", "bulk:line:b,other:b"]);
  assert.ok(view.host.querySelector("[data-testid='review-unsaved']") === null);
  view.unmount();
});

void test("an edited card is saved before confirm after moving away and back", async () => {
  const calls: string[] = [];
  const view = await inbox(recording([card("line"), card("other")], calls));
  press(view.host, "review-next");
  change(view.host, "review-category-0", "lazer");
  press(view.host, "review-confirm");
  await finish();
  assert.deepEqual(calls, ["save:other:lazer", "confirm:other:b"]);
  view.unmount();
});

void test("an edit on a fee in the table is saved when the group is confirmed from the card", async () => {
  const calls: string[] = [];
  const view = await inbox(recording([card("line", "g1"), card("fee", "g1")], calls));
  press(view.host, "review-mode-table");
  change(view.host, "review-table-category-fee", "lazer");
  press(view.host, "review-mode-cards");
  press(view.host, "review-confirm");
  await finish();
  assert.deepEqual(calls, ["save:fee:lazer", "confirm:line:a"]);
  view.unmount();
});

void test("the draft cannot be edited while a confirm is being written", async () => {
  const view = await inbox(recording([card("line"), card("other")], [], {
    confirm: () => new Promise(() => undefined),
    bulk: () => new Promise(() => undefined),
  }));
  press(view.host, "review-confirm");
  await finish();
  const scope = view.host.querySelector("[data-testid='review-scope-0']");
  assert.ok(scope instanceof HTMLSelectElement);
  assert.equal(scope.disabled, true);
  press(view.host, "review-mode-table");
  const check = view.host.querySelector("[data-testid='review-check-other']");
  const category = view.host.querySelector("[data-testid='review-table-category-other']");
  assert.ok(check instanceof HTMLInputElement && category instanceof HTMLSelectElement);
  assert.equal(check.disabled, true);
  assert.equal(category.disabled, true);
  view.unmount();
});

async function openedInbox(overrides: Partial<ReviewActions>) {
  const view = await renderWithLocale(createElement(ReviewScreen, { path: "/review", actions: actions(overrides) }), "pt-PT");
  await settle();
  return view;
}

/** The fee moved: the engine names it, not the clicked line. */
function movedFee() {
  return refused(409, "proposal_changed", {
    row_id: "fee",
    proposal: { hash: "c".repeat(64), allocations: [{ scope_code: "pessoal", category_code: "varias", amount_minor: -1000, source: "rule", tags: [] }] },
  });
}

function tableScope(host: ParentNode, id: string): string | undefined {
  return host.querySelector<HTMLSelectElement>(`[data-testid='review-table-scope-${id}']`)?.value;
}

const grouped = () => Promise.resolve({ cards: [card("line", "g1"), card("fee", "g1")], pending: 2, scopes, categories });

void test("a grouped card confirms with its members, and reloads the row the engine names", async () => {
  const sent: string[] = [];
  let loads = 0;
  const view = await openedInbox({
    load: () => {
      loads += 1;
      return grouped();
    },
    confirm: (head, others) => {
      sent.push(`${head.id}+${(others ?? []).map((item) => item.id).join(",")}`);
      return Promise.resolve(movedFee());
    },
  });
  press(view.host, "review-confirm");
  await settle();
  press(view.host, "review-mode-table");
  assert.deepEqual(sent, ["line+fee"]);
  assert.equal(tableScope(view.host, "fee"), "pessoal");
  assert.equal(tableScope(view.host, "line"), "conjunta");
  assert.equal(loads, 1);
  view.unmount();
});

void test("a bulk confirm reloads the row the engine names and keeps the queue", async () => {
  let loads = 0;
  const view = await openedInbox({
    load: () => {
      loads += 1;
      return grouped();
    },
    bulk: () => Promise.resolve(movedFee()),
  });
  press(view.host, "review-mode-table");
  press(view.host, "review-select-high");
  press(view.host, "review-confirm-selected");
  press(view.host, "review-attest-confirm");
  await settle();
  assert.equal(tableScope(view.host, "fee"), "pessoal");
  assert.equal(view.host.querySelector("[data-testid='review-changed']") !== null, true);
  assert.equal(loads, 1);
  view.unmount();
});

void test("an incomplete group reads the queue again", async () => {
  let loads = 0;
  const view = await openedInbox({
    load: () => {
      loads += 1;
      return grouped();
    },
    confirm: () => Promise.resolve(refused(422, "group_incomplete")),
    skip: () => Promise.resolve(refused(422, "group_incomplete")),
  });
  press(view.host, "review-confirm");
  await settle();
  press(view.host, "review-skip-duplicate");
  await settle();
  assert.equal(loads, 3);
  view.unmount();
});
