import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";

const spec = readFileSync("vendor/moneta/openapi.json");
const expected = readFileSync("vendor/moneta/SHA256", "utf8").trim();
const actual = createHash("sha256").update(spec).digest("hex");
if (actual !== expected) {
  process.stderr.write(`openapi sha256 ${actual} does not match ${expected}\n`);
  process.exit(1);
}
const run = spawnSync(
  "npx",
  ["openapi-typescript", "vendor/moneta/openapi.json", "-o", "src/generated/schema.ts"],
  { stdio: "inherit" },
);
process.exit(run.status ?? 1);
