import { useTranslation } from "react-i18next";

import { formatMinor } from "../../domain/format.ts";
import { useLocale } from "./useLocale.ts";

/**
 * An amount in a table, a list, or a card. Money in has a plus, the weight, and
 * the colour. Money out has only the minus, because most lines are money out.
 */
export function MoneyCell({ minor, testId }: { readonly minor: number | null; readonly testId?: string | undefined }) {
  const { t } = useTranslation();
  const locale = useLocale();
  if (minor === null) {
    return (
      <span className="money" data-testid={testId}>
        <span aria-hidden="true">—</span>
        <span className="sr-only">{t("kit.money.missing")}</span>
      </span>
    );
  }
  return (
    <span className={minor > 0 ? "money money-in" : "money"} data-testid={testId}>
      {formatMinor(minor, locale, { signed: true })}
    </span>
  );
}
