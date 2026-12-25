import { useState } from "react";
import { useTranslation } from "react-i18next";

import type { LegacySave, TaxonomyActions } from "../api/taxonomy.ts";
import type { Failure } from "../api/outcome.ts";
import type { Locale } from "../domain/format.ts";
import {
  budgetsFor,
  CATEGORY_KINDS,
  exportDialect,
  exportHref,
  exportQuery,
  labelBody,
  missingEnglish,
  ruleNames,
  settingsTab,
  SETTINGS_TABS,
  TAG_KINDS,
  tagKind,
  taxonomyTab,
  TAXONOMY_TABS,
  type BudgetClass,
  type CategoryKind,
  type SettingsTab,
  type TagKind,
  type TaxCategory,
  type TaxonomyTab,
  type TaxTag,
} from "../domain/taxonomy.ts";
import { reportWindow } from "../domain/household.ts";
import { useAction, useLoad } from "./remote.ts";
import { Alert, Reloaded, Waiting } from "./Remote.tsx";

const TAX = "tax";
const SET = "set";
const RFC = "rfc4180";
const EXCEL = "excel-pt";
const NEW = "new";
const SUB = "sub";

/** Categorias: bilingual labels, tags, and the legacy map. Nothing here registers a line. */
export function TaxonomyScreen({
  path,
  actions,
  onNavigate,
}: {
  readonly path: string;
  readonly actions: TaxonomyActions;
  readonly onNavigate: (path: string) => void;
}) {
  const { t } = useTranslation();
  const tab = taxonomyTab(path);
  return (
    <section>
      <nav>
        {TAXONOMY_TABS.map((item) => (
          <a
            key={item}
            data-testid={`${TAX}-tab-${item}`}
            href={tabHref(item)}
            aria-current={tab === item ? "page" : undefined}
            onClick={(event) => { event.preventDefault(); onNavigate(tabHref(item)); }}
          >
            {t(tabLabel(item))}
          </a>
        ))}
      </nav>
      {tab === "tags" ? <TagPane actions={actions} /> : null}
      {tab === "legacy" ? <LegacyPane actions={actions} /> : null}
      {tab === "categories" ? <CategoryPane actions={actions} /> : null}
    </section>
  );
}

/** Definições: the signed-in language, and a CSV of confirmed allocations. */
export function SettingsScreen({
  path,
  actions,
  onNavigate,
  onLocale,
  now = new Date(),
}: {
  readonly path: string;
  readonly actions: TaxonomyActions;
  readonly onNavigate: (path: string) => void;
  readonly onLocale: (locale: Locale) => void;
  readonly now?: Date;
}) {
  const { t, i18n } = useTranslation();
  const tab = settingsTab(path);
  return (
    <section>
      <nav>
        {SETTINGS_TABS.map((item) => (
          <a
            key={item}
            data-testid={`${SET}-tab-${item}`}
            href={settingsHref(item)}
            aria-current={tab === item ? "page" : undefined}
            onClick={(event) => { event.preventDefault(); onNavigate(settingsHref(item)); }}
          >
            {t(settingsLabel(item))}
          </a>
        ))}
      </nav>
      {tab === "export" ? (
        <ExportPane path={path} actions={actions} onNavigate={onNavigate} now={now} language={i18n.language} />
      ) : (
        <LanguagePane locale={i18n.language} onLocale={onLocale} />
      )}
    </section>
  );
}

