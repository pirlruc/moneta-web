import assert from "node:assert/strict";
import { test } from "node:test";

import {
  cashbackHref,
  cashbackQuery,
  cashEntry,
  cashHref,
  cashSpend,
  isCashbackPath,
  isCashPath,
  isReportsPath,
  isoDate,
  readAnnual,
  readCards,
  readCash,
  readCashback,
  readCashCatalog,
  readTags,
  readTrend,
  rememberedScope,
  rememberScope,
  reportTab,
  reportsHref,
  seriesBars,
  shiftCashbackYear,
  trendQuery,
  CASH_SCOPE_KEY,
} from "./extra.ts";

const pending = { count: 1, total_minor: -50 };
const span = { from: "2099-01-01", to: "2099-12-31", group: "month" as const };

void test("report paths stay on their own pages", () => {
  assert.equal(isReportsPath("/reports/annual?from=2099-01-01"), true);
  assert.equal(isReportsPath("/cash"), false);
  assert.equal(isCashbackPath("/cashback"), true);
  assert.equal(isCashbackPath("/cash"), false);
  assert.equal(isCashPath("/cash?from=2099-01-01"), true);
  assert.equal(isCashPath("/cashback"), false);
  assert.equal(reportTab("/reports"), "annual");
  assert.equal(reportTab("/reports/trends"), "trends");
  assert.equal(reportTab("/reports/tags"), "tags");
  assert.equal(reportTab("/reports/cards"), "cards");
});

void test("trend and cashback queries fall back when the address is incomplete", () => {
  const now = new Date(2099, 3, 2);
  const trend = trendQuery("/reports/trends?dimension=merchant&key=LOJA%20CASA", now);
  assert.equal(trend.dimension, "merchant");
  assert.equal(trend.key, "LOJA CASA");
  assert.equal(trendQuery("/reports/trends?dimension=nope", now).dimension, "category");
  const cashback = cashbackQuery("/cashback", now);
  assert.deepEqual(cashback, { year: 2099, program: "cetelem", inactive: false });
  assert.equal(cashbackQuery("/cashback?year=1990&program=Outro&inactive=1", now).year, 2000);
  assert.equal(cashbackQuery("/cashback?year=2200", now).year, 2100);
  assert.equal(cashbackQuery("/cashback?year=nope", new Date(1990, 0, 1)).year, 2000);
  assert.equal(shiftCashbackYear(2000, -1), 2000);
  assert.equal(shiftCashbackYear(2100, 1), 2100);
});

void test("report links keep the span only where the engine uses it", () => {
  assert.equal(reportsHref("annual", span, "category", ""), "/reports/annual");
  assert.equal(reportsHref("cards", span, "category", ""), "/reports/cards");
  assert.equal(
    reportsHref("trends", span, "category", "varias"),
    "/reports/trends?from=2099-01-01&to=2099-12-31&dimension=category&key=varias",
  );
  assert.equal(reportsHref("tags", span, "category", ""), "/reports/tags?from=2099-01-01&to=2099-12-31");
  assert.equal(cashbackHref(2099, "cetelem", true), "/cashback?year=2099&program=cetelem&inactive=1");
  assert.equal(cashHref(span), "/cash?from=2099-01-01&to=2099-12-31");
});

void test("a cash line is a spend on a cash account", () => {
  assert.equal(cashSpend(0), null);
  assert.equal(cashSpend(1.5), null);
  assert.equal(cashSpend(500), -500);
  assert.equal(cashSpend(-500), -500);
  const body = cashEntry({
    accountId: "cash-1",
    currency: "EUR",
    date: "2099-04-02",
    description: " COMPRA LOJA CASA ",
    amountMinor: 500,
    scopeCode: "conjunta",
    categoryCode: "varias",
  });
  assert.ok(body !== null);
  assert.equal(body.amount_minor, -500);
  assert.equal(body.description, "COMPRA LOJA CASA");
  assert.equal(body.txn_type, "purchase");
  const part = body.allocations[0];
  assert.ok(part !== undefined);
  assert.equal(part.source, "manual");
  assert.equal(cashEntry({
    accountId: "",
    currency: "EUR",
    date: "2099-04-02",
    description: "TAXA TESTE",
    amountMinor: 100,
    scopeCode: "conjunta",
    categoryCode: "varias",
  }), null);
  assert.equal(isoDate(new Date(2099, 3, 2)), "2099-04-02");
});

void test("the last cash scope is remembered", () => {
  const stored = new Map<string, string>();
  const storage = {
    getItem: (key: string) => stored.get(key) ?? null,
    setItem: (key: string, value: string) => { stored.set(key, value); },
  };
  assert.equal(rememberedScope(storage), "");
  rememberScope(storage, "conjunta");
  assert.equal(stored.get(CASH_SCOPE_KEY), "conjunta");
  assert.equal(rememberedScope(storage), "conjunta");
});

