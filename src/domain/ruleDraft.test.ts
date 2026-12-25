import assert from "node:assert/strict";
import { test } from "node:test";

import * as fc from "fast-check";

import {
  actionOf,
  blankDraft,
  canAdd,
  canNegate,
  canWrap,
  depthOf,
  draftFromProposal,
  draftFromRule,
  matchOf,
  opsFor,
  reduceDraft,
  type Draft,
  type Group,
  type Node,
} from "./ruleDraft.ts";
import { ruleSummary } from "./ruleSummary.ts";

const words = {
  and: "e",
  or: "ou",
  not: "não",
  clause: (field: string, op: string, value: string) => `${field} ${op} ${value}`,
};

void test("a description rule round-trips through the stored document", () => {
  const named = reduceDraft(blankDraft(), { type: "name", value: "Regra teste" });
  const filled = reduceDraft(named, { type: "leaf", id: "leaf", value: "LOJA TESTE" });
  const classified = reduceDraft(filled, { type: "category", value: "varias" });
  const scoped = reduceDraft(classified, { type: "scope", value: "conjunta" });
  const tagged = reduceDraft(scoped, { type: "tags", value: "viagemteste" });
  const match = matchOf(tagged.root);
  const action = actionOf(tagged.action);
  assert.ok(match !== null);
  assert.ok(action !== null);
  const stored = draftFromRule({
    id: "r1",
    name: "Regra teste",
    version: 3,
    description: "Nota teste",
    group_id: "g1",
    enabled: false,
    match,
    action,
  });
  assert.ok(stored !== null);
  assert.equal(stored.locked, false);
  assert.equal(stored.enabled, false);
  assert.deepEqual(matchOf(stored.root), match);
  assert.deepEqual(actionOf(stored.action), action);
  assert.equal(ruleSummary(stored.root, words).includes("LOJA TESTE"), true);
});

void test("amount, sign, and tag actions keep the engine shape", () => {
  const amount = reduceDraft(blankDraft(), { type: "leaf", id: "leaf", field: "amount" });
  const between = reduceDraft(amount, { type: "leaf", id: "leaf", op: "between", value: "10,20" });
  assert.deepEqual(matchOf(between.root), { all: [{ field: "amount", op: "between", value: [10, 20] }] });
  const backwards = reduceDraft(amount, { type: "leaf", id: "leaf", op: "between", value: "20,10" });
  assert.equal(matchOf(backwards.root), null);
  const sign = reduceDraft(blankDraft(), { type: "leaf", id: "leaf", field: "sign" });
  const credit = reduceDraft(sign, { type: "leaf", id: "leaf", value: "credit" });
  assert.deepEqual(matchOf(credit.root), { all: [{ field: "sign", op: "is", value: "credit" }] });
  const tagged = reduceDraft(blankDraft(), { type: "action", action: "tag" });
  const withTag = reduceDraft(tagged, { type: "tags", value: "viagemteste" });
  assert.deepEqual(actionOf(withTag.action), { type: "tag", tags: ["viagemteste"] });
  const split = reduceDraft(blankDraft(), { type: "action", action: "split" });
  const ready = reduceDraft(split, { type: "template", value: "tpl" });
  assert.deepEqual(actionOf(ready.action), { type: "split", template_id: "tpl" });
  assert.equal(actionOf(split.action), null);
  assert.equal(actionOf(tagged.action), null);
});

void test("a bad tree is locked and a bad code is refused", () => {
  const locked = draftFromRule({
    id: "r1",
    name: "Regra teste",
    version: 1,
    match: { not: { not: { all: [{ field: "description", op: "contains", value: "LOJA TESTE" }] } } },
    action: { type: "classify", category_code: "varias" },
  });
  assert.ok(locked !== null);
  assert.equal(locked.locked, true);
  const ignored = reduceDraft(locked, { type: "add", parentId: "root", id: "extra" });
  assert.equal(ignored.root.children.length, 1);
  assert.equal(draftFromRule({ name: "Regra teste" }), null);
  const bad = reduceDraft(blankDraft(), { type: "category", value: "Varias" });
  assert.equal(actionOf(bad.action), null);
  const long = reduceDraft(blankDraft(), { type: "leaf", id: "leaf", value: "x".repeat(201) });
  assert.equal(matchOf(long.root), null);
  assert.deepEqual(opsFor("merchant"), ["contains", "equals", "starts_with", "ends_with", "regex"]);
});

void test("wrap, negate, and remove stay inside the depth limit", () => {
  let draft = reduceDraft(blankDraft(), { type: "add", parentId: "root", id: "second" });
  draft = reduceDraft(draft, { type: "wrap", id: "leaf", groupId: "inner" });
  draft = reduceDraft(draft, { type: "negate", id: "leaf" });
  draft = reduceDraft(draft, { type: "mode", id: "inner", mode: "any" });
  draft = reduceDraft(draft, { type: "remove", id: "second" });
  assert.equal(draft.root.children.length, 1);
  assert.equal(canWrap(draft.root, "root"), false);
  assert.equal(canAdd(draft.root, "missing"), false);
  assert.equal(canNegate(draft.root, "missing"), false);
  const again = reduceDraft(draft, { type: "add", parentId: "root", id: "leaf" });
  assert.equal(again.root.children.length, 1);
  assert.ok(maxDepth(draft.root, 1) <= 4);
  assert.equal(ruleSummary(draft.root, words).includes("não"), true);
});