function CategoryPane({ actions }: { readonly actions: TaxonomyActions }) {
  const { t } = useTranslation();
  const [onlyMissing, setOnlyMissing] = useState(false);
  const [picked, setPicked] = useState("");
  const [created, setCreated] = useState<readonly string[]>([]);
  const loaded = useLoad(actions.loadCategories);
  if (loaded.value === null) {
    return <Waiting prefix={TAX} failure={loaded.failure} onRetry={loaded.reload} />;
  }
  const items = loaded.value.items;
  const shown = items.filter((item) => !onlyMissing || missingEnglish(item.label));
  const selected = items.find((item) => item.id === picked) ?? null;
  return (
    <div>
      <Reloaded prefix={TAX} load={loaded} />
      <label>
        {t("tax.missing")}
        <input
          data-testid={`${TAX}-missing`}
          type="checkbox"
          checked={onlyMissing}
          onChange={(event) => { setOnlyMissing(event.currentTarget.checked); }}
        />
      </label>
      {shown.length === 0 ? <p data-testid={`${TAX}-empty`}>{t("tax.empty")}</p> : null}
      <ul>
        {shown.map((item) => (
          <li key={item.id}>
            <button data-testid={`${TAX}-open-${item.code}`} type="button" onClick={() => { setPicked(item.id); }}>
              {item.code}
            </button>
          </li>
        ))}
      </ul>
      {selected === null ? null : (
        <CategoryForm key={selected.id} category={selected} actions={actions} onSaved={loaded.reload} />
      )}
      <CreateCategory actions={actions} onSaved={loaded.reload} />
      <CreateSubcategory categories={items} actions={actions} onCreated={(code) => { setCreated((value) => [...value, code]); }} />
      <ul>
        {created.map((code) => <li key={code} data-testid={`${TAX}-created`}>{`${t("tax.created")} ${code}`}</li>)}
      </ul>
    </div>
  );
}

function CategoryForm({
  category,
  actions,
  onSaved,
}: {
  readonly category: TaxCategory;
  readonly actions: TaxonomyActions;
  readonly onSaved: () => void;
}) {
  const { t } = useTranslation();
  const [pt, setPt] = useState(category.label.pt);
  const [en, setEn] = useState(category.label.en);
  const [budget, setBudget] = useState(budgetOf(category.budget, category.kind));
  const [sort, setSort] = useState(String(category.sort));
  const [active, setActive] = useState(category.active);
  const [disableRules, setDisableRules] = useState(false);
  const saving = useAction(category.id);
  const label = labelBody(pt, en);
  const order = integer(sort);
  const ready = label !== null && order !== null;
  return (
    <form
      data-testid={`${TAX}-edit`}
      onSubmit={(event) => {
        event.preventDefault();
        if (label === null || order === null) {
          return;
        }
        const body = { id: category.id, label, budget, sort: order, active, disableRules };
        saving.run(() => actions.saveCategory(body), onSaved);
      }}
    >
      <LabelFields pt={pt} en={en} onPt={setPt} onEn={setEn} />
      <BudgetSelect kind={category.kind} budget={budget} onChange={setBudget} />
      <SortField value={sort} onChange={setSort} />
      <label>
        {t("tax.active")}
        <input data-testid={`${TAX}-active`} type="checkbox" checked={active} onChange={(event) => { setActive(event.currentTarget.checked); }} />
      </label>
      <label>
        {t("tax.disable_rules")}
        <input
          data-testid={`${TAX}-disable-rules`}
          type="checkbox"
          checked={disableRules}
          onChange={(event) => { setDisableRules(event.currentTarget.checked); }}
        />
      </label>
      <Refusal failure={saving.failure} />
      <button data-testid={`${TAX}-save`} type="submit" disabled={!ready}>{t("tax.save")}</button>
    </form>
  );
}

function CreateCategory({ actions, onSaved }: { readonly actions: TaxonomyActions; readonly onSaved: () => void }) {
  const { t } = useTranslation();
  const [code, setCode] = useState("");
  const [pt, setPt] = useState("");
  const [en, setEn] = useState("");
  const [kind, setKind] = useState<CategoryKind>("expense");
  const [budget, setBudget] = useState<BudgetClass>("discretionary");
  const [sort, setSort] = useState("0");
  const creating = useAction();
  const label = labelBody(pt, en);
  const order = integer(sort);
  const ready = code.trim() !== "" && label !== null && order !== null;
  return (
    <form
      data-testid={`${TAX}-create`}
      onSubmit={(event) => {
        event.preventDefault();
        if (label === null || order === null) {
          return;
        }
        creating.run(() => actions.createCategory({ code: code.trim(), label, kind, budget, sort: order }), onSaved);
      }}
    >
      <label>
        {t("tax.code")}
        <input data-testid={`${TAX}-code`} value={code} onChange={(event) => { setCode(event.currentTarget.value); }} />
      </label>
      <LabelFields pt={pt} en={en} onPt={setPt} onEn={setEn} prefix={NEW} />
      <KindSelect kind={kind} onChange={(next) => { setKind(next); setBudget(budgetsFor(next)[0] ?? "none"); }} />
      <BudgetSelect kind={kind} budget={budget} onChange={setBudget} prefix={NEW} />
      <SortField value={sort} onChange={setSort} prefix={NEW} />
      <Alert testId={`${TAX}-create-error`} failure={creating.failure} />
      <button data-testid={`${TAX}-create-save`} type="submit" disabled={!ready}>{t("tax.create")}</button>
    </form>
  );
}

