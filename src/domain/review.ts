import { labelText, partSource, type CodedChoice, type PartSource } from "./txnRead.ts";

/** One proposed part. Codes are what confirm sends back. */
export interface ReviewPart {
  readonly scopeCode: string;
  readonly categoryCode: string;
  readonly subcategoryCode: string | null;
  readonly beneficiaryId: string | null;
  readonly tags: readonly string[];
  readonly amountMinor: number;
  readonly note: string | null;
  readonly source: PartSource;
}

/** Confidence the engine stored on the staged row. */
type ConfidenceBand = "high" | "medium" | "low" | "";

/** One staged line. A group shares `groupId` and is decided together. */
export interface ReviewCard {
  readonly id: string;
  readonly groupId: string | null;
  readonly description: string;
  readonly valueDate: string;
  readonly amountMinor: number;
  readonly currency: string;
  readonly hash: string;
  readonly band: ConfidenceBand;
  readonly defaultScope: boolean;
  readonly duplicateOf: string | null;
  readonly parts: readonly ReviewPart[];
}

/** The queue and which group is on screen. */
export interface ReviewState {
  readonly cards: readonly ReviewCard[];
  readonly index: number;
}

export type ReviewCommand = "next" | "prev" | "confirm" | "duplicate" | "not_ours";

export type ReviewEvent =
  | { readonly type: "next" }
  | { readonly type: "prev" }
  | { readonly type: "drop" }
  | { readonly type: "replace"; readonly card: ReviewCard }
  | { readonly type: "scope"; readonly index: number; readonly scopeCode: string; readonly id?: string }
  | { readonly type: "category"; readonly index: number; readonly categoryCode: string; readonly id?: string };

const HASH = 64;

function record(value: unknown): Record<string, unknown> | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return null;
  }
  return Object.fromEntries(Object.entries(value));
}

