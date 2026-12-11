import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

import type { ApplyOutcome, RunActions, RunPage } from "../api/reclassify.ts";
import { formatMinor, type Locale } from "../domain/format.ts";
import {
  attestChosen,
  labelRows,
  runHref,
  runId,
  scopeRows,
  windowOf,
  windowReady,
  type DiffRow,
  type Part,
  type RunWindow,
} from "../domain/reclassify.ts";
import { errorText } from "../i18n/messages.ts";

const RUN = "run";
const NONE = "";
const APPLIED = "applied";
const APPLYING = "applying";
const PREVIEWED = "previewed";

/** A stored preview. Applying it changes registered lines. It does not register an import. */
export function RunScreen({
  path,
  actions,
  onNavigate,
}: {
  readonly path: string;
  readonly actions: RunActions;
  readonly onNavigate: (path: string) => void;
}) {
  const id = runId(path) ?? NONE;
  const loaded = useRun(actions, id);
  if (id === NONE) {
    return null;
  }
  if (loaded.page === null) {
    return <Wait failure={loaded.failure} onRetry={loaded.reload} />;
  }
  return (
    <RunForm
      page={loaded.page}
      window={windowOf(path)}
      actions={actions}
      onNavigate={onNavigate}
      onReload={loaded.reload}
    />
  );
}

function RunForm({
  page,
  window,
  actions,
  onNavigate,
  onReload,
}: {
  readonly page: RunPage;
  readonly window: RunWindow;
  readonly actions: RunActions;
  readonly onNavigate: (path: string) => void;
  readonly onReload: () => void;
}) {
  const { t, i18n } = useTranslation();
  const locale = i18n.language === "en" ? "en" : "pt-PT";
  const [ticks, setTicks] = useState<readonly string[]>([]);
  const [labels, setLabels] = useState(false);
  const [typed, setTyped] = useState("");
  const [ask, setAsk] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const [stale, setStale] = useState(false);
  const [outcome, setOutcome] = useState<ApplyOutcome | null>(null);
  const [undo, setUndo] = useState<{ readonly reverted: number; readonly skipped: number } | null>(null);
  const scopes = scopeRows(page.rows);
  const labelsRows = labelRows(page.rows);
  const manualOk = !window.includeManual || typed === String(page.run.wouldChange);
  const open = page.run.status === PREVIEWED && page.complete && manualOk && (ticks.length > 0 || labels);
  return (
    <section data-testid={`${RUN}-page`}>
      <p>{t("run.note")}</p>
      <Counts page={page} />
      <p data-testid={`${RUN}-status`}>{t(statusKey(page.run.status))}</p>
      <DiffList title={t("run.scope_section")} rows={scopes} locale={locale} ticked={ticks} onTick={(id) => { setTicks(toggle(ticks, id)); }} />
      <label>
        {t("run.accept_all")}
        <input data-testid={`${RUN}-labels`} type="checkbox" checked={labels} onChange={(event) => { setLabels(event.currentTarget.checked); }} />
      </label>
      <DiffList title={t("run.label_section")} rows={labelsRows} locale={locale} ticked={[]} onTick={() => undefined} />
      <ManualGate include={window.includeManual} typed={typed} onType={setTyped} />
      <Notices failure={failure} stale={stale} outcome={outcome} undo={undo} window={window} actions={actions} onNavigate={onNavigate} />
      <ApplyBar
        open={open}
        stale={stale}
        applied={page.run.status === APPLIED}
        onApply={() => { void submit(page, ticks, labels, false, actions, setAsk, setFailure, setStale, setOutcome, onReload); }}
        onRevert={() => { void undoRun(actions, page.run.id, setFailure, setUndo, onReload); }}
      />
      {ask ? <Attest page={page} ticks={ticks} labels={labels} onCancel={() => { setAsk(false); }} onConfirm={() => { setAsk(false); void submit(page, ticks, labels, true, actions, setAsk, setFailure, setStale, setOutcome, onReload); }} /> : null}
    </section>
  );
}

