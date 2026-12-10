import assert from "node:assert/strict";
import { test } from "node:test";

import type { Client } from "openapi-fetch";

import type { ReportWindow } from "../domain/household.ts";
import type { paths } from "../generated/schema.ts";
import { householdActions, loadAdults, loadJoint, loadMember } from "./household.ts";

const span: ReportWindow = { from: "2099-01-01", to: "2099-12-31", group: "month" };

const joint = {
  mode: "corrected",
  group: "month",
  pending: { count: 0, total_minor: 0 },
  periods: [],
};

function client(status: number, data: unknown, seen: { path: string; query: unknown }[]): Client<paths> {
  const response = new Response(null, { status });
  return {
    GET: (path: string, init: { params?: { query?: unknown } }) => {
      seen.push({ path, query: init.params?.query });
      return Promise.resolve({ data, response });
    },
  } as unknown as Client<paths>;
}

void test("joint and member reads stay in corrected mode", async () => {
  const seen: { path: string; query: unknown }[] = [];
  const api = client(200, joint, seen);
  const loaded = await loadJoint(api, span);
  assert.equal("periods" in loaded ? loaded.periods.length : -1, 0);
  assert.deepEqual(seen[0]?.query, { from: "2099-01-01", to: "2099-12-31", group: "month", mode: "corrected" });
  const blank = await loadJoint(client(200, {}, []), span);
  assert.equal("code" in blank ? blank.code : "", "invalid_body");
  const refused = await loadJoint(client(401, { code: "unauthenticated" }, []), span);
  assert.equal("code" in refused ? refused.code : "", "unauthenticated");
  const wired = householdActions(client(200, joint, []));
  const page = await wired.loadJoint(span);
  assert.equal("group" in page ? page.group : "", "month");
});

void test("a refused adult list keeps the problem code", async () => {
  const refused = await loadAdults(client(401, { code: "unauthenticated" }, []));
  assert.equal("code" in refused ? refused.code : "", "unauthenticated");
});

void test("a member report and the adult list follow the response", async () => {
  const seen: { path: string; query: unknown }[] = [];
  const member = await loadMember(client(200, { ...joint, periods: [{ period: "2099-04", received_minor: 5000 }] }, seen), "a1", span);
  assert.equal("periods" in member ? member.periods[0]?.receivedMinor : 0, 5000);
  assert.equal(seen.at(-1)?.path, "/api/v1/reports/members/{member_id}");
  const adults = await loadAdults(client(200, { items: [{ id: "a1", display_name: "Membro Fixturea", kind: "adult", active: true }] }, []));
  assert.equal("adults" in adults ? adults.adults[0]?.displayName : "", "Membro Fixturea");
  const missing = await loadAdults(client(200, {}, []));
  assert.equal("code" in missing ? missing.code : "", "invalid_body");
});
