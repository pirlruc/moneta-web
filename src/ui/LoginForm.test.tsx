import assert from "node:assert/strict";
import { test } from "node:test";

import { createElement } from "react";

import { refused } from "../api/outcome.ts";
import { createI18n } from "../i18n/index.ts";
import { errorText } from "../i18n/messages.ts";
import { renderWithLocale, textByTestId } from "../test/render.tsx";
import { LoginForm } from "./LoginForm.tsx";

void test("the sign-in form follows the locale and shows lockout", async () => {
  for (const locale of ["pt-PT", "en"] as const) {
    const instance = await createI18n(locale);
    const plain = await renderWithLocale(
      createElement(LoginForm, { failure: null, onSubmit() { return undefined; }, onLocale() { return undefined; } }),
      locale,
    );
    assert.notEqual(plain.host.querySelector("[data-testid='login-username']"), null);
    assert.equal(textByTestId(plain.host, "title"), instance.t("app.title"));
    assert.equal(textByTestId(plain.host, "login-submit"), instance.t("login.submit"));
    assert.equal(textByTestId(plain.host, "locale-pt-PT"), instance.t("locale.pt"));
    assert.equal(plain.host.querySelector("[data-testid='login-error']"), null);
    plain.unmount();
    const failed = await renderWithLocale(
      createElement(LoginForm, {
        failure: refused(429, "locked"),
        onSubmit() { return undefined; },
        onLocale() { return undefined; },
      }),
      locale,
    );
    assert.equal(textByTestId(failed.host, "login-error"), errorText(instance, "locked"));
    const wrong = await renderWithLocale(
      createElement(LoginForm, {
        failure: refused(401, "invalid_credentials"),
        onSubmit() { return undefined; },
        onLocale() { return undefined; },
      }),
      locale,
    );
    assert.equal(textByTestId(wrong.host, "login-error"), errorText(instance, "invalid_credentials"));
    wrong.unmount();
    failed.unmount();
  }
});
