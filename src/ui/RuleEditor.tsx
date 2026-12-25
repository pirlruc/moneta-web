import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";

import type { Choice, EditorActions, EditorCatalog, TestReport } from "../api/ruleEditor.ts";
import {
  actionOf,
  blankDraft,
  draftFromProposal,
  canAdd,
  canNegate,
  canWrap,
  draftFromRule,
  matchOf,
  opsFor,
  reduceDraft,
  type Action,
  type Draft,
  type Field,
  type Group,
  type Leaf,
  type Node,
} from "../domain/ruleDraft.ts";
import { ruleEditorId } from "../domain/rules.ts";
import { takeProposal } from "../domain/workbench.ts";
import { ruleSummary } from "../domain/ruleSummary.ts";
import { isFailure, unreadable, type Failure } from "../api/outcome.ts";
import { useAction, useDebounced, useLoad, type Action as Writing } from "./remote.ts";
import { Alert, Reloaded, Waiting } from "./Remote.tsx";

const NONE = "";
const ALL = "all";
const ANY = "any";
const EDITOR = "editor";
const FIELD_LIST = ["description", "merchant", "amount", "sign"] as const;
const NEW = "new";
const PERIODS = ["3m", "12m", "24m", "all"] as const;
const DEBIT = "debit";
const CREDIT = "credit";
const CLASSIFY = "classify";
const TAG = "tag";
const SPLIT = "split";

const OP_KEYS = {
  contains: "rule.op_contains",
  equals: "rule.op_equals",
  starts_with: "rule.op_starts_with",
  ends_with: "rule.op_ends_with",
  regex: "rule.op_regex",
  eq: "rule.op_eq",
  lt: "rule.op_lt",
  lte: "rule.op_lte",
  gt: "rule.op_gt",
  gte: "rule.op_gte",
  between: "rule.op_between",
  is: "rule.op_is",
} as const;

/** Edit one rule. Saving it does not register a line. */
export function RuleEditor({
  path,
  actions,
  onNavigate,
}: {
  readonly path: string;
  readonly actions: EditorActions;
  readonly onNavigate: (path: string) => void;
}) {
  const id = ruleEditorId(path) ?? NEW;
  const read = useCallback(() => openEditor(actions, id), [actions, id]);
  const loaded = useLoad(read);
  if (loaded.value === null) {
    return <Waiting prefix={EDITOR} failure={loaded.failure} onRetry={loaded.reload} />;
  }
  return (
    <>
      <Reloaded prefix={EDITOR} load={loaded} />
      <EditorForm
        key={`${id}-${String(loaded.revision)}`}
        initial={loaded.value.draft}
        catalog={loaded.value.catalog}
        actions={actions}
        onNavigate={onNavigate}
        onReload={loaded.reload}
      />
    </>
  );
}

