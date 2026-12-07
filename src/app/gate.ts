import type { Client } from "openapi-fetch";

import { problemCode } from "../api/errors.ts";
import type { Locale } from "../domain/format.ts";
import type { LoginOutcome, SessionUser } from "../domain/session.ts";
import { parseUser } from "../domain/session.ts";
import type { paths } from "../generated/schema.ts";

/** The signed-in user, or null when the session is missing. */
export async function loadSession(api: Client<paths>): Promise<SessionUser | null> {
  const result = await api.GET("/api/v1/auth/me");
  if (!result.response.ok) {
    return null;
  }
  return parseUser(result.data);
}

/** Sign in. The problem `code` is kept for the form. */
export async function submitCredentials(
  api: Client<paths>,
  username: string,
  password: string,
): Promise<LoginOutcome> {
  const result = await api.POST("/api/v1/auth/login", { body: { username, password } });
  if (!result.response.ok) {
    return { code: problemCode(result.error) };
  }
  const user = parseUser(result.data);
  if (user === null) {
    return { code: "unknown" };
  }
  return { user };
}

/** Store the signed-in locale. Null means the server refused. */
export async function saveLocale(api: Client<paths>, locale: Locale): Promise<SessionUser | null> {
  const result = await api.PATCH("/api/v1/auth/me", { body: { locale } });
  if (!result.response.ok) {
    return null;
  }
  return parseUser(result.data);
}

/** End the session. */
export async function endSession(api: Client<paths>): Promise<void> {
  await api.POST("/api/v1/auth/logout");
}
