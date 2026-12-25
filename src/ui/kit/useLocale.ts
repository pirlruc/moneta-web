import { useTranslation } from "react-i18next";

import type { Locale } from "../../domain/format.ts";

/** The language on screen, as the locale that formats money and dates. */
export function useLocale(): Locale {
  const { i18n } = useTranslation();
  return i18n.language === "en" ? "en" : "pt-PT";
}
