import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

import type { LedgerActions } from "../api/ledger.ts";
import type { RunActions } from "../api/reclassify.ts";
import { reportValue } from "../app/actions.ts";
import { formatMinor, parseMinor, type Locale } from "../domain/format.ts";
import { parsePercent, reduceSplit, remainder, type SplitState } from "../domain/split.ts";
import { allocationSave } from "../domain/txnDraft.ts";
import { listPath, txnCategory, txnHref, txnId, txnQuery } from "../domain/txnPath.ts";
import {
  labelText,
  splitFrom,
  type TxnCatalog,
  type TxnDetail,
  type TxnPage,
} from "../domain/txnRead.ts";
import { runHref, windowReady, type RunWindow } from "../domain/reclassify.ts";
import { errorText } from "../i18n/messages.ts";
import { MoneyInput } from "./MoneyInput.tsx";
import { WindowFields } from "./RunScreen.tsx";

const IDLE_RUNS: RunActions = {
  preview: () => Promise.resolve({ code: "not_found" }),
  load: () => Promise.resolve({ code: "not_found" }),
  apply: () => Promise.resolve({ code: "not_found" }),
  revert: () => Promise.resolve({ code: "not_found" }),
};

/** Registered lines and the drawer that edits their split. */
export function TxnScreen({
  path,
  actions,
  runs = IDLE_RUNS,
  onNavigate,
}: {
  readonly path: string;
  readonly actions: LedgerActions;
  readonly runs?: RunActions;
  readonly onNavigate: (path: string) => void;
}) {
  const { t, i18n } = useTranslation();
  const locale = i18n.language === "en" ? "en" : "pt-PT";
  const [bundle, setBundle] = useState<{ catalog: TxnCatalog; page: TxnPage } | null>(null);
  const [detail, setDetail] = useState<TxnDetail | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const query = txnQuery(path);
  const categoryId = txnCategory(path);
  const id = txnId(path);
  useEffect(() => {
    let live = true;
    void actions.load(query, categoryId).then((value) => {
      if (!live) {
        return;
      }
      if ("code" in value) {
        setFailure(value.code);
        setBundle(null);
        return;
      }
      setFailure(null);
      setBundle(value);
    });
    return () => {
      live = false;
    };
  }, [actions, query, categoryId, attempt]);
  useEffect(() => {
    if (id === null) {
      return;
    }
    let live = true;
    void actions.detail(id).then((value) => {
      if (live) {
        setDetail("code" in value ? null : value);
        if ("code" in value) {
          setFailure(value.code);
        }
      }
    });
    return () => {
      live = false;
    };
  }, [actions, id, attempt]);
  if (bundle === null) {
    return failure === null ? <p data-testid="txn-loading">{t("txn.loading")}</p> : (
      <ErrorPanel code={failure} onRetry={() => { setAttempt(attempt + 1); setFailure(null); }} />
    );
  }
  if (id === null) {
    return (
      <TxnList
        page={bundle.page}
        catalog={bundle.catalog}
        locale={locale}
        query={query}
        runs={runs}
        onNavigate={onNavigate}
      />
    );
  }
  if (detail === null) {
    return failure === null ? <p data-testid="txn-loading">{t("txn.loading")}</p> : (
      <ErrorPanel code={failure} onRetry={() => { setAttempt(attempt + 1); setFailure(null); }} />
    );
  }
  return (
    <TxnDrawer
      detail={detail}
      catalog={bundle.catalog}
      locale={locale}
      notice={failure}
      onBack={() => { onNavigate(listPath()); }}
      onSave={(body) => {
        void actions.save(id, body).then((value) => {
          if ("code" in value) {
            setFailure(value.code);
            return;
          }
          setFailure(null);
          setDetail(value);
        });
      }}
    />
  );
}

function Reapply({
  catalog,
  runs,
  onNavigate,
}: {
  readonly catalog: TxnCatalog;
  readonly runs: RunActions;
  readonly onNavigate: (path: string) => void;
}) {
  const { t, i18n } = useTranslation();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<RunWindow>({ from: "", to: "", accountId: "", includeManual: false });
  const [failure, setFailure] = useState<string | null>(null);
  if (!open) {
    return <button data-testid="txn-reapply" type="button" onClick={() => { setOpen(true); }}>{t("run.reapply")}</button>;
  }
  return (
    <form
      data-testid="txn-reapply-form"
      onSubmit={(event) => {
        event.preventDefault();
        void preview(runs, draft, onNavigate, setFailure);
      }}
    >
      <WindowFields value={draft} accounts={catalog.accounts} onChange={setDraft} />
      {failure === null ? null : <p data-testid="txn-reapply-error">{errorText(i18n, failure)}</p>}
      <button data-testid="txn-reapply-go" type="submit" disabled={!windowReady(draft)}>{t("run.preview")}</button>
    </form>
  );
}

