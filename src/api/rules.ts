import type { Client } from "openapi-fetch";

import {
  listQuery,
  readGroups,
  readRules,
  readUpdated,
  ruleQuery,
  type BulkOp,
  type RuleGroup,
  type RuleQuery,
  type RuleRow,
} from "../domain/rules.ts";
import { failureOf, isFailure, outcome, parsed, type Failure } from "./outcome.ts";
import type { paths } from "../generated/schema.ts";

export interface RuleList {
  readonly items: readonly RuleRow[];
  readonly version: number;
  readonly complete: boolean;
}

interface RuleBundle {
  readonly rules: RuleList;
  readonly groups: readonly RuleGroup[];
}

/** List, groups, reorder, and bulk. None of these register a ledger line. */
export interface RulesActions {
  readonly load: (path: string) => Promise<RuleBundle | Failure>;
  readonly reorder: (version: number, ids: readonly string[]) => Promise<Failure | null>;
  readonly bulk: (op: BulkOp, ids: readonly string[], groupId: string) => Promise<{ readonly updated: number } | Failure>;
  readonly setGroupEnabled: (id: string, enabled: boolean) => Promise<Failure | null>;
  readonly createGroup: (name: string) => Promise<Failure | null>;
  readonly duplicate: (id: string) => Promise<Failure | null>;
  readonly archive: (id: string) => Promise<Failure | null>;
}

/** Engine calls for the rules list. */
export function rulesActions(api: Client<paths>): RulesActions {
  return {
    load: (path) => loadBundle(api, path),
    reorder: (version, ids) => reorderRules(api, version, ids),
    bulk: (op, ids, groupId) => bulkRules(api, op, ids, groupId),
    setGroupEnabled: (id, enabled) => setGroupEnabled(api, id, enabled),
    createGroup: (name) => createGroup(api, name),
    duplicate: (id) => duplicateRule(api, id),
    archive: (id) => archiveRule(api, id),
  };
}

/** Every page of rules for the current filters, plus the groups. */
async function loadBundle(api: Client<paths>, path: string): Promise<RuleBundle | Failure> {
  const rules = await loadRules(api, ruleQuery(path));
  if (isFailure(rules)) {
    return rules;
  }
  const groups = await loadGroups(api);
  if (isFailure(groups)) {
    return groups;
  }
  return { rules, groups: groups.items };
}

/** Follow the cursor. A repeated cursor stops the walk. */
export async function loadRules(api: Client<paths>, query: RuleQuery): Promise<RuleList | Failure> {
  const found: RuleRow[] = [];
  let cursor = "";
  let version = 0;
  for (let guard = 0; guard < 100; guard += 1) {
    const page = await onePage(api, query, cursor);
    if (isFailure(page)) {
      return page;
    }
    found.push(...page.items);
    version = page.version ?? version;
    if (page.next === null || page.next === cursor) {
      return { items: found, version, complete: true };
    }
    cursor = page.next;
  }
  return { items: found, version, complete: false };
}

/** One page of groups. */
export async function loadGroups(api: Client<paths>): Promise<{ readonly items: readonly RuleGroup[] } | Failure> {
  const sent = await outcome(api.GET("/api/v1/rule-groups", { params: { query: { limit: 200 } } }));
  return parsed(sent, (data) => {
    const items = readGroups(data);
    return items === null ? null : { items };
  });
}

/** Rewrite priorities. A stale ruleset version writes nothing. */
export async function reorderRules(
  api: Client<paths>,
  version: number,
  ids: readonly string[],
): Promise<Failure | null> {
  return failureOf(await outcome(api.POST("/api/v1/rules:reorder", { body: { ruleset_version: version, ordered_ids: [...ids] } })));
}

/** Enable, disable, archive, or move the listed rules. */
export async function bulkRules(
  api: Client<paths>,
  op: BulkOp,
  ids: readonly string[],
  groupId: string,
): Promise<{ readonly updated: number } | Failure> {
  const sent = await outcome(api.POST("/api/v1/rules:bulk", {
    body: { ids: [...ids], op, group_id: groupId === "" ? null : groupId },
  }));
  return parsed(sent, (data) => {
    const updated = readUpdated(data);
    return updated === null ? null : { updated };
  });
}

/** Flip a group's switch. The rules keep their priority. */
export async function setGroupEnabled(api: Client<paths>, id: string, enabled: boolean): Promise<Failure | null> {
  return failureOf(await outcome(api.PATCH("/api/v1/rule-groups/{group_id}", {
    params: { path: { group_id: id } },
    body: { enabled },
  })));
}

/** Add a group at the default sort. */
export async function createGroup(api: Client<paths>, name: string): Promise<Failure | null> {
  return failureOf(await outcome(api.POST("/api/v1/rule-groups", { body: { name, sort: 0, enabled: true } })));
}

/** Copy a rule. The copy does not register a line. */
export async function duplicateRule(api: Client<paths>, id: string): Promise<Failure | null> {
  return failureOf(await outcome(api.POST("/api/v1/rules/{rule_id}:duplicate", { params: { path: { rule_id: id } } })));
}

/** Archive a rule. There is no hard delete. */
export async function archiveRule(api: Client<paths>, id: string): Promise<Failure | null> {
  return failureOf(await outcome(api.POST("/api/v1/rules/{rule_id}:archive", { params: { path: { rule_id: id } } })));
}

async function onePage(
  api: Client<paths>,
  query: RuleQuery,
  cursor: string,
): Promise<{ readonly items: readonly RuleRow[]; readonly next: string | null; readonly version: number | null } | Failure> {
  const sent = await outcome(api.GET("/api/v1/rules", { params: { query: listQuery(query, cursor) as never } }));
  return parsed(sent, (data) => {
    const page = readRules(data);
    return page === null ? null : { items: page.items, next: page.next, version: page.items[0]?.rulesetVersion ?? null };
  });
}
