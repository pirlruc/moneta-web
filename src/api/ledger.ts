import type { Client } from "openapi-fetch";

import { problemCode } from "./errors.ts";
import { readExplain, ruleWasOverridden, type ExplainTrace } from "../domain/explain.ts";
import type { AllocationSave } from "../domain/txnDraft.ts";
import { readCatalog, readTxnDetail, readTxnPage, type TxnCatalog, type TxnDetail, type TxnPage } from "../domain/txnRead.ts";
import { readFindings } from "../domain/workbench.ts";
import type { paths } from "../generated/schema.ts";

export interface ExplainView {
  readonly trace: ExplainTrace;
  readonly override: boolean;
}

/** What the transactions page asks the engine to do. None of these register an import. */
export interface LedgerActions {
  readonly load: (query: string, categoryId?: string) => Promise<{ readonly catalog: TxnCatalog; readonly page: TxnPage } | { readonly code: string }>;
  readonly detail: (id: string) => Promise<TxnDetail | { readonly code: string }>;
  readonly save: (id: string, body: AllocationSave & { readonly ok: true }) => Promise<TxnDetail | { readonly code: string }>;
  readonly explain: (id: string) => Promise<ExplainView | { readonly code: string }>;
  readonly prefill: (id: string) => Promise<{ readonly draft: unknown } | { readonly code: string }>;
}

/** Engine calls for the registered-line list and its split. */
export function ledgerActions(api: Client<paths>): LedgerActions {
  return {
    load: (query, categoryId) => loadLedger(api, query, categoryId ?? ""),
    detail: (id) => loadDetail(api, id),
    save: (id, body) => saveAllocations(api, id, body),
    explain: (id) => loadExplain(api, id),
    prefill: (id) => prefillRule(api, id),
  };
}

/** Read the catalogs and one page of registered lines. */
export async function loadLedger(
  api: Client<paths>,
  query: string,
  categoryId = "",
): Promise<{ readonly catalog: TxnCatalog; readonly page: TxnPage } | { readonly code: string }> {
  const accounts = await api.GET("/api/v1/accounts", { params: { query: { limit: 200 } } });
  const scopes = await api.GET("/api/v1/scopes", { params: { query: { limit: 200 } } });
  const categories = await api.GET("/api/v1/categories", { params: { query: { limit: 200 } } });
  const tags = await api.GET("/api/v1/tags", { params: { query: { limit: 200 } } });
  const page = await api.GET("/api/v1/transactions", { params: { query: listQuery(query, categoryId) } });
  const refused = firstProblem([accounts, scopes, categories, tags, page]);
  if (refused !== null) {
    return { code: refused };
  }
  return {
    catalog: readCatalog(accounts.data, scopes.data, categories.data, tags.data),
    page: readTxnPage(page.data),
  };
}

/** Read one registered line. */
export async function loadDetail(api: Client<paths>, id: string): Promise<TxnDetail | { readonly code: string }> {
  const sent = await api.GET("/api/v1/transactions/{txn_id}", { params: { path: { txn_id: id } } });
  if (!sent.response.ok) {
    return { code: problemCode(sent.data) };
  }
  const detail = readTxnDetail(sent.data);
  if (detail === null) {
    return { code: "invalid_body" };
  }
  return detail;
}

/** Replace the parts of one registered line. */
export async function saveAllocations(
  api: Client<paths>,
  id: string,
  body: AllocationSave & { readonly ok: true },
): Promise<TxnDetail | { readonly code: string }> {
  const sent = await api.PUT("/api/v1/transactions/{txn_id}/allocations", {
    params: { path: { txn_id: id } },
    body: {
      allocations: body.allocations.map((row) => ({ ...row, tags: [...row.tags] })),
      attestation: body.attestation === null ? null : {
        total_count: body.attestation.total_count,
        total_minor: body.attestation.total_minor,
        by_scope: body.attestation.by_scope.map((row) => ({
          scope_id: row.scope_id,
          count: row.count,
          total_minor: row.total_minor,
        })),
      },
    },
  });
  if (!sent.response.ok) {
    return { code: problemCode(sent.data) };
  }
  const detail = readTxnDetail(sent.data);
  if (detail === null) {
    return { code: "invalid_body" };
  }
  return detail;
}

function listQuery(query: string, categoryId: string): { q?: string; limit: number; category_ids?: string[] } {
  const page = query.length === 0 ? { limit: 50 } : { q: query, limit: 50 };
  if (categoryId.length === 0) {
    return page;
  }
  return { ...page, category_ids: [categoryId] };
}

/** The trace, plus whether the deciding rule is already past the override threshold. */
export async function loadExplain(api: Client<paths>, id: string): Promise<ExplainView | { readonly code: string }> {
  const sent = await api.GET("/api/v1/transactions/{txn_id}/explain", { params: { path: { txn_id: id } } });
  if (!sent.response.ok) {
    return { code: problemCode(bodyOf(sent)) };
  }
  const trace = readExplain(bodyOf(sent));
  if (trace === null) {
    return { code: "invalid_body" };
  }
  const lint = await api.GET("/api/v1/rules:lint", { params: { query: { limit: 200 } as never } });
  const findings = lint.response.ok ? readFindings(bodyOf(lint)) : [];
  return { trace, override: ruleWasOverridden(trace.ruleId, findings) };
}

/** Prefill a rule from this line. The rule is not saved. */
export async function prefillRule(api: Client<paths>, id: string): Promise<{ readonly draft: unknown } | { readonly code: string }> {
  const sent = await api.POST("/api/v1/rules/from-transaction/{item_id}", { params: { path: { item_id: id } } });
  if (!sent.response.ok) {
    return { code: problemCode(bodyOf(sent)) };
  }
  return { draft: bodyOf(sent) };
}

function bodyOf(sent: { readonly data?: unknown; readonly error?: unknown }): unknown {
  return sent.error ?? sent.data;
}

function firstProblem(sent: readonly { readonly response: Response; readonly data?: unknown }[]): string | null {
  for (const item of sent) {
    if (!item.response.ok) {
      return problemCode(item.data);
    }
  }
  return null;
}
