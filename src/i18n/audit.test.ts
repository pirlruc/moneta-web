import assert from "node:assert/strict";
import { test } from "node:test";

import {
  errorCodesFromDocument,
  flattenNamespace,
  i18nProblems,
  keyMismatch,
  missingErrorCodes,
  placeholderMismatch,
  pluralGaps,
  unusedKeys,
} from "../i18n/audit.ts";

const title = { ns: "common", key: "app.title", value: "Ledger" };

void test("namespace files flatten to dotted keys", () => {
  assert.deepEqual(flattenNamespace("common", { app: { title: "Ledger" } }), [title]);
  assert.deepEqual(flattenNamespace("rules", {}), []);
  assert.equal(flattenNamespace("common", { app: { title: "  " } }), "common:app.title is empty");
  assert.equal(flattenNamespace("common", 1), "common: is empty");
  assert.equal(flattenNamespace("common", null), "common: is empty");
  assert.equal(flattenNamespace("errors", ["nope"]), "errors: is empty");
});

void test("the two languages must share keys and placeholders", () => {
  const pt = [{ ...title, value: "Livro {{name}}" }];
  const en = [{ ...title, value: "Ledger {{ name }}" }];
  assert.deepEqual(keyMismatch(pt, en), []);
  assert.deepEqual(placeholderMismatch(pt, en), []);
  assert.deepEqual(keyMismatch(pt, []), ["pt-only common:app.title"]);
  assert.deepEqual(keyMismatch([], en), ["en-only common:app.title"]);
  const drifted = [{ ...title, value: "Ledger {{other}}" }];
  assert.deepEqual(placeholderMismatch(pt, drifted), ["placeholders common:app.title"]);
  assert.deepEqual(placeholderMismatch(pt, [{ ...title, key: "other", value: "x" }]), []);
});

void test("plural keys travel in pairs", () => {
  const one = { ns: "common", key: "row_one", value: "{{count}} row" };
  const other = { ns: "common", key: "row_other", value: "{{count}} rows" };
  assert.deepEqual(pluralGaps([one, other, title]), []);
  assert.deepEqual(pluralGaps([one]), ["plural common:row_one"]);
  assert.deepEqual(pluralGaps([other]), ["plural common:row_other"]);
});

void test("a key is used when source quotes it", () => {
  const error = { ns: "errors", key: "locked", value: "Locked" };
  assert.deepEqual(unusedKeys([title], '"app.title"'), []);
  assert.deepEqual(unusedKeys([title], "'app.title'"), []);
  assert.deepEqual(unusedKeys([title], '"common:app.title"'), []);
  assert.deepEqual(unusedKeys([error], "'errors:locked'"), []);
  assert.deepEqual(unusedKeys([title, error], ""), [
    "unused common:app.title",
    "unused errors:locked",
  ]);
});

void test("engine error codes need an errors string", () => {
  const leaf = { ns: "errors", key: "locked", value: "Locked" };
  assert.deepEqual(missingErrorCodes(["locked"], [leaf, title]), []);
  assert.deepEqual(missingErrorCodes(["locked"], [title]), ["missing errors:locked"]);
});

void test("the openapi document supplies error codes", () => {
  assert.deepEqual(errorCodesFromDocument(null), []);
  assert.deepEqual(errorCodesFromDocument([]), []);
  assert.deepEqual(errorCodesFromDocument({ components: [] }), []);
  assert.deepEqual(errorCodesFromDocument({ components: { schemas: [] } }), []);
  const doc = {
    components: {
      schemas: {
        ErrorCode: { enum: ["locked", 1] },
        Problem: { properties: { code: { enum: ["locked", "conflict"] } } },
        Other: { properties: { code: { $ref: "#/components/schemas/ErrorCode" } } },
        Empty: { properties: { code: { enum: [], $ref: "" } } },
        Slash: { properties: { code: { $ref: "/" } } },
        Bare: { properties: {} },
      },
    },
  };
  assert.deepEqual(errorCodesFromDocument(doc), ["locked", "conflict"]);
  const viaRef = {
    components: {
      schemas: {
        ErrorCode: { enum: ["disabled"] },
        Problem: { properties: { code: { $ref: "#/components/schemas/ErrorCode" } } },
      },
    },
  };
  assert.deepEqual(errorCodesFromDocument(viaRef), ["disabled"]);
  const missing = {
    components: {
      schemas: { Problem: { properties: { code: { $ref: "#/components/schemas/Gone" } } } },
    },
  };
  assert.deepEqual(errorCodesFromDocument(missing), []);
  assert.deepEqual(
    errorCodesFromDocument({
      components: { schemas: { Problem: { properties: { code: { $ref: "/" } } } } },
    }),
    [],
  );
  assert.deepEqual(
    errorCodesFromDocument({
      components: { schemas: { Problem: { properties: { code: { $ref: "" } } } } },
    }),
    [],
  );
  assert.deepEqual(
    errorCodesFromDocument({ components: { schemas: { Problem: { note: true } } } }),
    [],
  );
});

void test("a clean catalog reports no problems", () => {
  const leaf = { ns: "common", key: "app.title", value: "Ledger" };
  assert.deepEqual(
    i18nProblems({ pt: [leaf], en: [leaf], corpus: '"app.title"', errorCodes: [] }),
    [],
  );
  assert.deepEqual(
    i18nProblems({ pt: [leaf], en: [], corpus: "", errorCodes: ["locked"] }).length > 0,
    true,
  );
});