function ManualGate({ include, typed, onType }: { readonly include: boolean; readonly typed: string; readonly onType: (value: string) => void }) {
  const { t } = useTranslation();
  if (!include) {
    return null;
  }
  return (
    <label>
      {t("run.typed")}
      <input data-testid={`${RUN}-typed`} value={typed} onChange={(event) => { onType(event.currentTarget.value); }} />
    </label>
  );
}

function Notices({
  failure,
  stale,
  outcome,
  undo,
  window,
  actions,
  onNavigate,
}: {
  readonly failure: string | null;
  readonly stale: boolean;
  readonly outcome: ApplyOutcome | null;
  readonly undo: { readonly reverted: number; readonly skipped: number } | null;
  readonly window: RunWindow;
  readonly actions: RunActions;
  readonly onNavigate: (path: string) => void;
}) {
  const { t, i18n } = useTranslation();
  return (
    <div>
      {failure === null ? null : <p data-testid={`${RUN}-error`}>{errorText(i18n, failure)}</p>}
      {stale ? <Stale window={window} actions={actions} onNavigate={onNavigate} /> : null}
      {outcome === null ? null : <p data-testid={`${RUN}-written`}>{t("run.written", { count: outcome.written })}</p>}
      {undo === null ? null : <p data-testid={`${RUN}-reverted`}>{t("run.reverted_count", { restored: undo.reverted, skipped: undo.skipped })}</p>}
    </div>
  );
}

function ApplyBar({
  open,
  stale,
  applied,
  onApply,
  onRevert,
}: {
  readonly open: boolean;
  readonly stale: boolean;
  readonly applied: boolean;
  readonly onApply: () => void;
  readonly onRevert: () => void;
}) {
  const { t } = useTranslation();
  return (
    <div>
      <button data-testid={`${RUN}-apply`} type="button" disabled={!open || stale} onClick={onApply}>{t("run.apply")}</button>
      {applied ? <button data-testid={`${RUN}-revert`} type="button" onClick={onRevert}>{t("run.revert")}</button> : null}
    </div>
  );
}

function Counts({ page }: { readonly page: RunPage }) {
  const { t } = useTranslation();
  return (
    <ul data-testid={`${RUN}-counts`}>
      <li data-testid={`${RUN}-would`}>{t("run.would_change", { count: page.run.wouldChange })}</li>
      <li data-testid={`${RUN}-scopes`}>{t("run.scope_changes", { count: page.run.scopeChanges })}</li>
      <li data-testid={`${RUN}-same`}>{t("run.unchanged", { count: page.run.unchanged })}</li>
      <li data-testid={`${RUN}-manual`}>{t("run.skipped_manual", { count: page.run.skippedManual })}</li>
      <li data-testid={`${RUN}-linked`}>{t("run.skipped_linked", { count: page.run.skippedLinked })}</li>
    </ul>
  );
}

function DiffList({
  title,
  rows,
  locale,
  ticked,
  onTick,
}: {
  readonly title: string;
  readonly rows: readonly DiffRow[];
  readonly locale: Locale;
  readonly ticked: readonly string[];
  readonly onTick: (id: string) => void;
}) {
  return (
    <section>
      <h2>{title}</h2>
      {rows.map((row) => (
        <article key={row.txnId} data-testid={`${RUN}-row-${row.txnId}`}>
          {row.scopeChange ? (
            <input data-testid={`${RUN}-tick-${row.txnId}`} type="checkbox" checked={ticked.includes(row.txnId)} onChange={() => { onTick(row.txnId); }} />
          ) : null}
          <p data-testid={`${RUN}-before-${row.txnId}`}>{partsText(row.before, locale)}</p>
          <p data-testid={`${RUN}-after-${row.txnId}`}>{partsText(row.after, locale)}</p>
        </article>
      ))}
    </section>
  );
}

