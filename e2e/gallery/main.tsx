import { createRoot } from "react-dom/client";
import { I18nextProvider } from "react-i18next";

import { createI18n } from "../../src/i18n/index.ts";
import { applyDocumentLocale } from "../../src/i18n/locale.ts";
import "../../src/styles/tokens.css";
import "../../src/styles/base.css";
import "../../src/styles/layout.css";
import "../../src/styles/components.css";
import "../../src/styles/charts.css";
import { ToastProvider } from "../../src/ui/kit/Toast.tsx";
import { Basics } from "./Basics.tsx";
import { Data } from "./Data.tsx";
import { Overlays } from "./Overlays.tsx";

/**
 * Every component of the kit in every state, for a person and for the browser
 * checks. It is built apart from the client: `npm run build:gallery`.
 * `?lang=en` changes the language.
 */
const root = document.getElementById("root");
if (root === null) {
  throw new Error("missing root");
}
const english = new URLSearchParams(window.location.search).get("lang") === "en";
const instance = await createI18n(english ? "en" : "pt-PT");
applyDocumentLocale(instance);
createRoot(root).render(
  <I18nextProvider i18n={instance}>
    <ToastProvider>
      <main className="workspace">
        <h1>{document.title}</h1>
        <Overlays />
        <Data />
        <Basics />
      </main>
    </ToastProvider>
  </I18nextProvider>,
);
