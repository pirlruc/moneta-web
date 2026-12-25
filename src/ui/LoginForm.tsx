import { useState } from "react";
import { useTranslation } from "react-i18next";

import { preventThen, reportValue } from "../app/actions.ts";
import type { Locale } from "../domain/format.ts";
import type { Failure } from "../api/outcome.ts";
import { Alert } from "./Remote.tsx";
import { useDocumentTitle } from "./useDocumentTitle.ts";

const LOGIN_ERROR = "login-error";

/** Sign-in form. The language menu is the pre-login choice. */
export function LoginForm({
  failure,
  expired = false,
  onSubmit,
  onLocale,
}: {
  readonly failure: Failure | null;
  readonly expired?: boolean;
  readonly onSubmit: (username: string, password: string) => void;
  readonly onLocale: (locale: Locale) => void;
}) {
  const { t } = useTranslation();
  useDocumentTitle("login.submit");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  return (
    <main className="login">
      <h1 data-testid="title">{t("app.title")}</h1>
      {expired ? <p data-testid="login-expired" role="status">{t("session.expired")}</p> : null}
      <form className="login-form" onSubmit={preventThen(() => { onSubmit(username, password); })}>
        <label>
          <span>{t("login.username")}</span>
          <input
            data-testid="login-username"
            name="username"
            value={username}
            onChange={reportValue(setUsername)}
          />
        </label>
        <label>
          <span>{t("login.password")}</span>
          <input
            data-testid="login-password"
            name="password"
            type="password"
            value={password}
            onChange={reportValue(setPassword)}
          />
        </label>
        <Alert testId={LOGIN_ERROR} failure={failure} />
        <button data-testid="login-submit" type="submit">
          {t("login.submit")}
        </button>
      </form>
      <div className="locale-menu">
        <span>{t("login.language")}</span>
        <button data-testid="locale-pt-PT" type="button" onClick={() => { onLocale("pt-PT"); }}>
          {t("locale.pt")}
        </button>
        <button data-testid="locale-en" type="button" onClick={() => { onLocale("en"); }}>
          {t("locale.en")}
        </button>
      </div>
    </main>
  );
}
