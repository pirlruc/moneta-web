import type { Bilingual } from "./txnRead.ts";

/** One category in the selected month, beside its trailing average. */
export interface DashCategory {
  readonly code: string;
  readonly label: Bilingual;
  readonly amountMinor: number;
  readonly averageMinor: number;
}

/** One month of the twelve-month stack. */
export interface DashMonth {
  readonly period: string;
  readonly incomeMinor: number;
  readonly categories: readonly { readonly code: string; readonly amountMinor: number }[];
}

/** One recent upload. */
interface DashImport {
  readonly id: string;
  readonly status: string;
  readonly createdAt: string;
}

/** One merchant in the month. */
interface DashMerchant {
  readonly merchantKey: string;
  readonly amountMinor: number;
}

/** The dashboard document. Pending rows stay out of the totals. */
export interface Dashboard {
  readonly month: string;
  readonly incomeMinor: number;
  readonly expensesMinor: number;
  readonly savingsMinor: number;
  readonly savingsRateBp: number;
  readonly investedMinor: number;
  readonly cashbackMinor: number;
  readonly pendingCount: number;
  readonly pendingMinor: number;
  readonly categories: readonly DashCategory[];
  readonly months: readonly DashMonth[];
  readonly transferMinor: number | null;
  readonly unexplainedMinor: number;
  readonly imports: readonly DashImport[];
  readonly merchants: readonly DashMerchant[];
}

const MONTH = /^(\d{4})-(0[1-9]|1[0-2])$/;

/** True on the dashboard, including a month query. */
export function isDashboardPath(path: string): boolean {
  const bare = path.split("?")[0] ?? path;
  return bare === "/dashboard";
}

/** The month in the query, or the month of `now`. */
export function dashboardMonthFrom(path: string, now: Date): string {
  const mark = path.indexOf("?");
  const query = mark < 0 ? "" : new URLSearchParams(path.slice(mark)).get("month") ?? "";
  if (MONTH.test(query)) {
    return query;
  }
  return dashboardMonth(now);
}

/** `YYYY-MM` for a date in local time. */
export function dashboardMonth(now: Date): string {
  const month = String(now.getMonth() + 1).padStart(2, "0");
  return `${String(now.getFullYear())}-${month}`;
}

/** Move a `YYYY-MM` stamp by whole months. */
export function shiftMonth(stamp: string, delta: number): string {
  const match = MONTH.exec(stamp);
  if (match === null) {
    return stamp;
  }
  const index = Number(match[1]) * 12 + (Number(match[2]) - 1) + delta;
  const year = Math.floor(index / 12);
  const month = index - year * 12 + 1;
  if (year < 1) {
    return stamp;
  }
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}`;
}

/** Read a dashboard body. A missing month is refused. */
export function readDashboard(value: unknown): Dashboard | null {
  const body = record(value);
  if (body === null || !MONTH.test(text(body.month))) {
    return null;
  }
  const pending = record(body.pending) ?? {};
  return {
    month: text(body.month),
    incomeMinor: num(body.income_minor),
    expensesMinor: num(body.expenses_minor),
    savingsMinor: num(body.savings_minor),
    savingsRateBp: num(body.savings_rate_bp),
    investedMinor: num(body.invested_minor),
    cashbackMinor: num(body.cashback_minor),
    pendingCount: num(pending.count),
    pendingMinor: num(pending.total_minor),
    categories: categories(body.categories),
    months: months(body.months),
    transferMinor: optionalNum(body.transfer_minor),
    unexplainedMinor: num(body.unexplained_cash_minor),
    imports: imports(body.imports),
    merchants: merchants(body.merchants),
  };
}

/** Category code to id, from a catalog page. */
export function categoryIds(value: unknown): Readonly<Record<string, string>> {
  const body = record(value);
  const items = body === null ? [] : body.items;
  if (!Array.isArray(items)) {
    return {};
  }
  const found: Record<string, string> = {};
  for (const item of items) {
    const row = record(item);
    if (row !== null && text(row.code).length > 0 && text(row.id).length > 0) {
      found[text(row.code)] = text(row.id);
    }
  }
  return found;
}

function categories(value: unknown): readonly DashCategory[] {
  if (!Array.isArray(value)) {
    return [];
  }
  const found: DashCategory[] = [];
  for (const item of value) {
    const row = record(item);
    if (row !== null && text(row.code).length > 0) {
      found.push({
        code: text(row.code),
        label: bilingual(row.label),
        amountMinor: num(row.amount_minor),
        averageMinor: num(row.average_minor),
      });
    }
  }
  return found;
}

function months(value: unknown): readonly DashMonth[] {
  if (!Array.isArray(value)) {
    return [];
  }
  const found: DashMonth[] = [];
  for (const item of value) {
    const row = record(item);
    if (row !== null && text(row.period).length > 0) {
      found.push({
        period: text(row.period),
        incomeMinor: num(row.income_minor),
        categories: monthCategories(row.categories),
      });
    }
  }
  return found;
}

function monthCategories(value: unknown): readonly { readonly code: string; readonly amountMinor: number }[] {
  if (!Array.isArray(value)) {
    return [];
  }
  const found: { code: string; amountMinor: number }[] = [];
  for (const item of value) {
    const row = record(item);
    if (row !== null && text(row.code).length > 0) {
      found.push({ code: text(row.code), amountMinor: num(row.amount_minor) });
    }
  }
  return found;
}

function imports(value: unknown): readonly DashImport[] {
  if (!Array.isArray(value)) {
    return [];
  }
  const found: DashImport[] = [];
  for (const item of value) {
    const row = record(item);
    if (row !== null && text(row.id).length > 0) {
      found.push({ id: text(row.id), status: text(row.status), createdAt: text(row.created_at) });
    }
  }
  return found;
}

function merchants(value: unknown): readonly DashMerchant[] {
  if (!Array.isArray(value)) {
    return [];
  }
  const found: DashMerchant[] = [];
  for (const item of value) {
    const row = record(item);
    if (row !== null && text(row.merchant_key).length > 0) {
      found.push({ merchantKey: text(row.merchant_key), amountMinor: num(row.amount_minor) });
    }
  }
  return found;
}

function bilingual(value: unknown): Bilingual {
  const body = record(value);
  return { pt: text(body?.["pt-PT"]), en: text(body?.en) };
}

function optionalNum(value: unknown): number | null {
  if (value === null || value === undefined) {
    return null;
  }
  return num(value);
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
