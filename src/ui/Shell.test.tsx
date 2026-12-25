import assert from "node:assert/strict";
import { test } from "node:test";

import { act, useState, type ReactNode } from "react";

import type { Locale } from "../domain/format.ts";
import type { Theme } from "../domain/theme.ts";
import { createI18n } from "../i18n/index.ts";
import { renderWithLocale, textByTestId } from "../test/render.tsx";
import { allByRole, byRole, click, nameOf, press } from "../test/roles.ts";
import { Shell } from "./Shell.tsx";

const ADA = "Ada Exemplo";
const PAGES = "Pages";
const MAIN_PAGES = "Main pages";
const ACCOUNT = "Account of Ada Exemplo";

/** What the shell asked for, in order. */
type Asked = [what: "go" | "theme" | "locale" | "palette" | "out", value?: string][];

function Held({ start, asked, waiting, palette = false }: {
  readonly start: string;
  readonly asked: Asked;
  readonly waiting: number;
  readonly palette?: boolean;
}): ReactNode {
  const [path, setPath] = useState(start);
  const [theme, setTheme] = useState<Theme>("system");
  return (
    <Shell
      path={path}
      name={ADA}
      theme={theme}
      palette={palette}
      waiting={waiting}
      onNavigate={(next) => { asked.push(["go", next]); setPath(next); }}
      onTheme={(next) => { asked.push(["theme", next]); setTheme(next); }}
      onLocale={(next: Locale) => { asked.push(["locale", next]); }}
      onPalette={() => { asked.push(["palette"]); }}
      onSignOut={() => { asked.push(["out"]); }}
    />
  );
}

async function shell(start: string, given: { readonly waiting?: number; readonly palette?: boolean; readonly locale?: Locale } = {}) {
  const { waiting = 0, palette = false, locale = "en" } = given;
  const asked: Asked = [];
  const view = await renderWithLocale(<Held start={start} asked={asked} waiting={waiting} palette={palette} />, locale);
  return { ...view, asked };
}

function focusedText(): string {
  return document.activeElement?.textContent ?? "";
}

function currentOf(host: ParentNode, navigation: string): (string | null)[][] {
  return allByRole(byRole(host, "navigation", navigation), "link")
    .filter((link) => link.hasAttribute("aria-current"))
    .map((link) => [link.textContent, link.getAttribute("aria-current")]);
}

void test("the shell names pages in the active language", async () => {
  for (const locale of ["pt-PT", "en"] as const) {
    const instance = await createI18n(locale);
    const view = await shell("/import", { palette: true, locale });
    assert.equal(textByTestId(view.host, "nav-import"), instance.t("nav.import"));
    assert.equal(allByRole(view.host, "heading", instance.t("nav.import")).length, 1);
    assert.equal(textByTestId(view.host, "command-nav-dashboard"), instance.t("nav.dashboard"));
    view.unmount();
    const missing = await shell("/missing", { locale });
    assert.equal(textByTestId(missing.host, "page-title"), instance.t("page.unknown"));
    assert.equal(allByRole(missing.host, "dialog").length, 0);
    missing.unmount();
  }
});

void test("a page has one main heading, and each group of pages is a list with a name", async () => {
  const view = await shell("/statements");
  assert.deepEqual([...view.host.querySelectorAll("h1")].map((node) => node.textContent), ["Card statements"]);
  const pages = byRole(view.host, "navigation", PAGES);
  assert.deepEqual(allByRole(pages, "list").map(nameOf), ["Daily", "Household", "Analysis", "Setup"]);
  view.unmount();
});

void test("the link of the open page is marked, and the section of a page inside it", async () => {
  const view = await shell("/transactions?category=c1");
  assert.deepEqual(currentOf(view.host, PAGES), [["Transactions", "page"]]);
  assert.deepEqual(currentOf(view.host, MAIN_PAGES), [["Transactions", "page"]]);
  await click(byRole(byRole(view.host, "navigation", PAGES), "link", "Rules"));
  assert.deepEqual(currentOf(view.host, PAGES), [["Rules", "page"]]);
  assert.deepEqual(currentOf(view.host, MAIN_PAGES), []);
  view.unmount();
  const inside = await shell("/transactions/line-1");
  assert.deepEqual(currentOf(inside.host, PAGES), [["Transactions", "true"]]);
  inside.unmount();
});

void test("the first link skips to the heading and leaves the address alone", async () => {
  const view = await shell("/cash");
  const before = window.location.href;
  const skip = allByRole(view.host, "link")[0];
  assert.equal(skip?.textContent, "Skip to the content");
  assert.equal(view.host.querySelector(skip.getAttribute("href") ?? "")?.tagName, "MAIN");
  await click(skip);
  assert.ok(document.activeElement === view.host.querySelector("h1"));
  assert.equal(window.location.href, before);
  view.unmount();
});

