import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { errorCodesFromDocument, flattenNamespace, i18nProblems } from "../src/i18n/audit.ts";

function loadLocale(dir) {
  const leaves = [];
  for (const name of readdirSync(dir)) {
    if (!name.endsWith(".json")) {
      continue;
    }
    const body = JSON.parse(readFileSync(join(dir, name), "utf8"));
    const flat = flattenNamespace(name.slice(0, -".json".length), body);
    if (typeof flat === "string") {
      process.stderr.write(`${flat}\n`);
      process.exit(1);
    }
    leaves.push(...flat);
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
const problems = i18nProblems({
  pt: loadLocale("src/i18n/pt-PT"),
  en: loadLocale("src/i18n/en"),
  corpus: corpusOf("src"),
  errorCodes: errorCodesFromDocument(doc),
});
if (problems.length > 0) {
  process.stderr.write(`${problems.join("\n")}\n`);
  process.exit(1);
}
