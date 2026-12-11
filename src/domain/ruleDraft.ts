/** A condition the person can edit. The root is always a group. */

const FIELDS = ["description", "merchant", "amount", "sign"] as const;

export type Field = (typeof FIELDS)[number];

const TEXT_OPS = ["contains", "equals", "starts_with", "ends_with", "regex"] as const;

const AMOUNT_OPS = ["eq", "lt", "lte", "gt", "gte", "between"] as const;

const SIGN_OP = "is";

const CODE = /^[a-z][a-z0-9_]{0,63}$/;

/** Engine walk depth. A node deeper than this is refused. */
const MAX_DEPTH = 4;

export interface Leaf {
  readonly kind: "leaf";
  readonly id: string;
  readonly field: Field;
  readonly op: string;
  readonly value: string;
  readonly negated: boolean;
}

export interface Group {
  readonly kind: "group";
  readonly id: string;
  readonly mode: "all" | "any";
  readonly negated: boolean;
  readonly children: readonly Node[];
}

export type Node = Leaf | Group;

interface ClassifyAction {
  readonly type: "classify";
  readonly scope: string;
  readonly category: string;
  readonly tags: string;
}

interface TagAction {
  readonly type: "tag";
  readonly tags: string;
}

interface SplitAction {
  readonly type: "split";
  readonly templateId: string;
}

export type Action = ClassifyAction | TagAction | SplitAction;

export interface Draft {
  readonly name: string;
  readonly description: string;
  readonly groupId: string;
  readonly enabled: boolean;
  readonly note: string;
  readonly version: number | null;
  readonly ruleId: string | null;
  readonly locked: boolean;
  readonly root: Group;
  readonly action: Action;
}

export type DraftEvent =
  | { readonly type: "name" | "description" | "note" | "group"; readonly value: string }
  | { readonly type: "enabled"; readonly value: boolean }
  | { readonly type: "mode"; readonly id: string; readonly mode: "all" | "any" }
  | { readonly type: "add"; readonly parentId: string; readonly id: string }
  | { readonly type: "remove"; readonly id: string }
  | { readonly type: "leaf"; readonly id: string; readonly field?: Field; readonly op?: string; readonly value?: string }
  | { readonly type: "negate"; readonly id: string }
  | { readonly type: "wrap"; readonly id: string; readonly groupId: string }
  | { readonly type: "action"; readonly action: Action["type"] }
  | { readonly type: "scope" | "category" | "tags" | "template"; readonly value: string };

/** A new rule with one description condition. */
export function blankDraft(): Draft {
  return {
    name: "",
    description: "",
    groupId: "",
    enabled: true,
    note: "",
    version: null,
    ruleId: null,
    locked: false,
    root: group("root", "all", [leaf("leaf", "description", "contains", "")]),
    action: { type: "classify", scope: "", category: "", tags: "" },
  };
}

/** Apply one edit. A locked tree ignores condition changes. */
export function reduceDraft(draft: Draft, event: DraftEvent): Draft {
  const text = textDraft(draft, event);
  if (text !== null) {
    return text;
  }
  if (event.type === "enabled") {
    return { ...draft, enabled: event.value };
  }
  if (isActionEvent(event)) {
    return { ...draft, action: nextAction(draft.action, event) };
  }
  if (draft.locked) {
    return draft;
  }
  return { ...draft, root: nextRoot(draft.root, event) };
}

/** Operators the field accepts. */
export function opsFor(field: Field): readonly string[] {
  if (field === "amount") {
    return AMOUNT_OPS;
  }
  if (field === "sign") {
    return [SIGN_OP];
  }
  return TEXT_OPS;
}

/** Depth of a node. The root is 1. */
export function depthOf(root: Group, id: string): number | null {
  return findDepth(root, id, 1);
}

/** True when a child leaf still fits under this parent. */
export function canAdd(root: Group, parentId: string): boolean {
  const depth = depthOf(root, parentId);
  return depth !== null && depth <= 3;
}

/** True when wrapping this node in `not` still fits. */
export function canNegate(root: Group, id: string): boolean {
  const depth = depthOf(root, id);
  return depth !== null && depth <= 3;
}

/** True when this node can move into a new group. */
export function canWrap(root: Group, id: string): boolean {
  const node = findNode(root, id);
  const depth = depthOf(root, id);
  if (node === null || node.kind === "group" && node.id === root.id || depth === null) {
    return false;
  }
  return !node.negated && depth <= 3;
}

/** The match document, or null when a value is not acceptable. */
export function matchOf(root: Group): Record<string, unknown> | null {
  return nodeJson(root, 1);
}

