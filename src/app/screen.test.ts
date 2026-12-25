import assert from "node:assert/strict";
import { test } from "node:test";

import type { SessionUser } from "../domain/session.ts";
import { refused } from "../api/outcome.ts";
import { expire, fail, initialScreen, move, replaceUser, signIn, togglePalette } from "./screen.ts";

const user: SessionUser = { id: "1", username: "ada", displayName: "Ada", locale: "pt-PT" };

void test("sign-in opens the dashboard and a failure stays on the form", () => {
  assert.equal(initialScreen(null, "/review").kind, "login");
  const fromLogin = initialScreen(user, "/login");
  assert.equal(fromLogin.kind === "shell" ? fromLogin.path : "", "/dashboard");
  const shell = initialScreen(user, "/review");
  assert.equal(shell.kind === "shell" ? shell.path : "", "/review");
  const opened = signIn({ kind: "login", error: null }, user, "/review?q=a");
  assert.equal(opened.kind === "shell" ? opened.path : "", "/review?q=a");
});

void test("an expired session keeps the page for the same person only", () => {
  const login = initialScreen(null, "/login");
  const shell = initialScreen(user, "/rules");
  const expired = expire(togglePalette(shell));
  assert.ok(expired.kind === "shell");
  assert.deepEqual([expired.expired, expired.palette], [true, false]);
  assert.equal(expire(expired), expired);
  assert.equal(expire(login), login);
  const locked = fail(expired, refused(429, "locked"));
  assert.equal(locked.kind === "shell" ? locked.failure?.code : "", "locked");
  assert.deepEqual(fail(login, refused(429, "locked")), { kind: "login", error: refused(429, "locked") });
  const back = signIn(locked, user, "/rules");
  assert.ok(back.kind === "shell");
  assert.deepEqual([back.expired, back.restored, back.failure, back.path], [false, 1, null, "/rules"]);
  const other = signIn(expired, { ...user, id: "2" }, "/login");
  assert.ok(other.kind === "shell");
  assert.deepEqual([other.restored, other.path], [0, "/dashboard"]);
});

void test("navigation and the palette stay on the shell", () => {
  const login = initialScreen(null, "/login");
  const shell = initialScreen(user, "/dashboard");
  assert.equal(move(login, "/rules"), login);
  assert.equal((move(shell, "/") as { path: string }).path, "/dashboard");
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
