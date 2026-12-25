import type { Client } from "openapi-fetch";

import { failureOf, outcome, refused, type Failure } from "../api/outcome.ts";
import type { Locale } from "../domain/format.ts";
import type { LoginOutcome, SessionUser } from "../domain/session.ts";
import { parseUser } from "../domain/session.ts";
import type { paths } from "../generated/schema.ts";

/** Who is signed in. A 401 is nobody; anything else that failed is a failure. */
export async function loadSession(api: Client<paths>): Promise<{ readonly user: SessionUser | null } | Failure> {
  const result = await outcome(api.GET("/api/v1/auth/me"));
  if (result.kind === "ok") {
    return { user: parseUser(result.data) };
  }
  return result.status === 401 ? { user: null } : result;
}

/** Sign in. The failure is kept for the form. */
export async function submitCredentials(
  api: Client<paths>,
  username: string,
  password: string,
): Promise<LoginOutcome> {
  const result = await outcome(api.POST("/api/v1/auth/login", { body: { username, password } }));
  if (result.kind !== "ok") {
    return result;
  }
  const user = parseUser(result.data);
  return user === null ? refused(result.status, "unknown") : { user };
}

/** Store the signed-in locale. */
export async function saveLocale(api: Client<paths>, locale: Locale): Promise<SessionUser | Failure> {
  const result = await outcome(api.PATCH("/api/v1/auth/me", { body: { locale } }));
  if (result.kind !== "ok") {
    return result;
  }
  return parseUser(result.data) ?? refused(result.status, "unknown");
}

/** End the session. A session that is already gone counts as ended. */
export async function endSession(api: Client<paths>): Promise<Failure | null> {
  const failure = failureOf(await outcome(api.POST("/api/v1/auth/logout")));
  return failure?.status === 401 ? null : failure;
}
