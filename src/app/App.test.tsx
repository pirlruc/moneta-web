import assert from "node:assert/strict";
import { test } from "node:test";

import { createElement } from "react";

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