/** The action document, or null when a code is missing. */
export function actionOf(action: Action): Record<string, unknown> | null {
  if (action.type === "split") {
    return action.templateId.trim() === "" ? null : { type: "split", template_id: action.templateId.trim() };
  }
  const tags = codes(action.tags);
  if (tags === null) {
    return null;
  }
  if (action.type === "tag") {
    return tags.length === 0 ? null : { type: "tag", tags };
  }
  if (!CODE.test(action.category)) {
    return null;
  }
  const body: Record<string, unknown> = { type: "classify", category_code: action.category, tags };
  if (action.scope !== "") {
    body.scope_code = action.scope;
  }
  return body;
}

/** A suggestion draft has a match and an action, and no saved id. */
export function draftFromProposal(value: unknown): Draft | null {
  const body = record(value);
  if (body === null) {
    return null;
  }
  const root = parseGroup(body.match, "root");
  const action = parseAction(body.action);
  if (root === null || action === null) {
    return null;
  }
  return { ...blankDraft(), root, action };
}

/** Read a stored rule. An unreadable tree is locked so a save cannot replace it. */
export function draftFromRule(value: unknown): Draft | null {
  const body = record(value);
  const version = whole(body?.version);
  if (!isIdentity(body, version) || version === null) {
    return null;
  }
  return storedDraft(body, version);
}

function textDraft(draft: Draft, event: DraftEvent): Draft | null {
  if (event.type !== "name" && event.type !== "description" && event.type !== "note" && event.type !== "group") {
    return null;
  }
  return { ...draft, [event.type === "group" ? "groupId" : event.type]: event.value };
}

function isActionEvent(event: DraftEvent): boolean {
  return event.type === "action" || event.type === "scope" || event.type === "category" || event.type === "tags" || event.type === "template";
}

function isIdentity(body: Record<string, unknown> | null, version: number | null): body is Record<string, unknown> {
  return body !== null && typeof body.id === "string" && typeof body.name === "string" && version !== null;
}

function storedDraft(body: Record<string, unknown>, version: number): Draft {
  const parsed = parseGroup(body.match, "root");
  const action = parseAction(body.action);
  const name = text(body.name);
  const id = text(body.id);
  return {
    name,
    description: text(body.description),
    groupId: text(body.group_id),
    enabled: body.enabled === true,
    note: "",
    version,
    ruleId: id,
    locked: parsed === null || action === null,
    root: parsed ?? blankDraft().root,
    action: action ?? { type: "classify", scope: "", category: "", tags: "" },
  };
}

function nextRoot(root: Group, event: DraftEvent): Group {
  if (event.type === "mode") {
    return setMode(root, event.id, event.mode);
  }
  if (event.type === "add") {
    return addLeaf(root, event.parentId, event.id);
  }
  if (event.type === "remove") {
    return removeNode(root, event.id);
  }
  if (event.type === "leaf") {
    return setLeaf(root, event);
  }
  if (event.type === "negate") {
    return toggleNegate(root, event.id);
  }
  if (event.type === "wrap") {
    return wrapNode(root, event.id, event.groupId);
  }
  return root;
}

function nextAction(action: Action, event: DraftEvent): Action {
  if (event.type === "action") {
    return switched(event.action);
  }
  if (event.type === "template" || event.type === "scope") {
    return placeAction(action, event);
  }
  if (event.type === "category" || event.type === "tags") {
    return labelAction(action, event);
  }
  return action;
}

function placeAction(action: Action, event: DraftEvent): Action {
  if (event.type === "template") {
    return action.type === "split" ? { ...action, templateId: event.value } : action;
  }
  if (event.type === "scope" && action.type === "classify") {
    return { ...action, scope: event.value };
  }
  return action;
}

function labelAction(action: Action, event: DraftEvent): Action {
  if (event.type === "category" && action.type === "classify") {
    return { ...action, category: event.value };
  }
  if (event.type === "tags" && action.type !== "split") {
    return { ...action, tags: event.value };
  }
  return action;
}

function switched(type: Action["type"]): Action {
  if (type === "tag") {
    return { type: "tag", tags: "" };
  }
  if (type === "split") {
    return { type: "split", templateId: "" };
  }
  return { type: "classify", scope: "", category: "", tags: "" };
}

function setMode(root: Group, id: string, mode: "all" | "any"): Group {
  const edited = mapNode(root, id, (node) => (node.kind === "group" ? { ...node, mode } : node));
  return edited.kind === "group" ? edited : root;
}

function addLeaf(root: Group, parentId: string, id: string): Group {
  if (!canAdd(root, parentId) || id === "" || findNode(root, id) !== null) {
    return root;
  }
  const edited = mapNode(root, parentId, (node) => {
    if (node.kind !== "group") {
      return node;
    }
    return { ...node, children: [...node.children, leaf(id, "description", "contains", "")] };
  });
  return edited.kind === "group" ? edited : root;
}