function EditorForm({
  initial,
  catalog,
  actions,
  onNavigate,
  onReload,
}: {
  readonly initial: Draft;
  readonly catalog: EditorCatalog;
  readonly actions: EditorActions;
  readonly onNavigate: (path: string) => void;
  readonly onReload: () => void;
}) {
  const { t } = useTranslation();
  const [draft, setDraft] = useState(initial);
  const saving = useAction();
  const checking = useAction(JSON.stringify(draft.root));
  const [conflict, setConflict] = useState<unknown>(null);
  const [issues, setIssues] = useState<readonly string[]>([]);
  const words = {
    and: t("rule.and"),
    or: t("rule.or"),
    not: t("rule.not_word"),
    clause: (field: string, op: string, value: string) => t("rule.clause", { field: t(fieldKey(fieldOf(field))), op: t(opKey(op)), value }),
  };
  const match = matchOf(draft.root);
  const action = actionOf(draft.action);
  const ready = !draft.locked && draft.name.trim() !== "" && match !== null && action !== null;
  return (
    <form
      data-testid={`${EDITOR}-form`}
      onSubmit={(event) => {
        event.preventDefault();
        if (match === null || action === null) {
          return;
        }
        save(saving, actions, draft, match, action, onNavigate, setConflict, setDraft);
      }}
    >
      <p data-testid={`${EDITOR}-summary`}>{ruleSummary(draft.root, words)}</p>
      <p>{t("rule.prefill")}</p>
      <label>
        {t("rule.name")}
        <input data-testid={`${EDITOR}-name`} value={draft.name} onChange={(event) => { setDraft(reduceDraft(draft, { type: "name", value: event.currentTarget.value })); }} />
      </label>
      <label>
        {t("extra.description")}
        <input data-testid={`${EDITOR}-description`} value={draft.description} onChange={(event) => { setDraft(reduceDraft(draft, { type: "description", value: event.currentTarget.value })); }} />
      </label>
      <label>
        {t("rule.note")}
        <input data-testid={`${EDITOR}-note`} value={draft.note} onChange={(event) => { setDraft(reduceDraft(draft, { type: "note", value: event.currentTarget.value })); }} />
      </label>
      <GroupSelect groups={catalog.groups} groupId={draft.groupId} onChange={(value) => { setDraft(reduceDraft(draft, { type: "group", value })); }} />
      <label>
        {t("rule.enabled")}
        <input data-testid={`${EDITOR}-enabled`} type="checkbox" checked={draft.enabled} onChange={(event) => { setDraft(reduceDraft(draft, { type: "enabled", value: event.currentTarget.checked })); }} />
      </label>
      {draft.locked ? <p data-testid={`${EDITOR}-locked`}>{t("rule.locked_tree")}</p> : (
        <ConditionTree node={draft.root} root={draft.root} onChange={setDraft} draft={draft} onValidate={(next) => { validate(checking, actions, next, setIssues); }} />
      )}
      <ActionFields draft={draft} catalog={catalog} onChange={setDraft} />
      {issues.length === 0 ? null : <ul data-testid={`${EDITOR}-issues`}>{issues.map((issue) => <li key={issue}>{issue}</li>)}</ul>}
      <Alert testId={`${EDITOR}-check-error`} failure={checking.failure} />
      <Alert testId={`${EDITOR}-error`} failure={saving.failure} />
      <Conflict rule={conflict} onReplace={() => { replace(saving, actions, draft, conflict, onNavigate, setConflict, setDraft); }} onDiscard={onReload} />
      <TestPane catalog={catalog} actions={actions} draft={draft} />
      <button data-testid={`${EDITOR}-save`} type="submit" disabled={!ready}>{t("rule.save")}</button>
      <button data-testid={`${EDITOR}-cancel`} type="button" onClick={() => { onNavigate("/rules"); }}>{t("rule.cancel")}</button>
      {draft.ruleId === null ? null : <button data-testid={`${EDITOR}-history`} type="button" onClick={() => { onNavigate(`/rules/${draft.ruleId ?? ""}/history`); }}>{t("bench.history")}</button>}
    </form>
  );
}

function ConditionTree({
  node,
  root,
  draft,
  onChange,
  onValidate,
}: {
  readonly node: Node;
  readonly root: Group;
  readonly draft: Draft;
  readonly onChange: (draft: Draft) => void;
  readonly onValidate: (draft: Draft) => void;
}) {
  const { t } = useTranslation();
  if (node.kind === "leaf") {
    return <LeafRow node={node} root={root} draft={draft} onChange={onChange} onValidate={onValidate} />;
  }
  return (
    <fieldset data-testid={`${EDITOR}-group-${node.id}`}>
      <select
        data-testid={`${EDITOR}-mode-${node.id}`}
        value={node.mode}
        onChange={(event) => { onChange(reduceDraft(draft, { type: "mode", id: node.id, mode: event.currentTarget.value === "any" ? "any" : "all" })); }}
      >
        <option value={ALL}>{t("rule.all")}</option>
        <option value={ANY}>{t("rule.one")}</option>
      </select>
      {node.children.map((child) => (
        <ConditionTree key={child.id} node={child} root={root} draft={draft} onChange={onChange} onValidate={onValidate} />
      ))}
      <button
        data-testid={`${EDITOR}-add-${node.id}`}
        type="button"
        disabled={!canAdd(root, node.id)}
        onClick={() => { onChange(reduceDraft(draft, { type: "add", parentId: node.id, id: freshId() })); }}
      >
        {t("rule.add")}
      </button>
    </fieldset>
  );
}

