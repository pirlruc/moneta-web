import { useTranslation } from "react-i18next";

import type { AttestationSummary } from "../domain/attestation.ts";
import { formatMinor, type Locale } from "../domain/format.ts";
import { codeLabel, type ReviewCard } from "../domain/review.ts";
import type { CodedChoice } from "../domain/txnRead.ts";

/** The per-scope summary a person confirms before several lines are registered. */
export function AttestDialog({
  summary,
  cards,
  scopes,
  locale,
  stale,
  onConfirm,
  onCancel,
}: {
  readonly summary: AttestationSummary;
  readonly cards: readonly ReviewCard[];
  readonly scopes: readonly CodedChoice[];
  readonly locale: Locale;
  readonly stale: boolean;
  readonly onConfirm: () => void;
  readonly onCancel: () => void;
}) {
  const { t } = useTranslation();
  return (
    <section data-testid="review-attest">
      <h2>{t("review.attest_title")}</h2>
      <ul>
        {summary.byScope.map((row) => (
          <li key={row.scopeId} data-testid="review-attest-line">
            {t("review.attest_line", {
              count: row.count,
              scope: codeLabel(scopes, scopeCode(scopes, row.scopeId), locale),
              amount: formatMinor(row.totalMinor, locale),
            })}
          </li>
        ))}
      </ul>
      <ul>
        {cards.map((card) => (
          <li key={card.id} data-testid="review-attest-row" data-default={card.defaultScope ? "true" : "false"}>{card.description}</li>
        ))}
      </ul>
      {stale ? <p data-testid="review-attest-stale">{t("review.attest_stale")}</p> : null}
      <button data-testid="review-attest-cancel" type="button" onClick={onCancel}>{t("review.attest_cancel")}</button>
      <button data-testid="review-attest-confirm" type="button" disabled={stale} onClick={onConfirm}>{t("review.attest_confirm")}</button>
    </section>
  );
}

function scopeCode(scopes: readonly CodedChoice[], id: string): string {
  return scopes.find((item) => item.id === id)?.code ?? "";
}
