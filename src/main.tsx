import { createRoot } from "react-dom/client";

import { createApi } from "./api/client.ts";
import { Boot } from "./app/Boot.tsx";
import { expireSession } from "./app/session.ts";
import { createI18n } from "./i18n/index.ts";
import { applyDocumentLocale, readPreLoginLocale } from "./i18n/locale.ts";
import { applyTheme, readTheme } from "./domain/theme.ts";
import "./styles/tokens.css";
import "./styles/base.css";
import "./styles/layout.css";
import "./styles/components.css";
import "./styles/charts.css";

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
  onUnauthorized: expireSession,
});
createRoot(root).render(<Boot instance={instance} api={api} theme={theme} />);
