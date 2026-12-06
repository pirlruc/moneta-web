import i18n from "i18next";
import { initReactI18next } from "react-i18next";

import en from "./en/common.json" with { type: "json" };
import pt from "./pt-PT/common.json" with { type: "json" };

import type { Locale } from "../domain/format.ts";

declare module "i18next" {
  interface CustomTypeOptions {
    defaultNS: "common";
    resources: { common: typeof en };
  }
}

/** Build an i18next instance for one locale. Resources are bundled. */
export async function createI18n(locale: Locale): Promise<typeof i18n> {
  const instance = i18n.createInstance();
  await instance.use(initReactI18next).init({
    lng: locale,
    fallbackLng: "pt-PT",
    ns: ["common"],
    defaultNS: "common",
    resources: {
      "pt-PT": { common: pt },
      en: { common: en },
    },
    interpolation: { escapeValue: true },
    returnNull: false,
  });
  return instance;
}
