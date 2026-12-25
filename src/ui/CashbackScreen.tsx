import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";

import type { ExtraActions } from "../api/extra.ts";
import { cashbackHref, cashbackQuery, shiftCashbackYear, type CashbackReport } from "../domain/extra.ts";
import { formatMinor, type Locale } from "../domain/format.ts";
import { useLoad } from "./remote.ts";
import { Reloaded, Waiting } from "./Remote.tsx";

const CASHBACK = "cashback";

/** One cashback programme for one year. Nothing here changes a rate. */
export function CashbackScreen({
  path,
  actions,
  onNavigate,
  now = new Date(),
}: {
  readonly path: string;
  readonly actions: ExtraActions;
  readonly onNavigate: (path: string) => void;
  readonly now?: Date;
}) {
  const query = cashbackQuery(path, now);
  const read = useCallback(
    () => actions.loadCashback(query.year, query.program, query.inactive),
    [actions, query.year, query.program, query.inactive],
  );
  const loaded = useLoad(read);
  if (loaded.value === null) {
    return <Waiting prefix={CASHBACK} failure={loaded.failure} onRetry={loaded.reload} />;
  }
  return (
    <>
      <Reloaded prefix={CASHBACK} load={loaded} />
      <CashbackView report={loaded.value} inactive={query.inactive} onNavigate={onNavigate} />
    </>
  );
}

function CashbackView({
  report,
  inactive,
  onNavigate,
}: {
  readonly report: CashbackReport;
  readonly inactive: boolean;
  readonly onNavigate: (path: string) => void;
}) {
  const { t, i18n } = useTranslation();
  const locale: Locale = i18n.language === "en" ? "en" : "pt-PT";
  const [program, setProgram] = useState(report.program);
  return (
    <section data-testid={`${CASHBACK}-report`}>
      <header>
        <button
          data-testid={`${CASHBACK}-prev`}
          type="button"
          onClick={() => { onNavigate(cashbackHref(shiftCashbackYear(report.year, -1), program, inactive)); }}
        >
          {t("report.previous")}
        </button>
        <p data-testid={`${CASHBACK}-year`}>{String(report.year)}</p>
        <button
          data-testid={`${CASHBACK}-next`}
          type="button"
          onClick={() => { onNavigate(cashbackHref(shiftCashbackYear(report.year, 1), program, inactive)); }}
        >
          {t("report.next")}
        </button>
      </header>
      <form
        data-testid={`${CASHBACK}-form`}
        onSubmit={(event) => {
          event.preventDefault();
          onNavigate(cashbackHref(report.year, program.trim(), inactive));
        }}
      >
        <label>
          {t("cashback.program")}
          <input
            data-testid={`${CASHBACK}-program`}
            value={program}
            onChange={(event) => { setProgram(event.currentTarget.value); }}
          />
        </label>
        <button data-testid={`${CASHBACK}-show`} type="submit">{t("cashback.show")}</button>
      </form>
      <label>
        <input
          data-testid={`${CASHBACK}-inactive`}
          type="checkbox"
          checked={inactive}
          onChange={() => { onNavigate(cashbackHref(report.year, program, !inactive)); }}
        />
        {t("cashback.inactive")}
      </label>
      <p data-testid={`${CASHBACK}-cumulative`}>{`${t("cashback.cumulative")} ${formatMinor(report.cumulativeMinor, locale)}`}</p>
      <p data-testid={`${CASHBACK}-legend`}>
        {`${t("cashback.eligible")} ${t("cashback.reported")} ${t("cashback.estimated")} ${t("report.difference")}`}
      </p>
      {report.statements.length === 0 ? <p data-testid={`${CASHBACK}-empty`}>{t("report.none")}</p> : null}
      {report.statements.map((row) => (
        <p key={row.id} data-testid={`${CASHBACK}-statement-${row.period}`}>
          {`${row.period} ${formatMinor(row.eligibleMinor, locale)} ${formatMinor(row.reportedMinor, locale)} ${formatMinor(row.estimatedMinor, locale)} ${formatMinor(row.differenceMinor, locale)}`}
        </p>
      ))}
      {report.months.map((row) => (
        <p key={row.period} data-testid={`${CASHBACK}-month-${row.period}`}>
          {`${row.period} ${formatMinor(row.reportedMinor, locale)} ${formatMinor(row.estimatedMinor, locale)}`}
        </p>
      ))}
    </section>
  );
}
