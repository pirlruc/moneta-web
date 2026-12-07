import { useState } from "react";
import { useTranslation } from "react-i18next";

import { preventThen, reportValue } from "../app/actions.ts";
import type { Locale } from "../domain/format.ts";
import { errorText } from "../i18n/messages.ts";

/** Sign-in form. The language menu is the pre-login choice. */
export function LoginForm({
  errorCode,
  onSubmit,
  onLocale,
}: {
  readonly errorCode: string | null;
  readonly onSubmit: (username: string, password: string) => void;
  readonly onLocale: (locale: Locale) => void;
}) {
  const { t, i18n } = useTranslation();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  return (
    <main className="login">
      <h1 data-testid="title">{t("app.title")}</h1>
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
        {errorCode === null ? null : (
          <p data-testid="login-error" role="alert">
            {errorText(i18n, errorCode)}
          </p>
        )}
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