function Attest({
  page,
  ticks,
  labels,
  onCancel,
  onConfirm,
}: {
  readonly page: RunPage;
  readonly ticks: readonly string[];
  readonly labels: boolean;
  readonly onCancel: () => void;
  readonly onConfirm: () => void;
}) {
  const { t } = useTranslation();
  const summary = attestChosen(page.rows, page.scopes, labels, ticks);
  return (
    <section data-testid={`${RUN}-attest`}>
      <p>{t("run.confirm_scope")}</p>
      {summary.kind === "ready" ? summary.body.by_scope.map((row) => (
        <p key={row.scope_id} data-testid={`${RUN}-attest-${row.scope_id}`}>{t("run.scope_total", { count: row.count, amount: row.total_minor })}</p>
      )) : null}
      <button data-testid={`${RUN}-confirm`} type="button" onClick={onConfirm}>{t("run.confirm")}</button>
      <button data-testid={`${RUN}-cancel`} type="button" onClick={onCancel}>{t("rule.cancel")}</button>
    </section>
  );
}

function Stale({
  window,
  actions,
  onNavigate,
}: {
  readonly window: RunWindow;
  readonly actions: RunActions;
  readonly onNavigate: (path: string) => void;
}) {
  const { t, i18n } = useTranslation();
  const [draft, setDraft] = useState(window);
  const [failure, setFailure] = useState<string | null>(null);
  return (
    <form
      data-testid={`${RUN}-stale`}
      onSubmit={(event) => {
        event.preventDefault();
        void again(actions, draft, onNavigate, setFailure);
      }}
    >
      <p>{t("run.stale")}</p>
      <WindowFields value={draft} accounts={[]} onChange={setDraft} />
      {failure === null ? null : <p data-testid={`${RUN}-again-error`}>{errorText(i18n, failure)}</p>}
      <button data-testid={`${RUN}-again`} type="submit" disabled={!windowReady(draft)}>{t("run.again")}</button>
    </form>
  );
}

export function WindowFields({
  value,
  accounts,
  onChange,
}: {
  readonly value: RunWindow;
  readonly accounts: readonly { readonly id: string; readonly name: string }[];
  readonly onChange: (value: RunWindow) => void;
}) {
  const { t } = useTranslation();
  return (
    <div>
      <label>
        {t("set.from")}
        <input data-testid={`${RUN}-from`} type="date" value={value.from} onChange={(event) => { onChange({ ...value, from: event.currentTarget.value }); }} />
      </label>
      <label>
        {t("set.to")}
        <input data-testid={`${RUN}-to`} type="date" value={value.to} onChange={(event) => { onChange({ ...value, to: event.currentTarget.value }); }} />
      </label>
      <label>
        {t("txn.account")}
        <select data-testid={`${RUN}-account`} value={value.accountId} onChange={(event) => { onChange({ ...value, accountId: event.currentTarget.value }); }}>
          <option value={NONE}>{t("txn.none")}</option>
          {accounts.map((account) => <option key={account.id} value={account.id}>{account.name}</option>)}
        </select>
      </label>
      <label>
        {t("run.manual")}
        <input data-testid={`${RUN}-manual`} type="checkbox" checked={value.includeManual} onChange={(event) => { onChange({ ...value, includeManual: event.currentTarget.checked }); }} />
      </label>
      {value.includeManual ? <p data-testid={`${RUN}-manual-note`}>{t("run.manual_note")}</p> : null}
    </div>
  );
}

function Wait({ failure, onRetry }: { readonly failure: string | null; readonly onRetry: () => void }) {
  const { t, i18n } = useTranslation();
  if (failure !== null) {
    return (
      <section data-testid={`${RUN}-error-panel`}>
        <p data-testid={`${RUN}-error`}>{errorText(i18n, failure)}</p>
        <button data-testid={`${RUN}-retry`} type="button" onClick={onRetry}>{t("dash.retry")}</button>
      </section>
    );
  }
  return <p data-testid={`${RUN}-loading`}>{t("dash.loading")}</p>;
}

