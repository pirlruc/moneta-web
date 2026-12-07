import assert from "node:assert/strict";
import { test } from "node:test";

import type { SessionUser } from "../domain/session.ts";
import { initialScreen, move, replaceUser, screenFromLogin, togglePalette } from "./screen.ts";

const user: SessionUser = { id: "1", username: "ada", displayName: "Ada", locale: "pt-PT" };

void test("sign-in opens the dashboard and a failure stays on the form", () => {
  assert.equal(initialScreen(null, "/review").kind, "login");
  const fromLogin = initialScreen(user, "/login");
  assert.equal(fromLogin.kind === "shell" ? fromLogin.path : "", "/dashboard");
  const shell = initialScreen(user, "/review");
  assert.equal(shell.kind === "shell" ? shell.path : "", "/review");
  const opened = screenFromLogin({ user });
  assert.equal(opened.kind === "shell" ? opened.path : "", "/dashboard");
  assert.deepEqual(screenFromLogin({ code: "locked" }), { kind: "login", error: "locked" });
});

void test("navigation and the palette stay on the shell", () => {
  const login = initialScreen(null, "/login");
  const shell = initialScreen(user, "/dashboard");
  assert.equal(move(login, "/rules"), login);
  const moved = move(shell, "/rules");
  assert.equal(moved.kind === "shell" ? moved.path : "", "/rules");
  assert.equal(moved.kind === "shell" ? moved.palette : true, false);
  assert.equal(togglePalette(login), login);
  const open = togglePalette(shell);
  assert.equal(open.kind === "shell" ? open.palette : false, true);
  const swapped = replaceUser(open, { ...user, locale: "en" });
  assert.equal(swapped.kind === "shell" ? swapped.user.locale : "", "en");
  assert.equal(replaceUser(login, user), login);
});
