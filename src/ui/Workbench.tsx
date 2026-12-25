import { useCallback, useState, type MouseEvent } from "react";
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
import { unreadable, type Failure } from "../api/outcome.ts";
import { useAction, useLoad, type Action } from "./remote.ts";
import { Alert, Reloaded, Waiting } from "./Remote.tsx";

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
  const loaded = useLoad(actions.suggestions);
  const writing = useAction();
  if (loaded.value === null) {
    return <Waiting prefix={BENCH} failure={loaded.failure} onRetry={loaded.reload} />;
  }
  return (
    <section>
      <Reloaded prefix={BENCH} load={loaded} />
      <Alert testId={`${BENCH}-error`} failure={writing.failure} />
      {loaded.value.items.length === 0 ? <p data-testid={`${BENCH}-empty`}>{t("bench.empty")}</p> : null}
      <ul>
        {loaded.value.items.map((item) => (
          <SuggestionRow key={item.id} item={item} actions={actions} writing={writing} onNavigate={onNavigate} onChanged={loaded.reload} />
        ))}
      </ul>
    </section>
  );
}

function SuggestionRow({
  item,
  actions,
  writing,
  onNavigate,
  onChanged,
}: {
  readonly item: Suggestion;
  readonly actions: BenchActions;
  readonly writing: Action;
  readonly onNavigate: (path: string) => void;
  readonly onChanged: () => void;
}) {
  const { t } = useTranslation();
  return (
    <li data-testid={`${BENCH}-suggestion-${item.id}`}>
      <p>{item.merchant}</p>
      <p>{t(signKey(item.sign))}</p>
      <p>{t("bench.support", { count: item.support, share: sharePercent(item.shareBp) })}</p>
      <button data-testid={`${BENCH}-accept-${item.id}`} type="button" onClick={() => { accept(writing, actions, item.id, onNavigate); }}>{t("bench.accept")}</button>
      <button data-testid={`${BENCH}-snooze-${item.id}`} type="button" onClick={() => { writing.run(() => actions.dismiss(item.id, true), onChanged); }}>{t("bench.snooze")}</button>
      <button data-testid={`${BENCH}-never-${item.id}`} type="button" onClick={() => { writing.run(() => actions.dismiss(item.id, false), onChanged); }}>{t("bench.never")}</button>
    </li>
  );
}

