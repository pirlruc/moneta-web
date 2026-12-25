import assert from "node:assert/strict";
import { test } from "node:test";

import { inYear, isYear, monthChoices, monthName, movePeriod, yearChoices } from "./period.ts";

void test("a period moves by its own unit", () => {
  assert.equal(movePeriod("2099-12", 1), "2100-01");
  assert.equal(movePeriod("2099", -1), "2098");
  assert.equal(isYear("2099"), true);
  assert.equal(isYear("2099-12"), false);
});

void test("the choices end at the last period and hold the one on screen", () => {
  assert.deepEqual(yearChoices("2099-02", "2097", "2099-04"), ["2099", "2098", "2097"]);
  assert.deepEqual(yearChoices("2101", "2099", "2100"), ["2101", "2100", "2099"]);
  assert.deepEqual(monthChoices("2099-02", "2099-04"), ["2099-01", "2099-02", "2099-03", "2099-04"]);
  assert.deepEqual(monthChoices("2099-06", "2099-04").at(-1), "2099-06");
  assert.equal(monthChoices("2098-02", "2099-04").length, 12);
});

void test("another year keeps the month when it can", () => {
  assert.equal(inYear("2098-09", "2097", "2099-04"), "2097-09");
  assert.equal(inYear("2098-09", "2099", "2099-04"), "2099-04");
  assert.equal(inYear("2098", "2099", "2099"), "2099");
});

void test("a month has a name in both languages", () => {
  assert.equal(monthName("2099-04", "pt-PT", "long"), "abril");
  assert.equal(monthName("2099-04", "en", "short"), "Apr");
  assert.equal(monthName("2099-S1", "en", "short"), "2099-S1");
});
