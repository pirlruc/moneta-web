import createClient, { type Client } from "openapi-fetch";

import type { paths } from "../generated/schema.ts";

/** The engine drops the `__Host-` prefix when it runs without TLS. */
const CSRF_COOKIES = ["__Host-moneta_csrf", "moneta_csrf"];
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
  const cookies = cookiesOf(cookieHeader);
  const name = CSRF_COOKIES.find((item) => cookies.has(item));
  return name === undefined ? null : decodeToken(cookies.get(name) ?? "");
}

function cookiesOf(header: string): ReadonlyMap<string, string> {
  const found = new Map<string, string>();
  for (const part of header.split(";")) {
    const trimmed = part.trim();
    const eq = trimmed.indexOf("=");
    if (eq >= 0) {
      found.set(trimmed.slice(0, eq), trimmed.slice(eq + 1));
    }
  }
  return found;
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

/**
 * Typed client. Cookies stay same-origin. A 401 calls `onUnauthorized`,
 * except on login, where it means the password was wrong.
 */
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
    onResponse({ response, schemaPath }) {
      if (response.status === 401 && schemaPath !== LOGIN_PATH) {
        deps.onUnauthorized();
      }
      return response;
    },
  });
  return client;
}
