import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

import type { TaxonomyActions, TaxRefusal } from "../api/taxonomy.ts";
import type { Locale } from "../domain/format.ts";
import {
  budgetsFor,
  CATEGORY_KINDS,
  exportDialect,
  exportHref,
  exportQuery,
  labelBody,
  missingEnglish,
  settingsTab,
  SETTINGS_TABS,
  TAG_KINDS,
  tagKind,
  taxonomyTab,
  TAXONOMY_TABS,
  type BudgetClass,
  type CategoryKind,
  type LegacyMap,
  type SettingsTab,
  type TagKind,
  type TaxCategory,
  type TaxonomyTab,
  type TaxTag,
} from "../domain/taxonomy.ts";
import { reportWindow } from "../domain/household.ts";
import { errorText } from "../i18n/messages.ts";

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
  const [nonce, setNonce] = useState(0);
  const [onlyMissing, setOnlyMissing] = useState(false);
  const [picked, setPicked] = useState("");
  const [created, setCreated] = useState<readonly string[]>([]);
  const loaded = useItems(actions.loadCategories, nonce);
  if (loaded.items === null) {
    return <Wait prefix={TAX} failure={loaded.failure} onRetry={() => { setNonce((value) => value + 1); }} />;
  }
  const shown = loaded.items.filter((item) => !onlyMissing || missingEnglish(item.label));
  const selected = loaded.items.find((item) => item.id === picked) ?? null;
  return (
    <div>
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
        <CategoryForm key={selected.id} category={selected} actions={actions} onSaved={() => { setNonce((value) => value + 1); }} />
      )}
      <CreateCategory actions={actions} onSaved={() => { setNonce((value) => value + 1); }} />
      <CreateSubcategory categories={loaded.items} actions={actions} onCreated={(code) => { setCreated((value) => [...value, code]); }} />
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
  const [failure, setFailure] = useState<TaxRefusal | null>(null);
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
        void actions.saveCategory({
          id: category.id,
          label,
          budget,
          sort: order,
          active,
          disableRules,
        }).then((result) => {
          if (result !== null) {
            setFailure(result);
            return;
          }
          setFailure(null);
          onSaved();
        });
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
      <Refusal failure={failure} />
      <button data-testid={`${TAX}-save`} type="submit" disabled={!ready}>{t("tax.save")}</button>
    </form>
  );
}