function CreateSubcategory({
  categories,
  actions,
  onCreated,
}: {
  readonly categories: readonly TaxCategory[];
  readonly actions: TaxonomyActions;
  readonly onCreated: (code: string) => void;
}) {
  const { t } = useTranslation();
  const [categoryId, setCategoryId] = useState(categories[0]?.id ?? "");
  const [code, setCode] = useState("");
  const [pt, setPt] = useState("");
  const [en, setEn] = useState("");
  const creating = useAction();
  const label = labelBody(pt, en);
  const ready = categoryId !== "" && code.trim() !== "" && label !== null;
  if (categories.length === 0) {
    return null;
  }
  return (
    <form
      data-testid={`${TAX}-sub`}
      onSubmit={(event) => {
        event.preventDefault();
        if (label === null) {
          return;
        }
        creating.run(() => actions.createSubcategory({ categoryId, code: code.trim(), label }), (result) => {
          setCode("");
          onCreated(result.code);
        });
      }}
    >
      <label>
        {t("tax.subcategory")}
        <select data-testid={`${TAX}-sub-category`} value={categoryId} onChange={(event) => { setCategoryId(event.currentTarget.value); }}>
          {categories.map((item) => <option key={item.id} value={item.id}>{item.code}</option>)}
        </select>
      </label>
      <label>
        {t("tax.code")}
        <input data-testid={`${TAX}-sub-code`} value={code} onChange={(event) => { setCode(event.currentTarget.value); }} />
      </label>
      <LabelFields pt={pt} en={en} onPt={setPt} onEn={setEn} prefix={SUB} />
      <Alert testId={`${TAX}-sub-error`} failure={creating.failure} />
      <button data-testid={`${TAX}-sub-save`} type="submit" disabled={!ready}>{t("tax.add_sub")}</button>
    </form>
  );
}

function TagPane({ actions }: { readonly actions: TaxonomyActions }) {
  const { t } = useTranslation();
  const [picked, setPicked] = useState("");
  const loaded = useLoad(actions.loadTags);
  if (loaded.value === null) {
    return <Waiting prefix={`${TAX}-tags`} failure={loaded.failure} onRetry={loaded.reload} />;
  }
  const items = loaded.value.items;
  const selected = items.find((item) => item.id === picked) ?? null;
  return (
    <div>
      <Reloaded prefix={`${TAX}-tags`} load={loaded} />
      {items.length === 0 ? <p data-testid={`${TAX}-tags-empty`}>{t("tax.empty")}</p> : null}
      <ul>
        {items.map((item) => (
          <li key={item.id}>
            <button data-testid={`${TAX}-tag-${item.name}`} type="button" onClick={() => { setPicked(item.id); }}>{item.name}</button>
          </li>
        ))}
      </ul>
      {selected === null ? null : (
        <TagForm key={selected.id} tag={selected} actions={actions} onSaved={loaded.reload} />
      )}
      <CreateTag actions={actions} onSaved={loaded.reload} />
    </div>
  );
}

function TagForm({
  tag,
  actions,
  onSaved,
}: {
  readonly tag: TaxTag;
  readonly actions: TaxonomyActions;
  readonly onSaved: () => void;
}) {
  const { t } = useTranslation();
  const [name, setName] = useState(tag.name);
  const [kind, setKind] = useState<TagKind>(tagKind(tag.kind));
  const saving = useAction(tag.id);
  return (
    <form
      data-testid={`${TAX}-tag-edit`}
      onSubmit={(event) => {
        event.preventDefault();
        if (name.trim() === "") {
          return;
        }
        saving.run(() => actions.saveTag({ id: tag.id, name: name.trim(), kind }), onSaved);
      }}
    >
      <NameField value={name} onChange={setName} />
      <TagKindSelect kind={kind} onChange={setKind} />
      <Alert testId={`${TAX}-tag-error`} failure={saving.failure} />
      <button data-testid={`${TAX}-tag-save`} type="submit" disabled={name.trim() === ""}>{t("tax.save")}</button>
    </form>
  );
}

