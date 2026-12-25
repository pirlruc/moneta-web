import type { Client } from "openapi-fetch";

import { createApi } from "../api/client.ts";
import type { paths } from "../generated/schema.ts";

type Reply = (request: Request) => Response | Promise<Response>;

/** The real client over a fake `fetch`, so tests see the real response shapes. */
export function fakeApi(
  reply: Reply,
  overrides: { readonly cookie?: () => string; readonly onUnauthorized?: () => void } = {},
): Client<paths> {
  return createApi("https://moneta.test", {
    cookie: overrides.cookie ?? (() => ""),
    onUnauthorized: overrides.onUnauthorized ?? (() => undefined),
    fetch: (request) => Promise.resolve().then(() => reply(request)),
  });
}

/** One response. A status that forbids a body gets none. */
export function answer(status: number, body?: unknown): Response {
  if (status === 204 || body === undefined) {
    return new Response(null, { status, headers: { "content-length": "0" } });
  }
  return Response.json(body, { status });
}

/** Every call answers the same way. */
export function apiReturning(status: number, body?: unknown): Client<paths> {
  return fakeApi(() => answer(status, body));
}

/** Every call fails as a lost connection does. */
export function offlineApi(): Client<paths> {
  return fakeApi(() => {
    throw new TypeError("fetch failed");
  });
}

/** What one call sent, as the route template and its parameters. */
export interface Seen {
  readonly method: string;
  readonly path: string;
  readonly query: unknown;
  readonly header: unknown;
  readonly body: unknown;
}

/** Record every call the real client makes. */
export function record(api: Client<paths>, seen: Seen[]): Client<paths> {
  api.use({
    async onRequest({ request, schemaPath, params }) {
      const text = await request.clone().text();
      seen.push({
        method: request.method,
        path: schemaPath,
        query: params.query,
        header: params.header,
        body: text.startsWith("{") ? (JSON.parse(text) as unknown) : undefined,
      });
      return undefined;
    },
  });
  return api;
}

/** The problem or failure `code` on a result, or an empty string. */
export function codeOf(value: unknown): string {
  if (typeof value === "object" && value !== null && "code" in value && typeof value.code === "string") {
    return value.code;
  }
  return "";
}
