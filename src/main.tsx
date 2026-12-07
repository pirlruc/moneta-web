import { createRoot } from "react-dom/client";

import { createApi } from "./api/client.ts";
import { App } from "./app/App.tsx";
import { loadSession } from "./app/gate.ts";
import { currentPath, go } from "./app/location.ts";
import { createI18n } from "./i18n/index.ts";
import { applyDocumentLocale, readPreLoginLocale } from "./i18n/locale.ts";
import { applyTheme, readTheme } from "./domain/theme.ts";
import "./styles/tokens.css";

const root = document.getElementById("root");
if (root === null) {
  throw new Error("missing root");
}
const locale = readPreLoginLocale(localStorage, navigator.languages);
const instance = await createI18n(locale);
applyDocumentLocale(instance);
const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
const theme = readTheme(localStorage, prefersDark);
applyTheme(theme);
const api = createApi(window.location.origin, {
  cookie: () => document.cookie,
  onUnauthorized() {
    go("/login");
  },
});
const user = await loadSession(api);
createRoot(root).render(
  <App instance={instance} api={api} user={user} path={currentPath()} theme={theme} />,
);
