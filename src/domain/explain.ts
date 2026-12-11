/** Why a registered line was proposed this way. Reading it does not write. */

import type { Finding } from "./workbench.ts";

interface Rank {
  readonly code: string;
  readonly percent: number;
}

interface InactiveRule {
  readonly id: string;
  readonly name: string;
  readonly archived: boolean;
}

/** The trace `GET /transactions/{id}/explain` returns. Merchant text stays out. */
export interface ExplainTrace {
  readonly step: string;
  readonly linker: string;
  readonly ruleId: string | null;
  readonly version: number | null;
  readonly tagRuleIds: readonly string[];
  readonly tags: readonly string[];
  readonly matched: number;
  readonly failed: readonly string[];
  readonly inactive: readonly InactiveRule[];
  readonly historyCount: number | null;
  readonly historyShare: number | null;
  readonly scopes: readonly Rank[];
  readonly labels: readonly Rank[];
  readonly stale: boolean;
  readonly actionType: string;
}

export function readExplain(value: unknown): ExplainTrace | null {
  const body = record(value);
  if (body === null || typeof body.step !== "string") {
    return null;
  }
  return traceOf(body, body.step);
}

function traceOf(body: Record<string, unknown>, step: string): ExplainTrace {
  const rule = ruleOf(record(body.rule));
  return {
    step,
    linker: text(body.linker),
    ...rule,
    inactive: inactiveOf(body.inactive_higher),
    historyCount: historyCount(body.history),
    historyShare: historyShare(body.history),
    scopes: ranks(body.model, "scopes"),
    labels: ranks(body.model, "labels"),
    stale: body.stale_rule_version === true,
    actionType: actionType(body.current),
  };
}

function ruleOf(rule: Record<string, unknown> | null): Pick<ExplainTrace, "ruleId" | "version" | "tagRuleIds" | "tags" | "matched" | "failed"> {
  if (rule === null) {
    return { ruleId: null, version: null, tagRuleIds: [], tags: [], matched: 0, failed: [] };
  }
  return {
    ruleId: textOrNull(rule.id),
    version: whole(rule.version),
    tagRuleIds: strings(rule.tag_rules),
    tags: strings(rule.tags),
    matched: matchedCount(rule.trace),
    failed: failedPointers(rule.trace),
  };
}

/** The lint page has no count. A finding is the threshold the engine already applied. */
export function ruleWasOverridden(ruleId: string | null, findings: readonly Finding[]): boolean {
  if (ruleId === null) {
    return false;
  }
  return findings.some((item) => item.ruleId === ruleId && item.code === "high_override");
}

function historyCount(value: unknown): number | null {
  const body = record(value);
  if (body === null) {
    return null;
  }
  return whole(body.count);
}

function historyShare(value: unknown): number | null {
  const body = record(value);
  if (body === null) {
    return null;
  }
  return percentOf(body.share);
}

function actionType(value: unknown): string {
  const body = record(value);
  if (body === null || typeof body.type !== "string") {
    return "";
  }
  return body.type;
}

function inactiveOf(value: unknown): readonly InactiveRule[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.flatMap(inactiveRow);
}

function inactiveRow(value: unknown): InactiveRule[] {
  const body = record(value);
  if (body === null || typeof body.id !== "string" || body.id === "" || typeof body.name !== "string") {
    return [];
  }
  return [{ id: body.id, name: body.name, archived: body.archived === true }];
}

function matchedCount(value: unknown): number {
  return leaves(value).filter((row) => row.matched === true).length;
}

function failedPointers(value: unknown): readonly string[] {
  return leaves(value).flatMap((row) => strings(row.failed));
}

function leaves(value: unknown): readonly Record<string, unknown>[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.flatMap(objectRow);
}

function ranks(value: unknown, key: string): readonly Rank[] {
  const body = record(value);
  if (body === null || !Array.isArray(body[key])) {
    return [];
  }
  return body[key].flatMap(rankRow).slice(0, 3);
}

function rankRow(value: unknown): Rank[] {
  if (!Array.isArray(value) || typeof value[0] !== "string") {
    return [];
  }
  const percent = percentOf(value[1]);
  return percent === null ? [] : [{ code: value[0], percent }];
}

/** A decimal share such as `0.950` becomes a whole percent. */
export function percentOf(value: unknown): number | null {
  if (typeof value !== "string" || !/^\d+(\.\d+)?$/.test(value)) {
    return null;
  }
  const [whole = "0", frac = ""] = value.split(".");
  const thousandths = Number(whole) * 1000 + Number((frac + "000").slice(0, 3));
  return Math.trunc(thousandths / 10);
}

function strings(value: unknown): readonly string[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.filter((item): item is string => typeof item === "string" && item.length > 0);
}

function textOrNull(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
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

function objectRow(value: unknown): Record<string, unknown>[] {
  const body = record(value);
  return body === null ? [] : [body];
}

function record(value: unknown): Record<string, unknown> | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return null;
  }
  return Object.fromEntries(Object.entries(value));
}