function CreateTag({ actions, onSaved }: { readonly actions: TaxonomyActions; readonly onSaved: () => void }) {
  const { t } = useTranslation();
  const [name, setName] = useState("");
  const [kind, setKind] = useState<TagKind>("trip");
  const creating = useAction();
  return (
    <form
      data-testid={`${TAX}-tag-create`}
      onSubmit={(event) => {
        event.preventDefault();
        if (name.trim() === "") {
          return;
        }
        creating.run(() => actions.createTag({ id: "", name: name.trim(), kind }), () => {
          setName("");
          onSaved();
        });
      }}
    >
      <NameField value={name} onChange={setName} prefix={NEW} />
      <TagKindSelect kind={kind} onChange={setKind} prefix={NEW} />
      <Alert testId={`${TAX}-tag-create-error`} failure={creating.failure} />
      <button data-testid={`${TAX}-tag-create-save`} type="submit" disabled={name.trim() === ""}>{t("tax.create")}</button>
    </form>
  );
}

function LegacyPane({ actions }: { readonly actions: TaxonomyActions }) {
  const { t } = useTranslation();
  const [picked, setPicked] = useState("");
  const [edit, setEdit] = useState<LegacySave | null>(null);
  const loaded = useLoad(actions.loadLegacy);
  const tags = useLoad(actions.loadTags);
  if (loaded.value === null) {
    return <Waiting prefix={`${TAX}-legacy`} failure={loaded.failure} onRetry={loaded.reload} />;
  }
  const items = loaded.value.items;
  const selected = items.find((item) => item.id === picked) ?? null;
  return (
    <div>
      <Reloaded prefix={`${TAX}-legacy`} load={loaded} />
      <Reloaded prefix={`${TAX}-legacy-tags`} load={tags} />
      {items.length === 0 ? <p data-testid={`${TAX}-legacy-empty`}>{t("tax.empty")}</p> : null}
      <ul>
        {items.map((item) => (
          <li key={item.id}>
            <button data-testid={`${TAX}-legacy-${item.legacyLabel}`} type="button" onClick={() => { setPicked(item.id); setEdit((held) => held?.id === item.id ? held : null); }}>
              {item.legacyLabel}
            </button>
          </li>
        ))}
      </ul>
      {selected === null ? null : (
        <LegacyForm
          key={selected.id}
          row={selected}
          edit={edit}
          onChange={setEdit}
          tags={tags.value?.items ?? []}
          actions={actions}
          onSaved={loaded.reload}
        />
      )}
      <CreateLegacy actions={actions} onSaved={loaded.reload} />
      <LegacyApply actions={actions} edit={edit} />
    </div>
  );
}

function LegacyApply({ actions, edit }: { readonly actions: TaxonomyActions; readonly edit: LegacySave | null }) {
  const { t } = useTranslation();
  const [applied, setApplied] = useState<number | null>(null);
  const applying = useAction();
  return (
    <>
      <button
        data-testid={`${TAX}-apply`}
        type="button"
        onClick={() => {
          setApplied(null);
          applying.run(() => applyShown(actions, edit), (result) => { setApplied(result.applied); });
        }}
      >
        {t("tax.apply")}
      </button>
      {applied === null ? null : <p data-testid={`${TAX}-applied`}>{t("tax.applied_count", { count: applied })}</p>}
      <Alert testId={`${TAX}-apply-error`} failure={applying.failure} />
    </>
  );
}

/** Apply reads stored mappings, so an edit still on screen is saved first. */
async function applyShown(actions: TaxonomyActions, edit: LegacySave | null) {
  const failed = edit === null ? null : await actions.saveLegacy(legacyBody(edit));
  return failed ?? actions.applyLegacy();
}

function legacyBody({ id, subcategoryId, tagIds }: LegacySave): LegacySave {
  return { id, subcategoryId: subcategoryId.trim(), tagIds };
}