function removeNode(root: Group, id: string): Group {
  if (id === root.id) {
    return root;
  }
  const edited = dropNode(root, id);
  return edited !== null && edited.kind === "group" ? edited : root;
}

function setLeaf(root: Group, event: { readonly id: string; readonly field?: Field; readonly op?: string; readonly value?: string }): Group {
  const edited = mapNode(root, event.id, (node) => {
    if (node.kind !== "leaf") {
      return node;
    }
    return applyLeaf(node, event);
  });
  return edited.kind === "group" ? edited : root;
}

function applyLeaf(node: Leaf, event: { readonly field?: Field; readonly op?: string; readonly value?: string }): Leaf {
  const field = event.field ?? node.field;
  return { ...node, field, op: leafOp(node, event, field), value: leafValue(node, event) };
}

function leafOp(node: Leaf, event: { readonly field?: Field; readonly op?: string }, field: Field): string {
  const ops = opsFor(field);
  const fallback = ops[0] ?? node.op;
  const requested = event.field !== undefined ? fallback : event.op ?? node.op;
  return ops.includes(requested) ? requested : fallback;
}

function leafValue(node: Leaf, event: { readonly field?: Field; readonly value?: string }): string {
  if (event.field !== undefined) {
    return "";
  }
  return event.value ?? node.value;
}

function toggleNegate(root: Group, id: string): Group {
  const node = findNode(root, id);
  if (node === null) {
    return root;
  }
  if (!node.negated && !canNegate(root, id)) {
    return root;
  }
  const edited = mapNode(root, id, (current) => ({ ...current, negated: !current.negated }));
  return edited.kind === "group" ? edited : root;
}

function wrapNode(root: Group, id: string, groupId: string): Group {
  if (!canWrap(root, id) || groupId === "" || findNode(root, groupId) !== null) {
    return root;
  }
  const edited = mapNode(root, id, (node) => group(groupId, "all", [{ ...node, negated: false }]));
  return edited.kind === "group" ? edited : root;
}

function nodeJson(node: Node, depth: number): Record<string, unknown> | null {
  if (depth > MAX_DEPTH) {
    return null;
  }
  const body = node.kind === "leaf" ? leafJson(node) : groupJson(node, depth);
  if (body === null) {
    return null;
  }
  if (!node.negated) {
    return body;
  }
  if (depth + 1 > MAX_DEPTH) {
    return null;
  }
  return { not: body };
}

function groupJson(node: Group, depth: number): Record<string, unknown> | null {
  if (node.children.length === 0) {
    return null;
  }
  const children: Record<string, unknown>[] = [];
  for (const child of node.children) {
    const json = nodeJson(child, depth + 1);
    if (json === null) {
      return null;
    }
    children.push(json);
  }
  return { [node.mode]: children };
}

function leafJson(node: Leaf): Record<string, unknown> | null {
  if (node.field === "amount") {
    return amountJson(node);
  }
  if (node.field === "sign") {
    return signJson(node);
  }
  if (node.value.trim() === "" || node.value.length > 200) {
    return null;
  }
  return { field: node.field, op: node.op, value: node.value };
}

function amountJson(node: Leaf): Record<string, unknown> | null {
  if (node.op === "between") {
    return betweenJson(node);
  }
  const value = minor(node.value);
  if (value === null) {
    return null;
  }
  return { field: "amount", op: node.op, value };
}

function betweenJson(node: Leaf): Record<string, unknown> | null {
  const parts = node.value.split(",");
  const low = minor(parts[0] ?? "");
  const high = minor(parts[1] ?? "");
  if (low === null || high === null || parts.length !== 2 || low > high) {
    return null;
  }
  return { field: "amount", op: "between", value: [low, high] };
}

function signJson(node: Leaf): Record<string, unknown> | null {
  if (node.value !== "debit" && node.value !== "credit") {
    return null;
  }
  return { field: "sign", op: "is", value: node.value };
}

function parseGroup(value: unknown, id: string): Group | null {
  const unwrapped = unwrap(value);
  if (unwrapped === null || unwrapped.node.kind !== "group") {
    return null;
  }
  return { ...unwrapped.node, id, negated: unwrapped.negated };
}

function parseNode(value: unknown, id: string): Node | null {
  const unwrapped = unwrap(value);
  if (unwrapped === null) {
    return null;
  }
  return { ...unwrapped.node, negated: unwrapped.negated, id };
}

