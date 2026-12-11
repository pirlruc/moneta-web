import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

import type { RuleBundle, RuleList, RulesActions } from "../api/rules.ts";
import {
  byPriority,
  canReorder,
  moveId,
  moveKey,
  ordered,
  ORIGINS,
  overridePercent,
  ruleHref,
  ruleQuery,
  sameOrder,
  type BulkOp,
  type RuleGroup,
  type RuleOrigin,
  type RuleQuery,
  type RuleRow,
} from "../domain/rules.ts";
import { errorText } from "../i18n/messages.ts";
import { BenchNav } from "./Workbench.tsx";

const RULE = "rule";
const BLANK = "";
const YES = "true";
const NO = "false";

/** The rules list: groups, reorder, and bulk edits. Nothing here registers a line. */
export function RulesScreen({
  path,
  actions,
  onNavigate,
}: {
  readonly path: string;
  readonly actions: RulesActions;
  readonly onNavigate: (path: string) => void;
}) {
  const [nonce, setNonce] = useState(0);
  const { t } = useTranslation();
  const loaded = useBundle(actions, path, nonce);
  const reload = () => { setNonce((value) => value + 1); };
  if (loaded.bundle === null) {
    return <Wait failure={loaded.failure} onRetry={reload} />;
  }
  return (
    <div>
      <a data-testid={`${RULE}-new`} href="/rules/new" onClick={(event) => { event.preventDefault(); onNavigate("/rules/new"); }}>{t("rule.new")}</a>
      <BenchNav onNavigate={onNavigate} />
      <Filters path={path} groups={loaded.bundle.groups} onNavigate={onNavigate} />
      <GroupBar groups={loaded.bundle.groups} actions={actions} onChanged={reload} />
      <RuleList
        path={path}
        rules={loaded.bundle.rules}
        groups={loaded.bundle.groups}
        actions={actions}
        onChanged={reload}
        onNavigate={onNavigate}
      />
    </div>
  );
}

function Filters({
  path,
  groups,
  onNavigate,
}: {
  readonly path: string;
  readonly groups: readonly RuleGroup[];
  readonly onNavigate: (path: string) => void;
}) {
  const { t } = useTranslation();
  const query = ruleQuery(path);
  const go = (next: RuleQuery) => { onNavigate(ruleHref(next)); };
  return (
    <form data-testid={`${RULE}-filters`} onSubmit={(event) => { event.preventDefault(); }}>
      <label>
        {t("rule.search")}
        <input
          data-testid={`${RULE}-search`}
          value={query.q}
          onChange={(event) => { go({ ...query, q: event.currentTarget.value }); }}
        />
      </label>
      <label>
        {t("rule.group")}
        <select
          data-testid={`${RULE}-group`}
          value={query.groupId}
          onChange={(event) => { go({ ...query, groupId: event.currentTarget.value }); }}
        >
          <option value={BLANK}>{t("rule.any")}</option>
          {groups.map((group) => <option key={group.id} value={group.id}>{group.name}</option>)}
        </select>
      </label>
      <label>
        {t("rule.enabled")}
        <select
          data-testid={`${RULE}-enabled`}
          value={query.enabled}
          onChange={(event) => { go({ ...query, enabled: enabledChoice(event.currentTarget.value) }); }}
        >
          <option value={BLANK}>{t("rule.any")}</option>
          <option value={YES}>{t("rule.yes")}</option>
          <option value={NO}>{t("rule.no")}</option>
        </select>
      </label>
      <label>
        {t("rule.archived")}
        <input
          data-testid={`${RULE}-archived`}
          type="checkbox"
          checked={query.archived}
          onChange={(event) => { go({ ...query, archived: event.currentTarget.checked }); }}
        />
      </label>
      <label>
        {t("rule.origin")}
        <select
          data-testid={`${RULE}-origin`}
          value={query.origin}
          onChange={(event) => { go({ ...query, origin: originChoice(event.currentTarget.value) }); }}
        >
          <option value={BLANK}>{t("rule.any")}</option>
          {ORIGINS.map((origin) => <option key={origin} value={origin}>{t(originLabel(origin))}</option>)}
        </select>
      </label>
      <label>
        {t("rule.lint")}
        <input
          data-testid={`${RULE}-lint`}
          value={query.lint}
          onChange={(event) => { go({ ...query, lint: event.currentTarget.value }); }}
        />
      </label>
    </form>
  );
}