function Diagnostics({ actions, onNavigate }: { readonly actions: BenchActions; readonly onNavigate: (path: string) => void }) {
  const { t } = useTranslation();
  const [job, setJob] = useState("");
  const loaded = useLoad(actions.findings);
  const queueing = useAction();
  if (loaded.value === null) {
    return <Waiting prefix={BENCH} failure={loaded.failure} onRetry={loaded.reload} />;
  }
  return (
    <section>
      <Reloaded prefix={BENCH} load={loaded} />
      <Alert testId={`${BENCH}-error`} failure={queueing.failure} />
      <button data-testid={`${BENCH}-lint`} type="button" onClick={() => { queueing.run(actions.lint, (result) => { setJob(result.jobId); }); }}>{t("bench.run")}</button>
      {job === "" ? null : <p data-testid={`${BENCH}-job`}>{t("bench.queued", { id: job })}</p>}
      {grouped(loaded.value.items).map((group) => (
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
  const loaded = useLoad(actions.aliases);
  const writing = useAction();
  if (loaded.value === null) {
    return <Waiting prefix={BENCH} failure={loaded.failure} onRetry={loaded.reload} />;
  }
  return (
    <section>
      <Reloaded prefix={BENCH} load={loaded} />
      <p>{t("bench.alias_note")}</p>
      <AliasForm actions={actions} writing={writing} onChanged={loaded.reload} />
      <Alert testId={`${BENCH}-error`} failure={writing.failure} />
      <ul>
        {loaded.value.items.map((item) => <AliasRow key={item.id} item={item} actions={actions} writing={writing} onChanged={loaded.reload} />)}
      </ul>
    </section>
  );
}

function AliasForm({ actions, writing, onChanged }: { readonly actions: BenchActions; readonly writing: Action; readonly onChanged: () => void }) {
  const { t } = useTranslation();
  const [pattern, setPattern] = useState("");
  const [canonical, setCanonical] = useState("");
  const [priority, setPriority] = useState("0");
  const [regex, setRegex] = useState(false);
  return (
    <form data-testid={`${BENCH}-alias-form`} onSubmit={(event) => { event.preventDefault(); addAlias(writing, actions, pattern, canonical, priority, regex, onChanged); }}>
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

function AliasRow({ item, actions, writing, onChanged }: { readonly item: Alias; readonly actions: BenchActions; readonly writing: Action; readonly onChanged: () => void }) {
  const { t } = useTranslation();
  return (
    <li data-testid={`${BENCH}-alias-${item.id}`}>
      <p>{item.pattern}</p>
      <p>{item.canonical}</p>
      <button data-testid={`${BENCH}-remove-${item.id}`} type="button" onClick={() => { writing.run(() => actions.deleteAlias(item.id), onChanged); }}>{t("bench.remove")}</button>
    </li>
  );
}

function Exchange({ actions }: { readonly actions: BenchActions }) {
  const { t } = useTranslation();
  const [name, setName] = useState("");
  const [conflict, setConflict] = useState<"skip" | "replace" | "rename">(SKIP);
  const [file, setFile] = useState<RuleText | null>(null);
  const working = useAction(conflict);
  const reading = useAction();
  const previewed = usePreview(actions, conflict, file);
  const plan = previewed.value;
  return (
    <section>
      <p data-testid={`${BENCH}-warning`}>{t("bench.warning")}</p>
      <p>{t("bench.import_note")}</p>
      <button data-testid={`${BENCH}-download`} type="button" onClick={() => { download(working, actions, setName); }}>{t("bench.download")}</button>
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
        <input data-testid={`${BENCH}-upload`} type="file" accept={JSON_TYPE} onChange={(event) => { const chosen = event.currentTarget.files?.item(0) ?? null;
          if (chosen !== null) {
            choose(reading, chosen, setFile);
          } }} />
      </label>
      {plan === null ? null : <PlanView plan={plan} />}
      <button data-testid={`${BENCH}-apply`} type="button" disabled={file === null || plan === null || plan.errors.length > 0} onClick={() => {
        if (file !== null) {
          working.run(() => actions.importRules("apply", conflict, file), previewed.replace);
        }
      }}>{t("bench.apply")}</button>
      <Alert
        testId={`${BENCH}-read-error`}
        failure={reading.failure ?? previewed.failure}
        {...(reading.failure === null ? { onRetry: previewed.reload, retryTestId: `${BENCH}-read-retry` } : {})}
      />
      <Alert testId={`${BENCH}-error`} failure={working.failure} />
    </section>
  );
}

/** What applying the file would do with this conflict choice. Either one changing asks again. */
function usePreview(actions: BenchActions, conflict: "skip" | "replace" | "rename", file: RuleText | null) {
  const read = useCallback(
    () => file === null ? Promise.resolve(unreadable()) : actions.importRules("preview", conflict, file),
    [actions, conflict, file],
  );
  return useLoad(file === null ? null : read);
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

function accept(writing: Action, actions: BenchActions, id: string, onNavigate: (path: string) => void): void {
  writing.run(() => actions.accept(id), (result) => {
    holdProposal(result.draft);
    onNavigate("/rules/new");
  });
}

function addAlias(writing: Action, actions: BenchActions, pattern: string, canonical: string, priority: string, regex: boolean, onChanged: () => void): void {
  const rank = Number(priority);
  if (!Number.isInteger(rank) || pattern === "" || canonical === "") {
    return;
  }
  writing.run(() => actions.createAlias({ pattern, canonical, priority: rank, is_regex: regex }), onChanged);
}

function download(working: Action, actions: BenchActions, setName: (name: string) => void): void {
  working.run(actions.exportRules, (result) => {
    const name = exportName(dayOf(new Date()));
    setName(name);
    offerDownload(JSON.stringify(result), name);
  });
}

/** Read the chosen file. The preview of what it would do follows. */
function choose(reading: Action, chosen: File, setFile: (file: RuleText | null) => void): void {
  setFile(null);
  reading.run(async (): Promise<RuleText | Failure> => parseFile(await chosen.text().catch(() => "")) ?? unreadable(), setFile);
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
