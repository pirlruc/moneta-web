import assert from "node:assert/strict";
import { test } from "node:test";

import { createApi } from "../api/client.ts";
import { endSession, loadSession, saveLocale, submitCredentials } from "./gate.ts";

function apiFor(handler: (input: Request) => Response) {
  return createApi("https://moneta.test", {
    cookie: () => "",
    onUnauthorized() {
      return undefined;
    },
    fetch: (input) => Promise.resolve(handler(input)),
  });
}

const user = { id: "1", username: "ada", display_name: "Ada", locale: "en" };

function codeOf(value: unknown): string {
  return typeof value === "object" && value !== null && "code" in value ? String(value.code) : "";
}

void test("the session and the sign-in form share problem codes", async () => {
  const signedOut = apiFor(() => Response.json({ code: "unauthenticated" }, { status: 401 }));
  assert.deepEqual(await loadSession(signedOut), { user: null });
  const down = apiFor(() => Response.json({ code: "database_unavailable" }, { status: 503 }));
  assert.equal(codeOf(await loadSession(down)), "database_unavailable");
  const locked = apiFor(() => Response.json({ code: "locked" }, { status: 429 }));
  assert.equal(codeOf(await submitCredentials(locked, "ada", "phrase")), "locked");
  const broken = apiFor(() => Response.json({ locale: "nope" }, { status: 200 }));
  assert.equal(codeOf(await submitCredentials(broken, "ada", "phrase")), "unknown");
  assert.equal(codeOf(await saveLocale(broken, "en")), "unknown");
});

void test("a session is read, renamed, and ended", async () => {
  const signedIn = apiFor((input) => {
    if (input.method === "PATCH") {
      return Response.json({ ...user, locale: "pt-PT" });
    }
    return Response.json(user);
  });
  const session = await loadSession(signedIn);
  assert.equal("user" in session ? session.user?.locale : "", "en");
  const entered = await submitCredentials(signedIn, "ada", "phrase");
  assert.equal("user" in entered ? entered.user.locale : "", "en");
  const saved = await saveLocale(signedIn, "pt-PT");
  assert.equal("locale" in saved ? saved.locale : "", "pt-PT");
  const refused = apiFor(() => Response.json({ code: "unauthenticated" }, { status: 401 }));
  assert.equal(codeOf(await saveLocale(refused, "en")), "unauthenticated");
  assert.equal(await endSession(refused), null);
  const failing = apiFor(() => Response.json({ code: "csrf_mismatch" }, { status: 403 }));
  assert.equal(codeOf(await endSession(failing)), "csrf_mismatch");
  assert.equal(await endSession(apiFor(() => new Response(null, { status: 204 }))), null);
});
