import { useCallback } from "react";
import { useTranslation } from "react-i18next";

import type { DashboardActions } from "../api/dashboard.ts";
import type { Series } from "../domain/chartOptions.ts";
import {
  dashboardMonthFrom,
  shiftMonth,
  type Dashboard,
} from "../domain/dashboard.ts";
import { dashSeries } from "../domain/dashSeries.ts";
import { formatMinor, formatMonth, formatRate, type Locale } from "../domain/format.ts";
import { monthName } from "../domain/period.ts";
import { categoryHref } from "../domain/txnPath.ts";
import { BarList } from "./charts/BarList.tsx";
import { Columns } from "./charts/Columns.tsx";
import { useLoad } from "./remote.ts";
import { Reloaded, Waiting } from "./Remote.tsx";

const DASH = "dash";
const CATEGORIES = { id: "dash-categories", testId: "dash-categories" } as const;
const MONTHS = { id: "dash-months", testId: "dash-months" } as const;

/** One month of the ledger. Nothing here registers an imported line. */
export function DashboardScreen({
  path,
  actions,
  onNavigate,
  now = new Date(),
}: {
  readonly path: string;
  readonly actions: DashboardActions;
  readonly onNavigate: (path: string) => void;
  readonly now?: Date;
}) {
  const month = dashboardMonthFrom(path, now);
  const read = useCallback(() => actions.load(month), [actions, month]);
  const loaded = useLoad(read);
  if (loaded.value === null) {
    return <Waiting prefix={DASH} failure={loaded.failure} onRetry={loaded.reload} />;
  }
  return (
    <>
      <Reloaded prefix={DASH} load={loaded} />
      <DashboardView
        dashboard={loaded.value.dashboard}
        categoryIds={loaded.value.categoryIds}
        onNavigate={onNavigate}
      />
    </>
  );
}

function useLocale(): { readonly locale: Locale; readonly i18n: ReturnType<typeof useTranslation>["i18n"] } {
  const { i18n } = useTranslation();
  return { locale: i18n.language === "en" ? "en" : "pt-PT", i18n };
}

function DashboardView({
  dashboard,
  categoryIds,
  onNavigate,
}: {
  readonly dashboard: Dashboard;
  readonly categoryIds: Readonly<Record<string, string>>;
  readonly onNavigate: (path: string) => void;
}) {
  const { t } = useTranslation();
  const { locale } = useLocale();
  const series = dashSeries(dashboard, Object.keys(categoryIds), locale);
  return (
    <section data-testid="dash-board">
      <header>
        <button data-testid="dash-prev" type="button" onClick={() => { onNavigate(monthHref(shiftMonth(dashboard.month, -1))); }}>{t("dash.previous")}</button>
        <p data-testid="dash-month">{formatMonth(dashboard.month, locale)}</p>
        <button data-testid="dash-next" type="button" onClick={() => { onNavigate(monthHref(shiftMonth(dashboard.month, 1))); }}>{t("dash.next")}</button>
      </header>
      {dashboard.pendingCount > 0 ? <Pending dashboard={dashboard} locale={locale} onNavigate={onNavigate} /> : null}
      <Kpis dashboard={dashboard} locale={locale} />
      <CategoryChart dashboard={dashboard} series={series} categoryIds={categoryIds} onNavigate={onNavigate} />
      <MonthChart dashboard={dashboard} series={series} locale={locale} onNavigate={onNavigate} />
      <Transfer dashboard={dashboard} locale={locale} />
      <p data-testid="dash-unexplained">{t("dash.unexplained", { amount: formatMinor(dashboard.unexplainedMinor, locale) })}</p>
      <Lists dashboard={dashboard} locale={locale} onNavigate={onNavigate} />
    </section>
  );
}

function monthHref(month: string): string {
  return `/dashboard?month=${month}`;
}

function linesHref(id: string | undefined): string {
  return id === undefined ? "/transactions" : categoryHref(id);
}

function Pending({
  dashboard,
  locale,
  onNavigate,
}: {
  readonly dashboard: Dashboard;
  readonly locale: Locale;
  readonly onNavigate: (path: string) => void;
}) {
  const { t } = useTranslation();
  return (
    <p data-testid="dash-pending">
      {t("dash.pending", { count: dashboard.pendingCount, amount: formatMinor(dashboard.pendingMinor, locale) })}
      <button data-testid="dash-review" type="button" onClick={() => { onNavigate("/review"); }}>{t("nav.review")}</button>
    </p>
  );
}

