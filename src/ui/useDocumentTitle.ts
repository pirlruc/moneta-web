import { useEffect } from "react";
import { useTranslation } from "react-i18next";

import type { TitleKey } from "../domain/commands.ts";

/** Set the localized document title. Null leaves it to another view. */
export function useDocumentTitle(key: TitleKey | "login.submit" | null): void {
  const { t } = useTranslation();
  const title = key === null ? null : t("title.document", { page: t(key), app: t("app.title") });
  useEffect(() => {
    if (title !== null) {
      document.title = title;
    }
  }, [title]);
}
