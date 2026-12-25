import i18n from "i18next";
import { initReactI18next } from "react-i18next";

import enErrors from "./en/errors.json" with { type: "json" };
import enFormat from "./en/format.json" with { type: "json" };
import { pages as enPages } from "./en/index.ts";
import ptErrors from "./pt-PT/errors.json" with { type: "json" };
import ptFormat from "./pt-PT/format.json" with { type: "json" };
import { pages as ptPages } from "./pt-PT/index.ts";

import type { Locale } from "../domain/format.ts";

const NAMESPACES = ["common", "errors", "format"] as const;

/** Build an i18next instance for one locale. Resources are bundled. */
export async function createI18n(locale: Locale): Promise<typeof i18n> {
  const instance = i18n.createInstance();
  await instance.use(initReactI18next).init({
    lng: locale,
    fallbackLng: "pt-PT",
    supportedLngs: ["pt-PT", "en"],
    ns: [...NAMESPACES],
    defaultNS: "common",
    resources: {
      "pt-PT": { common: ptPages, errors: ptErrors, format: ptFormat },
      en: { common: enPages, errors: enErrors, format: enFormat },
    },
    interpolation: { escapeValue: true },
    returnNull: false,
  });
  return instance;
}
