import type { Client } from "openapi-fetch";

import type { AttestationSummary } from "../domain/attestation.ts";
import { changedRowId, membersField } from "./nextContract.ts";
import { dataOf, failureOf, firstFailure, isFailure, outcome, parsed, type Failure } from "./outcome.ts";
import {
  applyProposal,
  batchPending,
  proposalOf,
  readReviewPage,
  sameDraft,
  type ReviewCard,
  type ReviewPart,
} from "../domain/review.ts";
import { readCatalog } from "../domain/txnRead.ts";
import type { paths } from "../generated/schema.ts";
import type { CodedChoice } from "../domain/txnRead.ts";

/** What the confirmation inbox asks the engine to do. */
export interface ReviewActions {
  readonly load: (batchId: string) => Promise<ReviewBundle | Failure>;
  /** `others` are the other pending rows of the card's group. */
  readonly confirm: (card: ReviewCard, others?: readonly ReviewCard[]) => Promise<ConfirmResult>;
  readonly skip: (ids: readonly string[], reason: "duplicate" | "not_ours") => Promise<ConfirmResult>;
  readonly save: (card: ReviewCard) => Promise<ReviewCard | Failure>;
  readonly bulk: (cards: readonly ReviewCard[], summary: AttestationSummary) => Promise<ConfirmResult>;
}

/** The pending queue and the labels the card can show. */
export interface ReviewBundle {
  readonly cards: readonly ReviewCard[];
  readonly pending: number;
  readonly scopes: readonly CodedChoice[];
  readonly categories: readonly CodedChoice[];
}

/** A registration, or the refusal. A moved hash leaves the proposal on the body. */
export type ConfirmResult = { readonly ok: true } | Failure;

/** Engine calls for the inbox. Confirm is the only one that registers a line. */
export function reviewActions(api: Client<paths>): ReviewActions {
  return {
    load: (batchId) => loadReview(api, batchId),
    confirm: (card, others) => confirmCard(api, card, others),
    skip: (ids, reason) => skipCards(api, ids, reason),
    save: (card) => saveCard(api, card),
    bulk: (cards, summary) => confirmMany(api, cards, summary),
  };
}

/** Read catalogs, one page of pending rows, and the pending count. */
export async function loadReview(api: Client<paths>, batchId: string): Promise<ReviewBundle | Failure> {
  const scopes = await outcome(api.GET("/api/v1/scopes", { params: { query: { limit: 200 } } }));
  const categories = await outcome(api.GET("/api/v1/categories", { params: { query: { limit: 200 } } }));
  const page = await outcome(api.GET("/api/v1/staging/rows", { params: { query: rowQuery(batchId) } }));
  const summary = await outcome(api.GET("/api/v1/staging/summary"));
  const failed = firstFailure(scopes, categories, page, summary);
  if (failed !== null) {
    return failed;
  }
  const catalog = readCatalog({ items: [] }, dataOf(scopes), dataOf(categories), { items: [] });
  return {
    cards: readReviewPage(dataOf(page)),
    pending: batchPending(dataOf(summary), batchId),
    scopes: catalog.scopes,
    categories: catalog.categories,
  };
}

/** Register one row. The engine also registers the rest of its group. */
export async function confirmCard(
  api: Client<paths>,
  card: ReviewCard,
  others: readonly ReviewCard[] = [],
): Promise<ConfirmResult> {
  return registered(await outcome(api.POST("/api/v1/staging/rows/{row_id}:confirm", {
    params: { path: { row_id: card.id } },
    body: { proposal_hash: card.hash, allocations: drafts(card.parts), ...membersField(others) },
  })));
}

/** Set a whole confirmation group aside. Nothing is registered. */
export async function skipCards(
  api: Client<paths>,
  ids: readonly string[],
  reason: "duplicate" | "not_ours",
): Promise<ConfirmResult> {
  return registered(await outcome(api.POST("/api/v1/staging/rows:skip", {
    body: { row_ids: [...ids], reason },
  })));
}