function LegacyForm({
  row,
  edit,
  onChange,
  tags,
  actions,
  onSaved,
}: {
  readonly row: LegacySave;
  /** What the person typed, which wins over the stored row it belongs to. */
  readonly edit: LegacySave | null;
  readonly onChange: (value: LegacySave) => void;
  readonly tags: readonly TaxTag[];
  readonly actions: TaxonomyActions;
  readonly onSaved: () => void;
}) {
  const { t } = useTranslation();
  const value = edit?.id === row.id ? edit : row;
  const { id, subcategoryId, tagIds } = value;
  const saving = useAction(id);
  return (
    <form
      data-testid={`${TAX}-legacy-edit`}
      onSubmit={(event) => {
        event.preventDefault();
        saving.run(() => actions.saveLegacy(legacyBody(value)), onSaved);
      }}
    >
      <label>
        {t("tax.subcategory")}
        <input data-testid={`${TAX}-legacy-sub`} value={subcategoryId} onChange={(event) => { onChange({ id, tagIds, subcategoryId: event.currentTarget.value }); }} />
      </label>
      <fieldset>
        {tags.map((tag) => (
          <label key={tag.id}>
            {tag.name}
            <input
              data-testid={`${TAX}-legacy-tag-${tag.name}`}
              type="checkbox"
              checked={tagIds.includes(tag.id)}
              onChange={(event) => { onChange({ id, subcategoryId, tagIds: toggleId(tagIds, tag.id, event.currentTarget.checked) }); }}
            />
          </label>
        ))}
      </fieldset>
      <Alert testId={`${TAX}-legacy-error`} failure={saving.failure} />
      <button data-testid={`${TAX}-legacy-save`} type="submit">{t("tax.save")}</button>
    </form>
  );
}

function CreateLegacy({ actions, onSaved }: { readonly actions: TaxonomyActions; readonly onSaved: () => void }) {
  const { t } = useTranslation();
  const [category, setCategory] = useState("");
  const [label, setLabel] = useState("");
  const creating = useAction();
  const ready = category.trim() !== "" && label.trim() !== "";
  return (
    <form
      data-testid={`${TAX}-legacy-create`}
      onSubmit={(event) => {
        event.preventDefault();
        if (!ready) {
          return;
        }
        creating.run(() => actions.createLegacy({ legacyCategory: category.trim(), legacyLabel: label.trim() }), onSaved);
      }}
    >
      <label>
        {t("tax.legacy_category")}
        <input data-testid={`${TAX}-legacy-category`} value={category} onChange={(event) => { setCategory(event.currentTarget.value); }} />
      </label>
      <label>
        {t("tax.legacy_label")}
        <input data-testid={`${TAX}-legacy-label`} value={label} onChange={(event) => { setLabel(event.currentTarget.value); }} />
      </label>
      <Alert testId={`${TAX}-legacy-create-error`} failure={creating.failure} />
      <button data-testid={`${TAX}-legacy-create-save`} type="submit" disabled={!ready}>{t("tax.create")}</button>
    </form>
  );
}

function LanguagePane({ locale, onLocale }: { readonly locale: string; readonly onLocale: (locale: Locale) => void }) {
  const { t } = useTranslation();
  return (
    <div>
      <button data-testid={`${SET}-locale-pt`} type="button" aria-pressed={locale === "pt-PT"} onClick={() => { onLocale("pt-PT"); }}>
        {t("locale.pt")}
      </button>
      <button data-testid={`${SET}-locale-en`} type="button" aria-pressed={locale.startsWith("en")} onClick={() => { onLocale("en"); }}>
        {t("locale.en")}
      </button>
    </div>
  );
}

