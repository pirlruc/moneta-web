import { useCallback, useEffect, useState } from "react";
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
import { refused, type Failure } from "../api/outcome.ts";
import { useAction, useLoad, type Action } from "./remote.ts";
import { Alert, Reloaded, Waiting } from "./Remote.tsx";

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
  if (loaded.value === null) {
    return <Waiting prefix={RUN} failure={loaded.failure} onRetry={loaded.reload} />;
  }
  return (
    <>
      <Reloaded prefix={RUN} load={loaded} />
      <RunForm
        page={loaded.value}
        window={windowOf(path)}
        actions={actions}
        onNavigate={onNavigate}
        onReload={loaded.reload}
      />
    </>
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
  const writing = useAction(page.run.id);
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
      <Notices accounts={page.accounts} failure={writing.failure} stale={stale} outcome={outcome} undo={undo} window={window} actions={actions} onNavigate={onNavigate} />
      <ApplyBar
        open={open}
        stale={stale}
        applied={page.run.status === APPLIED}
        onApply={() => { submit(writing, page, ticks, labels, false, actions, setAsk, setStale, setOutcome, onReload); }}
        onRevert={() => { writing.run(() => actions.revert(page.run.id), (result) => { setUndo(result); onReload(); }); }}
      />
      {ask ? <Attest page={page} ticks={ticks} labels={labels} onCancel={() => { setAsk(false); }} onConfirm={() => { setAsk(false); submit(writing, page, ticks, labels, true, actions, setAsk, setStale, setOutcome, onReload); }} /> : null}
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
  accounts,
  failure,
  stale,
  outcome,
  undo,
  window,
  actions,
  onNavigate,
}: {
  readonly accounts: RunPage["accounts"];
  readonly failure: Failure | null;
  readonly stale: boolean;
  readonly outcome: ApplyOutcome | null;
  readonly undo: { readonly reverted: number; readonly skipped: number } | null;
  readonly window: RunWindow;
  readonly actions: RunActions;
  readonly onNavigate: (path: string) => void;
}) {
  const { t } = useTranslation();
  return (
    <div>
      <Alert testId={`${RUN}-error`} failure={failure} />
      {stale ? <Stale window={window} accounts={accounts} actions={actions} onNavigate={onNavigate} /> : null}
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
  accounts,
  actions,
  onNavigate,
}: {
  readonly window: RunWindow;
  readonly accounts: RunPage["accounts"];
  readonly actions: RunActions;
  readonly onNavigate: (path: string) => void;
}) {
  const { t } = useTranslation();
  const [draft, setDraft] = useState(window);
  const previewing = useAction(JSON.stringify(draft));
  return (
    <form
      data-testid={`${RUN}-stale`}
      onSubmit={(event) => {
        event.preventDefault();
        previewing.run(() => actions.preview(draft), (result) => { onNavigate(runHref(result.id, draft)); });
      }}
    >
      <p>{t("run.stale")}</p>
      <WindowFields value={draft} accounts={accounts} onChange={setDraft} />
      <Alert testId={`${RUN}-again-error`} failure={previewing.failure} />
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

function useRun(actions: RunActions, id: string) {
  const read = useCallback(() => actions.load(id), [actions, id]);
  const loaded = useLoad(id === NONE ? null : read);
  const { value, reload } = loaded;
  useEffect(() => {
    if (value?.run.status !== APPLYING) {
      return undefined;
    }
    const handle = setTimeout(reload, 2000);
    return () => { clearTimeout(handle); };
  }, [value, reload]);
  return loaded;
}

function submit(
  writing: Action,
  page: RunPage,
  ticks: readonly string[],
  labels: boolean,
  confirmed: boolean,
  actions: RunActions,
  setAsk: (ask: boolean) => void,
  setStale: (stale: boolean) => void,
  setOutcome: (outcome: ApplyOutcome | null) => void,
  onReload: () => void,
): void {
  const summary = attestChosen(page.rows, page.scopes, labels, ticks);
  if (summary.kind === "missing") {
    writing.fail(refused(422, "rule_reference_invalid"));
    return;
  }
  if (summary.kind === "ready" && !confirmed) {
    setAsk(true);
    return;
  }
  writing.run(
    () => actions.apply(page.run.id, page.run.hash, {
      accept_label_changes: labels,
      accepted_scope_change_ids: [...ticks],
      attestation: summary.kind === "ready" ? copyAttest(summary.body) : null,
    }),
    (result) => {
      setStale(false);
      setOutcome(result);
      onReload();
    },
    (failure) => { setStale(failure.code === "preview_stale"); },
  );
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
