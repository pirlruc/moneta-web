import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

import type { ExplainView, LedgerActions } from "../api/ledger.ts";
import { refused, type Failure } from "../api/outcome.ts";
import type { RunActions } from "../api/reclassify.ts";
import { reportValue } from "../app/actions.ts";
import type { ExplainTrace } from "../domain/explain.ts";
import { formatMinor, parseMinor, type Locale } from "../domain/format.ts";
import { holdProposal } from "../domain/workbench.ts";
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
import { MoneyInput } from "./MoneyInput.tsx";
import { useAction, useLoad } from "./remote.ts";
import { Alert, Reloaded, Waiting } from "./Remote.tsx";
import { WindowFields } from "./RunScreen.tsx";

const TXN = "txn";
const REAPPLY_ERROR = "txn-reapply-error";
const NOTICE = "txn-notice";
const EXPLAIN_ERROR = "txn-explain-error";
const EXPLAIN_RETRY = "txn-explain-retry";
const PREFILL_ERROR = "txn-explain-prefill";

const NO_RUNS = () => Promise.resolve(refused(404, "not_found"));

const IDLE_RUNS: RunActions = { preview: NO_RUNS, load: NO_RUNS, apply: NO_RUNS, revert: NO_RUNS };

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
  const { i18n } = useTranslation();
  const locale = i18n.language === "en" ? "en" : "pt-PT";
  const query = txnQuery(path);
  const categoryId = txnCategory(path);
  const id = txnId(path);
  const readList = useCallback(() => actions.load(query, categoryId), [actions, query, categoryId]);
  const listed = useLoad(readList);
  if (listed.value === null) {
    return <Waiting prefix={TXN} failure={listed.failure} onRetry={listed.reload} />;
  }
  return (
    <>
      <Reloaded prefix={TXN} load={listed} />
      {id === null ? (
        <TxnList
          page={listed.value.page}
          catalog={listed.value.catalog}
          locale={locale}
          query={query}
          runs={runs}
          onNavigate={onNavigate}
        />
      ) : (
        <Line id={id} catalog={listed.value.catalog} locale={locale} actions={actions} runs={runs} onNavigate={onNavigate} />
      )}
    </>
  );
}

