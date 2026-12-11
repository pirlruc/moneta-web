import { useEffect, useState } from "react";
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
import { errorText } from "../i18n/messages.ts";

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
  const [nonce, setNonce] = useState(0);
  const loaded = useEditor(actions, id, nonce);
  if (loaded.draft === null || loaded.catalog === null) {
    return <Wait failure={loaded.failure} onRetry={() => { setNonce((value) => value + 1); }} />;
  }
  return (
    <EditorForm
      key={`${id}-${String(nonce)}`}
      initial={loaded.draft}
      catalog={loaded.catalog}
      actions={actions}
      onNavigate={onNavigate}
      onReload={() => { setNonce((value) => value + 1); }}
    />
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
  const { t, i18n } = useTranslation();
  const [draft, setDraft] = useState(initial);
  const [failure, setFailure] = useState<string | null>(null);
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
        void save(actions, draft, match, action, onNavigate, setFailure, setConflict, setDraft);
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
        <ConditionTree node={draft.root} root={draft.root} onChange={setDraft} draft={draft} onValidate={(next) => { void validate(actions, next, setIssues); }} />
      )}
      <ActionFields draft={draft} catalog={catalog} onChange={setDraft} />
      {issues.length === 0 ? null : <ul data-testid={`${EDITOR}-issues`}>{issues.map((issue) => <li key={issue}>{issue}</li>)}</ul>}
      {failure === null ? null : <p data-testid={`${EDITOR}-error`}>{errorText(i18n, failure)}</p>}
      <Conflict rule={conflict} onReplace={() => { void replace(actions, draft, conflict, onNavigate, setFailure, setConflict, setDraft); }} onDiscard={onReload} />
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
  const { t, i18n } = useTranslation();
  const live = useTest(actions, draft);
  const report = live.report;
  const [text, setText] = useState("");
  const [amount, setAmount] = useState("0");
  const [sign, setSign] = useState(DEBIT);
  const [account, setAccount] = useState(catalog.accounts[0]?.id ?? "");
  const [adhoc, setAdhoc] = useState<boolean | null>(null);
  return (
    <section>
      <select data-testid={`${EDITOR}-period`} value={live.period} onChange={(event) => { live.setPeriod(periodOf(event.currentTarget.value)); }}>
        {PERIODS.map((period) => <option key={period} value={period}>{t(periodKey(period))}</option>)}
      </select>
      {report === null ? null : "code" in report ? <p data-testid={`${EDITOR}-test-error`}>{errorText(i18n, report.code)}</p> : <ReportView report={report} />}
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
        onClick={() => { void runAdhoc(actions, draft, text, amount, sign, account, setAdhoc); }}
      >
        {t("rule.test")}
      </button>
      {adhoc === null ? null : <p data-testid={`${EDITOR}-adhoc-matched`}>{adhoc ? t("rule.yes") : t("rule.no")}</p>}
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

function Wait({ failure, onRetry }: { readonly failure: string | null; readonly onRetry: () => void }) {
  const { t, i18n } = useTranslation();
  if (failure !== null) {
    return (
      <section data-testid={`${EDITOR}-error-panel`}>
        <p data-testid={`${EDITOR}-error`}>{errorText(i18n, failure)}</p>
        <button data-testid={`${EDITOR}-retry`} type="button" onClick={onRetry}>{t("dash.retry")}</button>
      </section>
    );
  }
  return <p data-testid={`${EDITOR}-loading`}>{t("dash.loading")}</p>;
}

function useEditor(actions: EditorActions, id: string, nonce: number): { readonly catalog: EditorCatalog | null; readonly draft: Draft | null; readonly failure: string | null } {
  const [catalog, setCatalog] = useState<EditorCatalog | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    void openEditor(actions, id).then((page) => {
      if (!live) {
        return;
      }
      if ("code" in page) {
        setFailure(page.code);
        setCatalog(null);
        setDraft(null);
        return;
      }
      setFailure(null);
      setCatalog(page.catalog);
      setDraft(page.draft);
    });
    return () => {
      live = false;
    };
  }, [actions, id, nonce]);
  return { catalog, draft, failure };
}

