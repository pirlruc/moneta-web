import { useTranslation } from "react-i18next";

import { inYear, isYear, monthChoices, monthName, movePeriod, yearChoices } from "../../domain/period.ts";
import { Icon } from "./Icon.tsx";
import { openLink } from "./links.ts";
import { useLocale } from "./useLocale.ts";

/**
 * The month (`YYYY-MM`) or the year (`YYYY`) of a page. Previous and next are
 * links, so a period can be opened in a new tab. Nothing after `latest` is offered.
 */
export function MonthPicker({
  value,
  latest,
  earliest,
  href,
  testId,
  onNavigate,
}: {
  readonly value: string;
  /** The current month or year. */
  readonly latest: string;
  /** The first year to offer. Ten years before `latest` without it. */
  readonly earliest?: string | undefined;
  /** The address of a period. */
  readonly href: (value: string) => string;
  readonly testId?: string | undefined;
  readonly onNavigate: (path: string) => void;
}) {
  const { t } = useTranslation();
  const locale = useLocale();
  const year = isYear(value);
  const first = earliest ?? movePeriod(latest.slice(0, 4), -10);
  const go = (next: string) => { onNavigate(href(next)); };
  return (
    <div className="period" role="group" aria-label={t("kit.period.title")} data-testid={testId}>
      <Step to={href(movePeriod(value, -1))} label={t(year ? "kit.period.previous_year" : "kit.period.previous_month")} icon="back" onNavigate={onNavigate} />
      {year ? null : (
        <select aria-label={t("kit.period.month")} value={value} onChange={(event) => { go(event.currentTarget.value); }}>
          {monthChoices(value, latest).map((month) => <option key={month} value={month}>{monthName(month, locale, "long")}</option>)}
        </select>
      )}
      <select aria-label={t("kit.period.year")} value={value.slice(0, 4)} onChange={(event) => { go(inYear(value, event.currentTarget.value, latest)); }}>
        {yearChoices(value, first, latest).map((item) => <option key={item} value={item}>{item}</option>)}
      </select>
      <Step
        to={value >= latest ? null : href(movePeriod(value, 1))}
        label={t(year ? "kit.period.next_year" : "kit.period.next_month")}
        icon="forward"
        onNavigate={onNavigate}
      />
    </div>
  );
}

/** A link to the period beside. Without an address it stays in place, so nothing moves under the pointer. */
function Step({ to, label, icon, onNavigate }: {
  readonly to: string | null;
  readonly label: string;
  readonly icon: "back" | "forward";
  readonly onNavigate: (path: string) => void;
}) {
  const text = <><Icon name={icon} /><span className="sr-only">{label}</span></>;
  return to === null
    ? <span className="btn btn-icon" role="link" aria-disabled="true">{text}</span>
    : <a className="btn btn-icon" href={to} onClick={openLink(onNavigate)}>{text}</a>;
}
