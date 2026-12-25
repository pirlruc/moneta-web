import assert from "node:assert/strict";
import { test } from "node:test";

import { act, createElement } from "react";

import { createApi } from "../api/client.ts";
import { reviewActions } from "../api/review.ts";
import { taxonomyActions } from "../api/taxonomy.ts";
import type { SessionUser } from "../domain/session.ts";
import { createI18n } from "../i18n/index.ts";
import { renderWithLocale, textByTestId } from "../test/render.tsx";
import { byRole, write } from "../test/roles.ts";
import { App } from "./App.tsx";
import { expireSession } from "./session.ts";

const user: SessionUser = { id: "1", username: "ada", displayName: "Ada", locale: "en" };

function json(status: number, body: unknown): Response {
  return Response.json(body, { status });
}

function apiWith(fetch: (request: Request) => Promise<Response>) {
  return createApi("https://moneta.test", {
    cookie: () => "",
    onUnauthorized: expireSession,
    fetch,
  });
}

async function settle(): Promise<void> {
  for (let step = 0; step < 5; step += 1) {
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)); });
  }
}

async function shell(path: string, fetch: (request: Request) => Promise<Response>) {
  const instance = await createI18n("en");
  window.history.replaceState(null, "", path);
  const view = await renderWithLocale(
    createElement(App, { instance, api: apiWith(fetch), user, path, theme: "light" }),
    "en",
  );
  await settle();
  return { instance, view };
}

void test("a refusal keeps its code through the real client", async () => {
  const { skip } = reviewActions(apiWith(() => Promise.resolve(json(409, { code: "group_incomplete" }))));
  const result = await skip(["a"], "duplicate");
  assert.equal("code" in result ? result.code : "", "group_incomplete");
});

void test("a CSV export is text through the real client", async () => {
  const actions = taxonomyActions(apiWith(() => Promise.resolve(new Response("a;b\n1;2\n", {
    status: 200,
    headers: { "content-type": "text/csv" },
  }))));
  const result = await actions.loadExport({ from: "2099-01-01", to: "2099-12-31", lang: "en", dialect: "rfc4180" });
  assert.equal("text" in result ? result.text : "", "a;b\n1;2\n");
});

void test("a failed fetch shows a message and a retry that works", async () => {
  let online = false;
  const { instance, view } = await shell("/joint", () => online
    ? Promise.resolve(json(200, { mode: "corrected", group: "month", pending: { count: 0, total_minor: 0 }, periods: [] }))
    : Promise.reject(new TypeError("network down")));
  assert.equal(textByTestId(view.host, "joint-error"), instance.t("errors:offline"));
  const retry = view.host.querySelector("[data-testid='joint-retry']");
  assert.ok(retry instanceof HTMLButtonElement);
  assert.ok(retry.closest("[role='alert']"));
  online = true;
  act(() => { retry.click(); });
  await settle();
  assert.equal(textByTestId(view.host, "joint-empty"), instance.t("report.none"));
  view.unmount();
});

void test("back and forward change the page", async () => {
  const { instance, view } = await shell("/settings/profile", () => Promise.resolve(json(200, { items: [] })));
  const link = view.host.querySelector("[data-testid='nav-categories']");
  assert.ok(link instanceof HTMLAnchorElement);
  act(() => { link.click(); });
  await settle();
  assert.equal(textByTestId(view.host, "page-title"), instance.t("nav.categories"));
  await act(async () => {
    window.history.back();
    await new Promise((resolve) => setTimeout(resolve, 20));
  });
  await settle();
  assert.equal(textByTestId(view.host, "page-title"), instance.t("nav.settings"));
  view.unmount();
});

void test("an expired session shows sign-in and returns to the same page", async () => {
  let signedIn = false;
  const { view } = await shell("/transactions?q=loja", (request) => {
    if (request.url.endsWith("/api/v1/auth/login")) {
      signedIn = true;
      return Promise.resolve(json(200, { id: "1", username: "ada", display_name: "Ada", locale: "en" }));
    }
    return Promise.resolve(signedIn ? json(200, { items: [] }) : json(401, { code: "unauthenticated" }));
  });
  const form = view.host.querySelector("form.login-form");
  assert.ok(form instanceof HTMLFormElement);
  await write(byRole(form, "textbox", "Username"), "ada");
  await write(byRole(form, "textbox", "Password"), "phrase");
  act(() => { form.requestSubmit(); });
  await settle();
  assert.ok(view.host.querySelector("form.login-form") === null);
  assert.equal(`${window.location.pathname}${window.location.search}`, "/transactions");
  assert.deepEqual(window.history.state, { q: "loja" });
  assert.notEqual(view.host.querySelector("[data-testid='txn-empty']"), null);
  view.unmount();
});
