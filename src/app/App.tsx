import { useMemo, useState } from "react";
import type { i18n } from "i18next";
import type { Client } from "openapi-fetch";
import { I18nextProvider } from "react-i18next";

import { dashboardActions } from "../api/dashboard.ts";
import { extraActions } from "../api/extra.ts";
import { householdActions } from "../api/household.ts";
import { importActions } from "../api/imports.ts";
import { ledgerActions } from "../api/ledger.ts";
import { reviewActions } from "../api/review.ts";
import { runActions } from "../api/reclassify.ts";
import { benchActions } from "../api/workbench.ts";
import { editorActions } from "../api/ruleEditor.ts";
import { rulesActions } from "../api/rules.ts";
import { taxonomyActions } from "../api/taxonomy.ts";
import { createActions } from "./actions.ts";
import { shellDeps } from "./deps.ts";
import { initialScreen, type Screen } from "./screen.ts";
import type { paths } from "../generated/schema.ts";
import { isDashboardPath } from "../domain/dashboard.ts";
import { isCashbackPath, isCashPath, isReportsPath } from "../domain/extra.ts";
import { isJointPath, isMemberPath } from "../domain/household.ts";
import { isImportPath } from "../domain/importWizard.ts";
import { isReviewPath } from "../domain/review.ts";
import { runId } from "../domain/reclassify.ts";
import { historyId, workbenchOf } from "../domain/workbench.ts";
import { isRulesPath, ruleEditorId } from "../domain/rules.ts";
import { isSettingsPath, isTaxonomyPath } from "../domain/taxonomy.ts";
import { isTxnPath } from "../domain/txnPath.ts";
import type { SessionUser } from "../domain/session.ts";
import type { Theme } from "../domain/theme.ts";
import { DashboardScreen } from "../ui/DashboardScreen.tsx";
import { CashbackScreen } from "../ui/CashbackScreen.tsx";
import { CashScreen } from "../ui/CashScreen.tsx";
import { ImportScreen } from "../ui/ImportScreen.tsx";
import { JointScreen } from "../ui/JointScreen.tsx";
import { MemberScreen } from "../ui/MemberScreen.tsx";
import { ReportsScreen } from "../ui/ReportsScreen.tsx";
import { RunScreen } from "../ui/RunScreen.tsx";
import { RuleEditor } from "../ui/RuleEditor.tsx";
import { RulesScreen } from "../ui/RulesScreen.tsx";
import { HistoryScreen } from "../ui/HistoryScreen.tsx";
import { Workbench } from "../ui/Workbench.tsx";
import { ReviewScreen } from "../ui/ReviewScreen.tsx";
import { SettingsScreen, TaxonomyScreen } from "../ui/TaxonomyScreen.tsx";
import { TxnScreen } from "../ui/TxnScreen.tsx";
import { LoginForm } from "../ui/LoginForm.tsx";
import { Shell } from "../ui/Shell.tsx";
import type { DashboardActions } from "../api/dashboard.ts";
import type { ExtraActions } from "../api/extra.ts";
import type { HouseholdActions } from "../api/household.ts";
import type { ImportActions } from "../ui/ImportScreen.tsx";
import type { LedgerActions } from "../api/ledger.ts";
import type { ReviewActions } from "../api/review.ts";
import type { RunActions } from "../api/reclassify.ts";
import type { EditorActions } from "../api/ruleEditor.ts";
import type { RulesActions } from "../api/rules.ts";
import type { BenchActions } from "../api/workbench.ts";
import type { TaxonomyActions } from "../api/taxonomy.ts";

function useShell(instance: i18n, api: Client<paths>, screen: Screen, theme: Theme) {
  const [current, setScreen] = useState(screen);
  const [scheme, setScheme] = useState(theme);
  const actions = createActions(
    setScreen,
    setScheme,
    shellDeps(instance, api, current.kind === "shell"),
  );
  return { current, scheme, actions };
}

