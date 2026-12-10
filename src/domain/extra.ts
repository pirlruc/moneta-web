import { reportWindow, type ReportWindow } from "./household.ts";

/** Tabs the engine can fill. A beneficiary list is not one of them. */
export const REPORT_TABS = ["annual", "trends", "tags", "cards"] as const;

export type ReportTab = (typeof REPORT_TABS)[number];

/** Trend axes the engine accepts. */
export const TREND_DIMENSIONS = ["category", "subcategory", "tag", "beneficiary", "merchant"] as const;

export type TrendDimension = (typeof TREND_DIMENSIONS)[number];

interface Bilingual {
  readonly pt: string;
  readonly en: string;
}

interface AmountRow {
  readonly code: string;
  readonly label: Bilingual;
  readonly amountMinor: number;
}

interface AnnualYear {
  readonly year: number;
  readonly totalMinor: number;
  readonly categories: readonly AmountRow[];
}

export interface AnnualReport {
  readonly pendingCount: number;
  readonly pendingMinor: number;
  readonly years: readonly AnnualYear[];
}

export interface TrendPoint {
  readonly period: string;
  readonly amountMinor: number;
}

export interface TrendReport {
  readonly pendingCount: number;
  readonly pendingMinor: number;
  readonly points: readonly TrendPoint[];
}

interface TagTotal {
  readonly name: string;
  readonly kind: string;
  readonly totalMinor: number;
  readonly first: string;
  readonly last: string;
}

export interface TagReport {
  readonly pendingCount: number;
  readonly pendingMinor: number;
  readonly tags: readonly TagTotal[];
}

interface CardStatement {
  readonly id: string;
  readonly status: string;
  readonly differenceMinor: number;
  readonly debitedMinor: number;
}

export interface CardReport {
  readonly pendingCount: number;
  readonly pendingMinor: number;
  readonly statements: readonly CardStatement[];
}

export type ReportBundle =
  | { readonly tab: "annual"; readonly report: AnnualReport }
  | { readonly tab: "trends"; readonly report: TrendReport }
  | { readonly tab: "tags"; readonly report: TagReport }
  | { readonly tab: "cards"; readonly report: CardReport };

interface CashbackStatement {
  readonly id: string;
  readonly period: string;
  readonly eligibleMinor: number;
  readonly reportedMinor: number;
  readonly estimatedMinor: number;
  readonly differenceMinor: number;
}

interface CashbackMonth {
  readonly period: string;
  readonly reportedMinor: number;
  readonly estimatedMinor: number;
}

export interface CashbackReport {
  readonly program: string;
  readonly year: number;
  readonly pendingCount: number;
  readonly pendingMinor: number;
  readonly statements: readonly CashbackStatement[];
  readonly months: readonly CashbackMonth[];
  readonly cumulativeMinor: number;
}

interface CashMonth {
  readonly period: string;
  readonly withdrawalsMinor: number;
  readonly recordedMinor: number;
  readonly unexplainedMinor: number;
}

interface CashLine {
  readonly valueDate: string;
  readonly merchantKey: string;
  readonly amountMinor: number;
}

export interface CashReport {
  readonly pendingCount: number;
  readonly pendingMinor: number;
  readonly months: readonly CashMonth[];
  readonly lines: readonly CashLine[];
}

export interface CashAccount {
  readonly id: string;
  readonly name: string;
  readonly currency: string;
}

export interface CodedChoice {
  readonly code: string;
  readonly label: Bilingual;
}

export interface CashCatalog {
  readonly accounts: readonly CashAccount[];
  readonly scopes: readonly CodedChoice[];
  readonly categories: readonly CodedChoice[];
}

export interface CashPage {
  readonly report: CashReport;
  readonly catalog: CashCatalog;
}

/** Fields the cash form collects. Saving them is the confirmation. */
export interface CashDraft {
  readonly accountId: string;
  readonly currency: string;
  readonly date: string;
  readonly description: string;
  readonly amountMinor: number;
  readonly scopeCode: string;
  readonly categoryCode: string;
}

interface CashAllocation {
  readonly scope_code: string;
  readonly category_code: string;
  readonly subcategory_code: null;
  readonly beneficiary_id: null;
  readonly tags: string[];
  readonly amount_minor: number;
  readonly note: null;
  readonly source: "manual";
}