function useTest(actions: EditorActions, draft: Draft): {
  readonly report: TestReport | { readonly code: string } | null;
  readonly period: (typeof PERIODS)[number];
  readonly setPeriod: (period: (typeof PERIODS)[number]) => void;
} {
  const [period, setPeriod] = useState<(typeof PERIODS)[number]>("12m");
  const [report, setReport] = useState<TestReport | { readonly code: string } | null>(null);
  const match = matchOf(draft.root);
  const action = actionOf(draft.action);
  const signature = match === null || action === null ? "" : JSON.stringify({ match, action });
  useEffect(() => {
    if (signature === "") {
      return undefined;
    }
    let live = true;
    const handle = setTimeout(() => {
      const parsed = record(JSON.parse(signature) as unknown);
      const nextMatch = parsed === null ? null : record(parsed.match);
      const nextAction = parsed === null ? null : record(parsed.action);
      if (nextMatch === null || nextAction === null) {
        return;
      }
      void actions.testRule({ match: nextMatch, action: nextAction, period, limit: 20 }).then((result) => {
        if (live) {
          setReport(result);
        }
      });
    }, 400);
    return () => {
      live = false;
      clearTimeout(handle);
    };
  }, [actions, period, signature]);
  return { report, period, setPeriod };
}

function proposalDraft(value: unknown): Draft {
  if (value === null) {
    return blankDraft();
  }
  return draftFromProposal(value) ?? blankDraft();
}

async function openEditor(actions: EditorActions, id: string): Promise<{ readonly catalog: EditorCatalog; readonly draft: Draft } | { readonly code: string }> {
  const catalog = await actions.loadCatalog();
  if ("code" in catalog) {
    return catalog;
  }
  if (id === NEW) {
    return { catalog, draft: proposalDraft(takeProposal()) };
  }
  const loaded = await actions.loadRule(id);
  if ("code" in loaded) {
    return loaded;
  }
  const draft = draftFromRule(loaded.rule);
  if (draft === null) {
    return { code: "invalid_body" };
  }
  return { catalog, draft };
}

async function save(
  actions: EditorActions,
  draft: Draft,
  match: Record<string, unknown>,
  action: Record<string, unknown>,
  onNavigate: (path: string) => void,
  setFailure: (code: string | null) => void,
  setConflict: (rule: unknown) => void,
  setDraft: (draft: Draft) => void,
): Promise<void> {
  const body = saveBody(draft, match, action);
  const result = draft.ruleId === null ? await actions.createRule(body) : await actions.saveRule(body);
  if ("code" in result) {
    setFailure(result.code);
    setConflict(result.code === "rule_version_conflict" ? result.rule : null);
    return;
  }
  setFailure(null);
  setConflict(null);
  setDraft({ ...draft, ruleId: result.id, version: result.version });
  onNavigate(`/rules/${result.id}`);
}

async function replace(
  actions: EditorActions,
  draft: Draft,
  rule: unknown,
  onNavigate: (path: string) => void,
  setFailure: (code: string | null) => void,
  setConflict: (rule: unknown) => void,
  setDraft: (draft: Draft) => void,
): Promise<void> {
  const current = draftFromRule(rule);
  const match = matchOf(draft.root);
  const action = actionOf(draft.action);
  if (current === null || match === null || action === null) {
    return;
  }
  await save(actions, { ...draft, version: current.version, ruleId: current.ruleId }, match, action, onNavigate, setFailure, setConflict, setDraft);
}

async function validate(actions: EditorActions, draft: Draft, setIssues: (issues: readonly string[]) => void): Promise<void> {
  const match = matchOf(draft.root);
  const action = actionOf(draft.action);
  if (match === null || action === null) {
    return;
  }
  const result = await actions.validateRule(match, action);
  setIssues(result === null ? [] : result.issues);
}

async function runAdhoc(
  actions: EditorActions,
  draft: Draft,
  text: string,
  amount: string,
  sign: string,
  account: string,
  setAdhoc: (matched: boolean | null) => void,
): Promise<void> {
  const match = matchOf(draft.root);
  const action = actionOf(draft.action);
  const minor = Number(amount);
  if (match === null || action === null || text.trim() === "" || !Number.isInteger(minor) || account === "") {
    return;
  }
  const side = sign === CREDIT ? CREDIT : DEBIT;
  const result = await actions.testRule({
    match,
    action,
    limit: 1,
    ad_hoc: { description: text.trim(), amount_minor: minor, sign: side, account_id: account },
  });
  setAdhoc("code" in result ? null : result.adHocMatched);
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
