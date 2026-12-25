import { useLocale } from "../../src/ui/kit/useLocale.ts";

/** An invented text of the gallery in both languages. The catalogs hold only texts of the client. */
export function useBoth(): (pt: string, en: string) => string {
  const locale = useLocale();
  return (pt, en) => locale === "en" ? en : pt;
}
