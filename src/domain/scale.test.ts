import assert from "node:assert/strict";
import { test } from "node:test";

import * as fc from "fast-check";

import { axisSteps, fitText, labelStride, onAxis, spreadLabels } from "./scale.ts";

const CENTS = fc.integer({ min: -100_000_000, max: 100_000_000 });

void test("an axis has round steps around zero", () => {
  assert.deepEqual(axisSteps(0, 31240), [0, 10000, 20000, 30000, 40000]);
  assert.deepEqual(axisSteps(-15000, 5000), [-15000, -10000, -5000, 0, 5000]);
  assert.deepEqual(axisSteps(0, 0), [0, 100]);
});

void test("an axis holds every value it was made for, in whole cents", async () => {
  await fc.assert(fc.property(CENTS, CENTS, (a, b) => {
    const [low, high] = a < b ? [a, b] : [b, a];
    const steps = axisSteps(low, high);
    const first = steps[0] ?? Number.NaN;
    const last = steps.at(-1) ?? Number.NaN;
    return first <= Math.min(low, 0) && last >= Math.max(high, 0) && steps.length <= 7
      && steps.every(Number.isSafeInteger) && steps.some((step) => step === 0);
  }));
});

void test("a value has one place on the axis", () => {
  assert.equal(onAxis(20000, [0, 10000, 20000, 30000, 40000], 300), 150);
  assert.equal(onAxis(-5, [0, 100], 300), 0);
  assert.equal(onAxis(500, [0, 100], 300), 300);
  assert.equal(onAxis(500, [], 300), 0);
});

void test("labels have room", () => {
  assert.equal(labelStride(12, 600, 40), 1);
  assert.equal(labelStride(12, 220, 40), 3);
  assert.equal(labelStride(0, 0, 40), 1);
  assert.deepEqual(spreadLabels([50, 10, 12], 14), [50, 10, 24]);
  assert.deepEqual(spreadLabels([], 14), []);
  assert.equal(fitText("Alimentação", 90), "Alimentação");
  assert.equal(fitText("Presentes e donativos", 90), "Presentes e…");
});
