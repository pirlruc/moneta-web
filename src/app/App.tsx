import { useState } from "react";
import type { i18n } from "i18next";
import type { Client } from "openapi-fetch";
import { I18nextProvider } from "react-i18next";

import { createActions } from "./actions.ts";
import { shellDeps } from "./deps.ts";
import { initialScreen, type Screen } from "./screen.ts";
import type { paths } from "../generated/schema.ts";
import type { SessionUser } from "../domain/session.ts";
import type { Theme } from "../domain/theme.ts";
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

/** Login, or the signed-in shell. Pages beyond the title come later. */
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
        />
      )}
    </I18nextProvider>
  );
}
