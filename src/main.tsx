import { createRoot } from "react-dom/client";

import { App } from "./app/App.tsx";
import { createI18n } from "./i18n/index.ts";
import { applyDocumentLocale, readPreLoginLocale } from "./i18n/locale.ts";

const root = document.getElementById("root");
if (root === null) {
  throw new Error("missing root");
}
const locale = readPreLoginLocale(localStorage, navigator.languages);
const instance = await createI18n(locale);
applyDocumentLocale(instance);
createRoot(root).render(<App instance={instance} ready={false} />);
