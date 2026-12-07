import createClient, { type Client } from "openapi-fetch";

import type { paths } from "../generated/schema.ts";

const CSRF_COOKIE = "__Host-moneta_csrf";
const LOGIN_PATH = "/api/v1/auth/login";
const MUTATING = new Set(["POST", "PUT", "PATCH", "DELETE"]);

export interface ApiDeps {
  readonly cookie: () => string;
  readonly onUnauthorized: () => void;
  readonly fetch?: (input: Request) => Promise<Response>;
}

function decodeToken(value: string): string | null {
  if (value.length === 0) {
    return null;
  }
  try {
    return decodeURIComponent(value);
  } catch {
    return null;
  }
}

/** The readable CSRF cookie, or null when it is missing or corrupt. */
export function csrfToken(cookieHeader: string): string | null {
  for (const part of cookieHeader.split(";")) {
    const trimmed = part.trim();
    const eq = trimmed.indexOf("=");
    if (eq < 0) {
      continue;
    }
    if (trimmed.slice(0, eq) === CSRF_COOKIE) {
      return decodeToken(trimmed.slice(eq + 1));
    }
  }
  return null;
}

/**
 * Header value for a mutating call. Login is the one mutation that
 * does not send the header.
 */
export function csrfHeader(method: string, schemaPath: string, cookieHeader: string): string | null {
  if (!MUTATING.has(method) || schemaPath === LOGIN_PATH) {
    return null;
  }
  return csrfToken(cookieHeader);
}

/** Typed client. Cookies stay same-origin. A 401 calls `onUnauthorized`. */
export function createApi(baseUrl: string, deps: ApiDeps): Client<paths> {
  const client = createClient<paths>({
    baseUrl,
    credentials: "same-origin",
    ...(deps.fetch === undefined ? {} : { fetch: deps.fetch }),
  });
  client.use({
    onRequest({ request, schemaPath }) {
      const token = csrfHeader(request.method, schemaPath, deps.cookie());
      if (token !== null) {
        request.headers.set("X-CSRF-Token", token);
      }
      return request;
    },
    onResponse({ response }) {
      if (response.status === 401) {
        deps.onUnauthorized();
      }
      return response;
    },
  });
  return client;
}