function LeafRow({
  node,
  root,
  draft,
  onChange,
  onValidate,
}: {
  readonly node: Leaf;
  readonly root: Group;
  readonly draft: Draft;
  readonly onChange: (draft: Draft) => void;
  readonly onValidate: (draft: Draft) => void;
}) {
  const { t } = useTranslation();
  return (
    <div data-testid={`${EDITOR}-leaf-${node.id}`}>
      <select
        data-testid={`${EDITOR}-field-${node.id}`}
        value={node.field}
        onChange={(event) => { onChange(reduceDraft(draft, { type: "leaf", id: node.id, field: fieldOf(event.currentTarget.value) })); }}
      >
        {FIELD_LIST.map((field) => <option key={field} value={field}>{t(fieldKey(field))}</option>)}
      </select>
      <select
        data-testid={`${EDITOR}-op-${node.id}`}
        value={node.op}
        onChange={(event) => { onChange(reduceDraft(draft, { type: "leaf", id: node.id, op: event.currentTarget.value })); }}
      >
        {opsFor(node.field).map((op) => <option key={op} value={op}>{t(opKey(op))}</option>)}
      </select>
      <input
        data-testid={`${EDITOR}-value-${node.id}`}
        value={node.value}
        onChange={(event) => { onChange(reduceDraft(draft, { type: "leaf", id: node.id, value: event.currentTarget.value })); }}
        onBlur={() => { if (node.op === "regex") { onValidate(draft); } }}
      />
      <button data-testid={`${EDITOR}-negate-${node.id}`} type="button" disabled={!node.negated && !canNegate(root, node.id)} onClick={() => { onChange(reduceDraft(draft, { type: "negate", id: node.id })); }}>{t("rule.negate")}</button>
      <button data-testid={`${EDITOR}-wrap-${node.id}`} type="button" disabled={!canWrap(root, node.id)} onClick={() => { onChange(reduceDraft(draft, { type: "wrap", id: node.id, groupId: freshId() })); }}>{t("rule.nest")}</button>
      <button data-testid={`${EDITOR}-remove-${node.id}`} type="button" onClick={() => { onChange(reduceDraft(draft, { type: "remove", id: node.id })); }}>{t("rule.remove")}</button>
    </div>
  );
}

function ActionFields({
  draft,
  catalog,
  onChange,
}: {
  readonly draft: Draft;
  readonly catalog: EditorCatalog;
  readonly onChange: (draft: Draft) => void;
}) {
  const { t } = useTranslation();
  return (
    <div>
      <select
        data-testid={`${EDITOR}-action`}
        value={draft.action.type}
        onChange={(event) => { onChange(reduceDraft(draft, { type: "action", action: actionKind(event.currentTarget.value) })); }}
      >
        <option value={CLASSIFY}>{t("rule.classify")}</option>
        <option value={TAG}>{t("rule.tag_action")}</option>
        <option value={SPLIT}>{t("rule.split")}</option>
      </select>
      <ClassifyFields action={draft.action} catalog={catalog} onChange={(event) => { onChange(reduceDraft(draft, event)); }} />
    </div>
  );
}

function ClassifyFields({
  action,
  catalog,
  onChange,
}: {
  readonly action: Action;
  readonly catalog: EditorCatalog;
  readonly onChange: (event: { readonly type: "scope" | "category" | "tags" | "template"; readonly value: string }) => void;
}) {
  const { t } = useTranslation();
  if (action.type === "split") {
    return <ChoiceField label={t("rule.template")} testId={`${EDITOR}-template`} value={action.templateId} choices={catalog.templates} onChange={(value) => { onChange({ type: "template", value }); }} />;
  }
  return (
    <div>
      {action.type === "classify" ? (
        <ChoiceField label={t("extra.scope")} testId={`${EDITOR}-scope`} value={action.scope} choices={catalog.scopes} onChange={(value) => { onChange({ type: "scope", value }); }} />
      ) : null}
      {action.type === "classify" ? (
        <ChoiceField label={t("extra.category")} testId={`${EDITOR}-category`} value={action.category} choices={catalog.categories} onChange={(value) => { onChange({ type: "category", value }); }} />
      ) : null}
      <label>
        {t("rule.tags")}
        <input data-testid={`${EDITOR}-tags`} value={action.tags} onChange={(event) => { onChange({ type: "tags", value: event.currentTarget.value }); }} />
      </label>
    </div>
  );
}

