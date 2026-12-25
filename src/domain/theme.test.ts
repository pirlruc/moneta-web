import assert from "node:assert/strict";
import { test } from "node:test";

import { applyTheme, readTheme, THEME_KEY, THEMES, writeTheme } from "./theme.ts";

class MemoryStorage implements Storage {
  private readonly data = new Map<string, string>();

  get length(): number {
    return this.data.size;
  }

  clear(): void {
    this.data.clear();
  }

  getItem(key: string): string | null {
    return this.data.get(key) ?? null;
  }

  key(index: number): string | null {
    return [...this.data.keys()][index] ?? null;
  }

  removeItem(key: string): void {
    this.data.delete(key);
  }

  setItem(key: string, value: string): void {
    this.data.set(key, value);
  }
}

void test("a stored choice wins, and the system leaves nothing behind", () => {
  const storage = new MemoryStorage();
  assert.equal(readTheme(storage), "system");
  storage.setItem(THEME_KEY, "nope");
  assert.equal(readTheme(storage), "system");
  for (const theme of THEMES) {
    writeTheme(storage, theme);
    assert.equal(readTheme(storage), theme);
  }
  writeTheme(storage, "system");
  assert.equal(storage.length, 0);
});

void test("the document carries a choice, and drops it for the system", () => {
  applyTheme("dark");
  assert.equal(document.documentElement.dataset.theme, "dark");
  applyTheme("system");
  assert.equal(document.documentElement.hasAttribute("data-theme"), false);
});
