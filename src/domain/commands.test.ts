import assert from "node:assert/strict";
import { test } from "node:test";

import { isPaletteShortcut, matchCommand, transactionSearchHref, visibleCommands } from "./commands.ts";

void test("commands match translated labels and a transaction search", () => {
  assert.equal(matchCommand("Painel", ""), true);
  assert.equal(matchCommand("Painel", "pai"), true);
  assert.equal(matchCommand("Painel", "cash"), false);
  assert.equal(transactionSearchHref("  "), null);
  assert.equal(transactionSearchHref("café"), "/transactions?q=caf%C3%A9");
  const label = (key: string) => (key === "nav.dashboard" ? "Painel" : "Other");
  const links = [{ href: "/dashboard", labelKey: "nav.dashboard", testId: "nav-dashboard" }] as const;
  const open = visibleCommands("", links, label);
  assert.equal(open.some((item) => item.id === "find"), false);
  assert.equal(visibleCommands("pai", links, label)[0]?.href, "/dashboard");
  assert.equal(visibleCommands("nope", links, label).at(-1)?.id, "find");
});

void test("the palette shortcut is Ctrl or Cmd K", () => {
  assert.equal(isPaletteShortcut({ key: "k", ctrlKey: true, metaKey: false, altKey: false }), true);
  assert.equal(isPaletteShortcut({ key: "K", ctrlKey: false, metaKey: true, altKey: false }), true);
  assert.equal(isPaletteShortcut({ key: "k", ctrlKey: true, metaKey: false, altKey: true }), false);
  assert.equal(isPaletteShortcut({ key: "j", ctrlKey: true, metaKey: false, altKey: false }), false);
});
