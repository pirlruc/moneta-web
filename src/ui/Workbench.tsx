import { useEffect, useState, type ChangeEvent, type MouseEvent } from "react";
import { useTranslation } from "react-i18next";

import type { BenchActions } from "../api/workbench.ts";
import {
  exportName,
  dayOf,
  findingKey,
  grouped,
  holdProposal,
  readDocument,
  sharePercent,
  signKey,
  workbenchOf,
  type Alias,
  type BenchPage,
  type Finding,
  type ImportPlan,
  type Suggestion,
} from "../domain/workbench.ts";
import { errorText } from "../i18n/messages.ts";

const BENCH = "bench";
const SKIP = "skip";
const REPLACE = "replace";
const RENAME = "rename";
const JSON_TYPE = "application/json";

/** Suggestions, diagnostics, merchants, and portability. None of these register a line. */
export function Workbench({
  path,
  actions,
  onNavigate,
}: {
  readonly path: string;
  readonly actions: BenchActions;
  readonly onNavigate: (path: string) => void;
}) {
  const page = workbenchOf(path);
  if (page === null) {
    return null;
  }
  return (
    <div data-testid={`${BENCH}-page`}>
      <BenchNav onNavigate={onNavigate} />
      <Panel page={page} actions={actions} onNavigate={onNavigate} />
    </div>
  );
}

export function BenchNav({ onNavigate }: { readonly onNavigate: (path: string) => void }) {
  const { t } = useTranslation();
  return (
    <nav>
      <a data-testid={`${BENCH}-suggestions`} href="/rules/suggestions" onClick={open(onNavigate, "/rules/suggestions")}>{t("bench.suggestions")}</a>
      <a data-testid={`${BENCH}-diagnostics`} href="/rules/diagnostics" onClick={open(onNavigate, "/rules/diagnostics")}>{t("bench.diagnostics")}</a>
      <a data-testid={`${BENCH}-merchants`} href="/rules/merchants" onClick={open(onNavigate, "/rules/merchants")}>{t("bench.merchants")}</a>
      <a data-testid={`${BENCH}-exchange`} href="/rules/exchange" onClick={open(onNavigate, "/rules/exchange")}>{t("bench.exchange")}</a>
    </nav>
  );
}

function Panel({ page, actions, onNavigate }: { readonly page: BenchPage; readonly actions: BenchActions; readonly onNavigate: (path: string) => void }) {
  if (page === "suggestions") {
    return <Suggestions actions={actions} onNavigate={onNavigate} />;
  }
  if (page === "diagnostics") {
    return <Diagnostics actions={actions} onNavigate={onNavigate} />;
  }
  if (page === "merchants") {
    return <Merchants actions={actions} />;
  }
  return <Exchange actions={actions} />;
}

function Suggestions({ actions, onNavigate }: { readonly actions: BenchActions; readonly onNavigate: (path: string) => void }) {
  const { t } = useTranslation();
  const [nonce, setNonce] = useState(0);
  const loaded = usePage(actions.suggestions, nonce);
  if (loaded.page === null) {
    return <Wait failure={loaded.failure} onRetry={() => { setNonce((value) => value + 1); }} />;
  }
  return (
    <section>
      {loaded.page.items.length === 0 ? <p data-testid={`${BENCH}-empty`}>{t("bench.empty")}</p> : null}
      <ul>
        {loaded.page.items.map((item) => (
          <SuggestionRow key={item.id} item={item} actions={actions} onNavigate={onNavigate} onChanged={() => { setNonce((value) => value + 1); }} />
        ))}
      </ul>
    </section>
  );
}

function SuggestionRow({
  item,
  actions,
  onNavigate,
  onChanged,
}: {
  readonly item: Suggestion;
  readonly actions: BenchActions;
  readonly onNavigate: (path: string) => void;
  readonly onChanged: () => void;
}) {
  const { t } = useTranslation();
  return (
    <li data-testid={`${BENCH}-suggestion-${item.id}`}>
      <p>{item.merchant}</p>
      <p>{t(signKey(item.sign))}</p>
      <p>{t("bench.support", { count: item.support, share: sharePercent(item.shareBp) })}</p>
      <button data-testid={`${BENCH}-accept-${item.id}`} type="button" onClick={() => { void accept(actions, item.id, onNavigate); }}>{t("bench.accept")}</button>
      <button data-testid={`${BENCH}-snooze-${item.id}`} type="button" onClick={() => { void dismiss(actions, item.id, true, onChanged); }}>{t("bench.snooze")}</button>
      <button data-testid={`${BENCH}-never-${item.id}`} type="button" onClick={() => { void dismiss(actions, item.id, false, onChanged); }}>{t("bench.never")}</button>
    </li>
  );
}

