import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

type Tokens = ReadonlyMap<string, string>;

const css = readFileSync(new URL("./tokens.css", import.meta.url), "utf8");

/** The custom properties of the first block that follows `opening`. */
function block(opening: string): Tokens {
  const start = css.indexOf(opening);
  assert.ok(start >= 0, `no block ${opening}`);
  const body = css.slice(start + opening.length, css.indexOf("}", start));
  return new Map([...body.matchAll(/--([\w-]+):\s*([^;]+);/gu)].map((match) => [match[1] ?? "", match[2] ?? ""]));
}

const light = block("\n:root {");
const darkSystem = block(':root:not([data-theme="light"]) {');
const darkChosen = block(':root[data-theme="dark"] {');

function valueOf(tokens: Tokens, name: string): string {
  const value = tokens.get(name) ?? light.get(name);
  assert.ok(value !== undefined, `no token --${name}`);
  const alias = /^var\(--([\w-]+)\)$/u.exec(value)?.[1];
  return alias === undefined ? value : valueOf(tokens, alias);
}

function luminance(hex: string): number {
  assert.match(hex, /^#[0-9a-f]{6}$/u);
  const [red = 0, green = 0, blue = 0] = [1, 3, 5].map((at) => {
    const part = Number.parseInt(hex.slice(at, at + 2), 16) / 255;
    return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

/** The WCAG 2 contrast ratio of two tokens. */
function ratio(tokens: Tokens, first: string, second: string): number {
  const [low = 0, high = 0] = [first, second].map((name) => luminance(valueOf(tokens, name))).sort((a, b) => a - b);
  return (high + 0.05) / (low + 0.05);
}

/** Every text and the surfaces it is on. WCAG 1.4.3 asks for 4.5. */
const TEXT: readonly (readonly [string, readonly string[]])[] = [
  ["text", ["bg", "surface", "sunken", "accent-soft", "danger-soft", "warn-soft", "ok-soft"]],
  ["muted", ["bg", "surface", "sunken", "accent-soft", "danger-soft", "warn-soft", "ok-soft"]],
  ["accent", ["bg", "surface", "sunken", "accent-soft"]],
  ["on-accent", ["accent"]],
  ["danger", ["bg", "surface", "danger-soft"]],
  ["warn", ["bg", "surface", "warn-soft"]],
  ["ok", ["bg", "surface", "ok-soft"]],
  ["money-in", ["bg", "surface", "sunken", "accent-soft"]],
  ["money-out", ["bg", "surface", "sunken", "accent-soft"]],
  ["confidence-high", ["bg", "surface"]],
  ["confidence-medium", ["bg", "surface"]],
  ["confidence-low", ["bg", "surface"]],
];

const SLOTS = Array.from({ length: 12 }, (_, index) => String(index + 1));

/** Every edge, mark, and ring, and what is around it. WCAG 1.4.11 asks for 3. */
const MARKS: readonly (readonly [string, readonly string[]])[] = [
  ["control", ["bg", "surface", "sunken", "accent-soft"]],
  ["focus", ["bg", "surface", "sunken", "accent-soft"]],
  ["scope-joint", ["surface", "sunken"]],
  ["scope-personal-1", ["surface", "sunken"]],
  ["scope-personal-2", ["surface", "sunken"]],
  ["chart-other", ["surface"]],
  ...SLOTS.map((slot): readonly [string, readonly string[]] => [`chart-${slot}`, ["surface"]]),
];

function tooWeak(tokens: Tokens, pairs: typeof TEXT, least: number): readonly string[] {
  return pairs.flatMap(([front, backs]) => backs
    .filter((back) => ratio(tokens, front, back) < least)
    .map((back) => `${front} on ${back}: ${ratio(tokens, front, back).toFixed(2)}`));
}

void test("the two dark lists are the same", () => {
  assert.ok(darkSystem.size > 40);
  assert.deepEqual([...darkSystem], [...darkChosen]);
});

for (const [theme, tokens] of [["light", light], ["dark", darkChosen]] as const) {
  void test(`every text of the ${theme} theme has a contrast of 4.5`, () => {
    assert.deepEqual(tooWeak(tokens, TEXT, 4.5), []);
  });

  void test(`every edge and mark of the ${theme} theme has a contrast of 3`, () => {
    assert.deepEqual(tooWeak(tokens, MARKS, 3), []);
  });

  void test(`the number inside each ${theme} chart colour has a contrast of 4.5`, () => {
    const pairs = SLOTS.map((slot): readonly [string, readonly string[]] => [`chart-ink-${slot}`, [`chart-${slot}`]]);
    assert.deepEqual(tooWeak(tokens, pairs, 4.5), []);
  });
}