/** Login, or the signed-in shell. Import is the first page under the title. */
export function App({
  instance,
  api,
  user,
  path,
  theme,
}: {
  readonly instance: i18n;
  readonly api: Client<paths>;
  readonly user: SessionUser | null;
  readonly path: string;
  readonly theme: Theme;
}) {
  const shell = useShell(instance, api, initialScreen(user, path), theme);
  const dashboard = useMemo(() => dashboardActions(api), [api]);
  const extra = useMemo(() => extraActions(api), [api]);
  const household = useMemo(() => householdActions(api), [api]);
  const importing = useMemo(() => importActions(api), [api]);
  const ledger = useMemo(() => ledgerActions(api), [api]);
  const reviewing = useMemo(() => reviewActions(api), [api]);
  const rules = useMemo(() => rulesActions(api), [api]);
  const editor = useMemo(() => editorActions(api), [api]);
  const runs = useMemo(() => runActions(api), [api]);
  const bench = useMemo(() => benchActions(api), [api]);
  const taxonomy = useMemo(() => taxonomyActions(api), [api]);
  return (
    <I18nextProvider i18n={instance}>
      {shell.current.kind === "login" ? (
        <LoginForm
          errorCode={shell.current.error}
          onSubmit={shell.actions.login}
          onLocale={shell.actions.chooseLocale}
        />
      ) : (
        <Shell
          path={shell.current.path}
          theme={shell.scheme}
          palette={shell.current.palette}
          onNavigate={shell.actions.navigate}
          onTheme={shell.actions.chooseTheme}
          onLocale={shell.actions.chooseLocale}
          onPalette={shell.actions.togglePalette}
          onSignOut={shell.actions.signOut}
        >
          <LedgerPages
            path={shell.current.path}
            dashboard={dashboard}
            importing={importing}
            ledger={ledger}
            reviewing={reviewing}
            runs={runs}
            onNavigate={shell.actions.navigate}
          />
          <ReportPages
            path={shell.current.path}
            household={household}
            extra={extra}
            onNavigate={shell.actions.navigate}
          />
          <CatalogPages
            path={shell.current.path}
            taxonomy={taxonomy}
            onNavigate={shell.actions.navigate}
            onLocale={shell.actions.chooseLocale}
            rules={rules}
            editor={editor}
            runs={runs}
            bench={bench}
          />
        </Shell>
      )}
    </I18nextProvider>
  );
}

function LedgerPages({
  path,
  dashboard,
  importing,
  ledger,
  reviewing,
  runs,
  onNavigate,
}: {
  readonly path: string;
  readonly dashboard: DashboardActions;
  readonly importing: ImportActions;
  readonly ledger: LedgerActions;
  readonly reviewing: ReviewActions;
  readonly runs: RunActions;
  readonly onNavigate: (path: string) => void;
}) {
  if (isDashboardPath(path)) {
    return <DashboardScreen path={path} actions={dashboard} onNavigate={onNavigate} />;
  }
  if (isImportPath(path)) {
    return <ImportScreen path={path} actions={importing} onNavigate={onNavigate} />;
  }
  if (isTxnPath(path)) {
    return <TxnScreen path={path} actions={ledger} runs={runs} onNavigate={onNavigate} />;
  }
  if (isReviewPath(path)) {
    return <ReviewScreen path={path} actions={reviewing} />;
  }
  return null;
}

function ReportPages({
  path,
  household,
  extra,
  onNavigate,
}: {
  readonly path: string;
  readonly household: HouseholdActions;
  readonly extra: ExtraActions;
  readonly onNavigate: (path: string) => void;
}) {
  if (isJointPath(path)) {
    return <JointScreen path={path} actions={household} onNavigate={onNavigate} />;
  }
  if (isMemberPath(path)) {
    return <MemberScreen path={path} actions={household} onNavigate={onNavigate} />;
  }
  if (isReportsPath(path)) {
    return <ReportsScreen path={path} actions={extra} onNavigate={onNavigate} />;
  }
  if (isCashbackPath(path)) {
    return <CashbackScreen path={path} actions={extra} onNavigate={onNavigate} />;
  }
  if (isCashPath(path)) {
    return <CashScreen path={path} actions={extra} onNavigate={onNavigate} />;
  }
  return null;
}

function CatalogPages({
  path,
  taxonomy,
  onNavigate,
  onLocale,
  rules,
  editor,
  runs,
  bench,
}: {
  readonly path: string;
  readonly taxonomy: TaxonomyActions;
  readonly onNavigate: (path: string) => void;
  readonly onLocale: (locale: "pt-PT" | "en") => void;
  readonly rules: RulesActions;
  readonly editor: EditorActions;
  readonly runs: RunActions;
  readonly bench: BenchActions;
}) {
  if (runId(path) !== null) {
    return <RunScreen path={path} actions={runs} onNavigate={onNavigate} />;
  }
  if (historyId(path) !== null) {
    return <HistoryScreen path={path} actions={bench} onNavigate={onNavigate} />;
  }
  if (workbenchOf(path) !== null) {
    return <Workbench path={path} actions={bench} onNavigate={onNavigate} />;
  }
  if (ruleEditorId(path) !== null) {
    return <RuleEditor path={path} actions={editor} onNavigate={onNavigate} />;
  }
  if (isRulesPath(path)) {
    return <RulesScreen path={path} actions={rules} onNavigate={onNavigate} />;
  }
  if (isTaxonomyPath(path)) {
    return <TaxonomyScreen path={path} actions={taxonomy} onNavigate={onNavigate} />;
  }
  if (isSettingsPath(path)) {
    return (
      <SettingsScreen
        path={path}
        actions={taxonomy}
        onNavigate={onNavigate}
        onLocale={onLocale}
      />
    );
  }
  return null;
}
