import assert from "node:assert/strict";
import { test } from "node:test";

import { createI18n } from "../i18n/index.ts";
import { errorText } from "../i18n/messages.ts";

void test("problem codes use the errors namespace", async () => {
  const pt = await createI18n("pt-PT");
  const en = await createI18n("en");
  assert.equal(errorText(pt, "locked"), pt.t("errors:locked"));
  assert.equal(errorText(pt, "missing"), pt.t("errors:unknown"));
  assert.notEqual(errorText(pt, "locked"), errorText(en, "locked"));
});
