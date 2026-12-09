import assert from "node:assert/strict";
import { test } from "node:test";

import { act, createElement } from "react";

import type { ReviewActions } from "../api/review.ts";
import type { ReviewCard } from "../domain/review.ts";
import { createI18n } from "../i18n/index.ts";
import { renderWithLocale, textByTestId } from "../test/render.tsx";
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
          return Promise.resolve(calls === 1 ? { code: "not_found" } : { cards: [card()], pending: 1, scopes, categories });
        },
        save: (row) => {
          saved.push(row.parts[0]?.scopeCode ?? "");
          return Promise.resolve({ ...row, hash: "b".repeat(64) });
        },
        confirm: () => Promise.resolve({
          ok: false,
          code: "proposal_changed",
          proposal: {
            hash: "c".repeat(64),
            default_scope: false,
            allocations: [{ scope_code: "pessoal", category_code: "varias", amount_minor: -1000, source: "manual" }],
          },
        }),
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
    section.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
  });
  assert.equal(textByTestId(blocked.host, "review-description"), "TAXA TESTE");
  press(blocked.host, "review-skip-other");
  await settle();
  blocked.unmount();
});
