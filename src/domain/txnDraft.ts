import { remainder, sameScopes, scopeSummary, signedLike, unappliedPercents, type SplitRow, type SplitState } from "./split.ts";
import { partSource, type CodedChoice, type PartSource, type TagChoice } from "./txnRead.ts";

/** One part the engine can store. */
interface AllocationBody {
  readonly scope_code: string;
  readonly category_code: string;
  readonly subcategory_code: null;
  readonly beneficiary_id: null;
  readonly tags: readonly string[];
  readonly amount_minor: number;
  readonly note: string | null;
  readonly source: PartSource;
}

/** The attestation sent when scope totals move. */
interface AttestationBody {
  readonly by_scope: readonly { readonly scope_id: string; readonly count: number; readonly total_minor: number }[];
  readonly total_count: number;
  readonly total_minor: number;
}

/** A replacement, or why it cannot be sent. */
export type AllocationSave =
  | { readonly ok: true; readonly allocations: readonly AllocationBody[]; readonly attestation: AttestationBody | null }
  | { readonly ok: false; readonly reason: "remainder" | "subcategory" | "catalog" | "sign" | "percent" };

/** Build a replacement. A subcategory id cannot be turned back into a code. */
export function allocationSave(
  state: SplitState,
  original: readonly SplitRow[],
  scopes: readonly CodedChoice[],
  categories: readonly CodedChoice[],
  tags: readonly TagChoice[],
): AllocationSave {
  if (state.rows.some((row) => row.subcategoryId !== null)) {
    return { ok: false, reason: "subcategory" };
  }
  if (state.rows.some((row) => !row.tagsKnown)) {
    return { ok: false, reason: "catalog" };
  }
  if (unappliedPercents(state)) {
    return { ok: false, reason: "percent" };
  }
  if (remainder(state.total, state.rows.map((row) => row.amountMinor)) !== 0) {
    return { ok: false, reason: "remainder" };
  }
  if (state.rows.some((row) => !signedLike(state.total, row.amountMinor))) {
    return { ok: false, reason: "sign" };
  }
  const allocations = bodies(state.rows, scopes, categories, tags);
  if (allocations === null) {
    return { ok: false, reason: "catalog" };
  }
  const attestation = sameScopes(original, state.rows) ? null : attest(state);
  return { ok: true, allocations, attestation };
}

function bodies(
  rows: readonly SplitRow[],
  scopes: readonly CodedChoice[],
  categories: readonly CodedChoice[],
  tags: readonly TagChoice[],
): readonly AllocationBody[] | null {
  const built: AllocationBody[] = [];
  for (const row of rows) {
    const scope = codeOf(scopes, row.scopeId);
    const category = codeOf(categories, row.categoryId);
    const names = knownTags(row.tagNames, tags);
    if (scope === null || category === null || names === null || row.note.length > 200) {
      return null;
    }
    built.push({
      scope_code: scope,
      category_code: category,
      subcategory_code: null,
      beneficiary_id: null,
      tags: names,
      amount_minor: row.amountMinor,
      note: row.note.length === 0 ? null : row.note,
      source: partSource(row.source),
    });
  }
  return built;
}

function attest(state: SplitState): AttestationBody {
  const summary = scopeSummary(state.rows, state.total);
  return {
    by_scope: summary.byScope.map((row) => ({
      scope_id: row.scopeId,
      count: row.count,
      total_minor: row.totalMinor,
    })),
    total_count: summary.totalCount,
    total_minor: summary.totalMinor,
  };
}

function codeOf(choices: readonly CodedChoice[], id: string): string | null {
  const found = choices.find((choice) => choice.id === id);
  if (found === undefined || found.code.length === 0) {
    return null;
  }
  return found.code;
}

function knownTags(names: readonly string[], tags: readonly TagChoice[]): readonly string[] | null {
  const known = new Set(tags.map((tag) => tag.name));
  for (const name of names) {
    if (!known.has(name)) {
      return null;
    }
  }
  return names;
}
