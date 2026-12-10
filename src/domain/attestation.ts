import type { ReviewCard } from "./review.ts";
import type { CodedChoice } from "./txnRead.ts";

/** How many selected lines, and their part total, fall in one scope. */
interface ScopeTotal {
  readonly scopeId: string;
  readonly count: number;
  readonly totalMinor: number;
}

/** The summary the bulk dialog shows and the confirm request sends. */
export interface AttestationSummary {
  readonly byScope: readonly ScopeTotal[];
  readonly totalCount: number;
  readonly totalMinor: number;
}

interface Bucket {
  count: number;
  totalMinor: number;
}

/** Per-scope counts from the lines the dialog is about to register. */
export function summarize(cards: readonly ReviewCard[], scopes: readonly CodedChoice[]): AttestationSummary | null {
  const ids = new Map(scopes.map((scope) => [scope.code, scope.id]));
  const totals = new Map<string, Bucket>();
  let totalMinor = 0;
  for (const card of cards) {
    totalMinor += card.amountMinor;
    if (!addCard(card, ids, totals)) {
      return null;
    }
  }
  return {
    byScope: [...totals.entries()].map(([scopeId, bucket]) => ({
      scopeId,
      count: bucket.count,
      totalMinor: bucket.totalMinor,
    })),
    totalCount: cards.length,
    totalMinor,
  };
}

/** True when two dialogs describe the same confirmation. Order does not matter. */
export function sameSummary(left: AttestationSummary, right: AttestationSummary): boolean {
  if (left.totalCount !== right.totalCount || left.totalMinor !== right.totalMinor || left.byScope.length !== right.byScope.length) {
    return false;
  }
  const rightKeys = right.byScope.map(rowKey).sort();
  return left.byScope.map(rowKey).sort().every((key, index) => key === rightKeys[index]);
}

function addCard(card: ReviewCard, ids: ReadonlyMap<string, string>, totals: Map<string, Bucket>): boolean {
  const seen = new Set<string>();
  for (const part of card.parts) {
    const scopeId = ids.get(part.scopeCode);
    if (scopeId === undefined || scopeId.length === 0) {
      return false;
    }
    const bucket = totals.get(scopeId) ?? { count: 0, totalMinor: 0 };
    bucket.totalMinor += part.amountMinor;
    if (!seen.has(scopeId)) {
      bucket.count += 1;
      seen.add(scopeId);
    }
    totals.set(scopeId, bucket);
  }
  return true;
}

function rowKey(row: ScopeTotal): string {
  return `${row.scopeId}\u0000${String(row.count)}\u0000${String(row.totalMinor)}`;
}
