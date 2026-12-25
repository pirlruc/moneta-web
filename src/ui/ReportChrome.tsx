import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";

import { REPORT_GROUPS, shiftYear, type ReportWindow } from "../domain/household.ts";
import { formatMinor, type Locale } from "../domain/format.ts";

const GROUP_KEY = {
  month: "report.month",
  semester: "report.semester",
  year: "report.year",
} as const;

/** Year controls, grouping tabs, and the pending banner. Nothing here registers a line. */
export function ReportChrome({
  prefix,
  window,
  pendingCount,
  pendingMinor,
  href,
  onNavigate,
  children,
}: {
  readonly prefix: string;
  readonly window: ReportWindow;
  readonly pendingCount: number;
  readonly pendingMinor: number;
  readonly href: (window: ReportWindow) => string;
  readonly onNavigate: (path: string) => void;
  readonly children: ReactNode;
}) {
  const { t, i18n } = useTranslation();
  const locale: Locale = i18n.language === "en" ? "en" : "pt-PT";
  return (
    <section data-testid={`${prefix}-report`}>
      <header>
        <button data-testid={`${prefix}-prev`} type="button" onClick={() => { onNavigate(href(shiftYear(window, -1))); }}>
          {t("report.previous")}
        </button>
        <p data-testid={`${prefix}-span`}>{`${window.from} ${window.to}`}</p>
        <button data-testid={`${prefix}-next`} type="button" onClick={() => { onNavigate(href(shiftYear(window, 1))); }}>
          {t("report.next")}
        </button>
      </header>
      <GroupTabs prefix={prefix} window={window} href={href} onNavigate={onNavigate} />
      {pendingCount > 0 ? (
        <p data-testid={`${prefix}-pending`}>
          {t("dash.pending", { count: pendingCount, amount: formatMinor(pendingMinor, locale) })}
          <button data-testid={`${prefix}-review`} type="button" onClick={() => { onNavigate("/review"); }}>
            {t("nav.review")}
          </button>
        </p>
      ) : null}
      {children}
    </section>
  );
}

function GroupTabs({
  prefix,
  window,
  href,
  onNavigate,
}: {
  readonly prefix: string;
  readonly window: ReportWindow;
  readonly href: (window: ReportWindow) => string;
  readonly onNavigate: (path: string) => void;
}) {
  const { t } = useTranslation();
  return (
    <div>
      {REPORT_GROUPS.map((group) => (
        <button
          key={group}
          data-testid={`${prefix}-group-${group}`}
          type="button"
          onClick={() => { onNavigate(href({ ...window, group })); }}
        >
          {t(GROUP_KEY[group])}
        </button>
      ))}
    </div>
  );
}

/** Year controls and the pending banner. Grouping stays on the joint page. */
export function YearSpan({
  prefix,
  window,
  pendingCount,
  pendingMinor,
  href,
  onNavigate,
  children,
}: {
  readonly prefix: string;
  readonly window: ReportWindow;
  readonly pendingCount: number;
  readonly pendingMinor: number;
  readonly href: (window: ReportWindow) => string;
  readonly onNavigate: (path: string) => void;
  readonly children: ReactNode;
}) {
  const { t, i18n } = useTranslation();
  const locale: Locale = i18n.language === "en" ? "en" : "pt-PT";
  return (
    <section data-testid={`${prefix}-report`}>
      <header>
        <button data-testid={`${prefix}-prev`} type="button" onClick={() => { onNavigate(href(shiftYear(window, -1))); }}>
          {t("report.previous")}
        </button>
        <p data-testid={`${prefix}-span`}>{`${window.from} ${window.to}`}</p>
        <button data-testid={`${prefix}-next`} type="button" onClick={() => { onNavigate(href(shiftYear(window, 1))); }}>
          {t("report.next")}
        </button>
      </header>
      {pendingCount > 0 ? (
        <p data-testid={`${prefix}-pending`}>
          {t("dash.pending", { count: pendingCount, amount: formatMinor(pendingMinor, locale) })}
          <button data-testid={`${prefix}-review`} type="button" onClick={() => { onNavigate("/review"); }}>
            {t("nav.review")}
          </button>
        </p>
      ) : null}
      {children}
    </section>
  );
}
