import type { Bilingual } from "./txnRead.ts";

/** How a joint or member report is grouped. */
export const REPORT_GROUPS = ["month", "semester", "year"] as const;

type ReportGroup = (typeof REPORT_GROUPS)[number];

/** The dates and grouping a report reads. The UI always asks for corrected mode. */
export interface ReportWindow {
  readonly from: string;
  readonly to: string;
  readonly group: ReportGroup;
}

/** One joint period: category totals only. */
export interface JointPeriod {
  readonly period: string;
  readonly totalMinor: number;
  readonly categories: readonly JointCategory[];
}

/** One joint category total. */
interface JointCategory {
  readonly code: string;
  readonly label: Bilingual;
  readonly amountMinor: number;
}

/** The joint document. Pending rows stay out of the totals. */
export interface JointReport {
  readonly mode: string;
  readonly group: ReportGroup;
  readonly pendingCount: number;
  readonly pendingMinor: number;
  readonly periods: readonly JointPeriod[];
}

/** One adult's period. Own categories and rates are not in this document. */
export interface MemberPeriod {
  readonly period: string;
  readonly receivedMinor: number;
  readonly ownMinor: number;
  readonly shareMinor: number;
  readonly expensesMinor: number;
  readonly differenceMinor: number;
}

/** One adult's report. */
export interface MemberReport {
  readonly mode: string;
  readonly group: ReportGroup;
  readonly pendingCount: number;
  readonly pendingMinor: number;
  readonly periods: readonly MemberPeriod[];
}

/** An adult the Pessoal list can open. */
export interface Adult {
  readonly id: string;
  readonly displayName: string;
}

const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** True on Conjunta, including the date query. */
export function isJointPath(path: string): boolean {
  return bare(path) === "/joint";
}

/** True on the Pessoal list or one adult. */
export function isMemberPath(path: string): boolean {
  const value = bare(path);
  return value === "/members" || value.startsWith("/members/");
}

/** The adult id in `/members/:id`, or an empty string on the list. */
export function memberIdFrom(path: string): string {
  const value = bare(path);
  if (!value.startsWith("/members/")) {
    return "";
  }
  return decodeURIComponent(value.slice("/members/".length));
}

/** The query window, or the calendar year of `now` when the query is unusable. */
export function reportWindow(path: string, now: Date): ReportWindow {
  const params = query(path);
  const group = groupOrMonth(params.get("group"));
  const from = params.get("from") ?? "";
  const to = params.get("to") ?? "";
  if (!DAY.test(from) || !DAY.test(to) || from > to) {
    return yearWindow(now.getFullYear(), group);
  }
  return { from, to, group };
}

/** The previous or next calendar year, keeping the grouping. */
export function shiftYear(window: ReportWindow, delta: number): ReportWindow {
  const year = Number(window.from.slice(0, 4)) + delta;
  if (!Number.isInteger(year) || year < 1 || year > 9999) {
    return window;
  }
  return yearWindow(year, window.group);
}

/** Conjunta href for a window. */
export function jointHref(window: ReportWindow): string {
  return `/joint?${windowQuery(window)}`;
}

/** One adult's href for a window. */
export function memberHref(id: string, window: ReportWindow): string {
  return `/members/${encodeURIComponent(id)}?${windowQuery(window)}`;
}

/** Read a joint body. A missing grouping is refused. */
export function readJoint(value: unknown): JointReport | null {
  const body = record(value);
  const group = body === null ? null : strictGroup(text(body.group));
  if (body === null || group === null || text(body.mode).length === 0) {
    return null;
  }
  const pending = record(body.pending) ?? {};
  return {
    mode: text(body.mode),
    group,
    pendingCount: num(pending.count),
    pendingMinor: num(pending.total_minor),
    periods: jointPeriods(body.periods),
  };
}

/** Read one adult's body. A missing grouping is refused. */
export function readMember(value: unknown): MemberReport | null {
  const body = record(value);
  const group = body === null ? null : strictGroup(text(body.group));
  if (body === null || group === null || text(body.mode).length === 0) {
    return null;
  }
  const pending = record(body.pending) ?? {};
  return {
    mode: text(body.mode),
    group,
    pendingCount: num(pending.count),
    pendingMinor: num(pending.total_minor),
    periods: memberPeriods(body.periods),
  };
}

/** Active adults from a member page. A body without `items` is refused. */
export function readAdults(value: unknown): readonly Adult[] | null {
  const body = record(value);
  if (body === null || !Array.isArray(body.items)) {
    return null;
  }
  const found: Adult[] = [];
  for (const item of body.items) {
    const row = record(item);
    if (row !== null && row.kind === "adult" && row.active === true && text(row.id).length > 0) {
      found.push({ id: text(row.id), displayName: text(row.display_name) });
    }
  }
  return found;
}

function yearWindow(year: number, group: ReportGroup): ReportWindow {
  const text = String(year).padStart(4, "0");
  return { from: `${text}-01-01`, to: `${text}-12-31`, group };
}

function windowQuery(window: ReportWindow): string {
  const params = new URLSearchParams();
  params.set("from", window.from);
  params.set("to", window.to);
  params.set("group", window.group);
  return params.toString();
}

function groupOrMonth(value: string | null): ReportGroup {
  return strictGroup(value) ?? "month";
}

function strictGroup(value: string | null): ReportGroup | null {
  if (value === "month" || value === "semester" || value === "year") {
    return value;
  }
  return null;
}

function jointPeriods(value: unknown): readonly JointPeriod[] {
  if (!Array.isArray(value)) {
    return [];
  }
  const found: JointPeriod[] = [];
  for (const item of value) {
    const row = record(item);
    if (row !== null && text(row.period).length > 0) {
      found.push({
        period: text(row.period),
        totalMinor: num(row.total_minor),
        categories: jointCategories(row.categories),
      });
    }
  }
  return found;
}

function jointCategories(value: unknown): readonly JointCategory[] {
  if (!Array.isArray(value)) {
    return [];
  }
  const found: JointCategory[] = [];
  for (const item of value) {
    const row = record(item);
    if (row !== null && text(row.code).length > 0) {
      found.push({ code: text(row.code), label: labelOf(row.label), amountMinor: num(row.amount_minor) });
    }
  }
  return found;
}

function memberPeriods(value: unknown): readonly MemberPeriod[] {
  if (!Array.isArray(value)) {
    return [];
  }
  const found: MemberPeriod[] = [];
  for (const item of value) {
    const row = record(item);
    if (row !== null && text(row.period).length > 0) {
      found.push({
        period: text(row.period),
        receivedMinor: num(row.received_minor),
        ownMinor: num(row.own_minor),
        shareMinor: num(row.share_minor),
        expensesMinor: num(row.expenses_minor),
        differenceMinor: num(row.difference_minor),
      });
    }
  }
  return found;
}

function labelOf(value: unknown): Bilingual {
  const body = record(value);
  return { pt: text(body?.["pt-PT"]), en: text(body?.en) };
}

function bare(path: string): string {
  return path.split("?")[0] ?? path;
}

function query(path: string): URLSearchParams {
  const mark = path.indexOf("?");
  return new URLSearchParams(mark < 0 ? "" : path.slice(mark));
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

function num(value: unknown): number {
  if (typeof value !== "number" || !Number.isInteger(value)) {
    return 0;
  }
  return value;
}
