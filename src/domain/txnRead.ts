import type { SplitState } from "./split.ts";

/** A registered line on the list. The description stays on the detail. */
interface TxnRow {
  readonly id: string;
  readonly accountId: string;
  readonly valueDate: string;
  readonly merchantKey: string;
  readonly txnType: string;
  readonly amountMinor: number;
  readonly currency: string;
  readonly confirmedAt: string;
}

/** One part as the engine returns it. Tags are ids. */
interface TxnPart {
  readonly id: string;
  readonly amountMinor: number;
  readonly scopeId: string;
  readonly categoryId: string;
  readonly subcategoryId: string | null;
  readonly note: string;
  readonly source: string;
  readonly tagIds: readonly string[];
}

/** A link touching the line. */
interface TxnLinkView {
  readonly id: string;
  readonly linkType: string;
}

/** One audit row. The diff stays on the server. */
interface TxnAudit {
  readonly id: string;
  readonly at: string;
  readonly action: string;
}

/** A registered line opened in the drawer. */
export interface TxnDetail extends TxnRow {
  readonly bookingDate: string;
  readonly description: string;
  readonly confirmedBy: string;
  readonly allocations: readonly TxnPart[];
  readonly links: readonly TxnLinkView[];
  readonly audit: readonly TxnAudit[];
}

/** A bilingual taxonomy label. */
export interface Bilingual {
  readonly pt: string;
  readonly en: string;
}

/** A scope or a category the editor can name. */
export interface CodedChoice {
  readonly id: string;
  readonly code: string;
  readonly label: Bilingual;
}

/** A tag named for the allocation body. */
export interface TagChoice {
  readonly id: string;
  readonly name: string;
}

/** An account name for the list. */
interface AccountName {
  readonly id: string;
  readonly name: string;
}

/** Lookups the list and the editor share. */
export interface TxnCatalog {
  readonly accounts: readonly AccountName[];
  readonly scopes: readonly CodedChoice[];
  readonly categories: readonly CodedChoice[];
  readonly tags: readonly TagChoice[];
}

/** One page of registered lines. */
export interface TxnPage {
  readonly items: readonly TxnRow[];
  readonly nextCursor: string | null;
}

const SOURCES = ["rule", "history", "model", "manual", "legacy", "inherited", "template"] as const;

export type PartSource = (typeof SOURCES)[number];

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

function rows(value: unknown): readonly Record<string, unknown>[] {
  const body = record(value);
  if (body === null || !Array.isArray(body.items)) {
    return [];
  }
  const found: Record<string, unknown>[] = [];
  for (const item of body.items) {
    const row = record(item);
    if (row !== null && typeof row.id === "string" && row.id.length > 0) {
      found.push(row);
    }
  }
  return found;
}

function bilingual(value: unknown): Bilingual {
  const body = record(value);
  return { pt: text(body?.["pt-PT"]), en: text(body?.en) };
}

/** The label for the active locale. English falls back to Portuguese. */
export function labelText(label: Bilingual, locale: "pt-PT" | "en"): string {
  if (locale === "en" && label.en.length > 0) {
    return label.en;
  }
  return label.pt;
}

/** A list page. Rows without an id are dropped. */
export function readTxnPage(value: unknown): TxnPage {
  const body = record(value);
  return {
    items: rows(value).map((row) => ({
      id: text(row.id),
      accountId: text(row.account_id),
      valueDate: text(row.value_date),
      merchantKey: text(row.merchant_key),
      txnType: text(row.txn_type),
      amountMinor: num(row.amount_minor),
      currency: text(row.currency),
      confirmedAt: text(row.confirmed_at),
    })),
    nextCursor: body === null ? null : text(body.next_cursor) || null,
  };
}