function unwrap(value: unknown): { readonly node: Node; readonly negated: boolean } | null {
  const body = record(value);
  if (body === null) {
    return null;
  }
  if ("not" in body) {
    const inner = unwrap(body.not);
    if (inner === null || inner.negated) {
      return null;
    }
    return { node: inner.node, negated: true };
  }
  const grouped = parseChildren(body);
  if (grouped !== null) {
    return { node: grouped, negated: false };
  }
  const parsed = parseLeaf(body);
  if (parsed === null) {
    return null;
  }
  return { node: parsed, negated: false };
}

function parseChildren(body: Record<string, unknown>): Group | null {
  const mode = "all" in body ? "all" : "any" in body ? "any" : null;
  if (mode === null || !Array.isArray(body[mode])) {
    return null;
  }
  const children: Node[] = [];
  let index = 0;
  for (const item of body[mode]) {
    const child = parseNode(item, `n${String(index)}`);
    index += 1;
    if (child === null) {
      return null;
    }
    children.push(child);
  }
  if (children.length === 0) {
    return null;
  }
  return group("g", mode, children);
}

function parseLeaf(body: Record<string, unknown>): Leaf | null {
  if (!isField(body.field) || typeof body.op !== "string" || !opsFor(body.field).includes(body.op)) {
    return null;
  }
  return leaf("l", body.field, body.op, valueText(body.value));
}

function parseAction(value: unknown): Action | null {
  const body = record(value);
  if (body === null || typeof body.type !== "string") {
    return null;
  }
  return actionFrom(body);
}

function actionFrom(body: Record<string, unknown>): Action | null {
  const tags = Array.isArray(body.tags) ? body.tags.filter((item) => typeof item === "string").join(" ") : "";
  if (body.type === "classify" && typeof body.category_code === "string") {
    return { type: "classify", scope: text(body.scope_code), category: body.category_code, tags };
  }
  if (body.type === "tag") {
    return { type: "tag", tags };
  }
  if (body.type === "split" && typeof body.template_id === "string") {
    return { type: "split", templateId: body.template_id };
  }
  return null;
}

function mapNode(node: Node, id: string, edit: (node: Node) => Node): Node {
  if (node.id === id) {
    return edit(node);
  }
  if (node.kind === "leaf") {
    return node;
  }
  return { ...node, children: node.children.map((child) => mapNode(child, id, edit)) };
}

function dropNode(node: Node, id: string): Node | null {
  if (node.id === id) {
    return null;
  }
  if (node.kind === "leaf") {
    return node;
  }
  let found = false;
  const children: Node[] = [];
  for (const child of node.children) {
    const next = dropNode(child, id);
    found = found || next !== child;
    if (next !== null) {
      children.push(next);
    }
  }
  if (found && children.length === 0) {
    return node;
  }
  return { ...node, children };
}

function findNode(node: Node, id: string): Node | null {
  if (node.id === id) {
    return node;
  }
  if (node.kind === "leaf") {
    return null;
  }
  for (const child of node.children) {
    const found = findNode(child, id);
    if (found !== null) {
      return found;
    }
  }
  return null;
}

function findDepth(node: Node, id: string, depth: number): number | null {
  if (node.id === id) {
    return depth;
  }
  if (node.kind === "leaf") {
    return null;
  }
  for (const child of node.children) {
    const found = findDepth(child, id, depth + 1);
    if (found !== null) {
      return found;
    }
  }
  return null;
}

function leaf(id: string, field: Field, op: string, value: string): Leaf {
  return { kind: "leaf", id, field, op, value, negated: false };
}

function group(id: string, mode: "all" | "any", children: readonly Node[]): Group {
  return { kind: "group", id, mode, negated: false, children };
}

function codes(value: string): string[] | null {
  const parts = value.trim() === "" ? [] : value.trim().split(/\s+/);
  for (const part of parts) {
    if (!CODE.test(part)) {
      return null;
    }
  }
  return parts;
}

function minor(value: string): number | null {
  if (!/^\d+$/.test(value.trim())) {
    return null;
  }
  return Number(value.trim());
}

function valueText(value: unknown): string {
  if (typeof value === "string") {
    return value;
  }
  if (typeof value === "number" && Number.isInteger(value)) {
    return String(value);
  }
  if (Array.isArray(value) && value.length === 2 && typeof value[0] === "number" && typeof value[1] === "number") {
    return `${String(value[0])},${String(value[1])}`;
  }
  return "";
}

function isField(value: unknown): value is Field {
  return FIELDS.some((field) => field === value);
}

function record(value: unknown): Record<string, unknown> | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return null;
  }
  return Object.fromEntries(Object.entries(value));
}

function text(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function whole(value: unknown): number | null {
  if (typeof value !== "number" || !Number.isInteger(value)) {
    return null;
  }
  return value;
}