function GroupBar({
  groups,
  actions,
  onChanged,
}: {
  readonly groups: readonly RuleGroup[];
  readonly actions: RulesActions;
  readonly onChanged: () => void;
}) {
  const { t, i18n } = useTranslation();
  const [name, setName] = useState("");
  const [failure, setFailure] = useState<string | null>(null);
  return (
    <div>
      {groups.map((group) => (
        <label key={group.id}>
          {group.name}
          <input
            data-testid={`${RULE}-group-switch-${group.id}`}
            type="checkbox"
            checked={group.enabled}
            onChange={(event) => {
              void actions.setGroupEnabled(group.id, event.currentTarget.checked).then((result) => {
                finish(result, setFailure, onChanged);
              });
            }}
          />
        </label>
      ))}
      <form
        data-testid={`${RULE}-group-form`}
        onSubmit={(event) => {
          event.preventDefault();
          if (name.trim() === "") {
            return;
          }
          void actions.createGroup(name.trim()).then((result) => {
            if (result === null) {
              setName("");
            }
            finish(result, setFailure, onChanged);
          });
        }}
      >
        <label>
          {t("rule.name")}
          <input data-testid={`${RULE}-group-name`} value={name} onChange={(event) => { setName(event.currentTarget.value); }} />
        </label>
        <button data-testid={`${RULE}-group-save`} type="submit" disabled={name.trim() === ""}>{t("rule.create")}</button>
      </form>
      {failure === null ? null : <p data-testid={`${RULE}-group-error`}>{errorText(i18n, failure)}</p>}
    </div>
  );
}

function RuleList({
  path,
  rules,
  groups,
  actions,
  onChanged,
  onNavigate,
}: {
  readonly path: string;
  readonly rules: RuleList;
  readonly groups: readonly RuleGroup[];
  readonly actions: RulesActions;
  readonly onChanged: () => void;
  readonly onNavigate: (path: string) => void;
}) {
  const { t, i18n } = useTranslation();
  const query = ruleQuery(path);
  const sorted = byPriority(rules.items);
  const baseKey = sorted.map((rule) => rule.id).join("\n");
  const [order, setOrder] = useState<readonly string[]>(idsOf(baseKey));
  const [picked, setPicked] = useState<readonly string[]>([]);
  const [hidden, setHidden] = useState<readonly string[]>([]);
  const [confirm, setConfirm] = useState("");
  const [moveGroup, setMoveGroup] = useState("");
  const [failure, setFailure] = useState<string | null>(null);
  const [updated, setUpdated] = useState<number | null>(null);
  useEffect(() => { setOrder(idsOf(baseKey)); }, [baseKey]);
  const allowed = canReorder(query) && rules.complete;
  const shown = allowed ? ordered(sorted, order) : sorted;
  const loose = shown.filter((rule) => !groups.some((group) => group.id === rule.groupId));
  return (
    <div>
      {allowed ? null : <p data-testid={`${RULE}-locked`}>{t("rule.locked")}</p>}
      {shown.length === 0 ? <p data-testid={`${RULE}-empty`}>{t("rule.empty")}</p> : null}
      {groups.map((group) => (
        <GroupSection
          key={group.id}
          group={group}
          rules={shown.filter((rule) => rule.groupId === group.id)}
          hidden={hidden.includes(group.id)}
          allowed={allowed}
          order={order}
          picked={picked}
          confirm={confirm}
          onToggle={() => { setHidden(toggle(hidden, group.id)); }}
          onMove={(id, delta) => { move(order, id, delta, allowed, setOrder); }}
          onPick={(id, on) => { setPicked(toggle(picked, id, on)); }}
          onSwitch={(id, enabled) => { void runBulk(actions, enabled ? "enable" : "disable", [id], "", setFailure, setUpdated, onChanged); }}
          onDuplicate={(id) => { void actions.duplicate(id).then((result) => { finish(result, setFailure, onChanged); }); }}
          onArchive={(id) => { setConfirm(id); }}
          onConfirmArchive={(id) => { void actions.archive(id).then((result) => { setConfirm(""); finish(result, setFailure, onChanged); }); }}
          onOpen={(id) => { onNavigate(`/rules/${id}`); }}
        />
      ))}
      <GroupSection
        group={null}
        rules={loose}
        hidden={hidden.includes(BLANK)}
        allowed={allowed}
        order={order}
        picked={picked}
        confirm={confirm}
        onToggle={() => { setHidden(toggle(hidden, BLANK)); }}
        onMove={(id, delta) => { move(order, id, delta, allowed, setOrder); }}
        onPick={(id, on) => { setPicked(toggle(picked, id, on)); }}
        onSwitch={(id, enabled) => { void runBulk(actions, enabled ? "enable" : "disable", [id], "", setFailure, setUpdated, onChanged); }}
        onDuplicate={(id) => { void actions.duplicate(id).then((result) => { finish(result, setFailure, onChanged); }); }}
        onArchive={(id) => { setConfirm(id); }}
        onConfirmArchive={(id) => { void actions.archive(id).then((result) => { setConfirm(""); finish(result, setFailure, onChanged); }); }}
        onOpen={(id) => { onNavigate(`/rules/${id}`); }}
      />
      <button
        data-testid={`${RULE}-save-order`}
        type="button"
        disabled={!allowed || sameOrder(order, idsOf(baseKey))}
        onClick={() => {
          void actions.reorder(rules.version, order).then((result) => { finish(result, setFailure, onChanged); });
        }}
      >
        {t("rule.save_order")}
      </button>
      <BulkBar
        groups={groups}
        picked={picked}
        moveGroup={moveGroup}
        onMoveGroup={setMoveGroup}
        onBulk={(op) => { void runBulk(actions, op, picked, moveGroup, setFailure, setUpdated, onChanged); }}
      />
      {updated === null ? null : <p data-testid={`${RULE}-updated`}>{t("rule.hits_count", { recent: updated, total: updated })}</p>}
      {failure === null ? null : <p data-testid={`${RULE}-error`}>{errorText(i18n, failure)}</p>}
    </div>
  );
}

