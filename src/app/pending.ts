import { useCallback, useEffect } from "react";
import type { Client, Middleware } from "openapi-fetch";

import { outcome, parsed } from "../api/outcome.ts";
import { batchPending } from "../domain/review.ts";
import type { paths } from "../generated/schema.ts";
import { useLoad } from "../ui/remote.ts";

/** A decision about a line, or a file that brings or takes lines. */
const DECIDES = /^\/api\/v1\/(?:staging|imports)/u;

/**
 * How many lines wait for a person. It reads again after each decision, whatever
 * page sends it, and when the window gets the focus. A read that fails keeps the
 * last number, because nobody asked for it.
 */
export function usePending(api: Client<paths>): number {
  const load = useCallback(async () => parsed(
    await outcome(api.GET("/api/v1/staging/summary")),
    (body) => ({ count: batchPending(body, "") }),
  ), [api]);
  const { value, reload } = useLoad(load);
  useEffect(() => {
    const watch: Middleware = {
      onResponse({ request, response, schemaPath }) {
        if (response.ok && request.method === "POST" && DECIDES.test(schemaPath)) {
          reload();
        }
      },
    };
    api.use(watch);
    window.addEventListener("focus", reload);
    return () => {
      api.eject(watch);
      window.removeEventListener("focus", reload);
    };
  }, [api, reload]);
  return value?.count ?? 0;
}
