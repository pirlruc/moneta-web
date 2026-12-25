import assert from "node:assert/strict";
import { test } from "node:test";

import { createApi } from "../api/client.ts";
import { PRE_LOGIN_LOCALE_KEY } from "../i18n/locale.ts";
import { createI18n } from "../i18n/index.ts";
import { THEME_KEY } from "../domain/theme.ts";
import { shellDeps } from "./deps.ts";

void test("shell dependencies update the document and the session", async () => {
  const instance = await createI18n("pt-PT");
  const api = createApi("https://moneta.test", {
    cookie: () => "",
    onUnauthorized() { return undefined; },
    fetch: () => Promise.resolve(Response.json({ id: "1", username: "ada", display_name: "Ada", locale: "en" })),
  });
  const deps = shellDeps(instance, api, false);
  assert.equal(deps.signedIn, false);
  deps.rememberLocale("en");
  assert.equal(localStorage.getItem(PRE_LOGIN_LOCALE_KEY), "en");
  deps.applyLocale("en");
  await new Promise((resolve) => {
    setTimeout(resolve, 0);
  });
  assert.equal(document.documentElement.lang, "en");
  deps.applyTheme("dark");
  assert.equal(localStorage.getItem(THEME_KEY), "dark");
  assert.equal(document.documentElement.dataset.theme, "dark");
  const entered = await deps.submit("ada", "phrase");
  assert.equal("user" in entered ? entered.user.locale : "", "en");
  const saved = await deps.saveLocale("en");
  assert.equal("locale" in saved ? saved.locale : "", "en");
  assert.equal(await deps.logout(), null);
  window.history.replaceState(null, "", "/login");
  assert.equal(deps.arrive(), "/dashboard");
});
