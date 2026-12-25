import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import {
  catalogLeaves,
  errorCodesFromDocument,
  fileMismatch,
  i18nProblems,
  sharedSections,
  unbundled,
} from "../src/i18n/audit.ts";

function loadCatalog(dir) {
  const files = {};
  for (const name of readdirSync(dir)) {
    if (name.endsWith(".json")) {
      files[name.slice(0, -".json".length)] = JSON.parse(readFileSync(join(dir, name), "utf8"));
    }
  }
  return files;
}

function leavesOf(files) {
  const leaves = catalogLeaves(files);
  if (typeof leaves === "string") {
    process.stderr.write(`${leaves}\n`);
    process.exit(1);
  }
  return leaves;
}

// The entry names its own type, so no path is checked first and read later.
function corpusOf(dir) {
  const parts = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name !== "generated") {
        parts.push(corpusOf(path));
      }
    } else if (path.endsWith(".ts") || path.endsWith(".tsx")) {
      parts.push(readFileSync(path, "utf8"));
    }
  }
  return parts.join("\n");
}

const doc = JSON.parse(readFileSync("vendor/moneta/openapi.json", "utf8"));
const pt = loadCatalog("src/i18n/pt-PT");
const en = loadCatalog("src/i18n/en");
const problems = [
  ...i18nProblems({
    pt: leavesOf(pt),
    en: leavesOf(en),
    corpus: corpusOf("src"),
    errorCodes: errorCodesFromDocument(doc),
  }),
  ...fileMismatch(pt, en),
  ...sharedSections(pt),
  ...sharedSections(en),
  ...unbundled(pt, readFileSync("src/i18n/pt-PT/index.ts", "utf8")),
  ...unbundled(en, readFileSync("src/i18n/en/index.ts", "utf8")),
];
if (problems.length > 0) {
  process.stderr.write(`${problems.join("\n")}\n`);
  process.exit(1);
}
