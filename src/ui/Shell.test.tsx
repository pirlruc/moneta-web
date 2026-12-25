import assert from "node:assert/strict";
import { test } from "node:test";

import { createElement } from "react";

import { createI18n } from "../i18n/index.ts";
import { renderWithLocale, textByTestId } from "../test/render.tsx";
import { Shell } from "./Shell.tsx";

void test("the shell names pages in the active language", async () => {
  for (const locale of ["pt-PT", "en"] as const) {
    const instance = await createI18n(locale);
    const view = await renderWithLocale(
      createElement(Shell, {
        path: "/import",
        theme: "light",
        palette: true,
        onNavigate() { return undefined; },
        onTheme() { return undefined; },
        onLocale() { return undefined; },
        onPalette() { return undefined; },
        onSignOut() { return undefined; },
      }),
      locale,
    );
    assert.equal(textByTestId(view.host, "nav-import"), instance.t("nav.import"));
    assert.equal(textByTestId(view.host, "page-title"), instance.t("nav.import"));
    assert.equal(textByTestId(view.host, "theme-toggle"), instance.t("theme.dark"));
    assert.equal(textByTestId(view.host, "sign-out"), instance.t("shell.sign_out"));
    assert.equal(textByTestId(view.host, "command-find"), "");
    assert.equal(textByTestId(view.host, "command-nav-dashboard"), instance.t("nav.dashboard"));
    view.unmount();
    const dark = await renderWithLocale(
      createElement(Shell, {
        path: "/missing",
        theme: "dark",
        palette: false,
        onNavigate() { return undefined; },
        onTheme() { return undefined; },
        onLocale() { return undefined; },
        onPalette() { return undefined; },
        onSignOut() { return undefined; },
      }),
      locale,
    );
    assert.equal(textByTestId(dark.host, "page-title"), instance.t("page.unknown"));
    assert.equal(textByTestId(dark.host, "theme-toggle"), instance.t("theme.light"));
    assert.equal(dark.host.querySelector("[data-testid='command-palette']"), null);
    dark.unmount();
  }
});

void test("the navigation has a heading for each group", async () => {
  const instance = await createI18n("en");
  const view = await renderWithLocale(
    createElement(Shell, {
      path: "/statements",
      theme: "light",
      palette: false,
      onNavigate() { return undefined; },
      onTheme() { return undefined; },
      onLocale() { return undefined; },
      onPalette() { return undefined; },
      onSignOut() { return undefined; },
    }),
    "en",
  );
  assert.deepEqual(
    [...view.host.querySelectorAll("nav h2")].map((node) => node.textContent),
    ["Daily", "Household", "Analysis", "Setup"],
  );
  assert.equal(textByTestId(view.host, "page-title"), instance.t("nav.statements"));
  view.unmount();
});
