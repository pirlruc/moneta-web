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
import { dataOf, failureOf, firstFailure, isFailure, outcome, parsed, unreadable, type Failure } from "./outcome.ts";
import type { paths } from "../generated/schema.ts";

/** Reads for Relatórios, Cashback, and Dinheiro. Only `saveCash` registers a line. */
export interface ExtraActions {
  readonly loadReport: (
    tab: ReportTab,
    window: ReportWindow,
    dimension: TrendDimension,
    key: string,
  ) => Promise<ReportBundle | Failure>;
  readonly loadCashback: (
    year: number,
    program: string,
    inactive: boolean,
  ) => Promise<CashbackReport | Failure>;
  readonly loadCashPage: (window: ReportWindow) => Promise<CashPage | Failure>;
  readonly saveCash: (body: CashBody) => Promise<Failure | null>;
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
): Promise<ReportBundle | Failure> {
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
): Promise<CashbackReport | Failure> {
  const sent = await outcome(api.GET("/api/v1/reports/cashback", {
    params: { query: { year, program, include_inactive: inactive } },
  }));
  return parsed(sent, readCashback);
}

/** The cash report and the catalogs the form needs. */
export async function loadCashPage(
  api: Client<paths>,
  window: ReportWindow,
): Promise<CashPage | Failure> {
  const report = await outcome(api.GET("/api/v1/reports/cash", { params: { query: { from: window.from, to: window.to } } }));
  const accounts = await outcome(api.GET("/api/v1/accounts", { params: { query: { limit: 200 } } }));
  const scopes = await outcome(api.GET("/api/v1/scopes", { params: { query: { limit: 200 } } }));
  const categories = await outcome(api.GET("/api/v1/categories", { params: { query: { limit: 200 } } }));
  const failed = firstFailure(report, accounts, scopes, categories);
  if (failed !== null) {
    return failed;
  }
  const months = readCash(dataOf(report));
  const catalog = readCashCatalog(dataOf(accounts), dataOf(scopes), dataOf(categories));
  if (months === null || catalog === null) {
    return unreadable();
  }
  return { report: months, catalog };
}

/** Register a cash line. Submitting the form is the confirmation. */
export async function saveCash(api: Client<paths>, body: CashBody): Promise<Failure | null> {
  return failureOf(await outcome(api.POST("/api/v1/transactions", { body })));
}

async function annual(api: Client<paths>): Promise<ReportBundle | Failure> {
  const report = parsed(await outcome(api.GET("/api/v1/reports/annual")), readAnnual);
  return isFailure(report) ? report : { tab: "annual", report };
}

async function trends(
  api: Client<paths>,
  window: ReportWindow,
  dimension: TrendDimension,
  key: string,
): Promise<ReportBundle | Failure> {
  const report = parsed(await outcome(api.GET("/api/v1/reports/trends", {
    params: { query: { from: window.from, to: window.to, dimension, key } },
  })), readTrend);
  return isFailure(report) ? report : { tab: "trends", report };
}

async function tags(api: Client<paths>, window: ReportWindow): Promise<ReportBundle | Failure> {
  const report = parsed(await outcome(api.GET("/api/v1/reports/tags", {
    params: { query: { from: window.from, to: window.to } },
  })), readTags);
  return isFailure(report) ? report : { tab: "tags", report };
}

async function cards(api: Client<paths>): Promise<ReportBundle | Failure> {
  const report = parsed(await outcome(api.GET("/api/v1/reports/card-reconciliation")), readCards);
  return isFailure(report) ? report : { tab: "cards", report };
}
