import assert from "node:assert/strict";
import { test } from "node:test";

import { act, createElement } from "react";

import { createI18n } from "../i18n/index.ts";
import { answer, fakeApi } from "../test/api.ts";
import { renderWithLocale, textByTestId } from "../test/render.tsx";
import { App } from "./App.tsx";
import { Boot } from "./Boot.tsx";
import { expireSession } from "./session.ts";

const user = { id: "1", username: "ada", displayName: "Ada", locale: "en" } as const;
const wire = { id: "1", username: "ada", display_name: "Ada", locale: "en" };

async function settle(): Promise<void> {
  for (let step = 0; step < 5; step += 1) {
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)); });
  }
}

function element(host: ParentNode, selector: string): Element {
  const found = host.querySelector(selector);
  assert.ok(found !== null, selector);
  return found;
}

function button(host: ParentNode, testId: string): HTMLElement {
  return element(host, `[data-testid='${testId}']`) as HTMLElement;
}

function description(host: ParentNode): HTMLInputElement {
  return element(host, "[data-testid='cash-description']") as HTMLInputElement;
}

function submitSignIn(host: ParentNode): Promise<void> {
  type(element(host, "[name='username']") as HTMLInputElement, "ada");
  type(element(host, "[name='password']") as HTMLInputElement, "phrase");
  act(() => { (element(host, "form.login-form") as HTMLFormElement).requestSubmit(); });
  return settle();
}

function press(host: ParentNode, testId: string): Promise<void> {
  act(() => { button(host, testId).click(); });
  return settle();
}

function type(input: HTMLInputElement, value: string): void {
  act(() => {
    // React watches the instance, so the write goes through the prototype setter.
    Reflect.set(window.HTMLInputElement.prototype, "value", value, input);
    input.dispatchEvent(new window.Event("input", { bubbles: true }));
  });
}

async function shell(path: string, reply: (request: Request) => Response) {
  const instance = await createI18n("en");
  window.history.replaceState(null, "", path);
  const api = fakeApi(reply, { onUnauthorized: expireSession });
  const view = await renderWithLocale(
    createElement(App, { instance, api, user, path, theme: "light" }),
    "en",
  );
  await settle();
  return { instance, view, api };
}

void test("parallel 401s show one form and keep what was typed", async () => {
  let live = true;
  let account = "1";
  const { instance, view, api } = await shell("/cash", (request) => {
    if (request.url.endsWith("/auth/login")) {
      live = true;
      return answer(200, { ...wire, id: account });
    }
    return live ? answer(200, { pending: { count: 0, total_minor: 0 }, months: [], lines: [], items: [] }) : answer(401, { code: "unauthenticated" });
  });
  type(description(view.host), "coffee");
  live = false;
  await act(async () => {
    await Promise.all([api.GET("/api/v1/auth/me"), api.GET("/api/v1/auth/me")]);
  });
  await settle();
  assert.equal(view.host.querySelectorAll("form.login-form").length, 1);
  assert.equal(textByTestId(view.host, "login-expired"), instance.t("session.expired"));
  assert.equal(document.title, instance.t("title.document", { page: instance.t("login.submit"), app: instance.t("app.title") }));
  await submitSignIn(view.host);
  assert.ok(view.host.querySelector("form.login-form") === null);
  assert.equal(description(view.host).value, "coffee");
  account = "2";
  act(() => { expireSession(); });
  await submitSignIn(view.host);
  assert.equal(description(view.host).value, "");
  view.unmount();
});

void test("a navigation sets the title and focuses the heading", async () => {
  const { instance, view } = await shell("/settings/profile", () => answer(200, { items: [] }));
  assert.equal(document.title, instance.t("title.document", { page: instance.t("nav.settings"), app: instance.t("app.title") }));
  assert.notEqual(document.activeElement?.getAttribute("data-testid"), "page-title");
  await press(view.host, "nav-categories");
  assert.equal(document.title, instance.t("title.document", { page: instance.t("nav.categories"), app: instance.t("app.title") }));
  assert.equal(document.activeElement?.getAttribute("data-testid"), "page-title");
  view.unmount();
});

void test("sign-out that fails stays signed in, and an ended session signs out", async () => {
  let status = 503;
  const { instance, view } = await shell("/settings/profile", (request) => request.url.endsWith("/auth/logout")
    ? answer(status, { code: status === 503 ? "database_unavailable" : "unauthenticated" })
    : answer(200, { items: [] }));
  await press(view.host, "user-menu");
  await press(view.host, "sign-out");
  assert.equal(textByTestId(view.host, "shell-error"), instance.t("errors:database_unavailable"));
  status = 401;
  await press(view.host, "user-menu");
  await press(view.host, "sign-out");
  assert.ok(view.host.querySelector("[data-testid='sidebar']") === null);
  assert.ok(view.host.querySelector("[data-testid='login-expired']") === null);
  assert.equal(window.location.pathname, "/login");
  view.unmount();
});

void test("boot asks again after a failed session read", async () => {
  let online = false;
  window.history.replaceState(null, "", "/settings/profile");
  const instance = await createI18n("en");
  const api = fakeApi((request) => {
    if (!online) {
      return answer(502);
    }
    return answer(200, request.url.endsWith("/auth/me") ? wire : { items: [] });
  });
  const view = await renderWithLocale(createElement(Boot, { instance, api, theme: "light" }), "en");
  await settle();
  assert.equal(textByTestId(view.host, "boot-error"), instance.t("errors:unknown_status", { status: 502 }));
  online = true;
  await press(view.host, "boot-retry");
  assert.equal(textByTestId(view.host, "page-title"), instance.t("nav.settings"));
  view.unmount();
});
