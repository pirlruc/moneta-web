import { useEffect, useMemo, useState } from "react";
import type { i18n } from "i18next";
import type { Client } from "openapi-fetch";
import { I18nextProvider } from "react-i18next";

import { createActions } from "./actions.ts";
import { currentPath, subscribePath } from "./location.ts";
import { subscribeExpiry } from "./session.ts";
import { shellDeps } from "./deps.ts";
import { expire, initialScreen, move, type Screen, type ShellState } from "./screen.ts";
import { pageActions } from "./pageActions.ts";
import { usePending } from "./pending.ts";
import { routeFor } from "./routes.tsx";
import type { paths } from "../generated/schema.ts";
import type { Locale } from "../domain/format.ts";
import type { SessionUser } from "../domain/session.ts";
import type { Theme } from "../domain/theme.ts";
import { LoginForm } from "../ui/LoginForm.tsx";
import { NotFound } from "../ui/NotFound.tsx";
import { Shell } from "../ui/Shell.tsx";
import { ErrorBoundary } from "../ui/ErrorBoundary.tsx";
import { Restored } from "../ui/remote.ts";

/** Where the recovery view leads. */
const START = "/dashboard";

function useShell(instance: i18n, api: Client<paths>, screen: Screen, theme: Theme) {
  const [current, setScreen] = useState(screen);
  const [scheme, setScheme] = useState(theme);
  const actions = createActions(
    setScreen,
    setScheme,
    shellDeps(instance, api, current.kind === "shell" && !current.expired),
  );
  useEffect(() => subscribePath(() => { setScreen((value) => move(value, currentPath())); }), []);
  useEffect(() => subscribeExpiry(() => { setScreen(expire); }), []);
  return { current, scheme, actions };
}

type ShellView = ReturnType<typeof useShell>;

/** Login, the signed-in shell, or both while an expired session signs in again. */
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
  return (
    <I18nextProvider i18n={instance}>
      <ErrorBoundary onStart={() => { shell.actions.navigate(START); }}>
        <SignIn screen={shell.current} actions={shell.actions} />
        {shell.current.kind === "shell" ? (
          <SignedIn key={shell.current.user.id} api={api} screen={shell.current} scheme={shell.scheme} actions={shell.actions} />
        ) : null}
      </ErrorBoundary>
    </I18nextProvider>
  );
}

function SignIn({ screen, actions }: { readonly screen: Screen; readonly actions: ShellView["actions"] }) {
  if (screen.kind === "shell" && !screen.expired) {
    return null;
  }
  return (
    <LoginForm
      failure={screen.kind === "login" ? screen.error : screen.failure}
      expired={screen.kind === "shell"}
      onSubmit={actions.login}
      onLocale={actions.chooseLocale}
    />
  );
}

interface SignedInProps {
  readonly api: Client<paths>;
  readonly screen: ShellState;
  readonly scheme: Theme;
  readonly actions: ShellView["actions"];
}

/** The shell stays mounted while expired, so a half-filled form survives. */
function SignedIn(props: SignedInProps) {
  return (
    <Restored value={props.screen.restored}>
      <div hidden={props.screen.expired}>
        <Frame {...props} />
      </div>
    </Restored>
  );
}

/** Inside `Restored`, so the number that waits is read again after a sign-in. */
function Frame({ api, screen, scheme, actions }: SignedInProps) {
  const waiting = usePending(api);
  return (
    <Shell
      path={screen.path}
      name={screen.user.displayName}
      theme={scheme}
      palette={screen.palette}
      waiting={waiting}
      hidden={screen.expired}
      failure={screen.expired ? null : screen.failure}
      onNavigate={actions.navigate}
      onTheme={actions.chooseTheme}
      onLocale={actions.chooseLocale}
      onPalette={actions.togglePalette}
      onSignOut={actions.signOut}
    >
      <ErrorBoundary resetKey={screen.path} onStart={() => { actions.navigate(START); }}>
        <Pages api={api} path={screen.path} onNavigate={actions.navigate} onLocale={actions.chooseLocale} />
      </ErrorBoundary>
    </Shell>
  );
}

function Pages({
  api,
  path,
  onNavigate,
  onLocale,
}: {
  readonly api: Client<paths>;
  readonly path: string;
  readonly onNavigate: (path: string) => void;
  readonly onLocale: (locale: Locale) => void;
}) {
  const actions = useMemo(() => pageActions(api), [api]);
  const route = routeFor(path);
  return route === null
    ? <NotFound onNavigate={onNavigate} />
    : route.render({ path, actions, onNavigate, onLocale });
}
