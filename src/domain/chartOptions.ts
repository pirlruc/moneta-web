import type { DashCategory, DashMonth } from "./dashboard.ts";

/** Widths for one category: the month, and the trailing average behind it. */
export interface CategoryBar {
  readonly code: string;
  readonly amountPct: number;
  readonly averagePct: number;
}

/** One column of the twelve-month chart. */
export interface MonthColumn {
  readonly period: string;
  readonly incomePct: number;
  readonly segments: readonly { readonly code: string; readonly pct: number }[];
}

/** Scale category amounts against the larger of the month and its average. */
export function categoryBars(rows: readonly DashCategory[]): readonly CategoryBar[] {
  const max = rows.reduce((peak, row) => Math.max(peak, row.amountMinor, row.averageMinor), 0);
  return rows.map((row) => ({
    code: row.code,
    amountPct: share(row.amountMinor, max),
    averagePct: share(row.averageMinor, max),
  }));
}

/** Scale each month against the tallest expense stack or income. */
export function monthColumns(rows: readonly DashMonth[]): readonly MonthColumn[] {
  const max = rows.reduce((peak, row) => Math.max(peak, row.incomeMinor, stack(row)), 0);
  return rows.map((row) => ({
    period: row.period,
    incomePct: share(row.incomeMinor, max),
    segments: row.categories.map((item) => ({ code: item.code, pct: share(item.amountMinor, max) })),
  }));
}

function stack(row: DashMonth): number {
  return row.categories.reduce((total, item) => total + item.amountMinor, 0);
}

function share(amount: number, max: number): number {
  if (max <= 0 || amount <= 0) {
    return 0;
  }
  return Math.min(100, Math.round((amount / max) * 100));
}
