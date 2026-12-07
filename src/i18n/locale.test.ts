import assert from "node:assert/strict";
import { test } from "node:test";

import {
  PRE_LOGIN_LOCALE_KEY,
  matchNavigator,
  readPreLoginLocale,
  writePreLoginLocale,
} from "../i18n/locale.ts";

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

void test("browser languages pick pt-PT or en", () => {
  assert.equal(matchNavigator([]), "pt-PT");
  assert.equal(matchNavigator(["fr-FR", "de"]), "pt-PT");
  assert.equal(matchNavigator(["pt", "en"]), "pt-PT");
  assert.equal(matchNavigator(["EN-gb"]), "en");
  assert.equal(matchNavigator(["zh-CN", "en-US"]), "en");
});

void test("the login page keeps only an exact locale", () => {
  const storage = new MemoryStorage();
  assert.equal(readPreLoginLocale(storage, ["en"]), "en");
  storage.setItem(PRE_LOGIN_LOCALE_KEY, "pt");
  assert.equal(readPreLoginLocale(storage, ["en"]), "en");
  writePreLoginLocale(storage, "pt-PT");
  assert.equal(storage.getItem(PRE_LOGIN_LOCALE_KEY), "pt-PT");
  assert.equal(readPreLoginLocale(storage, ["en"]), "pt-PT");
  writePreLoginLocale(storage, "en");
  assert.equal(readPreLoginLocale(storage, ["pt-PT"]), "en");
});
