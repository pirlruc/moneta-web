import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

import type { ExtraActions } from "../api/extra.ts";
import {
  REPORT_TABS,
  reportsHref,
  reportTab,
  seriesBars,
  trendDimension,
  trendQuery,
  TREND_DIMENSIONS,
  type AnnualReport,
  type CardReport,
  type ReportBundle,
  type ReportTab,
  type TagReport,
  type TrendDimension,
  type TrendReport,
} from "../domain/extra.ts";
import { formatMinor, type Locale } from "../domain/format.ts";
import type { ReportWindow } from "../domain/household.ts";
import { labelText } from "../domain/txnRead.ts";
import { ReportWait, YearSpan } from "./ReportChrome.tsx";

const REPORTS = "reports";
const CURRENT = "page";

const TAB_KEY = {
  annual: "extra.annual",
  trends: "extra.trends",
  tags: "extra.tags",
  cards: "extra.cards",
} as const;

const DIM_KEY = {
  category: "extra.dim_category",
  subcategory: "extra.dim_subcategory",
  tag: "extra.dim_tag",
  beneficiary: "extra.dim_beneficiary",
  merchant: "extra.dim_merchant",
} as const;

const STATUS_KEY = {
  reconciled: "extra.status_reconciled",
  missing_statement: "extra.status_missing",
  amount_mismatch: "extra.status_mismatch",
} as const;

/** Relatórios. Nothing here registers a line. */
export function ReportsScreen({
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
  const tab = reportTab(path);
  const query = trendQuery(path, now);
  const { from, to, group } = query.window;
  const [bundle, setBundle] = useState<ReportBundle | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (tab === "trends" && query.key.trim() === "") {
      setBundle({ tab: "trends", report: { pendingCount: 0, pendingMinor: 0, points: [] } });
      setFailure(null);
      return;
    }
    let live = true;
    setBundle(null);
    setFailure(null);
    void actions.loadReport(tab, { from, to, group }, query.dimension, query.key).then((value) => {
      if (!live) {
        return;
      }
      setBundle("code" in value ? null : value);
      setFailure("code" in value ? value.code : null);
    });
    return () => {
      live = false;
    };
  }, [actions, tab, from, to, group, query.dimension, query.key, attempt]);
  return (
    <section>
      <ReportTabs tab={tab} path={path} now={now} onNavigate={onNavigate} />
      {bundle === null || bundle.tab !== tab ? (
        <ReportWait
          prefix={REPORTS}
          failure={failure}
          pending={failure === null}
          onRetry={() => { setAttempt(attempt + 1); setFailure(null); setBundle(null); }}
        />
      ) : (
        <ReportBody bundle={bundle} path={path} now={now} onNavigate={onNavigate} />
      )}
    </section>
  );
}

function ReportTabs({
  tab,
  path,
  now,
  onNavigate,
}: {
  readonly tab: ReportTab;
  readonly path: string;
  readonly now: Date;
  readonly onNavigate: (path: string) => void;
}) {
  const { t } = useTranslation();
  const query = trendQuery(path, now);
  return (
    <div>
      {REPORT_TABS.map((item) => (
        <button
          key={item}
          data-testid={`${REPORTS}-tab-${item}`}
          type="button"
          aria-current={item === tab ? CURRENT : undefined}
          onClick={() => { onNavigate(reportsHref(item, query.window, query.dimension, query.key)); }}
        >
          {t(TAB_KEY[item])}
        </button>
      ))}
    </div>
  );
}

function ReportBody({
  bundle,
  path,
  now,
  onNavigate,
}: {
  readonly bundle: ReportBundle;
  readonly path: string;
  readonly now: Date;
  readonly onNavigate: (path: string) => void;
}) {
  if (bundle.tab === "annual") {
    return <AnnualView report={bundle.report} />;
  }
  if (bundle.tab === "cards") {
    return <CardView report={bundle.report} />;
  }
  const query = trendQuery(path, now);
  const href = (window: ReportWindow) => reportsHref(bundle.tab, window, query.dimension, query.key);
  return (
    <YearSpan
      prefix={REPORTS}
      window={query.window}
      pendingCount={bundle.report.pendingCount}
      pendingMinor={bundle.report.pendingMinor}
      href={href}
      onNavigate={onNavigate}
    >
      {bundle.tab === "trends" ? <TrendView report={bundle.report} path={path} now={now} onNavigate={onNavigate} /> : null}
      {bundle.tab === "tags" ? <TagView report={bundle.report} /> : null}
    </YearSpan>
  );
}

function AnnualView({ report }: { readonly report: AnnualReport }) {
  const { t, i18n } = useTranslation();
  const locale: Locale = i18n.language === "en" ? "en" : "pt-PT";
  if (report.years.length === 0) {
    return <p data-testid={`${REPORTS}-empty`}>{t("report.none")}</p>;
  }
  return (
    <div>
      {report.years.map((year) => (
        <section key={year.year} data-testid={`${REPORTS}-year-${String(year.year)}`}>
          <p data-testid={`${REPORTS}-total-${String(year.year)}`}>
            {`${t("report.total")} ${formatMinor(year.totalMinor, locale)}`}
          </p>
          {year.categories.map((row) => (
            <p key={row.code} data-testid={`${REPORTS}-cat-${String(year.year)}-${row.code}`}>
              {`${labelText(row.label, locale)} ${formatMinor(row.amountMinor, locale)}`}
            </p>
          ))}
        </section>
      ))}
    </div>
  );
}