void test("a trend series scales against its largest month", () => {
  assert.deepEqual(seriesBars([{ period: "2099-04", amountMinor: -200 }, { period: "2099-05", amountMinor: 0 }]), [
    { period: "2099-04", pct: 100 },
    { period: "2099-05", pct: 0 },
  ]);
  assert.deepEqual(seriesBars([{ period: "2099-04", amountMinor: 0 }]), [{ period: "2099-04", pct: 0 }]);
});

void test("annual history drops a broken year", () => {
  const annual = readAnnual({
    pending,
    years: [
      { year: 2099, total_minor: 2000, categories: [{ code: "varias", label: { "pt-PT": "Várias", en: "Other" }, amount_minor: 2000 }, { code: 1 }] },
      { year: "nope" },
    ],
  });
  assert.ok(annual !== null);
  const year = annual.years[0];
  assert.ok(year !== undefined);
  const category = year.categories[0];
  assert.ok(category !== undefined);
  assert.equal(annual.years.length, 1);
  assert.equal(category.label.pt, "Várias");
  assert.equal(readAnnual({ years: [] }), null);
});

void test("trend, tag, and card documents drop a broken row", () => {
  const trend = readTrend({ pending, points: [{ period: "2099-04", amount_minor: -100 }, { amount_minor: 1 }] });
  assert.ok(trend !== null);
  assert.equal(trend.points.length, 1);
  assert.equal(readTrend(null), null);
  const tags = readTags({ pending, tags: [{ name: "viagemteste", kind: "trip", total_minor: 100, first: "2099-04-01", last: "2099-04-02" }, {}] });
  assert.ok(tags !== null);
  const tag = tags.tags[0];
  assert.ok(tag !== undefined);
  assert.equal(tag.kind, "trip");
  assert.equal(readTags({ pending, tags: "no" }), null);
  const cards = readCards({
    pending,
    statements: [{ id: "stmt-1", status: "reconciled", difference_minor: 0, amount_debited_minor: 100 }, { id: 1 }],
  });
  assert.ok(cards !== null);
  const statement = cards.statements[0];
  assert.ok(statement !== undefined);
  assert.equal(statement.status, "reconciled");
  assert.equal(readCards({ pending }), null);
});

void test("cashback and cash documents keep the figures the engine returns", () => {
  const cashback = readCashback({
    program: "cetelem",
    year: 2099,
    pending,
    cumulative_minor: 10,
    statements: [{
      id: "cb-1",
      period: "2099-04",
      eligible_minor: 1000,
      reported_minor: 10,
      estimated_minor: 10,
      difference_minor: 0,
    }, {}],
    months: [{ period: "2099-04", reported_minor: 10, estimated_minor: 10 }, { period: 1 }],
  });
  assert.ok(cashback !== null);
  assert.equal(cashback.cumulativeMinor, 10);
  assert.equal(cashback.statements.length, 1);
  assert.equal(readCashback({ program: "cetelem", year: 2099, pending }), null);
  assert.equal(readCashback(null), null);
  assert.equal(readCashback({ pending, year: 2099, cumulative_minor: 0, statements: [], months: [] }), null);
  const dropped = readCashback({
    program: "cetelem",
    pending,
    year: 2099,
    cumulative_minor: 0,
    statements: [null],
    months: [null],
  });
  assert.ok(dropped !== null);
  assert.equal(dropped.statements.length, 0);
  assert.equal(dropped.months.length, 0);
  const cash = readCash({
    pending,
    months: [{ period: "2099-04", withdrawals_minor: 500, recorded_minor: 400, unexplained_minor: 100 }, null, { period: "2099-05", withdrawals_minor: 1.5, recorded_minor: 0, unexplained_minor: 0 }],
    lines: [{ value_date: "2099-04-02", merchant_key: "LOJA CASA", amount_minor: -400 }, { amount_minor: "no" }],
  });
  assert.ok(cash !== null);
  const line = cash.lines[0];
  assert.ok(line !== undefined);
  assert.equal(line.merchantKey, "LOJA CASA");
  assert.equal(readCash({ pending, months: [] }), null);
});

void test("the cash catalog keeps cash accounts and coded choices", () => {
  const catalog = readCashCatalog(
    { items: [{ id: "cash-1", name: "Caixa teste", kind: "cash", currency: "EUR" }, { id: "card-1", name: "Cartão", kind: "card", currency: "EUR" }, { id: "cash-2", name: "Sem moeda", kind: "cash", currency: "" }] },
    { items: [{ code: "conjunta", label: { "pt-PT": "Conjunta", en: "Joint" } }, { code: "" }] },
    { items: [{ code: "varias", label: null }] },
  );
  assert.ok(catalog !== null);
  assert.equal(catalog.accounts.length, 1);
  const scope = catalog.scopes[0];
  const category = catalog.categories[0];
  assert.ok(scope !== undefined && category !== undefined);
  assert.equal(scope.label.en, "Joint");
  assert.equal(category.label.pt, "");
  assert.equal(readCashCatalog({ items: [] }, {}, { items: [] }), null);
  assert.equal(readCashCatalog(null, { items: [] }, { items: [] }), null);
});