/** Register every selected row. The attestation is the summary the dialog showed. */
export async function confirmMany(
  api: Client<paths>,
  cards: readonly ReviewCard[],
  summary: AttestationSummary,
): Promise<ConfirmResult> {
  return registered(await outcome(api.POST("/api/v1/staging:confirm", {
    body: {
      items: cards.map((card) => ({ row_id: card.id, proposal_hash: card.hash })),
      attestation: {
        by_scope: summary.byScope.map((row) => ({
          scope_id: row.scopeId,
          count: row.count,
          total_minor: row.totalMinor,
        })),
        total_count: summary.totalCount,
        total_minor: summary.totalMinor,
      },
    },
  })));
}

/** Store an edited proposal. The row stays in the inbox. */
export async function saveCard(api: Client<paths>, card: ReviewCard): Promise<ReviewCard | Failure> {
  const sent = await outcome(api.PATCH("/api/v1/staging/rows/{row_id}", {
    params: { path: { row_id: card.id } },
    body: { allocations: drafts(card.parts) },
  }));
  return parsed(sent, (data) => readReviewPage({ items: [data] })[0] ?? null);
}

/**
 * Save each row that differs from its `stored` proposal, one at a time, and
 * return the rows as the engine now holds them. `kept` is told of each save.
 * The first refusal ends the run, so the caller confirms nothing.
 */
export async function storeEdits(
  save: ReviewActions["save"],
  rows: readonly ReviewCard[],
  stored: readonly ReviewCard[],
  kept: (card: ReviewCard) => void,
): Promise<readonly ReviewCard[] | Failure> {
  const held = new Map(stored.map((card) => [card.id, card]));
  const ready: ReviewCard[] = [];
  for (const row of rows) {
    const before = held.get(row.id);
    if (before !== undefined && sameDraft(row, before)) {
      ready.push(row);
      continue;
    }
    const saved = await save(row);
    if (isFailure(saved)) {
      return saved;
    }
    kept(saved);
    ready.push(saved);
  }
  return ready;
}

/**
 * The row a refused confirm moved, with its new proposal. The engine names it
 * in `row_id`; engine 0.1.0 does not, and there it is `clicked`. Null when the
 * refusal has no proposal or the row is not one of `rows`.
 */
export function movedCard(rows: readonly ReviewCard[], failure: Failure, clicked?: ReviewCard): ReviewCard | null {
  const id = changedRowId(failure.body);
  const card = id === null ? clicked : rows.find((row) => row.id === id);
  return card === undefined ? null : changedCard(card, failure);
}

/** Replace the card when a confirm refusal carries the new proposal. */
export function changedCard(card: ReviewCard, failure: Failure): ReviewCard | null {
  const proposal = proposalOf(failure.body);
  return proposal === null ? null : applyProposal(card, proposal);
}

function registered(sent: Parameters<typeof failureOf>[0]): ConfirmResult {
  return failureOf(sent) ?? { ok: true };
}

function drafts(parts: readonly ReviewPart[]): {
  scope_code: string;
  category_code: string;
  subcategory_code: string | null;
  beneficiary_id: string | null;
  tags: string[];
  amount_minor: number;
  note: string | null;
  source: ReviewPart["source"];
}[] {
  return parts.map((part) => ({
    scope_code: part.scopeCode,
    category_code: part.categoryCode,
    subcategory_code: part.subcategoryCode,
    beneficiary_id: part.beneficiaryId,
    tags: [...part.tags],
    amount_minor: part.amountMinor,
    note: part.note,
    source: part.source,
  }));
}

function rowQuery(batchId: string): { status: string; limit: number; batch_id?: string } {
  if (batchId.length === 0) {
    return { status: "pending", limit: 200 };
  }
  return { status: "pending", limit: 200, batch_id: batchId };
}