/** A detail document, or null when the id is missing. */
export function readTxnDetail(value: unknown): TxnDetail | null {
  const body = record(value);
  if (body === null || typeof body.id !== "string" || body.id.length === 0) {
    return null;
  }
  return {
    id: body.id,
    accountId: text(body.account_id),
    valueDate: text(body.value_date),
    merchantKey: text(body.merchant_key),
    txnType: text(body.txn_type),
    amountMinor: num(body.amount_minor),
    currency: text(body.currency),
    confirmedAt: text(body.confirmed_at),
    bookingDate: text(body.booking_date),
    description: text(body.description),
    confirmedBy: text(body.confirmed_by),
    allocations: parts(body.allocations),
    links: links(body.links),
    audit: audits(body.audit),
  };
}

/** Accounts, scopes, categories, and tags. */
export function readCatalog(
  accounts: unknown,
  scopes: unknown,
  categories: unknown,
  tags: unknown,
): TxnCatalog {
  return {
    accounts: rows(accounts).map((row) => ({ id: text(row.id), name: text(row.name) })),
    scopes: coded(scopes),
    categories: coded(categories),
    tags: rows(tags).map((row) => ({ id: text(row.id), name: text(row.name) })),
  };
}

/** Editor state from a detail. Keys are the part ids. */
export function splitFrom(detail: TxnDetail, tagNames: ReadonlyMap<string, string>): SplitState {
  return {
    total: detail.amountMinor,
    nextKey: detail.allocations.length,
    mode: "amount",
    rows: detail.allocations.map((part) => ({
      key: part.id,
      amountMinor: part.amountMinor,
      scopeId: part.scopeId,
      categoryId: part.categoryId,
      subcategoryId: part.subcategoryId,
      tagNames: namesFor(part.tagIds, tagNames).names,
      tagsKnown: namesFor(part.tagIds, tagNames).known,
      note: part.note,
      source: part.source,
      percent: 0,
    })),
  };
}

/** Keep a known source. Anything else is recorded as a manual edit. */
export function partSource(value: string): PartSource {
  for (const source of SOURCES) {
    if (source === value) {
      return source;
    }
  }
  return "manual";
}

function coded(value: unknown): readonly CodedChoice[] {
  return rows(value).map((row) => ({
    id: text(row.id),
    code: text(row.code),
    label: bilingual(row.label),
  }));
}

function parts(value: unknown): readonly TxnPart[] {
  if (!Array.isArray(value)) {
    return [];
  }
  const found: TxnPart[] = [];
  for (const item of value) {
    const row = record(item);
    if (row !== null && typeof row.id === "string") {
      found.push(part(row));
    }
  }
  return found;
}

function part(row: Record<string, unknown>): TxnPart {
  const sub = text(row.subcategory_id);
  return {
    id: text(row.id),
    amountMinor: num(row.amount_minor),
    scopeId: text(row.scope_id),
    categoryId: text(row.category_id),
    subcategoryId: sub.length === 0 ? null : sub,
    note: text(row.note),
    source: text(row.source),
    tagIds: strings(row.tags),
  };
}

function links(value: unknown): readonly TxnLinkView[] {
  if (!Array.isArray(value)) {
    return [];
  }
  const found: TxnLinkView[] = [];
  for (const item of value) {
    const row = record(item);
    if (row !== null && typeof row.id === "string") {
      found.push({ id: text(row.id), linkType: text(row.link_type) });
    }
  }
  return found;
}

function audits(value: unknown): readonly TxnAudit[] {
  if (!Array.isArray(value)) {
    return [];
  }
  const found: TxnAudit[] = [];
  for (const item of value) {
    const row = record(item);
    if (row !== null) {
      found.push({ id: text(row.id), at: text(row.at), action: text(row.action) });
    }
  }
  return found;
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

function namesFor(
  ids: readonly string[],
  tagNames: ReadonlyMap<string, string>,
): { readonly names: readonly string[]; readonly known: boolean } {
  const names: string[] = [];
  let known = true;
  for (const id of ids) {
    const name = tagNames.get(id);
    if (name === undefined) {
      known = false;
    } else {
      names.push(name);
    }
  }
  return { names, known };
}