function ExportPane({
  path,
  actions,
  onNavigate,
  now,
  language,
}: {
  readonly path: string;
  readonly actions: TaxonomyActions;
  readonly onNavigate: (path: string) => void;
  readonly now: Date;
  readonly language: string;
}) {
  const { t } = useTranslation();
  const window = reportWindow(path, now);
  const dialect = exportDialect(path);
  const exporting = useAction(`${path} ${language}`);
  const [ready, setReady] = useState("");
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        const query = exportQuery(path, now, exportLang(language), dialect);
        setReady("");
        exporting.run(() => actions.loadExport(query), (result) => {
          setReady(result.text);
          offerDownload(result.text);
        });
      }}
    >
      <label>
        {t("set.from")}
        <input
          data-testid={`${SET}-from`}
          type="date"
          value={window.from}
          onChange={(event) => { onNavigate(exportHref({ from: event.currentTarget.value, to: window.to, group: window.group }, dialect)); }}
        />
      </label>
      <label>
        {t("set.to")}
        <input
          data-testid={`${SET}-to`}
          type="date"
          value={window.to}
          onChange={(event) => { onNavigate(exportHref({ from: window.from, to: event.currentTarget.value, group: window.group }, dialect)); }}
        />
      </label>
      <label>
        {t("set.dialect")}
        <select
          data-testid={`${SET}-dialect`}
          value={dialect}
          onChange={(event) => {
            onNavigate(exportHref(window, event.currentTarget.value === EXCEL ? EXCEL : RFC));
          }}
        >
          <option value={RFC}>{t("set.rfc")}</option>
          <option value={EXCEL}>{t("set.excel")}</option>
        </select>
      </label>
      <Alert testId={`${SET}-error`} failure={exporting.failure} />
      {ready === "" ? null : <p data-testid={`${SET}-ready`}>{ready}</p>}
      <button data-testid={`${SET}-download`} type="submit">{t("set.download")}</button>
    </form>
  );
}

function LabelFields({
  pt,
  en,
  onPt,
  onEn,
  prefix = "edit",
}: {
  readonly pt: string;
  readonly en: string;
  readonly onPt: (value: string) => void;
  readonly onEn: (value: string) => void;
  readonly prefix?: string;
}) {
  const { t } = useTranslation();
  return (
    <div>
      <label>
        {t("tax.pt")}
        <input data-testid={`${TAX}-${prefix}-pt`} value={pt} onChange={(event) => { onPt(event.currentTarget.value); }} />
      </label>
      <label>
        {t("tax.en")}
        <input data-testid={`${TAX}-${prefix}-en`} value={en} onChange={(event) => { onEn(event.currentTarget.value); }} />
      </label>
    </div>
  );
}

function KindSelect({ kind, onChange }: { readonly kind: CategoryKind; readonly onChange: (kind: CategoryKind) => void }) {
  const { t } = useTranslation();
  return (
    <label>
      {t("tax.kind")}
      <select
        data-testid={`${TAX}-kind`}
        value={kind}
        onChange={(event) => { onChange(categoryKindOf(event.currentTarget.value)); }}
      >
        {CATEGORY_KINDS.map((item) => <option key={item} value={item}>{t(kindLabel(item))}</option>)}
      </select>
    </label>
  );
}

function BudgetSelect({
  kind,
  budget,
  onChange,
  prefix = "edit",
}: {
  readonly kind: string;
  readonly budget: BudgetClass;
  readonly onChange: (budget: BudgetClass) => void;
  readonly prefix?: string;
}) {
  const { t } = useTranslation();
  return (
    <label>
      {t("tax.budget")}
      <select
        data-testid={`${TAX}-${prefix}-budget`}
        value={budget}
        onChange={(event) => { onChange(budgetOf(event.currentTarget.value, kind)); }}
      >
        {budgetsFor(kind).map((item) => <option key={item} value={item}>{t(budgetLabel(item))}</option>)}
      </select>
    </label>
  );
}

function TagKindSelect({
  kind,
  onChange,
  prefix = "edit",
}: {
  readonly kind: TagKind;
  readonly onChange: (kind: TagKind) => void;
  readonly prefix?: string;
}) {
  const { t } = useTranslation();
  return (
    <label>
      {t("tax.kind")}
      <select
        data-testid={`${TAX}-${prefix}-tag-kind`}
        value={kind}
        onChange={(event) => { onChange(tagKind(event.currentTarget.value)); }}
      >
        {TAG_KINDS.map((item) => <option key={item} value={item}>{t(tagLabel(item))}</option>)}
      </select>
    </label>
  );
}

function SortField({ value, onChange, prefix = "edit" }: { readonly value: string; readonly onChange: (value: string) => void; readonly prefix?: string }) {
  const { t } = useTranslation();
  return (
    <label>
      {t("tax.sort")}
      <input data-testid={`${TAX}-${prefix}-sort`} value={value} onChange={(event) => { onChange(event.currentTarget.value); }} />
    </label>
  );
}

