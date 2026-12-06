import { useTranslation } from "react-i18next";

/** Title that changes once the session is ready. */
export function Greeting({ ready }: { readonly ready: boolean }) {
  const { t } = useTranslation();
  const key = ready ? "app.ready" : "app.title";
  return <h1 data-testid="title">{t(key)}</h1>;
}
