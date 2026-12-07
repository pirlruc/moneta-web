import assert from "node:assert/strict";
import { test } from "node:test";

import { THEME_KEY, applyTheme, nextTheme, readTheme, writeTheme } from "./theme.ts";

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

void test("theme follows a stored choice, otherwise the system", () => {
  const storage = new MemoryStorage();
  assert.equal(readTheme(storage, true), "dark");
  assert.equal(readTheme(storage, false), "light");
  storage.setItem(THEME_KEY, "nope");
  assert.equal(readTheme(storage, true), "dark");
  writeTheme(storage, "light");
  assert.equal(readTheme(storage, true), "light");
  assert.equal(nextTheme("light"), "dark");
  applyTheme("dark");
  assert.equal(document.documentElement.dataset.theme, "dark");
});
