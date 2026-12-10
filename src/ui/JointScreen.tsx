import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

import type { HouseholdActions } from "../api/household.ts";
import { jointHref, reportWindow, type JointPeriod, type JointReport, type ReportWindow } from "../domain/household.ts";
import { formatMinor, type Locale } from "../domain/format.ts";
import { labelText } from "../domain/txnRead.ts";
import { ReportChrome, ReportWait } from "./ReportChrome.tsx";

const JOINT = "joint";

/** Joint totals for a year. Nothing here registers an imported line. */
export function JointScreen({
  path,
  actions,
  onNavigate,
  now = new Date(),
}: {
  readonly path: string;
  readonly actions: HouseholdActions;
  readonly onNavigate: (path: string) => void;
  readonly now?: Date;
}) {
  const { from, to, group } = reportWindow(path, now);
  const span: ReportWindow = { from, to, group };
  const [bundle, setBundle] = useState<JointReport | { readonly code: string } | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let live = true;
    void actions.loadJoint({ from, to, group }).then((value) => {
      if (!live) {
        return;
      }
      setBundle(value);
      setFailure("code" in value ? value.code : null);
    });
    return () => {
      live = false;
    };
  }, [actions, from, to, group, attempt]);
  if (bundle === null || "code" in bundle) {
    return (
      <ReportWait
        prefix={JOINT}
        failure={failure}
        pending={bundle === null}
        onRetry={() => { setAttempt(attempt + 1); setFailure(null); setBundle(null); }}
      />
    );
  }
  return <JointView report={bundle} span={span} onNavigate={onNavigate} />;
}

function JointView({
  report,
  span,
  onNavigate,
}: {
  readonly report: JointReport;
  readonly span: ReportWindow;
  readonly onNavigate: (path: string) => void;
}) {
  const { i18n } = useTranslation();
  const locale: Locale = i18n.language === "en" ? "en" : "pt-PT";
  return (
    <ReportChrome
      prefix={JOINT}
      window={span}
      pendingCount={report.pendingCount}
      pendingMinor={report.pendingMinor}
      href={jointHref}
      onNavigate={onNavigate}
    >
      <JointPeriods periods={report.periods} locale={locale} />
    </ReportChrome>
  );
}

function JointPeriods({ periods, locale }: { readonly periods: readonly JointPeriod[]; readonly locale: Locale }) {
  if (periods.length === 0) {
    return <JointEmpty />;
  }
  return periods.map((period) => <JointPeriodView key={period.period} period={period} locale={locale} />);
}

function JointEmpty() {
  const { t } = useTranslation();
  return <p data-testid="joint-empty">{t("report.none")}</p>;
}

function JointPeriodView({ period, locale }: { readonly period: JointPeriod; readonly locale: Locale }) {
  const { t } = useTranslation();
  return (
    <section data-testid={`joint-period-${period.period}`}>
      <h2>{period.period}</h2>
      {period.categories.map((category) => (
        <p key={category.code} data-testid={`joint-cat-${period.period}-${category.code}`}>
          {`${labelText(category.label, locale)} ${formatMinor(category.amountMinor, locale)}`}
        </p>
      ))}
      <p data-testid={`joint-total-${period.period}`}>{`${t("report.total")} ${formatMinor(period.totalMinor, locale)}`}</p>
    </section>
  );
}
