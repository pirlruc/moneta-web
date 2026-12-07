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

void test("the session and the sign-in form share problem codes", async () => {
  const signedOut = apiFor(() => Response.json({ code: "unauthenticated" }, { status: 401 }));
  assert.equal(await loadSession(signedOut), null);
  const locked = apiFor(() => Response.json({ code: "locked" }, { status: 429 }));
  assert.deepEqual(await submitCredentials(locked, "ada", "phrase"), { code: "locked" });
  const broken = apiFor(() => Response.json({ locale: "nope" }, { status: 200 }));
  assert.deepEqual(await submitCredentials(broken, "ada", "phrase"), { code: "unknown" });
  const signedIn = apiFor((input) => {
    if (input.method === "PATCH") {
      return Response.json({ ...user, locale: "pt-PT" });
    }
    return Response.json(user);
  });
  assert.equal((await loadSession(signedIn))?.locale, "en");
  const entered = await submitCredentials(signedIn, "ada", "phrase");
  assert.equal("user" in entered ? entered.user.locale : "", "en");
  assert.equal((await saveLocale(signedIn, "pt-PT"))?.locale, "pt-PT");
  const refused = apiFor(() => Response.json({ code: "unauthenticated" }, { status: 401 }));
  assert.equal(await saveLocale(refused, "en"), null);
  let ended = false;
  const ending = apiFor(() => {
    ended = true;
    return new Response(null, { status: 204 });
  });
  await endSession(ending);
  assert.equal(ended, true);
});
