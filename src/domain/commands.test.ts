import assert from "node:assert/strict";
import { test } from "node:test";

import { isPaletteShortcut, matchCommand, pageLabel, transactionSearchHref, visibleCommands } from "./commands.ts";

void test("commands match translated labels and a transaction search", () => {
  assert.equal(matchCommand("Painel", ""), true);
  assert.equal(matchCommand("Painel", "pai"), true);
  assert.equal(matchCommand("Painel", "cash"), false);
  assert.equal(transactionSearchHref("  "), null);
  assert.equal(transactionSearchHref("café"), "/transactions?q=caf%C3%A9");
  const label = (key: string) => (key === "nav.dashboard" ? "Painel" : "Other");
  const open = visibleCommands("", label);
  assert.equal(open.some((item) => item.id === "find"), false);
  assert.equal(visibleCommands("pai", label)[0]?.href, "/dashboard");
  assert.equal(visibleCommands("nope", label).at(-1)?.id, "find");
});

void test("a page title follows the path, including a nested import route", () => {
  assert.equal(pageLabel("/import"), "nav.import");
  assert.equal(pageLabel("/import/history"), "nav.import");
  assert.equal(pageLabel("/transactions?q=a"), "nav.transactions");
  assert.equal(pageLabel("/review?batch=b1"), "nav.review");
  assert.equal(pageLabel("/joint?group=month"), "nav.joint");
  assert.equal(pageLabel("/members/a1"), "nav.personal");
  assert.equal(pageLabel("/missing"), "page.unknown");
});

void test("the palette shortcut is Ctrl or Cmd K", () => {
  assert.equal(isPaletteShortcut({ key: "k", ctrlKey: true, metaKey: false, altKey: false }), true);
  assert.equal(isPaletteShortcut({ key: "K", ctrlKey: false, metaKey: true, altKey: false }), true);
  assert.equal(isPaletteShortcut({ key: "k", ctrlKey: true, metaKey: false, altKey: true }), false);
  assert.equal(isPaletteShortcut({ key: "j", ctrlKey: true, metaKey: false, altKey: false }), false);
});
