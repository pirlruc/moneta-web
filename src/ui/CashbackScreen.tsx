import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

import type { ExtraActions } from "../api/extra.ts";
import { cashbackHref, cashbackQuery, shiftCashbackYear, type CashbackReport } from "../domain/extra.ts";
import { formatMinor, type Locale } from "../domain/format.ts";
import { ReportWait } from "./ReportChrome.tsx";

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
  const [report, setReport] = useState<CashbackReport | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let live = true;
    setReport(null);
    void actions.loadCashback(query.year, query.program, query.inactive).then((value) => {
      if (!live) {
        return;
      }
      setReport("code" in value ? null : value);
      setFailure("code" in value ? value.code : null);
    });
    return () => {
      live = false;
    };
  }, [actions, query.year, query.program, query.inactive, attempt]);
  if (report === null) {
    return (
      <ReportWait
        prefix={CASHBACK}
        failure={failure}
        pending={failure === null}
        onRetry={() => { setAttempt(attempt + 1); setFailure(null); setReport(null); }}
      />
    );
  }
  return <CashbackView report={report} inactive={query.inactive} onNavigate={onNavigate} />;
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
          {t("extra.program")}
          <input
            data-testid={`${CASHBACK}-program`}
            value={program}
            onChange={(event) => { setProgram(event.currentTarget.value); }}
          />
        </label>
        <button data-testid={`${CASHBACK}-show`} type="submit">{t("extra.show")}</button>
      </form>
      <label>
        <input
          data-testid={`${CASHBACK}-inactive`}
          type="checkbox"
          checked={inactive}
          onChange={() => { onNavigate(cashbackHref(report.year, program, !inactive)); }}
        />
        {t("extra.inactive")}
      </label>
      <p data-testid={`${CASHBACK}-cumulative`}>{`${t("extra.cumulative")} ${formatMinor(report.cumulativeMinor, locale)}`}</p>
      <p data-testid={`${CASHBACK}-legend`}>
        {`${t("extra.eligible")} ${t("extra.reported")} ${t("extra.estimated")} ${t("report.difference")}`}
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