function useRun(actions: RunActions, id: string): { readonly page: RunPage | null; readonly failure: string | null; readonly reload: () => void } {
  const [page, setPage] = useState<RunPage | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [pulse, setPulse] = useState(0);
  useEffect(() => {
    if (id === NONE) {
      return undefined;
    }
    let live = true;
    void actions.load(id).then((result) => {
      if (!live) {
        return;
      }
      if ("code" in result) {
        setFailure(result.code);
        setPage(null);
        return;
      }
      setFailure(null);
      setPage(result);
    });
    return () => {
      live = false;
    };
  }, [actions, id, pulse]);
  useEffect(() => {
    if (page?.run.status !== APPLYING) {
      return undefined;
    }
    const handle = setTimeout(() => { setPulse((value) => value + 1); }, 2000);
    return () => { clearTimeout(handle); };
  }, [page]);
  return { page, failure, reload: () => { setPulse((value) => value + 1); } };
}

async function submit(
  page: RunPage,
  ticks: readonly string[],
  labels: boolean,
  confirmed: boolean,
  actions: RunActions,
  setAsk: (ask: boolean) => void,
  setFailure: (code: string | null) => void,
  setStale: (stale: boolean) => void,
  setOutcome: (outcome: ApplyOutcome | null) => void,
  onReload: () => void,
): Promise<void> {
  const summary = attestChosen(page.rows, page.scopes, labels, ticks);
  if (summary.kind === "missing") {
    setFailure("rule_reference_invalid");
    return;
  }
  if (summary.kind === "ready" && !confirmed) {
    setAsk(true);
    return;
  }
  const result = await actions.apply(page.run.id, page.run.hash, {
    accept_label_changes: labels,
    accepted_scope_change_ids: [...ticks],
    attestation: summary.kind === "ready" ? copyAttest(summary.body) : null,
  });
  if ("code" in result) {
    setFailure(result.code);
    setStale(result.code === "preview_stale");
    return;
  }
  setFailure(null);
  setStale(false);
  setOutcome(result);
  onReload();
}

async function undoRun(
  actions: RunActions,
  id: string,
  setFailure: (code: string | null) => void,
  setUndo: (undo: { readonly reverted: number; readonly skipped: number } | null) => void,
  onReload: () => void,
): Promise<void> {
  const result = await actions.revert(id);
  if ("code" in result) {
    setFailure(result.code);
    return;
  }
  setFailure(null);
  setUndo(result);
  onReload();
}

async function again(
  actions: RunActions,
  draft: RunWindow,
  onNavigate: (path: string) => void,
  setFailure: (code: string | null) => void,
): Promise<void> {
  const result = await actions.preview(draft);
  if ("code" in result) {
    setFailure(result.code);
    return;
  }
  onNavigate(runHref(result.id, draft));
}

function copyAttest(body: { readonly by_scope: readonly { readonly scope_id: string; readonly count: number; readonly total_minor: number }[]; readonly total_count: number; readonly total_minor: number }) {
  return {
    by_scope: body.by_scope.map((row) => ({ scope_id: row.scope_id, count: row.count, total_minor: row.total_minor })),
    total_count: body.total_count,
    total_minor: body.total_minor,
  };
}

function partsText(parts: readonly Part[], locale: Locale): string {
  return parts.map((part) => `${part.scope} ${part.category} ${formatMinor(part.amount, locale)}`).join(" · ");
}

function toggle(ids: readonly string[], id: string): readonly string[] {
  return ids.includes(id) ? ids.filter((item) => item !== id) : [...ids, id];
}

function statusKey(status: string): "run.previewed" | "run.applying" | "run.applied" | "run.stale_status" | "run.reverted" | "run.other" {
  if (status === APPLYING) {
    return "run.applying";
  }
  if (status === APPLIED) {
    return "run.applied";
  }
  if (status === "stale") {
    return "run.stale_status";
  }
  if (status === "reverted") {
    return "run.reverted";
  }
  if (status === PREVIEWED) {
    return "run.previewed";
  }
  return "run.other";
}
