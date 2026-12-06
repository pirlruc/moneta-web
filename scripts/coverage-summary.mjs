import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

import { summaryDocument } from "../src/coverage/summary.ts";

const lcov = readFileSync("coverage/lcov.info", "utf8");
mkdirSync("coverage", { recursive: true });
writeFileSync("coverage/coverage-summary.json", `${JSON.stringify(summaryDocument(lcov), null, 2)}\n`);
