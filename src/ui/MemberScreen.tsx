import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

import { followLink } from "../app/actions.ts";
import type { HouseholdActions } from "../api/household.ts";
import {
  memberHref,
  memberIdFrom,
  reportWindow,
  type Adult,
  type MemberPeriod,
  type MemberReport,
  type ReportWindow,
} from "../domain/household.ts";
import { formatMinor, type Locale } from "../domain/format.ts";
import { ReportChrome, ReportWait } from "./ReportChrome.tsx";

const MEMBERS = "members";
const MEMBER = "member";

/** The adult list, or one adult's report. Nothing here registers an imported line. */
export function MemberScreen({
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
  const id = memberIdFrom(path);
  if (id.length === 0) {
    return <MemberList path={path} actions={actions} onNavigate={onNavigate} now={now} />;
  }
  return <MemberReportView id={id} path={path} actions={actions} onNavigate={onNavigate} now={now} />;
}

function MemberList({
  path,
  actions,
  onNavigate,
  now,
}: {
  readonly path: string;
  readonly actions: HouseholdActions;
  readonly onNavigate: (path: string) => void;
  readonly now: Date;
}) {
  const span = reportWindow(path, now);
  const [bundle, setBundle] = useState<{ readonly adults: readonly Adult[] } | { readonly code: string } | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let live = true;
    void actions.loadAdults().then((value) => {
      if (!live) {
        return;
      }
      setBundle(value);
      setFailure("code" in value ? value.code : null);
    });
    return () => {
      live = false;
    };
  }, [actions, attempt]);
  if (bundle === null || "code" in bundle) {
    return (
      <ReportWait
        prefix={MEMBERS}
        failure={failure}
        pending={bundle === null}
        onRetry={() => { setAttempt(attempt + 1); setFailure(null); setBundle(null); }}
      />
    );
  }
  return <AdultList adults={bundle.adults} span={span} onNavigate={onNavigate} />;
}

function AdultList({
  adults,
  span,
  onNavigate,
}: {
  readonly adults: readonly Adult[];
  readonly span: ReportWindow;
  readonly onNavigate: (path: string) => void;
}) {
  const { t } = useTranslation();
  if (adults.length === 0) {
    return <p data-testid="members-empty">{t("report.none")}</p>;
  }
  return (
    <ul data-testid="members-list">
      {adults.map((adult) => (
        <li key={adult.id}>
          <a data-testid={`member-${adult.id}`} href={memberHref(adult.id, span)} onClick={followLink(onNavigate)}>
            {adult.displayName}
          </a>
        </li>
      ))}
    </ul>
  );
}

function MemberReportView({
  id,
  path,
  actions,
  onNavigate,
  now,
}: {
  readonly id: string;
  readonly path: string;
  readonly actions: HouseholdActions;
  readonly onNavigate: (path: string) => void;
  readonly now: Date;
}) {
  const { from, to, group } = reportWindow(path, now);
  const span: ReportWindow = { from, to, group };
  const [bundle, setBundle] = useState<MemberReport | { readonly code: string } | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let live = true;
    void actions.loadMember(id, { from, to, group }).then((value) => {
      if (!live) {
        return;
      }
      setBundle(value);
      setFailure("code" in value ? value.code : null);
    });
    return () => {
      live = false;
    };
  }, [actions, id, from, to, group, attempt]);
  if (bundle === null || "code" in bundle) {
    return (
      <ReportWait
        prefix={MEMBER}
        failure={failure}
        pending={bundle === null}
        onRetry={() => { setAttempt(attempt + 1); setFailure(null); setBundle(null); }}
      />
    );
  }
  return <MemberBody report={bundle} span={span} id={id} onNavigate={onNavigate} />;
}

function MemberBody({
  report,
  span,
  id,
  onNavigate,
}: {
  readonly report: MemberReport;
  readonly span: ReportWindow;
  readonly id: string;
  readonly onNavigate: (path: string) => void;
}) {
  const { i18n } = useTranslation();
  const locale: Locale = i18n.language === "en" ? "en" : "pt-PT";
  return (
    <ReportChrome
      prefix={MEMBER}
      window={span}
      pendingCount={report.pendingCount}
      pendingMinor={report.pendingMinor}
      href={(next) => memberHref(id, next)}
      onNavigate={onNavigate}
    >
      <MemberPeriods periods={report.periods} locale={locale} />
    </ReportChrome>
  );
}

function MemberPeriods({ periods, locale }: { readonly periods: readonly MemberPeriod[]; readonly locale: Locale }) {
  if (periods.length === 0) {
    return <MemberEmpty />;
  }
  return periods.map((period) => <MemberPeriodView key={period.period} period={period} locale={locale} />);
}

function MemberEmpty() {
  const { t } = useTranslation();
  return <p data-testid="member-empty">{t("report.none")}</p>;
}

function MemberPeriodView({ period, locale }: { readonly period: MemberPeriod; readonly locale: Locale }) {
  const { t } = useTranslation();
  return (
    <section data-testid={`member-period-${period.period}`}>
      <h2>{period.period}</h2>
      <p data-testid={`member-received-${period.period}`}>{`${t("report.received")} ${formatMinor(period.receivedMinor, locale)}`}</p>
      <p data-testid={`member-own-${period.period}`}>{`${t("report.own")} ${formatMinor(period.ownMinor, locale)}`}</p>
      <p data-testid={`member-share-${period.period}`}>{`${t("report.share")} ${formatMinor(period.shareMinor, locale)}`}</p>
      <p data-testid={`member-expenses-${period.period}`}>{`${t("report.expenses")} ${formatMinor(period.expensesMinor, locale)}`}</p>
      <p data-testid={`member-difference-${period.period}`}>{`${t("report.difference")} ${formatMinor(period.differenceMinor, locale)}`}</p>
    </section>
  );
}
