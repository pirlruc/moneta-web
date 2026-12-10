import type { Client } from "openapi-fetch";

import {
  readAnnual,
  readCards,
  readCash,
  readCashback,
  readCashCatalog,
  readTags,
  readTrend,
  type CashbackReport,
  type CashBody,
  type CashPage,
  type ReportBundle,
  type ReportTab,
  type TrendDimension,
} from "../domain/extra.ts";
import type { ReportWindow } from "../domain/household.ts";
import { problemCode } from "./errors.ts";
import type { paths } from "../generated/schema.ts";

/** Reads for Relatórios, Cashback, and Dinheiro. Only `saveCash` registers a line. */
export interface ExtraActions {
  readonly loadReport: (
    tab: ReportTab,
    window: ReportWindow,
    dimension: TrendDimension,
    key: string,
  ) => Promise<ReportBundle | { readonly code: string }>;
  readonly loadCashback: (
    year: number,
    program: string,
    inactive: boolean,
  ) => Promise<CashbackReport | { readonly code: string }>;
  readonly loadCashPage: (window: ReportWindow) => Promise<CashPage | { readonly code: string }>;
  readonly saveCash: (body: CashBody) => Promise<{ readonly code: string } | null>;
}

/** Engine calls for the three pages. */
export function extraActions(api: Client<paths>): ExtraActions {
  return {
    loadReport: (tab, window, dimension, key) => loadReport(api, tab, window, dimension, key),
    loadCashback: (year, program, inactive) => loadCashback(api, year, program, inactive),
    loadCashPage: (window) => loadCashPage(api, window),
    saveCash: (body) => saveCash(api, body),
  };
}

/** One report tab. An empty trend key is the caller's concern. */
export async function loadReport(
  api: Client<paths>,
  tab: ReportTab,
  window: ReportWindow,
  dimension: TrendDimension,
  key: string,
): Promise<ReportBundle | { readonly code: string }> {
  if (tab === "annual") {
    return annual(api);
  }
  if (tab === "trends") {
    return trends(api, window, dimension, key);
  }
  if (tab === "tags") {
    return tags(api, window);
  }
  return cards(api);
}

/** One programme for one year. A missing programme is `not_found`. */
export async function loadCashback(
  api: Client<paths>,
  year: number,
  program: string,
  inactive: boolean,
): Promise<CashbackReport | { readonly code: string }> {
  const report = await api.GET("/api/v1/reports/cashback", {
    params: { query: { year, program, include_inactive: inactive } },
  });
  return readOne(report, readCashback);
}

/** The cash report and the catalogs the form needs. */
export async function loadCashPage(
  api: Client<paths>,
  window: ReportWindow,
): Promise<CashPage | { readonly code: string }> {
  const report = await api.GET("/api/v1/reports/cash", { params: { query: { from: window.from, to: window.to } } });
  const accounts = await api.GET("/api/v1/accounts", { params: { query: { limit: 200 } } });
  const scopes = await api.GET("/api/v1/scopes", { params: { query: { limit: 200 } } });
  const categories = await api.GET("/api/v1/categories", { params: { query: { limit: 200 } } });
  const refused = firstRefusal([report, accounts, scopes, categories]);
  if (refused !== null) {
    return refused;
  }
  const parsed = readCash(report.data);
  const catalog = readCashCatalog(accounts.data, scopes.data, categories.data);
  if (parsed === null || catalog === null) {
    return { code: "invalid_body" };
  }
  return { report: parsed, catalog };
}

/** Register a cash line. Submitting the form is the confirmation. */
export async function saveCash(
  api: Client<paths>,
  body: CashBody,
): Promise<{ readonly code: string } | null> {
  const saved = await api.POST("/api/v1/transactions", { body });
  if (!saved.response.ok) {
    return { code: problemCode(saved.data) };
  }
  return null;
}

async function annual(api: Client<paths>): Promise<ReportBundle | { readonly code: string }> {
  const report = await api.GET("/api/v1/reports/annual");
  const parsed = readOne(report, readAnnual);
  if ("code" in parsed) {
    return parsed;
  }
  return { tab: "annual", report: parsed };
}

async function trends(
  api: Client<paths>,
  window: ReportWindow,
  dimension: TrendDimension,
  key: string,
): Promise<ReportBundle | { readonly code: string }> {
  const report = await api.GET("/api/v1/reports/trends", {
    params: { query: { from: window.from, to: window.to, dimension, key } },
  });
  const parsed = readOne(report, readTrend);
  if ("code" in parsed) {
    return parsed;
  }
  return { tab: "trends", report: parsed };
}

async function tags(
  api: Client<paths>,
  window: ReportWindow,
): Promise<ReportBundle | { readonly code: string }> {
  const report = await api.GET("/api/v1/reports/tags", {
    params: { query: { from: window.from, to: window.to } },
  });
  const parsed = readOne(report, readTags);
  if ("code" in parsed) {
    return parsed;
  }
  return { tab: "tags", report: parsed };
}

async function cards(api: Client<paths>): Promise<ReportBundle | { readonly code: string }> {
  const report = await api.GET("/api/v1/reports/card-reconciliation");
  const parsed = readOne(report, readCards);
  if ("code" in parsed) {
    return parsed;
  }
  return { tab: "cards", report: parsed };
}

function readOne<T extends object>(
  report: { readonly response: Response; readonly data?: unknown },
  read: (value: unknown) => T | null,
): T | { readonly code: string } {
  if (!report.response.ok) {
    return { code: problemCode(report.data) };
  }
  const body = read(report.data);
  if (body === null) {
    return { code: "invalid_body" };
  }
  return body;
}

function firstRefusal(
  pages: readonly { readonly response: Response; readonly data?: unknown }[],
): { readonly code: string } | null {
  for (const page of pages) {
    if (!page.response.ok) {
      return { code: problemCode(page.data) };
    }
  }
  return null;
}
