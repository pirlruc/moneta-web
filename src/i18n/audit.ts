/** One translated string. */
export interface Leaf {
  readonly ns: string;
  readonly key: string;
  readonly value: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function stringLeaf(ns: string, prefix: string, value: string): readonly Leaf[] | string {
  if (value.trim() === "") {
    return `${ns}:${prefix} is empty`;
  }
  return [{ ns, key: prefix, value }];
}

function walkRecord(
  ns: string,
  value: Record<string, unknown>,
  prefix: string,
): readonly Leaf[] | string {
  const out: Leaf[] = [];
  for (const [childKey, child] of Object.entries(value)) {
    const next = prefix === "" ? childKey : `${prefix}.${childKey}`;
    const flat = walk(ns, child, next);
    if (typeof flat === "string") {
      return flat;
    }
    out.push(...flat);
  }
  return out;
}

function walk(ns: string, value: unknown, prefix: string): readonly Leaf[] | string {
  if (typeof value === "string") {
    return stringLeaf(ns, prefix, value);
  }
  if (!isRecord(value)) {
    return `${ns}:${prefix} is empty`;
  }
  return walkRecord(ns, value, prefix);
}

/** Flatten one namespace file to dotted keys. */
export function flattenNamespace(ns: string, value: unknown): readonly Leaf[] | string {
  return walk(ns, value, "");
}

function leafId(leaf: Leaf): string {
  return `${leaf.ns}:${leaf.key}`;
}

/** Keys present in only one language. */
export function keyMismatch(pt: readonly Leaf[], en: readonly Leaf[]): readonly string[] {
  const left = new Set(pt.map(leafId));
  const right = new Set(en.map(leafId));
  const problems: string[] = [];
  for (const id of left) {
    if (!right.has(id)) {
      problems.push(`pt-only ${id}`);
    }
  }
  for (const id of right) {
    if (!left.has(id)) {
      problems.push(`en-only ${id}`);
    }
  }
  return problems;
}

function placeholderNames(value: string): string {
  const found: string[] = [];
  for (const match of value.matchAll(/\{\{\s*([^{}]+?)\s*\}\}/gu)) {
    found.push(String(match[1]).trim());
  }
  found.sort();
  return found.join(",");
}

/** Interpolation names that differ for the same key. */
export function placeholderMismatch(pt: readonly Leaf[], en: readonly Leaf[]): readonly string[] {
  const right = new Map(en.map((leaf) => [leafId(leaf), leaf.value]));
  const problems: string[] = [];
  for (const leaf of pt) {
    const other = right.get(leafId(leaf));
    if (other !== undefined && placeholderNames(leaf.value) !== placeholderNames(other)) {
      problems.push(`placeholders ${leafId(leaf)}`);
    }
  }
  return problems;
}

function pluralMate(key: string): string | null {
  if (key.endsWith("_one")) {
    return `${key.slice(0, -"_one".length)}_other`;
  }
  if (key.endsWith("_other")) {
    return `${key.slice(0, -"_other".length)}_one`;
  }
  return null;
}

/** Plural keys missing `_one` or `_other`. */
export function pluralGaps(leaves: readonly Leaf[]): readonly string[] {
  const have = new Set(leaves.map(leafId));
  const problems: string[] = [];
  for (const leaf of leaves) {
    const mate = pluralMate(leaf.key);
    if (mate !== null && !have.has(`${leaf.ns}:${mate}`)) {
      problems.push(`plural ${leafId(leaf)}`);
    }
  }
  return problems;
}

function mentioned(leaf: Leaf, corpus: string): boolean {
  const qualified = `${leaf.ns}:${leaf.key}`;
  if (corpus.includes(`"${qualified}"`) || corpus.includes(`'${qualified}'`)) {
    return true;
  }
  if (leaf.ns !== "common") {
    return false;
  }
  return corpus.includes(`"${leaf.key}"`) || corpus.includes(`'${leaf.key}'`);
}

/** Keys that no TypeScript source quotes. */
export function unusedKeys(leaves: readonly Leaf[], corpus: string): readonly string[] {
  const problems: string[] = [];
  for (const leaf of leaves) {
    if (!mentioned(leaf, corpus)) {
      problems.push(`unused ${leafId(leaf)}`);
    }
  }
  return problems;
}

/** Error codes from the engine that have no `errors` string. */
export function missingErrorCodes(
  codes: readonly string[],
  leaves: readonly Leaf[],
): readonly string[] {
  const have = new Set(leaves.filter((leaf) => leaf.ns === "errors").map((leaf) => leaf.key));
  const problems: string[] = [];
  for (const code of codes) {
    if (!have.has(code)) {
      problems.push(`missing errors:${code}`);
    }
  }
  return problems;
}

function enumStrings(schema: unknown): readonly string[] {
  if (!isRecord(schema) || !Array.isArray(schema.enum)) {
    return [];
  }
  return schema.enum.filter((item): item is string => typeof item === "string");
}

function problemCode(schema: unknown): unknown {
  if (!isRecord(schema) || !isRecord(schema.properties)) {
    return undefined;
  }
  return schema.properties.code;
}

function refTarget(code: unknown, schemas: Record<string, unknown>): unknown {
  if (!isRecord(code) || typeof code.$ref !== "string" || code.$ref === "") {
    return undefined;
  }
  const name = code.$ref.split("/").at(-1) ?? "";
  if (name === "") {
    return undefined;
  }
  return schemas[name];
}

function problemCodes(schema: unknown, schemas: Record<string, unknown>): readonly string[] {
  const code = problemCode(schema);
  const direct = enumStrings(code);
  if (direct.length > 0) {
    return direct;
  }
  return enumStrings(refTarget(code, schemas));
}

function schemasOf(doc: unknown): Record<string, unknown> | null {
  if (!isRecord(doc) || !isRecord(doc.components) || !isRecord(doc.components.schemas)) {
    return null;
  }
  return doc.components.schemas;
}

/** Read `ErrorCode` and `Problem.code` enums from an OpenAPI document. */
export function errorCodesFromDocument(doc: unknown): readonly string[] {
  const schemas = schemasOf(doc);
  if (schemas === null) {
    return [];
  }
  const codes = [...enumStrings(schemas.ErrorCode), ...problemCodes(schemas.Problem, schemas)];
  return [...new Set(codes)];
}

/** Every catalog failure for one pair of locales. */
export function i18nProblems(input: {
  readonly pt: readonly Leaf[];
  readonly en: readonly Leaf[];
  readonly corpus: string;
  readonly errorCodes: readonly string[];
}): readonly string[] {
  return [
    ...keyMismatch(input.pt, input.en),
    ...placeholderMismatch(input.pt, input.en),
    ...pluralGaps(input.pt),
    ...pluralGaps(input.en),
    ...unusedKeys(input.pt, input.corpus),
    ...missingErrorCodes(input.errorCodes, input.pt),
    ...missingErrorCodes(input.errorCodes, input.en),
  ];
}
