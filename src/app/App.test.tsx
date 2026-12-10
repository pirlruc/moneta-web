import assert from "node:assert/strict";
import { test } from "node:test";

import { act, createElement } from "react";

import { createApi } from "../api/client.ts";
import { App } from "../app/App.tsx";
import type { SessionUser } from "../domain/session.ts";
import { createI18n } from "../i18n/index.ts";
import { renderWithLocale, textByTestId } from "../test/render.tsx";

const user: SessionUser = { id: "1", username: "ada", displayName: "Ada", locale: "pt-PT" };

void test("a signed-out visit is the form and a session opens the shell", async () => {
  const api = createApi("https://moneta.test", {
    cookie: () => "",
    onUnauthorized() { return undefined; },
    fetch: () => Promise.resolve(new Response(JSON.stringify({
      month: "2099-04",
      pending: { count: 0, total_minor: 0 },
      transfer_minor: null,
      items: [],
    }), { status: 200, headers: { "content-type": "application/json" } })),
  });
  for (const locale of ["pt-PT", "en"] as const) {
    const instance = await createI18n(locale);
    const signedOut = await renderWithLocale(
      createElement(App, { instance, api, user: null, path: "/login", theme: "light" }),
      locale,
    );
    assert.equal(textByTestId(signedOut.host, "login-submit"), instance.t("login.submit"));
    signedOut.unmount();
    const signedIn = await renderWithLocale(
      createElement(App, { instance, api, user, path: "/login", theme: "dark" }),
      locale,
    );
    assert.equal(textByTestId(signedIn.host, "page-title"), instance.t("nav.dashboard"));
    signedIn.unmount();
  }
});

void test("the import path renders the wizard under the shell title", async () => {
  const api = createApi("https://moneta.test", {
    cookie: () => "",
    onUnauthorized() { return undefined; },
    fetch: () => Promise.resolve(new Response(JSON.stringify({ items: [], next_cursor: null }), {
      status: 200,
      headers: { "content-type": "application/json" },
    })),
  });
  const instance = await createI18n("pt-PT");
  const view = await renderWithLocale(
    createElement(App, { instance, api, user, path: "/import", theme: "light" }),
    "pt-PT",
  );
  await act(async () => {
    await Promise.resolve();
  });
  assert.equal(textByTestId(view.host, "page-title"), instance.t("nav.import"));
  assert.equal(textByTestId(view.host, "import-upload"), instance.t("import.upload"));
  view.unmount();
  const ledger = await renderWithLocale(
    createElement(App, { instance, api, user, path: "/transactions", theme: "light" }),
    "pt-PT",
  );
  await act(async () => {
    for (let step = 0; step < 8; step += 1) {
      await Promise.resolve();
    }
  });
  assert.equal(textByTestId(ledger.host, "txn-empty"), instance.t("txn.empty"));
  ledger.unmount();
  const review = await renderWithLocale(
    createElement(App, { instance, api, user, path: "/review", theme: "light" }),
    "pt-PT",
  );
  await act(async () => {
    for (let step = 0; step < 8; step += 1) {
      await Promise.resolve();
    }
  });
  assert.equal(textByTestId(review.host, "review-empty"), instance.t("review.empty"));
  review.unmount();
});
