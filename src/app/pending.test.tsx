import assert from "node:assert/strict";
import { test } from "node:test";

import { act } from "react";

import { createI18n } from "../i18n/index.ts";
import { answer, fakeApi } from "../test/api.ts";
import { renderWithLocale } from "../test/render.tsx";
import { byRole } from "../test/roles.ts";
import { App } from "./App.tsx";

const ADA = { id: "1", username: "ada", displayName: "Ada", locale: "en" } as const;
const START = "/settings/profile";
const HASH = { proposal_hash: "a".repeat(64) };

async function settle(): Promise<void> {
  for (let step = 0; step < 4; step += 1) {
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)); });
  }
}

/** The signed-in client over an inbox that a test changes. */
async function signedIn() {
  const inbox = { count: 3, status: 200, reads: 0 };
  const api = fakeApi((request) => {
    if (request.url.endsWith("/staging/summary")) {
      inbox.reads += 1;
      return answer(inbox.status, { batches: [{ batch_id: "b1", count: inbox.count }, { batch_id: "b2", count: 1 }] });
    }
    return answer(request.url.includes("refused") ? 409 : 200, { items: [] });
  });
  const instance = await createI18n("en");
  const view = await renderWithLocale(<App instance={instance} api={api} user={ADA} path={START} theme="system" />, "en");
  await settle();
  const says = (name: string) => byRole(byRole(view.host, "navigation", "Main pages"), "link", name);
  const confirm = async (id: string) => {
    await api.POST("/api/v1/staging/rows/{row_id}:confirm", { params: { path: { row_id: id } }, body: { ...HASH, allocations: [] } });
    await settle();
  };
  return { inbox, view, says, confirm, api };
}

void test("the number that waits follows each decision, and not a refused one", async () => {
  const { inbox, view, says, confirm, api } = await signedIn();
  says("Review 4 to confirm");
  inbox.count = 2;
  await confirm("refused");
  says("Review 4 to confirm");
  await confirm("line");
  says("Review 3 to confirm");
  const { reads } = inbox;
  await api.GET("/api/v1/staging/rows");
  await api.POST("/api/v1/auth/logout");
  await settle();
  assert.equal(inbox.reads, reads);
  view.unmount();
  await confirm("line");
  assert.equal(inbox.reads, reads);
});

void test("the number is read again when the window gets the focus, and a failure keeps it", async () => {
  const { inbox, view, says } = await signedIn();
  const focus = async () => {
    act(() => { window.dispatchEvent(new window.Event("focus")); });
    await settle();
  };
  inbox.count = 0;
  await focus();
  says("Review 1 to confirm");
  inbox.status = 503;
  await focus();
  says("Review 1 to confirm");
  assert.ok(view.host.querySelector("[data-testid='shell-error']") === null);
  view.unmount();
});