void test("refused edits and odd documents do not invent a tree", () => {
  const blank = blankDraft();
  assert.equal(reduceDraft(blank, { type: "add", parentId: "leaf", id: "extra" }).root.children.length, 1);
  assert.equal(reduceDraft(blank, { type: "add", parentId: "root", id: "" }).root.children.length, 1);
  assert.equal(reduceDraft(blank, { type: "negate", id: "missing" }).root, blank.root);
  assert.equal(reduceDraft(blank, { type: "remove", id: "root" }).root.children.length, 1);
  assert.equal(reduceDraft(blank, { type: "wrap", id: "leaf", groupId: "" }).root.children.length, 1);
  assert.equal(reduceDraft(blank, { type: "wrap", id: "leaf", groupId: "leaf" }).root.children.length, 1);
  assert.equal(reduceDraft(blank, { type: "leaf", id: "root", value: "x" }).root.children.length, 1);
  const wrapped = reduceDraft(reduceDraft(blank, { type: "wrap", id: "leaf", groupId: "w1" }), { type: "wrap", id: "leaf", groupId: "w2" });
  assert.equal(reduceDraft(wrapped, { type: "negate", id: "leaf" }).root.children.length, 1);
  const tagged = reduceDraft(reduceDraft(blank, { type: "action", action: "tag" }), { type: "tags", value: "Nope" });
  assert.equal(actionOf(tagged.action), null);
  const amount = reduceDraft(blank, { type: "leaf", id: "leaf", field: "amount" });
  assert.equal(matchOf(reduceDraft(amount, { type: "leaf", id: "leaf", value: "nope" }).root), null);
  assert.deepEqual(matchOf(reduceDraft(amount, { type: "leaf", id: "leaf", value: "10" }).root), { all: [{ field: "amount", op: "eq", value: 10 }] });
  const between = reduceDraft(amount, { type: "leaf", id: "leaf", op: "between", value: "1,x" });
  assert.equal(matchOf(between.root), null);
  const deep = nest(blank.root, 5);
  assert.equal(matchOf(deep), null);
  assert.equal(matchOf({ ...blank.root, children: [] }), null);
  const read = draftFromRule({
    id: "r1",
    name: "Regra teste",
    version: 1,
    match: { all: [{ field: "amount", op: "eq", value: 10 }, { field: "amount", op: "between", value: [1, 2] }] },
    action: { type: "classify", category_code: "varias", tags: [1, "viagemteste"] },
  });
  assert.ok(read !== null);
  assert.equal(read.locked, false);
  assert.equal(draftFromRule({ id: "r1", name: "Regra teste", version: 1, match: { all: [] }, action: { type: "split" } })?.locked, true);
  assert.equal(draftFromRule({ id: "r1", name: "Regra teste", version: 1, match: { all: [null] }, action: null })?.locked, true);
  assert.equal(draftFromRule({ id: "r1", name: "Regra teste", version: 1, match: { not: null }, action: { type: "other" } })?.locked, true);
});

void test("random edits keep a child and a depth of four", async () => {
  await fc.assert(fc.property(fc.array(fc.integer({ min: 0, max: 4 }), { maxLength: 16 }), (steps) => {
    let draft = blankDraft();
    steps.forEach((kind, index) => {
      draft = apply(draft, kind, index);
    });
    assert.ok(draft.root.children.length >= 1);
    assert.ok(maxDepth(draft.root, 1) <= 4);
    assert.equal(depthOf(draft.root, "missing"), null);
  }));
});

function apply(draft: Draft, kind: number, index: number): Draft {
  const id = firstLeaf(draft.root);
  if (kind === 0) {
    return reduceDraft(draft, { type: "add", parentId: "root", id: `a${String(index)}` });
  }
  if (id === null) {
    return draft;
  }
  if (kind === 1) {
    return reduceDraft(draft, { type: "negate", id });
  }
  if (kind === 2) {
    return reduceDraft(draft, { type: "wrap", id, groupId: `w${String(index)}` });
  }
  if (kind === 3) {
    return reduceDraft(draft, { type: "remove", id });
  }
  return reduceDraft(draft, { type: "mode", id: "root", mode: index % 2 === 0 ? "all" : "any" });
}

function nest(node: Group, left: number): Group {
  if (left === 0) {
    return node;
  }
  return { ...node, children: [nest({ kind: "group", id: `d${String(left)}`, mode: "all", negated: false, children: node.children }, left - 1)] };
}

function firstLeaf(node: Node): string | null {
  if (node.kind === "leaf") {
    return node.id;
  }
  const child = node.children[0];
  return child === undefined ? null : firstLeaf(child);
}

function maxDepth(node: Group, depth: number): number {
  const nested = node.children.map((child) => (child.kind === "group" ? maxDepth(child, depth + 1) : depth + 1));
  return nested.reduce((highest, value) => Math.max(highest, value), depth);
}

void test("a suggestion draft needs a match and an action it can read", () => {
  const match = { field: "merchant", op: "equals", value: "LOJA CASA" };
  const action = { type: "classify", category_code: "varias" };
  const draft = draftFromProposal({ match: { all: [match] }, action });
  assert.ok(draft !== null);
  assert.equal(draft.action.type, "classify");
  assert.deepEqual(matchOf(draft.root), { all: [match] });
  for (const proposal of [null, "text", { action }, { match }, { match, action: { type: "other" } }]) {
    assert.equal(draftFromProposal(proposal), null);
  }
});
