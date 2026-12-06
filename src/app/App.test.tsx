import assert from "node:assert/strict";
import { test } from "node:test";

import { createElement } from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";

import { App } from "../app/App.tsx";
import { createI18n } from "../i18n/index.ts";

async function textFor(ready: boolean, locale: "pt-PT" | "en"): Promise<string> {
  const instance = await createI18n(locale);
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  flushSync(() => {
    root.render(createElement(App, { instance, ready }));
  });
  const title = host.querySelector("[data-testid='title']");
  const text = title?.textContent ?? "";
  root.unmount();
  host.remove();
  return text;
}

void test("the shell title follows the locale and the ready flag", async () => {
  const pt = await createI18n("pt-PT");
  const en = await createI18n("en");
  assert.equal(await textFor(false, "pt-PT"), pt.t("app.title"));
  assert.equal(await textFor(true, "pt-PT"), pt.t("app.ready"));
  assert.equal(await textFor(false, "en"), en.t("app.title"));
});
