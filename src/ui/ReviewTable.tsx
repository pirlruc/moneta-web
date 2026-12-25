import { useTranslation } from "react-i18next";

import { formatMinor, type Locale } from "../domain/format.ts";
import { codeLabel, selectionReady, type ReviewCard, type ReviewEvent } from "../domain/review.ts";
import type { CodedChoice, PartSource } from "../domain/txnRead.ts";
import type { Failure } from "../api/outcome.ts";
import { Alert } from "./Remote.tsx";

const NOTICE = "review-notice";

/** The loaded page. A checkbox selects the whole confirmation group. */
export function ReviewTable({
  cards,
  scopes,
  categories,
  locale,
  selected,
  failure,
  changed,
  unsaved,
  busy,
  onToggle,
  onSelectHigh,
  onConfirmSelected,
  onEvent,
}: {
  readonly cards: readonly ReviewCard[];
  readonly scopes: readonly CodedChoice[];
  readonly categories: readonly CodedChoice[];
  readonly locale: Locale;
  readonly selected: ReadonlySet<string>;
  readonly failure: Failure | null;
  readonly changed: boolean;
  readonly unsaved: boolean;
  readonly busy: boolean;
  readonly onToggle: (id: string) => void;
  readonly onSelectHigh: () => void;
  readonly onConfirmSelected: () => void;
  readonly onEvent: (event: ReviewEvent) => void;
}) {
  const { t } = useTranslation();
  return (
    <section data-testid="review-table">
      <button data-testid="review-select-high" type="button" onClick={onSelectHigh}>{t("review.select_high")}</button>
      <button data-testid="review-confirm-selected" type="button" disabled={!selectionReady(cards, selected)} onClick={onConfirmSelected}>{t("review.confirm_selected")}</button>
      <Alert testId={NOTICE} failure={failure} />
      {unsaved ? <p data-testid="review-unsaved">{t("review.unsaved")}</p> : null}
      {changed ? <p data-testid="review-changed">{t("review.changed")}</p> : null}
      <table>
        <thead>
          <tr>
            <th>{t("review.select_row")}</th>
            <th>{t("review.column_date")}</th>
            <th>{t("review.column_description")}</th>
            <th>{t("review.column_amount")}</th>
            <th>{t("review.column_scope")}</th>
            <th>{t("review.column_category")}</th>
            <th>{t("review.column_band")}</th>
            <th>{t("review.column_source")}</th>
          </tr>
        </thead>
        <tbody>
          {cards.map((card) => (
            <ReviewRow
              key={card.id}
              card={card}
              scopes={scopes}
              categories={categories}
              locale={locale}
              checked={selected.has(card.id)}
              busy={busy}
              onToggle={onToggle}
              onEvent={onEvent}
            />
          ))}
        </tbody>
      </table>
    </section>
  );
}

function ReviewRow({
  card,
  scopes,
  categories,
  locale,
  checked,
  busy,
  onToggle,
  onEvent,
}: {
  readonly card: ReviewCard;
  readonly scopes: readonly CodedChoice[];
  readonly categories: readonly CodedChoice[];
  readonly locale: Locale;
  readonly checked: boolean;
  readonly busy: boolean;
  readonly onToggle: (id: string) => void;
  readonly onEvent: (event: ReviewEvent) => void;
}) {
  const { t } = useTranslation();
  const part = card.parts[0];
  return (
    <tr data-testid={`review-row-${card.id}`} data-default={card.defaultScope ? "true" : "false"}>
      <td>
        <input
          data-testid={`review-check-${card.id}`}
          type="checkbox"
          checked={checked}
          disabled={busy}
          aria-label={t("review.select_row")}
          onChange={() => { onToggle(card.id); }}
        />
      </td>
      <td><time>{card.valueDate}</time></td>
      <td>{card.description}</td>
      <td>{formatMinor(card.amountMinor, locale)}</td>
      <td>{part === undefined ? null : <ScopeCell card={card} part={part} busy={busy} scopes={scopes} locale={locale} onEvent={onEvent} />}</td>
      <td>{part === undefined ? null : <CategoryCell card={card} part={part} busy={busy} categories={categories} locale={locale} onEvent={onEvent} />}</td>
      <td>{bandLabel(t, card.band)}</td>
      <td>{part === undefined ? "" : sourceLabel(t, part.source)}</td>
    </tr>
  );
}

function ScopeCell({
  card,
  part,
  busy,
  scopes,
  locale,
  onEvent,
}: {
  readonly card: ReviewCard;
  readonly part: ReviewCard["parts"][number];
  readonly busy: boolean;
  readonly scopes: readonly CodedChoice[];
  readonly locale: Locale;
  readonly onEvent: (event: ReviewEvent) => void;
}) {
  const { t } = useTranslation();
  if (card.parts.length !== 1) {
    return <span>{card.parts.map((item) => codeLabel(scopes, item.scopeCode, locale)).join(", ")}</span>;
  }
  return (
    <select
      data-testid={`review-table-scope-${card.id}`}
      aria-label={`${t("review.column_scope")}, ${card.description}`}
      disabled={busy}
      value={part.scopeCode}
      onChange={(event) => { onEvent({ type: "scope", index: 0, scopeCode: event.target.value, id: card.id }); }}
    >
      <option value="">{t("review.none")}</option>
      {scopes.map((scope) => <option key={scope.id} value={scope.code}>{codeLabel(scopes, scope.code, locale)}</option>)}
    </select>
  );
}

function CategoryCell({
  card,
  part,
  busy,
  categories,
  locale,
  onEvent,
}: {
  readonly card: ReviewCard;
  readonly part: ReviewCard["parts"][number];
  readonly busy: boolean;
  readonly categories: readonly CodedChoice[];
  readonly locale: Locale;
  readonly onEvent: (event: ReviewEvent) => void;
}) {
  const { t } = useTranslation();
  if (card.parts.length !== 1) {
    return <span>{card.parts.map((item) => codeLabel(categories, item.categoryCode, locale)).join(", ")}</span>;
  }
  return (
    <select
      data-testid={`review-table-category-${card.id}`}
      aria-label={`${t("review.column_category")}, ${card.description}`}
      disabled={busy}
      value={part.categoryCode}
      onChange={(event) => { onEvent({ type: "category", index: 0, categoryCode: event.target.value, id: card.id }); }}
    >
      <option value="">{t("review.none")}</option>
      {categories.map((category) => <option key={category.id} value={category.code}>{codeLabel(categories, category.code, locale)}</option>)}
    </select>
  );
}

function bandLabel(t: (key: "review.band_high" | "review.band_medium" | "review.band_low") => string, band: ReviewCard["band"]): string {
  if (band === "high") {
    return t("review.band_high");
  }
  if (band === "medium") {
    return t("review.band_medium");
  }
  if (band === "low") {
    return t("review.band_low");
  }
  return "";
}

function sourceLabel(t: (key: "review.source_rule" | "review.source_history" | "review.source_model" | "review.source_manual" | "review.source_legacy" | "review.source_inherited" | "review.source_template") => string, source: PartSource): string {
  const labels = {
    rule: t("review.source_rule"),
    history: t("review.source_history"),
    model: t("review.source_model"),
    manual: t("review.source_manual"),
    legacy: t("review.source_legacy"),
    inherited: t("review.source_inherited"),
    template: t("review.source_template"),
  };
  return labels[source];
}
