import type { Client } from "openapi-fetch";

import type { AttestationSummary } from "../domain/attestation.ts";
import { problemCode } from "./errors.ts";
import {
  applyProposal,
  batchPending,
  proposalOf,
  readReviewPage,
  type ReviewCard,
  type ReviewPart,
} from "../domain/review.ts";
import { readCatalog } from "../domain/txnRead.ts";
import type { paths } from "../generated/schema.ts";
import type { CodedChoice } from "../domain/txnRead.ts";

/** What the confirmation inbox asks the engine to do. */
export interface ReviewActions {
  readonly load: (batchId: string) => Promise<ReviewBundle | { readonly code: string }>;
  readonly confirm: (card: ReviewCard) => Promise<ConfirmResult>;
  readonly skip: (ids: readonly string[], reason: "duplicate" | "not_ours") => Promise<{ readonly ok: true } | { readonly code: string }>;
  readonly save: (card: ReviewCard) => Promise<ReviewCard | { readonly code: string }>;
  readonly bulk: (cards: readonly ReviewCard[], summary: AttestationSummary) => Promise<ConfirmResult>;
}

/** The pending queue and the labels the card can show. */
export interface ReviewBundle {
  readonly cards: readonly ReviewCard[];
  readonly pending: number;
  readonly scopes: readonly CodedChoice[];
  readonly categories: readonly CodedChoice[];
}

/** A registration, or the refusal. `proposal` is set when the hash moved. */
export type ConfirmResult =
  | { readonly ok: true }
  | { readonly ok: false; readonly code: string; readonly proposal: unknown };

/** Engine calls for the inbox. Confirm is the only one that registers a line. */
export function reviewActions(api: Client<paths>): ReviewActions {
  return {
    load: (batchId) => loadReview(api, batchId),
    confirm: (card) => confirmCard(api, card),
    skip: (ids, reason) => skipCards(api, ids, reason),
    save: (card) => saveCard(api, card),
    bulk: (cards, summary) => confirmMany(api, cards, summary),
  };
}

/** Read catalogs, one page of pending rows, and the pending count. */
export async function loadReview(api: Client<paths>, batchId: string): Promise<ReviewBundle | { readonly code: string }> {
  const scopes = await api.GET("/api/v1/scopes", { params: { query: { limit: 200 } } });
  const categories = await api.GET("/api/v1/categories", { params: { query: { limit: 200 } } });
  const page = await api.GET("/api/v1/staging/rows", { params: { query: rowQuery(batchId) } });
  const summary = await api.GET("/api/v1/staging/summary");
  const refused = firstProblem([scopes, categories, page, summary]);
  if (refused !== null) {
    return { code: refused };
  }
  const catalog = readCatalog({ items: [] }, scopes.data, categories.data, { items: [] });
  return {
    cards: readReviewPage(page.data),
    pending: batchPending(summary.data, batchId),
    scopes: catalog.scopes,
    categories: catalog.categories,
  };
}

/** Register one row. The engine also registers the rest of its group. */
export async function confirmCard(api: Client<paths>, card: ReviewCard): Promise<ConfirmResult> {
  const sent = await api.POST("/api/v1/staging/rows/{row_id}:confirm", {
    params: { path: { row_id: card.id } },
    body: { proposal_hash: card.hash, allocations: drafts(card.parts) },
  });
  if (!sent.response.ok) {
    return { ok: false, code: problemCode(sent.data), proposal: proposalOf(sent.data) };
  }
  return { ok: true };
}

/** Set a whole confirmation group aside. Nothing is registered. */
export async function skipCards(
  api: Client<paths>,
  ids: readonly string[],
  reason: "duplicate" | "not_ours",
): Promise<{ readonly ok: true } | { readonly code: string }> {
  const sent = await api.POST("/api/v1/staging/rows:skip", {
    body: { row_ids: [...ids], reason },
  });
  if (!sent.response.ok) {
    return { code: problemCode(sent.data) };
  }
  return { ok: true };
}

/** Register every selected row. The attestation is the summary the dialog showed. */
export async function confirmMany(
  api: Client<paths>,
  cards: readonly ReviewCard[],
  summary: AttestationSummary,
): Promise<ConfirmResult> {
  const sent = await api.POST("/api/v1/staging:confirm", {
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
  });
  if (!sent.response.ok) {
    return { ok: false, code: problemCode(sent.data), proposal: proposalOf(sent.data) };
  }
  return { ok: true };
}

/** Store an edited proposal. The row stays in the inbox. */
export async function saveCard(api: Client<paths>, card: ReviewCard): Promise<ReviewCard | { readonly code: string }> {
  const sent = await api.PATCH("/api/v1/staging/rows/{row_id}", {
    params: { path: { row_id: card.id } },
    body: { allocations: drafts(card.parts) },
  });
  if (!sent.response.ok) {
    return { code: problemCode(sent.data) };
  }
  const saved = readReviewPage({ items: [sent.data] })[0];
  if (saved === undefined) {
    return { code: "invalid_body" };
  }
  return saved;
}

/** Replace the card when a confirm refusal carries the new proposal. */
export function changedCard(card: ReviewCard, result: ConfirmResult): ReviewCard | null {
  if (result.ok || result.proposal === null) {
    return null;
  }
  return applyProposal(card, result.proposal);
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

function firstProblem(sent: readonly { readonly response: Response; readonly data?: unknown }[]): string | null {
  for (const item of sent) {
    if (!item.response.ok) {
      return problemCode(item.data);
    }
  }
  return null;
}
