import { useTranslation } from "react-i18next";

import type { Failure } from "../api/outcome.ts";
import type { AttestationSummary } from "../domain/attestation.ts";
import { formatMinor, type Locale } from "../domain/format.ts";
import { codeLabel, type ReviewCard } from "../domain/review.ts";
import type { CodedChoice } from "../domain/txnRead.ts";
import { Badge } from "./kit/Badge.tsx";
import { Button } from "./kit/Button.tsx";
import { Dialog } from "./kit/Dialog.tsx";
import { MoneyCell } from "./kit/MoneyCell.tsx";
import { Notice } from "./kit/Notice.tsx";
import { Alert } from "./Remote.tsx";

/**
 * The per-scope summary a person confirms before several lines are registered.
 * The focus starts on the title, so Enter registers nothing.
 */
export function AttestDialog({
  summary,
  cards,
  scopes,
  locale,
  stale,
  busy = false,
  failure = null,
  onConfirm,
  onCancel,
}: {
  readonly summary: AttestationSummary;
  readonly cards: readonly ReviewCard[];
  readonly scopes: readonly CodedChoice[];
  readonly locale: Locale;
  readonly stale: boolean;
  readonly busy?: boolean | undefined;
  /** The page behind cannot be read, so a refusal shows here. */
  readonly failure?: Failure | null | undefined;
  readonly onConfirm: () => void;
  readonly onCancel: () => void;
}) {
  const { t } = useTranslation();
  return (
    <Dialog
      title={t("review.attest_title")}
      cancel={t("review.attest_cancel")}
      busy={busy}
      testId={TEST.root}
      cancelTestId={TEST.cancel}
      onClose={onCancel}
      actions={(
        <Button variant="primary" testId={TEST.confirm} busy={busy} blocked={stale ? t("kit.attest.again") : null} onClick={onConfirm}>
          {t("review.attest_confirm")}
        </Button>
      )}
    >
      <Notice tone="warn" testId={TEST.stale}>{stale ? t("review.attest_stale") : null}</Notice>
      <Alert testId={TEST.error} failure={failure} />
      <p className="attest-total">
        <span>{t("kit.attest.total", { count: summary.totalCount })}</span>
        <MoneyCell minor={summary.totalMinor} testId={TEST.total} />
      </p>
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
      <details>
        <summary>{t("kit.attest.lines")}</summary>
        <ul className="attest-lines">
          {cards.map((card) => <AttestLine key={card.id} card={card} />)}
        </ul>
      </details>
    </Dialog>
  );
}

function AttestLine({ card }: { readonly card: ReviewCard }) {
  const { t } = useTranslation();
  return (
    <li data-testid="review-attest-row" data-default={card.defaultScope ? "true" : "false"}>
      <span>{card.description}</span>
      {card.defaultScope ? <Badge tone="warn">{t("kit.scope.default")}</Badge> : null}
      <MoneyCell minor={card.amountMinor} />
    </li>
  );
}

function scopeCode(scopes: readonly CodedChoice[], id: string): string {
  return scopes.find((item) => item.id === id)?.code ?? "";
}

const TEST = {
  root: "review-attest",
  cancel: "review-attest-cancel",
  confirm: "review-attest-confirm",
  stale: "review-attest-stale",
  error: "review-attest-error",
  total: "review-attest-total",
} as const;