function TrendView({
  report,
  path,
  now,
  onNavigate,
}: {
  readonly report: TrendReport;
  readonly path: string;
  readonly now: Date;
  readonly onNavigate: (path: string) => void;
}) {
  const { t, i18n } = useTranslation();
  const locale: Locale = i18n.language === "en" ? "en" : "pt-PT";
  const bars = seriesBars(report.points);
  return (
    <div>
      <TrendForm path={path} now={now} onNavigate={onNavigate} />
      {report.points.length === 0 ? <p data-testid={`${REPORTS}-empty`}>{t("report.none")}</p> : null}
      {bars.map((bar, index) => (
        <PointRow key={bar.period} bar={bar} amount={amountAt(report.points, index)} locale={locale} />
      ))}
    </div>
  );
}

function TrendForm({
  path,
  now,
  onNavigate,
}: {
  readonly path: string;
  readonly now: Date;
  readonly onNavigate: (path: string) => void;
}) {
  const { t } = useTranslation();
  const query = trendQuery(path, now);
  const [dimension, setDimension] = useState<TrendDimension>(query.dimension);
  const [key, setKey] = useState(query.key);
  useEffect(() => {
    setDimension(query.dimension);
    setKey(query.key);
  }, [query.dimension, query.key]);
  return (
    <form
      data-testid={`${REPORTS}-trend-form`}
      onSubmit={(event) => {
        event.preventDefault();
        onNavigate(reportsHref("trends", query.window, dimension, key.trim()));
      }}
    >
      <label>
        {t("extra.dimension")}
        <select
          data-testid={`${REPORTS}-dimension`}
          value={dimension}
          onChange={(event) => { setDimension(trendDimension(event.currentTarget.value)); }}
        >
          {TREND_DIMENSIONS.map((item) => (
            <option key={item} value={item}>{t(DIM_KEY[item])}</option>
          ))}
        </select>
      </label>
      <label>
        {t("extra.key")}
        <input
          data-testid={`${REPORTS}-key`}
          value={key}
          onChange={(event) => { setKey(event.currentTarget.value); }}
        />
      </label>
      <button data-testid={`${REPORTS}-show`} type="submit">{t("extra.show")}</button>
    </form>
  );
}

function PointRow({
  bar,
  amount,
  locale,
}: {
  readonly bar: { readonly period: string; readonly pct: number };
  readonly amount: number;
  readonly locale: Locale;
}) {
  return (
    <p data-testid={`${REPORTS}-point-${bar.period}`}>
      <span className="dash-track"><span className="dash-fill" style={{ width: `${String(bar.pct)}%` }} /></span>
      {`${bar.period} ${formatMinor(amount, locale)}`}
    </p>
  );
}

function amountAt(points: TrendReport["points"], index: number): number {
  const point = points[index];
  return point === undefined ? 0 : point.amountMinor;
}

function TagView({ report }: { readonly report: TagReport }) {
  const { t, i18n } = useTranslation();
  const locale: Locale = i18n.language === "en" ? "en" : "pt-PT";
  if (report.tags.length === 0) {
    return <p data-testid={`${REPORTS}-empty`}>{t("report.none")}</p>;
  }
  return (
    <div>
      {report.tags.map((tag) => (
        <p key={tag.name} data-testid={`${REPORTS}-tag-${tag.name}`}>
          {`${tag.name} ${formatMinor(tag.totalMinor, locale)} ${tag.first} ${tag.last}`}
        </p>
      ))}
    </div>
  );
}

function CardView({ report }: { readonly report: CardReport }) {
  const { t, i18n } = useTranslation();
  const locale: Locale = i18n.language === "en" ? "en" : "pt-PT";
  if (report.statements.length === 0) {
    return <p data-testid={`${REPORTS}-empty`}>{t("report.none")}</p>;
  }
  return (
    <div>
      {report.statements.map((row) => (
        <p key={row.id} data-testid={`${REPORTS}-card-${row.id}`}>
          {`${cardStatus(t, row.status)} ${formatMinor(row.differenceMinor, locale)} ${formatMinor(row.debitedMinor, locale)}`}
        </p>
      ))}
    </div>
  );
}

function cardStatus(t: (key: (typeof STATUS_KEY)[keyof typeof STATUS_KEY]) => string, status: string): string {
  const known = statusText(status);
  return known === null ? status : t(STATUS_KEY[known]);
}

function statusText(status: string): keyof typeof STATUS_KEY | null {
  if (status === "reconciled" || status === "missing_statement" || status === "amount_mismatch") {
    return status;
  }
  return null;
}