/** One registered line and why it has its category. */
function Line({
  id,
  catalog,
  locale,
  actions,
  runs,
  onNavigate,
}: {
  readonly id: string;
  readonly catalog: TxnCatalog;
  readonly locale: Locale;
  readonly actions: LedgerActions;
  readonly runs: RunActions;
  readonly onNavigate: (path: string) => void;
}) {
  const readDetail = useCallback(() => actions.detail(id), [actions, id]);
  const readExplain = useCallback(() => actions.explain(id), [actions, id]);
  const detail = useLoad(readDetail);
  const explained = useLoad(readExplain);
  const saving = useAction(id);
  if (detail.value === null) {
    return <Waiting prefix={TXN} failure={detail.failure} onRetry={detail.reload} />;
  }
  return (
    <>
      <Reloaded prefix={TXN} load={detail} />
      <TxnDrawer
        detail={detail.value}
        catalog={catalog}
        locale={locale}
        notice={saving.failure}
        explained={explained.value}
        explainFailure={explained.failure}
        onExplainRetry={explained.reload}
        runs={runs}
        onBack={() => { onNavigate(listPath()); }}
        onNavigate={onNavigate}
        onCreate={openNew(onNavigate)}
        onPrefill={actions.prefill}
        onSave={(body) => { saving.run(() => actions.save(id, body), detail.replace); }}
      />
    </>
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
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<RunWindow>({ from: "", to: "", accountId: "", includeManual: false });
  const previewing = useAction(JSON.stringify(draft));
  if (!open) {
    return <button data-testid="txn-reapply" type="button" onClick={() => { setOpen(true); }}>{t("run.reapply")}</button>;
  }
  return (
    <form
      data-testid="txn-reapply-form"
      onSubmit={(event) => {
        event.preventDefault();
        if (windowReady(draft)) {
          previewing.run(() => runs.preview(draft), (result) => { onNavigate(runHref(result.id, draft)); });
        }
      }}
    >
      <WindowFields value={draft} accounts={catalog.accounts} onChange={setDraft} />
      <Alert testId={REAPPLY_ERROR} failure={previewing.failure} />
      <button data-testid="txn-reapply-go" type="submit" disabled={!windowReady(draft)}>{t("run.preview")}</button>
    </form>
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
              <th>{t("txn.detail")}</th>
            </tr>
          </thead>
          <tbody>
            {page.items.map((row) => (
              <tr key={row.id}>
                <td><time>{row.valueDate}</time></td>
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
  explained,
  explainFailure,
  onExplainRetry,
  runs,
  onBack,
  onNavigate,
  onCreate,
  onPrefill,
  onSave,
}: {
  readonly detail: TxnDetail;
  readonly catalog: TxnCatalog;
  readonly locale: Locale;
  readonly notice: Failure | null;
  readonly explained: ExplainView | null;
  readonly explainFailure: Failure | null;
  readonly onExplainRetry: () => void;
  readonly runs: RunActions;
  readonly onBack: () => void;
  readonly onNavigate: (path: string) => void;
  readonly onCreate: (draft: unknown) => void;
  readonly onPrefill: LedgerActions["prefill"];
  readonly onSave: (body: Parameters<LedgerActions["save"]>[1]) => void;
}) {
  const { t } = useTranslation();
  const tags = new Map(catalog.tags.map((tag) => [tag.id, tag.name]));
  const [split, setSplit] = useState(() => splitFrom(detail, tags));
  const [confirming, setConfirming] = useState(false);
  const prefill = useAction(detail.id);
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
      <Alert testId={NOTICE} failure={notice} />
      <ExplainPanel
        detail={detail}
        explained={explained}
        failure={explainFailure}
        onRetry={onExplainRetry}
        prefillFailure={prefill.failure}
        catalog={catalog}
        runs={runs}
        onNavigate={onNavigate}
        onCreate={() => {
          prefill.run(() => onPrefill(detail.id), (value) => { onCreate(value.draft); });
        }}
      />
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
  readonly blocked: "remainder" | "subcategory" | "catalog" | "sign" | "percent" | null;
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
      {blocked === "percent" ? <p data-testid="txn-unapplied">{t("txn.unapplied")}</p> : null}
      {blocked === "catalog" ? <p data-testid="txn-catalog">{t("txn.catalog")}</p> : null}
      {split.rows.map((row) => (
        <div key={row.key}>
          <label>
            <span>{t("txn.amount")}</span>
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
          </label>
          <label>
            <span>{t("txn.scope")}</span>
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
          </label>
          <label>
            <span>{t("txn.category")}</span>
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
          </label>
          {split.mode === "percent" ? (
            <label>
              <span>{t("txn.share")}</span>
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
            </label>
          ) : null}
          <label>
            <span>{t("txn.note")}</span>
            <input
              data-testid={`txn-note-${row.key}`}
              value={row.note}
              onChange={reportValue((note) => { onChange({ type: "note", key: row.key, note }); })}
            />
          </label>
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

const NEW_RULE = "/rules/new";

function openNew(onNavigate: (path: string) => void): (draft: unknown) => void {
  return (draft) => {
    holdProposal(draft);
    onNavigate(NEW_RULE);
  };
}

function ExplainPanel({
  detail,
  explained,
  failure,
  onRetry,
  prefillFailure,
  catalog,
  runs,
  onNavigate,
  onCreate,
}: {
  readonly detail: TxnDetail;
  readonly explained: ExplainView | null;
  readonly failure: Failure | null;
  readonly onRetry: () => void;
  readonly prefillFailure: Failure | null;
  readonly catalog: TxnCatalog;
  readonly runs: RunActions;
  readonly onNavigate: (path: string) => void;
  readonly onCreate: () => void;
}) {
  const { t } = useTranslation();
  if (explained === null) {
    return (
      <section data-testid="txn-explain">
        <h2>{t("txn.why")}</h2>
        {failure === null ? <p data-testid="txn-explain-loading">{t("txn.explain_loading")}</p> : null}
        <Alert testId={EXPLAIN_ERROR} retryTestId={EXPLAIN_RETRY} failure={failure} onRetry={onRetry} />
        <Alert testId={PREFILL_ERROR} failure={prefillFailure} />
        <button data-testid="txn-create-rule" type="button" onClick={onCreate}>{t("txn.create_rule")}</button>
      </section>
    );
  }
  return (
    <ExplainBody
      detail={detail}
      explained={explained}
      prefillFailure={prefillFailure}
      catalog={catalog}
      runs={runs}
      onNavigate={onNavigate}
      onCreate={onCreate}
    />
  );
}

function ExplainBody({
  detail,
  explained,
  prefillFailure,
  catalog,
  runs,
  onNavigate,
  onCreate,
}: {
  readonly detail: TxnDetail;
  readonly explained: ExplainView;
  readonly prefillFailure: Failure | null;
  readonly catalog: TxnCatalog;
  readonly runs: RunActions;
  readonly onNavigate: (path: string) => void;
  readonly onCreate: () => void;
}) {
  const { t } = useTranslation();
  const trace = explained.trace;
  const fromRule = detail.allocations.some((part) => part.source === "rule");
  return (
    <section data-testid="txn-explain">
      <h2>{t("txn.why")}</h2>
      <p data-testid="txn-explain-step">{t(stepKey(trace.step))}</p>
      <RuleLink trace={trace} onNavigate={onNavigate} />
      <p data-testid="txn-explain-matched">{t("txn.matched", { count: trace.matched })}</p>
      <p data-testid="txn-explain-failed">{trace.failed.join(" ")}</p>
      <TagLinks ids={trace.tagRuleIds} onNavigate={onNavigate} />
      <HistoryLine trace={trace} />
      <ModelLine trace={trace} />
      <InactiveList rows={trace.inactive} />
      {trace.stale ? <StaleNotice catalog={catalog} runs={runs} onNavigate={onNavigate} /> : null}
      {trace.actionType === "" ? null : <p data-testid="txn-explain-action">{t("txn.action", { type: trace.actionType })}</p>}
      {explained.override && fromRule ? <p data-testid="txn-explain-override">{t("txn.override")}</p> : null}
      <Alert testId={PREFILL_ERROR} failure={prefillFailure} />
      <button data-testid="txn-create-rule" type="button" onClick={onCreate}>{t("txn.create_rule")}</button>
    </section>
  );
}

function StaleNotice({
  catalog,
  runs,
  onNavigate,
}: {
  readonly catalog: TxnCatalog;
  readonly runs: RunActions;
  readonly onNavigate: (path: string) => void;
}) {
  const { t } = useTranslation();
  return (
    <>
      <p data-testid="txn-explain-stale">{t("txn.stale")}</p>
      <Reapply catalog={catalog} runs={runs} onNavigate={onNavigate} />
    </>
  );
}

function stepKey(step: string): "txn.step_linker" | "txn.step_rule" | "txn.step_none" {
  if (step === "linker") {
    return "txn.step_linker";
  }
  if (step === "rule") {
    return "txn.step_rule";
  }
  return "txn.step_none";
}

function RuleLink({ trace, onNavigate }: { readonly trace: ExplainTrace; readonly onNavigate: (path: string) => void }) {
  const { t } = useTranslation();
  const id = trace.ruleId;
  if (id === null) {
    return trace.linker === "" ? null : <p data-testid="txn-explain-linker">{trace.linker}</p>;
  }
  const version = trace.version ?? 0;
  return (
    <button data-testid="txn-explain-rule" type="button" onClick={() => { onNavigate(`/rules/${id}`); }}>
      {t("txn.version", { version })}
    </button>
  );
}

function TagLinks({ ids, onNavigate }: { readonly ids: readonly string[]; readonly onNavigate: (path: string) => void }) {
  return (
    <ul data-testid="txn-explain-tags">
      {ids.map((id) => (
        <li key={id}>
          <button data-testid={`txn-explain-tag-${id}`} type="button" onClick={() => { onNavigate(`/rules/${id}`); }}>{id}</button>
        </li>
      ))}
    </ul>
  );
}

function HistoryLine({ trace }: { readonly trace: ExplainTrace }) {
  const { t } = useTranslation();
  if (trace.historyCount === null || trace.historyShare === null) {
    return null;
  }
  return <p data-testid="txn-explain-history">{t("txn.history", { count: trace.historyCount, share: trace.historyShare })}</p>;
}

function ModelLine({ trace }: { readonly trace: ExplainTrace }) {
  const ranks = [...trace.scopes, ...trace.labels];
  if (ranks.length === 0) {
    return null;
  }
  return (
    <ul data-testid="txn-explain-model">
      {ranks.map((rank) => <li key={`${rank.code}-${String(rank.percent)}`}>{`${rank.code} ${String(rank.percent)}`}</li>)}
    </ul>
  );
}

function InactiveList({ rows }: { readonly rows: ExplainTrace["inactive"] }) {
  const { t } = useTranslation();
  if (rows.length === 0) {
    return null;
  }
  return (
    <ul data-testid="txn-explain-inactive">
      {rows.map((row) => (
        <li key={row.id}>{row.archived ? t("txn.archived", { name: row.name }) : row.name}</li>
      ))}
    </ul>
  );
}

function accountName(catalog: TxnCatalog, id: string): string {
  const found = catalog.accounts.find((account) => account.id === id);
  return found === undefined ? "" : found.name;
}
