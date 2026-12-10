import assert from "node:assert/strict";
import { test } from "node:test";

import {
  isJointPath,
  isMemberPath,
  jointHref,
  memberHref,
  memberIdFrom,
  readAdults,
  readJoint,
  readMember,
  reportWindow,
  shiftYear,
} from "./household.ts";

const joint = {
  mode: "corrected",
  group: "month",
  pending: { count: 2, total_minor: -300 },
  periods: [{
    period: "2099-04",
    total_minor: 2000,
    categories: [
      { code: "varias", label: { "pt-PT": "Várias", en: "Other" }, amount_minor: 2000 },
      { amount_minor: 1 },
    ],
  }, { total_minor: 1 }],
};

const member = {
  mode: "corrected",
  group: "year",
  pending: { count: 0, total_minor: 0 },
  periods: [{
    period: "2099",
    received_minor: 5000,
    own_minor: 1000,
    share_minor: 500,
    expenses_minor: -1500,
    difference_minor: 3500,
  }],
};

void test("a report window follows the query and refuses a reversed span", () => {
  const now = new Date(2099, 3, 2);
  assert.equal(isJointPath("/joint?group=month"), true);
  assert.equal(isJointPath("/members"), false);
  assert.equal(isMemberPath("/members"), true);
  assert.equal(isMemberPath("/members/a1"), true);
  assert.equal(isMemberPath("/joint"), false);
  assert.equal(memberIdFrom("/members/a%201"), "a 1");
  assert.equal(memberIdFrom("/members"), "");
  const year = reportWindow("/joint", now);
  assert.equal(year.from, "2099-01-01");
  assert.equal(year.to, "2099-12-31");
  assert.equal(year.group, "month");
  const asked = reportWindow("/joint?from=2099-02-01&to=2099-06-30&group=semester", now);
  assert.equal(asked.from, "2099-02-01");
  assert.equal(asked.group, "semester");
  assert.equal(reportWindow("/joint?from=2099-06-01&to=2099-01-01", now).from, "2099-01-01");
  assert.equal(shiftYear(year, -1).from, "2098-01-01");
  assert.equal(shiftYear(reportWindow("/joint?from=0001-01-01&to=0001-12-31", now), -1).from, "0001-01-01");
  assert.equal(shiftYear({ from: "9999-01-01", to: "9999-12-31", group: "month" }, 1).from, "9999-01-01");
  assert.equal(jointHref(year), "/joint?from=2099-01-01&to=2099-12-31&group=month");
  assert.equal(memberHref("a 1", year), "/members/a%201?from=2099-01-01&to=2099-12-31&group=month");
});

void test("joint and member documents keep the figures the engine returns", () => {
  const loaded = readJoint(joint);
  assert.ok(loaded !== null);
  assert.equal(loaded.pendingCount, 2);
  assert.equal(loaded.periods.length, 1);
  const period = loaded.periods[0];
  assert.ok(period !== undefined);
  const category = period.categories[0];
  assert.ok(category !== undefined);
  assert.equal(category.label.pt, "Várias");
  assert.equal(readJoint({ mode: "corrected", group: "month", periods: "no" })?.periods.length, 0);
  const bare = readJoint({ mode: "corrected", group: "month", periods: [{ period: "2099-04", categories: "no" }] });
  const thin = bare?.periods[0];
  assert.equal(bare?.periods.length, 1);
  assert.equal(thin?.categories.length, 0);
  assert.equal(readJoint({}), null);
  assert.equal(readJoint(null), null);
  const adult = readMember(member);
  assert.ok(adult !== null);
  const row = adult.periods[0];
  assert.ok(row !== undefined);
  assert.equal(row.receivedMinor, 5000);
  assert.equal(row.differenceMinor, 3500);
  assert.equal(readMember({ mode: "corrected", group: "month", periods: [{ received_minor: 1 }] })?.periods.length, 0);
  assert.equal(readMember({ mode: "corrected", group: "month", periods: "no" })?.periods.length, 0);
  assert.equal(readMember({ mode: "corrected" }), null);
});

void test("the adult list keeps active adults", () => {
  const adults = readAdults({
    items: [
      { id: "a1", display_name: "Membro Fixturea", kind: "adult", active: true },
      { id: "c1", display_name: "Criança", kind: "child", active: true },
      { id: "a2", display_name: "Inativo", kind: "adult", active: false },
    ],
  });
  assert.deepEqual(adults, [{ id: "a1", displayName: "Membro Fixturea" }]);
  assert.equal(readAdults({}), null);
  assert.equal(readAdults(null), null);
});