function GroupSection({
  group,
  rules,
  hidden,
  allowed,
  order,
  picked,
  confirm,
  onToggle,
  onMove,
  onPick,
  onSwitch,
  onDuplicate,
  onArchive,
  onConfirmArchive,
  onOpen,
}: {
  readonly group: RuleGroup | null;
  readonly rules: readonly RuleRow[];
  readonly hidden: boolean;
  readonly allowed: boolean;
  readonly order: readonly string[];
  readonly picked: readonly string[];
  readonly confirm: string;
  readonly onToggle: () => void;
  readonly onMove: (id: string, delta: -1 | 1) => void;
  readonly onPick: (id: string, on: boolean) => void;
  readonly onSwitch: (id: string, enabled: boolean) => void;
  readonly onDuplicate: (id: string) => void;
  readonly onArchive: (id: string) => void;
  readonly onConfirmArchive: (id: string) => void;
  readonly onOpen: (id: string) => void;
}) {
  const { t } = useTranslation();
  const label = group === null ? t("rule.ungrouped") : group.name;
  if (group === null && rules.length === 0) {
    return null;
  }
  return (
    <section data-testid={`${RULE}-section-${group === null ? "none" : group.id}`}>
      <button data-testid={`${RULE}-fold-${group === null ? "none" : group.id}`} type="button" onClick={onToggle}>
        {`${hidden ? t("rule.show") : t("rule.hide")} ${label}`}
      </button>
      {hidden ? null : rules.map((rule) => (
        <RuleCard
          key={rule.id}
          rule={rule}
          allowed={allowed}
          first={order[0] === rule.id}
          last={order.at(-1) === rule.id}
          picked={picked.includes(rule.id)}
          confirm={confirm === rule.id}
          onMove={onMove}
          onPick={onPick}
          onSwitch={onSwitch}
          onDuplicate={onDuplicate}
          onArchive={onArchive}
          onConfirmArchive={onConfirmArchive}
          onOpen={onOpen}
        />
      ))}
    </section>
  );
}

