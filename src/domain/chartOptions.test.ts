import assert from "node:assert/strict";
import { test } from "node:test";

import * as fc from "fast-check";

import { moveMark, slotOf, stackOf, type Series } from "./chartOptions.ts";

const OTHER = "Outras";
const SERIES: readonly Series[] = [
  { code: "casa", label: "Casa", slot: 1 },
  { code: "lazer", label: "Lazer", slot: 2 },
  { code: "novo", label: "Novo", slot: null },
];

void test("a category keeps its slot, and the thirteenth has none", () => {
  const order = Array.from({ length: 13 }, (_, index) => `c${String(index)}`);
  assert.equal(slotOf(order, "c0"), 1);
  assert.equal(slotOf(order, "c11"), 12);
  assert.equal(slotOf(order, "c12"), null);
  assert.equal(slotOf(order, "unknown"), null);
});

void test("a stack keeps the order of the series and puts the rest last", () => {
  const stack = stackOf({ lazer: 500, casa: 1000, novo: 200 }, SERIES, OTHER);
  assert.deepEqual(stack.map((part) => [part.label, part.slot, part.from, part.minor]), [
    ["Casa", 1, 0, 1000],
    ["Lazer", 2, 1000, 500],
    [OTHER, null, 1500, 200],
  ]);
  assert.deepEqual(stackOf({ casa: -5, lazer: 0 }, SERIES, OTHER), []);
});

void test("the parts of a stack touch and add up", async () => {
  await fc.assert(fc.property(fc.integer({ min: 0, max: 9999 }), fc.integer({ min: 0, max: 9999 }), fc.integer({ min: 0, max: 9999 }), (casa, lazer, novo) => {
    const last = stackOf({ casa, lazer, novo }, SERIES, OTHER).at(-1);
    return (last === undefined ? 0 : last.from + last.minor) === casa + lazer + novo;
  }));
});

void test("the arrows walk over columns and their parts", () => {
  const sizes = [3, 1, 2];
  assert.deepEqual(moveMark(sizes, { group: 0, item: 2 }, "ArrowRight"), { group: 1, item: 0 });
  assert.deepEqual(moveMark(sizes, { group: 0, item: 0 }, "ArrowUp"), { group: 0, item: 1 });
  assert.equal(moveMark(sizes, { group: 0, item: 0 }, "ArrowDown"), null);
  assert.equal(moveMark(sizes, { group: 0, item: 0 }, "ArrowLeft"), null);
  assert.equal(moveMark(sizes, { group: 2, item: 0 }, "ArrowRight"), null);
  assert.deepEqual(moveMark(sizes, { group: 0, item: 1 }, "End"), { group: 2, item: 1 });
  assert.equal(moveMark(sizes, { group: 0, item: 0 }, "Enter"), null);
});

void test("the arrows walk down a list of bars", () => {
  assert.deepEqual(moveMark([1, 1, 1], { group: 0, item: 0 }, "ArrowDown"), { group: 1, item: 0 });
  assert.deepEqual(moveMark([1, 1, 1], { group: 1, item: 0 }, "ArrowUp"), { group: 0, item: 0 });
  assert.equal(moveMark([1, 1, 1], { group: 2, item: 0 }, "ArrowDown"), null);
  assert.deepEqual(moveMark([1, 1, 1], { group: 2, item: 0 }, "Home"), { group: 0, item: 0 });
});
