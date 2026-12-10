import { useMemo, useState } from "react";
import type { i18n } from "i18next";
import type { Client } from "openapi-fetch";
import { I18nextProvider } from "react-i18next";

import { dashboardActions } from "../api/dashboard.ts";
import { householdActions } from "../api/household.ts";
import { importActions } from "../api/imports.ts";
import { ledgerActions } from "../api/ledger.ts";
import { reviewActions } from "../api/review.ts";
import { createActions } from "./actions.ts";
import { shellDeps } from "./deps.ts";
import { initialScreen, type Screen } from "./screen.ts";
import type { paths } from "../generated/schema.ts";
import { isDashboardPath } from "../domain/dashboard.ts";
import { isJointPath, isMemberPath } from "../domain/household.ts";
import { isImportPath } from "../domain/importWizard.ts";
import { isReviewPath } from "../domain/review.ts";
import { isTxnPath } from "../domain/txnPath.ts";
import type { SessionUser } from "../domain/session.ts";
import type { Theme } from "../domain/theme.ts";
import { DashboardScreen } from "../ui/DashboardScreen.tsx";
import { ImportScreen } from "../ui/ImportScreen.tsx";
import { JointScreen } from "../ui/JointScreen.tsx";
import { MemberScreen } from "../ui/MemberScreen.tsx";
import { ReviewScreen } from "../ui/ReviewScreen.tsx";
import { TxnScreen } from "../ui/TxnScreen.tsx";
import { LoginForm } from "../ui/LoginForm.tsx";
import { Shell } from "../ui/Shell.tsx";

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
  const household = useMemo(() => householdActions(api), [api]);
  const importing = useMemo(() => importActions(api), [api]);
  const ledger = useMemo(() => ledgerActions(api), [api]);
  const reviewing = useMemo(() => reviewActions(api), [api]);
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
          {isDashboardPath(shell.current.path) ? (
            <DashboardScreen
              path={shell.current.path}
              actions={dashboard}
              onNavigate={shell.actions.navigate}
            />
          ) : null}
          {isImportPath(shell.current.path) ? (
            <ImportScreen
              path={shell.current.path}
              actions={importing}
              onNavigate={shell.actions.navigate}
            />
          ) : null}
          {isTxnPath(shell.current.path) ? (
            <TxnScreen
              path={shell.current.path}
              actions={ledger}
              onNavigate={shell.actions.navigate}
            />
          ) : null}
          {isReviewPath(shell.current.path) ? (
            <ReviewScreen path={shell.current.path} actions={reviewing} />
          ) : null}
          {isJointPath(shell.current.path) ? (
            <JointScreen
              path={shell.current.path}
              actions={household}
              onNavigate={shell.actions.navigate}
            />
          ) : null}
          {isMemberPath(shell.current.path) ? (
            <MemberScreen
              path={shell.current.path}
              actions={household}
              onNavigate={shell.actions.navigate}
            />
          ) : null}
        </Shell>
      )}
    </I18nextProvider>
  );
}