function RuleCard({
  rule,
  allowed,
  first,
  last,
  picked,
  confirm,
  onMove,
  onPick,
  onSwitch,
  onDuplicate,
  onArchive,
  onConfirmArchive,
  onOpen,
}: {
  readonly rule: RuleRow;
  readonly allowed: boolean;
  readonly first: boolean;
  readonly last: boolean;
  readonly picked: boolean;
  readonly confirm: boolean;
  readonly onMove: (id: string, delta: -1 | 1) => void;
  readonly onPick: (id: string, on: boolean) => void;
  readonly onSwitch: (id: string, enabled: boolean) => void;
  readonly onDuplicate: (id: string) => void;
  readonly onArchive: (id: string) => void;
  readonly onConfirmArchive: (id: string) => void;
  readonly onOpen: (id: string) => void;
}) {
  const { t } = useTranslation();
  const percent = overridePercent(rule.overridden, rule.hitsTotal);
  return (
    <article
      data-testid={`${RULE}-row-${rule.id}`}
      onKeyDown={(event) => {
        const delta = moveKey(event.key, event.altKey);
        if (delta === null || !allowed) {
          return;
        }
        event.preventDefault();
        onMove(rule.id, delta);
      }}
    >
      <input
        data-testid={`${RULE}-pick-${rule.id}`}
        type="checkbox"
        checked={picked}
        onChange={(event) => { onPick(rule.id, event.currentTarget.checked); }}
      />
      <a data-testid={`${RULE}-name-${rule.id}`} href={`/rules/${rule.id}`} onClick={(event) => { event.preventDefault(); onOpen(rule.id); }}>{rule.name}</a>
      <p data-testid={`${RULE}-priority-${rule.id}`}>{`${t("rule.priority")} ${rule.priority === null ? "" : String(rule.priority)}`}</p>
      <p data-testid={`${RULE}-action-${rule.id}`}>{rule.action}</p>
      <p data-testid={`${RULE}-hits-${rule.id}`}>{`${t("rule.hits")} ${t("rule.hits_count", { recent: rule.hits30, total: rule.hitsTotal })}`}</p>
      <p data-testid={`${RULE}-override-${rule.id}`}>{percent === null ? t("rule.override") : t("rule.override_pct", { percent })}</p>
      <ul>
        {rule.lint.map((code) => <li key={code} data-testid={`${RULE}-lint-${rule.id}`}>{code}</li>)}
      </ul>
      <input
        data-testid={`${RULE}-switch-${rule.id}`}
        type="checkbox"
        checked={rule.enabled}
        onChange={(event) => { onSwitch(rule.id, event.currentTarget.checked); }}
      />
      <button data-testid={`${RULE}-up-${rule.id}`} type="button" disabled={!allowed || first} onClick={() => { onMove(rule.id, -1); }}>{t("rule.up")}</button>
      <button data-testid={`${RULE}-down-${rule.id}`} type="button" disabled={!allowed || last} onClick={() => { onMove(rule.id, 1); }}>{t("rule.down")}</button>
      <button data-testid={`${RULE}-duplicate-${rule.id}`} type="button" onClick={() => { onDuplicate(rule.id); }}>{t("rule.duplicate")}</button>
      {confirm ? (
        <button data-testid={`${RULE}-archive-confirm-${rule.id}`} type="button" onClick={() => { onConfirmArchive(rule.id); }}>{t("rule.confirm")}</button>
      ) : (
        <button data-testid={`${RULE}-archive-${rule.id}`} type="button" onClick={() => { onArchive(rule.id); }}>{t("rule.archive")}</button>
      )}
    </article>
  );
}

