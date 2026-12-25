import type { i18n } from "i18next";
import type { Client } from "openapi-fetch";

import type { paths } from "../generated/schema.ts";
import { applyDocumentLocale, writePreLoginLocale } from "../i18n/locale.ts";
import { applyTheme, writeTheme } from "../domain/theme.ts";
import type { ActionDeps } from "./actions.ts";
import { endSession, saveLocale, submitCredentials } from "./gate.ts";
import { arrive, go } from "./location.ts";

/** Wire the shell handlers to the API, the document, and local storage. */
export function shellDeps(instance: i18n, api: Client<paths>, signedIn: boolean): ActionDeps {
  return {
    signedIn,
    submit: (username, password) => submitCredentials(api, username, password),
    saveLocale: (locale) => saveLocale(api, locale),
    logout: () => endSession(api),
    applyLocale(locale) {
      void instance.changeLanguage(locale).then(() => {
        applyDocumentLocale(instance);
      });
    },
    rememberLocale(locale) {
      writePreLoginLocale(localStorage, locale);
    },
    applyTheme(next) {
      writeTheme(localStorage, next);
      applyTheme(next);
    },
    go,
    arrive,
  };
}