function Diagnostics({ actions, onNavigate }: { readonly actions: BenchActions; readonly onNavigate: (path: string) => void }) {
  const { t } = useTranslation();
  const [nonce, setNonce] = useState(0);
  const [job, setJob] = useState("");
  const loaded = usePage(actions.findings, nonce);
  if (loaded.page === null) {
    return <Wait failure={loaded.failure} onRetry={() => { setNonce((value) => value + 1); }} />;
  }
  return (
    <section>
      <button data-testid={`${BENCH}-lint`} type="button" onClick={() => { void queue(actions, setJob); }}>{t("bench.run")}</button>
      {job === "" ? null : <p data-testid={`${BENCH}-job`}>{t("bench.queued", { id: job })}</p>}
      {grouped(loaded.page.items).map((group) => (
        <FindingGroup key={group.code} code={group.code} items={group.items} onNavigate={onNavigate} />
      ))}
    </section>
  );
}

function FindingGroup({ code, items, onNavigate }: { readonly code: string; readonly items: readonly Finding[]; readonly onNavigate: (path: string) => void }) {
  const { t } = useTranslation();
  return (
    <section data-testid={`${BENCH}-code-${code}`}>
      <p>{t(findingKey(code))}</p>
      {items.map((item) => (
        <a key={item.id} data-testid={`${BENCH}-rule-${item.ruleId}`} href={`/rules/${item.ruleId}`} onClick={open(onNavigate, `/rules/${item.ruleId}`)}>{t("bench.finding")}</a>
      ))}
    </section>
  );
}

function Merchants({ actions }: { readonly actions: BenchActions }) {
  const { t } = useTranslation();
  const [nonce, setNonce] = useState(0);
  const loaded = usePage(actions.aliases, nonce);
  if (loaded.page === null) {
    return <Wait failure={loaded.failure} onRetry={() => { setNonce((value) => value + 1); }} />;
  }
  return (
    <section>
      <p>{t("bench.alias_note")}</p>
      <AliasForm actions={actions} onChanged={() => { setNonce((value) => value + 1); }} />
      <ul>
        {loaded.page.items.map((item) => <AliasRow key={item.id} item={item} actions={actions} onChanged={() => { setNonce((value) => value + 1); }} />)}
      </ul>
    </section>
  );
}

function AliasForm({ actions, onChanged }: { readonly actions: BenchActions; readonly onChanged: () => void }) {
  const { t } = useTranslation();
  const [pattern, setPattern] = useState("");
  const [canonical, setCanonical] = useState("");
  const [priority, setPriority] = useState("0");
  const [regex, setRegex] = useState(false);
  return (
    <form data-testid={`${BENCH}-alias-form`} onSubmit={(event) => { event.preventDefault(); void addAlias(actions, pattern, canonical, priority, regex, onChanged); }}>
      <label>
        {t("bench.pattern")}
        <input data-testid={`${BENCH}-pattern`} value={pattern} onChange={(event) => { setPattern(event.currentTarget.value); }} />
      </label>
      <label>
        {t("bench.canonical")}
        <input data-testid={`${BENCH}-canonical`} value={canonical} onChange={(event) => { setCanonical(event.currentTarget.value); }} />
      </label>
      <label>
        {t("bench.priority")}
        <input data-testid={`${BENCH}-priority`} value={priority} onChange={(event) => { setPriority(event.currentTarget.value); }} />
      </label>
      <label>
        {t("bench.regex")}
        <input data-testid={`${BENCH}-regex`} type="checkbox" checked={regex} onChange={(event) => { setRegex(event.currentTarget.checked); }} />
      </label>
      <button data-testid={`${BENCH}-add`} type="submit">{t("bench.add")}</button>
    </form>
  );
}