function Kpis({ dashboard, locale }: { readonly dashboard: Dashboard; readonly locale: Locale }) {
  const { t } = useTranslation();
  return (
    <dl data-testid="dash-kpis">
      <div><dt>{t("dash.income")}</dt><dd data-testid="dash-income">{formatMinor(dashboard.incomeMinor, locale)}</dd></div>
      <div><dt>{t("dash.expenses")}</dt><dd data-testid="dash-expenses">{formatMinor(dashboard.expensesMinor, locale)}</dd></div>
      <div><dt>{t("dash.savings")}</dt><dd data-testid="dash-savings">{formatMinor(dashboard.savingsMinor, locale)}</dd></div>
      <div><dt>{t("dash.rate")}</dt><dd data-testid="dash-rate">{formatRate(dashboard.savingsRateBp, locale)}</dd></div>
      <div><dt>{t("dash.invested")}</dt><dd data-testid="dash-invested">{formatMinor(dashboard.investedMinor, locale)}</dd></div>
      <div><dt>{t("dash.cashback")}</dt><dd data-testid="dash-cashback">{formatMinor(dashboard.cashbackMinor, locale)}</dd></div>
    </dl>
  );
}

function CategoryChart({
  dashboard,
  series,
  categoryIds,
  onNavigate,
}: {
  readonly dashboard: Dashboard;
  readonly series: readonly Series[];
  readonly categoryIds: Readonly<Record<string, string>>;
  readonly onNavigate: (path: string) => void;
}) {
  const { t } = useTranslation();
  return (
    <BarList
      text={{ ...CATEGORIES, title: t("dash.categories"), empty: t("dash.none") }}
      bars={dashboard.categories.flatMap((row) => series.filter((item) => item.code === row.code).map((item) => ({
        ...item,
        minor: row.amountMinor,
        averageMinor: row.averageMinor,
        href: linesHref(categoryIds[row.code]),
        testId: `dash-bar-${row.code}`,
      })))}
      onNavigate={onNavigate}
    />
  );
}

function MonthChart({
  dashboard,
  series,
  locale,
  onNavigate,
}: {
  readonly dashboard: Dashboard;
  readonly series: readonly Series[];
  readonly locale: Locale;
  readonly onNavigate: (path: string) => void;
}) {
  const { t } = useTranslation();
  return (
    <Columns
      text={{ ...MONTHS, title: t("dash.months"), empty: t("dash.none") }}
      stacks={dashboard.months.map((row) => ({
        period: row.period,
        short: monthName(row.period, locale, "short"),
        label: formatMonth(row.period, locale),
        amounts: Object.fromEntries(row.categories.map((item) => [item.code, item.amountMinor])),
        lineMinor: row.incomeMinor,
        href: monthHref(row.period),
        testId: `dash-month-${row.period}`,
      }))}
      series={series}
      lineLabel={t("dash.income")}
      onNavigate={onNavigate}
    />
  );
}

function Transfer({ dashboard, locale }: { readonly dashboard: Dashboard; readonly locale: Locale }) {
  const { t } = useTranslation();
  if (dashboard.transferMinor === null) {
    return <p data-testid="dash-transfer">{t("dash.transfer_missing")}</p>;
  }
  if (dashboard.transferMinor === 0) {
    return <p data-testid="dash-transfer">{t("dash.transfer_none")}</p>;
  }
  return <p data-testid="dash-transfer">{t("dash.transfer_amount", { amount: formatMinor(dashboard.transferMinor, locale) })}</p>;
}

function Lists({
  dashboard,
  locale,
  onNavigate,
}: {
  readonly dashboard: Dashboard;
  readonly locale: Locale;
  readonly onNavigate: (path: string) => void;
}) {
  const { t } = useTranslation();
  return (
    <div>
      <section data-testid="dash-imports">
        <h2>{t("dash.imports")}</h2>
        <button data-testid="dash-history" type="button" onClick={() => { onNavigate("/import/history"); }}>{t("nav.import")}</button>
        {dashboard.imports.map((row) => <p key={row.id} data-testid={`dash-import-${row.id}`}>{`${statusLabel(t, row.status)} ${row.createdAt}`}</p>)}
      </section>
      <section data-testid="dash-merchants">
        <h2>{t("dash.merchants")}</h2>
        {dashboard.merchants.map((row) => (
          <p key={row.merchantKey} data-testid={`dash-merchant-${row.merchantKey}`}>{`${row.merchantKey} ${formatMinor(row.amountMinor, locale)}`}</p>
        ))}
      </section>
    </div>
  );
}

function statusLabel(t: (key: "dash.status_open" | "dash.status_done" | "dash.status_reverted") => string, status: string): string {
  if (status === "open") {
    return t("dash.status_open");
  }
  if (status === "done") {
    return t("dash.status_done");
  }
  if (status === "reverted") {
    return t("dash.status_reverted");
  }
  return status;
}
