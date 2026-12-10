import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

import type { ExtraActions } from "../api/extra.ts";
import {
  cashEntry,
  cashHref,
  isoDate,
  rememberedScope,
  rememberScope,
  type CashAccount,
  type CashBody,
  type CashPage,
  type CashReport,
  type CodedChoice,
} from "../domain/extra.ts";
import { formatMinor, parseMinor, type Locale } from "../domain/format.ts";
import { reportWindow, type ReportWindow } from "../domain/household.ts";
import { labelText } from "../domain/txnRead.ts";
import { errorText } from "../i18n/messages.ts";
import { ReportWait, YearSpan } from "./ReportChrome.tsx";
import { MoneyInput } from "./MoneyInput.tsx";

const CASH = "cash";
const BLANK = "";

/** Cash months, lines, and a form whose save is the confirmation. */
export function CashScreen({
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
  const { from, to, group } = reportWindow(path, now);
  const [page, setPage] = useState<CashPage | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let live = true;
    setPage(null);
    void actions.loadCashPage({ from, to, group }).then((value) => {
      if (!live) {
        return;
      }
      setPage("code" in value ? null : value);
      setFailure("code" in value ? value.code : null);
    });
    return () => {
      live = false;
    };
  }, [actions, from, to, group, attempt]);
  if (page === null) {
    return (
      <ReportWait
        prefix={CASH}
        failure={failure}
        pending={failure === null}
        onRetry={() => { setAttempt(attempt + 1); setFailure(null); setPage(null); }}
      />
    );
  }
  return (
    <CashView
      page={page}
      span={{ from, to, group }}
      now={now}
      onNavigate={onNavigate}
      onSave={(body) => actions.saveCash(body)}
      onSaved={() => { setAttempt(attempt + 1); }}
    />
  );
}

function CashView({
  page,
  span,
  now,
  onNavigate,
  onSave,
  onSaved,
}: {
  readonly page: CashPage;
  readonly span: ReportWindow;
  readonly now: Date;
  readonly onNavigate: (path: string) => void;
  readonly onSave: (body: CashBody) => Promise<{ readonly code: string } | null>;
  readonly onSaved: () => void;
}) {
  return (
    <YearSpan
      prefix={CASH}
      window={span}
      pendingCount={page.report.pendingCount}
      pendingMinor={page.report.pendingMinor}
      href={cashHref}
      onNavigate={onNavigate}
    >
      <CashMonths report={page.report} />
      <CashLines report={page.report} />
      <CashForm page={page} now={now} onSave={onSave} onSaved={onSaved} />
    </YearSpan>
  );
}

function CashMonths({ report }: { readonly report: CashReport }) {
  const { t, i18n } = useTranslation();
  const locale: Locale = i18n.language === "en" ? "en" : "pt-PT";
  if (report.months.length === 0) {
    return <p data-testid={`${CASH}-empty`}>{t("report.none")}</p>;
  }
  return (
    <div>
      {report.months.map((row) => (
        <p key={row.period} data-testid={`${CASH}-month-${row.period}`}>
          {`${row.period} ${t("extra.withdrawals")} ${formatMinor(row.withdrawalsMinor, locale)} ${t("extra.recorded")} ${formatMinor(row.recordedMinor, locale)} ${t("extra.unexplained")} ${formatMinor(row.unexplainedMinor, locale)}`}
        </p>
      ))}
    </div>
  );
}

function CashLines({ report }: { readonly report: CashReport }) {
  const { t, i18n } = useTranslation();
  const locale: Locale = i18n.language === "en" ? "en" : "pt-PT";
  return (
    <div>
      <p>{t("extra.lines")}</p>
      {report.lines.map((row, index) => (
        <p key={`${row.valueDate}-${String(index)}`} data-testid={`${CASH}-line-${String(index)}`}>
          {`${row.valueDate} ${row.merchantKey} ${formatMinor(row.amountMinor, locale)}`}
        </p>
      ))}
    </div>
  );
}