function AliasRow({ item, actions, onChanged }: { readonly item: Alias; readonly actions: BenchActions; readonly onChanged: () => void }) {
  const { t } = useTranslation();
  return (
    <li data-testid={`${BENCH}-alias-${item.id}`}>
      <p>{item.pattern}</p>
      <p>{item.canonical}</p>
      <button data-testid={`${BENCH}-remove-${item.id}`} type="button" onClick={() => { void removeAlias(actions, item.id, onChanged); }}>{t("bench.remove")}</button>
    </li>
  );
}

function Exchange({ actions }: { readonly actions: BenchActions }) {
  const { t, i18n } = useTranslation();
  const [name, setName] = useState("");
  const [plan, setPlan] = useState<ImportPlan | null>(null);
  const [conflict, setConflict] = useState<"skip" | "replace" | "rename">(SKIP);
  const [failure, setFailure] = useState<string | null>(null);
  const [file, setFile] = useState<RuleText | null>(null);
  return (
    <section>
      <p data-testid={`${BENCH}-warning`}>{t("bench.warning")}</p>
      <p>{t("bench.import_note")}</p>
      <button data-testid={`${BENCH}-download`} type="button" onClick={() => { void download(actions, setName, setFailure); }}>{t("bench.download")}</button>
      {name === "" ? null : <p data-testid={`${BENCH}-file`}>{name}</p>}
      <label>
        {t("bench.name_conflict")}
      <select data-testid={`${BENCH}-conflict`} value={conflict} onChange={(event) => { setConflict(choice(event.currentTarget.value)); }}>
        <option value={SKIP}>{t("bench.skip")}</option>
        <option value={REPLACE}>{t("bench.replace")}</option>
        <option value={RENAME}>{t("bench.rename")}</option>
      </select>
      </label>
      <label>
        {t("bench.upload")}
        <input data-testid={`${BENCH}-upload`} type="file" accept={JSON_TYPE} onChange={(event) => { void picked(event, actions, conflict, setFile, setPlan, setFailure); }} />
      </label>
      {plan === null ? null : <PlanView plan={plan} />}
      <button data-testid={`${BENCH}-apply`} type="button" disabled={file === null || plan === null || plan.errors.length > 0} onClick={() => { void applyFile(actions, file, conflict, setPlan, setFailure); }}>{t("bench.apply")}</button>
      {failure === null ? null : <p data-testid={`${BENCH}-error`}>{errorText(i18n, failure)}</p>}
    </section>
  );
}

function PlanView({ plan }: { readonly plan: ImportPlan }) {
  const steps = [...plan.groups, ...plan.rules, ...plan.templates, ...plan.aliases];
  return (
    <ul data-testid={`${BENCH}-plan`}>
      {steps.map((step) => <li key={`${step.op}-${step.name}`}>{step.op}</li>)}
      {plan.errors.map((error) => <li key={error.pointer} data-testid={`${BENCH}-pointer`}>{error.pointer}</li>)}
    </ul>
  );
}

function Wait({ failure, onRetry }: { readonly failure: string | null; readonly onRetry: () => void }) {
  const { t, i18n } = useTranslation();
  if (failure !== null) {
    return (
      <section data-testid={`${BENCH}-error-panel`}>
        <p data-testid={`${BENCH}-error`}>{errorText(i18n, failure)}</p>
        <button data-testid={`${BENCH}-retry`} type="button" onClick={onRetry}>{t("dash.retry")}</button>
      </section>
    );
  }
  return <p data-testid={`${BENCH}-loading`}>{t("dash.loading")}</p>;
}

function usePage<T>(load: () => Promise<{ readonly items: readonly T[]; readonly complete: boolean } | { readonly code: string }>, nonce: number): { readonly page: { readonly items: readonly T[] } | null; readonly failure: string | null } {
  const [page, setPage] = useState<{ readonly items: readonly T[] } | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    void load().then((result) => {
      if (!live) {
        return;
      }
      if ("code" in result) {
        setFailure(result.code);
        setPage(null);
        return;
      }
      setFailure(null);
      setPage({ items: result.items });
    });
    return () => {
      live = false;
    };
  }, [load, nonce]);
  return { page, failure };
}

