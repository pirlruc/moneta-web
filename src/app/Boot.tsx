import { useCallback } from "react";
import type { i18n } from "i18next";
import type { Client } from "openapi-fetch";
import { I18nextProvider } from "react-i18next";

import type { paths } from "../generated/schema.ts";
import type { Theme } from "../domain/theme.ts";
import { useLoad } from "../ui/remote.ts";
import { Waiting } from "../ui/Remote.tsx";
import { App } from "./App.tsx";
import { loadSession } from "./gate.ts";
import { currentPath } from "./location.ts";

const BOOT = "boot";

/** Ask who is signed in, then render. A failed question can be asked again. */
export function Boot({ instance, api, theme }: { readonly instance: i18n; readonly api: Client<paths>; readonly theme: Theme }) {
  const load = useCallback(() => loadSession(api), [api]);
  const session = useLoad(load);
  if (session.value === null) {
    return (
      <I18nextProvider i18n={instance}>
        <main>
          <Waiting prefix={BOOT} failure={session.failure} onRetry={session.reload} />
        </main>
      </I18nextProvider>
    );
  }
  return <App instance={instance} api={api} user={session.value.user} path={currentPath()} theme={theme} />;
}