/** A manual cash line. The engine registers it when this body is posted. */
export interface CashBody {
  readonly account_id: string;
  readonly booking_date: string;
  readonly value_date: string;
  readonly description: string;
  readonly txn_type: "purchase";
  readonly amount_minor: number;
  readonly currency: string;
  readonly notes: null;
  readonly allocations: CashAllocation[];
}

export interface TrendQuery {
  readonly window: ReportWindow;
  readonly dimension: TrendDimension;
  readonly key: string;
}

export interface CashbackQuery {
  readonly year: number;
  readonly program: string;
  readonly inactive: boolean;
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const FIRST_YEAR = 2000;
const LAST_YEAR = 2100;

/** Last cash scope the form showed. Empty until a person saves one. */
export const CASH_SCOPE_KEY = "moneta.cash.scope";

/** True for `/reports` and its tabs. */
export function isReportsPath(path: string): boolean {
  const value = bare(path);
  return value === "/reports" || value.startsWith("/reports/");
}

/** True for `/cashback`. */
export function isCashbackPath(path: string): boolean {
  const value = bare(path);
  return value === "/cashback" || value.startsWith("/cashback/");
}

/** True for `/cash`, and not for cashback. */
export function isCashPath(path: string): boolean {
  const value = bare(path);
  return value === "/cash" || value.startsWith("/cash/");
}

/** The report tab. `/reports` is the annual history. */
export function reportTab(path: string): ReportTab {
  const value = bare(path);
  if (value === "/reports/trends") {
    return "trends";
  }
  if (value === "/reports/tags") {
    return "tags";
  }
  if (value === "/reports/cards") {
    return "cards";
  }
  return "annual";
}

/** Dimension, or category when the query is not one the engine accepts. */
export function trendDimension(value: string): TrendDimension {
  for (const item of TREND_DIMENSIONS) {
    if (item === value) {
      return item;
    }
  }
  return "category";
}

/** The trend request. An empty key is not sent. */
export function trendQuery(path: string, now: Date): TrendQuery {
  return {
    window: reportWindow(path, now),
    dimension: trendDimension(param(path, "dimension")),
    key: param(path, "key"),
  };
}

/** Cashback year, programme, and whether inactive programmes are requested. */
export function cashbackQuery(path: string, now: Date): CashbackQuery {
  return {
    year: cashbackYear(param(path, "year"), now.getFullYear()),
    program: programOf(param(path, "program")),
    inactive: param(path, "inactive") === "1",
  };
}

/** Keep a cashback year inside the years the engine accepts. */
export function shiftCashbackYear(year: number, step: number): number {
  return clampYear(year + step);
}

/** Annual and card pages ignore the span. Trends and tags keep it. */
export function reportsHref(
  tab: ReportTab,
  window: ReportWindow,
  dimension: TrendDimension,
  key: string,
): string {
  if (tab === "annual") {
    return "/reports/annual";
  }
  if (tab === "cards") {
    return "/reports/cards";
  }
  return spannedHref(tab, window, dimension, key);
}

/** Cashback address. The programme code is whatever the person typed. */
export function cashbackHref(year: number, program: string, inactive: boolean): string {
  const params = new URLSearchParams();
  params.set("year", String(year));
  params.set("program", program);
  if (inactive) {
    params.set("inactive", "1");
  }
  return `/cashback?${params.toString()}`;
}

/** Cash address for one span. */
export function cashHref(window: ReportWindow): string {
  const params = new URLSearchParams();
  params.set("from", window.from);
  params.set("to", window.to);
  return `/cash?${params.toString()}`;
}

/** A positive amount is money spent. Zero is not a line. */
export function cashSpend(minor: number): number | null {
  if (!Number.isInteger(minor) || minor === 0) {
    return null;
  }
  return minor > 0 ? -minor : minor;
}

/** The manual entry, or null when the form is incomplete. */
export function cashEntry(draft: CashDraft): CashBody | null {
  const amount = cashSpend(draft.amountMinor);
  if (!entryReady(draft, amount) || amount === null) {
    return null;
  }
  return {
    account_id: draft.accountId,
    booking_date: draft.date,
    value_date: draft.date,
    description: draft.description.trim(),
    txn_type: "purchase",
    amount_minor: amount,
    currency: draft.currency,
    notes: null,
    allocations: [allocation(draft, amount)],
  };
}

/** Local calendar day as `YYYY-MM-DD`. */
export function isoDate(now: Date): string {
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${String(now.getFullYear())}-${month}-${day}`;
}

/** The scope stored after the last cash save. */
export function rememberedScope(storage: { getItem(key: string): string | null }): string {
  return storage.getItem(CASH_SCOPE_KEY) ?? "";
}

/** Remember the scope the person just saved. */
export function rememberScope(storage: { setItem(key: string, value: string): void }, code: string): void {
  storage.setItem(CASH_SCOPE_KEY, code);
}

/** Bar widths for one trend series. There is no second year. */
export function seriesBars(points: readonly TrendPoint[]): readonly { readonly period: string; readonly pct: number }[] {
  const max = points.reduce((peak, point) => Math.max(peak, Math.abs(point.amountMinor)), 0);
  return points.map((point) => ({ period: point.period, pct: share(point.amountMinor, max) }));
}

/** Annual history. Years without an expense are absent. */
export function readAnnual(value: unknown): AnnualReport | null {
  const body = record(value);
  const pending = body === null ? null : pendingOf(body.pending);
  if (body === null || pending === null || !Array.isArray(body.years)) {
    return null;
  }
  return { pendingCount: pending.count, pendingMinor: pending.total, years: body.years.flatMap(readYear) };
}

/** One monthly series. */
export function readTrend(value: unknown): TrendReport | null {
  const body = record(value);
  const pending = body === null ? null : pendingOf(body.pending);
  if (body === null || pending === null || !Array.isArray(body.points)) {
    return null;
  }
  return { pendingCount: pending.count, pendingMinor: pending.total, points: body.points.flatMap(readPoint) };
}

/** Tag totals for the span. */
export function readTags(value: unknown): TagReport | null {
  const body = record(value);
  const pending = body === null ? null : pendingOf(body.pending);
  if (body === null || pending === null || !Array.isArray(body.tags)) {
    return null;
  }
  return { pendingCount: pending.count, pendingMinor: pending.total, tags: body.tags.flatMap(readTag) };
}

/** Card statements and how they sit against the ledger. */
export function readCards(value: unknown): CardReport | null {
  const body = record(value);
  const pending = body === null ? null : pendingOf(body.pending);
  if (body === null || pending === null || !Array.isArray(body.statements)) {
    return null;
  }
  return {
    pendingCount: pending.count,
    pendingMinor: pending.total,
    statements: body.statements.flatMap(readCard),
  };
}

/** One programme for one year. */
export function readCashback(value: unknown): CashbackReport | null {
  const body = record(value);
  const head = cashbackHead(body);
  if (head === null || body === null || !Array.isArray(body.statements) || !Array.isArray(body.months)) {
    return null;
  }
  return {
    ...head,
    statements: body.statements.flatMap(readCashbackStatement),
    months: body.months.flatMap(readCashbackMonth),
  };
}

/** Withdrawals, recorded cash, and the cash lines. */
export function readCash(value: unknown): CashReport | null {
  const body = record(value);
  const pending = body === null ? null : pendingOf(body.pending);
  if (body === null || pending === null || !Array.isArray(body.months) || !Array.isArray(body.lines)) {
    return null;
  }
  return {
    pendingCount: pending.count,
    pendingMinor: pending.total,
    months: body.months.flatMap(readCashMonth),
    lines: body.lines.flatMap(readCashLine),
  };
}

/** Cash accounts, scopes, and categories for the quick-add form. */
export function readCashCatalog(accounts: unknown, scopes: unknown, categories: unknown): CashCatalog | null {
  const accountRows = items(accounts);
  const scopeRows = items(scopes);
  const categoryRows = items(categories);
  if (accountRows === null || scopeRows === null || categoryRows === null) {
    return null;
  }
  return {
    accounts: accountRows.flatMap(readCashAccount),
    scopes: scopeRows.flatMap(readChoice),
    categories: categoryRows.flatMap(readChoice),
  };
}

function spannedHref(tab: ReportTab, window: ReportWindow, dimension: TrendDimension, key: string): string {
  const params = new URLSearchParams();
  params.set("from", window.from);
  params.set("to", window.to);
  if (tab === "trends") {
    params.set("dimension", dimension);
    params.set("key", key);
    return `/reports/trends?${params.toString()}`;
  }
  return `/reports/tags?${params.toString()}`;
}

function entryReady(draft: CashDraft, amount: number | null): boolean {
  if (amount === null || draft.accountId === "" || draft.currency === "" || draft.scopeCode === "") {
    return false;
  }
  return draft.categoryCode !== "" && draft.description.trim() !== "" && DATE.test(draft.date);
}

function allocation(draft: CashDraft, amount: number): CashAllocation {
  return {
    scope_code: draft.scopeCode,
    category_code: draft.categoryCode,
    subcategory_code: null,
    beneficiary_id: null,
    tags: [],
    amount_minor: amount,
    note: null,
    source: "manual",
  };
}

function cashbackYear(raw: string, current: number): number {
  const year = Number(raw);
  if (raw !== "" && Number.isInteger(year)) {
    return clampYear(year);
  }
  return clampYear(current);
}

function programOf(value: string): string {
  const trimmed = value.trim();
  return trimmed === "" ? "cetelem" : trimmed;
}

function clampYear(year: number): number {
  if (year < FIRST_YEAR) {
    return FIRST_YEAR;
  }
  if (year > LAST_YEAR) {
    return LAST_YEAR;
  }
  return year;
}

function share(amount: number, max: number): number {
  if (max === 0) {
    return 0;
  }
  return Math.round((Math.abs(amount) * 100) / max);
}

function readYear(value: unknown): AnnualYear[] {
  const body = record(value);
  const year = body === null ? null : num(body.year);
  const total = body === null ? null : num(body.total_minor);
  if (body === null || year === null || total === null || !Array.isArray(body.categories)) {
    return [];
  }
  return [{ year, totalMinor: total, categories: body.categories.flatMap(readAmount) }];
}

function readAmount(value: unknown): AmountRow[] {
  const body = record(value);
  const amount = body === null ? null : num(body.amount_minor);
  if (body === null || amount === null || typeof body.code !== "string") {
    return [];
  }
  return [{ code: body.code, label: labelOf(body.label), amountMinor: amount }];
}

function readPoint(value: unknown): TrendPoint[] {
  const body = record(value);
  const amount = body === null ? null : num(body.amount_minor);
  if (body === null || amount === null || typeof body.period !== "string") {
    return [];
  }
  return [{ period: body.period, amountMinor: amount }];
}

function readTag(value: unknown): TagTotal[] {
  const body = record(value);
  const total = body === null ? null : num(body.total_minor);
  if (body === null || total === null || typeof body.name !== "string") {
    return [];
  }
  return [{
    name: body.name,
    kind: text(body.kind),
    totalMinor: total,
    first: text(body.first),
    last: text(body.last),
  }];
}

function readCard(value: unknown): CardStatement[] {
  const body = record(value);
  const difference = body === null ? null : num(body.difference_minor);
  const debited = body === null ? null : num(body.amount_debited_minor);
  if (body === null || difference === null || debited === null || typeof body.id !== "string") {
    return [];
  }
  return [{ id: body.id, status: text(body.status), differenceMinor: difference, debitedMinor: debited }];
}

function cashbackHead(body: Record<string, unknown> | null): Omit<CashbackReport, "statements" | "months"> | null {
  if (body === null || typeof body.program !== "string") {
    return null;
  }
  const pending = pendingOf(body.pending);
  const cumulative = num(body.cumulative_minor);
  const year = num(body.year);
  if (pending === null || cumulative === null || year === null) {
    return null;
  }
  return {
    program: body.program,
    year,
    pendingCount: pending.count,
    pendingMinor: pending.total,
    cumulativeMinor: cumulative,
  };
}

function readCashbackStatement(value: unknown): CashbackStatement[] {
  const body = record(value);
  const amounts = statementAmounts(body);
  if (amounts === null || body === null || typeof body.id !== "string" || typeof body.period !== "string") {
    return [];
  }
  return [{ id: body.id, period: body.period, ...amounts }];
}

function statementAmounts(body: Record<string, unknown> | null): Pick<
  CashbackStatement,
  "eligibleMinor" | "reportedMinor" | "estimatedMinor" | "differenceMinor"
> | null {
  if (body === null) {
    return null;
  }
  const eligible = num(body.eligible_minor);
  const reported = num(body.reported_minor);
  const estimated = num(body.estimated_minor);
  const difference = num(body.difference_minor);
  if (eligible === null || reported === null || estimated === null || difference === null) {
    return null;
  }
  return { eligibleMinor: eligible, reportedMinor: reported, estimatedMinor: estimated, differenceMinor: difference };
}

function readCashbackMonth(value: unknown): CashbackMonth[] {
  const body = record(value);
  const reported = body === null ? null : num(body.reported_minor);
  const estimated = body === null ? null : num(body.estimated_minor);
  if (body === null || reported === null || estimated === null || typeof body.period !== "string") {
    return [];
  }
  return [{ period: body.period, reportedMinor: reported, estimatedMinor: estimated }];
}

function readCashMonth(value: unknown): CashMonth[] {
  const body = record(value);
  const amounts = cashMonthAmounts(body);
  if (amounts === null || body === null || typeof body.period !== "string") {
    return [];
  }
  return [{ period: body.period, ...amounts }];
}

function cashMonthAmounts(body: Record<string, unknown> | null): Pick<
  CashMonth,
  "withdrawalsMinor" | "recordedMinor" | "unexplainedMinor"
> | null {
  if (body === null) {
    return null;
  }
  const withdrawals = num(body.withdrawals_minor);
  const recorded = num(body.recorded_minor);
  const unexplained = num(body.unexplained_minor);
  if (withdrawals === null || recorded === null || unexplained === null) {
    return null;
  }
  return { withdrawalsMinor: withdrawals, recordedMinor: recorded, unexplainedMinor: unexplained };
}

function readCashLine(value: unknown): CashLine[] {
  const body = record(value);
  const amount = body === null ? null : num(body.amount_minor);
  if (body === null || amount === null || typeof body.value_date !== "string") {
    return [];
  }
  return [{ valueDate: body.value_date, merchantKey: text(body.merchant_key), amountMinor: amount }];
}

function readCashAccount(value: Record<string, unknown>): CashAccount[] {
  if (value.kind !== "cash" || typeof value.id !== "string" || typeof value.name !== "string") {
    return [];
  }
  if (typeof value.currency !== "string" || value.currency === "") {
    return [];
  }
  return [{ id: value.id, name: value.name, currency: value.currency }];
}

function readChoice(value: Record<string, unknown>): CodedChoice[] {
  if (typeof value.code !== "string" || value.code === "") {
    return [];
  }
  return [{ code: value.code, label: labelOf(value.label) }];
}

function items(value: unknown): readonly Record<string, unknown>[] | null {
  const body = record(value);
  if (body === null || !Array.isArray(body.items)) {
    return null;
  }
  return body.items.flatMap(rowOf);
}

function rowOf(value: unknown): Record<string, unknown>[] {
  const body = record(value);
  return body === null ? [] : [body];
}

function pendingOf(value: unknown): { readonly count: number; readonly total: number } | null {
  const body = record(value);
  const count = body === null ? null : num(body.count);
  const total = body === null ? null : num(body.total_minor);
  if (count === null || total === null) {
    return null;
  }
  return { count, total };
}

function labelOf(value: unknown): Bilingual {
  const body = record(value);
  if (body === null) {
    return { pt: "", en: "" };
  }
  return { pt: text(body["pt-PT"]), en: text(body.en) };
}

function bare(path: string): string {
  return path.split("?")[0] ?? path;
}

function param(path: string, name: string): string {
  const mark = path.indexOf("?");
  const query = new URLSearchParams(mark < 0 ? "" : path.slice(mark));
  return query.get(name) ?? "";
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

function num(value: unknown): number | null {
  if (typeof value !== "number" || !Number.isInteger(value)) {
    return null;
  }
  return value;
}
