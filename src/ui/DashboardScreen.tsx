import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

import type { DashboardActions } from "../api/dashboard.ts";
import { categoryBars, monthColumns } from "../domain/chartOptions.ts";
import {
  dashboardMonthFrom,
  shiftMonth,
  type Dashboard,
} from "../domain/dashboard.ts";
import { formatMinor, formatMonth, formatRate, type Locale } from "../domain/format.ts";
import { categoryHref } from "../domain/txnPath.ts";
import { labelText } from "../domain/txnRead.ts";
import { errorText } from "../i18n/messages.ts";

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
  const [bundle, setBundle] = useState<Awaited<ReturnType<DashboardActions["load"]>> | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let live = true;
    void actions.load(month).then((value) => {
      if (!live) {
        return;
      }
      setBundle(value);
      setFailure("code" in value ? value.code : null);
    });
    return () => {
      live = false;
    };
  }, [actions, month, attempt]);
  if (bundle === null || "code" in bundle) {
    return <Waiting bundle={bundle} failure={failure} onRetry={() => { setAttempt(attempt + 1); setFailure(null); setBundle(null); }} />;
  }
  return (
    <DashboardView
      dashboard={bundle.dashboard}
      categoryIds={bundle.categoryIds}
      onNavigate={onNavigate}
    />
  );
}

function Waiting({
  bundle,
  failure,
  onRetry,
}: {
  readonly bundle: Awaited<ReturnType<DashboardActions["load"]>> | null;
  readonly failure: string | null;
  readonly onRetry: () => void;
}) {
  const { t, i18n } = useTranslation();
  if (bundle !== null && failure !== null) {
    return (
      <section data-testid="dash-error-panel">
        <p data-testid="dash-error">{errorText(i18n, failure)}</p>
        <button data-testid="dash-retry" type="button" onClick={onRetry}>{t("dash.retry")}</button>
      </section>
    );
  }
  return <p data-testid="dash-loading">{t("dash.loading")}</p>;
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
  const bars = categoryBars(dashboard.categories);
  const columns = monthColumns(dashboard.months);
  return (
    <section data-testid="dash-board">
      <header>
        <button data-testid="dash-prev" type="button" onClick={() => { onNavigate(monthHref(shiftMonth(dashboard.month, -1))); }}>{t("dash.previous")}</button>
        <p data-testid="dash-month">{formatMonth(dashboard.month, locale)}</p>
        <button data-testid="dash-next" type="button" onClick={() => { onNavigate(monthHref(shiftMonth(dashboard.month, 1))); }}>{t("dash.next")}</button>
      </header>
      {dashboard.pendingCount > 0 ? <Pending dashboard={dashboard} locale={locale} onNavigate={onNavigate} /> : null}
      <Kpis dashboard={dashboard} locale={locale} />
      <CategoryChart dashboard={dashboard} bars={bars} locale={locale} onOpen={(code) => { openCategory(code, categoryIds, onNavigate); }} />
      <MonthChart columns={columns} />
      <Transfer dashboard={dashboard} locale={locale} />
      <p data-testid="dash-unexplained">{t("dash.unexplained", { amount: formatMinor(dashboard.unexplainedMinor, locale) })}</p>
      <Lists dashboard={dashboard} locale={locale} onNavigate={onNavigate} />
    </section>
  );
}

function monthHref(month: string): string {
  return `/dashboard?month=${month}`;
}

function openCategory(code: string, ids: Readonly<Record<string, string>>, onNavigate: (path: string) => void): void {
  const id = ids[code];
  onNavigate(id === undefined ? "/transactions" : categoryHref(id));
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
  bars,
  locale,
  onOpen,
}: {
  readonly dashboard: Dashboard;
  readonly bars: ReturnType<typeof categoryBars>;
  readonly locale: Locale;
  readonly onOpen: (code: string) => void;
}) {
  const { t } = useTranslation();
  return (
    <section data-testid="dash-categories">
      <h2>{t("dash.categories")}</h2>
      {dashboard.categories.length === 0 ? <p data-testid="dash-categories-empty">{t("dash.none")}</p> : null}
      {dashboard.categories.map((row, index) => (
        <button key={row.code} data-testid={`dash-bar-${row.code}`} type="button" onClick={() => { onOpen(row.code); }}>
          <span>{labelText(row.label, locale)}</span>
          <span className="dash-track"><span className="dash-ghost" style={{ width: `${String(bars[index]?.averagePct ?? 0)}%` }} /><span className="dash-fill" style={{ width: `${String(bars[index]?.amountPct ?? 0)}%` }} /></span>
        </button>
      ))}
    </section>
  );
}

function MonthChart({ columns }: { readonly columns: ReturnType<typeof monthColumns> }) {
  const { t } = useTranslation();
  return (
    <section data-testid="dash-months">
      <h2>{t("dash.months")}</h2>
      {columns.length === 0 ? <p data-testid="dash-months-empty">{t("dash.none")}</p> : null}
      <div className="dash-stack">
        {columns.map((column) => (
          <div key={column.period} data-testid={`dash-month-${column.period}`} className="dash-column">
            {column.segments.map((segment) => (
              <span key={segment.code} className="dash-segment" style={{ height: `${String(segment.pct)}%` }} />
            ))}
            <span className="dash-income" style={{ bottom: `${String(column.incomePct)}%` }} />
          </div>
        ))}
      </div>
    </section>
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
