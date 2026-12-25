import i18n from "i18next";
import { initReactI18next } from "react-i18next";

import enCommon from "./en/common.json" with { type: "json" };
import enErrors from "./en/errors.json" with { type: "json" };
import enFormat from "./en/format.json" with { type: "json" };
import enKit from "./en/kit.json" with { type: "json" };
import enRules from "./en/rules.json" with { type: "json" };
import ptCommon from "./pt-PT/common.json" with { type: "json" };
import ptErrors from "./pt-PT/errors.json" with { type: "json" };
import ptFormat from "./pt-PT/format.json" with { type: "json" };
import ptKit from "./pt-PT/kit.json" with { type: "json" };
import ptRules from "./pt-PT/rules.json" with { type: "json" };

import type { Locale } from "../domain/format.ts";

const NAMESPACES = ["common", "errors", "rules", "format"] as const;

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
      "pt-PT": { common: { ...ptCommon, ...ptKit }, errors: ptErrors, rules: ptRules, format: ptFormat },
      en: { common: { ...enCommon, ...enKit }, errors: enErrors, rules: enRules, format: enFormat },
    },
    interpolation: { escapeValue: true },
    returnNull: false,
  });
  return instance;
}
