import { useEffect, useRef, useState, type RefObject } from "react";
import { useTranslation } from "react-i18next";

import type { Failure } from "../api/outcome.ts";
import { preventThen, reportValue } from "../app/actions.ts";
import type { Locale } from "../domain/format.ts";
import { Button } from "./kit/Button.tsx";
import { Field, focusFirstInvalid } from "./kit/Field.tsx";
import { Alert } from "./Remote.tsx";
import { useDocumentTitle } from "./useDocumentTitle.ts";
import { LocaleChoice } from "./UserMenu.tsx";

const LOGIN_ERROR = "login-error";
const SUBMIT = "login-submit";
const LOCALE = "locale";

/** Sign-in form. The language menu is the pre-login choice. */
export function LoginForm({
  failure,
  expired = false,
  onSubmit,
  onLocale,
}: {
  readonly failure: Failure | null;
  readonly expired?: boolean;
  /** Settles when the engine answered. */
  readonly onSubmit: (username: string, password: string) => Promise<void>;
  readonly onLocale: (locale: Locale) => void;
}) {
  const { t } = useTranslation();
  useDocumentTitle("login.submit");
  const form = useRef<HTMLFormElement>(null);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const attempt = useMissing(form);
  const send = () => {
    if (busy || attempt.refuse(username === "" || password === "")) {
      return;
    }
    setBusy(true);
    void onSubmit(username, password).finally(() => { setBusy(false); });
  };
  const missing = (value: string) => attempt.tried > 0 && value === "" ? t("login.required") : null;
  return (
    <main className="login">
      <h1 data-testid="title">{t("app.title")}</h1>
      {expired ? <p data-testid="login-expired" role="status">{t("session.expired")}</p> : null}
      <form ref={form} className="login-form" noValidate onSubmit={preventThen(send)}>
        <Field label={t("login.username")} error={missing(username)}>
          {(control) => (
            <input
              {...control}
              data-testid="login-username"
              name="username"
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              required
              value={username}
              onChange={reportValue(setUsername)}
            />
          )}
        </Field>
        <Field label={t("login.password")} error={missing(password)}>
          {(control) => (
            <input
              {...control}
              data-testid="login-password"
              name="password"
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={reportValue(setPassword)}
            />
          )}
        </Field>
        <Alert testId={LOGIN_ERROR} failure={failure} />
        <Button variant="primary" type="submit" busy={busy} testId={SUBMIT}>{busy ? t("login.busy") : t("login.submit")}</Button>
      </form>
      <LocaleChoice testId={LOCALE} onLocale={onLocale} />
    </main>
  );
}

/** Count the refused tries, and put the focus on the first empty field after each one. */
function useMissing(form: RefObject<HTMLFormElement | null>) {
  const [tried, setTried] = useState(0);
  useEffect(() => {
    if (tried > 0 && form.current !== null) {
      focusFirstInvalid(form.current);
    }
  }, [tried, form]);
  const refuse = (empty: boolean) => {
    if (empty) {
      setTried((count) => count + 1);
    }
    return empty;
  };
  return { tried, refuse };
}
