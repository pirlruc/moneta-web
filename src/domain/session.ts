import type { Failure } from "../api/outcome.ts";
import type { Locale } from "./format.ts";

/** The signed-in user the shell keeps. */
export interface SessionUser {
  readonly id: string;
  readonly username: string;
  readonly displayName: string;
  readonly locale: Locale;
}

/** The signed-in user, or why the sign-in did not happen. */
export type LoginOutcome = { readonly user: SessionUser } | Failure;

function fields(value: unknown): Record<string, unknown> | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return null;
  }
  return Object.fromEntries(Object.entries(value));
}

function textField(value: unknown, key: string): string | null {
  const record = fields(value);
  if (record === null) {
    return null;
  }
  const field = record[key];
  return typeof field === "string" && field.length > 0 ? field : null;
}

function localeField(value: unknown): Locale | null {
  const locale = textField(value, "locale");
  if (locale === "pt-PT" || locale === "en") {
    return locale;
  }
  return null;
}

/** Accept a user payload. Anything else is not a session. */
export function parseUser(value: unknown): SessionUser | null {
  const id = textField(value, "id");
  const username = textField(value, "username");
  const displayName = textField(value, "display_name");
  const locale = localeField(value);
  if (id === null || username === null || displayName === null || locale === null) {
    return null;
  }
  return { id, username, displayName, locale };
}
