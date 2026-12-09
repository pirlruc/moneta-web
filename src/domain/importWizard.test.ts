import assert from "node:assert/strict";
import { test } from "node:test";

import fc from "fast-check";

import { catalogFrom, readBatch, readProfileId } from "./importRead.ts";
import {
  canUpload,
  fileKind,
  initialWizard,
  isHistoryPath,
  isImportPath,
  MAX_UPLOAD_BYTES,
  needsMapping,
  noticeKey,
  mappingName,
  profileCode,
  reduceWizard,
  rejectFile,
  reviewHref,
  type BatchSummary,
  type WizardState,
} from "./importWizard.ts";

const batch: BatchSummary = {
  id: "b1",
  pending: 2,
  skipped: 1,
  possibleDuplicates: 0,
  fileName: "mov.csv",
};

function ready(): WizardState {
  return reduceWizard(reduceWizard(initialWizard(), { type: "pick", name: "mov.csv", size: 12 }), {
    type: "account",
    id: "acc",
  });
}

void test("a file is accepted only for the four statement kinds under the cap", () => {
  assert.equal(fileKind("MOV.CSV"), "csv");
  assert.equal(fileKind("note.pdf"), "pdf");
  assert.equal(fileKind("book.xls"), "xls");
  assert.equal(fileKind("book.xlsx"), "xlsx");
  assert.equal(fileKind("notes.txt"), null);
  assert.equal(fileKind("noext"), null);
  assert.equal(rejectFile("mov.csv", 12), null);
  assert.equal(rejectFile("notes.txt", 12), "kind");
  assert.equal(rejectFile("mov.csv", MAX_UPLOAD_BYTES + 1), "too_large");
  assert.equal(rejectFile("mov.csv", -1), "too_large");
  fc.assert(fc.property(fc.string(), (name) => {
    const kind = fileKind(name);
    const kinds: readonly string[] = ["pdf", "csv", "xls", "xlsx"];
    return kind === null || kinds.includes(kind);
  }));
});

void test("the wizard collects a mapping only for a csv without a profile", () => {
  const csv = ready();
  assert.equal(needsMapping(csv, 0), true);
  assert.equal(canUpload(csv, 0), false);
  assert.equal(canUpload(csv, 1), true);
  const mapped = reduceWizard(csv, { type: "map" });
  assert.equal(mapped.step, "mapping");
  const saved = reduceWizard(mapped, { type: "profileSaved", id: "p1" });
  assert.equal(saved.step, "select");
  assert.equal(canUpload(saved, 0), true);
  const pdf = reduceWizard(initialWizard(), { type: "pick", name: "card.pdf", size: 4 });
  assert.equal(needsMapping(pdf, 0), false);
  const refused = reduceWizard(initialWizard(), { type: "pick", name: "x.bin", size: 4 });
  assert.equal(refused.error, "kind");
  assert.equal(noticeKey(refused.error), "import.kind");
  assert.equal(noticeKey("too_large"), "import.too_large");
  assert.equal(noticeKey("not_found"), null);
  assert.equal(noticeKey(null), null);
});

void test("a staged batch opens review and a reset clears the form", () => {
  const staged = reduceWizard(ready(), { type: "staged", batch });
  assert.equal(staged.step, "staged");
  assert.equal(staged.batch?.pending, 2);
  assert.equal(reviewHref("b1"), "/review?batch=b1");
  const failed = reduceWizard(staged, { type: "fail", code: "already_imported" });
  assert.equal(failed.error, "already_imported");
  assert.deepEqual(reduceWizard(failed, { type: "reset" }), initialWizard());
  const chosen = reduceWizard(ready(), { type: "profile", id: "p9" });
  assert.equal(chosen.profileId, "p9");
  assert.equal(isImportPath("/import"), true);
  assert.equal(isImportPath("/import/history"), true);
  assert.equal(isImportPath("/dashboard"), false);
  assert.equal(isHistoryPath("/import/history"), true);
  assert.equal(isHistoryPath("/import"), false);
  assert.equal(profileCode("ABCDEF12-zz"), "pabcdef12");
  assert.equal(profileCode("---"), "p00000000");
  assert.equal(mappingName(null, "acc"), "pacc00000");
  assert.equal(mappingName("", "acc"), "pacc00000");
  assert.equal(mappingName("mov.csv", "acc"), "mov.csv");
});

void test("list payloads keep only rows that have an id", () => {
  const catalog = catalogFrom(
    { items: [{ id: "a", name: "Conta" }, { name: "skip" }, "nope"] },
    { items: [{ id: "p", name: "CSV" }] },
    { items: [{ id: "b", file_name: "mov.csv", account_name: "Conta", status: "open", pending: 1, lines: 1, created_at: "2024-01-02" }] },
  );
  assert.equal(catalog.accounts.length, 1);
  const profile = catalog.profiles[0];
  const row = catalog.history[0];
  assert.ok(profile !== undefined);
  assert.ok(row !== undefined);
  assert.equal(profile.name, "CSV");
  assert.equal(row.fileName, "mov.csv");
  assert.equal(row.pending, 1);
  assert.deepEqual(catalogFrom(null, [], { items: "no" }), { accounts: [], profiles: [], history: [] });
  assert.equal(readBatch({ id: "b", pending: 3, skipped: 1.5, possible_duplicates: 0 }, "mov.csv")?.pending, 3);
  assert.equal(readBatch({ id: "b", pending: 3, skipped: 1.5, possible_duplicates: 0 }, "mov.csv")?.skipped, 0);
  assert.equal(readBatch({ pending: 1 }, "mov.csv"), null);
  assert.equal(readBatch(null, "mov.csv"), null);
  assert.equal(readProfileId({ id: "p" }), "p");
  assert.equal(readProfileId({ id: "" }), null);
  assert.equal(readProfileId([]), null);
});