function text(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function num(value: unknown): number {
  if (typeof value !== "number" || !Number.isInteger(value)) {
    return 0;
  }
  return value;
}

/** The batch named in `/review?batch=`, or an empty string. */
export function reviewBatch(path: string): string {
  const mark = path.indexOf("?");
  if (mark < 0) {
    return "";
  }
  return new URLSearchParams(path.slice(mark)).get("batch") ?? "";
}

/** One card per confirmation group, in list order. */
export function heads(cards: readonly ReviewCard[]): readonly ReviewCard[] {
  const seen = new Set<string>();
  const found: ReviewCard[] = [];
  for (const card of cards) {
    const key = card.groupId ?? card.id;
    if (!seen.has(key)) {
      seen.add(key);
      found.push(card);
    }
  }
  return found;
}

/** Check or clear a whole confirmation group. */
export function toggleIds(cards: readonly ReviewCard[], selected: ReadonlySet<string>, id: string): ReadonlySet<string> {
  const members = groupIds(cards, id);
  const next = new Set(selected);
  const on = members.length > 0 && members.every((item) => next.has(item));
  for (const item of members) {
    if (on) {
      next.delete(item);
    } else {
      next.add(item);
    }
  }
  return next;
}

/** High-confidence rows on this page, plus the rest of each of their groups. */
export function selectHigh(cards: readonly ReviewCard[]): readonly string[] {
  const chosen = new Set<string>();
  for (const card of cards) {
    if (card.band !== "high") {
      continue;
    }
    for (const id of groupIds(cards, card.id)) {
      chosen.add(id);
    }
  }
  return cards.filter((item) => chosen.has(item.id)).map((item) => item.id);
}

/** The selected rows, in page order. */
export function chosenCards(cards: readonly ReviewCard[], ids: ReadonlySet<string>): readonly ReviewCard[] {
  return cards.filter((item) => ids.has(item.id));
}

/** A bulk confirm needs a complete group, a hash, and a matching split, at most one page. */
export function selectionReady(cards: readonly ReviewCard[], ids: ReadonlySet<string>): boolean {
  const chosen = cards.filter((item) => ids.has(item.id));
  if (chosen.length === 0 || chosen.length > 200 || chosen.length !== ids.size) {
    return false;
  }
  return chosen.every((item) => canConfirm(item) && groupIds(cards, item.id).every((id) => ids.has(id)));
}

/** Drop the rows a bulk confirm registered. */
export function dropIds(state: ReviewState, ids: ReadonlySet<string>): ReviewState {
  const cards = state.cards.filter((item) => !ids.has(item.id));
  return { cards, index: clamp(state.index, heads(cards).length) };
}

/** Every id decided with this row. A row without a group is alone. */
export function groupIds(cards: readonly ReviewCard[], id: string): readonly string[] {
  const card = cards.find((item) => item.id === id);
  if (card === undefined) {
    return [];
  }
  if (card.groupId === null) {
    return [card.id];
  }
  return cards.filter((item) => item.groupId === card.groupId).map((item) => item.id);
}

/** Confirm needs a stored hash, a scope on every part, and a zero remainder. */
export function canConfirm(card: ReviewCard): boolean {
  if (card.hash.length !== HASH || card.parts.length === 0) {
    return false;
  }
  if (card.parts.some((part) => part.scopeCode.length === 0 || part.categoryCode.length === 0)) {
    return false;
  }
  return sum(card.parts) === card.amountMinor;
}

/** True when the draft still matches the proposal the hash covers. */
export function sameDraft(left: ReviewCard, right: ReviewCard): boolean {
  if (left.hash !== right.hash || left.parts.length !== right.parts.length) {
    return false;
  }
  return left.parts.every((part, index) => samePart(part, right.parts[index]));
}

const COMMANDS: Record<string, ReviewCommand> = {
  ArrowRight: "next",
  ArrowLeft: "prev",
  Enter: "confirm",
  d: "duplicate",
  D: "duplicate",
  x: "not_ours",
  X: "not_ours",
};

/** Controls that use every key: a picker reads arrows, letters, and Enter. */
const FIELDS = new Set(["INPUT", "SELECT", "TEXTAREA"]);

/** Controls that Enter activates. */
const ACTIVATED = new Set(["A", "BUTTON"]);

/**
 * A key the card understands, or null when the focused element `tag` uses that
 * key itself. Enter on another button must never confirm the line.
 */
export function reviewCommand(key: string, tag: string): ReviewCommand | null {
  if (FIELDS.has(tag) || (key === "Enter" && ACTIVATED.has(tag))) {
    return null;
  }
  return COMMANDS[key] ?? null;
}

/** Apply one queue event. The index stays inside the visible groups. */
export function reduceReview(state: ReviewState, event: ReviewEvent): ReviewState {
  if (event.type === "next") {
    return move(state, 1);
  }
  if (event.type === "prev") {
    return move(state, -1);
  }
  if (event.type === "drop") {
    return dropGroup(state);
  }
  if (event.type === "replace") {
    return replace(state, event.card);
  }
  return edit(state, event);
}

/** Pending rows. A row without an id is dropped. */
export function readReviewPage(value: unknown): readonly ReviewCard[] {
  const body = record(value);
  if (body === null || !Array.isArray(body.items)) {
    return [];
  }
  const found: ReviewCard[] = [];
  for (const item of body.items) {
    const card = readCard(item);
    if (card !== null) {
      found.push(card);
    }
  }
  return found;
}

/** Pending count for one batch, or for every batch when the id is empty. */
export function batchPending(value: unknown, batchId: string): number {
  const body = record(value);
  if (body === null || !Array.isArray(body.batches)) {
    return 0;
  }
  let total = 0;
  for (const item of body.batches) {
    total += batchCount(item, batchId);
  }
  return total;
}

/** The label for a code, or the code when the catalog has no row. */
export function codeLabel(choices: readonly CodedChoice[], code: string, locale: "pt-PT" | "en"): string {
  const found = choices.find((choice) => choice.code === code);
  if (found === undefined) {
    return code;
  }
  return labelText(found.label, locale);
}

/** Swap in the proposal a 409 returned. The parsed line stays. */
export function applyProposal(card: ReviewCard, proposal: unknown): ReviewCard | null {
  const body = record(proposal);
  if (body === null || text(body.hash).length !== HASH) {
    return null;
  }
  const duplicate = text(body.possible_duplicate_of);
  return {
    ...card,
    hash: text(body.hash),
    band: bandOf(body.band).length === 0 ? card.band : bandOf(body.band),
    defaultScope: body.default_scope === true,
    duplicateOf: duplicate.length === 0 ? null : duplicate,
    parts: readParts(body.allocations),
  };
}

/** The proposal object on a problem body, when the engine sent one. */
export function proposalOf(value: unknown): unknown {
  const body = record(value);
  if (body === null) {
    return null;
  }
  return body.proposal ?? null;
}

function samePart(left: ReviewPart, right: ReviewPart | undefined): boolean {
  if (right === undefined) {
    return false;
  }
  return left.scopeCode === right.scopeCode && left.categoryCode === right.categoryCode && left.amountMinor === right.amountMinor;
}

function sum(parts: readonly ReviewPart[]): number {
  let total = 0;
  for (const part of parts) {
    total += part.amountMinor;
  }
  return total;
}

function move(state: ReviewState, step: number): ReviewState {
  return { ...state, index: clamp(state.index + step, heads(state.cards).length) };
}

function dropGroup(state: ReviewState): ReviewState {
  const card = heads(state.cards)[state.index];
  if (card === undefined) {
    return state;
  }
  const ids = new Set(groupIds(state.cards, card.id));
  const cards = state.cards.filter((item) => !ids.has(item.id));
  return { cards, index: clamp(state.index, heads(cards).length) };
}

function replace(state: ReviewState, card: ReviewCard): ReviewState {
  return { ...state, cards: state.cards.map((item) => item.id === card.id ? card : item) };
}

function focused(state: ReviewState, id: string | undefined): ReviewCard | undefined {
  if (id === undefined) {
    return heads(state.cards)[state.index];
  }
  return state.cards.find((item) => item.id === id);
}

function edit(state: ReviewState, event: Extract<ReviewEvent, { type: "scope" | "category" }>): ReviewState {
  const card = focused(state, event.id);
  if (card === undefined) {
    return state;
  }
  const parts = card.parts.map((part, index) => index === event.index ? edited(part, event) : part);
  return replace(state, { ...card, parts });
}

function edited(part: ReviewPart, event: Extract<ReviewEvent, { type: "scope" | "category" }>): ReviewPart {
  if (event.type === "scope") {
    return { ...part, scopeCode: event.scopeCode };
  }
  return { ...part, categoryCode: event.categoryCode };
}

function clamp(index: number, total: number): number {
  if (total <= 0 || index < 0) {
    return 0;
  }
  if (index >= total) {
    return total - 1;
  }
  return index;
}

function readCard(value: unknown): ReviewCard | null {
  const body = record(value);
  if (body === null || text(body.id).length === 0 || decided(body.status)) {
    return null;
  }
  const parsed = record(body.parsed) ?? {};
  const proposal = record(body.proposal) ?? {};
  const group = text(body.group_id);
  const duplicate = text(proposal.possible_duplicate_of);
  return {
    id: text(body.id),
    groupId: group.length === 0 ? null : group,
    description: text(parsed.description),
    valueDate: text(parsed.value_date),
    amountMinor: num(parsed.amount_minor),
    currency: text(parsed.currency),
    hash: text(body.proposal_hash),
    band: bandOf(body.confidence_band),
    defaultScope: proposal.default_scope === true,
    duplicateOf: duplicate.length === 0 ? null : duplicate,
    parts: readParts(proposal.allocations),
  };
}

/** A group arrives whole, so it can bring a member that is already decided. */
function decided(status: unknown): boolean {
  return typeof status === "string" && status !== "pending";
}

function readParts(value: unknown): readonly ReviewPart[] {
  if (!Array.isArray(value)) {
    return [];
  }
  const found: ReviewPart[] = [];
  for (const item of value) {
    const part = readPart(item);
    if (part !== null) {
      found.push(part);
    }
  }
  return found;
}

function readPart(value: unknown): ReviewPart | null {
  const body = record(value);
  if (body === null) {
    return null;
  }
  const note = text(body.note);
  const beneficiary = text(body.beneficiary_id);
  const subcategory = text(body.subcategory_code);
  return {
    scopeCode: text(body.scope_code),
    categoryCode: text(body.category_code),
    subcategoryCode: subcategory.length === 0 ? null : subcategory,
    beneficiaryId: beneficiary.length === 0 ? null : beneficiary,
    tags: strings(body.tags),
    amountMinor: num(body.amount_minor),
    note: note.length === 0 ? null : note,
    source: partSource(text(body.source)),
  };
}

function strings(value: unknown): readonly string[] {
  if (!Array.isArray(value)) {
    return [];
  }
  const found: string[] = [];
  for (const item of value) {
    if (typeof item === "string") {
      found.push(item);
    }
  }
  return found;
}

function bandOf(value: unknown): ConfidenceBand {
  if (value === "high" || value === "medium" || value === "low") {
    return value;
  }
  return "";
}

function batchCount(value: unknown, batchId: string): number {
  const body = record(value);
  if (body === null) {
    return 0;
  }
  if (batchId.length > 0 && text(body.batch_id) !== batchId) {
    return 0;
  }
  return num(body.count);
}