function ChoiceField({
  label,
  testId,
  value,
  choices,
  onChange,
}: {
  readonly label: string;
  readonly testId: string;
  readonly value: string;
  readonly choices: readonly Choice[];
  readonly onChange: (value: string) => void;
}) {
  return (
    <label>
      {label}
      <input data-testid={testId} value={value} onChange={(event) => { onChange(event.currentTarget.value); }} />
      {choices.length === 0 ? null : (
        <select data-testid={`${testId}-list`} value={value} onChange={(event) => { onChange(event.currentTarget.value); }}>
          <option value={NONE}>{label}</option>
          {choices.map((choice) => <option key={choice.id} value={choice.id}>{choice.label}</option>)}
        </select>
      )}
    </label>
  );
}

function TestPane({
  catalog,
  actions,
  draft,
}: {
  readonly catalog: EditorCatalog;
  readonly actions: EditorActions;
  readonly draft: Draft;
}) {
  const { t } = useTranslation();
  const live = useTest(actions, draft);
  const report = live.value;
  const [text, setText] = useState("");
  const [amount, setAmount] = useState("0");
  const [sign, setSign] = useState(DEBIT);
  const [account, setAccount] = useState(catalog.accounts[0]?.id ?? "");
  const scope = JSON.stringify([text, amount, sign, account, matchOf(draft.root), actionOf(draft.action)]);
  const trying = useAction(scope);
  const [adhoc, setAdhoc] = useState<{ readonly scope: string; readonly matched: boolean | null } | null>(null);
  const matched = adhoc?.scope === scope ? adhoc.matched : null;
  return (
    <section>
      <select data-testid={`${EDITOR}-period`} value={live.period} onChange={(event) => { live.setPeriod(periodOf(event.currentTarget.value)); }}>
        {PERIODS.map((period) => <option key={period} value={period}>{t(periodKey(period))}</option>)}
      </select>
      <Alert testId={`${EDITOR}-test-error`} retryTestId={`${EDITOR}-test-retry`} failure={live.failure} onRetry={live.reload} />
      {report === null ? null : <ReportView report={report} />}
      <label>
        {t("rule.adhoc")}
        <input data-testid={`${EDITOR}-adhoc-text`} value={text} onChange={(event) => { setText(event.currentTarget.value); }} />
      </label>
      <label>
        {t("extra.amount")}
        <input data-testid={`${EDITOR}-adhoc-amount`} value={amount} onChange={(event) => { setAmount(event.currentTarget.value); }} />
      </label>
      <select data-testid={`${EDITOR}-adhoc-sign`} value={sign} onChange={(event) => { setSign(event.currentTarget.value === CREDIT ? CREDIT : DEBIT); }}>
        <option value={DEBIT}>{t("rule.debit")}</option>
        <option value={CREDIT}>{t("rule.credit")}</option>
      </select>
      <select data-testid={`${EDITOR}-adhoc-account`} value={account} onChange={(event) => { setAccount(event.currentTarget.value); }}>
        {catalog.accounts.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
      </select>
      <button
        data-testid={`${EDITOR}-adhoc`}
        type="button"
        onClick={() => { runAdhoc(trying, actions, draft, text, amount, sign, account, (value) => { setAdhoc({ scope, matched: value }); }); }}
      >
        {t("rule.test")}
      </button>
      <Alert testId={`${EDITOR}-adhoc-error`} failure={trying.failure} />
      {matched === null ? null : <p data-testid={`${EDITOR}-adhoc-matched`}>{matched ? t("rule.yes") : t("rule.no")}</p>}
    </section>
  );
}

function ReportView({ report }: { readonly report: TestReport }) {
  const { t } = useTranslation();
  return (
    <div data-testid={`${EDITOR}-report`}>
      <p data-testid={`${EDITOR}-matched`}>{t("rule.matched_count", { count: report.matched })}</p>
      <p data-testid={`${EDITOR}-changes`}>{t("rule.changes_count", { count: report.changes })}</p>
      <p data-testid={`${EDITOR}-pending`}>{t("rule.pending_count", { count: report.pending })}</p>
      <ul>
        {report.sample.map((row) => <li key={row.id} data-testid={`${EDITOR}-sample-${row.id}`}>{row.description}</li>)}
      </ul>
    </div>
  );
}

function Conflict({
  rule,
  onReplace,
  onDiscard,
}: {
  readonly rule: unknown;
  readonly onReplace: () => void;
  readonly onDiscard: () => void;
}) {
  const { t } = useTranslation();
  if (rule === null) {
    return null;
  }
  return (
    <section data-testid={`${EDITOR}-conflict`}>
      <p>{t("rule.version")}</p>
      <button data-testid={`${EDITOR}-replace`} type="button" onClick={onReplace}>{t("rule.replace")}</button>
      <button data-testid={`${EDITOR}-discard`} type="button" onClick={onDiscard}>{t("rule.discard")}</button>
    </section>
  );
}

function GroupSelect({
  groups,
  groupId,
  onChange,
}: {
  readonly groups: readonly Choice[];
  readonly groupId: string;
  readonly onChange: (value: string) => void;
}) {
  const { t } = useTranslation();
  return (
    <label>
      {t("rule.group")}
      <select data-testid={`${EDITOR}-group`} value={groupId} onChange={(event) => { onChange(event.currentTarget.value); }}>
        <option value={NONE}>{t("rule.ungrouped")}</option>
        {groups.map((group) => <option key={group.id} value={group.id}>{group.label}</option>)}
      </select>
    </label>
  );
}

function useTest(actions: EditorActions, draft: Draft) {
  const [period, setPeriod] = useState<(typeof PERIODS)[number]>("12m");
  const match = matchOf(draft.root);
  const action = actionOf(draft.action);
  const signature = match === null || action === null ? "" : JSON.stringify({ match, action });
  const settled = useDebounced(signature, 400);
  const read = useCallback(() => {
    const body = record(JSON.parse(settled || "null") as unknown);
    return actions.testRule({
      match: record(body?.match) ?? {},
      action: record(body?.action) ?? {},
      period,
      limit: 20,
    });
  }, [actions, period, settled]);
  const tested = useLoad(signature === "" || signature !== settled ? null : read);
  return { value: tested.value, failure: tested.failure, reload: tested.reload, period, setPeriod };
}

function proposalDraft(value: unknown): Draft {
  if (value === null) {
    return blankDraft();
  }
  return draftFromProposal(value) ?? blankDraft();
}

async function openEditor(actions: EditorActions, id: string): Promise<{ readonly catalog: EditorCatalog; readonly draft: Draft } | Failure> {
  const catalog = await actions.loadCatalog();
  if (isFailure(catalog)) {
    return catalog;
  }
  if (id === NEW) {
    return { catalog, draft: proposalDraft(takeProposal()) };
  }
  const loaded = await actions.loadRule(id);
  if (isFailure(loaded)) {
    return loaded;
  }
  const draft = draftFromRule(loaded.rule);
  if (draft === null) {
    return unreadable();
  }
  return { catalog, draft };
}

function save(
  saving: Writing,
  actions: EditorActions,
  draft: Draft,
  match: Record<string, unknown>,
  action: Record<string, unknown>,
  onNavigate: (path: string) => void,
  setConflict: (rule: unknown) => void,
  setDraft: (draft: Draft) => void,
): void {
  const body = saveBody(draft, match, action);
  setConflict(null);
  saving.run(
    () => draft.ruleId === null ? actions.createRule(body) : actions.saveRule(body),
    (result) => {
      setDraft({ ...draft, ruleId: result.id, version: result.version });
      onNavigate(`/rules/${result.id}`);
    },
    (failure) => { setConflict(currentRule(failure)); },
  );
}

/** The rule a version conflict carries, or null for any other refusal. */
function currentRule(failure: Failure): unknown {
  return failure.code === "rule_version_conflict" ? record(failure.body)?.rule ?? null : null;
}

function replace(
  saving: Writing,
  actions: EditorActions,
  draft: Draft,
  rule: unknown,
  onNavigate: (path: string) => void,
  setConflict: (rule: unknown) => void,
  setDraft: (draft: Draft) => void,
): void {
  const current = draftFromRule(rule);
  const match = matchOf(draft.root);
  const action = actionOf(draft.action);
  if (current === null || match === null || action === null) {
    return;
  }
  save(saving, actions, { ...draft, version: current.version, ruleId: current.ruleId }, match, action, onNavigate, setConflict, setDraft);
}

function validate(checking: Writing, actions: EditorActions, draft: Draft, setIssues: (issues: readonly string[]) => void): void {
  const match = matchOf(draft.root);
  const action = actionOf(draft.action);
  if (match === null || action === null) {
    return;
  }
  checking.run(
    async () => (await actions.validateRule(match, action)) ?? { issues: [] },
    (result) => { setIssues(result.issues); },
  );
}

function runAdhoc(
  trying: Writing,
  actions: EditorActions,
  draft: Draft,
  text: string,
  amount: string,
  sign: string,
  account: string,
  setAdhoc: (matched: boolean | null) => void,
): void {
  const match = matchOf(draft.root);
  const action = actionOf(draft.action);
  const minor = Number(amount);
  if (match === null || action === null || text.trim() === "" || !Number.isInteger(minor) || account === "") {
    return;
  }
  const side = sign === CREDIT ? CREDIT : DEBIT;
  trying.run(
    () => actions.testRule({
      match,
      action,
      limit: 1,
      ad_hoc: { description: text.trim(), amount_minor: minor, sign: side, account_id: account },
    }),
    (result) => { setAdhoc(result.adHocMatched); },
  );
}

function saveBody(draft: Draft, match: Record<string, unknown>, action: Record<string, unknown>) {
  return {
    name: draft.name.trim(),
    description: draft.description.trim(),
    groupId: draft.groupId,
    enabled: draft.enabled,
    note: draft.note.trim(),
    match,
    action,
    version: draft.version,
    ruleId: draft.ruleId,
  };
}

function fieldKey(field: Field): "rule.field_description" | "rule.field_merchant" | "rule.field_amount" | "rule.field_sign" {
  if (field === "merchant") {
    return "rule.field_merchant";
  }
  if (field === "amount") {
    return "rule.field_amount";
  }
  if (field === "sign") {
    return "rule.field_sign";
  }
  return "rule.field_description";
}

function fieldOf(value: string): Field {
  if (value === "merchant" || value === "amount" || value === "sign") {
    return value;
  }
  return "description";
}

function opKey(op: string): (typeof OP_KEYS)[keyof typeof OP_KEYS] {
  for (const key of Object.keys(OP_KEYS)) {
    if (key === op) {
      return OP_KEYS[key as keyof typeof OP_KEYS];
    }
  }
  return "rule.op_contains";
}

function actionKind(value: string): Action["type"] {
  if (value === TAG || value === SPLIT) {
    return value;
  }
  return CLASSIFY;
}

let sequence = 0;

function freshId(): string {
  sequence += 1;
  return `n${String(sequence)}`;
}

function periodKey(period: (typeof PERIODS)[number]): "rule.period_3m" | "rule.period_12m" | "rule.period_24m" | "rule.period_all" {
  if (period === "3m") {
    return "rule.period_3m";
  }
  if (period === "24m") {
    return "rule.period_24m";
  }
  if (period === "all") {
    return "rule.period_all";
  }
  return "rule.period_12m";
}

function periodOf(value: string): (typeof PERIODS)[number] {
  for (const period of PERIODS) {
    if (period === value) {
      return period;
    }
  }
  return "12m";
}

function record(value: unknown): Record<string, unknown> | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return null;
  }
  return Object.fromEntries(Object.entries(value));
}
