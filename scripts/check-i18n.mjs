import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

function keys(value, prefix) {
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    return [prefix];
  }
  return Object.entries(value).flatMap(([key, child]) =>
    keys(child, prefix === "" ? key : `${prefix}.${key}`),
  );
}

function load(dir) {
  const found = new Map();
  for (const name of readdirSync(dir)) {
    if (!name.endsWith(".json")) {
      continue;
    }
    const body = JSON.parse(readFileSync(join(dir, name), "utf8"));
    for (const key of keys(body, "")) {
      const leaf = key.split(".").reduce((current, part) => current[part], body);
      if (typeof leaf !== "string" || leaf.trim() === "") {
        process.stderr.write(`${dir}/${name} ${key} is empty\n`);
        process.exit(1);
      }
      found.set(key, leaf);
    }
  }
  return found;
}

const pt = load("src/i18n/pt-PT");
const en = load("src/i18n/en");
const left = [...pt.keys()].filter((key) => !en.has(key));
const right = [...en.keys()].filter((key) => !pt.has(key));
if (left.length > 0 || right.length > 0) {
  process.stderr.write(`key mismatch pt-only=${left.join(",")} en-only=${right.join(",")}\n`);
  process.exit(1);
}