void test("the number of lines that wait is read with the link, and none shows nothing", async () => {
  const view = await shell("/cash", { waiting: 120 });
  for (const navigation of [PAGES, MAIN_PAGES]) {
    const link = byRole(byRole(view.host, "navigation", navigation), "link", "Review 120 to confirm");
    assert.match(link.textContent, /99\+/);
  }
  view.unmount();
  const done = await shell("/cash");
  byRole(byRole(done.host, "navigation", PAGES), "link", "Review");
  done.unmount();
});

void test("the menu of the phone lists every page, and closes when one is chosen", async () => {
  const view = await shell("/cash");
  const bar = byRole(view.host, "navigation", MAIN_PAGES);
  assert.deepEqual(allByRole(bar, "link").map(nameOf), ["Dashboard", "Transactions", "Review"]);
  const open = byRole(bar, "button", "Menu");
  open.focus();
  await click(open);
  const menu = byRole(view.host, "dialog", "Menu");
  const all = allByRole(byRole(view.host, "navigation", PAGES), "link").map(nameOf);
  assert.deepEqual(allByRole(menu, "link").map(nameOf), all);
  assert.deepEqual(allByRole(menu, "link").filter((link) => link.hasAttribute("aria-current")).map(nameOf), ["Cash"]);
  await press(menu, "Escape");
  assert.ok(document.activeElement === open);
  await click(open);
  await click(byRole(byRole(view.host, "dialog", "Menu"), "button", "Close"));
  assert.equal(allByRole(view.host, "dialog").length, 0);
  await click(open);
  await click(byRole(byRole(view.host, "dialog", "Menu"), "link", "Card statements"));
  assert.equal(allByRole(view.host, "dialog").length, 0);
  assert.deepEqual(view.asked, [["go", "/statements"]]);
  assert.equal(focusedText(), "Card statements");
  view.unmount();
});

void test("the menu of the person holds the language, the theme, the profile, and the way out", async () => {
  const view = await shell("/cash");
  const open = byRole(view.host, "button", ACCOUNT);
  assert.equal(open.getAttribute("aria-expanded"), "false");
  await click(open);
  assert.equal(open.getAttribute("aria-expanded"), "true");
  const language = byRole(view.host, "group", "Language");
  assert.equal(byRole(language, "button", "English").getAttribute("aria-pressed"), "true");
  await click(byRole(language, "button", "Portuguese"));
  const theme = byRole(view.host, "group", "Theme");
  assert.equal(byRole(theme, "button", "System").getAttribute("aria-pressed"), "true");
  await click(byRole(theme, "button", "Dark"));
  assert.deepEqual(allByRole(theme, "button").map((item) => item.getAttribute("aria-pressed")), ["false", "false", "true"]);
  await click(byRole(theme, "button", "System"));
  await click(byRole(view.host, "button", "Sign out"));
  assert.ok(document.activeElement === open);
  await click(open);
  const main = byRole(view.host, "navigation", PAGES);
  await click(allByRole(view.host, "link", "Settings").find((link) => !main.contains(link)) ?? open);
  assert.deepEqual(view.asked, [["locale", "pt-PT"], ["theme", "dark"], ["theme", "system"], ["out"], ["go", "/settings/profile"]]);
  assert.equal(open.getAttribute("aria-expanded"), "false");
  assert.equal(focusedText(), "Settings");
  view.unmount();
});

void test("Esc, a click beside it, and leaving with Tab close the menu of the person", async () => {
  const view = await shell("/cash");
  const open = byRole(view.host, "button", ACCOUNT);
  const isOpen = () => open.getAttribute("aria-expanded") === "true";
  const heading = view.host.querySelector("h1");
  assert.ok(heading !== null);
  const pointer = async (target: Element) => {
    await act(async () => {
      target.dispatchEvent(new window.Event("pointerdown", { bubbles: true }));
      await Promise.resolve();
    });
  };
  await click(open);
  await pointer(byRole(view.host, "group", "Theme"));
  assert.equal(isOpen(), true);
  await press(byRole(view.host, "button", "Dark"), "Escape");
  assert.equal(isOpen(), false);
  assert.ok(document.activeElement === open);
  await click(open);
  await pointer(heading);
  assert.equal(isOpen(), false);
  await click(open);
  act(() => { byRole(view.host, "button", "Sign out").focus(); });
  assert.equal(isOpen(), true);
  act(() => { heading.focus(); });
  assert.equal(isOpen(), false);
  await press(open, "Escape");
  assert.deepEqual(view.asked, []);
  view.unmount();
});
