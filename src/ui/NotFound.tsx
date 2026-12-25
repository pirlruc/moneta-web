import { useTranslation } from "react-i18next";

import { followLink } from "../app/actions.ts";

/** An address no page has. */
export function NotFound({ onNavigate }: { readonly onNavigate: (path: string) => void }) {
  const { t } = useTranslation();
  return (
    <section data-testid="not-found">
      <p>{t("page.missing")}</p>
      <a data-testid="not-found-home" href="/dashboard" onClick={followLink(onNavigate)}>{t("page.home")}</a>
    </section>
  );
}
