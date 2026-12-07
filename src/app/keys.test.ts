import assert from "node:assert/strict";
import { test } from "node:test";

import { bindPaletteKeys } from "./keys.ts";

void test("Ctrl+K toggles the palette and other keys do not", () => {
  let toggles = 0;
  const stop = bindPaletteKeys(() => {
    toggles += 1;
  });
  document.dispatchEvent(new window.KeyboardEvent("keydown", { key: "k", ctrlKey: true }));
  document.dispatchEvent(new window.KeyboardEvent("keydown", { key: "k" }));
  stop();
  document.dispatchEvent(new window.KeyboardEvent("keydown", { key: "k", ctrlKey: true }));
  assert.equal(toggles, 1);
});
