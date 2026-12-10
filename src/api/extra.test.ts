import assert from "node:assert/strict";
import { test } from "node:test";

import type { Client } from "openapi-fetch";

import type { CashBody } from "../domain/extra.ts";
import type { paths } from "../generated/schema.ts";
import { extraActions, loadCashback, loadCashPage, loadReport, saveCash } from "./extra.ts";

const span = { from: "2099-01-01", to: "2099-12-31", group: "month" as const };
const pending = { count: 0, total_minor: 0 };

interface Seen {
  readonly method: string;
  readonly path: string;
  readonly query: unknown;
  readonly body: unknown;
}

function client(status: number, data: unknown, seen: Seen[]): Client<paths> {
  const response = new Response(null, { status });
  const call = (method: string) => (path: string, init?: { params?: { query?: unknown }; body?: unknown }) => {
    seen.push({ method, path, query: init?.params?.query, body: init?.body });
    return Promise.resolve({ data, response });
  };
  return { GET: call("GET"), POST: call("POST") } as unknown as Client<paths>;
}

const annual = { pending, years: [] };
const trend = { pending, points: [] };
const tags = { pending, tags: [] };
const cards = { pending, statements: [] };

void test("each report tab calls its own route", async () => {
  const seen: Seen[] = [];
  const loaded = await loadReport(client(200, annual, seen), "annual", span, "category", "");
  assert.equal(tabOf(loaded), "annual");
  assert.equal(rowAt(seen, 0).path, "/api/v1/reports/annual");
  const series = await loadReport(client(200, trend, seen), "trends", span, "merchant", "LOJA CASA");
  assert.equal(tabOf(series), "trends");
  assert.deepEqual(rowAt(seen, 1).query, { from: span.from, to: span.to, dimension: "merchant", key: "LOJA CASA" });
  const labelled = await loadReport(client(200, tags, seen), "tags", span, "category", "");
  assert.equal(tabOf(labelled), "tags");
  const reconciled = await loadReport(client(200, cards, seen), "cards", span, "category", "");
  assert.equal(tabOf(reconciled), "cards");
  assert.equal(rowAt(seen, 3).path, "/api/v1/reports/card-reconciliation");
});

void test("a report refusal and a blank body stay on the page", async () => {
  const blank = await loadReport(client(200, {}, []), "annual", span, "category", "");
  assert.equal(codeOf(blank), "invalid_body");
  const refused = await loadReport(client(401, { code: "unauthenticated" }, []), "tags", span, "category", "");
  assert.equal(codeOf(refused), "unauthenticated");
  const trend = await loadReport(client(401, { code: "unauthenticated" }, []), "trends", span, "merchant", "LOJA CASA");
  assert.equal(codeOf(trend), "unauthenticated");
  const cardsRefused = await loadReport(client(422, { code: "invalid_body" }, []), "cards", span, "category", "");
  assert.equal(codeOf(cardsRefused), "invalid_body");
});

void test("cashback reads one programme and reports a missing one", async () => {
  const seen: Seen[] = [];
  const body = { program: "cetelem", year: 2099, pending, cumulative_minor: 0, statements: [], months: [] };
  const loaded = await loadCashback(client(200, body, seen), 2099, "cetelem", false);
  assert.equal(programOf(loaded), "cetelem");
  assert.deepEqual(rowAt(seen, 0).query, { year: 2099, program: "cetelem", include_inactive: false });
  const missing = await loadCashback(client(404, { code: "not_found" }, []), 2099, "Outro", true);
  assert.equal(codeOf(missing), "not_found");
  const wired = extraActions(client(200, body, []));
  const page = await wired.loadCashback(2099, "cetelem", false);
  assert.equal("year" in page ? page.year : 0, 2099);
});

void test("the cash page reads the report and the form catalogs", async () => {
  const seen: Seen[] = [];
  const api = sequence(seen, [
    { pending, months: [], lines: [] },
    { items: [{ id: "cash-1", name: "Caixa teste", kind: "cash", currency: "EUR" }] },
    { items: [{ code: "conjunta", label: { "pt-PT": "Conjunta", en: "Joint" } }] },
    { items: [{ code: "varias", label: { "pt-PT": "Várias", en: "Other" } }] },
  ]);
  const page = await loadCashPage(api, span);
  assert.equal("catalog" in page ? page.catalog.accounts.length : 0, 1);
  assert.equal(rowAt(seen, 0).path, "/api/v1/reports/cash");
  const refused = await loadCashPage(client(401, { code: "unauthenticated" }, []), span);
  assert.equal(codeOf(refused), "unauthenticated");
  const broken = await loadCashPage(client(200, {}, []), span);
  assert.equal(codeOf(broken), "invalid_body");
});

void test("saving a cash line posts the manual entry", async () => {
  const seen: Seen[] = [];
  const body: CashBody = {
    account_id: "cash-1",
    booking_date: "2099-04-02",
    value_date: "2099-04-02",
    description: "COMPRA LOJA CASA",
    txn_type: "purchase",
    amount_minor: -500,
    currency: "EUR",
    notes: null,
    allocations: [{
      scope_code: "conjunta",
      category_code: "varias",
      subcategory_code: null,
      beneficiary_id: null,
      tags: [],
      amount_minor: -500,
      note: null,
      source: "manual",
    }],
  };
  const saved = await saveCash(client(201, {}, seen), body);
  assert.equal(saved, null);
  const posted = rowAt(seen, 0);
  assert.equal(posted.path, "/api/v1/transactions");
  assert.equal(posted.body, body);
  const refused = await saveCash(client(422, { code: "cash_account_required" }, []), body);
  assert.ok(refused !== null);
  assert.equal(refused.code, "cash_account_required");
  const wired = extraActions(client(200, annual, []));
  const report = await wired.loadReport("annual", span, "category", "");
  assert.equal(tabOf(report), "annual");
});

function tabOf(value: object): string {
  if ("tab" in value && typeof value.tab === "string") {
    return value.tab;
  }
  return "";
}

function codeOf(value: object): string {
  if ("code" in value && typeof value.code === "string") {
    return value.code;
  }
  return "";
}

function programOf(value: object): string {
  if ("program" in value && typeof value.program === "string") {
    return value.program;
  }
  return "";
}

function rowAt(seen: readonly Seen[], index: number): Seen {
  const row = seen[index];
  assert.ok(row !== undefined);
  return row;
}

function sequence(seen: Seen[], pages: readonly unknown[]): Client<paths> {
  let index = 0;
  return {
    GET: (path: string, init?: { params?: { query?: unknown } }) => {
      const data = pages[index] ?? {};
      index += 1;
      seen.push({ method: "GET", path, query: init?.params?.query, body: undefined });
      return Promise.resolve({ data, response: new Response(null, { status: 200 }) });
    },
  } as unknown as Client<paths>;
}
