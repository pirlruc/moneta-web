import { useCallback, useEffect } from "react";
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
import { ReportChrome } from "./ReportChrome.tsx";
import { useLoad } from "./remote.ts";
import { Reloaded, Waiting } from "./Remote.tsx";

const MEMBERS = "members";
const MEMBER = "member";

/**
 * One adult's report, under the list of adults. The bare list moves on to the
 * first one. Nothing here registers an imported line.
 */
export function MemberScreen({
  path,
  actions,
  onNavigate,
  onReplace,
  now = new Date(),
}: {
  readonly path: string;
  readonly actions: HouseholdActions;
  readonly onNavigate: (path: string) => void;
  /** Show another address without a history entry. */
  readonly onReplace: (path: string) => void;
  readonly now?: Date;
}) {
  const id = memberIdFrom(path);
  const span = reportWindow(path, now);
  const read = useCallback(() => actions.loadAdults(), [actions]);
  const loaded = useLoad(read);
  useFirstAdult(id, loaded.value?.adults[0], span, onReplace);
  if (loaded.value === null && id.length === 0) {
    return <Waiting prefix={MEMBERS} failure={loaded.failure} onRetry={loaded.reload} />;
  }
  return (
    <>
      <Reloaded prefix={MEMBERS} load={loaded} />
      {loaded.value === null ? null : <AdultList adults={loaded.value.adults} span={span} onNavigate={onNavigate} />}
      {id.length === 0 ? null : (
        <MemberReportView id={id} path={path} actions={actions} onNavigate={onNavigate} now={now} />
      )}
    </>
  );
}

/** On the bare list, move to the first adult. It stays when there is none. */
function useFirstAdult(id: string, first: Adult | undefined, span: ReportWindow, onReplace: (path: string) => void): void {
  const target = id.length === 0 && first !== undefined ? memberHref(first.id, span) : null;
  useEffect(() => {
    if (target !== null) {
      onReplace(target);
    }
  }, [target, onReplace]);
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
  const read = useCallback(() => actions.loadMember(id, { from, to, group }), [actions, id, from, to, group]);
  const loaded = useLoad(read);
  if (loaded.value === null) {
    return <Waiting prefix={MEMBER} failure={loaded.failure} onRetry={loaded.reload} />;
  }
  return (
    <>
      <Reloaded prefix={MEMBER} load={loaded} />
      <MemberBody report={loaded.value} span={span} id={id} onNavigate={onNavigate} />
    </>
  );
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
