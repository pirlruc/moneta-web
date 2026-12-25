/**
 * W11: what engine releases after 0.1.0 send and accept, and the vendored
 * contract does not declare. Replace this file with the generated types when
 * the release candidate is pinned. Engine 0.1.0 sends none of these and refuses
 * an extra request field, so each one is left out or read as absent.
 */

/** One other row of a confirmation group, with the hash the person was shown. */
interface GroupMember {
  readonly row_id: string;
  readonly proposal_hash: string;
}

/** `members` of `:confirm`. A row decided alone sends no field. */
export function membersField(others: readonly { readonly id: string; readonly hash: string }[]): { members?: GroupMember[] } {
  return others.length === 0 ? {} : { members: others.map((row) => ({ row_id: row.id, proposal_hash: row.hash })) };
}

/** `row_id` of `proposal_changed`, the row that moved, or null. */
export function changedRowId(problem: unknown): string | null {
  const id = field(problem, "row_id");
  return typeof id === "string" && id !== "" ? id : null;
}

/** What a revert changed outside the file it removed. */
export interface Reverted {
  readonly unlinked: number;
  readonly reopened: number;
}

/** `unlinked_count` and `reopened_count` of a revert. */
export function revertCounts(body: unknown): Reverted {
  return { unlinked: count(field(body, "unlinked_count")), reopened: count(field(body, "reopened_count")) };
}

function count(value: unknown): number {
  return typeof value === "number" && Number.isInteger(value) && value > 0 ? value : 0;
}

function field(value: unknown, key: string): unknown {
  return typeof value === "object" && value !== null ? Object.fromEntries(Object.entries(value))[key] : undefined;
}