function CashForm({
  page,
  now,
  onSave,
  onSaved,
}: {
  readonly page: CashPage;
  readonly now: Date;
  readonly onSave: (body: CashBody) => Promise<{ readonly code: string } | null>;
  readonly onSaved: () => void;
}) {
  const { t, i18n } = useTranslation();
  const locale: Locale = i18n.language === "en" ? "en" : "pt-PT";
  const [accountId, setAccountId] = useState(BLANK);
  const [date, setDate] = useState(isoDate(now));
  const [description, setDescription] = useState(BLANK);
  const [amount, setAmount] = useState(BLANK);
  const [scopeCode, setScopeCode] = useState(rememberedScope(localStorage));
  const [categoryCode, setCategoryCode] = useState(BLANK);
  const [failure, setFailure] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const account = page.catalog.accounts.find((item) => item.id === accountId);
  const parsed = parseMinor(amount, locale);
  const body = cashEntry({
    accountId,
    currency: account === undefined ? BLANK : account.currency,
    date,
    description,
    amountMinor: parsed.ok ? parsed.minor : 0,
    scopeCode,
    categoryCode,
  });
  return (
    <form
      data-testid={`${CASH}-form`}
      onSubmit={(event) => {
        event.preventDefault();
        void submitCash(body, busy, onSave, onSaved, scopeCode, setFailure, setBusy, setDescription, setAmount);
      }}
    >
      <AccountSelect accounts={page.catalog.accounts} accountId={accountId} onChange={setAccountId} />
      <label>
        {t("extra.date")}
        <input data-testid={`${CASH}-date`} type="date" value={date} onChange={(event) => { setDate(event.currentTarget.value); }} />
      </label>
      <label>
        {t("extra.description")}
        <input data-testid={`${CASH}-description`} value={description} onChange={(event) => { setDescription(event.currentTarget.value); }} />
      </label>
      <label>
        {t("extra.amount")}
        <MoneyInput locale={locale} text={amount} onText={setAmount} testId={`${CASH}-amount`} />
      </label>
      <ChoiceSelect
        label={t("extra.scope")}
        testId={`${CASH}-scope`}
        choices={page.catalog.scopes}
        value={scopeCode}
        locale={locale}
        onChange={setScopeCode}
      />
      <ChoiceSelect
        label={t("extra.category")}
        testId={`${CASH}-category`}
        choices={page.catalog.categories}
        value={categoryCode}
        locale={locale}
        onChange={setCategoryCode}
      />
      {failure === null ? null : <p data-testid={`${CASH}-save-error`}>{errorText(i18n, failure)}</p>}
      <button data-testid={`${CASH}-save`} type="submit" disabled={body === null || busy}>{t("extra.save")}</button>
    </form>
  );
}

function AccountSelect({
  accounts,
  accountId,
  onChange,
}: {
  readonly accounts: readonly CashAccount[];
  readonly accountId: string;
  readonly onChange: (value: string) => void;
}) {
  const { t } = useTranslation();
  return (
    <label>
      {t("extra.account")}
      <select data-testid={`${CASH}-account`} value={accountId} onChange={(event) => { onChange(event.currentTarget.value); }}>
        <option value={BLANK}>{t("extra.account")}</option>
        {accounts.map((account) => (
          <option key={account.id} value={account.id}>{account.name}</option>
        ))}
      </select>
    </label>
  );
}

function ChoiceSelect({
  label,
  testId,
  choices,
  value,
  locale,
  onChange,
}: {
  readonly label: string;
  readonly testId: string;
  readonly choices: readonly CodedChoice[];
  readonly value: string;
  readonly locale: Locale;
  readonly onChange: (value: string) => void;
}) {
  return (
    <label>
      {label}
      <select data-testid={testId} value={value} onChange={(event) => { onChange(event.currentTarget.value); }}>
        <option value={BLANK}>{label}</option>
        {choices.map((choice) => (
          <option key={choice.code} value={choice.code}>{labelText(choice.label, locale)}</option>
        ))}
      </select>
    </label>
  );
}

async function submitCash(
  body: CashBody | null,
  busy: boolean,
  onSave: (body: CashBody) => Promise<{ readonly code: string } | null>,
  onSaved: () => void,
  scopeCode: string,
  setFailure: (value: string | null) => void,
  setBusy: (value: boolean) => void,
  setDescription: (value: string) => void,
  setAmount: (value: string) => void,
): Promise<void> {
  if (body === null || busy) {
    return;
  }
  setBusy(true);
  const saved = await onSave(body);
  setBusy(false);
  if (saved !== null) {
    setFailure(saved.code);
    return;
  }
  rememberScope(localStorage, scopeCode);
  setFailure(null);
  setDescription(BLANK);
  setAmount(BLANK);
  onSaved();
}