function NameField({ value, onChange, prefix = "edit" }: { readonly value: string; readonly onChange: (value: string) => void; readonly prefix?: string }) {
  const { t } = useTranslation();
  return (
    <label>
      {t("tax.name")}
      <input data-testid={`${TAX}-${prefix}-name`} value={value} onChange={(event) => { onChange(event.currentTarget.value); }} />
    </label>
  );
}

/** A refusal, with the rules that still name the category when the engine listed them. */
function Refusal({ failure }: { readonly failure: Failure | null }) {
  const names = ruleNames(failure?.body);
  return (
    <div>
      <Alert testId={`${TAX}-error`} failure={failure} />
      {names.length === 0 ? null : (
        <ul data-testid={`${TAX}-rules`}>
          {names.map((name) => <li key={name}>{name}</li>)}
        </ul>
      )}
    </div>
  );
}


function tabHref(tab: TaxonomyTab): string {
  if (tab === "tags") {
    return "/categories/tags";
  }
  if (tab === "legacy") {
    return "/categories/legacy";
  }
  return "/categories";
}

function tabLabel(tab: TaxonomyTab): "tax.categories" | "tax.tags" | "tax.legacy" {
  if (tab === "tags") {
    return "tax.tags";
  }
  if (tab === "legacy") {
    return "tax.legacy";
  }
  return "tax.categories";
}

function settingsHref(tab: SettingsTab): string {
  return tab === "export" ? "/settings/inputs" : "/settings/profile";
}

function settingsLabel(tab: SettingsTab): "set.language" | "set.export" {
  return tab === "export" ? "set.export" : "set.language";
}

function kindLabel(kind: CategoryKind): "tax.kind_expense" | "tax.kind_income" | "tax.kind_transfer" | "tax.kind_investment" | "tax.kind_settlement" | "tax.kind_withdrawal" {
  if (kind === "income") {
    return "tax.kind_income";
  }
  if (kind === "transfer") {
    return "tax.kind_transfer";
  }
  if (kind === "investment") {
    return "tax.kind_investment";
  }
  if (kind === "settlement") {
    return "tax.kind_settlement";
  }
  if (kind === "withdrawal") {
    return "tax.kind_withdrawal";
  }
  return "tax.kind_expense";
}

function budgetLabel(budget: BudgetClass): "tax.fixed" | "tax.discretionary" | "tax.none" {
  if (budget === "fixed") {
    return "tax.fixed";
  }
  if (budget === "discretionary") {
    return "tax.discretionary";
  }
  return "tax.none";
}

function tagLabel(kind: TagKind): "tax.tag_trip" | "tax.tag_event" | "tax.tag_project" | "tax.tag_person" | "tax.tag_misc" {
  if (kind === "event") {
    return "tax.tag_event";
  }
  if (kind === "project") {
    return "tax.tag_project";
  }
  if (kind === "person") {
    return "tax.tag_person";
  }
  if (kind === "other") {
    return "tax.tag_misc";
  }
  return "tax.tag_trip";
}

function categoryKindOf(value: string): CategoryKind {
  for (const item of CATEGORY_KINDS) {
    if (item === value) {
      return item;
    }
  }
  return "expense";
}

function budgetOf(value: string, kind: string): BudgetClass {
  const allowed = budgetsFor(kind);
  for (const item of allowed) {
    if (item === value) {
      return item;
    }
  }
  return allowed[0] ?? "none";
}

function integer(value: string): number | null {
  if (!/^-?\d+$/.test(value)) {
    return null;
  }
  return Number(value);
}

function toggleId(ids: readonly string[], id: string, on: boolean): readonly string[] {
  const rest = ids.filter((item) => item !== id);
  if (!on) {
    return rest;
  }
  return [...rest, id];
}

function exportLang(language: string): "pt-PT" | "en" {
  return language.toLowerCase().startsWith("en") ? "en" : "pt-PT";
}

function offerDownload(text: string): void {
  if (typeof URL.createObjectURL !== "function") {
    return;
  }
  const url = URL.createObjectURL(new Blob([text], { type: "text/csv" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = "transactions.csv";
  link.click();
  URL.revokeObjectURL(url);
}
