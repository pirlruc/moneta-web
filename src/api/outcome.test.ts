import assert from "node:assert/strict";
import { test } from "node:test";

import { answer, apiReturning, fakeApi, offlineApi } from "../test/api.ts";
import { dataOf, failureOf, firstFailure, isFailure, outcome, parsed, refused } from "./outcome.ts";

const route = "/api/v1/auth/me";

void test("a success carries the data and the status", async () => {
  const result = await outcome(apiReturning(200, { id: "1" }).GET(route));
  assert.equal(result.kind, "ok");
  assert.equal(result.status, 200);
  assert.deepEqual(dataOf(result), { id: "1" });
  assert.equal(failureOf(result), null);
  assert.equal(firstFailure(result), null);
  assert.equal(isFailure(result), false);
});

void test("a refusal carries the code, the status, the fields, and the body", async () => {
  const body = { code: "invalid_body", errors: [{ pointer: "/a", code: "missing" }, { pointer: 1 }, null] };
  const result = await outcome(apiReturning(422, body).GET(route));
  assert.ok(result.kind === "refused");
  assert.equal(result.code, "invalid_body");
  assert.equal(result.status, 422);
  assert.deepEqual(result.fields, [{ pointer: "/a", code: "missing" }]);
  assert.deepEqual(result.body, body);
  assert.equal(firstFailure(result), result);
  assert.equal(dataOf(result), undefined);
  assert.equal(parsed(result, () => "read"), result);
});

void test("a body without a code is unknown, whatever its shape", async () => {
  for (const reply of [answer(502, undefined), new Response("<html>", { status: 500 }), answer(400, { code: "" }), answer(400, { code: 1 })]) {
    const result = await outcome(fakeApi(() => reply).GET(route));
    assert.ok(result.kind === "refused");
    assert.equal(result.code, "unknown");
    assert.equal(result.status, reply.status);
  }
});

void test("a rejected fetch is offline and an unreadable success is invalid", async () => {
  const lost = await outcome(offlineApi().GET(route));
  assert.equal(lost.kind, "offline");
  const portal = await outcome(fakeApi(() => new Response("<html>", { status: 200 })).GET(route));
  assert.ok(portal.kind === "refused");
  assert.equal(portal.code, "invalid_body");
  const rejected = parsed(await outcome(apiReturning(200, {}).GET(route)), () => null);
  assert.ok(isFailure(rejected));
  assert.equal(rejected.code, "invalid_body");
  assert.equal(isFailure(refused(409, "conflict")), true);
});

void test("a refusal keeps the seconds of Retry-After, and ignores any other form", async () => {
  const sent = (header: string | null) => outcome(Promise.resolve({
    error: { code: "busy" },
    response: new Response(null, { status: 503, headers: header === null ? {} : { "Retry-After": header } }),
  }));
  const waits = await Promise.all(["10", "0", null, "Wed, 21 Oct 2099 07:28:00 GMT", "-3"].map(sent));
  assert.deepEqual(waits.map((item) => item.kind === "refused" ? item.retryAfter : "ok"), [10, undefined, undefined, undefined, undefined]);
});
