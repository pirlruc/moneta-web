import assert from "node:assert/strict";
import { test } from "node:test";

import { createElement } from "react";

import { App } from "../app/App.tsx";
import { createI18n } from "../i18n/index.ts";
import { renderWithLocale, textByTestId } from "../test/render.tsx";

void test("the shell title follows the locale and the ready flag", async () => {
  for (const locale of ["pt-PT", "en"] as const) {
    for (const ready of [false, true]) {
      const instance = await createI18n(locale);
      const view = await renderWithLocale(createElement(App, { instance, ready }), locale);
      const key = ready ? "app.ready" : "app.title";
      assert.equal(textByTestId(view.host, "title"), instance.t(key));
      assert.equal(textByTestId(view.host, "absent"), "");
      assert.equal(document.documentElement.lang, locale);
      assert.equal(document.title, instance.t("app.title"));
      view.unmount();
    }
  }
});
