import assert from "node:assert/strict";
import { test } from "node:test";

import * as fc from "fast-check";

import { commandFor, keyCaps, shortcutsOn, writeShortcuts, type KeyPress, type Shortcut } from "./shortcuts.ts";

const TABLE: readonly Shortcut<"confirm" | "duplicate" | "scope" | "pick">[] = [
  { command: "confirm", key: "Enter" },
  { command: "duplicate", key: "d" },
  { command: "scope", code: "Digit1", shift: true },
  { command: "pick", code: "Digit1" },
];

function pressed(over: Partial<KeyPress>): KeyPress {
  return { key: "", code: "", shiftKey: false, altKey: false, ctrlKey: false, metaKey: false, repeat: false, target: document.body, ...over };
}

void test("a key finds its command, and Shift separates two commands on one place", () => {
  assert.equal(commandFor(TABLE, pressed({ key: "Enter" })), "confirm");
  assert.equal(commandFor(TABLE, pressed({ key: "D", shiftKey: true })), "duplicate");
  assert.equal(commandFor(TABLE, pressed({ key: "1", code: "Digit1" })), "pick");
  assert.equal(commandFor(TABLE, pressed({ key: "!", code: "Digit1", shiftKey: true })), "scope");
  assert.equal(commandFor(TABLE, pressed({ key: "z", code: "KeyZ" })), null);
});

void test("a held key, a browser shortcut, and a key inside a control do nothing", async () => {
  const guard = fc.constantFrom("repeat", "altKey", "ctrlKey", "metaKey");
  await fc.assert(fc.property(guard, fc.constantFrom("Enter", "d"), (name, key) => commandFor(TABLE, pressed({ key, [name]: true })) === null));
  for (const tag of ["button", "input", "select", "textarea", "summary", "a"]) {
    const control = document.createElement(tag);
    const inside = document.createElement("span");
    control.append(inside);
    assert.equal(commandFor(TABLE, pressed({ key: "Enter", target: control })), null);
    assert.equal(commandFor(TABLE, pressed({ key: "Enter", target: inside })), null);
  }
  assert.equal(commandFor(TABLE, pressed({ key: "Enter", target: null })), "confirm");
});

void test("a key is written the way the keyboard shows it", () => {
  assert.deepEqual(TABLE.map(keyCaps), [["Enter"], ["D"], ["Shift", "1"], ["1"]]);
  assert.deepEqual(keyCaps({ command: "next", key: "ArrowRight" }), ["→"]);
});

void test("the keys of one character can be turned off", () => {
  localStorage.clear();
  assert.equal(shortcutsOn(localStorage), true);
  writeShortcuts(localStorage, false);
  assert.equal(shortcutsOn(localStorage), false);
  writeShortcuts(localStorage, true);
  assert.equal(shortcutsOn(localStorage), true);
  localStorage.clear();
});