function BulkBar({
  groups,
  picked,
  moveGroup,
  onMoveGroup,
  onBulk,
}: {
  readonly groups: readonly RuleGroup[];
  readonly picked: readonly string[];
  readonly moveGroup: string;
  readonly onMoveGroup: (id: string) => void;
  readonly onBulk: (op: BulkOp) => void;
}) {
  const { t } = useTranslation();
  if (picked.length === 0) {
    return null;
  }
  return (
    <div data-testid={`${RULE}-bulk`}>
      <button data-testid={`${RULE}-bulk-enable`} type="button" onClick={() => { onBulk("enable"); }}>{t("rule.enable")}</button>
      <button data-testid={`${RULE}-bulk-disable`} type="button" onClick={() => { onBulk("disable"); }}>{t("rule.disable")}</button>
      <button data-testid={`${RULE}-bulk-archive`} type="button" onClick={() => { onBulk("archive"); }}>{t("rule.archive")}</button>
      <label>
        {t("rule.move")}
        <select data-testid={`${RULE}-bulk-group`} value={moveGroup} onChange={(event) => { onMoveGroup(event.currentTarget.value); }}>
          <option value={BLANK}>{t("rule.any")}</option>
          {groups.map((group) => <option key={group.id} value={group.id}>{group.name}</option>)}
        </select>
      </label>
      <button data-testid={`${RULE}-bulk-move`} type="button" disabled={moveGroup === ""} onClick={() => { onBulk("move"); }}>{t("rule.move")}</button>
    </div>
  );
}

function Wait({ failure, onRetry }: { readonly failure: string | null; readonly onRetry: () => void }) {
  const { t, i18n } = useTranslation();
  if (failure !== null) {
    return (
      <section data-testid={`${RULE}-error-panel`}>
        <p data-testid={`${RULE}-error`}>{errorText(i18n, failure)}</p>
        <button data-testid={`${RULE}-retry`} type="button" onClick={onRetry}>{t("dash.retry")}</button>
      </section>
    );
  }
  return <p data-testid={`${RULE}-loading`}>{t("dash.loading")}</p>;
}

function useBundle(actions: RulesActions, path: string, nonce: number): { readonly bundle: RuleBundle | null; readonly failure: string | null } {
  const [bundle, setBundle] = useState<RuleBundle | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    void actions.load(path).then((page) => {
      if (!live) {
        return;
      }
      if ("code" in page) {
        setFailure(page.code);
        setBundle(null);
        return;
      }
      setFailure(null);
      setBundle(page);
    });
    return () => { live = false; };
  }, [actions, path, nonce]);
  return { bundle, failure };
}

function finish(result: { readonly code: string } | null, setFailure: (code: string | null) => void, onChanged: () => void): void {
  if (result !== null) {
    setFailure(result.code);
  } else {
    setFailure(null);
  }
  onChanged();
}

function runBulk(
  actions: RulesActions,
  op: BulkOp,
  ids: readonly string[],
  groupId: string,
  setFailure: (code: string | null) => void,
  setUpdated: (count: number | null) => void,
  onChanged: () => void,
): Promise<void> {
  return actions.bulk(op, ids, groupId).then((result) => {
    if ("code" in result) {
      setFailure(result.code);
      setUpdated(null);
      return;
    }
    setFailure(null);
    setUpdated(result.updated);
    onChanged();
  });
}

function move(
  order: readonly string[],
  id: string,
  delta: -1 | 1,
  allowed: boolean,
  setOrder: (ids: readonly string[]) => void,
): void {
  if (!allowed) {
    return;
  }
  const next = moveId(order, id, delta);
  if (next !== null) {
    setOrder(next);
  }
}

function toggle(ids: readonly string[], id: string, on = !ids.includes(id)): readonly string[] {
  const rest = ids.filter((item) => item !== id);
  if (!on) {
    return rest;
  }
  return [...rest, id];
}

function idsOf(key: string): readonly string[] {
  if (key === "") {
    return [];
  }
  return key.split("\n");
}

function enabledChoice(value: string): RuleQuery["enabled"] {
  if (value === YES || value === NO) {
    return value;
  }
  return "";
}

function originChoice(value: string): string {
  for (const origin of ORIGINS) {
    if (origin === value) {
      return origin;
    }
  }
  return "";
}

function originLabel(origin: RuleOrigin): "rule.origin_manual" | "rule.origin_transaction" | "rule.origin_suggestion" | "rule.origin_imported" {
  if (origin === "from_transaction") {
    return "rule.origin_transaction";
  }
  if (origin === "suggestion") {
    return "rule.origin_suggestion";
  }
  if (origin === "imported") {
    return "rule.origin_imported";
  }
  return "rule.origin_manual";
}
