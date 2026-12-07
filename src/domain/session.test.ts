import assert from "node:assert/strict";
import { test } from "node:test";

import { parseUser } from "./session.ts";

const body = { id: "1", username: "ada", display_name: "Ada", locale: "en" };

void test("a user payload keeps the server locale", () => {
  assert.deepEqual(parseUser(body), {
    id: "1",
    username: "ada",
    displayName: "Ada",
    locale: "en",
  });
  assert.equal(parseUser({ ...body, locale: "pt-PT" })?.locale, "pt-PT");
  assert.equal(parseUser({ ...body, locale: "fr" }), null);
  assert.equal(parseUser({ ...body, username: "" }), null);
  assert.equal(parseUser({ id: "1" }), null);
  assert.equal(parseUser(null), null);
  assert.equal(parseUser(["ada"]), null);
});