async function preview(
  runs: RunActions,
  draft: RunWindow,
  onNavigate: (path: string) => void,
  setFailure: (code: string | null) => void,
): Promise<void> {
  if (!windowReady(draft)) {
    return;
  }
  const result = await runs.preview(draft);
  if ("code" in result) {
    setFailure(result.code);
    return;
  }
  onNavigate(runHref(result.id, draft));
}

function ErrorPanel({ code, onRetry }: { readonly code: string; readonly onRetry: () => void }) {
  const { t, i18n } = useTranslation();
  return (
    <section data-testid="txn-error-panel">
      <p data-testid="txn-error">{errorText(i18n, code)}</p>
      <button data-testid="txn-retry" type="button" onClick={onRetry}>{t("txn.retry")}</button>
    </section>
  );
}

function TxnList({
  page,
  catalog,
  locale,
  query,
  runs,
  onNavigate,
}: {
  readonly page: TxnPage;
  readonly catalog: TxnCatalog;
  readonly locale: Locale;
  readonly query: string;
  readonly runs: RunActions;
  readonly onNavigate: (path: string) => void;
}) {
  const { t } = useTranslation();
  const [text, setText] = useState(query);
  return (
    <section data-testid="txn-list">
      <Reapply catalog={catalog} runs={runs} onNavigate={onNavigate} />
      <form
        onSubmit={(event) => {
          event.preventDefault();
          onNavigate(txnHref(text));
        }}
      >
        <label>
          <span>{t("txn.search")}</span>
          <input data-testid="txn-search" value={text} onChange={reportValue(setText)} />
        </label>
      </form>
      {page.items.length === 0 ? (
        <button data-testid="txn-empty" type="button" onClick={() => { onNavigate("/import"); }}>
          {t("txn.empty")}
        </button>
      ) : (
        <table data-testid="txn-table">
          <thead>
            <tr>
              <th>{t("txn.date")}</th>
              <th>{t("txn.account")}</th>
              <th>{t("txn.merchant")}</th>
              <th>{t("txn.amount")}</th>
            </tr>
          </thead>
          <tbody>
            {page.items.map((row) => (
              <tr key={row.id}>
                <td>{row.valueDate}</td>
                <td>{accountName(catalog, row.accountId)}</td>
                <td>{row.merchantKey}</td>
                <td>{formatMinor(row.amountMinor, locale)}</td>
                <td>
                  <button
                    data-testid={`txn-open-${row.id}`}
                    type="button"
                    onClick={() => { onNavigate(`/transactions/${row.id}`); }}
                  >
                    {t("txn.open")}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}

function TxnDrawer({
  detail,
  catalog,
  locale,
  notice,
  onBack,
  onSave,
}: {
  readonly detail: TxnDetail;
  readonly catalog: TxnCatalog;
  readonly locale: Locale;
  readonly notice: string | null;
  readonly onBack: () => void;
  readonly onSave: (body: Parameters<LedgerActions["save"]>[1]) => void;
}) {
  const { t, i18n } = useTranslation();
  const tags = new Map(catalog.tags.map((tag) => [tag.id, tag.name]));
  const [split, setSplit] = useState(() => splitFrom(detail, tags));
  const [confirming, setConfirming] = useState(false);
  useEffect(() => {
    const names = new Map(catalog.tags.map((tag) => [tag.id, tag.name]));
    setSplit(splitFrom(detail, names));
    setConfirming(false);
  }, [detail, catalog]);
  const save = allocationSave(split, splitFrom(detail, tags).rows, catalog.scopes, catalog.categories, catalog.tags);
  return (
    <section data-testid="txn-drawer">
      <button data-testid="txn-back" type="button" onClick={onBack}>{t("txn.back")}</button>
      <p data-testid="txn-description">{detail.description}</p>
      <p data-testid="txn-amount">{formatMinor(detail.amountMinor, locale)}</p>
      <p data-testid="txn-booking">{detail.bookingDate}</p>
      <p data-testid="txn-confirmed">{detail.confirmedAt}</p>
      <p data-testid="txn-links">{String(detail.links.length)}</p>
      <ul data-testid="txn-audit">
        {detail.audit.map((event) => <li key={event.id}>{event.action}</li>)}
      </ul>
      {notice === null ? null : <p data-testid="txn-notice">{errorText(i18n, notice)}</p>}
      <SplitForm
        split={split}
        catalog={catalog}
        locale={locale}
        blocked={save.ok ? null : save.reason}
        confirming={confirming && save.ok && save.attestation !== null}
        onChange={(event) => { setSplit(reduceSplit(split, event)); setConfirming(false); }}
        onSave={() => {
          if (!save.ok) {
            return;
          }
          if (save.attestation !== null && !confirming) {
            setConfirming(true);
            return;
          }
          onSave(save);
        }}
      />
    </section>
  );
}

function SplitForm({
  split,
  catalog,
  locale,
  blocked,
  confirming,
  onChange,
  onSave,
}: {
  readonly split: SplitState;
  readonly catalog: TxnCatalog;
  readonly locale: Locale;
  readonly blocked: "remainder" | "subcategory" | "catalog" | "sign" | null;
  readonly confirming: boolean;
  readonly onChange: (event: Parameters<typeof reduceSplit>[1]) => void;
  readonly onSave: () => void;
}) {
  const { t } = useTranslation();
  const gap = remainder(split.total, split.rows.map((row) => row.amountMinor));
  return (
    <form className="import-form" data-testid="txn-split" onSubmit={(event) => { event.preventDefault(); onSave(); }}>
      <p data-testid="txn-remainder">{t("txn.remainder", { amount: formatMinor(gap, locale) })}</p>
      {blocked === "subcategory" ? <p data-testid="txn-hold">{t("txn.hold")}</p> : null}
      {blocked === "sign" ? <p data-testid="txn-sign">{t("txn.sign")}</p> : null}
      {blocked === "catalog" ? <p data-testid="txn-catalog">{t("txn.catalog")}</p> : null}
      {split.rows.map((row) => (
        <div key={row.key}>
          <MoneyInput
            locale={locale}
            text={formatMinor(row.amountMinor, locale)}
            testId={`txn-amount-${row.key}`}
            onText={(text) => {
              const parsed = parseMinor(text, locale);
              if (parsed.ok) {
                onChange({ type: "amount", key: row.key, amountMinor: parsed.minor });
              }
            }}
          />
          <select
            data-testid={`txn-scope-${row.key}`}
            value={row.scopeId}
            onChange={reportValue((scopeId) => { onChange({ type: "scope", key: row.key, scopeId }); })}
          >
            <option value="">{t("txn.none")}</option>
            {catalog.scopes.map((scope) => (
              <option key={scope.id} value={scope.id}>{labelText(scope.label, locale)}</option>
            ))}
          </select>
          <select
            data-testid={`txn-category-${row.key}`}
            value={row.categoryId}
            onChange={reportValue((categoryId) => { onChange({ type: "category", key: row.key, categoryId }); })}
          >
            <option value="">{t("txn.none")}</option>
            {catalog.categories.map((category) => (
              <option key={category.id} value={category.id}>{labelText(category.label, locale)}</option>
            ))}
          </select>
          {split.mode === "percent" ? (
            <input
              data-testid={`txn-percent-${row.key}`}
              value={String(row.percent)}
              onChange={reportValue((text) => {
                const percent = parsePercent(text);
                if (percent !== null) {
                  onChange({ type: "percent", key: row.key, percent });
                }
              })}
            />
          ) : null}
          <input
            data-testid={`txn-note-${row.key}`}
            value={row.note}
            onChange={reportValue((note) => { onChange({ type: "note", key: row.key, note }); })}
          />
          <button data-testid={`txn-remove-${row.key}`} type="button" onClick={() => { onChange({ type: "remove", key: row.key }); }}>
            {t("txn.remove")}
          </button>
        </div>
      ))}
      <button data-testid="txn-equal" type="button" onClick={() => { onChange({ type: "equal" }); }}>{t("txn.equal")}</button>
      <button data-testid="txn-percent" type="button" onClick={() => { onChange({ type: "percentMode" }); }}>{t("txn.percent")}</button>
      <button data-testid="txn-apply-percent" type="button" onClick={() => { onChange({ type: "applyPercent" }); }}>{t("txn.apply_percent")}</button>
      <button data-testid="txn-add" type="button" onClick={() => { onChange({ type: "add" }); }}>{t("txn.add")}</button>
      {confirming ? (
        <button data-testid="txn-confirm-scope" type="submit">{t("txn.confirm_scope")}</button>
      ) : (
        <button data-testid="txn-save" type="submit" disabled={blocked !== null}>{t("txn.save")}</button>
      )}
    </form>
  );
}

function accountName(catalog: TxnCatalog, id: string): string {
  const found = catalog.accounts.find((account) => account.id === id);
  return found === undefined ? "" : found.name;
}