function CreateCategory({ actions, onSaved }: { readonly actions: TaxonomyActions; readonly onSaved: () => void }) {
  const { t, i18n } = useTranslation();
  const [code, setCode] = useState("");
  const [pt, setPt] = useState("");
  const [en, setEn] = useState("");
  const [kind, setKind] = useState<CategoryKind>("expense");
  const [budget, setBudget] = useState<BudgetClass>("discretionary");
  const [sort, setSort] = useState("0");
  const [failure, setFailure] = useState<string | null>(null);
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
        void actions.createCategory({ code: code.trim(), label, kind, budget, sort: order }).then((result) => {
          if (result !== null) {
            setFailure(result.code);
            return;
          }
          setFailure(null);
          onSaved();
        });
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
      {failure === null ? null : <p data-testid={`${TAX}-create-error`}>{errorText(i18n, failure)}</p>}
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
  const { t, i18n } = useTranslation();
  const [categoryId, setCategoryId] = useState(categories[0]?.id ?? "");
  const [code, setCode] = useState("");
  const [pt, setPt] = useState("");
  const [en, setEn] = useState("");
  const [failure, setFailure] = useState<string | null>(null);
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
        void actions.createSubcategory({ categoryId, code: code.trim(), label }).then((result) => {
          if ("rules" in result) {
            setFailure(result.code);
            return;
          }
          setFailure(null);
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
      {failure === null ? null : <p data-testid={`${TAX}-sub-error`}>{errorText(i18n, failure)}</p>}
      <button data-testid={`${TAX}-sub-save`} type="submit" disabled={!ready}>{t("tax.add_sub")}</button>
    </form>
  );
}

function TagPane({ actions }: { readonly actions: TaxonomyActions }) {
  const { t } = useTranslation();
  const [nonce, setNonce] = useState(0);
  const [picked, setPicked] = useState("");
  const loaded = useItems(actions.loadTags, nonce);
  if (loaded.items === null) {
    return <Wait prefix={`${TAX}-tags`} failure={loaded.failure} onRetry={() => { setNonce((value) => value + 1); }} />;
  }
  const selected = loaded.items.find((item) => item.id === picked) ?? null;
  return (
    <div>
      {loaded.items.length === 0 ? <p data-testid={`${TAX}-tags-empty`}>{t("tax.empty")}</p> : null}
      <ul>
        {loaded.items.map((item) => (
          <li key={item.id}>
            <button data-testid={`${TAX}-tag-${item.name}`} type="button" onClick={() => { setPicked(item.id); }}>{item.name}</button>
          </li>
        ))}
      </ul>
      {selected === null ? null : (
        <TagForm key={selected.id} tag={selected} actions={actions} onSaved={() => { setNonce((value) => value + 1); }} />
      )}
      <CreateTag actions={actions} onSaved={() => { setNonce((value) => value + 1); }} />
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
  const { t, i18n } = useTranslation();
  const [name, setName] = useState(tag.name);
  const [kind, setKind] = useState<TagKind>(tagKind(tag.kind));
  const [failure, setFailure] = useState<string | null>(null);
  return (
    <form
      data-testid={`${TAX}-tag-edit`}
      onSubmit={(event) => {
        event.preventDefault();
        if (name.trim() === "") {
          return;
        }
        void actions.saveTag({ id: tag.id, name: name.trim(), kind }).then((result) => {
          if (result !== null) {
            setFailure(result.code);
            return;
          }
          setFailure(null);
          onSaved();
        });
      }}
    >
      <NameField value={name} onChange={setName} />
      <TagKindSelect kind={kind} onChange={setKind} />
      {failure === null ? null : <p data-testid={`${TAX}-tag-error`}>{errorText(i18n, failure)}</p>}
      <button data-testid={`${TAX}-tag-save`} type="submit" disabled={name.trim() === ""}>{t("tax.save")}</button>
    </form>
  );
}

function CreateTag({ actions, onSaved }: { readonly actions: TaxonomyActions; readonly onSaved: () => void }) {
  const { t, i18n } = useTranslation();
  const [name, setName] = useState("");
  const [kind, setKind] = useState<TagKind>("trip");
  const [failure, setFailure] = useState<string | null>(null);
  return (
    <form
      data-testid={`${TAX}-tag-create`}
      onSubmit={(event) => {
        event.preventDefault();
        if (name.trim() === "") {
          return;
        }
        void actions.createTag({ id: "", name: name.trim(), kind }).then((result) => {
          if (result !== null) {
            setFailure(result.code);
            return;
          }
          setFailure(null);
          setName("");
          onSaved();
        });
      }}
    >
      <NameField value={name} onChange={setName} prefix={NEW} />
      <TagKindSelect kind={kind} onChange={setKind} prefix={NEW} />
      {failure === null ? null : <p data-testid={`${TAX}-tag-create-error`}>{errorText(i18n, failure)}</p>}
      <button data-testid={`${TAX}-tag-create-save`} type="submit" disabled={name.trim() === ""}>{t("tax.create")}</button>
    </form>
  );
}

function LegacyPane({ actions }: { readonly actions: TaxonomyActions }) {
  const { t, i18n } = useTranslation();
  const [nonce, setNonce] = useState(0);
  const [picked, setPicked] = useState("");
  const [applied, setApplied] = useState<number | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const loaded = useItems(actions.loadLegacy, nonce);
  const tags = useItems(actions.loadTags, nonce);
  if (loaded.items === null) {
    return <Wait prefix={`${TAX}-legacy`} failure={loaded.failure} onRetry={() => { setNonce((value) => value + 1); }} />;
  }
  const selected = loaded.items.find((item) => item.id === picked) ?? null;
  return (
    <div>
      {loaded.items.length === 0 ? <p data-testid={`${TAX}-legacy-empty`}>{t("tax.empty")}</p> : null}
      <ul>
        {loaded.items.map((item) => (
          <li key={item.id}>
            <button data-testid={`${TAX}-legacy-${item.legacyLabel}`} type="button" onClick={() => { setPicked(item.id); }}>
              {item.legacyLabel}
            </button>
          </li>
        ))}
      </ul>
      {selected === null ? null : (
        <LegacyForm
          key={selected.id}
          row={selected}
          tags={tags.items ?? []}
          actions={actions}
          onSaved={() => { setNonce((value) => value + 1); }}
        />
      )}
      <CreateLegacy actions={actions} onSaved={() => { setNonce((value) => value + 1); }} />
      <button
        data-testid={`${TAX}-apply`}
        type="button"
        onClick={() => {
          void actions.applyLegacy().then((result) => {
            if ("code" in result) {
              setFailure(result.code);
              setApplied(null);
              return;
            }
            setFailure(null);
            setApplied(result.applied);
          });
        }}
      >
        {t("tax.apply")}
      </button>
      {applied === null ? null : <p data-testid={`${TAX}-applied`}>{t("tax.applied_count", { count: applied })}</p>}
      {failure === null ? null : <p data-testid={`${TAX}-apply-error`}>{errorText(i18n, failure)}</p>}
    </div>
  );
}

function LegacyForm({
  row,
  tags,
  actions,
  onSaved,
}: {
  readonly row: LegacyMap;
  readonly tags: readonly TaxTag[];
  readonly actions: TaxonomyActions;
  readonly onSaved: () => void;
}) {
  const { t, i18n } = useTranslation();
  const [subcategoryId, setSubcategoryId] = useState(row.subcategoryId);
  const [tagIds, setTagIds] = useState<readonly string[]>(row.tagIds);
  const [failure, setFailure] = useState<string | null>(null);
  return (
    <form
      data-testid={`${TAX}-legacy-edit`}
      onSubmit={(event) => {
        event.preventDefault();
        void actions.saveLegacy({ id: row.id, subcategoryId: subcategoryId.trim(), tagIds }).then((result) => {
          if (result !== null) {
            setFailure(result.code);
            return;
          }
          setFailure(null);
          onSaved();
        });
      }}
    >
      <label>
        {t("tax.subcategory")}
        <input data-testid={`${TAX}-legacy-sub`} value={subcategoryId} onChange={(event) => { setSubcategoryId(event.currentTarget.value); }} />
      </label>
      <fieldset>
        {tags.map((tag) => (
          <label key={tag.id}>
            {tag.name}
            <input
              data-testid={`${TAX}-legacy-tag-${tag.name}`}
              type="checkbox"
              checked={tagIds.includes(tag.id)}
              onChange={(event) => { setTagIds(toggleId(tagIds, tag.id, event.currentTarget.checked)); }}
            />
          </label>
        ))}
      </fieldset>
      {failure === null ? null : <p data-testid={`${TAX}-legacy-error`}>{errorText(i18n, failure)}</p>}
      <button data-testid={`${TAX}-legacy-save`} type="submit">{t("tax.save")}</button>
    </form>
  );
}

function CreateLegacy({ actions, onSaved }: { readonly actions: TaxonomyActions; readonly onSaved: () => void }) {
  const { t, i18n } = useTranslation();
  const [category, setCategory] = useState("");
  const [label, setLabel] = useState("");
  const [failure, setFailure] = useState<string | null>(null);
  const ready = category.trim() !== "" && label.trim() !== "";
  return (
    <form
      data-testid={`${TAX}-legacy-create`}
      onSubmit={(event) => {
        event.preventDefault();
        if (!ready) {
          return;
        }
        void actions.createLegacy({ legacyCategory: category.trim(), legacyLabel: label.trim() }).then((result) => {
          if (result !== null) {
            setFailure(result.code);
            return;
          }
          setFailure(null);
          onSaved();
        });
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
      {failure === null ? null : <p data-testid={`${TAX}-legacy-create-error`}>{errorText(i18n, failure)}</p>}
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
  const { t, i18n } = useTranslation();
  const window = reportWindow(path, now);
  const dialect = exportDialect(path);
  const [failure, setFailure] = useState<string | null>(null);
  const [ready, setReady] = useState("");
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        const query = exportQuery(path, now, exportLang(language), dialect);
        void actions.loadExport(query).then((result) => {
          if ("code" in result) {
            setFailure(result.code);
            setReady("");
            return;
          }
          setFailure(null);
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
      {failure === null ? null : <p data-testid={`${SET}-error`}>{errorText(i18n, failure)}</p>}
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

function Refusal({ failure }: { readonly failure: TaxRefusal | null }) {
  const { i18n } = useTranslation();
  if (failure === null) {
    return null;
  }
  return (
    <div>
      <p data-testid={`${TAX}-error`}>{errorText(i18n, failure.code)}</p>
      {failure.rules.length === 0 ? null : (
        <ul data-testid={`${TAX}-rules`}>
          {failure.rules.map((name) => <li key={name}>{name}</li>)}
        </ul>
      )}
    </div>
  );
}

function Wait({ prefix, failure, onRetry }: { readonly prefix: string; readonly failure: string | null; readonly onRetry: () => void }) {
  const { t, i18n } = useTranslation();
  if (failure !== null) {
    return (
      <section data-testid={`${prefix}-error-panel`}>
        <p data-testid={`${prefix}-error`}>{errorText(i18n, failure)}</p>
        <button data-testid={`${prefix}-retry`} type="button" onClick={onRetry}>{t("dash.retry")}</button>
      </section>
    );
  }
  return <p data-testid={`${prefix}-loading`}>{t("dash.loading")}</p>;
}

function useItems<T>(
  load: () => Promise<{ readonly items: readonly T[] } | TaxRefusal>,
  nonce: number,
): { readonly items: readonly T[] | null; readonly failure: string | null } {
  const [items, setItems] = useState<readonly T[] | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    void load().then((page) => {
      if (!live) {
        return;
      }
      if ("code" in page) {
        setFailure(page.code);
        setItems(null);
        return;
      }
      setFailure(null);
      setItems(page.items);
    });
    return () => {
      live = false;
    };
  }, [load, nonce]);
  return { items, failure };
}

function tabHref(tab: TaxonomyTab): string {
  if (tab === "tags") {
    return "/taxonomy/tags";
  }
  if (tab === "legacy") {
    return "/taxonomy/legacy";
  }
  return "/taxonomy";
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
  return tab === "export" ? "/settings/export" : "/settings";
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
