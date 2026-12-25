import assert from "node:assert/strict";
import { test } from "node:test";

import { act, type ComponentProps } from "react";

import { refused } from "../api/outcome.ts";
import { createI18n } from "../i18n/index.ts";
import { errorText } from "../i18n/messages.ts";
import { renderWithLocale, textByTestId } from "../test/render.tsx";
import { byRole, click, descriptionOf, write } from "../test/roles.ts";
import { LoginForm } from "./LoginForm.tsx";

const nothing = () => undefined;
const answered = () => Promise.resolve();

function form(props: Partial<ComponentProps<typeof LoginForm>> = {}) {
  return <LoginForm failure={null} onSubmit={answered} onLocale={nothing} {...props} />;
}

/** Enter in a field presses the submit button, unless the page stops it. */
async function send(host: ParentNode): Promise<void> {
  await click(byRole(host, "button", "Sign in"));
}

void test("the sign-in form follows the locale and shows why it was refused", async () => {
  for (const locale of ["pt-PT", "en"] as const) {
    const instance = await createI18n(locale);
    const plain = await renderWithLocale(form(), locale);
    assert.equal(textByTestId(plain.host, "title"), instance.t("app.title"));
    byRole(plain.host, "button", instance.t("login.submit"));
    assert.ok(plain.host.querySelector("[data-testid='login-error']") === null);
    plain.unmount();
    for (const [status, code] of [[429, "locked"], [429, "rate_limited"], [401, "invalid_credentials"], [503, "database_unavailable"]] as const) {
      const view = await renderWithLocale(form({ failure: refused(status, code) }), locale);
      assert.equal(byRole(view.host, "alert").textContent, errorText(instance, code));
      view.unmount();
    }
  }
});

void test("a refusal says in plain words how long to wait", async () => {
  for (const [status, code, wait, text] of [
    [429, "rate_limited", 120, "Too many attempts. Try again in 2 min."],
    [503, "busy", 5, "The server is busy. Try again. Try again in 5 s."],
  ] as const) {
    const view = await renderWithLocale(form({ failure: { ...refused(status, code), retryAfter: wait } }), "en");
    assert.equal(byRole(view.host, "alert").textContent, text);
    view.unmount();
  }
});

void test("a password manager knows both fields, and the pressed language is the one on screen", async () => {
  const chosen: string[] = [];
  const view = await renderWithLocale(form({ onLocale: (locale) => { chosen.push(locale); } }), "en");
  const name = byRole(view.host, "textbox", "Username");
  const password = byRole(view.host, "textbox", "Password");
  assert.equal(name.getAttribute("autocomplete"), "username");
  assert.equal(password.getAttribute("autocomplete"), "current-password");
  assert.ok(name.hasAttribute("required") && password.hasAttribute("required"));
  const language = byRole(view.host, "group", "Language");
  assert.equal(byRole(language, "button", "English").getAttribute("aria-pressed"), "true");
  assert.equal(byRole(language, "button", "Portuguese").getAttribute("aria-pressed"), "false");
  await click(byRole(language, "button", "Portuguese"));
  assert.deepEqual(chosen, ["pt-PT"]);
  view.unmount();
});

void test("an empty field is named and gets the focus, and nothing is sent", async () => {
  const sent: string[][] = [];
  const view = await renderWithLocale(form({ onSubmit: (...given) => { sent.push(given); return answered(); } }), "en");
  const name = byRole(view.host, "textbox", "Username");
  const password = byRole(view.host, "textbox", "Password");
  assert.equal(name.getAttribute("aria-invalid"), "false");
  await send(view.host);
  assert.ok(document.activeElement === name);
  assert.equal(descriptionOf(name), "Fill in this field.");
  await write(name, "ada");
  assert.equal(name.getAttribute("aria-invalid"), "false");
  await send(view.host);
  assert.ok(document.activeElement === password);
  assert.deepEqual(sent, []);
  await write(password, "phrase");
  await send(view.host);
  assert.deepEqual(sent, [["ada", "phrase"]]);
  view.unmount();
});

void test("the button says that it is signing in, and a second try waits for the answer", async () => {
  let release = nothing as () => void;
  let sent = 0;
  const onSubmit = () => {
    sent += 1;
    return new Promise<void>((resolve) => { release = resolve; });
  };
  const view = await renderWithLocale(form({ onSubmit }), "en");
  await write(byRole(view.host, "textbox", "Username"), "ada");
  await write(byRole(view.host, "textbox", "Password"), "phrase");
  await send(view.host);
  const busy = byRole(view.host, "button", "Signing in…");
  assert.equal(busy.getAttribute("aria-disabled"), "true");
  await click(busy);
  act(() => { view.host.querySelector("form")?.requestSubmit(); });
  assert.equal(sent, 1);
  await act(async () => { release(); await Promise.resolve(); });
  await send(view.host);
  assert.equal(sent, 2);
  view.unmount();
});