async function accept(actions: BenchActions, id: string, onNavigate: (path: string) => void): Promise<void> {
  const result = await actions.accept(id);
  if ("code" in result) {
    return;
  }
  holdProposal(result.draft);
  onNavigate("/rules/new");
}

async function dismiss(actions: BenchActions, id: string, snooze: boolean, onChanged: () => void): Promise<void> {
  const result = await actions.dismiss(id, snooze);
  if (!("code" in result)) {
    onChanged();
  }
}

async function queue(actions: BenchActions, setJob: (id: string) => void): Promise<void> {
  const result = await actions.lint();
  if (!("code" in result)) {
    setJob(result.jobId);
  }
}

async function addAlias(actions: BenchActions, pattern: string, canonical: string, priority: string, regex: boolean, onChanged: () => void): Promise<void> {
  const rank = Number(priority);
  if (!Number.isInteger(rank) || pattern === "" || canonical === "") {
    return;
  }
  const result = await actions.createAlias({ pattern, canonical, priority: rank, is_regex: regex });
  if (!("code" in result)) {
    onChanged();
  }
}

async function removeAlias(actions: BenchActions, id: string, onChanged: () => void): Promise<void> {
  const result = await actions.deleteAlias(id);
  if (!("code" in result)) {
    onChanged();
  }
}

async function download(actions: BenchActions, setName: (name: string) => void, setFailure: (code: string | null) => void): Promise<void> {
  const result = await actions.exportRules();
  if (isCode(result)) {
    setFailure(result.code);
    return;
  }
  const name = exportName(dayOf(new Date()));
  setName(name);
  setFailure(null);
  offerDownload(JSON.stringify(result), name);
}

async function picked(
  event: ChangeEvent<HTMLInputElement>,
  actions: BenchActions,
  conflict: "skip" | "replace" | "rename",
  setFile: (file: RuleText | null) => void,
  setPlan: (plan: ImportPlan | null) => void,
  setFailure: (code: string | null) => void,
): Promise<void> {
  const list = event.currentTarget.files;
  const file = list === null ? null : list.item(0);
  if (file === null) {
    return;
  }
  const text = await file.text();
  const document = parseFile(text);
  setFile(document);
  if (document === null) {
    setPlan(null);
    setFailure("invalid_body");
    return;
  }
  await preview(actions, document, conflict, setPlan, setFailure);
}

async function preview(
  actions: BenchActions,
  document: RuleText,
  conflict: "skip" | "replace" | "rename",
  setPlan: (plan: ImportPlan | null) => void,
  setFailure: (code: string | null) => void,
): Promise<void> {
  const result = await actions.importRules("preview", conflict, document);
  if ("code" in result) {
    setPlan(null);
    setFailure(result.code);
    return;
  }
  setFailure(null);
  setPlan(result);
}

async function applyFile(
  actions: BenchActions,
  document: RuleText | null,
  conflict: "skip" | "replace" | "rename",
  setPlan: (plan: ImportPlan | null) => void,
  setFailure: (code: string | null) => void,
): Promise<void> {
  if (document === null) {
    return;
  }
  const result = await actions.importRules("apply", conflict, document);
  if ("code" in result) {
    setFailure(result.code);
    return;
  }
  setFailure(null);
  setPlan(result);
}

function parseFile(text: string): RuleText | null {
  try {
    return readDocument(JSON.parse(text));
  } catch {
    return null;
  }
}

type RuleText = NonNullable<ReturnType<typeof readDocument>>;

function choice(value: string): "skip" | "replace" | "rename" {
  if (value === REPLACE || value === RENAME) {
    return value;
  }
  return SKIP;
}

function isCode(value: unknown): value is { readonly code: string } {
  return typeof value === "object" && value !== null && "code" in value && typeof value.code === "string";
}

function open(onNavigate: (path: string) => void, path: string) {
  return (event: MouseEvent<HTMLAnchorElement>) => {
    event.preventDefault();
    onNavigate(path);
  };
}

function offerDownload(text: string, name: string): void {
  if (typeof URL.createObjectURL !== "function") {
    return;
  }
  const url = URL.createObjectURL(new Blob([text], { type: JSON_TYPE }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  URL.revokeObjectURL(url);
}
